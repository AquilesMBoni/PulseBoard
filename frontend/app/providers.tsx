"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useContext, useState, type ReactNode } from "react";
import { AnnouncerProvider } from "@/lib/announcer";

const InitialTheme = createContext("auto");
/** Tema vindo do cookie no servidor (sem "flash" de tema errado). */
export const useInitialTheme = () => useContext(InitialTheme);

export function Providers({ children, initialTheme = "auto" }: { children: ReactNode; initialTheme?: string }) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15_000, retry: 1 },
        },
      })
  );
  return (
    <QueryClientProvider client={qc}>
      <InitialTheme.Provider value={initialTheme}>
        <AnnouncerProvider>{children}</AnnouncerProvider>
      </InitialTheme.Provider>
    </QueryClientProvider>
  );
}
