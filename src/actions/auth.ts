"use server";

import { createServerSupabase } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type ResetPasswordInput,
} from "@/schemas/auth";
import type { ActionResult, BusinessErrorCode } from "@/types/actions";
import type { UUID } from "@/types/domain";
import { sanitizeReturnTo } from "@/lib/auth/return-to";

interface AuthRedirect {
  redirectTo: string;
}

interface PasswordResetRequested {
  accepted: true;
}

function requestId(): UUID {
  return crypto.randomUUID() as UUID;
}

function actionFailure<TData>(
  id: UUID,
  code: BusinessErrorCode,
  messageKey: string,
): ActionResult<TData> {
  return {
    ok: false,
    requestId: id,
    error: {
      code,
      messageKey,
      retryable: false,
    },
  };
}

export async function signInAction(
  input: LoginInput,
): Promise<ActionResult<AuthRedirect>> {
  const id = requestId();

  try {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) {
      return actionFailure(
        id,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error) {
      console.error("Authentication attempt failed.", {
        requestId: id,
        code: error.code,
      });
      return actionFailure(id, "AUTH_FAILED", "errors.auth_failed");
    }

    return {
      ok: true,
      requestId: id,
      replayed: false,
      data: {
        redirectTo: sanitizeReturnTo(parsed.data.returnTo),
      },
    };
  } catch (error: unknown) {
    console.error("Sign-in action failed.", { requestId: id, error });
    return actionFailure(id, "INTERNAL_ERROR", "errors.internal_error");
  }
}

export async function requestPasswordResetAction(
  input: ForgotPasswordInput,
): Promise<ActionResult<PasswordResetRequested>> {
  const id = requestId();

  try {
    const parsed = forgotPasswordSchema.safeParse(input);
    if (!parsed.success) {
      return actionFailure(
        id,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (!appUrl) {
      throw new Error("Application URL is unavailable.");
    }

    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.resetPasswordForEmail(
      parsed.data.email,
      {
        redirectTo: new URL("/en/reset-password", appUrl).toString(),
      },
    );

    if (error) {
      console.error("Password reset request failed.", {
        requestId: id,
        code: error.code,
      });
    }

    return {
      ok: true,
      requestId: id,
      replayed: false,
      data: { accepted: true },
    };
  } catch (error: unknown) {
    console.error("Password reset action failed.", {
      requestId: id,
      error,
    });
    return {
      ok: true,
      requestId: id,
      replayed: false,
      data: { accepted: true },
    };
  }
}

export async function updatePasswordAction(
  input: ResetPasswordInput,
): Promise<ActionResult<AuthRedirect>> {
  const id = requestId();

  try {
    const parsed = resetPasswordSchema.safeParse(input);
    if (!parsed.success) {
      return actionFailure(
        id,
        "VALIDATION_FAILED",
        "errors.validation_failed",
      );
    }

    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (error) {
      console.error("Password update failed.", {
        requestId: id,
        code: error.code,
      });
      return actionFailure(id, "AUTH_FAILED", "errors.auth_failed");
    }

    return {
      ok: true,
      requestId: id,
      replayed: false,
      data: { redirectTo: "/en/home" },
    };
  } catch (error: unknown) {
    console.error("Update password action failed.", {
      requestId: id,
      error,
    });
    return actionFailure(id, "INTERNAL_ERROR", "errors.internal_error");
  }
}

export async function signOutAction(): Promise<ActionResult<AuthRedirect>> {
  const id = requestId();

  try {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Sign-out failed.", {
        requestId: id,
        code: error.code,
      });
      return actionFailure(id, "INTERNAL_ERROR", "errors.internal_error");
    }

    return {
      ok: true,
      requestId: id,
      replayed: false,
      data: { redirectTo: "/en/login" },
    };
  } catch (error: unknown) {
    console.error("Sign-out action failed.", { requestId: id, error });
    return actionFailure(id, "INTERNAL_ERROR", "errors.internal_error");
  }
}
