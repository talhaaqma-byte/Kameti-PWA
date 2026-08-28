import { beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./page";

const { redirect } = vi.hoisted(() => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

vi.mock("next/navigation", () => ({ redirect }));

describe("IndexPage", () => {
  beforeEach(() => {
    redirect.mockClear();
  });

  it("redirects to the default locale login", () => {
    expect(() => Home()).toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/en/login");
  });
});
