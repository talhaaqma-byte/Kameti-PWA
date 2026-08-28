import { vi } from "vitest";

const createBrowserClient = vi.fn(() => ({ auth: {} }));

vi.mock("@supabase/ssr", () => ({
  createBrowserClient,
}));

describe("browser Supabase client", () => {
  beforeEach(() => {
    vi.resetModules();
    createBrowserClient.mockClear();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "public-anon-key";
  });

  it("creates one browser client instance", async () => {
    try {
      const { getBrowserSupabase } = await import("./browser");

      expect(getBrowserSupabase()).toBe(getBrowserSupabase());
      expect(createBrowserClient).toHaveBeenCalledTimes(1);
      expect(createBrowserClient).toHaveBeenCalledWith(
        "https://example.supabase.co",
        "public-anon-key",
      );
    } catch (error: unknown) {
      throw new Error("Browser Supabase client test failed.", {
        cause: error,
      });
    }
  });
});
