import type { NextConfig } from "next";

// Pages that set `revalidate` are cached in memory only: on disk, with no limit, a crawler walking every roll call would fill
// the machine. A shared cache such as Cloudflare's may serve an old copy for up to a day while a fresh one renders.
const nextConfig: NextConfig = {
  agentRules: false,
  cacheMaxMemorySize: 128 * 1024 * 1024,
  expireTime: 86_400,
  experimental: { isrFlushToDisk: false },
};

export default nextConfig;
