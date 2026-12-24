"use client";
import {
  type CommandResult,
  acknowledge,
  PanelActor,
  pendingNotice,
  usePanelCommand,
} from "./usePanelCommand";
import { useEffect, useState } from "react";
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
import { Logo, Photo, values } from "../shared";
import { day, dateLabel, clean } from "../model";
import {
  chequeStatus,
  stockCanOperate,
  clientAccounts,
  workshopOutstanding,
  workshopTotals,
  operationFor,
  amountLabel,
  balance,
  byId,
  due,
  label,
  sections,
  sum,
  title,
  type Store,
  type Item,
} from "../business";
import { financeSummary, chequeType, saleEconomics } from "../finance";
import { SaleWizard, SaleDetails } from "./Sales";
import { Dashboard } from "./Dashboard";
import { CountUp } from "./CountUp";
import { FinanceDashboard } from "./FinanceDashboard";
import { CashAccounts } from "./CashAccounts";
import {
  getCaption,
  actions,
  access,
  api,
  publicCar,
  blank,
  msg,
  signedLabel,
} from "./editorShared";
import { Editor } from "./Editor";
import { People } from "./People";
import { panelList, paginatePanelList, vehicleGroup } from "./listData";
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

export default function Admin() {
  const [store, set] = useState<Store | null>(null),
    [page, tab] = useState<Page>("resumen"),
    [selling, setSelling] = useState(false),
    [peopleOpen, setPeopleOpen] = useState(false),
    [saleCar, setSaleCar] = useState<string | undefined>(),
    [query, search] = useState(""),
    [filter, filterBy] = useState(""),
    [stack, push] = useState<Item[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(true),
    [ok, notify] = useState("");
  const reserve = usePanelCommand(store?.actor);
  const listKey = JSON.stringify([page, query, filter]);
  const [listPosition, setListPosition] = useState({ key: "", page: 0 });
  const requestedPage = listPosition.key === listKey ? listPosition.page : 0;
  const [listResult, setListResult] = useState<{ snapshot: Store; key: string; requested: number; data: ReturnType<typeof paginatePanelList> } | null>(null);
  const [listError, setListError] = useState("");
  const [listRetry, setListRetry] = useState(0);
  useEffect(() => {
    if (!store || ["cuentas", "finanzas"].includes(page) || (page === "resumen" && !clean(query))) return;
    const controller = new AbortController();
    setListError("");
    const params = new URLSearchParams({ list: page, query, filter, page: String(requestedPage) });
    fetch(api + "?" + params, {
      cache: "no-store", signal: controller.signal, headers: store.actor ? { "x-actor": store.actor } : {},
    }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "No se pudo consultar el listado.");
      if (!controller.signal.aborted) setListResult({ snapshot: store, key: listKey, requested: requestedPage, data });
    }).catch(error => {
      if (!controller.signal.aborted) setListError(msg(error));
    });
    return () => controller.abort();
  }, [store, page, query, filter, listKey, requestedPage, listRetry]);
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
    setPeopleOpen(false);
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
      setPeopleOpen(false);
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
        ...a.slice(0, 1),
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
  function persist(result: CommandResult) {
    set((current) =>
      current && current.actor === result.actor
        ? {
            actor: current.actor,
            rows: result.updates,
            accounts: result.accounts ?? current.accounts,
            creditors: result.creditors,
            permissions: result.permissions,
          }
        : current,
    );
  }
  function save(result: CommandResult) {
    persist(result);
    pop();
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
  const { choices, list } = panelList(rows, page, query, filter);
  const q = clean(query);
  const visible = listResult?.snapshot === store && listResult.key === listKey && listResult.requested === requestedPage ? listResult.data : null;
  const visibleItems = visible?.items ?? [];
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
      kind === "vehiculos" && v.entryType === "Mandato de venta" &&
        rows.find(x => x.kind === "mandatos" && x.v.car === r.id)?.v.status,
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
            : kind === "cheques"
              ? chequeStatus(r)
              : v.status || v.state;
    const entry = (
      <button
        key={kind + "-" + r.id}
        className="entry record-entry"
        onClick={() => open(r)}
      >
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
          disabled={!has("stock.ver", "stock.reservar") ||
            (v.state !== "Reservado" && !stockCanOperate(r))}
          title={v.state === "Reservado" ? "Desreservar" : v.mandateAvailable === 0 ? "Mandato sin vigencia" : "Reservar"}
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
              persist(result);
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
          disabled={!canCreate("ventas") || !stockCanOperate(r)}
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
  const groups = page === "cuotas" ? "status" : "";
  const expenseTotal =
    page === "gastos"
      ? list.reduce((n, x) => n + Math.round(Number(x.v.amount) * 100), 0)
      : 0;
  const expenseDue =
    page === "gastos"
      ? list.reduce(
          (n, x) => n + Math.round(Number(x.v.outstanding || 0) * 100),
          0,
        )
      : 0;
  const alerts =
    page === "cheques" ? list.filter((x) => due(x) && due(x) <= day(7)) : [];
  const late = alerts.filter((x) => due(x) < day()).length;
  const pendingTop = stack[stack.length - 1];
  const top = pendingTop?.id
    ? rows.find((x) => x.id === pendingTop.id && x.kind === pendingTop.kind) ||
      pendingTop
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
              {page === "stock" && canCreate("vehiculos") && (
                <button
                  className="btn"
                  onClick={() => open(blank("vehiculos"))}
                >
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
                Abrí un cliente para ver sus compras, financiaciones y cobros.
                Los saldos se calculan con los movimientos registrados.
              </p>
            )}
            {(page === "clientes" || page === "mecanicos" || page === "mandatos") && has("personas.ver") && (
              <button className="back" onClick={() => setPeopleOpen(true)}>Administrar personas y papelera</button>
            )}
            {ok && (
              <p className="ok" role="status">
                {ok}
                {ok.startsWith("Hay un envío anterior confirmado") &&
                  store.actor && (
                    <button
                      type="button"
                      onClick={() =>
                        void acknowledge(store.actor!)
                          .then(() => notify("Recibos revisados"))
                          .catch(() =>
                            fail("No se pudieron consultar los recibos."),
                          )
                      }
                    >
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
                  El detalle requiere permisos de caja y comercio.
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
                editable={canCreate("cuentas") ? store.accounts : undefined}
                persist={persist}
                summary={finances}
                rows={rows}
                open={open}
              />
            )}
            {page !== "finanzas" &&
              page !== "cuentas" &&
              page !== "resumen" && (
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
                {page === "gastos" && list.length > 0 && (
                  <div className="summaryBands">
                    <div>
                      <small>Total de gastos</small>
                      <strong>{amountLabel(expenseTotal / 100, "$")}</strong>
                    </div>
                    <div>
                      <small>Pagado</small>
                      <strong>
                        {amountLabel((expenseTotal - expenseDue) / 100, "$")}
                      </strong>
                    </div>
                    <div>
                      <small>Pendiente</small>
                      <strong>{amountLabel(expenseDue / 100, "$")}</strong>
                    </div>
                  </div>
                )}
                {alerts.length > 0 && (
                  <p className="caution" role="status">
                    Cheques vencidos: {late} · Vencen hoy o en los próximos 7
                    días: {alerts.length - late}
                  </p>
                )}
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
                          <small>{amounts.length} importes numéricos</small>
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
                {listError ? (
                  <div role="alert">{listError} <button className="back" onClick={() => setListRetry(n => n + 1)}>Reintentar</button></div>
                ) : !visible ? <p role="status">Cargando registros…</p> : page === "vehiculos" && visibleItems.length > 0 ? (
                  ["Disponibles", "Unidades por mandato", "Reservados", "En preparación", "Fuera de stock"].map((name, group) => {
                    const items = visibleItems.filter((r) => vehicleGroup(page, r) === group);
                    return items.length ? <section key={name}>{box(name, items)}</section> : null;
                  })
                ) : page === "mandatos" ? (
                  <>
                    {box(
                      "Mandatos registrados",
                      visibleItems.filter((x) => x.v.status !== "Por confirmar"),
                    )}
                    {visibleItems.some((x) => x.v.status === "Por confirmar") &&
                      box(
                        "Encargos históricos por confirmar",
                        visibleItems.filter((x) => x.v.status === "Por confirmar"),
                      )}
                  </>
                ) : (
                  box(
                    visible.total +
                      (page === "clientes" ? " clientes" : " registros"),
                    visibleItems,
                  )
                )}
                {visible && visible.pageCount > 1 && (
                  <nav className="list-pagination" aria-label="Paginación de registros">
                    <button className="back" disabled={visible.current === 0} onClick={() => setListPosition({key:listKey,page:visible.current-1})}>Anterior</button>
                    <span aria-live="polite">Página {visible.current + 1} de {visible.pageCount} · {visible.total} registros</span>
                    <button className="back" disabled={visible.current + 1 >= visible.pageCount} onClick={() => setListPosition({key:listKey,page:visible.current+1})}>Siguiente</button>
                  </nav>
                )}
              </>
            )}
          </div>
        </div>
        {peopleOpen && store.actor && (
          <People actor={store.actor} canTrash={has("registros.ver_papelera")} canDelete={has("personas.editar", "registros.dar_baja")} canRestore={has("personas.editar", "registros.restaurar", "registros.ver_papelera")} close={() => setPeopleOpen(false)} persist={persist} />
        )}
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
            back={stack.length > 1 ? pop : undefined}
            open={stack.length > 1 ? undefined : open}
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
