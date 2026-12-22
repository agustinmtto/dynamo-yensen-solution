"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../src/server/supabase";
import { command } from "../../src/modules/inventory/application/contracts";

function finish(status: string): never {
  redirect("/stock?estado=" + status);
}
export async function changeStock(form: FormData) {
  const client = await sessionClient(true);
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/personas");
  const key = z.uuid().safeParse(form.get("clave"));
  const parsed = command.safeParse(Object.fromEntries(form));
  if (!parsed.success || !key.success) finish("datos");
  const { accion, ...payload } = parsed.data;
  let datos: Record<string, string | number | null> = { ...payload };
  if (parsed.data.accion === "adjuntar") {
    const file = form.get("archivo");
    if (
      !(file instanceof File) ||
      file.type !== "application/pdf" ||
      file.size > 700000 ||
      file.size < 8 ||
      !(await file.slice(0, 5).text()).startsWith("%PDF-") ||
      !(await file.slice(-1024).text()).includes("%%EOF")
    )
      finish("pdf");
    const ruta = parsed.data.mandato_id + "/" + key.data + ".pdf";
    const upload = await client.storage
      .from("mandatos")
      .upload(ruta, file, { contentType: "application/pdf", upsert: false });
    if (upload.error && upload.error.message !== "The resource already exists")
      finish("archivo");
    datos = {
      ...datos,
      ruta,
      nombre: file.name.slice(0, 200),
      tamano: file.size,
    };
  }
  const { error } = await client.rpc("operar_stock", {
    accion,
    clave_peticion: key.data,
    datos,
  });
  if (!error) finish("ok");
  if (error.code === "42501") finish("permiso");
  if (error.code === "23505") finish("duplicado");
  if (
    ["conflicto", "sin_vigencia", "reservado", "fecha_reserva"].includes(
      error.message,
    )
  )
    finish(error.message);
  if (error.code.startsWith("22") || error.code.startsWith("23"))
    finish("datos");
  finish("error");
}
