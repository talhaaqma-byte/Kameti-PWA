import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CutoverOverviewStep } from "./CutoverOverviewStep";
import type { BusinessDate, UUID } from "@/types/domain";
import type { CutoverWizardContext } from "./types";

const createCutoverDraftAction = vi.fn();
const onDraftChange = vi.fn();
const onValidationChange = vi.fn();
const onRefresh = vi.fn();

vi.mock("@/actions/cutover", () => ({
  createCutoverDraftAction: (...args: unknown[]) => createCutoverDraftAction(...args),
}));

const baseContext: CutoverWizardContext = {
  locale: "en",
  groupId: "33333333-3333-4333-8333-333333333333" as UUID,
  asOfDateDefault: "2026-01-15" as BusinessDate,
  draft: null,
  lines: [],
  validation: null,
};

describe("CutoverOverviewStep", () => {
  beforeEach(() => {
    createCutoverDraftAction.mockReset();
    onDraftChange.mockReset();
    onValidationChange.mockReset();
    onRefresh.mockReset();
  });

  it("creates a cutover draft", async () => {
    const user = userEvent.setup();
    createCutoverDraftAction.mockResolvedValue({
      ok: true,
      requestId: "11111111-1111-4111-8111-111111111111",
      replayed: false,
      data: {
        batchId: "22222222-2222-4222-8222-222222222222",
        version: 1,
        asOfDate: "2026-01-15",
        declaredPhysicalCashPkr: "7000",
        replayed: false,
      },
    });

    render(
      <CutoverOverviewStep
        context={baseContext}
        defaultAsOfDate={"2026-01-15" as BusinessDate}
        onDraftChange={onDraftChange}
        onValidationChange={onValidationChange}
        onRefresh={onRefresh}
      />,
    );

    await user.clear(screen.getByLabelText(/Declared physical cash/i));
    await user.type(screen.getByLabelText(/Declared physical cash/i), "7000");
    await user.click(screen.getByRole("button", { name: /Create cutover draft/i }));

    expect(createCutoverDraftAction).toHaveBeenCalledWith(
      expect.objectContaining({
        groupId: baseContext.groupId,
        declaredPhysicalCashPkr: "7000",
      }),
    );
    expect(onDraftChange).toHaveBeenCalled();
  });
});
