import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InviteUserForm } from "./InviteUserForm";
import type { UUID } from "@/types/domain";

const inviteUserAction = vi.fn();
const refresh = vi.fn();

vi.mock("@/actions/users", () => ({
  inviteUserAction: (...args: unknown[]) => inviteUserAction(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh,
    replace: vi.fn(),
  }),
}));

describe("InviteUserForm", () => {
  beforeEach(() => {
    inviteUserAction.mockReset();
    refresh.mockReset();
  });

  it("submits a validated invitation payload", async () => {
    const user = userEvent.setup();
    inviteUserAction.mockResolvedValue({
      ok: true,
      requestId: "11111111-1111-4111-8111-111111111111",
      replayed: false,
      data: {
        invitationId: "22222222-2222-4222-8222-222222222222",
        expiresAt: "2026-08-28T00:00:00.000Z",
      },
    });

    render(
      <InviteUserForm
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
      />,
    );

    await user.type(screen.getByLabelText("Display name"), "Aisha Khan");
    await user.type(screen.getByLabelText("Email"), "aisha@example.com");
    await user.click(screen.getByRole("button", { name: "Send invitation" }));

    expect(inviteUserAction).toHaveBeenCalledWith({
      groupId: "33333333-3333-4333-8333-333333333333",
      displayName: "Aisha Khan",
      email: "aisha@example.com",
      role: "operator",
    });
    expect(
      await screen.findByText(/Invitation sent/i),
    ).toBeInTheDocument();
  });

  it("shows a safe error when invitation is already pending", async () => {
    const user = userEvent.setup();
    inviteUserAction.mockResolvedValue({
      ok: false,
      requestId: "11111111-1111-4111-8111-111111111111",
      error: {
        code: "INVITE_ALREADY_PENDING",
        messageKey: "errors.invite_already_pending",
        retryable: false,
      },
    });

    render(
      <InviteUserForm
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
      />,
    );

    await user.type(screen.getByLabelText("Display name"), "Aisha Khan");
    await user.type(screen.getByLabelText("Email"), "aisha@example.com");
    await user.click(screen.getByRole("button", { name: "Send invitation" }));

    expect(
      await screen.findByText(/already pending/i),
    ).toBeInTheDocument();
  });
});
