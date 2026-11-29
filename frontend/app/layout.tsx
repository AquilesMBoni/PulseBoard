import "./globals.css";
import "../styles/tokens.css";
import "../styles/kanban.css";
import "../styles/shell.css";
import "../styles/assistant.css";
import "../styles/team.css";
import { Geist, Geist_Mono, Nunito } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Providers } from "./providers";
import { APP_VERSION } from "@/lib/version";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Fonte arredondada para títulos: combina com o visual de "massinha" (claymorphism)
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], weight: ["600", "700", "800"] });

export const metadata = {
  title: `PulseBoard v${APP_VERSION} — Kanban acessível`,
  description: "Kanban full-stack com Next.js, Spring Boot e SQLite: acessível (WCAG 2.2 AA), com assistente e segurança por hash.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get("pb_theme")?.value ?? "auto";
  return (
    <html
      lang="pt-BR"
      data-theme={theme === "auto" ? undefined : theme}
      className={`${geistSans.variable} ${geistMono.variable} ${nunito.variable}`}
    >
      <body>
        <a href="#main" className="sr-only">Ir para o conteúdo</a>
        <Providers initialTheme={theme}>
          <main id="main">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
