import assert from "node:assert/strict";
import { test } from "node:test";
import { whatsapp } from "../app/whatsapp";
import { seed, fmt } from "../app/model";

test("Cada unidad abre el contacto Yensen con el modelo, versión, año y kilometraje correctos", () => {
  for (const c of seed().cars) {
    const link = new URL(whatsapp(c));
    assert.equal(link.origin + link.pathname, "https://wa.me/5493562569930");
    const text = link.searchParams.get("text")!;
    assert.doesNotMatch(text, /null|undefined|NaN/);
    if (c.km === null) assert.doesNotMatch(text, /\d km/);
    for (const value of [
      c.name,
      c.version,
      ...(c.year ? [String(c.year)] : []),
      ...(c.km === null ? [] : [fmt(c.km) + " km"]),
      "¿Sigue disponible?",
    ])
      assert.ok(text.includes(value));
  }
});
test("El enlace de financiación conserva los datos y codifica caracteres especiales", () => {
  const car = {
    name: "Prueba & Uno",
    version: "AT + 4x4 #1",
    year: 2024,
    km: 5000,
  };
  const params = new URL(whatsapp(car, "financiacion")).searchParams;
  assert.equal(params.size, 1);
  assert.match(
    params.get("text")!,
    /Prueba & Uno AT \+ 4x4 #1 .*anticipo y cuotas/,
  );
});
test("El contacto del salón y la consulta sin vehículo son independientes del destacado", () => {
  const text = (url: string) => new URL(url).searchParams.get("text")!;
  assert.match(text(whatsapp(undefined, "salon")), /San Guillermo.*horarios/);
  assert.match(text(whatsapp()), /vehículos tienen disponibles/);
});
