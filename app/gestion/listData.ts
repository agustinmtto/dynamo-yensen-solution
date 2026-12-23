import { byId, clientAccounts, due, searchable, sections, type Item } from "../business";
import { clean } from "../model";

export const listPages = ["resumen", "vehiculos", "stock", "ventas", "clientes", "planes", "cuotas", "cheques", "mecanicos", "movimientos", "trabajos", "precios", "mandatos", "finanzas", "cuentas", "gastos", "creditos", "vencimientos", "agenda"] as const;
export const listPageSize = 30;
export type ListPage = typeof listPages[number];

export function vehicleGroup(page: string, r: Item) {
  if (page === "vehiculos" && r.v.entryType === "Mandato de venta") return 1;
  switch (r.v.state) {
    case "Disponible": return 0;
    case "Reservado": return 2;
    case "En preparación": return 3;
    default: return 4;
  }
}

export function panelList(rows: Item[], page: ListPage, query: string, filter: string) {
  const index = byId(rows);
  const accounts = clientAccounts(rows);
  const base =
    page === "cuentas" || page === "finanzas"
      ? []
      : page === "agenda"
        ? rows.filter(due).sort((a, b) => due(a).localeCompare(due(b)) || a.id.localeCompare(b.id))
        : page === "resumen"
          ? rows.filter(
              (x) => !["precios", "pagos", "controles"].includes(x.kind),
            )
          : page === "stock"
            ? rows.filter(
                (r) =>
                  r.kind === "vehiculos" &&
                  r.v.entryType === "Propio" &&
                  ["Disponible", "Reservado", "En preparación"].includes(
                    String(r.v.state),
                  ),
              )
            : rows.filter((r) => r.kind === page);
  if (page === "vehiculos" || page === "stock")
    base.sort((a, b) =>
      vehicleGroup(page, a) - vehicleGroup(page, b) ||
      String(b.v.date ?? "").localeCompare(String(a.v.date ?? "")) ||
      String(b.v.entryLoadedAt ?? "").localeCompare(String(a.v.entryLoadedAt ?? "")) ||
      a.id.localeCompare(b.id)
    );
  if (!["vehiculos", "stock", "agenda"].includes(page))
    base.sort((a,b) => String(b.v.date ?? "").localeCompare(String(a.v.date ?? "")) || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  const key: Record<string, string> = {
    vehiculos: "state",
    stock: "state",
    mandatos: "status",
    cheques: "category",
    gastos: "category",
    cuotas: "status",
    vencimientos: "status",

    precios: "category",
    movimientos: "shop",
    trabajos: "shop",
    agenda: "kind",
  };
  const facet = (r: Item) =>
    key[page] === "kind" ? sections[r.kind] : String(r.v[key[page]] || "");
  const choices = Array.from(new Set(base.map(facet)))
    .filter(Boolean)
    .sort();
  const q = clean(query);
  const list = base.filter(
    (r) =>
      (!filter ||
        (page === "clientes"
          ? filter === "Con compras"
            ? rows.some((x) => x.kind === "ventas" && x.v.client === r.id)
            : filter === "Con saldo" && accounts.get(r.id)?.positive
          : filter === facet(r))) &&
      (!q ||
        (q.startsWith("#")
          ? clean("#" + r.id) === q
          : searchable(r, index).includes(q)) ||
        (!q.startsWith("#") &&
          page === "clientes" &&
          accounts
            .get(r.id)
            ?.plans.some((p) => searchable(p, index).includes(q)))),
  );
  return { choices, list };
}

export function paginatePanelList(rows: Item[], page: ListPage, query: string, filter: string, requested: number) {
  const { list } = panelList(rows, page, query, filter);
  const total = list.length;
  const pageCount = Math.max(1, Math.ceil(total / listPageSize));
  const current = Math.min(requested, pageCount - 1);
  return { items: list.slice(current * listPageSize, (current + 1) * listPageSize), total, pageCount, current };
}
