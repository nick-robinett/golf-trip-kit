import type { NextConfig } from "next";

// This app sits inside another project's folder (Desktop\Dev), so pin the root here
// to stop Next.js from picking up that project's files and settings.
const config: NextConfig = {
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
};

export default config;
