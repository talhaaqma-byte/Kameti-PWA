import { createServerSupabase } from "@/lib/supabase/server";
import type { UUID } from "@/types/domain";

export type MembershipRole = "admin" | "operator";

export interface PageMembership {
  groupId: UUID;
  groupName: string;
  groupStatus: "draft" | "cutover_ready" | "active" | "archived";
  membershipRole: MembershipRole;
  membershipVersion: number;
}

export type PageMembershipState =
  | { status: "unauthenticated" }
  | { status: "error" }
  | { status: "no_membership" }
  | { status: "ready"; userId: string; membership: PageMembership };

export async function loadPageMembership(): Promise<PageMembershipState> {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { status: "unauthenticated" };
    }

    const { data, error } = await supabase.rpc("get_my_memberships");
    if (error) {
      console.error("Page membership lookup failed.", { code: error.code });
      return { status: "error" };
    }

    const row = data?.[0];
    if (!row) {
      return { status: "no_membership" };
    }

    return {
      status: "ready",
      userId: user.id,
      membership: {
        groupId: row.group_id as UUID,
        groupName: row.group_name,
        groupStatus: row.group_status,
        membershipRole: row.membership_role,
        membershipVersion: row.membership_version,
      },
    };
  } catch (error: unknown) {
    console.error("Page membership load failed.", error);
    return { status: "error" };
  }
}

export function isAdminRole(role: MembershipRole): boolean {
  return role === "admin";
}
