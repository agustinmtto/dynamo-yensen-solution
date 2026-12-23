import type { Page } from "@playwright/test";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { localUrl, localContainer } from "./local";

export async function commercialUser(page: Page) {
  page.setDefaultTimeout(15000);
  test.skip(
    !process.env.YENSEN_TEST_STACK,
    "Requiere una instancia local temporal",
  );
  expect(process.env.SUPABASE_URL).toBe(localUrl);
  const admin = createClient(localUrl, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const email = randomUUID() + "@example.com",
    password = randomUUID() + "!Aa2";
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  expect(error).toBeNull();
  const uid = data.user!.id;
  execFileSync("docker", [
    "exec",
    localContainer,
    "psql",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    `do $$declare u uuid:=privado.alta_usuario('${uid}','Comercio de prueba');begin
 insert into privado.usuarios_permisos(usuario_id,permiso_id,otorgado_por) select u,id,u from privado.permisos on conflict do nothing;
 end $$;`,
  ]);
  const api = createClient(localUrl, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    db: { schema: "api" },
    auth: { persistSession: false },
  });
  expect(
    (await api.auth.signInWithPassword({ email, password })).error,
  ).toBeNull();
  const patente = randomUUID().slice(0, 8).toUpperCase();
  const hoy = (await api.rpc("listar_caja", {})).data.hoy;
  const run = async (rpc: string, accion: string, datos: object) => {
    const { data, error } = await api.rpc(rpc, {
      accion,
      clave_peticion: randomUUID(),
      datos,
    });
    expect(error).toBeNull();
    return data;
  };
  return { api, patente, hoy, run, email, password };
}
