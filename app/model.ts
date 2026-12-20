import catalog from "./catalog.json";
export const states = [
  "Disponible",
  "En preparación",
  "Reservado",
  "Vendido",
] as const;
export const stages = [
  "Nuevo",
  "Contactado",
  "Visita agendada",
  "Cerrado",
] as const;
export const checkStates = [
  "En cartera",
  "Depositado",
  "Cobrado",
  "Rechazado",
] as const;
export type Task = { date: string; name: string; cost: number };
export type Car = {
  id: string;
  name: string;
  version: string;
  year: number | null;
  km: number | null;
  price: number | null;
  gear: string;
  fuel: string;
  state: (typeof states)[number];
  tasks: Task[];
  photo?: string;
  gallery?: string[];
  note?: string;
  wide?: boolean;
};
export type Client = {
  id: string;
  name: string;
  phone: string;
  note: string;
  car: string;
  stage: (typeof stages)[number];
  source: string;
  follow: string;
};
export type Check = {
  id: string;
  bank: string;
  num: string;
  amount: number;
  due: string;
  client: string;
  status: (typeof checkStates)[number];
  history: string[];
};
export type Data = {
  cars: Car[];
  clients: Client[];
  checks: Check[];
  favorites: string[];
};
export function day(offset = 0, now = new Date()) {
  const s = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(now);
  const d = new Date(s + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
export const dateLabel = (s: string) => s.split("-").reverse().join("/");
export const fmt = (n: number) => n.toLocaleString("es-AR");
export const money = (n: number) => "$ " + fmt(n);
export const available = (cars: Car[]) =>
  cars.filter((c) => c.state === "Disponible");
export const cost = (tasks: Task[]) => tasks.reduce((a, b) => a + b.cost, 0);
export const pending = (ch: Check) =>
  ch.status === "En cartera" || ch.status === "Depositado";
export const dueSoon = (checks: Check[]) =>
  checks
    .filter((c) => pending(c) && c.due <= day(7))
    .sort((a, b) => a.due.localeCompare(b.due));
export const clean = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
export const id = () => crypto.randomUUID();
export function seed(): Data {
  return {
    cars: catalog.map(
      ({ src, name, year, version, gear, fuel, km, note }): Car => {
        const gallery = [1, 2, 3].map(
          (n) => "/catalogo/" + src + "-" + n + ".webp",
        );
        return {
          id: "y-" + src,
          name,
          year,
          version,
          gear,
          fuel,
          km,
          note,
          price: null,
          photo: gallery[0],
          gallery,
          state: "Disponible",
          tasks: [],
        };
      },
    ),
    clients: [],
    checks: [],
    favorites: [],
  };
}
export const priceLabel = (n: Car["price"]) =>
  n === null ? "Precio a consultar" : money(n);
export const unitLabel = (c: Car) =>
  [c.name, c.year ?? c.version].filter(Boolean).join(" · ");
