import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PrimaryNavigation } from "./PrimaryNavigation";

vi.mock("next/navigation", () => ({
  usePathname: () => "/en/home",
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    const labels: Record<string, string> = {
      primary: "Primary",
      home: "Home",
      people: "People",
      kameti: "Kameti",
      loans: "Loans",
      more: "More",
    };
    return labels[key] ?? key;
  },
}));

describe("PrimaryNavigation", () => {
  it("renders five primary items with locale-prefixed hrefs", () => {
    render(
      <PrimaryNavigation locale="en" role="admin" variant="bottom" />,
    );

    const home = screen.getByRole("link", { name: /home/i });
    const people = screen.getByRole("link", { name: /people/i });
    const kameti = screen.getByRole("link", { name: /kameti/i });
    const loans = screen.getByRole("link", { name: /loans/i });
    const more = screen.getByRole("link", { name: /more/i });

    expect(home).toHaveAttribute("href", "/en/home");
    expect(people).toHaveAttribute("href", "/en/people");
    expect(kameti).toHaveAttribute("href", "/en/kameti");
    expect(loans).toHaveAttribute("href", "/en/loans");
    expect(more).toHaveAttribute("href", "/en/more");
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });

  it("marks the active section with aria-current", () => {
    render(
      <PrimaryNavigation locale="en" role="operator" variant="sidebar" />,
    );

    expect(screen.getByRole("link", { name: /home/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
