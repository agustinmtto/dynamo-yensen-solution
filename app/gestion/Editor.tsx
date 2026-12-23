import { type CommandResult, usePanelCommand } from "./usePanelCommand";
import { useEffect, useState, type FormEvent } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Modal, values } from "../shared";
import { day, dateLabel } from "../model";
import {
  clientAccounts,
  operations,
  workshopOutstanding,
  workshopPaid,
  workshopTotals,
  chequeStatus,
  mandateIsOpen,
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
  sections,
  title,
  type Store,
  type Item,
  type Fields,
} from "../business";
import {
  chequeType,
  operationKinds,
  cashOperationKinds,
  operationOrigin,
  saleOf,
  saleEconomics,
} from "../finance";
import { tracksClient } from "./dashboardData";
import {
  getCaption,
  actions,
  access,
  api,
  blank,
  msg,
  signedLabel,
} from "./editorShared";
import { EntryType, VehiclePhotos, MandateFields } from "./VehicleFields";
async function readPhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(bitmap.width, 900);
  canvas.height = (canvas.width * bitmap.height) / bitmap.width;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.8);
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
type History = {
  time: string;
  author: string;
  reason: string | null;
  previous: Item | null;
  current: Item;
};
function chequeStates(r: Item, category: Fields[string]) {
  if (!r.id) return [category === "Propio" ? "Emitido" : "En cartera"];
  const status = String(r.v.status);
  if (["En cartera", "Depositado"].includes(status)) return [status, "Cobrado"];
  if (["Emitido", "Entregado"].includes(status)) return [status, "Debitado"];
  return [status];
}
export function Editor({
  r,
  store,
  open,
  back,
  close,
  save,
  persist,
}: {
  persist: (result: CommandResult) => void;
  r: Item;
  store: Store;
  open: (r: Item) => void;
  back?: () => void;
  close: () => void;
  save: (result: CommandResult) => void;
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
      ["cuentas", "trabajos", "movimientos", "planes", "creditos"].includes(
        r.kind,
      ) ||
      (r.kind === "gastos" && !expensePayment) ||
      (r.kind === "mandatos" && !mandateIsOpen(r)) ||
      (["cuotas", "vencimientos"].includes(r.kind) &&
        r.v.status === "Registrado"));
  const [paidMethod, setPaidMethod] = useState("Efectivo"),
    [paidAccount, setPaidAccount] = useState(defaultCash),
    [paidCheck, setPaidCheck] = useState("");
  const [billHistorical, setBillHistorical] = useState(false),
    [paidNow, setPaidNow] = useState(false);
  const [deletingPerson, setDeletingPerson] = useState(false);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [history, setHistory] = useState<History[] | null>(null),
    [historyError, setHistoryError] = useState(false),
    [selected, select] = useState<Fields>({}),
    [adding, add] = useState(""),
    [newShop, setNewShop] = useState(false),
    [addingAccount, setAddingAccount] = useState(false),
    [draft, setDraft] = useState<Fields>({
      ...r.v,
      ...(r.kind === "cuentas" && !r.id
        ? { category: "Saldo inicial", operation: "Ingreso" }
        : {}),
      ...(["cuotas", "vencimientos"].includes(r.kind) &&
      r.v.status !== "Registrado"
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
    (x) => x.kind === "mandatos" && x.v.car === r.id && mandateIsOpen(x),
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
    (f === "reference" &&
      draft.method === "Cheque" &&
      draft.destination === "Titular") ||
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
        (r.kind === "vehiculos" && ["brand", "model", "plate"].includes(f)) ||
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
  const settlementAccount = draft.category === "Propio" ? r.v.accountId : draft.settlementAccount;
  const settlementCandidates = r.kind === "cheques" && ["Cobrado", "Debitado"].includes(String(draft.status))
    ? rows.filter(x => x.kind === "cuentas" && x.v.category === "Movimiento bancario" &&
      x.v.reversible === 1 && x.v.accountId === settlementAccount &&
      x.v.date === draft.settlementDate && Math.round(Number(x.v.amount) * 100) === Math.round(Number(r.v.amount) * 100) &&
      x.v.operation === (draft.category === "Propio" ? "Egreso" : "Ingreso"))
    : [];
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
  const canReadHistory =
    has("auditoria.ver") &&
    ["vehiculos", "mandatos", "clientes", "mecanicos", "cheques"].includes(
      r.kind,
    );
  useEffect(() => {
    if (!r.id || !canReadHistory) return;
    const controller = new AbortController();
    fetch(api + "?history=" + encodeURIComponent(r.id), {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((a) => {
        if (!a.ok) throw Error();
        return a.json();
      })
      .then((events: History[]) => {
        if (r.kind !== "vehiculos") return setHistory(events);
        const groups: History[] = [];
        for (const event of events) {
          const last = groups.at(-1);
          if (
            last &&
            last.time === event.time &&
            last.author === event.author
          ) {
            // El orden entre alta y actualización de estado en la misma transacción es arbitrario.
            for (const [key, value] of Object.entries(event.current.v)) {
              const before = event.previous?.v[key];
              if (last.previous?.v[key] === value) {
                if (before == null) delete last.previous.v[key];
                else last.previous.v[key] = before;
              } else {
                if (last.current.v[key] === undefined && before != null) {
                  last.previous ??= { ...event.current, v: {} };
                  last.previous.v[key] = before;
                }
                last.current.v[key] = value;
              }
            }
            last.reason ??= event.reason;
          } else groups.push(event);
        }
        setHistory(groups);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHistoryError(true);
      });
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
        save(result);
        return;
      }
      for (const k of fields(r.kind)) {
        const val = get(k);
        if (r.id && r.kind === "mandatos") {
          if (
            ["agreement", "phone", "date", "due", "agreedPrice", "commissionType", "commission"].includes(k) &&
            (moneyFields.includes(k) ? readMoney(val) !== Number(r.v[k]) : String(r.v[k] ?? "") !== val)
          ) {
            if (moneyFields.includes(k) && !Number.isFinite(readMoney(val)))
              throw Error("Revisá el importe del mandato.");
            v[k] = moneyFields.includes(k) ? readMoney(val) : val;
            if (k === "phone") v.holderRev = r.v.holderRev;
          }
          continue;
        }
        if (
          r.id &&
          ["clientes", "mecanicos"].includes(r.kind) &&
          ["phone", "city", "tax", "note"].includes(k)
        ) {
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
      if (r.kind === "cheques" && get("settlementMovement")) v.settlementMovement = get("settlementMovement");
      if (r.kind === "mandatos" && r.id && get("replacementTax"))
        v.replacementTax = get("replacementTax").replace(/[\s-]/g, "");
      if (r.kind === "cuentas" && !r.id) {
        if (addingAccount) {
          v.accountType = get("accountType");
          if (v.accountType === "banco") v.bank = get("bank");
        } else {
          v.accountId = v.account;
          delete v.account;
        }
      }
      if (
        r.kind === "gastos" &&
        String(v.date) > day() &&
        v.method !== "Pendiente"
      )
        throw Error(
          "Para una fecha futura elegí Pendiente. Registrá el pago cuando se realice.",
        );
      if (r.kind === "cheques" && r.id && draft.status === r.v.status) {
        for (const k of ["received", "issuer", "beneficiary", "date"])
          v[k] = get(k);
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
        if (newShop) v.newShop = get("newShop");
        delete v.quantity;
        delete v.unitPrice;
      }
      if (r.kind === "vehiculos" && !r.id && r.v.vehicleId)
        v.vehicleId = r.v.vehicleId;
      if (r.kind === "vehiculos" && r.id) {
        // No reenviar un precio viejo ni borrar un dato que el editor no mostró.
        const controls = new FormData(form);
        for (const k of fields(r.kind)) {
          if (
            !controls.has(k) ||
            k === "opening" ||
            k === "entryType" ||
            String(v[k] ?? "") === String(r.v[k] ?? "").trim()
          ) {
            delete v[k];
          } else if (!get(k)) v[k] = "";
        }
        if (
          "price" in v ||
          "note" in v ||
          v.state === "Disponible" ||
          (controls.get("photo") as File | null)?.size
        ) {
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
      const result = await submitCommand({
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
      save(result);
    } catch (err) {
      fail(msg(err));
    } finally {
      wait(false);
    }
  }
  const recordTypes: Record<string, string> = {
    vehiculos: "Vehículo", mandatos: "Mandato", clientes: "Cliente",
    mecanicos: "Taller o proveedor", trabajos: "Trabajo", cheques: "Cheque",
    gastos: "Gasto", cuentas: "Movimiento de caja", movimientos: "Movimiento de taller",
    planes: "Plan de cliente", cuotas: "Cuota o cobro", creditos: "Crédito",
    vencimientos: "Cuota de crédito", pagos: "Pago de venta",
  };
  const recordTitle = r.id
    ? [title(r, index), r.kind === "mandatos" && index.get(String(r.v.car))?.v.plate].filter(Boolean).join(" · ")
    : "";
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
          {title(x, index)}
          {(operationFor(x) || text) && (
            <small>{[operationFor(x), text].filter(Boolean).join(" · ")}</small>
          )}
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
      <Modal
        wide={!!r.id && !back}
        back={back}
        title={r.id ? (recordTypes[r.kind] ?? sections[r.kind]) + ": " + recordTitle : r.kind === "vehiculos" && r.v.vehicleId ? "Registrar reingreso" : actions[r.kind] || sections[r.kind]}
        close={close}
      >
        <div
          className={"columns editor" + (!r.id || back ? " singleForm" : "")}
        >
          <form className="pad" onSubmit={submit}>
            {expensePayment && (
              <p>
                Importe original {amountLabel(r.v.amount, "$")} · Pendiente{" "}
                {amountLabel(r.v.outstanding, "$")}
              </p>
            )}
            {r.kind === "cuentas" && !r.id && (
              <p>
                Ingresá el saldo de apertura una sola vez. Los cobros y pagos se
                reflejan automáticamente.
              </p>
            )}
            {r.id && ["clientes", "mecanicos"].includes(r.kind) && has("personas.ver", "personas.editar", "registros.dar_baja") && (
              <div>
                <button type="button" className="back" onClick={() => setDeletingPerson(!deletingPerson)}>Dar de baja</button>
                {deletingPerson && <div className="caution">
                  <label>Motivo de baja<input name="personDeleteReason" maxLength={300} /></label>
                  <button type="button" disabled={busy} className="btn" onClick={async e => {
                    const reason = String(new FormData(e.currentTarget.form!).get("personDeleteReason") ?? "").trim();
                    if (!reason) return fail("Indicá el motivo de baja.");
                    wait(true);
                    try {
                      save(await submitCommand({ action: "deletePerson", id: r.id, rev: r.rev, v: { reason } }));
                    } catch (err) { fail(msg(err)); }
                    finally { wait(false); }
                  }}>Confirmar baja</button>
                </div>}
              </div>
            )}
            {r.id && <small>{sections[r.kind]}</small>}
            {r.kind === "vehiculos" && r.id && r.v.vehicleId &&
              ["Vendido", "Fuera de stock"].includes(String(r.v.state)) &&
              has("stock.ver", "stock.editar") &&
              !rows.some(x => x.kind === "vehiculos" && x.v.vehicleId === r.v.vehicleId &&
                !["Vendido", "Fuera de stock"].includes(String(x.v.state))) && (
                <button className="btn" type="button" onClick={() => open(blank("vehiculos", {
                  ...Object.fromEntries(["vehicleId", "brand", "model", "modelVersion", "year", "gear", "fuel", "plate", "body", "chassis"].filter(k => r.v[k] != null).map(k => [k, r.v[k]])),
                }))}>Registrar reingreso</button>
              )}
            <EntryType r={r} draft={draft} setDraft={setDraft} />
            {client && !back && (
              <div className="clientProfile">
                <p>{[r.v.city, r.v.phone].filter(Boolean).join(" · ")}</p>

                <div className="planNet">
                  <small>
                    {client.net < 0 ? "Saldo a favor" : "Saldo total"}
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
                            : "Saldo del plan"}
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
            <VehiclePhotos
              r={r}
              photoRequired={photoRequired}
              activeMandate={back ? undefined : activeMandate}
              open={open}
            />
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
            {suggested && !back && (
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
                Sin cuenta, el ingreso del crédito queda pendiente. Con
                vencimiento se agenda el capital sin registrar un pago.
              </p>
            )}
            <div className="split fields">
              {fields(r.kind).map((f) => {
                if (r.kind === "creditos" && f === "creditor") {
                  if (r.id && !r.v.creditor) return null;
                  return (
                    <label key={f}>
                      Acreedor
                      <select
                        name={f}
                        disabled={!!r.id}
                        defaultValue={r.v.creditor || ""}
                      >
                        <option value="">Nuevo acreedor</option>
                        {store.creditors?.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} · {c.id.slice(0, 8)}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }
                if (
                  r.kind === "creditos" &&
                  f === "account" &&
                  (r.id || !has("caja.ver", "obligaciones.pagar"))
                )
                  return null;
                if (
                  installment &&
                  ((f === "due" && !r.v.due) ||
                    (f === "name" && !charge && !r.id))
                )
                  return null;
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
                if (
                  r.kind === "cuentas" &&
                  !r.id &&
                  ["category", "operation"].includes(f)
                )
                  return (
                    <input key={f} type="hidden" name={f} value={draft[f]} />
                  );
                if (isWork && f === "shop" && newShop)
                  return (
                    <label className="full" key="newShop">
                      <span className="fieldHead">
                        Nombre del taller{" "}
                        <span className="requiredMark">*</span>
                        <button
                          type="button"
                          className="inlineAdd"
                          onClick={() => setNewShop(false)}
                        >
                          Elegir existente
                        </button>
                      </span>
                      <input name="newShop" maxLength={100} required />
                    </label>
                  );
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
                    f === "settlementDate" &&
                    !["Cobrado", "Debitado"].includes(String(draft.status))
                  )
                    return null;
                }
                if (
                  f === "reference" &&
                  (charge ||
                    method !== "Cheque" ||
                    draft.destination !== "Titular")
                )
                  return null;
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
                  [
                    "operation",
                    "name",
                    "invoice",
                    "vehicle",
                    "car",
                    "charge",
                  ].includes(f)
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
                    (r.kind === "vehiculos" && !r.id && !!r.v.vehicleId &&
                      ["brand", "model", "modelVersion", "year", "gear", "fuel", "plate", "body", "chassis"].includes(f)) ||
                    (r.kind === "mandatos" &&
                      !!r.id &&
                      !(
                        ["agreement", "date", "due", "agreedPrice", "commissionType", "commission"].includes(f) ||
                        (f === "phone" && has("personas.editar"))
                      )) ||
                    (r.kind === "vehiculos" &&
                      ((f === "opening" && !!r.id) ||
                        (f === "state" && r.v.state === "Reservado") ||
                        (["price", "note"].includes(f) &&
                          !has("publicaciones.editar")))) ||
                    confirmed ||
                    (installment &&
                      !!r.id &&
                      ["plan", "credit", "due", "name", "operation"].includes(
                        f,
                      )) ||
                    (expensePayment && ["name", "category"].includes(f)) ||
                    (r.kind === "cheques" &&
                      !!r.id &&
                      (["category", "account"].includes(f) ||
                        ((r.v.assigned ||
                          ["Entregado", "Depositado"].includes(
                            String(r.v.status),
                          )) &&
                          ["amount", "due"].includes(f)))) ||
                    (f === "operationId" && !!chequeOrigin) ||
                    (!!r.v[f] &&
                      (f === "car" ||
                        f === "work" ||
                        f === "credit" ||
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
                        (!back || !r.id) &&
                        f !== "credit" &&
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
                              if (isWork && f === "shop") setNewShop(true);
                              else add(f);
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
                            : f === "commission" &&
                                r.v.commissionType === "Porcentaje"
                              ? String(val) + " %"
                              : moneyFields.includes(f)
                                ? val === 0
                                  ? "$ 0"
                                  : amountLabel(val, "$")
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
                              : f === "status" && r.kind === "cheques"
                                ? { settlementDate: day(), settlementMovement: "" }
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
                              : r.kind === "cheques" &&
                                  f === "status" &&
                                  o === r.v.status
                                ? chequeStatus(r)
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
                          setDraft({ ...draft, [f]: e.target.value, ...(f === "settlementAccount" ? { settlementMovement: "" } : {}) })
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
                        maxLength={
                          r.kind === "vehiculos"
                            ? f === "internal"
                              ? 1000
                              : 1500
                            : 2500
                        }
                      />
                    ) : (
                      <input
                        name={f}
                        inputMode={
                          moneyFields.includes(f) ? "decimal" : undefined
                        }
                        min={r.kind === "cheques" && f === "settlementDate" ? String(r.v.due ?? "") : numeric.includes(f) ? 0 : undefined}
                        max={r.kind === "cheques" && f === "settlementDate" ? day() : undefined}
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
                            : f === "settlementDate"
                              ? (e) => setDraft(d => ({ ...d, settlementDate: e.target.value, settlementMovement: "" }))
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
                    {r.kind === "cheques" && f === "settlementDate" && (
                      <small>Registrá la fecha efectiva cuando el banco confirme el cobro o débito. {r.v.due && "Vencimiento: " + dateLabel(String(r.v.due)) + "."}</small>
                    )}
                  </Field>
                );
              })}
            </div>

            {settlementCandidates.length > 0 && (
              <label>
                Asiento bancario coincidente *
                <select name="settlementMovement" required value={String(draft.settlementMovement ?? "")}
                  onChange={e => setDraft(d => ({ ...d, settlementMovement: e.target.value }))}>
                  <option value="">Seleccioná el asiento a conciliar</option>
                  {settlementCandidates.map(x => (
                    <option key={x.id} value={x.id}>{title(x, index)} · {dateLabel(String(x.v.date))} · {amountLabel(x.v.amount, "$")} · {x.v.createdAt || x.id}</option>
                  ))}
                </select>
                <small>Se vinculará el asiento existente sin duplicar el movimiento de caja.</small>
              </label>
            )}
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
            {r.kind === "mandatos" && r.id && !confirmed && (
              <label>Cambiar titular (CUIT/CUIL de una persona con rol titular)
                <input name="replacementTax" inputMode="numeric" placeholder="Dejá vacío para conservar el titular" />
                <small>Para cerrar o devolver el mandato, retirá la unidad desde Vehículos. Las ventas registradas conservan sus condiciones.</small>
              </label>
            )}
            <MandateFields
              r={r}
              draft={draft}
              inlineMandate={inlineMandate}
              confirmed={confirmed}
              canRead={has("mandatos.ver_documentos")}
            />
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
                <button className="btn" disabled={busy}>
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
          {r.id && !back && (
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
                      .filter(
                        ([kind]) =>
                          canCreate(kind) &&
                          (r.kind !== "cheques" ||
                            (!r.v.assigned &&
                              (kind === "cuotas"
                                ? r.v.status === "En cartera"
                                : r.v.status === "Emitido"))),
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
                  <p>
                    Capital {amountLabel(r.v.amount, "$")} · Por recibir{" "}
                    {amountLabel(r.v.receivable, "$")}
                  </p>
                  {Number(r.v.receivable) > 0 &&
                    has("caja.ver", "obligaciones.pagar") && (
                      <form
                        onSubmit={async (event) => {
                          event.preventDefault();
                          const get = values(event.currentTarget);
                          const amount = readMoney(get("amount"));
                          if (!(amount > 0))
                            return fail(
                              "Revisá el importe del ingreso del crédito.",
                            );
                          fail("");
                          wait(true);
                          try {
                            const result = await submitCommand({
                              action: "disburse",
                              kind: "creditos",
                              id: r.id,
                              v: {
                                amount,
                                date: get("date"),
                                account: get("account"),
                              },
                            });
                            save(result);
                          } catch (error) {
                            fail(msg(error));
                          } finally {
                            wait(false);
                          }
                        }}
                      >
                        <h3>Registrar ingreso del crédito</h3>
                        <label>
                          Importe recibido
                          <input
                            name="amount"
                            inputMode="decimal"
                            required
                            defaultValue={moneyInputValue(r.v.receivable)}
                          />
                        </label>
                        <label>
                          Fecha del ingreso del crédito
                          <input
                            type="date"
                            name="date"
                            required
                            defaultValue={day()}
                          />
                        </label>
                        <label>
                          Cuenta de ingreso
                          <select name="account" required defaultValue="">
                            <option value="">Seleccionar cuenta</option>
                            {available.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.nombre}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button className="btn" disabled={busy}>
                          Registrar ingreso del crédito
                        </button>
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
                <div className="relatedRecords">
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
                  <summary>
                    Cambios guardados ·{" "}
                    {historyError
                      ? "No disponible"
                      : (history?.length ?? "Cargando…")}
                  </summary>
                  {historyError && (
                    <p role="alert">No se pudo leer el historial.</p>
                  )}
                  {history?.length === 0 && <p>Sin cambios registrados.</p>}
                  {history?.map((h, i) => (
                    <div className="change" key={h.time + i}>
                      <b>
                        {new Date(h.time).toLocaleString("es-AR", {
                          timeZone: "America/Argentina/Buenos_Aires",
                        })}{" "}
                        · {h.author}
                      </b>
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
          save={(result) => {
            persist(result);
            select({ ...selected, [adding]: result.row.id });
            add("");
          }}
        />
      )}
    </>
  );
}
