import type { ReactElement } from "react";
import type { GroupSetupRow } from "@/lib/data/reads/setup";
import type { MembershipRole } from "@/lib/auth/page-membership";

interface GroupSettingsPanelProps {
  group: GroupSetupRow;
  role: MembershipRole;
}

function statusLabel(status: GroupSetupRow["status"]): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "cutover_ready":
      return "Cutover ready";
    case "active":
      return "Active";
    case "archived":
      return "Archived";
  }
}

export function GroupSettingsPanel({
  group,
  role,
}: GroupSettingsPanelProps): ReactElement {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">Group configuration</h2>
      <p className="mt-2 text-sm text-slate-600">
        {role === "admin"
          ? "Review group parameters. Editing will be available after cutover setup."
          : "Read-only view of group parameters."}
      </p>

      <dl className="mt-6 space-y-4">
        <div>
          <dt className="text-sm font-medium text-slate-500">Group name</dt>
          <dd className="mt-1 text-base text-slate-950">{group.name}</dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-slate-500">Status</dt>
          <dd className="mt-1">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-700">
              {statusLabel(group.status)}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-slate-500">
            Full share daily rate
          </dt>
          <dd className="mt-1 text-base text-slate-950">
            PKR {group.fullShareDailyPkr}/day
          </dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-slate-500">Cycle count</dt>
          <dd className="mt-1 text-base text-slate-950">{group.cycleCount}</dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-slate-500">Your role</dt>
          <dd className="mt-1">
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">
              {role}
            </span>
          </dd>
        </div>
      </dl>
    </section>
  );
}
