import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { WinnerConfirmForm } from "./WinnerConfirmForm";
import type { UUID } from "@/types/domain";

vi.mock("@/actions/awards", () => ({
  confirmAwardAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("WinnerConfirmForm", () => {
  it("shows existing award link when already confirmed", () => {
    render(
      <WinnerConfirmForm
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        cycleId={"44444444-4444-4444-8444-444444444444" as UUID}
        cycleNo={1}
        fullShareDailyPkr="1000"
        positions={[]}
        enabled
        existingAwardId={"55555555-5555-4555-8555-555555555555" as UUID}
        locale="en"
      />,
    );

    expect(screen.getByText(/already confirmed/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View award/i })).toHaveAttribute(
      "href",
      "/en/kameti/awards/55555555-5555-4555-8555-555555555555",
    );
  });

  it("requires rates to match full share before confirming", async () => {
    const user = userEvent.setup();

    render(
      <WinnerConfirmForm
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        cycleId={"44444444-4444-4444-8444-444444444444" as UUID}
        cycleNo={1}
        fullShareDailyPkr="1000"
        positions={[
          {
            id: "55555555-5555-4555-8555-555555555555" as UUID,
            positionCode: "A",
            dailyRatePkr: "600",
            status: "active",
            awardedCycleId: null,
          },
        ]}
        enabled
        existingAwardId={null}
        locale="en"
      />,
    );

    await user.click(screen.getByLabelText(/A \(PKR 600\/day\)/i));
    await user.click(screen.getByRole("button", { name: /Confirm winners/i }));

    expect(
      await screen.findByText(/must sum to exactly PKR 1000/i),
    ).toBeInTheDocument();
  });
});
