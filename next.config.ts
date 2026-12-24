import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // One image containing the server and its pruned dependency tree.
  output: "standalone",
  // Keeps `next dev` from writing its own agent block into AGENTS.md, a one-line pointer to CLAUDE.md.
  agentRules: false,
  // Lets two builds run side by side in one checkout without sharing `.next`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // sharp is a native module; bundling it breaks its binary lookup.
  serverExternalPackages: ["sharp", "@node-rs/argon2"],
  async redirects() {
    // Pages that were renamed; keep old bookmarks and shared links working.
    // `/notes/<id>` needs the database to know where it went: app/(app)/notes/[id].
    return [
      { source: "/projects/series", destination: "/upkeep", permanent: true },
      {
        source: "/projects/series/:path*",
        destination: "/upkeep/:path*",
        permanent: true,
      },
      { source: "/projects", destination: "/work", permanent: true },
      {
        source: "/projects/:path*",
        destination: "/work/:path*",
        permanent: true,
      },
      { source: "/notes", destination: "/work?show=done", permanent: true },
      { source: "/notes/new", destination: "/work/new", permanent: true },
      { source: "/notes/:id/edit", destination: "/notes/:id", permanent: true },
      { source: "/more", destination: "/settings", permanent: true },
      { source: "/add", destination: "/work/new", permanent: true },
      { source: "/things", destination: "/fixtures", permanent: true },
      {
        source: "/things/:path*",
        destination: "/fixtures/:path*",
        permanent: true,
      },
      { source: "/people", destination: "/contacts", permanent: true },
      {
        source: "/people/:path*",
        destination: "/contacts/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        // The house guide is reached by a bearer link. Nothing about it should
        // leak through a Referer, be cached by an intermediary, or be indexed.
        source: "/g/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
