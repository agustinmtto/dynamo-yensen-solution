import { expect, test } from "@playwright/test";
import { commercialUser } from "./commercial-user";
import { login } from "./gestion-ui";

const removed = [
  "/personas",
  "/stock",
  "/caja",
  "/comercio",
  "/comercio/pagos",
  "/informes",
  "/publicaciones",
];

test("Las pantallas auxiliares siguen retiradas incluso con una sesión administrativa", async ({
  page,
  request,
}) => {
  for (const path of removed) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(
      404,
    );
  }
  const { email, password } = await commercialUser(page);
  await login(page, email, password);
  for (const path of removed) {
    expect(
      (await page.request.get(path, { maxRedirects: 0 })).status(),
      path,
    ).toBe(404);
  }
  for (const path of [
    "/gestion",
    "/gestion#finanzas",
    "/personas/equipo",
    "/personas/clave",
    "/",
  ]) {
    await page.goto(path);
    await expect(
      page.locator(removed.map((url) => 'a[href="' + url + '"]').join(",")),
    ).toHaveCount(0);
  }
});
