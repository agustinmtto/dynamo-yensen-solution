import { registerSale, settleMandate } from "../sales";
import { toggleReservation } from "../reservations";
import type { NextRequest } from "next/server";
import {
  authenticated,
  operationalItem,
  change,
  localRequest,
  payload,
  reply,
  rows,
  run,
  session,
} from "../storage";
export const runtime = "nodejs";
export function GET(req: NextRequest) {
  if (!localRequest(req) || !authenticated(req))
    return reply({ error: "Ingresá al panel." }, 401);
  return run((db) => {
    const id = req.nextUrl.searchParams.get("history");
    if (id)
      return reply(
        db
          .prepare(
            "SELECT time,previous,current FROM changes WHERE id=? ORDER BY rowid DESC",
          )
          .all(id)
          .map((r) => ({
            time: r.time,
            previous:
              r.previous && operationalItem(JSON.parse(String(r.previous))),
            current: operationalItem(JSON.parse(String(r.current))),
          })),
      );
    return reply({ rows: rows(db) });
  });
}
export async function POST(req: NextRequest) {
  if (!localRequest(req))
    return reply({ error: "Gestión local no disponible." }, 403);
  const data = await payload(req, 3000000);
  if (data?.action === "login") return session(data.key);
  if (data?.action === "logout") return session("", true);
  if (!authenticated(req)) return reply({ error: "Volvé a ingresar." }, 401);
  return run((db) =>
    data?.action === "sale"
      ? registerSale(db, data)
      : data?.action === "reserve"
        ? toggleReservation(db, data)
        : data?.action === "settleMandate"
          ? settleMandate(db, data)
          : change(db, data),
  );
}
