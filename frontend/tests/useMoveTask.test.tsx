import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { type Snapshot } from "@/features/board/model";
import { useMoveTask } from "@/features/board/useMoveTask";
import { AnnouncerProvider } from "@/lib/announcer";
import { server } from "./server";
import { snapshot } from "./fixtures";

const KEY = ["board", "b1"];
const MOVE = { taskId: "t1", toColumnId: "c2", afterId: null, beforeId: null };
const URL = "http://localhost/api/v1/tasks/t1/move";

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  qc.setQueryData(KEY, snapshot());
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}><AnnouncerProvider>{children}</AnnouncerProvider></QueryClientProvider>
  );
  return { qc, ...renderHook(() => useMoveTask("b1"), { wrapper }) };
}
const columnOf = (qc: QueryClient) => qc.getQueryData<Snapshot>(KEY)!.tasks.find((t) => t.id === "t1")!.columnId;

describe("useMoveTask (Optimistic UI)", () => {
  it("move na hora, envia a version vista e anuncia no aria-live (polite)", async () => {
    let body: Record<string, unknown> = {};
    server.use(http.post(URL, async ({ request }) => { body = (await request.json()) as Record<string, unknown>; return HttpResponse.json({ id: "t1", version: 5 }); }));
    const { qc, result } = setup();
    result.current.mutate(MOVE);

    await waitFor(() => expect(columnOf(qc)).toBe("c2")); // otimista
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("PB-1 movido para Em andamento"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(body).toMatchObject({ columnId: "c2", version: 0 });
    expect(qc.getQueryData<Snapshot>(KEY)!.tasks.find((t) => t.id === "t1")!.version).toBe(5); // cache recebe a nova version
  });

  it("em erro 500 reverte o quadro e anuncia com role=alert", async () => {
    server.use(http.post(URL, () => HttpResponse.json({ detail: "falha" }, { status: 500 })));
    const { qc, result } = setup();
    result.current.mutate(MOVE);

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(columnOf(qc)).toBe("c1"); // rollback
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível mover PB-1"));
  });

  it("em 409 reverte e avisa que o cartão foi alterado em outro lugar", async () => {
    server.use(http.post(URL, () => HttpResponse.json({ detail: "conflito" }, { status: 409 })));
    const { qc, result } = setup();
    result.current.mutate(MOVE);

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(columnOf(qc)).toBe("c1");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("foi alterado em outro lugar"));
  });
});
