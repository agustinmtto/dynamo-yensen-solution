import type { Item } from "./business";

export const prototypeVehicles = [
  {
    id: "demo-vehiculo-1",
    brand: "Fiat",
    model: "Cronos",
    name: "Fiat Cronos",
    version: "Drive 1.3",
    year: 2024,
    km: 18000,
    gear: "Manual",
    fuel: "Nafta",
    body: "Sedán",
    color: "Blanco",
    state: "Disponible",
    entryType: "Propio",
    opening: 16000000,
    price: 19500000,
    note: "Unidad ficticia de demostración.",
  },
  {
    id: "demo-vehiculo-2",
    brand: "Fiat",
    model: "Titano",
    name: "Fiat Titano",
    version: "Freedom 4x4",
    year: 2025,
    km: 12000,
    gear: "Manual",
    fuel: "Diésel",
    body: "Pickup",
    color: "Gris",
    state: "Disponible",
    entryType: "Propio",
    opening: 31000000,
    price: 36500000,
    note: "Unidad ficticia de demostración.",
  },
] as const;

export function prototypeRecords(): Item[] {
  const rows: Pick<Item, "id" | "kind" | "v">[] = [
    ...prototypeVehicles.map(({ id, ...v }) => ({ id, kind: "vehiculos", v })),
    {
      id: "demo-cliente-1",
      kind: "clientes",
      v: {
        name: "Cliente de ejemplo",
        car: prototypeVehicles[0].id,
        city: "Córdoba",
        source: "Demostración",
        stage: "Nuevo",
        note: "Contacto ficticio interesado en el Cronos.",
      },
    },
    {
      id: "demo-taller-1",
      kind: "mecanicos",
      v: {
        name: "Taller de ejemplo",
        city: "Córdoba",
        note: "Proveedor ficticio de demostración.",
      },
    },
  ];
  return rows.map((row) => ({ ...row, rev: 1, issue: "", suggest: "" }));
}
