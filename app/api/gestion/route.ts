// El protocolo de la demo con clave compartida se retiró. No redirigir escrituras.
export function GET() {
  return new Response(null, {
    status: 410,
    headers: { "Cache-Control": "no-store" },
  });
}
export const POST = GET;
