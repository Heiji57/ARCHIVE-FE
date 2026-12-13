import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config";

// vite.config.ts 의 resolve.alias("@" → src)를 그대로 쓴다.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      include: ["src/**/*.test.{ts,tsx}"],
      environment: "node",
      // 실제 모드(API 켜짐) 기준으로 서버 기능 플래그를 검사한다.
      env: { VITE_USE_API: "true" },
    },
  }),
);
