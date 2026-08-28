import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LtrIsolate } from "@/components/i18n/LtrIsolate";

describe("LtrIsolate", () => {
  it("renders bdi with dir=ltr", () => {
    render(
      <LtrIsolate>
        <span>PKR 1,000</span>
      </LtrIsolate>,
    );

    const isolate = screen.getByText("PKR 1,000").closest("bdi");
    expect(isolate).not.toBeNull();
    expect(isolate).toHaveAttribute("dir", "ltr");
  });
});
