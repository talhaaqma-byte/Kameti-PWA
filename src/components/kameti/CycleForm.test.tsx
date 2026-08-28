import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CycleForm } from "./CycleForm";
import type { UUID } from "@/types/domain";

const createCycleAction = vi.fn();
const refresh = vi.fn();

vi.mock("@/actions/cycles", () => ({
  createCycleAction: (...args: unknown[]) => createCycleAction(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh,
    replace: vi.fn(),
  }),
}));

describe("CycleForm", () => {
  beforeEach(() => {
    createCycleAction.mockReset();
    refresh.mockReset();
  });

  it("submits a validated cycle payload", async () => {
    const user = userEvent.setup();
    createCycleAction.mockResolvedValue({
      ok: true,
      requestId: "11111111-1111-4111-8111-111111111111",
      replayed: false,
      data: {
        cycleId: "22222222-2222-4222-8222-222222222222",
        cycleNo: 1,
      },
    });

    render(
      <CycleForm
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        nextCycleNo={1}
        maxCycleCount={12}
        role="admin"
      />,
    );

    await user.type(screen.getByLabelText("Start date"), "2026-01-01");
    await user.type(screen.getByLabelText("End date"), "2026-01-30");
    await user.click(screen.getByRole("button", { name: "Create cycle" }));

    expect(createCycleAction).toHaveBeenCalledWith(
      expect.objectContaining({
        groupId: "33333333-3333-4333-8333-333333333333",
        cycleNo: 1,
        startDate: "2026-01-01",
        endDate: "2026-01-30",
      }),
    );
    expect(await screen.findByText(/Cycle 1 created/i)).toBeInTheDocument();
  });

  it("does not render for operators", () => {
    const { container } = render(
      <CycleForm
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        nextCycleNo={1}
        maxCycleCount={12}
        role="operator"
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
