import { z } from "zod";
import { sessionClient } from "../../../../../src/server/supabase";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = z.uuid().safeParse((await params).id);
  const client = await sessionClient();
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (!id.success || !client)
    return new Response(null, { status: 404, headers });
  const { data, error } = await client.storage
    .from("anuncios")
    .download(id.data + ".webp");
  if (error || !data) return new Response(null, { status: 404, headers });
  return new Response(data, {
    headers: { ...headers, "Content-Type": "image/webp" },
  });
}
