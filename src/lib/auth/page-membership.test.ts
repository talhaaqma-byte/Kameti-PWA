import { describe, expect, it } from "vitest";
import { isAdminRole } from "@/lib/auth/page-membership";

describe("page membership guards", () => {
  it("identifies admin role", () => {
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("operator")).toBe(false);
  });
});
