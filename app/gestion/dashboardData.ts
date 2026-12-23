import { choices, mandateIsOpen, type Item } from "../business";
import { saleEconomics } from "../finance";
import { day } from "../model";

export type Period = { start: string; end: string };

export function validDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

export function monthPeriod(
  today: string,
  offset: number,
  sameDay = false,
): Period {
  const [year, month, date] = today.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1 + offset, 1));
  const last = new Date(Date.UTC(year, month + offset, 0));
  if (sameDay) last.setUTCDate(Math.min(date, last.getUTCDate()));
  return {
    start: start.toISOString().slice(0, 10),
    end: last.toISOString().slice(0, 10),
  };
}

export function inPeriod(date: unknown, { start, end }: Period) {
  return validDate(date) && date >= start && date <= end;
}

export function registeredSales(rows: Item[]) {
  return rows
    .filter(
      (r) =>
        r.kind === "ventas" && (!r.v.status || r.v.status === "Registrada"),
    )
    .map((record) => ({ record, economics: saleEconomics(record, rows) }));
}

export function tracksClient(record: Item) {
  return (
    record.kind === "clientes" &&
    (choices.stage.includes(String(record.v.stage)) ||
      validDate(record.v.follow))
  );
}

export function dashboardData(rows: Item[], today = day()) {
  const sales = registeredSales(rows);
  function summarize(period: Period) {
    const closed = sales.filter(({ record }) =>
      inPeriod(record.v.date, period),
    );
    const mandates = closed.filter(
      ({ economics }) => economics.isMandate,
    ).length;
    return {
      ...period,
      own: closed.length - mandates,
      mandates,
      total: closed.length,
    };
  }

  const current = summarize(monthPeriod(today, 0, true));
  const months = Array.from({ length: 5 }, (_, i) =>
    summarize(monthPeriod(today, i - 5)),
  ).concat(current);

  const stockRows = rows.filter(
    (r) =>
      r.kind === "vehiculos" &&
      ["Disponible", "Reservado", "En preparación"].includes(String(r.v.state)),
  );
  const own = stockRows.filter((r) => r.v.entryType === "Propio");
  const unclassified = stockRows.filter((r) => !r.v.entryType);
  const activeMandates = rows.filter(
    (r) => r.kind === "mandatos" && mandateIsOpen(r),
  );
  const mandateLimit = day(30, new Date(today + "T12:00:00Z"));
  const mandateAlerts = activeMandates
    .filter((r) => validDate(r.v.due) && r.v.due <= mandateLimit)
    .sort((a, b) => String(a.v.due).localeCompare(String(b.v.due)));

  const tracked = rows.filter(tracksClient);
  const pendingContacts = tracked
    .filter(
      (r) =>
        r.v.stage !== "Cerrado" &&
        (r.v.stage === "Nuevo" ||
          (validDate(r.v.follow) && r.v.follow <= today)),
    )
    .sort((a, b) =>
      (validDate(a.v.follow) ? a.v.follow : today).localeCompare(
        validDate(b.v.follow) ? b.v.follow : today,
      ),
    );
  return {
    today,
    current,
    months,
    stock: {
      total: own.length,
      available: own.filter((r) => r.v.state === "Disponible").length,
      reserved: own.filter((r) => r.v.state === "Reservado").length,
      preparing: own.filter((r) => r.v.state === "En preparación").length,
      unclassified,
    },
    mandates: {
      active: activeMandates.length,
      upcoming: mandateAlerts.filter((r) => String(r.v.due) >= today).length,
      overdue: mandateAlerts.filter((r) => String(r.v.due) < today).length,
      alerts: mandateAlerts,
    },
    contacts: {
      enabled: tracked.length > 0,
      pending: pendingContacts,
      overdue: pendingContacts.filter(
        (r) => validDate(r.v.follow) && r.v.follow < today,
      ).length,
    },
    undatedSales: sales.filter(({ record }) => !validDate(record.v.date))
      .length,
  };
}
