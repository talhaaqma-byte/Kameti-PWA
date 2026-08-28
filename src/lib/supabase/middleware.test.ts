import { protectedLocalePath } from "./middleware";

describe("protected locale paths", () => {
  it.each([
    ["/en/home", "en"],
    ["/ur/people/participant-id", "ur"],
    ["/en/more/reports", "en"],
  ] as const)("protects %s", (pathname, locale) => {
    expect(protectedLocalePath(pathname)).toEqual({
      locale,
      isProtected: true,
    });
  });

  it.each(["/", "/en/login", "/ur/forgot-password", "/public.svg"])(
    "allows public path %s",
    (pathname) => {
      expect(protectedLocalePath(pathname).isProtected).toBe(false);
    },
  );
});
