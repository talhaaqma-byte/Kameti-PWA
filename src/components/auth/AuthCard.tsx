import type { ReactElement, ReactNode } from "react";

interface AuthCardProps {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCard({
  title,
  description,
  children,
  footer,
}: AuthCardProps): ReactElement {
  return (
    <main className="flex min-h-screen items-center justify-center bg-emerald-50/50 px-4 py-10">
      <section
        className="w-full max-w-md rounded-3xl border border-emerald-900/10 bg-white p-6 shadow-xl shadow-emerald-950/5 sm:p-8"
        aria-labelledby="auth-title"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">
            Kameti
          </p>
          {footer}
        </div>
        <h1
          id="auth-title"
          className="mt-4 text-3xl font-semibold tracking-tight text-slate-950"
        >
          {title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
        <div className="mt-8">{children}</div>
      </section>
    </main>
  );
}
