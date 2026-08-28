import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CutoverActivationStep } from "./CutoverActivationStep";
import type { BusinessDate, UUID } from "@/types/domain";
import type { CutoverWizardContext } from "./types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

describe("CutoverActivationStep", () => {
  it("blocks activation until validation passes", () => {
    const context: CutoverWizardContext = {
      locale: "en",
      groupId: "33333333-3333-4333-8333-333333333333" as UUID,
      asOfDateDefault: "2026-01-15",
      draft: {
        batchId: "22222222-2222-4222-8222-222222222222" as UUID,
        version: 2,
        status: "draft",
        asOfDate: "2026-01-15" as BusinessDate,
        declaredPhysicalCashPkr: "7000",
        inputHash: null,
      },
      lines: [],
      validation: null,
    };

    render(
      <CutoverActivationStep
        context={context}
        onDraftChange={() => undefined}
        onValidationChange={() => undefined}
        onRefresh={() => undefined}
      />,
    );

    expect(
      screen.getByText(/Complete reconciliation with a passing validation/i),
    ).toBeInTheDocument();
  });
});
