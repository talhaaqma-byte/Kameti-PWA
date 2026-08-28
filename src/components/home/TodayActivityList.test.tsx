import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TodayActivityList } from "./TodayActivityList";
import type { TodayActivityItem } from "@/lib/data/reads/home";
import type { BusinessDate, UUID } from "@/types/domain";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    const map: Record<string, string> = {
      todayActivity: "Today's activity",
      todayEmpty: "No money recorded today yet.",
    };
    return map[key] ?? key;
  },
}));

describe("TodayActivityList", () => {
  it("shows empty copy when there is no activity", () => {
    render(<TodayActivityList items={[]} locale="en" />);
    expect(
      screen.getByText(/No money recorded today yet/i),
    ).toBeInTheDocument();
  });

  it("links each row to immutable ledger detail", () => {
    const items: TodayActivityItem[] = [
      {
        entryId: "55555555-5555-4555-8555-555555555555" as UUID,
        entryNo: 1,
        kind: "contribution",
        direction: "in",
        amountPkr: "1000",
        description: "Contribution receipt",
        transactionDate: "2026-01-15" as BusinessDate,
        createdAt: "2026-01-15T10:00:00.000Z",
      },
    ];

    render(<TodayActivityList items={items} locale="en" />);

    expect(
      screen.getByRole("link", { name: /contribution/i }),
    ).toHaveAttribute(
      "href",
      "/en/more/ledger/55555555-5555-4555-8555-555555555555",
    );
  });
});
