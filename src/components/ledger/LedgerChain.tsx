import Link from "next/link";
import type { ReactElement } from "react";
import type { LedgerEntryDetail } from "@/lib/data/reads/ledger";

interface LedgerChainProps {
  locale: string;
  entry: LedgerEntryDetail;
}

export function LedgerChain({
  locale,
  entry,
}: LedgerChainProps): ReactElement | null {
  if (!entry.chain) {
    return null;
  }

  const { chain } = entry;
  const links: { label: string; entryId: string }[] = [
    { label: "Original", entryId: chain.originalEntryId },
    { label: "Reversal", entryId: chain.reversalEntryId },
  ];

  if (chain.replacementEntryId) {
    links.push({
      label: "Replacement",
      entryId: chain.replacementEntryId,
    });
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-950">Reversal chain</p>
      <p className="mt-1 text-sm text-slate-600">{chain.reason}</p>
      <ul className="mt-3 space-y-2">
        {links.map((link) => (
          <li key={link.label}>
            {link.entryId === entry.entryId ? (
              <span className="text-sm font-medium text-slate-900">
                {link.label} (this entry)
              </span>
            ) : (
              <Link
                href={`/${locale}/more/ledger/${link.entryId}`}
                className="text-sm font-medium text-emerald-800 hover:underline"
              >
                {link.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
