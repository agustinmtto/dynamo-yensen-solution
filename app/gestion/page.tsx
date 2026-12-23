"use client";
async function readPhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(bitmap.width, 900);
  canvas.height = (canvas.width * bitmap.height) / bitmap.width;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.8);
}

import { acknowledge, PanelActor, pendingNotice, usePanelCommand } from "./usePanelCommand";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Plus,
  Search,
  RefreshCw,
  LogOut,
  LockKeyhole,
  LayoutGrid,
  CarFront,
  Users,
  Landmark,
  Wrench,
  ReceiptText,
  Bookmark,
  BookmarkCheck,
} from "lucide-react";
import { Logo, Modal, Gallery, Photo, values } from "../shared";
import { day, dateLabel, clean, type Car } from "../model";
import {
  clientAccounts,
  operations,
  workshopOutstanding,
  workshopPaid,
  workshopTotals,
  requiredFields,
  formatMoneyInput,
  moneyInputValue,
  mandateFields,
  moneyFields,
  operationFor,
  readMoney,
  amountLabel,
  balance,
  byId,
  dates,
  due,
  fields,
  label,
  links,
  numeric,
  options,
  related,
  searchable,
  sections,
  sum,
  title,
  type Store,
  type Item,
  type Fields,
} from "../business";
import {
  financeSummary,
  chequeType,
  operationKinds,
  cashOperationKinds,
  operationOrigin,
  saleOf,
  saleEconomics,
} from "../finance";
import { SaleWizard, SaleDetails } from "./Sales";
import { Dashboard } from "./Dashboard";
import { CountUp } from "./CountUp";
import { tracksClient } from "./dashboardData";
import { FinanceDashboard } from "./FinanceDashboard";
import { CashAccounts } from "./CashAccounts";
import "./admin.css";
import "./dashboard.css";
import "./finance-dashboard.css";
import "./cash-accounts.css";
import "./mobile.css";
const pages = {
  resumen: "Inicio",
  vehiculos: "Vehículos",
  stock: "Stock actual",
  ventas: "Ventas",
  clientes: "Clientes",
  planes: "Planes de clientes",
  cuotas: "Cuotas y cobros",
  cheques: "Cheques",
  mecanicos: "Talleres y proveedores",
  movimientos: "Movimientos de taller",
  trabajos: "Trabajos",
  precios: "Listas de precios",
  mandatos: "Mandatos",
  finanzas: "Finanzas",
  cuentas: "Caja y bancos",
  gastos: "Gastos generales",
  creditos: "Créditos recibidos",
  vencimientos: "Cuotas de créditos",
  agenda: "Agenda",
};

type Page = keyof typeof pages;
const areas: {
  id: Page;
  name: string;
  icon: typeof Users;
  tabs: Partial<Record<Page, string>>;
}[] = [
  {
    id: "resumen",
    name: "Inicio",
    icon: LayoutGrid,
    tabs: {
      resumen: "Resumen",
      agenda: "Agenda",
    },
  },
  {
    id: "vehiculos",
    name: "Vehículos",
    icon: CarFront,
    tabs: {
      vehiculos: "Todos los vehículos",
      stock: "Stock actual",
      mandatos: "Mandatos",
    },
  },
  {
    id: "ventas",
    name: "Ventas",
    icon: ReceiptText,
    tabs: { ventas: "Ventas" },
  },
  {
    id: "clientes",
    name: "Clientes",
    icon: Users,
    tabs: { clientes: "Clientes" },
  },
  {
    id: "trabajos",
    name: "Taller",
    icon: Wrench,
    tabs: {
      trabajos: "Arreglos",
      mecanicos: "Talleres",
    },
  },

  {
    id: "finanzas",
    name: "Finanzas",
    icon: Landmark,
    tabs: {
      finanzas: "Resumen",
      gastos: "Gastos generales",
      cuentas: "Caja y bancos",
      creditos: "Créditos recibidos",
      cheques: "Cheques",
    },
  },
];
const actions: Record<string, string> = {
  clientes: "Nuevo cliente",
  mecanicos: "Nuevo taller",
  vehiculos: "Nuevo vehículo",
  cuotas: "Registrar cargo o cobro",
  cheques: "Nuevo cheque",
  trabajos: "Nuevo arreglo",
  movimientos: "Registrar pago a taller",
  creditos: "Nuevo crédito",
  vencimientos: "Registrar cargo o pago",
  cuentas: "Saldo inicial o ajuste",
  gastos: "Nuevo gasto",
};

function access(store: Store) {
  const has = (...codes: string[]) =>
    codes.every((c) => store.permissions?.includes(c));
  const canCreate = (kind: string) => {
    switch (kind) {
      case "cheques":
        return has("caja.ver", "cheques.conciliar");
      case "cuentas":
        return has("caja.ver", "caja.ajustar");
      case "trabajos":
        return has(
          "comercio.ver",
          "obligaciones.registrar",
          "stock.ver",
          "personas.ver",
        );
      case "gastos":
      case "creditos":
        return has("comercio.ver", "obligaciones.registrar", "personas.ver");
      case "movimientos":
      case "vencimientos":
        return has("comercio.ver", "obligaciones.pagar", "caja.ver");
      case "cuotas":
        return has("comercio.ver", "planes.cobrar", "caja.ver");
      case "ventas":
        return has(
          "comercio.ver",
          "ventas.registrar",
          "stock.ver",
          "personas.ver",
          "caja.ver",
        );
      default:
        return true;
    }
  };
  return { has, canCreate };
}
const api = "/api/panel";
async function request(data?: unknown) {
  const res = await fetch(
    api,
    data
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-peticion": crypto.randomUUID(),
          },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  const value = await res.json();
  if (!res.ok) throw new Error(value.error || "No se pudo guardar.");
  return value;
}

function publicCar(r: Item) {
  return {
    name: "",
    version: "",
    year: null,
    km: null,
    price: null,
    gear: "",
    fuel: "",
    state: "Disponible",
    ...r.v,
    id: r.id,
    tasks: [],
  } as Car;
}
function blank(kind: string, v: Fields = {}): Item {
  return {
    kind,
    id: "",
    v,
    rev: 0,

    issue: "",
    suggest: "",
  };
}
function msg(e: unknown) {
  return e instanceof Error ? e.message : "No se pudo conectar.";
}

function signedLabel(value: number, minus = "a favor", plus = "") {
  return amountLabel(Math.abs(value)) + " " + (value < 0 ? minus : plus);
}
function display(key: string, value: unknown, index: Map<string, Item>) {
  const match = links[key] && index.get(String(value));
  if (match) return title(match, index);
  if (typeof value === "number" && key !== "year") return signedLabel(value);
  if (dates.includes(key) && value) return dateLabel(String(value));
  return String(value ?? "");
}
const defaults: Record<string, string> = {
  state: "En preparación",
  stage: "Nuevo",
  status: "Por confirmar",
  currency: "Sin confirmar",
};
const quick: Record<string, [string, string][]> = {
  planes: [["cuotas", "plan"]],
  vehiculos: [["trabajos", "car"]],
  mecanicos: [["movimientos", "shop"]],
  cheques: [
    ["movimientos", "check"],
    ["cuotas", "check"],
  ],
  creditos: [["vencimientos", "credit"]],
};
const getCaption = (kind: string) =>
  kind === "vehiculos"
    ? "Trabajos con importe"
    : kind === "planes"
      ? "Saldo de movimientos"
      : kind === "mecanicos"
        ? "Saldo con el taller"
        : kind === "creditos"
          ? "Saldo pendiente del crédito"
          : "Saldo según movimientos";
type History = { time: string; author: string; reason: string | null; previous: Item | null; current: Item };
function chequeStates(r: Item, category: Fields[string]) {
  if (!r.id) return [category === "Propio" ? "Emitido" : "En cartera"];
  const status = String(r.v.status);
  const next: Record<string, string[]> = {
    "En cartera": ["Depositado", "Anulado"],
    Emitido: ["Entregado", "Anulado"],
    Depositado: ["Cobrado"],
    Entregado: ["Debitado"],
  };
  return [
    status,
    ...(next[status] ?? []).filter((s) =>
      s === "Anulado"
        ? !r.v.assigned
        : ["Cobrado", "Debitado"].includes(s)
          ? !!r.v.assigned
          : true,
    ),
  ];
}
function Editor({
  r,
  store,
  open,
  back,
  close,
  save,
  persist,
}: {
  persist: (
    row: Item,
    extra?: Item,
    linkedCheque?: Item,
    unlinkedCheque?: Item,
  ) => void;
  r: Item;
  store: Store;
  open: (r: Item) => void;
  back?: () => void;
  close: () => void;
  save: (
    row: Item,
    extra?: Item,
    linkedCheque?: Item,
    unlinkedCheque?: Item,
  ) => void;
}) {
  const { has, canCreate } = access(store);
  const submitCommand = usePanelCommand();
  const available = store.accounts ?? [];
  const cash = available.filter((a) => a.tipo === "caja");
  const defaultCash = cash.length === 1 ? cash[0].id : "";
  const expensePayment =
    r.kind === "gastos" &&
    !!r.id &&
    Number(r.v.outstanding) > 0 &&
    canCreate("movimientos");
  const cancelPayment =
    r.kind === "cuentas" &&
    !!r.v.cancelPayment &&
    has("pagos.anular", "comercio.ver", "caja.ver");
  const reverse =
    cancelPayment ||
    (r.kind === "cuentas" && r.v.reversible === 1 && canCreate("cuentas"));
  const confirmed =
    !!r.id &&
    ((!canCreate(r.kind) && r.kind !== "gastos") ||
      (r.kind === "cheques" && chequeStates(r, r.v.category).length === 1) ||
      ["cuentas", "trabajos", "movimientos", "planes", "creditos"].includes(r.kind) ||
      (r.kind === "gastos" && !expensePayment) ||
      (r.kind === "mandatos" && r.v.status !== "Activo") ||
      (["cuotas", "vencimientos"].includes(r.kind) &&
        r.v.status === "Registrado"));
  const [paidMethod, setPaidMethod] = useState("Efectivo"),
    [paidAccount, setPaidAccount] = useState(defaultCash),
    [paidCheck, setPaidCheck] = useState("");
  const [billHistorical, setBillHistorical] = useState(false),
    [paidNow, setPaidNow] = useState(false);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [history, setHistory] = useState<History[] | null>(null),
    [historyError, setHistoryError] = useState(false),
    [selected, select] = useState<Fields>({}),
    [adding, add] = useState(""),
    [addingAccount, setAddingAccount] = useState(false),
    [draft, setDraft] = useState<Fields>({
      ...r.v,
      ...(["cuotas", "vencimientos"].includes(r.kind) && r.v.status !== "Registrado"
        ? {
            status: "Registrado",
            date: day(),
            method: r.v.check ? "Cheque" : "Efectivo",
            account: defaultCash,
          }
        : {}),
      ...(expensePayment
        ? {
            amount: r.v.outstanding,
            date: day(),
            method: "Efectivo",
            account: defaultCash,
          }
        : {}),
      ...(r.kind === "cheques" && operationOrigin(r, store.rows)
        ? { operationId: operationOrigin(r, store.rows)!.id }
        : {}),
      ...(!r.id
        ? {
            entryType: "Propio",
            state: "En preparación",
            status:
              r.kind === "mandatos"
                ? "Activo"
                : r.kind === "cheques"
                  ? chequeStates(r, r.v.category)[0]
                  : ["cuotas", "vencimientos"].includes(r.kind)
                    ? "Registrado"
                    : "Por confirmar",
            ...(["gastos", "movimientos"].includes(r.kind)
              ? {
                  method: r.v.check ? "Cheque" : "Efectivo",
                  account: defaultCash,
                }
              : {}),
          }
        : {}),
    });
  const { rows } = store,
    index = byId(rows),
    amount = balance(r, rows);

  const activeMandate = rows.find(
    (x) => x.kind === "mandatos" && x.v.car === r.id && x.v.status === "Activo",
  );
  const hasMandate = rows.some(
    (x) =>
      x.kind === "mandatos" &&
      x.v.car === r.id &&
      x.v.status !== "Por confirmar",
  );
  const photoRequired =
    draft.state === "Disponible" &&
    r.v.state !== "Disponible" &&
    !Number(r.v.photoCount);
  const inlineMandate =
    r.kind === "vehiculos" &&
    !r.id &&
    draft.entryType === "Mandato de venta" &&
    !activeMandate &&
    !hasMandate;
  const installment = ["cuotas", "vencimientos"].includes(r.kind);
  const charge = installment && String(draft.operation).startsWith("Cargo");
  const required = (f: string) =>
    (r.kind === "movimientos" && !r.id && f === "work") ||
    (f === "reference" && draft.method === "Cheque" && draft.destination === "Titular") ||
    (r.kind === "cuentas" && !r.id && ["category", "name"].includes(f)) ||
    (f === "check" &&
      draft.method === "Cheque" &&
      draft.destination !== "Titular") ||
    (r.kind === "cheques" &&
      draft.category === "Propio" &&
      ["account", "beneficiary"].includes(f) &&
      (!r.id || r.v[f] != null || draft.category !== r.v.category)) ||
    (r.kind === "cheques" &&
      ["Cobrado", "Debitado"].includes(String(draft.status)) &&
      [
        "settlementDate",
        ...(draft.category === "Tercero" ? ["settlementAccount"] : []),
      ].includes(f)) ||
    (["movimientos", "cuotas", "vencimientos"].includes(r.kind) &&
      f === "method" &&
      (r.kind === "movimientos"
        ? !r.id
        : draft.status === "Registrado" &&
          (!r.id || r.v.status !== "Registrado" || !!r.v.method))) ||
    (requiredFields(r.kind, draft).includes(f) &&
      (!r.id ||
        r.v[f] != null ||
        (["cuotas", "vencimientos"].includes(r.kind) &&
          ["date", "due", "amount"].includes(f) &&
          draft.status !== r.v.status) ||
        (r.kind === "mandatos" && !r.id && draft.status !== "Por confirmar") ||
        (r.kind === "trabajos" && billHistorical)));
  const isWork = r.kind === "trabajos";
  const workBalance =
    isWork && r.v.billing === "Facturado"
      ? workshopOutstanding(r, rows)
      : undefined;
  const currentShop = selected.shop ?? r.v.shop;
  const chequeOrigin =
    r.kind === "cheques" ? operationOrigin(r, rows) : undefined;
  const method = String(draft.method || "");
  const isCashSource = [
    "gastos",
    "movimientos",
    "cuotas",
    "vencimientos",
  ].includes(r.kind);
  const isActualPayment = ["cuotas", "vencimientos"].includes(r.kind)
    ? draft.status === "Registrado"
    : isCashSource &&
      (r.kind !== "movimientos" || !r.id || r.v.operation === "Pago al taller");
  const activeSale =
    r.kind === "cuotas"
      ? saleOf({ ...r, v: { ...r.v, ...selected } }, rows)
      : undefined;
  const mandatePayment = activeSale
    ? saleEconomics(activeSale, rows).isMandate
    : false;
  const isPayment =
    r.kind === "movimientos" && (!r.id || r.v.operation === "Pago al taller");
  const client =
    r.id && r.kind === "clientes" ? clientAccounts(rows).get(r.id) : undefined;
  const showClientTracking = tracksClient(r);
  const assoc = r.id
    ? related(r, rows).filter(
        (x) =>
          !["precios", "pagos"].includes(x.kind) &&
          (!client || !["planes", "cuotas", "ventas"].includes(x.kind)) &&
          (r.kind !== "vehiculos" || !["planes", "cuotas"].includes(x.kind)),
      )
    : [];

  const candidates = rows.filter((x) => x.suggest === r.id && r.id);
  const suggested = index.get(r.suggest);
  const ledger = assoc.filter(
    (a) =>
      a.kind ===
      (
        {
          planes: "cuotas",
          mecanicos: "movimientos",
          creditos: "vencimientos",
        } as Record<string, string>
      )[r.kind],
  );
  const canReadHistory = has("auditoria.ver") && ["vehiculos", "mandatos", "clientes", "mecanicos", "cheques"].includes(r.kind);
  useEffect(() => {
    if (!r.id || !canReadHistory) return;
    const controller = new AbortController();
    fetch(api + "?history=" + encodeURIComponent(r.id), { cache: "no-store", signal:controller.signal })
      .then((a) => {
        if (!a.ok) throw Error();
        return a.json();
      })
      .then(setHistory)
      .catch(() => { if (!controller.signal.aborted) setHistoryError(true); });
    return () => controller.abort();
  }, [r.id, canReadHistory]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      get = values(form),
      v: Fields = {};
    fail("");
    wait(true);
    try {
      if (reverse) {
        const result = await submitCommand({
          action: cancelPayment ? "cancelPayment" : "reverse",
          id: r.id,
          v: { date: day(), reason: get("reason") },
        });
        save(result.row);
        return;
      }
      for (const k of fields(r.kind)) {
        const val = get(k);
        if (r.id && r.kind === "mandatos") {
          if (["agreement", "phone"].includes(k) && String(r.v[k] ?? "") !== val) {
            v[k] = val;
            if (k === "phone") v.holderRev = r.v.holderRev;
          }
          continue;
        }
        if (r.id && ["clientes", "mecanicos"].includes(r.kind) && ["phone", "city", "tax", "note"].includes(k)) {
          if (String(r.v[k] ?? "") !== val) v[k] = val;
          continue;
        }
        if (val && moneyFields.includes(k)) {
          const n = readMoney(val);
          if (!Number.isFinite(n))
            throw new Error(
              "Revisá el importe. Usá un valor positivo, por ejemplo 300.000,50.",
            );
          v[k] = n;
        } else if (val) v[k] = numeric.includes(k) ? Number(val) : val;
      }
      if (r.kind === "cuentas" && !r.id) {
        if (addingAccount) {
          v.accountType = get("accountType");
          if (v.accountType === "banco") v.bank = get("bank");
        } else {
          v.accountId = v.account;
          delete v.account;
        }
      }
      if (r.kind === "clientes") {
        for (const f of [
          "car",
          "source",
          ...(showClientTracking ? [] : ["stage", "follow"]),
        ])
          if (r.v[f] != null) v[f] = r.v[f];
      }
      if (r.kind === "planes" && r.v.sale) {
        for (const key of ["client", "car", "opening"])
          if (r.v[key] != null) v[key] = r.v[key];
      }
      if (r.kind === "trabajos") {
        delete v.quantity;
        delete v.unitPrice;
      }
      if (r.kind === "vehiculos" && r.id) {
        // No reenviar un precio viejo ni borrar un dato que el editor no mostró.
        const controls = new FormData(form);
        for (const k of fields(r.kind)) {
          if (!controls.has(k) || k === "opening" || k === "entryType" ||
              String(v[k] ?? "") === String(r.v[k] ?? "").trim()) {
            delete v[k];
          } else if (!get(k)) v[k] = "";
        }
        if ("price" in v || "note" in v || v.state === "Disponible" ||
            (controls.get("photo") as File | null)?.size) {
          v.adRev = r.v.adRev;
          if (r.v.adId) v.adId = r.v.adId;
        }
      }
      const file = new FormData(form).get("photo") as File;
      if (file?.size) v.photo = await readPhoto(file);
      const mandate: Fields = {};
      if (inlineMandate) {
        for (const f of mandateFields) {
          const val = get("mandate_" + f);
          if (val) mandate[f] = moneyFields.includes(f) ? readMoney(val) : val;
        }
      }

      if (r.kind === "vehiculos" && v.state === "Fuera de stock")
        v.withdrawalReason = get("withdrawalReason");
      const attachment = new FormData(form).get("agreementFile") as File | null;
      let agreementFile: string | undefined;
      if (attachment?.size) {
        if (attachment.type !== "application/pdf" || attachment.size > 700000)
          throw Error("Adjuntá un PDF de hasta 700 KB.");
        agreementFile = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(Error("No se pudo leer el acuerdo."));
          reader.readAsDataURL(attachment);
        });
      }
      if (r.kind === "movimientos" && !r.id) {
        v.operation = "Pago al taller";
        if (!v.name) v.name = "Pago al taller";
      }
      const { row } = await submitCommand({
        paidMethod: paidNow ? paidMethod : undefined,
        paidAccount: paidNow ? paidAccount : undefined,
        paidCheck: paidNow && paidMethod === "Cheque" ? paidCheck : undefined,
        paidNow: paidNow,
        billHistorical: billHistorical,
        agreementFile,
        id: r.id,
        kind: r.kind,
        v,
        rev: r.rev,
        mandate: inlineMandate ? mandate : undefined,
        resolution: get("resolution"),
      });
      save(row);
    } catch (err) {
      fail(msg(err));
    } finally {
      wait(false);
    }
  }
  function relation(x: Item) {
    const text = display("date", x.v.date || x.v.due, index);
    return (
      <button
        type="button"
        className="relation"
        key={x.kind + "-" + x.id}
        onClick={() => open(x)}
      >
        <span>
          <small>
            {operationFor(x) || sections[x.kind]}
            {text && " · " + text}
          </small>
          {title(x, index)}
        </span>
        <b>
          {amountLabel(x.v.amount ?? x.v.opening ?? x.v.price) === "Sin importe"
            ? ""
            : amountLabel(x.v.amount ?? x.v.opening ?? x.v.price)}
        </b>
        <ChevronRight size={17} />
      </button>
    );
  }
  return (
    <>
      <Modal wide={!!r.id} title={sections[r.kind]} close={close}>
        <div className={"columns editor" + (!r.id ? " singleForm" : "")}>
          <form className="pad" onSubmit={submit}>
            {expensePayment && (
              <p>
                Importe original {amountLabel(r.v.amount, "$")} · Pendiente{" "}
                {amountLabel(r.v.outstanding, "$")}
              </p>
            )}
            {back && (
              <button type="button" className="back" onClick={back}>
                ← Volver al registro anterior
              </button>
            )}
            <small>{sections[r.kind]}</small>
            <h2>
              {r.id ? title(r, index) : actions[r.kind] || "Nuevo registro"}
            </h2>
            {r.kind === "vehiculos" && (
              <fieldset className="entrySwitch">
                <legend>Tipo de ingreso *</legend>
                <div className="switchButtons">
                  {["Propio", "Mandato de venta"].map((o) => (
                    <button
                      key={o}
                      type="button"
                      aria-pressed={draft.entryType === o}
                      className={draft.entryType === o ? "selected" : ""}
                      disabled={!!r.id}
                      onClick={() => setDraft((d) => ({ ...d, entryType: o }))}
                    >
                      {o}
                    </button>
                  ))}
                </div>
                {r.id && (
                  <small>
                    Tipo y costo de ingreso quedan registrados en el alta. Si hay un error, revisalo con administración antes de operar.
                  </small>
                )}
                <input
                  type="hidden"
                  name="entryType"
                  value={draft.entryType || ""}
                />
              </fieldset>
            )}
            {client && (
              <div className="clientProfile">
                <p>{[r.v.city, r.v.phone].filter(Boolean).join(" · ")}</p>

                <div className="planNet">
                  <small>
                    {client.net < 0
                      ? "Saldo a favor"
                      : "Saldo pendiente calculado"}
                  </small>
                  <strong>{amountLabel(Math.abs(client.net), "$")}</strong>
                </div>
                <h3>Compras y pagos</h3>
                {rows
                  .filter((x) => x.kind === "ventas" && x.v.client === r.id)
                  .map((s) => (
                    <section className="planCard" key={s.id}>
                      <button
                        type="button"
                        className="planTitle"
                        onClick={() => open(s)}
                      >
                        <span>
                          {index.get(String(s.v.car))?.v.name || s.v.name}
                          <small>
                            {dateLabel(String(s.v.date))} ·{" "}
                            {amountLabel(s.v.amount, "$")}
                          </small>
                        </span>
                        <ChevronRight size={17} />
                      </button>
                      {rows
                        .filter((x) => x.kind === "pagos" && x.v.sale === s.id)
                        .map((p) => (
                          <div className="relation" key={p.id}>
                            <span>{p.v.method}</span>
                            <b>{amountLabel(p.v.amount, "$")}</b>
                          </div>
                        ))}
                    </section>
                  ))}
                {!rows.some(
                  (x) => x.kind === "ventas" && x.v.client === r.id,
                ) && <p>Sin ventas registradas.</p>}
                {client.plans.length > 0 && <h3>Financiaciones y cuotas</h3>}

                {client.plans.map((plan) => {
                  const moves = client.entries.filter(
                    (x) => x.v.plan === plan.id,
                  );
                  const net = balance(plan, rows);
                  return (
                    <section key={plan.id} className="planCard">
                      <button
                        className="planTitle"
                        type="button"
                        onClick={() => open(plan)}
                      >
                        <span>
                          {plan.v.name || "Vehículo sin indicar"}
                          <small>
                            {plan.v.sale
                              ? "Venta financiada"
                              : "Financiación anterior"}{" "}
                            · Inicial {amountLabel(plan.v.opening)}
                          </small>
                        </span>
                        <ChevronRight size={17} />
                      </button>
                      <div className="planNet">
                        <small>
                          {net != null && net < 0
                            ? "Saldo a favor"
                            : "Saldo calculado"}
                        </small>
                        <strong>
                          {net == null
                            ? "Sin calcular"
                            : amountLabel(Math.abs(net))}
                        </strong>
                      </div>
                      {plan.issue && (
                        <p className="caution">
                          {plan.issue}
                          {plan.v.alternate != null &&
                            " · Saldo informado " +
                              amountLabel(plan.v.alternate)}
                        </p>
                      )}
                      {moves.map((x) => (
                        <button
                          key={x.id}
                          type="button"
                          className="relation payment"
                          onClick={() => open(x)}
                        >
                          <span>
                            {x.v.name || "Cuota"}
                            <small>
                              {display("date", x.v.date || x.v.due, index) ||
                                "Sin fecha"}{" "}
                              · {operationFor(x)} · {x.v.status}
                              {x.issue ? " · Revisar" : ""}
                            </small>
                          </span>
                          <b>{amountLabel(x.v.amount)}</b>
                          <ChevronRight size={15} />
                        </button>
                      ))}
                      {!moves.length && (
                        <p>Sin cuotas ni cobros registrados.</p>
                      )}
                      <button
                        type="button"
                        className="back"
                        disabled={!canCreate("cuotas")}
                        onClick={() => open(blank("cuotas", { plan: plan.id }))}
                      >
                        <Plus size={15} />
                        {actions.cuotas}
                      </button>
                    </section>
                  );
                })}
                <h3>Datos del cliente</h3>
              </div>
            )}
            {r.kind === "vehiculos" && Number(r.v.photoCount) > 0 && (
              <p>
                Fotos guardadas en Publicaciones: {r.v.photoCount}.
                {!r.v.photo && " La portada se verá cuando el anuncio esté visible."}
              </p>
            )}
            {r.kind === "vehiculos" &&
              (r.id && publicCar(r).photo ? (
                <Gallery car={publicCar(r)} />
              ) : (
                <label>
                  {Number(r.v.photoCount) > 0 ? "Agregar otra foto" : "Foto de publicación"}{" "}
                  {photoRequired && <span className="requiredMark">*</span>}
                  <input
                    required={photoRequired}
                    type="file"
                    name="photo"
                    accept="image/png,image/jpeg,image/webp"
                  />
                </label>
              ))}

            {r.kind === "vehiculos" && activeMandate && (
              <p className="caution">
                Mandato activo.{" "}
                <button
                  type="button"
                  className="back"
                  onClick={() => open(activeMandate)}
                >
                  Consultar mandato <ChevronRight size={15} />
                </button>
              </p>
            )}
            {r.kind === "mandatos" && r.v.status === "Por confirmar" && (
              <p className="caution">
                Registro histórico: confirmá los datos del encargo antes de
                activarlo. {r.v.vehicle && "Vehículo indicado: " + r.v.vehicle}{" "}
                {r.v.plate && " · Patente: " + r.v.plate}
                {r.v.previousDate &&
                  " · Fecha registrada anteriormente: " +
                    dateLabel(String(r.v.previousDate))}
                {r.v.previousBuyer &&
                  " · Titular saliente anterior: " + r.v.previousBuyer}
              </p>
            )}

            {r.issue && <p className="caution">{r.issue}</p>}
            {suggested && (
              <div className="caution">
                Posible coincidencia por modelo. Comprobá la unidad antes de
                asociarla.
                <button
                  className="back"
                  type="button"
                  onClick={() =>
                    r.kind === "vehiculos"
                      ? open(suggested)
                      : select({ ...selected, car: suggested.id })
                  }
                >
                  {r.kind === "vehiculos" ? "Consultar" : "Seleccionar"}{" "}
                  {title(suggested, index)}
                </button>
              </div>
            )}
            {["cuotas", "vencimientos"].includes(r.kind) && (
              <p>
                Los vencimientos se generan con la venta o el crédito. Al
                registrar un pago se aplica primero a la cuota más antigua
                pendiente. Un cargo aumenta la deuda sin mover caja.
              </p>
            )}
            {r.kind === "creditos" && !r.id && (
              <p>
                Elegí un acreedor o usá el concepto como nombre de uno nuevo.
                Sin cuenta, el desembolso queda pendiente. Con vencimiento se
                agenda el capital sin registrar un pago.
              </p>
            )}
            <div className="split fields">
              {fields(r.kind).map((f) => {
                if (r.kind === "creditos" && f === "creditor") {
                  if (r.id && !r.v.creditor) return null;
                  return (
                    <label key={f}>
                      Acreedor
                      <select name={f} disabled={!!r.id} defaultValue={r.v.creditor || ""}>
                        <option value="">Nuevo acreedor</option>
                        {store.creditors?.map((c) => (
                          <option key={c.id} value={c.id}>{c.name} · {c.id.slice(0, 8)}</option>
                        ))}
                      </select>
                    </label>
                  );
                }
                if (r.kind === "creditos" && f === "account" &&
                  (r.id || !has("caja.ver", "obligaciones.pagar"))) return null;
                if (installment && ((f === "due" && !r.v.due) ||
                  (f === "name" && !charge && !r.id))) return null;
                if (r.kind === "cuentas" && !r.id && f === "account") {
                  const account = available.find(
                    (a) => a.id === draft.account,
                  )?.id;
                  return (
                    <div className="adjustmentAccount" key={f}>
                      <label>
                        <span className="fieldHead">
                          Cuenta <span className="requiredMark">*</span>
                        </span>
                        <select
                          required
                          value={
                            addingAccount
                              ? "new"
                              : account
                                ? "existing:" + account
                                : ""
                          }
                          onChange={(e) => {
                            const choice = e.target.value;
                            setAddingAccount(choice === "new");
                            setDraft((d) => ({
                              ...d,
                              account: choice.startsWith("existing:")
                                ? choice.slice("existing:".length)
                                : "",
                            }));
                          }}
                        >
                          <option value="">Seleccionar cuenta</option>
                          {available.map((a) => (
                            <option key={a.id} value={"existing:" + a.id}>
                              {a.nombre}
                            </option>
                          ))}
                          <option value="new">Añadir nueva cuenta</option>
                        </select>
                      </label>
                      {addingAccount ? (
                        <>
                          <label>
                            Tipo de cuenta
                            <select
                              name="accountType"
                              required
                              value={draft.accountType || ""}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  accountType: e.target.value,
                                })
                              }
                            >
                              <option value="">Seleccionar</option>
                              <option value="caja">Caja</option>
                              <option value="banco">Banco</option>
                            </select>
                          </label>
                          {draft.accountType === "banco" && (
                            <label>
                              Banco
                              <input name="bank" required />
                            </label>
                          )}
                          <label>
                            Nombre de la nueva cuenta
                            <input
                              name="account"
                              required
                              maxLength={2500}
                              value={draft.account || ""}
                              onChange={(e) =>
                                setDraft((d) => ({
                                  ...d,
                                  account: e.target.value,
                                }))
                              }
                              placeholder="Nombre de la cuenta"
                            />
                          </label>
                        </>
                      ) : (
                        <input
                          type="hidden"
                          name="account"
                          value={account || ""}
                        />
                      )}
                    </div>
                  );
                }
                if (r.kind === "vehiculos" && f === "entryType") return null;
                if (r.kind === "cheques") {
                  if (f === "operationId" && !chequeOrigin) return null;
                  if (
                    ["bank", "received", "issuer"].includes(f) &&
                    draft.category !== "Tercero"
                  )
                    return null;
                  if (
                    ["account", "beneficiary"].includes(f) &&
                    draft.category !== "Propio"
                  )
                    return null;
                  if (
                    f === "settlementAccount" &&
                    !(
                      draft.category === "Tercero" && draft.status === "Cobrado"
                    )
                  )
                    return null;
                  if (
                    ["settlementDate", "bankMovement"].includes(f) &&
                    !["Cobrado", "Debitado"].includes(String(draft.status))
                  )
                    return null;
                }
                if (f === "reference" &&
                  (charge || method !== "Cheque" || draft.destination !== "Titular")) return null;
                if (isCashSource) {
                  if (
                    ["cuotas", "vencimientos"].includes(r.kind) &&
                    String(draft.operation).startsWith("Cargo") &&
                    [
                      "method",
                      "account",
                      "check",
                      "destination",
                      "allocation",
                    ].includes(f)
                  )
                    return null;
                  if (
                    [
                      "method",
                      "account",
                      "check",
                      "destination",
                      "allocation",
                    ].includes(f) &&
                    !isActualPayment
                  )
                    return null;
                  if (
                    ["destination", "allocation"].includes(f) &&
                    !mandatePayment
                  )
                    return null;
                  if (f === "allocation" && draft.destination === "Titular")
                    return null;
                  if (
                    f === "check" &&
                    (method !== "Cheque" || draft.destination === "Titular")
                  )
                    return null;
                  if (
                    f === "account" &&
                    (!["Efectivo", "Transferencia"].includes(method) ||
                      draft.destination === "Titular")
                  )
                    return null;
                }
                if (
                  r.kind === "cuentas" &&
                  !r.id &&
                  ["received", "beneficiary", "operationId"].includes(f)
                )
                  return null;
                if (isWork && ["supplier", "invoice"].includes(f)) return null;
                if (
                  f === "note" &&
                  [
                    "mandatos",
                    "trabajos",
                    "gastos",
                    "cuentas",
                    "cheques",
                    "cuotas",
                    "movimientos",
                    "vencimientos",
                    "creditos",
                    "planes",
                  ].includes(r.kind)
                )
                  return null;
                if (
                  isPayment &&
                  ((f === "work" && (selected.charge || r.v.charge)) ||
                    (f === "charge" && (selected.work || r.v.work)))
                )
                  return null;
                if (
                  isPayment &&
                  !r.id &&
                  ["operation", "name", "invoice", "vehicle", "car", "charge"].includes(f)
                )
                  return null;
                if (
                  r.kind === "movimientos" &&
                  !isPayment &&
                  ["work", "charge"].includes(f)
                )
                  return null;
                if (
                  r.kind === "clientes" &&
                  (["car", "source"].includes(f) ||
                    (!showClientTracking && ["stage", "follow"].includes(f)))
                )
                  return null;
                if (
                  r.kind === "mandatos" &&
                  ["saleDate", "salePrice", "buyer"].includes(f) &&
                  draft.status !== "Vendido"
                )
                  return null;
                if (
                  r.kind === "vehiculos" &&
                  f === "opening" &&
                  draft.entryType === "Mandato de venta"
                )
                  return null;
                if (
                  r.kind === "trabajos" &&
                  ["quantity", "unitPrice"].includes(f)
                )
                  return null;

                const val =
                    draft[f] ??
                    (f === "allocation" && mandatePayment
                      ? "Automática"
                      : undefined) ??
                    (f === "destination" && mandatePayment
                      ? "Yensen"
                      : undefined) ??
                    (isPayment && f === "date" && !r.id ? day() : undefined) ??
                    (f === "operation" &&
                    ["cuotas", "vencimientos"].includes(r.kind)
                      ? operations[r.kind][1]
                      : r.id
                        ? ""
                        : defaults[f]) ??
                    "",
                  opts0 = options(r.kind, f),
                  opts =
                    r.kind === "cheques" && f === "status"
                      ? chequeStates(r, draft.category)
                      : f === "method" &&
                          (r.kind !== "gastos" || expensePayment)
                        ? opts0?.filter((o) => o !== "Pendiente")
                        : opts0,
                  target = links[f],
                  locked =
                    (r.kind === "mandatos" && !!r.id &&
                      !(f === "agreement" || (f === "phone" && has("personas.editar")))) ||
                    (r.kind === "vehiculos" &&
                      ((f === "opening" && !!r.id) ||
                        (f === "state" && r.v.state === "Reservado") ||
                        (["price", "note"].includes(f) && !has("publicaciones.editar")))) ||
                    confirmed ||
                    (installment && !!r.id && ["plan", "credit", "due", "name", "operation"].includes(f)) ||
                    (expensePayment && ["name", "category"].includes(f)) ||
                    (r.kind === "cheques" &&
                      !!r.id &&
                      ![
                        "status",
                        "settlementAccount",
                        "settlementDate",
                        "bankMovement",
                      ].includes(f)) ||
                    (f === "operationId" && !!chequeOrigin) ||
                    (!!r.v[f] &&
                      (f === "car" ||
                        f === "work" ||
                        f === "charge" ||
                        (isPayment && f === "shop") ||
                        f === "plan" ||
                        (r.kind === "mandatos" &&
                          !!r.v.sale &&
                          ["saleDate", "salePrice", "buyer", "status"].includes(
                            f,
                          )) ||
                        (r.kind === "planes" &&
                          !!r.v.sale &&
                          ["client", "opening"].includes(f)))),
                  Field = target ? "div" : "label",
                  text = ["internal", "note"].includes(f);
                return (
                  <Field
                    key={f}
                    className={target || text || f === "name" ? "full" : ""}
                  >
                    <span className="fieldHead">
                      {label(r.kind, f)}{" "}
                      {required(f) && <span className="requiredMark">*</span>}
                      {target &&
                        f !== "bankMovement" &&
                        actions[target] &&
                        canCreate(target) &&
                        !locked &&
                        !["vehiculos", "mandatos", "planes"].includes(
                          target,
                        ) && (
                          <button
                            className="inlineAdd"
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              add(f);
                            }}
                          >
                            <Plus size={14} />
                            {actions[target]}
                          </button>
                        )}
                    </span>
                    {locked ? (
                      <>
                        <div className="lockedField">
                          {(target || f === "operationId") &&
                          index.get(String(val))
                            ? title(index.get(String(val))!, index)
                            : f === "commission" && r.v.commissionType === "Porcentaje" ? String(val) + " %"
                            : moneyFields.includes(f)
                              ? val === 0 ? "$ 0" : amountLabel(val, "$")
                              : String(val)}
                        </div>
                        <input type="hidden" name={f} value={val} />
                      </>
                    ) : f === "operationId" ? (
                      <select
                        name={f}
                        value={selected[f] ?? val}
                        onChange={(e) =>
                          select({ ...selected, [f]: e.target.value })
                        }
                      >
                        <option value="">Sin asociar</option>
                        {rows
                          .filter((x) =>
                            (r.kind === "cuentas"
                              ? cashOperationKinds
                              : operationKinds
                            ).includes(x.kind),
                          )
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {sections[x.kind]} · {title(x, index)}
                            </option>
                          ))}
                      </select>
                    ) : target ? (
                      <select
                        aria-label={label(r.kind, f)}
                        disabled={
                          isPayment &&
                          ["work", "charge"].includes(f) &&
                          !currentShop
                        }
                        name={f}
                        required={required(f)}
                        value={selected[f] ?? val}
                        onChange={(e) =>
                          select(
                            f === "shop" && isPayment
                              ? {
                                  ...selected,
                                  shop: e.target.value,
                                  work: "",
                                  charge: "",
                                }
                              : f === "work"
                                ? {
                                    ...selected,
                                    work: e.target.value,
                                    charge: "",
                                  }
                                : f === "charge"
                                  ? {
                                      ...selected,
                                      charge: e.target.value,
                                      work: "",
                                    }
                                  : { ...selected, [f]: e.target.value },
                          )
                        }
                      >
                        <option value="" disabled={required(f)}>
                          {required(f) ? "Seleccionar" : "Sin asociar"}
                        </option>
                        {rows
                          .filter(
                            (x) =>
                              x.kind === target &&
                              (f !== "check" ||
                                (!x.v.assigned &&
                                  x.v.status ===
                                    (r.kind === "cuotas"
                                      ? "En cartera"
                                      : "Emitido"))) &&
                              (f !== "bankMovement" ||
                                (x.v.category === "Movimiento bancario" &&
                                  x.v.reversible === 1 &&
                                  x.v.amount === r.v.amount &&
                                  x.v.operation ===
                                    (r.v.category === "Propio"
                                      ? "Egreso"
                                      : "Ingreso") &&
                                  x.v.accountId ===
                                    (r.v.category === "Propio"
                                      ? r.v.accountId
                                      : draft.settlementAccount))) &&
                              (!isPayment ||
                                !["work", "charge"].includes(f) ||
                                ((!currentShop || x.v.shop === currentShop) &&
                                  (f === "work"
                                    ? x.v.billing === "Facturado"
                                    : x.v.operation === "Factura del taller") &&
                                  (x.id === r.v[f] ||
                                    workshopOutstanding(x, rows, r.id) > 0))),
                          )
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {title(x, index)}
                              {isPayment && ["work", "charge"].includes(f)
                                ? " · Pendiente " +
                                  amountLabel(
                                    workshopOutstanding(x, rows, r.id),
                                    "$",
                                  )
                                : ""}
                            </option>
                          ))}
                      </select>
                    ) : opts ? (
                      <select
                        name={f}
                        required={required(f)}
                        value={val}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            [f]: e.target.value,
                            ...(f === "category" && r.kind === "cheques"
                              ? {
                                  status:
                                    e.target.value === "Propio"
                                      ? "Emitido"
                                      : "En cartera",
                                  account: "",
                                }
                              : f === "method"
                                ? {
                                    account:
                                      e.target.value === "Efectivo"
                                        ? defaultCash
                                        : "",
                                  }
                                : {}),
                          }))
                        }
                      >
                        <option value="" disabled={required(f)}>
                          {required(f) ? "Seleccionar" : "Sin especificar"}
                        </option>
                        {val && !opts.includes(String(val)) && (
                          <option value={val}>{val}</option>
                        )}
                        {opts.map((o) => (
                          <option
                            key={o}
                            value={o}
                            disabled={
                              (r.kind === "vehiculos" &&
                                f === "state" &&
                                ((o === "Vendido" && r.v.state !== "Vendido") ||
                                  (!r.id && o === "Fuera de stock"))) ||
                              (r.kind === "mandatos" &&
                                f === "status" &&
                                o === "Vendido" &&
                                r.v.status !== "Vendido")
                            }
                          >
                            {r.kind === "cheques" && f === "category"
                              ? chequeType(o)
                              : o}
                          </option>
                        ))}
                      </select>
                    ) : ["account", "settlementAccount"].includes(f) ? (
                      <select
                        name={f}
                        required={
                          required(f) || isCashSource || r.kind === "cheques"
                        }
                        value={draft[f] || ""}
                        onChange={(e) =>
                          setDraft({ ...draft, [f]: e.target.value })
                        }
                      >
                        <option value="">Seleccionar cuenta</option>
                        {available
                          .filter(
                            (a) =>
                              r.kind === "creditos" ||
                              a.tipo ===
                                (method === "Efectivo" && isCashSource
                                  ? "caja"
                                  : "banco"),
                          )
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.nombre}
                            </option>
                          ))}
                      </select>
                    ) : text ? (
                      <textarea
                        name={f}
                        required={
                          required(f) ||
                          (r.kind === "cheques" && f === "settlementDate")
                        }
                        defaultValue={val}
                        maxLength={r.kind === "vehiculos" ? f === "internal" ? 1000 : 1500 : 2500}
                      />
                    ) : (
                      <input
                        name={f}
                        inputMode={
                          moneyFields.includes(f) ? "decimal" : undefined
                        }
                        min={numeric.includes(f) ? 0 : undefined}
                        required={required(f)}
                        defaultValue={
                          moneyFields.includes(f) ? moneyInputValue(val) : val
                        }
                        onChange={
                          moneyFields.includes(f)
                            ? (e) => {
                                e.target.value = formatMoneyInput(
                                  e.target.value,
                                );
                              }
                            : undefined
                        }
                        type={
                          moneyFields.includes(f)
                            ? "text"
                            : numeric.includes(f)
                              ? "number"
                              : dates.includes(f)
                                ? "date"
                                : "text"
                        }
                        step={
                          numeric.includes(f) && !["year", "km"].includes(f)
                            ? "0.01"
                            : undefined
                        }
                        maxLength={2500}
                      />
                    )}
                  </Field>
                );
              })}
            </div>

            {isWork && r.id && r.v.billing !== "Facturado" && (
              <div className="caution">
                <p>
                  Arreglo anterior. Revisá si su factura o pago ya está en la
                  cuenta del taller antes de incorporarlo.
                </p>
                <label className="billingCheck">
                  <input
                    type="checkbox"
                    checked={billHistorical}
                    onChange={(e) => {
                      setBillHistorical(e.target.checked);
                      if (!e.target.checked) setPaidNow(false);
                    }}
                  />
                  Incorporar factura a la cuenta del taller
                </label>
              </div>
            )}
            {isWork && (!r.id || billHistorical) && (
              <label className="billingCheck">
                <input
                  type="checkbox"
                  checked={paidNow}
                  onChange={(e) => setPaidNow(e.target.checked)}
                />
                Pagado al taller al registrar
              </label>
            )}

            {isWork && paidNow && (
              <div className="split">
                <label>
                  Forma de pago
                  <select
                    value={paidMethod}
                    onChange={(e) => {
                      setPaidMethod(e.target.value);
                      setPaidAccount(
                        e.target.value === "Efectivo" ? defaultCash : "",
                      );
                    }}
                  >
                    <option>Efectivo</option>
                    <option>Transferencia</option>
                    <option>Cheque</option>
                  </select>
                </label>
                {paidMethod === "Cheque" ? (
                  <label>
                    Cheque *
                    <select
                      required
                      value={paidCheck}
                      onChange={(e) => setPaidCheck(e.target.value)}
                    >
                      <option value="">Seleccionar cheque</option>
                      {rows
                        .filter(
                          (x) =>
                            x.kind === "cheques" &&
                            !x.v.assigned &&
                            x.v.status === "Emitido",
                        )
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {title(x, index)}
                          </option>
                        ))}
                    </select>
                  </label>
                ) : (
                  <label>
                    Cuenta *
                    <select
                      required
                      value={paidAccount}
                      onChange={(e) => setPaidAccount(e.target.value)}
                    >
                      <option value="">Seleccionar cuenta</option>
                      {available
                        .filter(
                          (a) =>
                            a.tipo ===
                            (paidMethod === "Efectivo" ? "caja" : "banco"),
                        )
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.nombre}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
              </div>
            )}
            {isPayment && !r.id && (
              <p>
                Seleccioná el arreglo facturado. El pago reducirá su saldo
                pendiente.
              </p>
            )}
            {inlineMandate && (
              <section className="mandateBlock">
                <h3>Datos del mandato de venta</h3>
                <p>Al guardar se crea el encargo vinculado al vehículo.</p>
                <div className="split fields">
                  {mandateFields.map((f) => {
                    const optionsList = options("mandatos", f);
                    const required = requiredFields("mandatos", {}).includes(f);
                    return (
                      <label
                        key={f}
                        className={
                          ["name", "agreement"].includes(f)
                            ? "full"
                            : ""
                        }
                      >
                        {label("mandatos", f)}{" "}
                        {required && <span className="requiredMark">*</span>}
                        {optionsList ? (
                          <select
                            name={"mandate_" + f}
                            required={required}
                            defaultValue=""
                          >
                            <option value="" disabled>
                              Seleccionar
                            </option>
                            {optionsList.map((o) => (
                              <option key={o}>{o}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            name={"mandate_" + f}
                            required={required}
                            inputMode={
                              moneyFields.includes(f) ? "decimal" : undefined
                            }
                            type={dates.includes(f) ? "date" : "text"}
                            onChange={
                              moneyFields.includes(f)
                                ? (e) => {
                                    e.target.value = formatMoneyInput(
                                      e.target.value,
                                    );
                                  }
                                : undefined
                            }
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
              </section>
            )}

            {r.id && r.kind === "vehiculos" && draft.state === "Fuera de stock" && r.v.state !== draft.state && (
              <label>
                Motivo del retiro *
                <input required name="withdrawalReason" maxLength={300} />
                <small>El retiro cierra el ingreso y el mandato si corresponde.</small>
              </label>
            )}
            {r.id && r.kind === "mandatos" && (
              <p>Las condiciones originales se conservan. Para corregir la identidad del titular, revisá Personas.</p>
            )}
            {(inlineMandate || r.kind === "mandatos") && has("mandatos.ver_documentos") && (
              <label>
                Copia del acuerdo (PDF, opcional)
                {!confirmed && <input
                  type="file"
                  name="agreementFile"
                  accept="application/pdf"
                />}
                {typeof r.v.agreementFile === "string" && (
                  <a href={r.v.agreementFile} download="Acuerdo Yensen.pdf">
                    Descargar acuerdo guardado
                  </a>
                )}
              </label>
            )}
            {(r.issue || r.suggest) && (
              <label>
                Resolución de revisión
                <input
                  name="resolution"
                  placeholder="Dejá vacío si sigue pendiente"
                  maxLength={1000}
                />
                <small>
                  Completar esta nota cierra la observación al guardar.
                </small>
              </label>
            )}
            {r.v.resolution && <p>Revisión anterior · {r.v.resolution}</p>}
            {error && (
              <p className="caution" role="alert">
                {error}
              </p>
            )}
            {reverse && (
              <label>
                {cancelPayment
                  ? "Motivo de anulación del pago"
                  : "Motivo de reversión"}
                <input required name="reason" maxLength={300} />
              </label>
            )}
            {(!confirmed || reverse) && (
              <div className="editorSubmit">
                <button
                  className="btn"
                  disabled={busy || (r.kind === "cheques" && !!r.id && draft.status === r.v.status)}
                >
                  {busy
                    ? "Guardando…"
                    : reverse
                      ? cancelPayment
                        ? "Anular pago"
                        : "Revertir movimiento"
                      : expensePayment
                        ? "Registrar pago de gasto"
                        : "Guardar cambios"}
                </button>
              </div>
            )}
          </form>
          {r.id && (
            <div className="history pad">
              {isWork && workBalance !== undefined && (
                <div className="balance">
                  <small>
                    {workBalance === 0
                      ? "Pagado al taller"
                      : "Pendiente con el taller"}
                  </small>
                  <h2>{amountLabel(workBalance, "$")}</h2>
                  <small>
                    Facturado {amountLabel(r.v.amount, "$")} · Pagado{" "}
                    {amountLabel(workshopPaid(r, rows), "$")}
                  </small>
                  {workBalance > 0 && canCreate("movimientos") && (
                    <button
                      className="btn"
                      type="button"
                      onClick={() =>
                        open(
                          blank("movimientos", {
                            shop: r.v.shop,
                            work: r.id,
                            operation: "Pago al taller",
                            amount: workBalance,
                            date: day(),
                          }),
                        )
                      }
                    >
                      Registrar pago a taller
                    </button>
                  )}
                </div>
              )}
              {r.kind === "movimientos" &&
                r.v.operation === "Factura del taller" &&
                workshopOutstanding(r, rows) > 0 && (
                  <button
                    className="btn"
                    onClick={() =>
                      open(
                        blank("movimientos", {
                          shop: r.v.shop,
                          charge: r.id,
                          operation: "Pago al taller",
                          amount: workshopOutstanding(r, rows),
                          date: day(),
                        }),
                      )
                    }
                  >
                    Registrar pago a taller
                  </button>
                )}
              {amount !== undefined && (
                <div className="balance">
                  <small>{getCaption(r.kind)}</small>
                  <h2>{signedLabel(amount)}</h2>
                  {r.kind === "mecanicos" && (
                    <small>
                      Facturado y otros cargos{" "}
                      {amountLabel(workshopTotals(r, rows).billed, "$")} ·
                      Pagado {amountLabel(workshopTotals(r, rows).paid, "$")}
                    </small>
                  )}
                  {ledger.length > 0 && (
                    <small>{ledger.length} movimientos vinculados</small>
                  )}
                </div>
              )}
              {(r.issue ? ["alternate"] : []).map(
                (k) =>
                  r.v[k] != null && (
                    <div key={k}>
                      {label(r.kind, k)} · <b>{display(k, r.v[k], index)}</b>
                    </div>
                  ),
              )}
              {r.id && quick[r.kind] && (
                <>
                  <h3>Registrar en esta ficha</h3>
                  <div className="actions">
                    {quick[r.kind]
                      .filter(
                        ([k]) =>
                          (!client || k !== "planes") &&
                          !(
                            k === "mandatos" &&
                            hasMandate &&
                            r.kind === "vehiculos"
                          ),
                      )
                      .filter(([kind]) =>
                        canCreate(kind) &&
                        (r.kind !== "cheques" || (!r.v.assigned &&
                          (kind === "cuotas" ? r.v.status === "En cartera" : r.v.status === "Emitido"))),
                      )
                      .map(([kind, key]) => (
                        <button
                          key={kind}
                          onClick={() => open(blank(kind, { [key]: r.id }))}
                        >
                          <Plus size={14} />
                          {actions[kind] || sections[kind]}
                        </button>
                      ))}
                  </div>
                </>
              )}

              {r.kind === "creditos" && (
                <section className="creditSchedule">
                  <h3>Cuotas, vencimientos y pagos</h3>
                  <p>Capital {amountLabel(r.v.amount, "$")} · Por recibir {amountLabel(r.v.receivable, "$")}</p>
                  {Number(r.v.receivable) > 0 && has("caja.ver", "obligaciones.pagar") && (
                    <form onSubmit={async (event) => {
                      event.preventDefault();
                      const get = values(event.currentTarget);
                      const amount = readMoney(get("amount"));
                      if (!(amount > 0)) return fail("Revisá el importe del desembolso.");
                      fail("");
                      wait(true);
                      try {
                        const { row } = await submitCommand({
                          action: "disburse",
                          kind: "creditos",
                          id: r.id,
                          v: { amount, date: get("date"), account: get("account") },
                        });
                        save(row);
                      } catch (error) {
                        fail(msg(error));
                      } finally {
                        wait(false);
                      }
                    }}>
                      <h3>Registrar desembolso</h3>
                      <label>Importe recibido
                        <input name="amount" inputMode="decimal" required defaultValue={moneyInputValue(r.v.receivable)} />
                      </label>
                      <label>Fecha del desembolso
                        <input type="date" name="date" required defaultValue={day()} />
                      </label>
                      <label>Cuenta de ingreso
                        <select name="account" required defaultValue="">
                          <option value="">Seleccionar cuenta</option>
                          {available.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                        </select>
                      </label>
                      <button className="btn" disabled={busy}>Registrar desembolso</button>
                    </form>
                  )}
                  {rows
                    .filter(
                      (x) => x.kind === "vencimientos" && x.v.credit === r.id,
                    )
                    .sort((a, b) =>
                      String(a.v.due || "").localeCompare(
                        String(b.v.due || ""),
                      ),
                    )
                    .map((x) => (
                      <button
                        type="button"
                        className="relation"
                        key={x.id}
                        onClick={() => open(x)}
                      >
                        <span>
                          {x.v.name || "Cuota"}
                          <small>
                            {x.v.due
                              ? dateLabel(String(x.v.due))
                              : "Sin vencimiento"}{" "}
                            · {x.v.status || "Por confirmar"}
                            {x.v.date
                              ? " · Pago " + dateLabel(String(x.v.date))
                              : ""}
                          </small>
                        </span>
                        <b>{amountLabel(x.v.amount, "$")}</b>
                        <ChevronRight size={16} />
                      </button>
                    ))}
                  {!rows.some(
                    (x) => x.kind === "vencimientos" && x.v.credit === r.id,
                  ) && <p>Sin cuotas registradas.</p>}
                </section>
              )}
              {assoc.length > 0 && (
                <div>
                  {Array.from(
                    new Set(
                      assoc
                        .filter(
                          (x) =>
                            r.kind !== "creditos" || x.kind !== "vencimientos",
                        )
                        .map((x) => x.kind),
                    ),
                  ).map((kind) => (
                    <section key={kind}>
                      <h3>{sections[kind] || kind}</h3>
                      {assoc.filter((x) => x.kind === kind).map(relation)}
                    </section>
                  ))}
                </div>
              )}

              {!!candidates.length && (
                <div>
                  <h3>Posibles coincidencias</h3>
                  <p>Sin sumar a los costos hasta confirmar el vínculo.</p>
                  {candidates.map(relation)}
                </div>
              )}
              {suggested && (
                <div>
                  <h3>Unidad sugerida</h3>
                  {relation(suggested)}
                </div>
              )}

              {r.id && canReadHistory && (
                <details>
                  <summary>Cambios guardados · {historyError ? "No disponible" : history?.length ?? "Cargando…"}</summary>
                  {historyError && <p role="alert">No se pudo leer el historial.</p>}
                  {history?.length === 0 && <p>Sin cambios registrados.</p>}
                  {history?.map((h, i) => (
                    <div className="change" key={h.time + i}>
                      <b>{new Date(h.time).toLocaleString("es-AR", {timeZone:"America/Argentina/Buenos_Aires"})} · {h.author}</b>
                      {h.reason && <p>Motivo · {h.reason}</p>}
                      {Object.keys({ ...h.previous?.v, ...h.current.v })
                        .filter(
                          (k) =>
                            k !== "photo" &&
                            k !== "agreementFile" &&
                            !(
                              r.kind === "clientes" &&
                              (k === "source" ||
                                (!showClientTracking &&
                                  ["stage", "follow"].includes(k)))
                            ) &&
                            h.previous?.v[k] !== h.current.v[k],
                        )
                        .map((k) => (
                          <p key={k}>
                            {label(r.kind, k)} ·{" "}
                            {display(k, h.previous?.v[k], index) || "—"} →{" "}
                            {display(k, h.current.v[k], index) || "—"}
                          </p>
                        ))}
                    </div>
                  ))}
                </details>
              )}
            </div>
          )}
        </div>
      </Modal>
      {adding && (
        <Editor
          r={blank(
            links[adding],
            adding === "check"
              ? { category: r.kind === "cuotas" ? "Tercero" : "Propio" }
              : {},
          )}
          store={store}
          persist={persist}
          open={open}
          close={() => add("")}
          back={() => add("")}
          save={(row, extra, linkedCheque, unlinkedCheque) => {
            persist(row, extra, linkedCheque, unlinkedCheque);
            select({ ...selected, [adding]: row.id });
            add("");
          }}
        />
      )}
    </>
  );
}
export default function Admin() {
  const [store, set] = useState<Store | null>(null),
    [page, tab] = useState<Page>("resumen"),
    [selling, setSelling] = useState(false),
    [saleCar, setSaleCar] = useState<string | undefined>(),
    [query, search] = useState(""),
    [filter, filterBy] = useState(""),
    [stack, push] = useState<Item[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(true),
    [ok, notify] = useState("");
  const reserve = usePanelCommand(store?.actor);
  async function load(key?: string, email?: string) {
    wait(true);
    fail("");
    notify("");
    try {
      if (key) await request({ action: "login", key, email });
      const snapshot = await request();
      set(snapshot);
      void pendingNotice(snapshot.actor)
        .then((message) => {
          if (message) notify(message);
        })
        .catch(() =>
          notify(
            "Revisá los envíos pendientes antes de repetir una operación.",
          ),
        );
    } catch (err) {
      set(null);
      if (key || msg(err) !== "Ingresá al panel.") fail(msg(err));
    } finally {
      wait(false);
    }
  }
  function lock() {
    set(null);
    push([]);
    search("");

    notify("");
    filterBy("");
    void request({ action: "logout" }).catch(() =>
      fail("No se pudo cerrar la sesión. Cerrá el navegador."),
    );
  }
  useEffect(() => {
    function route() {
      const [rawHash] = location.hash.slice(1).split("/");
      const hash =
        rawHash === "movimientos"
          ? "mecanicos"
          : ["planes", "cuotas"].includes(rawHash)
            ? "clientes"
            : rawHash === "vencimientos"
              ? "creditos"
              : rawHash === "precios"
                ? "vehiculos"
                : rawHash;
      setSelling(false);
      tab(Object.hasOwn(pages, hash) ? (hash as Page) : "resumen");
      search("");
      filterBy("");
      push([]);

      notify("");
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    route();
    void load();
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  useEffect(() => {
    if (!store) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(lock, 30 * 60 * 1000);
    };
    reset();
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [store]);
  if (!store)
    return (
      <main className="access">
        <form
          className="pad"
          onSubmit={(e) => {
            e.preventDefault();
            void load(
              values(e.currentTarget)("key"),
              values(e.currentTarget)("email"),
            );
          }}
        >
          <Logo />
          <div className="lock">
            <LockKeyhole size={16} /> Uso interno · San Guillermo
          </div>
          <h2>Gestión Yensen</h2>
          <label>
            Correo electrónico *
            <input required type="email" autoComplete="username" name="email" />
          </label>
          <label>
            Clave de acceso *
            <input
              required
              type="password"
              autoComplete="current-password"
              name="key"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="btn">
            {busy ? "Verificando…" : "Ingresar"}
          </button>
          <a href="/">Volver al portal</a>
        </form>
      </main>
    );
  const { rows } = store,
    index = byId(rows);
  const finances = financeSummary(rows, store.accounts);
  const open = (r: Item) =>
      push((a) => [
        ...a,
        r.kind === "pagos"
          ? index.get(String(r.v.sale)) || r
          : r.kind === "cuentas" && (r.v.generated || r.v.settlement)
            ? (() => {
                const source = index.get(String(r.v.operationId));
                return source?.kind === "pagos"
                  ? index.get(String(source.v.sale)) || source
                  : source || index.get(String(r.v.sale)) || r;
              })()
            : r,
      ]),
    pop = () => push((a) => a.slice(0, -1));
  function persist(
    r: Item,
    extra?: Item,
    linkedCheque?: Item,
    unlinkedCheque?: Item,
  ) {
    const updates = [
      r,
      ...(extra ? [extra] : []),
      ...(linkedCheque ? [linkedCheque] : []),
      ...(unlinkedCheque ? [unlinkedCheque] : []),
    ];
    set((current) =>
      current
        ? {
            ...current,
            rows: [
              ...updates,
              ...current.rows.filter(
                (x) => !updates.some((u) => u.id === x.id && u.kind === x.kind),
              ),
            ],
          }
        : current,
    );
  }
  function save(
    r: Item,
    extra?: Item,
    linkedCheque?: Item,
    unlinkedCheque?: Item,
  ) {
    persist(r, extra, linkedCheque, unlinkedCheque);
    pop();
    void request()
      .then(set)
      .catch(() => fail("Actualizá el panel."));
    notify("Cambios guardados");
  }

  const { has, canCreate } = access(store);
  const area = areas.find((a) => Object.hasOwn(a.tabs, page))!;
  const accounts = clientAccounts(rows);
  const stats = [...accounts.values()];
  const clientCards: [string, number, string][] = [
    ["Todos", stats.length, "fichas de clientes"],
    [
      "Con compras",
      new Set(rows.filter((x) => x.kind === "ventas").map((x) => x.v.client))
        .size,
      "compras registradas",
    ],
    [
      "Con saldo",
      stats.filter((c) => c.positive).length,
      "algún plan en positivo",
    ],
  ];
  const base =
    page === "cuentas" || page === "finanzas"
      ? []
      : page === "agenda"
        ? rows.filter(due).sort((a, b) => due(a).localeCompare(due(b)))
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
  function row(r: Item) {
    const { v, kind } = r;
    const account = kind === "clientes" ? accounts.get(r.id) : undefined;
    const subtotal = account?.plans.length ? account.net : balance(r, rows);
    const amount =
      kind === "vehiculos"
        ? v.price
        : kind === "mandatos"
          ? (v.salePrice ?? v.agreedPrice)
          : (v.price ?? subtotal ?? v.amount ?? v.reported);
    const workshop = kind === "mecanicos" ? workshopTotals(r, rows) : undefined;
    const detail = [
      workshop &&
        "Facturado y otros cargos " +
          amountLabel(workshop.billed, "$") +
          " · Pagado " +
          amountLabel(workshop.paid, "$"),
      account &&
        (account.plans.length
          ? account.plans.length +
            " plan" +
            (account.plans.length === 1 ? "" : "es") +
            " · " +
            account.entries.length +
            " mov."
          : "Sin plan"),
      kind === "cheques" ? chequeType(v.category) : v.category,
      kind === "vehiculos" && (v.entryType || "Ingreso pendiente"),
      kind === "mandatos" && v.name,
      kind === "ventas" &&
        saleEconomics(r, rows).isMandate &&
        "Comisión propia " +
          amountLabel(saleEconomics(r, rows).commission, "$"),
      kind === "cuentas" && v.account,
      kind === "cuentas" && v.generated && "Generado desde operación",
      kind === "gastos" && v.method,
      v.period,
      kind !== "vehiculos" && v.version,
      v.phone,
      v.city,
      v.issuer,
      v.beneficiary,
      v.supplier,
      v.vehicle,
      v.date && dateLabel(String(v.date)),
      due(r) && "Vto. " + dateLabel(due(r)),
    ]
      .filter(Boolean)
      .join(" · ");
    const status =
      kind === "trabajos"
        ? v.billing === "Facturado"
          ? workshopOutstanding(r, rows) > 0
            ? "Pendiente"
            : "Pagado"
          : "Por conciliar"
        : page !== "resumen" && account?.pending
          ? "Revisar"
          : kind === "gastos" && v.method === "Pendiente"
            ? "Pendiente"
            : v.status || v.state;
    const entry = (
      <button key={kind + "-" + r.id} className="entry record-entry" onClick={() => open(r)}>
        {kind === "vehiculos" && <Photo car={publicCar(r)} />}
        {kind === "mandatos" &&
          (index.get(String(v.car)) ? (
            <Photo car={publicCar(index.get(String(v.car))!)} />
          ) : (
            <div className="photo blank">
              <CarFront size={28} />
            </div>
          ))}
        {kind === "ventas" && index.get(String(v.car)) && (
          <Photo car={publicCar(index.get(String(v.car))!)} />
        )}
        <span className="mainText">
          {kind === "mandatos"
            ? index.get(String(v.car))?.v.name || v.vehicle || title(r, index)
            : title(r, index)}
          <small>
            {[pages[page] !== sections[kind] && sections[kind], detail]
              .filter(Boolean)
              .join(" · ") || sections[kind]}
          </small>
          {page !== "resumen" && (r.issue || r.suggest) && (
            <small className="reviewTag">
              {r.issue || "Coincidencia a validar"}
            </small>
          )}
        </span>
        {(status || amount != null) && (
          <span className="record-meta">
            {status && (
              <span className="status" data-state={status}>
                {status}
              </span>
            )}
            {amount != null && (
              <span className="amt">
                {amountLabel(
                  Math.abs(Number(amount)),
                  String(
                    v.currency === "USD"
                      ? "USD"
                      : v.price && kind === "vehiculos" && amount === v.price
                        ? "ARS"
                        : "",
                  ),
                )}
                <small>
                  {Number(amount) < 0
                    ? "Saldo a favor"
                    : kind === "ventas"
                      ? "Precio final"
                      : kind === "mandatos"
                        ? v.salePrice
                          ? "Precio final"
                          : "Precio acordado"
                        : kind === "vehiculos"
                          ? "Precio"
                          : operationFor(r) ||
                            (subtotal !== undefined && !v.price
                              ? account
                                ? "Saldo calculado"
                                : getCaption(kind)
                              : v.currency || (v.price ? "Precio" : ""))}
                </small>
              </span>
            )}
          </span>
        )}
        <ChevronRight />
      </button>
    );
    return kind === "vehiculos" &&
      ["Disponible", "Reservado", "En preparación"].includes(
        String(v.state),
      ) ? (
      <div key={r.id} className="vehicleRow">
        {entry}
        <button
          className={
            "reserveIcon " + (v.state === "Reservado" ? "reserved" : "")
          }
          title={v.state === "Reservado" ? "Desreservar" : "Reservar"}
          aria-label={
            (v.state === "Reservado" ? "Desreservar " : "Reservar ") + v.name
          }
          type="button"
          onClick={async () => {
            try {
              const result = await reserve({
                action: "reserve",
                release: v.state === "Reservado",
                id: r.id,
                rev: r.rev,
              });
              persist(result.row);
              notify(
                result.row.v.state === "Reservado"
                  ? "Vehículo reservado"
                  : "Reserva liberada",
              );
            } catch (e) {
              notify(msg(e));
            }
          }}
        >
          {v.state === "Reservado" ? (
            <BookmarkCheck size={19} />
          ) : (
            <Bookmark size={19} />
          )}
          <span className="vehicle-action-label">
            {v.state === "Reservado" ? "Liberar reserva" : "Reservar"}
          </span>
        </button>
        <button
          disabled={!canCreate("ventas")}
          className="sellIcon"
          title="Registrar venta"
          aria-label={"Registrar venta de " + v.name}
          type="button"
          onClick={() => {
            setSaleCar(r.id);
            setSelling(true);
          }}
        >
          <span aria-hidden="true">$</span>
          <span className="vehicle-action-label">Vender</span>
        </button>
      </div>
    ) : (
      entry
    );
  }
  function box(name: string, items: Item[], to?: Page) {
    return (
      <section className="box">
        <div className="boxHead">
          <h3>{name}</h3>
          {to && (
            <a href={"#" + to}>
              Ver todos <ArrowUpRight size={16} />
            </a>
          )}
        </div>
        {items.length ? (
          items.map(row)
        ) : (
          <p className="none">Sin registros para mostrar.</p>
        )}
      </section>
    );
  }
  const groups =
    page === "gastos"
      ? "period"
      : page === "cheques"
        ? filter
          ? "status"
          : "category"
        : page === "cuotas"
          ? "status"
          : "";
  const pendingTop = stack[stack.length - 1];
  const top = pendingTop?.id
    ? rows.find((x) => x.id === pendingTop.id && x.kind === pendingTop.kind) || pendingTop
    : pendingTop;
  return (
    <PanelActor.Provider value={store.actor}>
    <main className="admin">
      <aside>
        <Logo />
        <nav className="sideNav" aria-label="Secciones">
          {areas.map(({ id, name, icon: Icon }) => {
            return (
              <a
                key={id}
                href={"#" + id}
                aria-current={id === area.id ? "page" : undefined}
                className={id === area.id ? "here" : ""}
              >
                <Icon size={20} />
                <span>{name}</span>
              </a>
            );
          })}
        </nav>
        <a href="/" className="portal">
          Ver portal <ArrowUpRight size={16} />
        </a>
      </aside>
      <div className="desk">
        <div className="bar">
          <span>
            <i /> Gestión local · Privada
          </span>
          <button onClick={() => load()} disabled={busy}>
            <RefreshCw size={15} /> Actualizar
          </button>
          <button onClick={lock}>
            <LogOut size={16} /> Salir
          </button>
        </div>
        <div className="workspace">
          <div className="title">
            <div>
              <p>{area.id === page ? "Yensen Automotores" : area.name}</p>
              <h2>{page === area.id ? area.name : pages[page]}</h2>
            </div>
            {page === "resumen" && (
              <div className="find dashboard-search">
                <Search size={18} />
                <input
                  aria-label="Buscar en toda la gestión"
                  placeholder="Buscar en toda la gestión"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
            )}
            {page === "ventas" && canCreate("ventas") && (
              <button
                className="btn"
                onClick={() => {
                  setSaleCar(undefined);
                  setSelling(true);
                }}
              >
                <Plus size={18} />
                Registrar venta
              </button>
            )}
            {page === "stock" && (
              <button className="btn" onClick={() => open(blank("vehiculos"))}>
                <Plus size={18} />
                Nuevo vehículo
              </button>
            )}
            {page === "mecanicos" && canCreate("movimientos") && (
              <button
                className="btn"
                onClick={() =>
                  open(
                    blank("movimientos", {
                      operation: "Pago al taller",
                      date: day(),
                    }),
                  )
                }
              >
                <Plus size={18} />
                Registrar pago a taller
              </button>
            )}
            {page === "cuentas" && canCreate("cuentas") && (
              <button
                className="back"
                onClick={() => open(blank("cuentas", { date: day() }))}
              >
                <Plus size={15} />
                {actions.cuentas}
              </button>
            )}
            {actions[page] &&
              canCreate(page) &&
              !["mecanicos", "trabajos", "cuentas"].includes(page) && (
                <button className="btn" onClick={() => open(blank(page))}>
                  <Plus size={18} />
                  {actions[page]}
                </button>
              )}
          </div>

          {area.id === "clientes" && page !== "clientes" ? (
            <a className="back" href="#clientes">
              ← Volver a Clientes
            </a>
          ) : (
            area.id !== "clientes" &&
            area.id !== "cheques" &&
            area.id !== "ventas" &&
            !(area.id === "resumen" && page === "resumen") && (
              <div className="subtabs">
                {Object.entries(area.tabs).map(([id, name]) => (
                  <a
                    className={id === page ? "active" : ""}
                    aria-current={id === page ? "page" : undefined}
                    key={id}
                    href={"#" + id}
                  >
                    {name}
                  </a>
                ))}
              </div>
            )
          )}
          {page === "stock" &&
            rows.some(
              (r) =>
                r.kind === "vehiculos" &&
                !r.v.entryType &&
                ["Disponible", "En preparación", "Reservado"].includes(
                  String(r.v.state),
                ),
            ) && (
              <p className="caution">
                {
                  rows.filter(
                    (r) =>
                      r.kind === "vehiculos" &&
                      !r.v.entryType &&
                      ["Disponible", "En preparación", "Reservado"].includes(
                        String(r.v.state),
                      ),
                  ).length
                }{" "}
                vehículos pendientes de clasificar.{" "}
                <a href="#vehiculos">
                  <u>Revisar todos los vehículos</u>
                </a>
              </p>
            )}
          {page === "clientes" && (
            <div className="kpis clientStats">
              {clientCards.map(([label, value, hint], i) => (
                <button
                  key={label}
                  aria-pressed={filter === (i ? label : "")}
                  onClick={() => filterBy(i && filter !== label ? label : "")}
                >
                  <div>{label}</div>
                  <strong>
                    <CountUp value={value} />
                  </strong>
                  <small>{hint}</small>
                </button>
              ))}
            </div>
          )}

          {page === "trabajos" && (
            <p>
              Consultá los arreglos realizados. Para registrar uno nuevo, abrí
              su vehículo.
            </p>
          )}
          {page === "clientes" && (
            <p className="helpLine">
              Abrí un cliente para ver sus compras, financiaciones y cobros. Los
              saldos se calculan con los movimientos registrados.
            </p>
          )}
          {ok && (
            <p className="ok" role="status">
              {ok}
              {ok.startsWith("Hay un envío anterior confirmado") && store.actor && (
                <button type="button" onClick={() => void acknowledge(store.actor!)
                  .then(() => notify("Recibos revisados"))
                  .catch(() => fail("No se pudieron consultar los recibos."))}>
                  Revisé los envíos confirmados
                </button>
              )}
            </p>
          )}
          {page === "resumen" && !q && (
            <Dashboard
              canSeeSales={has("comercio.ver")}
              canSeeStock={has("stock.ver")}
              canSeeMandates={has(
                "stock.ver",
                "personas.ver",
                "mandatos.gestionar",
              )}
              rows={rows}
              open={open}
            />
          )}
          {page === "finanzas" && !has("finanzas.ver") && (
            <p role="status">Sin permiso para consultar Finanzas.</p>
          )}
          {page === "finanzas" &&
            has("finanzas.ver") &&
            !has("comercio.ver", "caja.ver") && (
              <p role="status">
                Tu acceso permite consultar los totales en{" "}
                <a href="/informes">Inicio y finanzas</a>. El detalle requiere
                permisos de caja y comercio.
              </p>
            )}
          {page === "finanzas" &&
            has("finanzas.ver", "comercio.ver", "caja.ver") && (
              <FinanceDashboard
                accounts={store.accounts}
                rows={rows}
                ledger={finances.ledger}
                open={open}
              />
            )}
          {page === "cuentas" && !has("caja.ver") && (
            <p role="status">Sin permiso para consultar caja y bancos.</p>
          )}
          {page === "cuentas" && has("caja.ver") && (
            <CashAccounts
              showAllocation={has("comercio.ver")}
              summary={finances}
              rows={rows}
              open={open}
            />
          )}
          {page !== "finanzas" && page !== "cuentas" && page !== "resumen" && (
            <div className="tools">
              <div className="find">
                <Search size={18} />
                <input
                  aria-label="Buscar"
                  placeholder="Buscar en esta sección"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              {!!choices.length && (
                <select
                  aria-label="Filtrar"
                  value={filter}
                  onChange={(e) => filterBy(e.target.value)}
                >
                  <option value="">Todos</option>
                  {choices.map((c) => (
                    <option key={c} value={c}>
                      {page === "cheques"
                        ? chequeType(c)
                        : index.get(c)?.v.name || c}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          {page === "finanzas" ||
          page === "cuentas" ||
          (page === "resumen" && !q) ? null : (
            <>
              {groups && (
                <div className="summaryBands">
                  {Array.from(
                    new Set(
                      list.map((x) => String(x.v[groups] || "Sin período")),
                    ),
                  ).map((k) => {
                    const group = list.filter(
                      (x) => String(x.v[groups] || "Sin período") === k,
                    );
                    const amounts = group.filter(
                      (x) => typeof x.v.amount === "number",
                    );
                    return (
                      <div key={k}>
                        <small>
                          {k} · {group.length}
                        </small>
                        <strong>
                          {amounts.length ? (
                            page === "cuotas" ? (
                              signedLabel(
                                sum(amounts),
                                "en cobros netos",
                                "en cargos netos",
                              )
                            ) : (
                              <CountUp value={sum(amounts)} />
                            )
                          ) : (
                            "Sin importes"
                          )}
                        </strong>
                        <small>
                          {amounts.length} importes numéricos
                          {page === "cheques" ? " · valor nominal" : ""}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
              {page === "agenda" && (
                <p>
                  Fechas registradas, incluidas las pasadas. El vencimiento no
                  confirma que exista deuda.
                </p>
              )}
              {page === "movimientos" && filter && (
                <div className="balance">
                  Neto de los movimientos filtrados ·{" "}
                  {signedLabel(sum(list), "a favor", "de deuda")}
                </div>
              )}
              {page === "mandatos" ? (
                <>
                  {box(
                    "Mandatos registrados",
                    list.filter((x) => x.v.status !== "Por confirmar"),
                  )}
                  {list.some((x) => x.v.status === "Por confirmar") &&
                    box(
                      "Encargos históricos por confirmar",
                      list.filter((x) => x.v.status === "Por confirmar"),
                    )}
                </>
              ) : (
                box(
                  list.length +
                    (page === "clientes" ? " clientes" : " registros"),
                  list,
                )
              )}
            </>
          )}
        </div>
      </div>
      {selling && (
        <SaleWizard
          accounts={store.accounts ?? []}
          rows={rows}
          initialCar={saleCar}
          close={() => setSelling(false)}
          complete={(updates) => {
            set({ ...store, rows: updates });
            setSelling(false);
            notify("Venta registrada");
          }}
        />
      )}
      {top?.kind === "ventas" && (
        <SaleDetails
          canSettle={has("comercio.ver", "caja.ver", "mandatos.liquidar")}
          sale={top}
          rows={rows}
          close={pop}
          open={open}
          accounts={store.accounts ?? []}
          onUpdate={(updates) => set({ ...store, rows: updates })}
        />
      )}
      {top && top.kind !== "ventas" && (
        <Editor
          key={stack.length + "-" + top.kind + "-" + top.id + "-" + top.rev}
          r={top}
          store={store}
          close={pop}
          open={open}
          back={stack.length > 1 ? pop : undefined}
          persist={persist}
          save={save}
        />
      )}
    </main>
    </PanelActor.Provider>
  );
}
