import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { sessionClient } from "./supabase";

const schema = z.object({
  actor: z.uuid(),
  permisos: z.array(z.object({ codigo: z.string(), descripcion: z.string() })),
  usuarios: z.array(
    z.object({
      id: z.uuid(),
      identidad: z.uuid(),
      nombre: z.string(),
      estado: z.enum(["activo", "suspendido"]),
      permisos: z.array(z.string()),
    }),
  ),
});
export async function accessPanel(write = false) {
  const client = await sessionClient(write);
  if (!client || !(await client.auth.getUser()).data.user) return null;
  const { data } = await client.rpc("equipo");
  const result = schema.safeParse(data);
  return result.success ? { client, team: result.data } : null;
}

// Never share admin credentials or session storage with the employee's client.
export function authService() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  }).auth.admin;
}
export function temporaryAuth() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  }).auth;
}
