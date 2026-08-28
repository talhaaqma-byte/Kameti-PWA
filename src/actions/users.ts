"use server";

import {
  createActionFailure,
  newRequestId,
} from "@/lib/errors/action-result";
import { mapRpcErrorToActionFailure } from "@/lib/errors/map-rpc-error";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  inviteUserSchema,
  updateMembershipSchema,
  type InviteUserInput,
  type UpdateMembershipInput,
} from "@/schemas/users";
import type { ActionResult } from "@/types/actions";

interface InviteUserResult {
  invitationId: string;
  expiresAt: string;
}

interface UpdateMembershipResult {
  membershipId: string;
  version: number;
  role: "admin" | "operator";
  isActive: boolean;
  replayed: boolean;
}

function appOrigin(): string {
  const value = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!value) {
    throw new Error("Application URL is unavailable.");
  }
  return value.replace(/\/$/, "");
}

function parseUpdateMembershipResult(
  value: unknown,
): UpdateMembershipResult | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const row = value as Record<string, unknown>;
  if (
    typeof row.membershipId !== "string" ||
    typeof row.version !== "number" ||
    (row.role !== "admin" && row.role !== "operator") ||
    typeof row.isActive !== "boolean" ||
    typeof row.replayed !== "boolean"
  ) {
    return null;
  }

  return {
    membershipId: row.membershipId,
    version: row.version,
    role: row.role,
    isActive: row.isActive,
    replayed: row.replayed,
  };
}

export async function inviteUserAction(
  input: InviteUserInput,
): Promise<ActionResult<InviteUserResult>> {
  const requestId = newRequestId();

  try {
    const parsed = inviteUserSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return createActionFailure(requestId, "UNAUTHENTICATED");
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      return createActionFailure(requestId, "UNAUTHENTICATED");
    }

    const { url } = getPublicSupabaseConfig();
    const response = await fetch(`${url}/functions/v1/invite-group-user`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
        Origin: appOrigin(),
      },
      body: JSON.stringify(parsed.data),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      console.error("Invite Edge Function rejected request.", {
        requestId,
        status: response.status,
        error: payload?.error,
      });

      if (response.status === 409) {
        return createActionFailure(requestId, "INVITE_ALREADY_PENDING");
      }
      if (response.status === 401) {
        return createActionFailure(requestId, "UNAUTHENTICATED");
      }
      if (response.status === 403) {
        return createActionFailure(requestId, "FORBIDDEN");
      }
      if (response.status === 429) {
        return createActionFailure(requestId, "RATE_LIMITED", undefined, true);
      }
      return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
    }

    const payload = (await response.json()) as InviteUserResult;
    if (!payload.invitationId || !payload.expiresAt) {
      return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
    }

    return {
      ok: true,
      requestId,
      replayed: false,
      data: {
        invitationId: payload.invitationId,
        expiresAt: payload.expiresAt,
      },
    };
  } catch (error: unknown) {
    console.error("Invite user action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}

export async function updateMembershipAction(
  input: UpdateMembershipInput,
): Promise<ActionResult<UpdateMembershipResult>> {
  const requestId = newRequestId();

  try {
    const parsed = updateMembershipSchema.safeParse(input);
    if (!parsed.success) {
      return createActionFailure(
        requestId,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("rpc_update_membership", {
      p_group_id: parsed.data.groupId,
      p_membership_id: parsed.data.membershipId,
      p_role: parsed.data.role,
      p_is_active: parsed.data.isActive,
      p_expected_version: parsed.data.expectedVersion,
      p_idempotency_key: parsed.data.idempotencyKey,
    });

    if (error) {
      console.error("Membership update RPC failed.", {
        requestId,
        message: error.message,
      });
      return mapRpcErrorToActionFailure(requestId, error.message);
    }

    const result = parseUpdateMembershipResult(data);
    if (!result) {
      return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
    }

    return {
      ok: true,
      requestId,
      replayed: result.replayed,
      data: result,
    };
  } catch (error: unknown) {
    console.error("Update membership action failed.", { requestId, error });
    return createActionFailure(requestId, "INTERNAL_ERROR", undefined, true);
  }
}
