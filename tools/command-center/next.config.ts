import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  // Standalone app inside a repo that has its own lockfile.
  turbopack: { root: path.resolve(__dirname) },
};
export default config;
