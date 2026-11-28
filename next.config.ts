import type { NextConfig } from "next";

// Static export for GitHub Pages. The site is served from /PODS on GitHub Pages,
// so the build sets PAGES_BASE_PATH=/PODS there. Local `npm run dev` leaves it empty.
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  // Tailwind is compiled by postcss.config.mjs, which both bundlers read. A Turbopack-only CSS rule
  // here would run Tailwind a second time, so there is none.
};

export default nextConfig;
