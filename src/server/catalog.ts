import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { catalog } from "../modules/portal/application/catalog";
// El catálogo siempre usa el rol anónimo, incluso si el visitante tiene una sesión de Gestión.
export function publicClient() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  return url && key
    ? createClient<Database, "api">(url, key, {
        db: { schema: "api" },
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
        },
      })
    : null;
}
export async function publicStock() {
  const client = publicClient();
  if (!client) return null;
  const { data, error } = await client.rpc("catalogo");
  if (error) return null;
  return catalog.safeParse(data).data ?? null;
}
