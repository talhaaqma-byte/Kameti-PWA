import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CutoverStepper } from "./CutoverStepper";

describe("CutoverStepper", () => {
  it("highlights the current step", () => {
    render(<CutoverStepper currentStep="contributions" />);

    expect(screen.getByText("Contributions").className).toContain("bg-emerald-700");
    expect(screen.getByText("Overview").className).toContain("bg-emerald-100");
  });
});
