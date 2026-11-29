import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function enterDemo(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Usar dados de exemplo" }).click();
  await page.waitForURL(/\/boards\//);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}
const wcag = (page: Page) => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);

test.describe("acessibilidade (axe, WCAG 2.2 AA)", () => {
  test("tela de login", async ({ page }) => {
    await page.goto("/login");
    expect((await wcag(page).analyze()).violations).toEqual([]);
  });
  for (const scheme of ["light", "dark"] as const) {
    test(`quadro no tema Automático com sistema ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await enterDemo(page);
      expect((await wcag(page).analyze()).violations).toEqual([]);
    });
  }
});

test("mover cartão sem arrastar: botão ↓ e anúncio em aria-live (WCAG 2.5.7)", async ({ page }) => {
  await enterDemo(page);
  const down = page.getByRole("button", { name: /^Mover APP-1 para baixo$/ });
  const up = page.getByRole("button", { name: /^Mover APP-1 para cima$/ });
  await (await down.isEnabled() ? down : up).click();
  await expect(page.locator('[role="status"]').filter({ hasText: /APP-1 movido para/ })).toBeVisible({ timeout: 5_000 });
});

test("falha da API reverte e avisa com role=alert", async ({ page }) => {
  await enterDemo(page);
  await page.route("**/api/v1/tasks/*/move", (route) => route.fulfill({ status: 500, json: { detail: "falha simulada" } }));
  const down = page.getByRole("button", { name: /^Mover APP-1 para baixo$/ });
  const up = page.getByRole("button", { name: /^Mover APP-1 para cima$/ });
  await (await down.isEnabled() ? down : up).click();
  await expect(page.getByRole("alert").filter({ hasText: /Não foi possível mover APP-1/ })).toBeAttached();
});

test.describe("v4: paleta de comandos e assistente", () => {
  test("paleta entende busca sem acento e aplica o tema escuro", async ({ page }) => {
    await enterDemo(page);
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox", { name: "Buscar comando ou cartão" }).fill("escuro");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(400); // fim das transições de cor
    expect((await wcag(page).analyze()).violations).toEqual([]);
  });

  test("assistente resume o quadro e o painel passa no axe", async ({ page }) => {
    await enterDemo(page);
    await page.getByRole("button", { name: "Assistente", exact: true }).click();
    await page.getByLabel("Sua pergunta").fill("resumo do quadro");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("log")).toContainText("Resumo de");
    expect((await wcag(page).analyze()).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Assistente", exact: true })).toBeFocused();
  });
});

test.describe("v4.1: equipe", () => {
  test("demo tem equipe, chat e notificações, e as telas passam no axe", async ({ page }) => {
    await enterDemo(page);
    await expect(page.locator(".pulse-profile strong")).toHaveText("Maracujá");
    await page.getByRole("button", { name: /Equipe: / }).click();
    await expect(page.getByText("Ana Souza").first()).toBeVisible();
    expect((await wcag(page).analyze()).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^Chat da equipe/ }).first().click();
    await expect(page.locator(".mention").first()).toBeVisible();
    expect((await wcag(page).analyze()).violations).toEqual([]);
  });

  test("outra conta no mesmo navegador não vê nada da anterior", async ({ page }) => {
    await enterDemo(page);
    await page.getByRole("button", { name: "Sair" }).click();
    await page.waitForURL(/\/login/);
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.getByLabel("Nome de exibição").fill("Pessoa Nova");
    await page.getByLabel("E-mail").fill(`e2e-${Date.now()}@teste.com`);
    await page.locator("input[name=password]").fill("frase longa e segura");
    await page.getByRole("button", { name: "Cadastrar e entrar" }).click();
    await page.waitForURL(/\/boards\//);
    await expect(page.locator(".pulse-profile strong")).toHaveText("Pessoa Nova");
    await expect(page.getByText("Lançamento App Mobile v2.0")).toHaveCount(0);
  });
});
