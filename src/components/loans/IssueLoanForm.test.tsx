import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IssueLoanForm } from "./IssueLoanForm";
import type { UUID } from "@/types/domain";

const issueLoanAction = vi.fn();
const refresh = vi.fn();

vi.mock("@/actions/loans", () => ({
  issueLoanAction: (...args: unknown[]) => issueLoanAction(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("IssueLoanForm", () => {
  beforeEach(() => {
    issueLoanAction.mockReset();
    refresh.mockReset();
  });

  it("blocks issue when amount exceeds available cash", async () => {
    const user = userEvent.setup();

    render(
      <IssueLoanForm
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        borrowers={[
          {
            id: "44444444-4444-4444-8444-444444444444" as UUID,
            kind: "external",
            personId: "55555555-5555-4555-8555-555555555555" as UUID,
            participantId: null,
            displayName: "Ali",
            phoneE164: null,
          },
        ]}
        currentCashPkr="1000"
        enabled
      />,
    );

    await user.type(screen.getByLabelText(/Loan number/i), "LN-99");
    await user.type(screen.getByLabelText(/Principal \(PKR\)/i), "1500");
    await user.click(screen.getByRole("button", { name: /Review loan/i }));

    expect(await screen.findByText(/Not enough cash/i)).toBeInTheDocument();
    expect(issueLoanAction).not.toHaveBeenCalled();
  });
});
