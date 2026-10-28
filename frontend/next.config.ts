import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Without this, Next.js walks up looking for a workspace root and can
  // land on an unrelated lockfile outside this project (e.g. one sitting in
  // the parent home directory), which then nests the standalone build under
  // that inferred root instead of frontend/.next/standalone/server.js.
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
