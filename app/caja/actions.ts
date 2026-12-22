"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../src/server/supabase";
import { command } from "../../src/modules/treasury/application/contracts";

export async function operate(form: FormData) {
  const client = await sessionClient(true);
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/personas");
  const view = z
    .enum(["libro", "cheques", "papelera"])
    .catch("libro")
    .parse(form.get("vista"));
  const filter = z.uuid().safeParse(form.get("filtro"));
  const params = new URLSearchParams({ vista: view });
  if (view === "libro" && filter.success) params.set("cuenta", filter.data);
  function finish(status: string): never {
    params.set("estado", status);
    redirect("/caja?" + params);
  }
  const key = z.uuid().safeParse(form.get("clave"));
  const parsed = command.safeParse(Object.fromEntries(form));
  if (!key.success || !parsed.success) finish("datos");
  const { accion, ...datos } = parsed.data;
  const { error } = await client.rpc("operar_caja", {
    accion,
    clave_peticion: key.data,
    datos,
  });
  if (!error) finish("ok");
  if (error.code === "42501") finish("permiso");
  if (error.code === "23505") finish("duplicado");
  if (
    [
      "cuenta_ocupada",
      "pago_vinculado",
      "conflicto",
      "apertura_tardia",
      "fecha_anterior",
    ].includes(error.message)
  )
    finish(error.message);
  if (error.code?.startsWith("22") || error.code?.startsWith("23"))
    finish("datos");
  finish("error");
}
