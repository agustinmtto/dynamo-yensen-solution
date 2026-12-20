import { existsSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  available,
  clean,
  cost,
  day,
  dueSoon,
  seed,
  states,
} from "../app/model";
test("Únicamente la unidad disponible aparece en el portal", () => {
  const car = seed().cars[0];
  const copies = states.map((state) => ({ ...car, state }));
  assert.deepEqual(available(copies), [car]);
});
test("La ficha suma trabajos por vehículo independientemente del precio", () => {
  const { cars } = seed();
  cars[0].tasks.push({ date: day(), name: "Inspección", cost: 222500 });
  assert.equal(cost(cars[0].tasks), 222500);
  assert.equal(cost(cars[1].tasks), 0);
  assert.equal(
    cost([...cars[0].tasks, { name: "Alineación", date: day(), cost: 50000 }]),
    272500,
  );
});
test("Incluye pendientes vencidos y hasta el séptimo día inclusive, sin cobros ni rechazos", () => {
  const one: import("../app/model").Check = {
    id: "one",
    bank: "",
    num: "",
    client: "",
    amount: 1,
    due: day(),
    status: "En cartera",
    history: [],
  };
  assert.deepEqual(
    dueSoon([
      { ...one, due: day(7), status: "Depositado" },
      { ...one, due: day(-1) },
      { ...one, due: day(8) },
      { ...one, status: "Cobrado" },
      { ...one, status: "Rechazado" },
    ]).map((x) => x.due),
    [day(-1), day(7)],
  );
});
test("La fecha respeta medianoche de Argentina y cambio de año", () => {
  const now = new Date("2027-01-01T01:00:00.000Z");
  assert.equal(day(0, now), "2026-12-31");
  assert.equal(day(1, now), "2027-01-01");
});
test("Búsqueda ignora tildes, espacios laterales y mayúsculas", () =>
  assert.equal(clean("  DIÉSEL "), "diesel"));

test("El catálogo muestra las 23 publicaciones y sus 69 imágenes sin inventar precios o trabajos", () => {
  const { cars, clients } = seed();
  assert.equal(cars.length, 23);
  assert.equal(new Set(cars.map((c) => c.id)).size, 23);
  assert.equal(cars.filter((c) => c.km === 0).length, 2);
  assert.equal(cars.filter((c) => c.year === null).length, 3);
  assert.ok(
    cars.every(
      (c) =>
        c.price === null &&
        !c.tasks.length &&
        c.gallery?.length === 3 &&
        c.photo === c.gallery[0] &&
        !c.name.includes("208"),
    ),
  );
  const urls = new Set(cars.flatMap((c) => c.gallery!));
  assert.equal(urls.size, 69);
  for (const path of urls) assert.ok(existsSync("public" + path));
  assert.equal(clients.length, 0);
  assert.equal(seed().checks.length, 0);
});
