import { sanitizeReturnTo } from "./return-to";

describe("sanitizeReturnTo", () => {
  it("keeps local locale-scoped paths", () => {
    expect(sanitizeReturnTo("/ur/home?tab=today")).toBe(
      "/ur/home?tab=today",
    );
  });

  it.each([
    "https://evil.example/en/home",
    "//evil.example/path",
    "/admin",
    "/en\\evil",
    undefined,
  ])("rejects unsafe return path %s", (value) => {
    expect(sanitizeReturnTo(value)).toBe("/en/home");
  });
});
