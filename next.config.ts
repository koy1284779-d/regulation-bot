import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // 배포(Vercel) 때 채팅 API가 읽는 규정 문서 파일도 함께 올라가게 한다.
  outputFileTracingIncludes: {
    "/api/chat": ["./data/regulations/**/*"],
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
