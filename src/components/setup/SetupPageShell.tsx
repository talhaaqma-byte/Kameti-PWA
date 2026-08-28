import Link from "next/link";
import type { ReactElement, ReactNode } from "react";

interface SetupPageShellProps {
  locale: string;
  title: string;
  description?: string;
  breadcrumb?: ReactNode;
  children: ReactNode;
}

export function SetupPageShell({
  locale,
  title,
  description,
  breadcrumb,
  children,
}: SetupPageShellProps): ReactElement {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-6 sm:py-8">
      <header className="space-y-2">
        {breadcrumb ?? (
          <p className="text-sm font-medium text-emerald-800">
            <Link href={`/${locale}/home`} className="hover:underline">
              Home
            </Link>
          </p>
        )}
        <h1 className="text-2xl font-semibold text-slate-950">{title}</h1>
        {description ? (
          <p className="text-sm leading-6 text-slate-600">{description}</p>
        ) : null}
      </header>
      {children}
    </main>
  );
}

interface SetupStatusPanelProps {
  title: string;
  description: string;
  locale: string;
}

export function SetupForbiddenPanel({
  title,
  description,
  locale,
}: SetupStatusPanelProps): ReactElement {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h1 className="text-2xl font-semibold text-slate-950">{title}</h1>
        <p className="mt-2 text-slate-600">{description}</p>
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

export function SetupErrorPanel({
  title,
  description,
}: Omit<SetupStatusPanelProps, "locale">): ReactElement {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h1 className="text-2xl font-semibold text-slate-950">{title}</h1>
        <p className="mt-2 text-slate-600">{description}</p>
      </section>
    </main>
  );
}

export function SetupReadOnlyNotice(): ReactElement {
  return (
    <p
      className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700"
      role="status"
    >
      You have read-only access. Ask an Admin to change setup.
    </p>
  );
}
