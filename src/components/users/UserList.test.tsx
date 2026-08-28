import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { UUID } from "@/types/domain";
import { UserList, type GroupMemberRow } from "./UserList";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

const members: GroupMemberRow[] = [
  {
    membership_id: "11111111-1111-4111-8111-111111111111",
    user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    display_name: "Admin One",
    membership_role: "admin",
    is_active: true,
    joined_at: "2026-01-01T00:00:00.000Z",
    membership_version: 1,
  },
  {
    membership_id: "22222222-2222-4222-8222-222222222222",
    user_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    display_name: "Operator Two",
    membership_role: "operator",
    is_active: true,
    joined_at: "2026-01-02T00:00:00.000Z",
    membership_version: 1,
  },
];

describe("UserList", () => {
  it("disables revoke for the last active Admin", () => {
    render(
      <UserList
        groupId={"33333333-3333-4333-8333-333333333333" as UUID}
        members={members}
        currentUserId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
      />,
    );

    expect(screen.getByText("Admin One")).toBeInTheDocument();

    const revokeButtons = screen.getAllByRole("button", { name: "Revoke" });
    expect(revokeButtons[0]).toBeDisabled();
    expect(revokeButtons[1]).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Make Admin" }),
    ).toBeEnabled();
  });
});
