import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./server";

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" }); // requisição sem handler = teste falha
  // O código chama fetch("/api/v1/..."): URL relativa não resolve no Node. O ajuste precisa vir DEPOIS do listen(),
  // pois o MSW substitui o fetch global e constrói um Request antes de repassar (relativa = "Invalid URL").
  const intercepted = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    intercepted(typeof input === "string" && input.startsWith("/") ? `http://localhost${input}` : input, init)) as typeof fetch;
});
afterEach(() => { server.resetHandlers(); cleanup(); });
afterAll(() => server.close());
