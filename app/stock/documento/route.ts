import { sessionClient } from "../../../src/server/supabase";
import { z } from "zod";

export async function GET(request: Request) {
  const client = await sessionClient(true);
  const path = new URL(request.url).searchParams.get("ruta");
  const parts = path?.replace(/\.pdf$/, "").split("/");
  if (!client || !(await client.auth.getUser()).data.user)
    return new Response(null, { status: 401 });
  if (
    !path?.endsWith(".pdf") ||
    !z.tuple([z.uuid(), z.uuid()]).safeParse(parts).success
  )
    return new Response(null, { status: 404 });
  const { data, error } = await client.storage.from("mandatos").download(path);
  if (error || !data) return new Response(null, { status: 404 });
  return new Response(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="mandato.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
