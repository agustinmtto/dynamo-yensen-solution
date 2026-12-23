import { Modal } from "../shared";
import { usePanelCommand, type CommandResult } from "./usePanelCommand";
import type { PanelAccount } from "../business";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Landmark,
  Search,
  Wallet,
} from "lucide-react";
import {
  byId,
  operationFor,
  searchable,
  signedAmount,
  title,
  type Item,
} from "../business";
import { clean, dateLabel, fmt } from "../model";
import { cashAccountsData, type CashSummary } from "./cashAccountsData";
import { validDate } from "./dashboardData";
import { CountUp } from "./CountUp";

const money = (value: number) =>
  Number.isFinite(value)
    ? (value < 0 ? "−" : "") + "$ " + fmt(Math.abs(value))
    : "Por confirmar";
const unassignedAccount = "__sin_cuenta__";
type Direction = "" | "Ingreso" | "Egreso";

function BalanceOverview({
  showAllocation,
  summary,
  withoutInitial,
}: {
  summary: CashSummary;
  withoutInitial: number;
  showAllocation: boolean;
}) {
  const allocationPending = summary.unallocatedMandateReceipts > 0;
  return (
    <section className="cash-overview" aria-label="Dinero en caja y bancos">
      {showAllocation && (
        <div className="cash-available">
          <span>
            <Wallet size={18} /> Disponible de Yensen
          </span>
          <strong>
            {allocationPending ? (
              "Por confirmar"
            ) : (
              <CountUp value={summary.available} format={money} />
            )}
          </strong>
          <p>
            {allocationPending
              ? "Hay cobros de mandatos sin comisión definida."
              : summary.available < 0
                ? withoutInitial > 0
                  ? "Saldo negativo registrado · Faltan saldos iniciales"
                  : "Saldo propio registrado negativo"
                : "Saldo total menos los fondos de titulares"}
          </p>
        </div>
      )}
      <div className="cash-overview-detail">
        <span>Saldo total en caja y bancos</span>
        <strong className={summary.net < 0 ? "cash-negative" : ""}>
          <CountUp value={summary.net} format={money} />
        </strong>
        <p>Dinero según los movimientos registrados.</p>
      </div>
      {showAllocation && (
        <div className="cash-overview-detail">
          <span>Fondos de titulares</span>
          <strong>
            <CountUp value={summary.held} format={money} />
            {allocationPending && " *"}
          </strong>
          <p>Dinero recibido que corresponde a los titulares.</p>
          <a href="#finanzas">
            Ver liquidaciones <ArrowRight size={13} />
          </a>
        </div>
      )}
    </section>
  );
}

function AccountList({
  accounts,
  selected,
  select,
}: {
  accounts: ReturnType<typeof cashAccountsData>["accounts"];
  selected: string;
  select: (name: string) => void;
}) {
  const [showEmpty, setShowEmpty] = useState(false);
  const relevant = accounts.filter(
    (account) =>
      account.cash || account.movements.length > 0 || account.name === selected,
  );
  const empty = accounts.filter((account) => !relevant.includes(account));
  const visible = showEmpty ? [...relevant, ...empty] : relevant;
  return (
    <section className="cash-panel" aria-label="Saldos por cuenta">
      <div className="cash-panel-heading">
        <div>
          <h3>Cuentas</h3>
          <p>Ingresos y egresos acumulados por cuenta.</p>
        </div>
      </div>
      <div className="cash-account-columns" aria-hidden="true">
        <span>Cuenta</span>
        <span>Ingresos</span>
        <span>Egresos</span>
        <span>Saldo registrado</span>
        <span />
      </div>
      {visible.map((account) => {
        const Icon = account.cash ? Wallet : Landmark;
        const recorded = account.movements.length > 0;
        return (
          <button
            key={account.name}
            type="button"
            className="cash-account-row"
            aria-pressed={selected === account.name}
            aria-controls="cash-movements"
            onClick={() =>
              select(selected === account.name ? "" : account.name)
            }
          >
            <span className="cash-account-name">
              <span className="cash-account-icon">
                <Icon size={19} />
              </span>
              <span>
                <b>{account.name}</b>
                <small>
                  {account.hasInitial
                    ? "Saldo inicial " + money(account.initial)
                    : recorded
                      ? "Sin saldo inicial registrado"
                      : "Sin movimientos registrados"}
                </small>
              </span>
            </span>
            <span className="cash-account-figure">
              <small>Ingresos</small>
              <b className="cash-positive">
                {recorded ? money(account.income) : "—"}
              </b>
            </span>
            <span className="cash-account-figure">
              <small>Egresos</small>
              <b>{recorded ? money(account.expenses) : "—"}</b>
            </span>
            <span className="cash-account-figure">
              <small>Saldo</small>
              <b className={account.net < 0 ? "cash-negative" : ""}>
                {recorded ? money(account.net) : "—"}
              </b>
            </span>
            <ChevronRight size={17} />
          </button>
        );
      })}
      {empty.length > 0 && (
        <button
          className="cash-empty-accounts"
          type="button"
          aria-expanded={showEmpty}
          onClick={() => setShowEmpty(!showEmpty)}
        >
          {showEmpty ? "Ocultar" : "Ver"} {empty.length}{" "}
          {empty.length === 1
            ? "cuenta sin movimientos"
            : "cuentas sin movimientos"}
          <ChevronDown size={16} />
        </button>
      )}
    </section>
  );
}

function MovementRow({
  record,
  account,
  index,
  open,
}: {
  record: Item;
  account: string;
  index: Map<string, Item>;
  open: (row: Item) => void;
}) {
  const incoming = operationFor(record) === "Ingreso";
  const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
  const source = index.get(String(record.v.operationId));
  const sale = index.get(String(record.v.sale));
  const related = sale || source;
  const name = String(
    record.v.name || record.v.category || title(record, index),
  );
  const description =
    related && related.id !== record.id ? title(related, index) : "";
  const amount = signedAmount(record);
  const date = validDate(record.v.date)
    ? dateLabel(record.v.date)
    : "Sin fecha";
  return (
    <button
      className="entry cash-movement-row"
      type="button"
      onClick={() => open(record)}
    >
      <span
        className={"cash-movement-icon " + (incoming ? "cash-in" : "cash-out")}
      >
        <Icon size={20} />
      </span>
      <span className="cash-movement-date">{date}</span>
      <span className="cash-movement-name">
        <b>{name}</b>
        <small>
          {[
            account,
            description && description !== name ? description : "",
            record.v.category && record.v.category !== name
              ? record.v.category
              : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
        <small className="cash-mobile-date">{date}</small>
        {(record.issue || record.suggest) && (
          <small className="cash-movement-review">Datos a revisar</small>
        )}
      </span>
      <span className="cash-movement-value">
        <b className={incoming ? "cash-positive" : "cash-negative"}>
          {record.v.amount == null || !Number.isFinite(amount)
            ? "Sin importe"
            : (incoming && amount > 0 ? "+" : "") + money(amount)}
        </b>
        <small>{incoming ? "Ingreso" : "Egreso"}</small>
      </span>
      <ChevronRight size={16} />
    </button>
  );
}

function EditAccount({
  accounts,
  persist,
}: {
  accounts: PanelAccount[];
  persist: (result: CommandResult) => void;
}) {
  const [id, choose] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const submit = usePanelCommand();
  const account = accounts.find((a) => a.id === id);
  return (
    <>
      <button
        className="back"
        onClick={() => {
          choose(accounts[0].id);
          fail("");
        }}
      >
        Editar cuenta
      </button>
      {account && (
        <Modal title={"Editar cuenta: " + account.nombre} close={() => choose("")}>
          <form
            className="pad"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              wait(true);
              try {
                persist(
                  await submit({
                    action: "editAccount",
                    id,
                    rev: account.version,
                    v: {
                      name: form.get("name"),
                      bank: form.get("bank") ?? undefined,
                    },
                  }),
                );
                choose("");
              } catch (err) {
                fail(
                  err instanceof Error
                    ? err.message
                    : "No se pudo editar la cuenta.",
                );
              } finally {
                wait(false);
              }
            }}
          >
            <label>
              Cuenta a editar
              <select value={id} onChange={(e) => choose(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label key={id}>
              Nombre de la cuenta *
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={account.nombre}
              />
            </label>
            {account.tipo === "banco" && (
              <label key={"bank" + id}>
                Banco *
                <input
                  name="bank"
                  required
                  maxLength={100}
                  defaultValue={account.banco ?? ""}
                />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="btn" disabled={busy}>
              Guardar cambios
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function CashAccounts({
  editable,
  persist,
  showAllocation,
  summary,
  rows,
  open,
}: {
  editable?: PanelAccount[];
  persist: (result: CommandResult) => void;
  summary: CashSummary;
  rows: Item[];
  showAllocation: boolean;
  open: (row: Item) => void;
}) {
  const [selected, select] = useState("");
  const [direction, setDirection] = useState<Direction>("");
  const [query, setQuery] = useState("");
  const [movementPage, setMovementPage] = useState(0);
  const pageSize = 30;
  const data = cashAccountsData(summary);
  const index = byId(rows);
  const accountNames = new Map(
    data.accounts.map((a) => [a.id ?? clean(a.name), a.name]),
  );
  const accountFor = (record: Item) =>
    accountNames.get(
      String(record.v.accountId || clean(String(record.v.account || ""))),
    ) || unassignedAccount;
  const selectedExists =
    selected === unassignedAccount
      ? data.unassigned.length > 0
      : data.accounts.some((a) => a.name === selected);
  const current = selectedExists ? selected : "";
  const search = clean(query);
  const movements = summary.ledger
    .filter((record) => {
      if (current && current !== accountFor(record)) return false;
      if (direction && operationFor(record) !== direction) return false;
      if (!search) return true;
      if (search.startsWith("#")) return clean("#" + record.id) === search;
      const source = index.get(String(record.v.operationId));
      return (
        searchable(record, index).includes(search) ||
        (!!source && searchable(source, index).includes(search))
      );
    })
    .sort(
      (a, b) =>
        String(b.v.date || "").localeCompare(String(a.v.date || "")) ||
        String(b.v.createdAt || "").localeCompare(String(a.v.createdAt || "")) || a.id.localeCompare(b.id),
    );
  const pageCount = Math.max(1, Math.ceil(movements.length / pageSize));
  const page = Math.min(movementPage, pageCount - 1);
  const visibleMovements = movements.slice(page * pageSize, (page + 1) * pageSize);
  return (
    <div className="cash-accounts">
      {!!editable?.length && (
        <EditAccount accounts={editable} persist={persist} />
      )}
      <BalanceOverview
        showAllocation={showAllocation}
        summary={summary}
        withoutInitial={data.withoutInitial}
      />
      <p className="cash-data-note">
        Saldos calculados con los movimientos cargados.
        {data.withoutInitial > 0 &&
          " " +
            data.withoutInitial +
            (data.withoutInitial === 1
              ? " cuenta sin saldo inicial registrado."
              : " cuentas sin saldo inicial registrado.")}
        {data.review > 0 &&
          " " +
            data.review +
            (data.review === 1
              ? " movimiento con datos a validar."
              : " movimientos con datos a validar.")}
        {data.unassigned.length > 0 &&
          " " +
            data.unassigned.length +
            " movimientos sin cuenta asignada, pendientes de asociar."}
        {summary.unallocatedMandateReceipts > 0 &&
          " * Fondos de titulares calculados parcialmente."}
      </p>
      <AccountList
        accounts={data.accounts}
        selected={current}
        select={value => { select(value); setMovementPage(0); }}
      />
      <section className="cash-panel cash-movements" id="cash-movements">
        <div className="cash-panel-heading">
          <div>
            <h3>Movimientos</h3>
            <p>
              {current && current !== unassignedAccount
                ? current
                : current === unassignedAccount
                  ? "Sin cuenta asignada"
                  : "Todas las cuentas"}{" "}
              · {movements.length}{" "}
              {movements.length === 1 ? "movimiento" : "movimientos"}
            </p>
          </div>
        </div>
        <div className="cash-movement-tools">
          <div className="find">
            <Search size={17} />
            <input
              aria-label="Buscar movimiento"
              placeholder="Buscar movimiento"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setMovementPage(0); }}
            />
          </div>
          <select
            aria-label="Cuenta de los movimientos"
            value={current}
            onChange={(e) => { select(e.target.value); setMovementPage(0); }}
          >
            <option value="">Todas las cuentas</option>
            {data.accounts.map((a) => (
              <option key={a.name} value={a.name}>
                {a.name}
              </option>
            ))}
            {data.unassigned.length > 0 && (
              <option value={unassignedAccount}>Sin cuenta asignada</option>
            )}
          </select>
          <div
            className="cash-direction"
            role="group"
            aria-label="Tipo de movimiento"
          >
            {(
              [
                ["", "Todos"],
                ["Ingreso", "Ingresos"],
                ["Egreso", "Egresos"],
              ] as [Direction, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === direction}
                onClick={() => { setDirection(id); setMovementPage(0); }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {movements.length ? (
          visibleMovements.map((record) => (
            <MovementRow
              record={record}
              key={record.id}
              account={
                accountFor(record) === unassignedAccount
                  ? "Sin cuenta asignada"
                  : accountFor(record)
              }
              index={index}
              open={open}
            />
          ))
        ) : (
          <p className="cash-empty">Sin movimientos para esta selección.</p>
        )}
        {pageCount > 1 && (
          <nav className="list-pagination" aria-label="Paginación de movimientos">
            <button className="back" disabled={page === 0} onClick={() => setMovementPage(page - 1)}>Anterior</button>
            <span>Página {page + 1} de {pageCount}</span>
            <button className="back" disabled={page + 1 >= pageCount} onClick={() => setMovementPage(page + 1)}>Siguiente</button>
          </nav>
        )}
      </section>
    </div>
  );
}
