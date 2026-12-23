import { cents, percentOf } from "./ars";
import { clean, day, fmt } from "./model";
export type Fields = Record<string, string | number>;
export type Item = {
  id: string;
  kind: string;
  v: Fields;
  sheet?: string;
  loc?: string;
  issue: string;
  suggest: string;
  rev: number;
};
export type PanelAccount = {
  id: string;
  nombre: string;
  version?: number;
  banco?: string | null;
  tipo: "caja" | "banco";
};
export type Store = {
  actor?: string;
  rows: Item[];
  accounts?: PanelAccount[];
  creditors?: { id: string; name: string }[];
  permissions?: string[];
};
export const sections: Record<string, string> = {
  vehiculos: "Vehículos",
  ventas: "Ventas",
  pagos: "Pagos de venta",
  trabajos: "Trabajos",
  precios: "Listas de precios",
  clientes: "Clientes",
  planes: "Planes de clientes",
  cuotas: "Cuotas y cobros",
  cheques: "Cheques",
  mecanicos: "Talleres y proveedores",
  movimientos: "Movimientos de taller",
  cuentas: "Caja y bancos",
  gastos: "Gastos generales",
  mandatos: "Mandatos",
  creditos: "Créditos recibidos",
  vencimientos: "Cuotas de créditos",
};
const forms: Record<string, string> = {
  vehiculos:
    "brand model year km gear fuel state price plate color body entryType opening internal",
  trabajos: "name car shop supplier date amount invoice",
  precios:
    "name category number date yearText plate color extra body amount currency car",
  clientes: "name phone city tax car source stage follow",
  planes: "name client number opening car",
  cuotas:
    "plan operation name status date due amount method account check destination allocation reference",
  cheques:
    "name category amount due status date bank received issuer account beneficiary operationId settlementAccount settlementDate",
  mecanicos: "name phone city tax",
  movimientos:
    "shop operation work charge date name invoice vehicle car amount method check account",
  cuentas:
    "account category operation name date amount received beneficiary operationId",
  gastos: "category name amount date method account check",
  mandatos:
    "car name phone tax date due agreedPrice commissionType commission status saleDate salePrice buyer agreement",
  creditos: "creditor name amount date due account",
  vencimientos:
    "credit operation name due date amount status method account check",
};
export const fields = (kind: string) => [
  ...new Set(((forms[kind] || "") + " note").split(" ")),
];
export const labels: Record<string, string> = {
  name: "Nombre o concepto",
  model: "Modelo",
  modelVersion: "Versión del modelo",
  chassis: "Chasis",
  entryType: "Tipo de ingreso",
  agreedPrice: "Precio acordado (ARS)",
  commissionType: "Modalidad de comisión",
  commission: "Comisión (% o ARS)",
  saleDate: "Fecha de venta",
  salePrice: "Precio final (ARS)",
  agreement: "Acuerdo (referencia)",
  attachment: "Documento del mandato",
  version: "Versión",
  year: "Año",
  yearText: "Año indicado",
  brand: "Marca",
  km: "Kilómetros",
  gear: "Caja",
  fuel: "Combustible",
  state: "Publicación",
  price: "Precio público en ARS",
  plate: "Patente",
  color: "Color",
  body: "Tipo de vehículo",
  opening: "Importe inicial",
  internal: "Nota interna",
  note: "Observaciones",
  file: "Ficha técnica",
  shop: "Taller",
  work: "Arreglo facturado",
  charge: "Factura anterior",
  supplier: "Proveedor indicado",
  date: "Fecha",
  amount: "Importe",
  operation: "Tipo de operación",
  quantity: "Cantidad",
  unitPrice: "Precio por unidad",
  invoice: "Factura",
  number: "Número",
  category: "Tipo",
  extra: "Motor, versión o kilometraje",
  currency: "Moneda",
  phone: "Teléfono",
  city: "Localidad",
  tax: "CUIL/CUIT",
  car: "Vehículo",
  source: "Origen",
  stage: "Seguimiento",
  follow: "Próximo contacto",
  client: "Cliente",
  plan: "Plan de cliente",
  status: "Estado",
  due: "Vencimiento",
  check: "Cheque",
  account: "Cuenta",
  method: "Forma de pago",
  operationId: "Asociar a una operación",
  settlementAccount: "Cuenta de acreditación",
  settlementDate: "Fecha de cobro o débito",
  destination: "Recibe el pago",
  reference: "N.º de cheque entregado al titular",
  allocation: "Imputación",
  bank: "Banco",
  issuer: "Librador",
  received: "Recibido de",
  beneficiary: "Destinatario",
  vehicle: "Vehículo indicado",
  period: "Mes o período",
  buyer: "Titular saliente",
  buyerTax: "CUIL saliente",
  buyerClient: "Cliente saliente",
  outVehicle: "Vehículo saliente",
  outPlate: "Patente saliente",
  outFile: "Ficha saliente",
  credit: "Crédito",
  creditor: "Acreedor",
  movement: "Movimiento",
  reported: "Total de control",
  alternate: "Valor de referencia",
};
const specific: Record<string, Record<string, string>> = {
  vehiculos: {
    name: "Marca y modelo",
    opening: "Costo de ingreso",
    note: "Descripción pública",
  },
  trabajos: {
    name: "Trabajo realizado",
    amount: "Importe facturado",
    date: "Fecha del arreglo",
    invoice: "Número de factura",
  },
  cheques: {
    name: "N.º de cheque / ECHEQ",
    category: "Tipo de cheque",
    received: "Quién lo entrega",
    beneficiary: "Destinatario",
    date: "Fecha de emisión",
    note: "Motivo u operación",
  },
  creditos: { account: "Recibir el capital ahora en", name: "Concepto o nombre del acreedor nuevo" },
  cuotas: {
    amount: "Importe",
    date: "Fecha registrada",
    name: "Concepto o medio",
  },
  planes: {
    name: "Vehículo indicado",
    opening: "Deuda inicial",
    alternate: "Otro saldo informado",
  },
  mecanicos: { alternate: "Resumen de deuda" },
  mandatos: { name: "Titular", date: "Inicio del mandato", buyer: "Comprador" },
  gastos: { name: "Concepto", category: "Categoría" },
  cuentas: {
    received: "Depositante",
    alternate: "Importe sin identificar",
    category: "Motivo",
  },
};
export const label = (kind: string, key: string) =>
  specific[kind]?.[key] || labels[key] || key;
export const links: Record<string, string> = {
  car: "vehiculos",
  work: "trabajos",
  bankMovement: "cuentas",
  charge: "movimientos",
  sale: "ventas",
  tradeCar: "vehiculos",
  outCar: "vehiculos",
  client: "clientes",
  buyerClient: "clientes",
  plan: "planes",
  check: "cheques",
  shop: "mecanicos",
  credit: "creditos",
  movement: "movimientos",
};
export const numeric = [
  "year",
  "price",
  "km",
  "opening",
  "amount",
  "quantity",
  "unitPrice",
  "agreedPrice",
  "commission",
  "salePrice",
];
export const dates = ["date", "due", "follow", "saleDate", "settlementDate"];
export const choices: Record<string, string[]> = {
  state: [
    "En preparación",
    "Disponible",
    "Reservado",
    "Vendido",
    "Fuera de stock",
  ],
  brand: [
    "Audi",
    "BMW",
    "Chery",
    "Chevrolet",
    "Citroën",
    "Dodge",
    "Fiat",
    "Ford",
    "Geely",
    "Gilera",
    "Guerrero",
    "Honda",
    "Hyundai",
    "Isuzu",
    "Iveco",
    "Jeep",
    "Kia",
    "Land Rover",
    "Mercedes-Benz",
    "Mitsubishi",
    "Nissan",
    "Peugeot",
    "RAM",
    "Renault",
    "Suzuki",
    "Toyota",
    "Volkswagen",
    "Volvo",
    "Yamaha",
    "Zanella",
    "Otra",
  ],
  color: [
    "Blanco",
    "Negro",
    "Gris",
    "Plata",
    "Azul",
    "Rojo",
    "Verde",
    "Beige",
    "Marrón",
    "Amarillo",
    "Naranja",
    "Bordó",
    "Violeta",
    "Otro",
  ],
  body: [
    "Auto",
    "Sedán",
    "Hatchback",
    "SUV",
    "Pickup",
    "Furgón",
    "Utilitario",
    "Camión",
    "Motocicleta",
    "Otro",
  ],
  entryType: ["Propio", "Mandato de venta"],
  fuel: ["Nafta", "Diésel", "GNC", "Híbrido", "Eléctrico", "Otro"],
  commissionType: ["Porcentaje", "Importe fijo"],
  "mandatos.status": ["Activo", "Vendido", "Devuelto", "Cancelado", "Vencido"],
  stage: ["Nuevo", "Contactado", "Visita agendada", "Cerrado"],
  gear: ["Manual", "Automática"],
  currency: ["Sin confirmar", "USD", "ARS"],
  "cheques.category": ["Propio", "Tercero"],
  "cheques.status": [
    "Por confirmar",
    "En cartera",
    "Emitido",
    "Entregado",
    "Depositado",
    "Cobrado",
    "Debitado",
    "Rechazado",
    "Anulado",
  ],
  "cuotas.status": ["Registrado"],
  "vencimientos.status": ["Registrado"],
  method: ["Efectivo", "Transferencia", "Cheque", "Pendiente"],
  destination: ["Yensen", "Titular"],
  allocation: ["Automática", "Comisión", "Fondos del titular"],
  "cuentas.category": [
    "Saldo inicial",
    "Ajuste excepcional",
    "Movimiento bancario",
  ],
  "gastos.category": ["Fijo", "Variable", "Inversión", "Comisión"],
};

export const operations: Record<string, [string, string]> = {
  cuotas: ["Cargo al cliente", "Cobro del cliente"],
  movimientos: ["Factura del taller", "Pago al taller"],
  cuentas: ["Ingreso", "Egreso"],
  vencimientos: ["Cargo del crédito", "Pago del crédito"],
};
export function operationFor(r: Item) {
  const pair = operations[r.kind];
  if (!pair) return "";
  return String(r.v.operation || pair[Number(r.v.amount) > 0 ? 0 : 1]);
}
export function signedAmount(r: Item) {
  const n = Number(r.v.amount || 0),
    pair = operations[r.kind];
  return pair ? (operationFor(r) === pair[1] ? -1 : 1) * Math.abs(n) : n;
}
export function readMoney(raw: string) {
  const v = raw.trim().replace(/^\$\s*/, "");
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(v))
    return cents(v.replaceAll(".", "").replace(",", ".")) / 100;
  return /^\d+([.,]\d{1,2})?$/.test(v) ? cents(v.replace(",", ".")) / 100 : NaN;
}
export function workCost(quantity: number, price: number) {
  return (quantity * Math.round(price * 100)) / 100;
}
export const options = (k: string, f: string) =>
  f === "operation"
    ? operations[k]
    : ["body", "color", "brand", "fuel"].includes(f) && k !== "vehiculos"
      ? undefined
      : choices[k + "." + f] || choices[f];
export const byId = (rows: Item[]) => new Map(rows.map((r) => [r.id, r]));
export function title(r: Item, index: Map<string, Item>) {
  const v = r.v,
    owner = index.get(String(v.client || v.shop || v.credit))?.v.name;
  const payer = index.get(String(index.get(String(v.plan))?.v.client))?.v.name;
  const name =
    v.name || v.received || v.beneficiary || v.account || sections[r.kind];
  if (r.kind === "ventas")
    return [index.get(String(v.car))?.v.name || v.name, owner]
      .filter(Boolean)
      .join(" · ");
  if (r.kind === "planes")
    return [owner, v.name, v.number ? "Nº " + v.number : ""]
      .filter(Boolean)
      .join(" · ");
  if (r.kind === "cuotas") return [payer, name].filter(Boolean).join(" · ");
  if (r.kind === "cheques")
    return [
      v.name ? "Nº " + v.name : "Sin número",
      v.account || v.issuer || v.category,
    ]
      .filter(Boolean)
      .join(" · ");
  if (r.kind === "movimientos" || r.kind === "vencimientos")
    return [owner, v.name || v.date].filter(Boolean).join(" · ");
  if (r.kind === "trabajos")
    return [index.get(String(v.car))?.v.name, v.name || "Sin concepto"]
      .filter(Boolean)
      .join(" · ");
  return [name, v.year || v.yearText, v.plate].filter(Boolean).join(" · ");
}
export function sum(rows: Item[], key = "amount") {
  return (
    rows.reduce(
      (total, r) =>
        total +
        (typeof r.v[key] === "number"
          ? Math.round(
              (key === "amount" ? signedAmount(r) : Number(r.v[key])) * 100,
            )
          : 0),
      0,
    ) / 100
  );
}
export function balance(r: Item, rows: Item[]) {
  const key = (
    {
      planes: "plan",
      mecanicos: "shop",
      creditos: "credit",
      vehiculos: "car",
    } as Record<string, string>
  )[r.kind];
  if (!key) return;
  const type = (
    {
      planes: "cuotas",
      mecanicos: "movimientos",
      creditos: "vencimientos",
      vehiculos: "trabajos",
    } as Record<string, string>
  )[r.kind];
  const list = rows.filter(
    (x) =>
      x.kind === type &&
      x.v[key] === r.id &&
      (!["cuotas", "vencimientos"].includes(type) ||
        x.v.status === "Registrado"),
  );
  if (type === "trabajos" && !list.some((x) => typeof x.v.amount === "number"))
    return;
  const billed =
    r.kind === "mecanicos"
      ? rows.filter(
          (x) =>
            x.kind === "trabajos" &&
            x.v.shop === r.id &&
            x.v.billing === "Facturado",
        )
      : [];
  const initial =
    type === "trabajos" ? 0 : r.kind === "creditos" ? r.v.amount : r.v.opening;
  if (initial == null && !list.length && !billed.length)
    return r.kind === "mecanicos" ? 0 : undefined;
  return (
    (Math.round(Number(initial || 0) * 100) +
      Math.round(sum(list) * 100) +
      Math.round(sum(billed) * 100)) /
    100
  );
}
export function amountLabel(n: unknown, unit = "") {
  return typeof n === "number"
    ? [unit, fmt(n)].filter(Boolean).join(" ")
    : "Sin importe";
}
export function related(r: Item, rows: Item[]) {
  const pointsTo = (from: Item, target: Item) =>
    from.v.operationId === target.id ||
    Object.keys(links).some((key) =>
      from.v[key] === target.id &&
      (!["clientes", "mecanicos"].includes(target.kind) || links[key] === target.kind),
    );
  const children = new Set(
    rows
      .filter(
        (x) =>
          r.kind === "clientes" && x.kind === "planes" && x.v.client === r.id,
      )
      .map((x) => x.id),
  );
  return rows.filter(
    (x) =>
      x.id !== r.id &&
      x.kind !== "controles" &&
      (pointsTo(r, x) ||
        pointsTo(x, r) ||
        (children.size > 0 && Object.keys(links).some((k) => children.has(String(x.v[k]))))),
  );
}
export const mandateIsOpen = (r: Item) =>
  r.v.mandateState !== undefined ? r.v.mandateState === "activo" : r.v.status === "Activo" || r.v.status === "Vencido";

export const stockCanOperate = (r: Item) =>
  r.kind === "vehiculos" &&
  ["Disponible", "Reservado", "En preparación"].includes(String(r.v.state)) &&
  r.v.mandateAvailable !== 0;

export function chequeStatus(r: Item, today = day()) {
  const status = String(r.v.status);
  if (["En cartera", "Depositado", "Emitido", "Entregado"].includes(status)) {
    if (r.v.due && String(r.v.due) < today) return "Vencido";
    if (status === "Depositado") return "En cartera";
  }
  return status;
}
export function due(r: Item) {
  // Un crédito de PostgreSQL ya tiene su propia cuota en Agenda.
  if (r.kind === "creditos" && r.v.receivable != null) return "";
  if (
    [
      "Anulado",
      "Registrado",
      "Debitado",
      "Cobrado",
      "Rechazado",
      "Vendido",
      "Devuelto",
      "Cancelado",
      "Vencido",
    ].includes(String(r.v.status))
  )
    return "";
  return String(r.v.due || (r.v.stage !== "Cerrado" && r.v.follow) || "");
}
export const soon = (rows: Item[]) =>
  rows
    .filter((r) => due(r) && due(r) <= day(7))
    .sort((a, b) => due(a).localeCompare(due(b)));
export const searchable = (r: Item, index: Map<string, Item>) =>
  clean(
    [
      title(r, index),
      ...Object.entries(r.v)
        .filter(([k]) => k !== "photo" && k !== "agreementFile")
        .map(([, v]) => v),
      r.issue,
      ...Object.keys(links).map((f) => index.get(String(r.v[f]))?.v.name),
    ].join(" "),
  );

export function clientAccounts(rows: Item[]) {
  const clients = new Map<
    string,
    {
      plans: Item[];
      entries: Item[];
      pending: boolean;
      positive: boolean;
      net: number;
    }
  >();
  for (const r of rows)
    if (r.kind === "clientes")
      clients.set(r.id, {
        plans: [],
        entries: [],
        pending: !!r.issue,
        positive: false,
        net: 0,
      });
  for (const p of rows.filter((r) => r.kind === "planes")) {
    const c = clients.get(String(p.v.client));
    if (!c) continue;
    const entries = rows.filter(
      (r) => r.kind === "cuotas" && r.v.plan === p.id,
    );
    const net = balance(p, rows) ?? 0;
    c.plans.push(p);
    c.entries.push(...entries);
    c.positive ||= net > 0;
    c.net = Math.round((c.net + net) * 100) / 100;
    c.pending ||=
      !!p.issue ||
      entries.some((x) => x.issue || x.v.status === "Por confirmar");
  }
  return clients;
}

export const moneyFields = [
  "amount",
  "price",
  "opening",
  "unitPrice",
  "agreedPrice",
  "commission",
  "salePrice",
];
export const mandateFields = [
  "name",
  "phone",
  "tax",
  "date",
  "due",
  "agreedPrice",
  "commissionType",
  "commission",
  "agreement",
];
export function requiredFields(kind: string, v: Fields) {
  const base: Record<string, string[]> = {
    vehiculos: ["brand", "model", "body", "gear", "state", "entryType"],
    trabajos: ["car", "name", "shop", "date", "amount"],
    clientes: ["name"],
    mecanicos: ["name"],
    planes: ["client", "opening"],
    cuotas: ["plan", "operation", "status"],
    vencimientos: ["credit", "operation", "status"],
    cheques: ["name", "category", "status", "due", "amount"],
    movimientos: ["shop", "operation", "date", "amount"],
    cuentas: ["account", "operation", "amount", "date"],
    gastos: ["name", "category", "amount", "date", "method"],
    precios: ["name", "currency", "amount"],
    creditos: ["name", "amount"],
    mandatos: [
      "car",
      "name",
      "phone",
      "tax",
      "date",
      "agreedPrice",
      "commissionType",
      "commission",
      "status",
    ],
  };
  const out = [...(base[kind] || [])];
  if (kind === "vehiculos" && v.entryType === "Mandato de venta") out.push("plate");
  if (kind === "cheques" && v.category === "Tercero") out.push("bank");
  if (["cuotas", "vencimientos"].includes(kind) && v.status === "Registrado")
    out.push("amount", "date");
  if (["cuotas", "vencimientos"].includes(kind) && v.status === "Programado")
    out.push("due");
  if (kind === "mandatos" && v.status === "Vendido")
    out.push("saleDate", "salePrice", "buyer");
  return out;
}
export function formatMoneyInput(value: string) {
  const clean = value.replace(/[^0-9,]/g, "");
  const [integer, ...decimals] = clean.split(",");
  const whole = integer
    .replace(/^0+(?=[0-9])/, "")
    .replace(/\B(?=([0-9]{3})+(?![0-9]))/g, ".");
  return whole + (decimals.length ? "," + decimals.join("").slice(0, 2) : "");
}
export function moneyInputValue(value: unknown) {
  return typeof value === "number"
    ? value.toLocaleString("es-AR", { maximumFractionDigits: 2 })
    : "";
}

export type InterestMode = "Sin interés" | "Porcentaje" | "Monto fijo";
export function financingTotals(
  baseCents: number,
  paidCents: number,
  mode: InterestMode,
  value: number,
) {
  const principal = baseCents - paidCents;
  const interest =
    principal > 0
      ? mode === "Porcentaje"
        ? percentOf(principal, value)
        : mode === "Monto fijo"
          ? cents(value)
          : 0
      : 0;
  return {
    principal,
    interest,
    final: baseCents + interest,
    financed: principal + interest,
  };
}
export function workshopPaid(item: Item, rows: Item[], exclude?: string) {
  const link = item.kind === "trabajos" ? "work" : "charge";
  return -sum(
    rows.filter(
      (x) =>
        x.kind === "movimientos" &&
        operationFor(x) === "Pago al taller" &&
        x.v[link] === item.id &&
        x.id !== exclude,
    ),
  );
}
export function workshopOutstanding(
  item: Item,
  rows: Item[],
  exclude?: string,
) {
  return (
    Math.round(
      (Number(item.v.amount || 0) - workshopPaid(item, rows, exclude)) * 100,
    ) / 100
  );
}

export function workshopTotals(shop: Item, rows: Item[]) {
  const payments = rows.filter(
    (x) =>
      x.kind === "movimientos" &&
      x.v.shop === shop.id &&
      operationFor(x) === "Pago al taller",
  );
  const paid = -sum(payments);
  const net = balance(shop, rows) || 0;
  return { paid, billed: Math.round((net + paid) * 100) / 100, net };
}
