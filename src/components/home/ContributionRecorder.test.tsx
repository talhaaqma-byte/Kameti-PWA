import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectivityProvider } from "@/providers/ConnectivityProvider";
import { ContributionRecorder } from "./ContributionRecorder";
import type { UUID } from "@/types/domain";

function renderWithConnectivity(ui: ReactNode): ReturnType<typeof render> {
  return render(<ConnectivityProvider>{ui}</ConnectivityProvider>);
}

const recordContributionAction = vi.fn();
const previewContributionAction = vi.fn();
const refresh = vi.fn();

vi.mock("@/actions/contributions", () => ({
  recordContributionAction: (...args: unknown[]) =>
    recordContributionAction(...args),
  previewContributionAction: (...args: unknown[]) =>
    previewContributionAction(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh,
  }),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    const map: Record<string, string> = {
      cancel: "Cancel",
      confirm: "Confirm",
      loading: "Loading…",
      INTERNAL_ERROR: "Something went wrong. Please try again.",
      offlineWriteBlocked:
        "Connect to the internet to record this money movement.",
    };
    return map[key] ?? key;
  },
}));

describe("ContributionRecorder", () => {
  beforeEach(() => {
    recordContributionAction.mockReset();
    previewContributionAction.mockReset();
    refresh.mockReset();
    previewContributionAction.mockResolvedValue({
      ok: true,
      requestId: "11111111-1111-4111-8111-111111111111",
      replayed: false,
      data: { amountPkr: "1000", allocations: [] },
    });
  });

  it("shows locked state when group is not active", () => {
    renderWithConnectivity(
      <ContributionRecorder
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        participants={[]}
        groupActive={false}
      />,
    );

    expect(
      screen.getByText(/Contributions unlock after cutover activation/i),
    ).toBeInTheDocument();
  });

  it("opens confirmation before posting", async () => {
    const user = userEvent.setup();
    recordContributionAction.mockResolvedValue({
      ok: true,
      requestId: "11111111-1111-4111-8111-111111111111",
      replayed: false,
      data: {
        contributionId: "22222222-2222-4222-8222-222222222222",
        ledgerEntryId: "33333333-3333-4333-8333-333333333333",
        amountPkr: "1000",
        allocations: [],
        cashAfterPkr: "1000",
        replayed: false,
      },
    });

    renderWithConnectivity(
      <ContributionRecorder
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        participants={[
          {
            id: "44444444-4444-4444-8444-444444444444" as UUID,
            participantNumber: "P-01",
            displayName: "Ayesha",
            enrolledFromCycleNo: 1,
          },
        ]}
        groupActive
      />,
    );

    await user.type(screen.getByLabelText(/Amount \(PKR\)/i), "1000");
    await user.click(screen.getByRole("button", { name: /Review contribution/i }));

    expect(
      await screen.findByText(/Record PKR 1000 received from Ayesha/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Confirm$/i }));

    expect(recordContributionAction).toHaveBeenCalledWith(
      expect.objectContaining({
        amountPkr: "1000",
        participantId: "44444444-4444-4444-8444-444444444444",
      }),
    );
  });
});
