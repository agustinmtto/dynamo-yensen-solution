import { expect, type Locator, type Page } from "@playwright/test";

export async function login(page: Page, email: string, password: string) {
  await page.goto("/gestion");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Clave de acceso").fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Salir", exact: true }),
  ).toBeVisible();
}

export async function confirmPanel(page: Page, button: Locator, status = 200) {
  const result = page.waitForResponse(
    (r) => r.url().endsWith("/api/panel") && r.request().method() === "POST",
    { timeout: 15000 },
  );
  await button.click();
  const response = await result;
  expect(response.status(), response.ok() ? "" : await response.text()).toBe(
    status,
  );
  return response.json();
}
