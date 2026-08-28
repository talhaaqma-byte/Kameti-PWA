import type { MetadataRoute } from "next";
import {
  PWA_BACKGROUND_COLOR,
  PWA_START_URL,
  PWA_THEME_COLOR,
} from "@/config/pwa";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kameti",
    short_name: "Kameti",
    description: "Private Kameti and loan financial tracking",
    start_url: PWA_START_URL,
    display: "standalone",
    background_color: PWA_BACKGROUND_COLOR,
    theme_color: PWA_THEME_COLOR,
    lang: "en",
    dir: "ltr",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
