import { test, expect, type Locator, type Page } from "@playwright/test";

const general =
  "Estoy buscando un auto. ¿Me cuentan qué vehículos tienen disponibles?";
const salon =
  "Me gustaría visitar el salón de San Guillermo. ¿Me pasan la dirección y los horarios de atención?";
const availability = (unit: string) =>
  "Vi el " +
  unit +
  " en su web. ¿Sigue disponible? ¿Me podrían pasar el precio actualizado y más fotos?";
const finance = (unit?: string) =>
  "Me interesa conocer las opciones de financiación" +
  (unit ? " para el " + unit : "") +
  ". ¿Qué anticipo y cuotas ofrecen?";
const car = {
  id: "privado-1",
  name: "Fiat Cronos",
  version: "Drive + AT",
  year: 2024,
  km: 18000,
  gear: "Automática",
  fuel: "Nafta",
  state: "Disponible",
  price: null,
};
const second = {
  ...car,
  id: "privado-2",
  name: "Fiat Titano",
  version: "4x4 & AT",
  year: null,
  km: 0,
};
const firstText = "Fiat Cronos Drive + AT 2024 18.000 km";
const secondText = "Fiat Titano 4x4 & AT 0 km";

async function link(container: Locator, message: string) {
  const anchor = container.locator('a[href^="https://wa.me/"]');
  await expect(anchor).toBeVisible();
  await expect(anchor).toHaveAttribute("target", "_blank");
  await expect(anchor).toHaveAttribute("rel", "noopener noreferrer");
  await expect(anchor).toHaveAttribute(
    "href",
    "https://wa.me/5493562569930?text=" +
      encodeURIComponent("¡Hola, Yensen! " + message),
  );
}
async function catalog(page: Page) {
  let response: unknown = [car, second];
  const unexpected: string[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    // El HTML inicial puede incluir fotos públicas antes de cargar el catálogo simulado.
    if (
      req.method() === "GET" &&
      req.resourceType() === "image" &&
      url.origin === new URL(page.url()).origin &&
      /^\/api\/catalogo\/foto\/[a-f0-9-]{36}$/.test(url.pathname) &&
      !url.search
    )
      return route.continue();
    if (req.method() !== "GET" || url.pathname !== "/api/catalogo") {
      unexpected.push(req.method() + " " + req.url());
      return route.abort();
    }
    return route.fulfill({
      status: response === null ? 503 : 200,
      json: response,
    });
  });
  await page.goto("/");
  await expect(page.locator("#stock article")).toHaveCount(2);
  return {
    unexpected,
    set(value: unknown) {
      response = value;
    },
  };
}

test("Los enlaces generales, de ficha, destacados y financiación usan solo texto público", async ({
  page,
}) => {
  const { unexpected } = await catalog(page);
  const header = page.locator("header");
  await link(header, general);
  await link(page.locator("#nosotros"), salon);
  await link(page.locator(".intro"), availability(firstText));
  await page.getByRole("button", { name: "Vehículo siguiente" }).click();
  await link(page.locator(".intro"), availability(secondText));
  await link(header, general);
  const cards = page.locator("#stock article");
  await link(cards.nth(0), availability(firstText));
  await link(cards.nth(1), availability(secondText));
  await cards.first().locator(".cardButton").click();
  const dialog = page.getByRole("dialog");
  await link(dialog, availability(firstText));
  await dialog.getByText("Consultar por financiación").click();
  await link(dialog, finance(firstText));
  await expect(dialog.locator("form")).toHaveCount(0);
  await dialog.getByLabel("Cerrar", { exact: true }).click();
  await cards.last().locator(".cardButton").click();
  await link(dialog, availability(secondText));
  await expect(dialog.locator("form")).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test("Catálogo vacío, error y recuperación mantienen el contacto general", async ({
  page,
}) => {
  const { set, unexpected } = await catalog(page);
  const stock = page.locator("#stock");
  await stock.getByRole("button", { name: /Guardar Fiat Cronos/ }).click();
  await page.reload();
  await page.getByLabel("Mis favoritos").click();
  await expect(stock.locator("article")).toHaveCount(1);
  await expect(stock.getByText("Fiat Cronos")).toBeVisible();
  set([]);
  await page.reload();
  await expect(stock.getByRole("status")).toHaveText(
    "Por ahora no hay vehículos disponibles.",
  );
  await link(stock, general);
  await page.locator("header").getByText("Financiación").click();
  await link(page.getByRole("dialog"), finance());
  await page.getByRole("dialog").getByLabel("Cerrar", { exact: true }).click();
  set(null);
  await page.reload();
  await expect(stock.getByRole("alert")).toBeVisible();
  await link(stock, general);
  set([second]);
  await stock.getByText("Reintentar").click();
  await expect(stock.getByText("Fiat Titano")).toBeVisible();
  await expect(stock.getByRole("alert")).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test("El menú móvil conserva la consulta general y el acceso al salón", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { unexpected } = await catalog(page);
  await page.getByRole("button", { name: "Menú", exact: true }).click();
  await link(page.getByRole("dialog"), general);
  await page.getByRole("dialog").getByLabel("Cerrar", { exact: true }).click();
  await link(page.locator("#nosotros"), salon);
  await link(page.locator("#stock article").first(), availability(firstText));
  expect(unexpected).toEqual([]);
});

test("El clic abre WhatsApp sin pedir datos personales ni depender de otra lectura", async ({
  page,
  context,
}) => {
  // Interceptar la primera navegación de la nueva pestaña antes de salir del equipo.
  await context.route("https://wa.me/**", (route) =>
    route.fulfill({ contentType: "text/plain", body: "Destino de prueba" }),
  );
  const { unexpected } = await catalog(page);
  await page.locator("#stock article").first().locator(".cardButton").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Consultar por financiación").click();
  const link = dialog.getByRole("link", { name: /Financiación por WhatsApp/ });
  const destination = await link.getAttribute("href");
  const popup = context.waitForEvent("page", { timeout: 10000 });
  await link.click();
  const tab = await popup;
  await expect(tab).toHaveURL(destination!);
  await expect(tab.locator("body")).toHaveText("Destino de prueba");
  expect(new URL(tab.url()).searchParams.get("text")).toBe(
    "¡Hola, Yensen! " + finance(firstText),
  );
  await expect(dialog.locator("textarea")).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
