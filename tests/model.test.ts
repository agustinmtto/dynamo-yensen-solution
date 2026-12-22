import { test } from "node:test";
import assert from "node:assert/strict";
import { prototypeRecords } from "../app/prototype";
import { links, requiredFields } from "../app/business";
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

test("La demostración contiene únicamente cuatro registros íntegros y un catálogo ficticio", () => {
  const { cars, clients } = seed();
  const records = prototypeRecords();
  assert.equal(records.length, 4);
  assert.equal(new Set(records.map((r) => r.id)).size, 4);
  assert.equal(cars.length, 2);
  assert.deepEqual(
    cars.map((c) => c.id),
    records.filter((r) => r.kind === "vehiculos").map((r) => r.id),
  );
  assert.ok(
    cars.every(
      (c) =>
        c.price! > 0 &&
        c.year! > 0 &&
        c.km! >= 0 &&
        !c.tasks.length &&
        c.id.startsWith("demo-") &&
        !c.photo &&
        !c.gallery,
    ),
  );
  for (const r of records) {
    assert.ok(!r.issue && !r.suggest && !r.sheet && !r.loc);
    assert.ok(
      requiredFields(r.kind, r.v).every(
        (key) => r.v[key] != null && r.v[key] !== "",
      ),
    );
    for (const [key, kind] of Object.entries(links)) {
      if (r.v[key])
        assert.ok(
          records.some((item) => item.id === r.v[key] && item.kind === kind),
        );
    }
  }
  assert.deepEqual(
    [...new Set(records.map((r) => r.kind))],
    ["vehiculos", "clientes", "mecanicos"],
  );
  assert.equal(clients.length, 0);
  assert.equal(seed().checks.length, 0);
});
