import type { NextRequest } from "next/server";
import {
  localRequest,
  payload,
  reply,
  run,
  stock,
  change,
  publicStock,
} from "../storage";

export const runtime = "nodejs";
export function GET() {
  const cars = publicStock();
  return cars === null
    ? reply({ error: "catalogo_no_disponible" }, 503)
    : reply(cars);
}
export async function POST(req: NextRequest) {
  if (!localRequest(req)) return reply({}, 403);
  const d = await payload(req, 5000);
  if (
    !d ||
    typeof d.name !== "string" ||
    !d.name.trim() ||
    d.name.length > 80 ||
    typeof d.note !== "string" ||
    d.note.length > 500 ||
    typeof d.phone !== "string" ||
    !/^[+0-9 ()-]{7,25}$/.test(d.phone) ||
    d.phone.replace(/\D/g, "").length < 7
  )
    return reply({}, 400);
  return run((db) => {
    if (d.car && !stock(db).some((c) => c.id === d.car)) return reply({}, 409);
    const response = change(db, {
      kind: "clientes",
      v: {
        name: d.name,
        phone: d.phone,
        note: d.note,
        car: d.car || "",
        stage: "Nuevo",
        source: d.source === "Financiación web" ? d.source : "Portal",
      },
    });
    return reply({ ok: response.ok }, response.status);
  });
}
