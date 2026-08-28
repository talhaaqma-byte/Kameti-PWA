import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OtherMoneyForm } from "./OtherMoneyForm";
import type { UUID } from "@/types/domain";

const recordOtherMoneyAction = vi.fn();
const refresh = vi.fn();

vi.mock("@/actions/other-money", () => ({
  recordOtherMoneyAction: (...args: unknown[]) =>
    recordOtherMoneyAction(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("OtherMoneyForm", () => {
  beforeEach(() => {
    recordOtherMoneyAction.mockReset();
    refresh.mockReset();
  });

  it("blocks expense when amount exceeds available cash", async () => {
    const user = userEvent.setup();

    render(
      <OtherMoneyForm
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        currentCashPkr="500"
        enabled
      />,
    );

    await user.selectOptions(screen.getByLabelText(/^Kind$/i), "expense");
    await user.type(screen.getByLabelText(/Amount \(PKR\)/i), "600");
    await user.type(screen.getByLabelText(/^Reason$/i), "Office supplies");
    await user.click(screen.getByRole("button", { name: /^Review$/i }));

    expect(await screen.findByText(/Not enough cash/i)).toBeInTheDocument();
    expect(recordOtherMoneyAction).not.toHaveBeenCalled();
  });
});
