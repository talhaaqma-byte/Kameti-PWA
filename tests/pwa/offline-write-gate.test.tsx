import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OnlineWriteGate } from "@/components/guards/OnlineWriteGate";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    if (key === "offlineWriteBlocked") {
      return "Connect to the internet to record this money movement.";
    }
    return key;
  },
}));

vi.mock("@/providers/ConnectivityProvider", () => ({
  useOnline: () => false,
}));

describe("OnlineWriteGate", () => {
  it("disables write controls and shows offline message when offline", () => {
    render(
      <OnlineWriteGate>
        <button type="button">Confirm</button>
      </OnlineWriteGate>,
    );

    expect(
      screen.getByText(
        "Connect to the internet to record this money movement.",
      ),
    ).toBeInTheDocument();

    const button = screen.getByRole("button", { name: "Confirm" });
    expect(button).toBeDisabled();
    expect(button.closest("fieldset")).toHaveAttribute("disabled");
  });
});
