import path from "node:path";
import { defineConfig } from "vitest/config";
export default defineConfig({
  esbuild: { jsx: "automatic" }, // o tsconfig usa "preserve" (Next); aqui o esbuild precisa transformar o JSX
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: { environment: "jsdom", setupFiles: ["./tests/setup.ts"], include: ["tests/**/*.test.{ts,tsx}"], restoreMocks: true },
});
