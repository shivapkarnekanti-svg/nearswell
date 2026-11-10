import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // The scaffold turned on Cache Components. This app caches in its own server layer
  // (src/lib/cache.ts) and loads data on the client, so the classic model is simpler.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
