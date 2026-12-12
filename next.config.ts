import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@anthropic-ai/sdk", "ffmpeg-static"],
  // The render function needs the FFmpeg binary and the fonts on Vercel.
  outputFileTracingIncludes: {
    "/api/jobs/**": ["./node_modules/ffmpeg-static/ffmpeg", "./fonts/**/*", "./public/music/**/*"],
    "/api/preview": ["./node_modules/ffmpeg-static/ffmpeg", "./fonts/**/*"],
    "/api/fonts/**": ["./fonts/**/*"],
  },
};

export default nextConfig;
