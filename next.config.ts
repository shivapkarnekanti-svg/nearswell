import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // The scaffold turned on Cache Components. This app caches in its own server layer
  // (src/lib/cache.ts) and loads data on the client, so the classic model is simpler.
  // places.json and feeds.json are read from disk at runtime (src/lib/geo.ts, sources/localFeeds.ts).
  // Tell the serverless bundler to ship them with every server route; narrow on purpose, since
  // data/ also holds the large GeoNames source dumps.
  outputFileTracingIncludes: {
    "/*": ["data/places.json", "data/feeds.json"],
  },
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
