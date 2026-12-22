"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../src/server/supabase";
import {
  view,
  parseCommand,
} from "../../src/modules/commerce/application/contracts";
export async function operate(form: FormData) {
  const client = await sessionClient(true);
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/personas");
  function finish(estado: string): never {
    const params = new URLSearchParams({
      vista: view.catch("ventas").parse(form.get("vista")),
      estado,
    });
    redirect("/comercio?" + params);
  }
  const key = z.uuid().safeParse(form.get("clave"));
  const parsed = parseCommand(form);
  if (!parsed.success || !key.success) finish("datos");
  const { accion, ...datos } = parsed.data;
  const { error } = await client.rpc("operar_comercio", {
    accion,
    clave_peticion: key.data,
    datos,
  });
  if (!error) finish("ok");
  if (error.code === "42501") finish("permiso");
  if (error.code === "23505" || error.code === "P0002") finish("conflicto");
  if (error.code.startsWith("22") || error.code.startsWith("23"))
    finish("datos");
  if (
    [
      "conflicto",
      "sobrepago",
      "fondos_insuficientes",
      "imputacion_invalida",
      "cuenta_invalida",
      "reserva_ajena",
      "mandato_vencido",
      "cheque_invalido",
      "seleccionar_movimiento",
    ].includes(error.message)
  )
    finish(error.message);
  finish("error");
}
