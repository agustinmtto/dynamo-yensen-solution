import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  Landmark,
  ChevronDown,
  TrendingUp,
  HandCoins,
  ReceiptText,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  amountLabel,
  byId,
  due,
  title,
  type Item,
  type PanelAccount,
} from "../business";
import { ReportTasks } from "./ReportTasks";
import { CountUp } from "./CountUp";
import { chequeType } from "../finance";
import { dateLabel } from "../model";
import {
  financeDashboardData,
  validAmount,
  type FinancePeriod,
} from "./financeDashboardData";

type Data = ReturnType<typeof financeDashboardData>;
type Amounts = Data["sales"]["gross"];
const money = (amount: number) =>
  (amount < 0 ? "−" : "") + amountLabel(Math.abs(amount), "$");
const amount = (data: Amounts) =>
  data.count ? money(data.total) + (data.missing ? " (parcial)" : "") : "—";
const monthLabel = (date: string) =>
  new Intl.DateTimeFormat("es-AR", { month: "short", timeZone: "UTC" }).format(
    new Date(date + "T00:00:00Z"),
  );
const ranges: [FinancePeriod, string][] = [
  ["month", "Este mes"],
  ["quarter", "Últimos 3 meses"],
  ["year", "Este año"],
];

type Figure = { value: number | null; partial?: boolean };
function Card({
  label,
  icon: Icon,
  href,
  value,
  partial,
  children,
}: Figure & {
  label: string;
  icon: LucideIcon;
  href: string;
  children?: ReactNode;
}) {
  return (
    <a
      className={"dashboard-kpi" + (children ? " dashboard-featured" : "")}
      href={href}
    >
      <div className="dashboard-kpi-head">
        <span>
          <Icon size={17} /> {label}
        </span>
        <ArrowUpRight size={17} />
      </div>
      <strong aria-label={value === null ? "Sin datos" : undefined}>
        {value === null ? "—" : <CountUp value={value} format={money} />}
        {partial && value !== null && <small> (parcial)</small>}
      </strong>
      {children}
    </a>
  );
}

function Breakdown({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="finance-breakdown-row">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

// Current balances are independent of the period selected for revenue and expenses.
const periodFigure = (data: Amounts): Figure => ({
  value: data.count ? data.total : null,
  partial: data.missing > 0,
});
const outstanding = (data: Amounts): Figure =>
  data.count || data.missing ? periodFigure(data) : { value: 0 };

const balanceFigure = (value: number, incomplete: boolean): Figure => ({
  value: incomplete && !value ? null : value,
  partial: incomplete,
});

function CurrentBalances({ data }: { data: Data }) {
  const {
    cash,
    payableToOwners: owners,
    receivables,
    credits,
    cheques,
    pendingExpenses,
  } = data;
  return (
    <section className="finance-balance-section">
      <h3>Saldos actuales</h3>
      <div className="dashboard-kpis finance-balance-kpis">
        <Card
          label="Caja y bancos"
          icon={Landmark}
          href="#cuentas"
          value={cash.net}
        >
          <p>Saldo total registrado</p>
          <div className="finance-card-breakdown">
            {cash.accountTotals.map((account) => (
              <Breakdown
                key={account.name}
                label={account.name}
                value={money(account.net)}
              />
            ))}
            <div className="finance-mandate-breakdown">
              {owners.held > 0 && (
                <Breakdown
                  label="Fondos de titulares"
                  value={
                    money(owners.held) +
                    (owners.unallocatedReceipts ? " (parcial)" : "")
                  }
                />
              )}
              <Breakdown
                label="Disponible para Yensen"
                value={owners.unallocatedReceipts ? "—" : money(cash.available)}
              />
            </div>
          </div>
        </Card>
        <Card
          label="Por cobrar a clientes"
          icon={HandCoins}
          href="#clientes"
          {...balanceFigure(receivables.total, receivables.unknownPlans > 0)}
        />
        <Card
          label="Créditos por pagar"
          icon={CreditCard}
          href="#creditos"
          {...balanceFigure(credits.total, credits.unknown > 0)}
        />
        <Card
          label="Cheques por cobrar"
          icon={ReceiptText}
          href="#cheques"
          {...outstanding(cheques.received)}
        />
        <Card
          label="Cheques por debitar"
          icon={ReceiptText}
          href="#cheques"
          {...outstanding(cheques.own)}
        />
        <Card
          label="Por liquidar a titulares"
          icon={Wallet}
          href="#ventas"
          {...balanceFigure(owners.pending, owners.unconfirmed > 0)}
        />
        <Card
          label="Deuda con talleres"
          icon={Wrench}
          href="#trabajos"
          {...outstanding(data.workshops)}
        />
        <Card
          label="Gastos por pagar"
          icon={ReceiptText}
          href="#gastos"
          {...outstanding(pendingExpenses)}
        />
      </div>
    </section>
  );
}

function PeriodMetrics({ data }: { data: Data }) {
  const { sales, collected, expenses } = data;
  return (
    <div className="dashboard-kpis finance-period-kpis">
      <Card
        label="Ventas propias y comisiones"
        icon={TrendingUp}
        href="#ventas"
        {...periodFigure(sales.revenue)}
      />
      <Card
        label="Cobros acreditados"
        icon={HandCoins}
        href="#cuentas"
        {...periodFigure(collected)}
      />
      <Card
        label="Gastos generales"
        icon={ReceiptText}
        href="#gastos"
        {...periodFigure(expenses)}
      />
    </div>
  );
}

function RevenueExpenseChart({ data }: { data: Data }) {
  if (!data.months.some((m) => m.revenue.count || m.expenses.count))
    return null;
  const highest = Math.max(
    0,
    ...data.months.flatMap((m) => [m.revenue.total, m.expenses.total]),
  );
  const step =
    highest > 0 ? Math.pow(10, Math.floor(Math.log10(highest / 4))) : 1;
  const scale = Math.max(1, Math.ceil(highest / (4 * step)) * 4 * step);
  const formatAxis = (n: number) =>
    "$ " +
    new Intl.NumberFormat("es-AR", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(n);
  const gridStyle = {
    gridTemplateColumns: "repeat(" + data.months.length + ", minmax(0, 1fr))",
  };
  return (
    <section className="dashboard-panel finance-trends">
      <div className="dashboard-panel-heading">
        <h3>Ingresos y gastos por mes</h3>
      </div>
      <div className="dashboard-legend">
        <span>
          <i className="dashboard-gold" /> Ingresos propios
        </span>
        <span>
          <i className="dashboard-slate" /> Gastos generales
        </span>
      </div>
      <div className="finance-chart-scroll">
        <div
          className="dashboard-chart"

          aria-hidden="true"
        >
          <div className="dashboard-axis">
            {[1, 0.75, 0.5, 0.25, 0].map((f) => (
              <span key={f}>{formatAxis(scale * f)}</span>
            ))}
          </div>
          <div className="dashboard-chart-main">
            <div className="dashboard-chart-grid" style={gridStyle}>
              {data.months.map((m) => (
                <div
                  className="dashboard-month-bars"
                  key={m.start}
                  title={
                    monthLabel(m.start) +
                    " · Ingresos " +
                    amount(m.revenue) +
                    " · Gastos " +
                    amount(m.expenses)
                  }
                >
                  {[m.revenue, m.expenses].map((series, i) => (
                    <div className="dashboard-bar-slot" key={i}>
                      {series.count > 0 && (
                        <div
                          className={
                            "dashboard-chart-bar " +
                            (i === 0 ? "dashboard-gold" : "dashboard-slate")
                          }
                          style={{
                            height: (series.total / scale) * 100 + "%",
                          }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div
              className={
                data.months.length > 6
                  ? "dashboard-month-labels finance-year"
                  : "dashboard-month-labels"
              }
              style={gridStyle}
            >
              {data.months.map((m) => (
                <span key={m.start}>
                  {monthLabel(m.start).slice(0, 1)}
                  <span>{monthLabel(m.start).slice(1)}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <details className="dashboard-chart-details">
        <summary>
          Ver importes por mes <ChevronDown size={14} />
        </summary>
        <table>
          <thead>
            <tr>
              <th>Mes</th>
              <th>Ingresos propios</th>
              <th>Gastos generales</th>
            </tr>
          </thead>
          <tbody>
            {data.months.map((m) => (
              <tr key={m.start}>
                <td>
                  {monthLabel(m.start)} {m.start.slice(0, 4)}
                </td>
                <td>{amount(m.revenue)}</td>
                <td>{amount(m.expenses)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

const expenseColors: Record<string, string> = {
  Fijo: "#dfad30",
  Variable: "#556f90",
  Inversión: "#418b78",
  Comisión: "#a48c6d",
};
function PeriodBreakdown({ data }: { data: Data }) {
  const { sales, collected, expenses } = data;
  if (
    !sales.revenue.count &&
    !collected.count &&
    !expenses.count &&
    !data.flows.incoming.count &&
    !data.flows.outgoing.count
  )
    return null;
  return (
    <details className="dashboard-panel dashboard-chart-details finance-breakdown">
      <summary>
        Desglose del período <ChevronDown size={16} />
      </summary>
      <div className="finance-breakdown-grid">
        <section>
          <h4>Libro de caja y bancos</h4>
          <Breakdown
            label="Entradas"
            value={money(data.flows.incoming.total)}
          />
          <Breakdown label="Salidas" value={money(data.flows.outgoing.total)} />
          <Breakdown
            label="Variación neta"
            value={money(
              (Math.round(data.flows.incoming.total * 100) -
                Math.round(data.flows.outgoing.total * 100)) /
                100,
            )}
          />
        </section>
        {sales.revenue.count > 0 && (
          <section>
            <h4>Ingresos propios</h4>
            {sales.own.count > 0 && (
              <Breakdown
                label="Ventas propias"
                value={amount(sales.own.gross)}
              />
            )}
            {sales.mandates.count > 0 && (
              <Breakdown
                label="Comisiones de mandatos"
                value={amount(sales.mandates.commission)}
              />
            )}
            {sales.mandates.count > 0 && (
              <Breakdown
                label="Ventas brutas (incluye mandatos)"
                value={amount(sales.gross)}
              />
            )}
          </section>
        )}
        {collected.count > 0 && (
          <section>
            <h4>Cobros propios y de terceros</h4>
            {collected.methods
              .filter((method) => method.count)
              .map((method) => (
                <Breakdown
                  key={method.method}
                  label={method.method}
                  value={amount(method)}
                />
              ))}
          </section>
        )}
        {expenses.count > 0 && (
          <section>
            <h4>Gastos por categoría</h4>
            {expenses.categories
              .filter((entry) => entry.count)
              .map((entry) => {
                const share = expenses.total
                  ? (entry.total / expenses.total) * 100
                  : 0;
                return (
                  <div className="dashboard-horizontal" key={entry.category}>
                    <div>
                      <span>{entry.category}</span>
                      <b>
                        {amount(entry)}
                        {expenses.total > 0
                          ? " · " + Math.round(share) + "%"
                          : ""}
                      </b>
                    </div>
                    <div className="dashboard-track">
                      <span
                        style={{
                          width: share + "%",
                          background:
                            expenseColors[entry.category] || "#87909c",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
          </section>
        )}
      </div>
    </details>
  );
}
function Attention({
  data,
  rows,
  open,
}: {
  data: Data;
  rows: Item[];
  open: (row: Item) => void;
}) {
  const index = byId(rows);
  const { alerts, receivables } = data;
  const deadline = (record: Item) =>
    (due(record) < data.today ? "Venció el " : "Vence el ") +
    dateLabel(due(record));
  const payments = (items: Data["credits"]["scheduled"], action: string) =>
    items
      .filter((item) => item.verified)
      .map(({ record, amount }) => ({
        record,
        name: title(record, index),
        detail: deadline(record),
        urgent: due(record) < data.today,
        amount: amount != null ? money(amount) : undefined,
        action,
      }));

  return (
    <ReportTasks
      heading="Cobros y pagos pendientes"
      empty="Sin vencimientos confirmados en los próximos 7 días ni pagos atrasados"
      open={open}
      groups={[
        {
          label: "Cuotas de clientes",
          icon: HandCoins,
          tasks: payments(
            [...receivables.overdueItems, ...receivables.upcomingItems],
            "Gestionar cobro",
          ),
        },
        {
          label: "Cheques",
          icon: ReceiptText,
          tasks: alerts.cheques
            .filter((record) => record.v.status !== "Por confirmar")
            .map((record) => ({
              record,
              name: title(record, index),
              detail: deadline(record) + " · " + chequeType(record.v.category),
              urgent: due(record) < data.today,
              amount: validAmount(record.v.amount)
                ? money(record.v.amount)
                : undefined,
              action: "Gestionar cheque",
            })),
        },
        {
          label: "Liquidaciones a titulares",
          icon: Wallet,
          tasks: alerts.settlements
            .filter((s) => s.commission != null)
            .map((s) => ({
              record: s.record,
              name:
                [
                  index.get(String(s.record.v.car))?.v.name || s.record.v.name,
                  s.mandate?.v.name,
                ]
                  .filter(Boolean)
                  .join(" · ") || title(s.record, index),
              detail:
                s.held > 0
                  ? money(s.held) + " en caja y bancos"
                  : "Venta por mandato",
              amount: money(s.pending),
              action: s.held > 0 ? "Liquidar" : "Ver liquidación",
            })),
        },
        {
          label: "Cuotas de créditos",
          icon: CreditCard,
          tasks: payments(data.credits.scheduled, "Gestionar pago"),
        },
      ]}
    />
  );
}
export function FinanceDashboard({
  accounts,
  rows,
  ledger,
  open,
}: {
  rows: Item[];
  ledger: Item[];
  accounts?: PanelAccount[];
  open: (row: Item) => void;
}) {
  const [period, setPeriod] = useState<FinancePeriod>("month");
  const data = financeDashboardData(rows, period, undefined, ledger, accounts);
  return (
    <div className="dashboard finance-dashboard">
      <CurrentBalances data={data} />
      <section className="finance-movements">
        <div className="finance-period-picker">
          <div>
            <h3>Movimientos del período</h3>
            <div className="dashboard-period">
              <CalendarClock size={17} />
              <span aria-live="polite">
                {dateLabel(data.range.start)} al {dateLabel(data.range.end)}
              </span>
            </div>
          </div>
          <div
            className="finance-period-options"
            role="group"
            aria-label="Período de finanzas"
          >
            {ranges.map(([id, label]) => (
              <button
                type="button"
                aria-pressed={period === id}
                key={id}
                onClick={() => setPeriod(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="finance-period-results" key={period}>
          <PeriodMetrics data={data} />
          <PeriodBreakdown data={data} />
          {data.months.length > 1 && <RevenueExpenseChart data={data} />}
        </div>
      </section>
      <Attention data={data} rows={rows} open={open} />
    </div>
  );
}
