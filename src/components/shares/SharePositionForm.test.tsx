import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SharePositionForm } from "./SharePositionForm";
import type { UUID } from "@/types/domain";

const addSharePositionAction = vi.fn();
const refresh = vi.fn();

vi.mock("@/actions/shares", () => ({
  addSharePositionAction: (...args: unknown[]) => addSharePositionAction(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh,
    replace: vi.fn(),
  }),
}));

describe("SharePositionForm", () => {
  beforeEach(() => {
    addSharePositionAction.mockReset();
    refresh.mockReset();
  });

  it("submits a validated share position payload", async () => {
    const user = userEvent.setup();
    addSharePositionAction.mockResolvedValue({
      ok: true,
      requestId: "11111111-1111-4111-8111-111111111111",
      replayed: false,
      data: {
        positionId: "22222222-2222-4222-8222-222222222222",
      },
    });

    render(
      <SharePositionForm
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        participantId={"44444444-4444-4444-8444-444444444444" as UUID}
        enrolledFromCycleNo={1}
        maxCycleCount={12}
        role="admin"
      />,
    );

    await user.type(screen.getByLabelText("Position code"), "S-01");
    await user.type(screen.getByLabelText("Daily rate (PKR)"), "100");
    await user.click(screen.getByRole("button", { name: "Add share position" }));

    expect(addSharePositionAction).toHaveBeenCalledWith(
      expect.objectContaining({
        groupId: "33333333-3333-4333-8333-333333333333",
        participantId: "44444444-4444-4444-8444-444444444444",
        positionCode: "S-01",
        dailyRatePkr: "100",
      }),
    );
    expect(await screen.findByText(/Share position added/i)).toBeInTheDocument();
  });
});
