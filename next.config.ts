import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@anthropic-ai/sdk", "ffmpeg-static"],
  // The render function needs the FFmpeg binary and the fonts on Vercel.
  outputFileTracingIncludes: {
    "/api/jobs/**": ["./node_modules/ffmpeg-static/ffmpeg", "./fonts/**/*", "./public/music/**/*"],
    "/api/preview": ["./node_modules/ffmpeg-static/ffmpeg", "./fonts/**/*"],
    "/api/fonts/**": ["./fonts/**/*"],
    // The blog is refreshed every hour (scheduled posts come out on their day), so its pages read the posts at run time too.
    "/blog": ["./content/blog/**/*"],
    "/blog/**": ["./content/blog/**/*", "./public/blog/art/**/*"],
    "/sitemap.xml": ["./content/blog/**/*"],
  },
};

export default nextConfig;
