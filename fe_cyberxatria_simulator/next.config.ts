import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  const staticExport = phase !== PHASE_DEVELOPMENT_SERVER && process.env.SIMULATOR_STATIC_EXPORT === '1';
  const backend = new URL(process.env.SIMULATOR_BACKEND_URL || 'http://127.0.0.1:8790').origin;

  return {
    devIndicators: false,
    allowedDevOrigins: ['127.0.0.1'],
    turbopack: { root: __dirname },
    ...(staticExport ? {
      output: 'export', distDir: 'out-portable', images: { unoptimized: true },
    } : {
      async rewrites() {
        return [{ source: '/api/:path*', destination: backend + '/api/:path*' }];
      },
    }),
  };
}
