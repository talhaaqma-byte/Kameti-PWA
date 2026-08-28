import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import {
  PWA_BACKGROUND_COLOR,
  PWA_START_URL,
  PWA_THEME_COLOR,
} from "@/config/pwa";

describe("web app manifest", () => {
  it("exposes installable Kameti metadata", () => {
    const data = manifest();

    expect(data.name).toBe("Kameti");
    expect(data.short_name).toBe("Kameti");
    expect(data.start_url).toBe(PWA_START_URL);
    expect(data.start_url).toBe("/en/home");
    expect(data.display).toBe("standalone");
    expect(data.theme_color).toBe(PWA_THEME_COLOR);
    expect(data.background_color).toBe(PWA_BACKGROUND_COLOR);
    expect(data.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          src: "/icons/icon-192.png",
          sizes: "192x192",
        }),
        expect.objectContaining({
          src: "/icons/icon-512.png",
          sizes: "512x512",
        }),
        expect.objectContaining({
          src: "/icons/icon-maskable-512.png",
          purpose: "maskable",
        }),
      ]),
    );
  });
});
