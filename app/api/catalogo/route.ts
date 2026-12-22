import { publicStock } from "../../../src/server/catalog";

export async function GET() {
  const cars = await publicStock();
  return Response.json(cars ?? { error: "catalogo_no_disponible" }, {
    status: cars === null ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
