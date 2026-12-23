import {
  ArrowUpRight,
  CalendarClock,
  CarFront,
  ChevronDown,
  FileSignature,
  MessageCircle,
} from "lucide-react";
import { byId, title, type Item } from "../business";
import { dateLabel, fmt } from "../model";
import { ReportTasks } from "./ReportTasks";
import { CountUp } from "./CountUp";
import { dashboardData, validDate } from "./dashboardData";

type Data = ReturnType<typeof dashboardData>;
const monthName = (date: string, short = false) =>
  new Intl.DateTimeFormat("es-AR", {
    month: short ? "short" : "long",
    ...(!short && { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));

function SalesChart({ data }: { data: Data }) {
  const highest = Math.max(...data.months.map((month) => month.total));
  const steps = Math.min(4, highest);
  const scale = Math.ceil(highest / (steps || 1)) * steps;
  return (
    <section className="dashboard-panel operational-sales-chart">
      <div className="dashboard-panel-heading">
        <h3>Unidades vendidas por mes</h3>
        <a
          href="#ventas"
          className="dashboard-icon-link"
          aria-label="Ir a Ventas"
        >
          <ArrowUpRight size={18} />
        </a>
      </div>
      {highest ? (
        <>
          <div className="dashboard-legend">
            <span>
              <i className="dashboard-gold" /> Propias
            </span>
            <span>
              <i className="dashboard-teal" /> Por mandato
            </span>
          </div>
          <div className="dashboard-chart operational-chart" aria-hidden="true">
            <div className="dashboard-axis">
              {Array.from({ length: steps + 1 }, (_, i) => (
                <span key={i}>{fmt(scale - (i * scale) / steps)}</span>
              ))}
            </div>
            <div className="dashboard-chart-main">
              <div
                className="dashboard-chart-grid"
                style={{ backgroundSize: "100% " + 100 / steps + "%" }}
              >
                {data.months.map((month) => (
                  <div
                    className="dashboard-month-bars"
                    key={month.start}
                    title={
                      monthName(month.start) +
                      " · Propias: " +
                      month.own +
                      " · Por mandato: " +
                      month.mandates
                    }
                  >
                    {month.total > 0 && (
                      <div
                        className="dashboard-chart-bar"
                        style={{ height: (month.total / scale) * 100 + "%" }}
                      >
                        <span className="operational-bar-value">
                          <CountUp value={month.total} />
                        </span>
                        <div className="operational-bar-stack">
                          {month.mandates > 0 && (
                            <div
                              className="dashboard-teal"
                              style={{ flex: month.mandates }}
                            />
                          )}
                          <div
                            className="dashboard-gold"
                            style={{ flex: month.own }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="dashboard-month-labels">
                {data.months.map((month) => (
                  <span key={month.start}>{monthName(month.start, true)}</span>
                ))}
              </div>
            </div>
          </div>
          <details className="dashboard-chart-details">
            <summary>
              Ver desglose <ChevronDown size={14} />
            </summary>
            <table>
              <thead>
                <tr>
                  <th>Mes</th>
                  <th>Propias</th>
                  <th>Mandato</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {data.months.map((month) => (
                  <tr key={month.start}>
                    <td>{monthName(month.start)}</td>
                    <td>{fmt(month.own)}</td>
                    <td>{fmt(month.mandates)}</td>
                    <td>{fmt(month.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : (
        <div className="dashboard-chart-empty">
          Sin ventas en los últimos seis meses.
        </div>
      )}
    </section>
  );
}

export function Dashboard({
  canSeeSales,
  canSeeStock,
  canSeeMandates,
  rows,
  open,
}: {
  canSeeSales: boolean;
  canSeeStock: boolean;
  canSeeMandates: boolean;
  rows: Item[];
  open: (row: Item) => void;
}) {
  const data = dashboardData(rows);
  const { today, stock, mandates, contacts } = data;
  const index = byId(rows);
  return (
    <div className="dashboard operational-dashboard">
      <div className="dashboard-period">
        <CalendarClock size={17} /> Al {dateLabel(today)}
      </div>
      <div className="operational-overview">
        {canSeeSales ? (
          <SalesChart data={data} />
        ) : (
          <p role="status">Sin permiso para consultar las ventas.</p>
        )}
        <div className="operational-kpis">
          {canSeeStock && (
            <a className="dashboard-kpi dashboard-featured" href="#stock">
              <div className="dashboard-kpi-head">
                <span>
                  <CarFront size={18} /> Stock propio
                </span>
                <ArrowUpRight size={17} />
              </div>
              <strong>
                <CountUp value={stock.total} />
              </strong>
              <dl className="operational-metric-breakdown">
                <dt>Disponibles</dt>
                <dd>{fmt(stock.available)}</dd>
                <dt>Reservadas</dt>
                <dd>{fmt(stock.reserved)}</dd>
                <dt>En preparación</dt>
                <dd>{fmt(stock.preparing)}</dd>
              </dl>
            </a>
          )}
          {canSeeMandates && (
            <a className="dashboard-kpi" href="#mandatos">
              <div className="dashboard-kpi-head">
                <span>
                  <FileSignature size={18} /> Mandatos activos
                </span>
                <ArrowUpRight size={17} />
              </div>
              <strong>
                <CountUp value={mandates.active} />
              </strong>
            </a>
          )}
        </div>
      </div>
      {canSeeMandates && (
        <ReportTasks
          heading="Tareas comerciales"
          empty="Sin tareas comerciales pendientes"
          open={open}
          groups={[
            {
              label: "Clientes por contactar",
              icon: MessageCircle,
              tasks: contacts.pending.map((record) => {
                const follow = record.v.follow;
                const late = validDate(follow) && follow < today;
                return {
                  record,
                  name: title(record, index),
                  detail: late
                    ? "Contacto pendiente desde el " + dateLabel(follow)
                    : follow === today
                      ? "Contactar hoy"
                      : "Consulta nueva",
                  urgent: late,
                  action: "Ver contacto",
                };
              }),
            },
            {
              label: "Mandatos vencidos o por vencer en 30 días",
              icon: FileSignature,
              tasks: mandates.alerts.map((record) => {
                const car = index.get(String(record.v.car));
                const late = String(record.v.due) < today;
                return {
                  record,
                  name:
                    [car?.v.name || record.v.vehicle, record.v.name]
                      .filter(Boolean)
                      .join(" · ") || title(record, index),
                  detail:
                    (late ? "Venció el " : "Vence el ") +
                    dateLabel(String(record.v.due)),
                  urgent: late,
                  action: "Gestionar mandato",
                };
              }),
            },
          ]}
        />
      )}
    </div>
  );
}
