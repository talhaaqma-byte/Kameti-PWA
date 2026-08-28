import Link from "next/link";
import type { ReactElement } from "react";
import { InviteUserForm } from "@/components/users/InviteUserForm";
import { UserList, type GroupMemberRow } from "@/components/users/UserList";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import { createServerSupabase } from "@/lib/supabase/server";
import type { UUID } from "@/types/domain";

interface UsersPageProps {
  params: Promise<{ locale: string }>;
}

type UsersPageState =
  | { status: "forbidden" }
  | { status: "error" }
  | {
      status: "ready";
      groupId: UUID;
      currentUserId: string;
      members: GroupMemberRow[];
    };

async function loadUsersPage(): Promise<UsersPageState> {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { status: "forbidden" };
    }

    const { data: memberships, error: membershipError } =
      await supabase.rpc("get_my_memberships");
    if (membershipError) {
      console.error("Users page membership lookup failed.", {
        code: membershipError.code,
      });
      return { status: "error" };
    }

    const membership = memberships?.[0];
    if (!membership || membership.membership_role !== "admin") {
      return { status: "forbidden" };
    }

    const { data: members, error: membersError } = await supabase.rpc(
      "get_group_members",
      { p_group_id: membership.group_id },
    );

    if (membersError) {
      console.error("Group member list failed.", {
        code: membersError.code,
      });
      return { status: "error" };
    }

    return {
      status: "ready",
      groupId: membership.group_id as UUID,
      currentUserId: user.id,
      members: (members ?? []) as GroupMemberRow[],
    };
  } catch (error: unknown) {
    console.error("Users page failed to load.", error);
    return { status: "error" };
  }
}

export default async function UsersPage({
  params,
}: UsersPageProps): Promise<ReactElement> {
  const [locale, state] = await Promise.all([
    resolveLocale(params),
    loadUsersPage(),
  ]);

  if (state.status === "forbidden") {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6">
        <section className="rounded-3xl border border-slate-200 bg-white p-6">
          <h1 className="text-2xl font-semibold text-slate-950">
            Users are Admin-only
          </h1>
          <p className="mt-2 text-slate-600">
            You do not have permission to manage group users.
          </p>
          <Link
            href={`/${locale}/home`}
            className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-emerald-700 px-4 font-semibold text-white"
          >
            Back to Home
          </Link>
        </section>
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6">
        <section className="rounded-3xl border border-slate-200 bg-white p-6">
          <h1 className="text-2xl font-semibold text-slate-950">
            Users could not be loaded
          </h1>
          <p className="mt-2 text-slate-600">
            Check your connection and try again.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-6 sm:py-8">
      <header className="space-y-2">
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          Users
        </p>
        <h1 className="text-2xl font-semibold text-slate-950">Users</h1>
        <p className="text-sm leading-6 text-slate-600">
          Invite Admins and Operators, change roles, and revoke access. The last
          active Admin cannot be removed.
        </p>
      </header>

      <section
        className="rounded-3xl border border-slate-200 bg-white p-6"
        aria-labelledby="invite-heading"
      >
        <h2
          id="invite-heading"
          className="text-lg font-semibold text-slate-950"
        >
          Invite a user
        </h2>
        <div className="mt-4">
          <InviteUserForm groupId={state.groupId} />
        </div>
      </section>

      <section aria-labelledby="members-heading" className="space-y-4">
        <h2
          id="members-heading"
          className="text-lg font-semibold text-slate-950"
        >
          Memberships
        </h2>
        <UserList
          groupId={state.groupId}
          members={state.members}
          currentUserId={state.currentUserId}
        />
      </section>
    </main>
  );
}
