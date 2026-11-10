import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nearswell",
    short_name: "Nearswell",
    description: "What's rising near you.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#5b3df5",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
