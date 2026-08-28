import { redirect } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import { createServerSupabase } from "@/lib/supabase/server";

interface ProtectedLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

interface MembershipSummary {
  group_id: string;
  group_name: string;
  group_status: "active" | "archived" | "cutover_ready" | "draft";
  membership_id: string;
  membership_role: "admin" | "operator";
  membership_version: number;
}

type ProtectedContext =
  | { status: "authenticated"; membership: MembershipSummary | null }
  | { status: "error" }
  | { status: "unauthenticated" };

async function loadProtectedContext(): Promise<ProtectedContext> {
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
      console.error("Membership lookup failed.", { code: error.code });
      return { status: "error" };
    }

    return {
      status: "authenticated",
      membership: data?.[0] ?? null,
    };
  } catch (error: unknown) {
    console.error("Protected context failed to load.", error);
    return { status: "error" };
  }
}

export default async function ProtectedLayout({
  children,
  params,
}: ProtectedLayoutProps): Promise<ReactElement> {
  let locale: "en" | "ur";
  let context: ProtectedContext;
  try {
    [locale, context] = await Promise.all([
      resolveLocale(params),
      loadProtectedContext(),
    ]);
  } catch (error: unknown) {
    console.error("Protected layout initialization failed.", error);
    throw error;
  }

  if (context.status === "unauthenticated") {
    redirect(`/${locale}/login`);
  }

  if (context.status === "error") {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-6">
        <section>
          <h1 className="text-2xl font-semibold text-slate-950">
            We could not load your workspace
          </h1>
          <p className="mt-2 text-slate-600">
            Check your connection and try again.
          </p>
        </section>
      </main>
    );
  }

  if (!context.membership) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-6">
        <section>
          <h1 className="text-2xl font-semibold text-slate-950">
            Access is not assigned
          </h1>
          <p className="mt-2 text-slate-600">
            Ask your Kameti Admin to invite this account.
          </p>
        </section>
      </main>
    );
  }

  return (
    <AppShell
      locale={locale}
      groupName={context.membership.group_name}
      role={context.membership.membership_role}
    >
      {children}
    </AppShell>
  );
}
