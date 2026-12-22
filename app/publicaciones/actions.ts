"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import sharp from "sharp";
import { sessionClient } from "../../src/server/supabase";
import { amount } from "../../src/modules/treasury/application/contracts";

const id = z.uuid();
const command = z.object({
  clave: id,
  accion: z.enum([
    "guardar",
    "publicar",
    "pausar",
    "retirar",
    "foto",
    "ocultar",
    "restaurar",
  ]),
  ingreso_id: id,
  id: id.optional(),
  version: z.coerce.number().int().nonnegative(),
  descripcion: z.string().trim().min(1).max(1500).optional(),
  motivo: z.string().trim().min(1).max(300).optional(),
  precio_ars: amount.optional(),
  foto_id: id.optional(),
});
async function encode(file: File) {
  try {
    const image = sharp(await file.arrayBuffer(), {
      limitInputPixels: 24000000,
      failOn: "warning",
    });
    const { format } = await image.metadata();
    if (!format || !["jpeg", "png", "webp"].includes(format)) return null;
    return await image
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return null;
  }
}
export async function edit(form: FormData) {
  const client = await sessionClient(true);
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/personas");
  function finish(estado: string): never {
    redirect("/publicaciones?estado=" + estado);
  }
  const parsed = command.safeParse(
    Object.fromEntries(Array.from(form.entries()).filter(([, v]) => v !== "")),
  );
  if (!parsed.success) finish("datos");
  const { clave, accion, ...datos } = parsed.data;
  if (accion === "foto") {
    const file = form.get("imagen");
    if (!(file instanceof File) || file.size > 900000 || !file.size)
      finish("foto");
    const bytes = await encode(file);
    if (!bytes || bytes.length > 1200000) finish("foto");
    datos.foto_id = clave;
    const { error } = await client.storage
      .from("anuncios")
      .upload(clave + ".webp", bytes, {
        contentType: "image/webp",
        upsert: false,
      });
    if (error && error.message !== "The resource already exists")
      finish("foto");
  }
  const { error } = await client.rpc("editar_publicacion", {
    accion,
    clave_peticion: clave,
    datos,
  });
  if (!error) finish("ok");
  if (error.code === "42501") finish("permiso");
  if (error.message === "conflicto" || error.code === "P0002")
    finish("conflicto");
  finish("datos");
}
