"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { accessPanel, authService } from "../../../src/server/access";
function finish(state: string): never {
  redirect("/personas/equipo?estado=" + state);
}

export async function invite(form: FormData) {
  const panel = await accessPanel(true);
  if (!panel) finish("denegado");
  const input = z
    .object({
      nombre: z.string().trim().min(1).max(120),
      email: z.email().max(254),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) finish("datos");
  const admin = authService();
  if (!admin) finish("config");
  const { data, error } = await admin.inviteUserByEmail(input.data.email);
  if (error || !data.user) finish("correo");
  const linked = await panel.client.rpc("vincular_invitado", {
    identidad: data.user.id,
    nombre_usuario: input.data.nombre,
  });
  if (linked.error) finish("vinculo");
  finish("invitado");
}

export async function permissions(form: FormData) {
  const panel = await accessPanel(true);
  if (!panel) finish("denegado");
  const dest = z.uuid().safeParse(form.get("destino"));
  const values = z.array(z.string().max(80)).max(100);
  const before = values.safeParse(form.getAll("antes"));
  const after = values.safeParse(form.getAll("permiso"));
  if (
    !dest.success ||
    !before.success ||
    !after.success ||
    dest.data === panel.team.actor
  )
    finish("datos");
  const { error } = await panel.client.rpc("actualizar_permisos", {
    destino: dest.data,
    anteriores: before.data,
    nuevos: after.data,
  });
  finish(
    error
      ? error.message === "conflicto"
        ? "conflicto"
        : "denegado"
      : "guardado",
  );
}

export async function suspend(form: FormData) {
  const panel = await accessPanel(true);
  if (!panel) finish("denegado");
  const target = panel.team.usuarios.find((u) => u.id === form.get("destino"));
  if (!target || target.id === panel.team.actor) finish("denegado");
  const admin = authService();
  if (!admin) finish("config");
  if (target.estado === "activo") {
    const reason = z
      .string()
      .trim()
      .min(1)
      .max(300)
      .safeParse(form.get("motivo"));
    if (!reason.success) finish("datos");
    const { error } = await panel.client.rpc("suspender_usuario", {
      destino: target.id,
      motivo: reason.data,
    });
    if (error) finish("denegado");
  }
  // Commit the internal block first. A failed Auth request can be retried safely.
  const { error } = await admin
    .updateUserById(target.identidad, {
      ban_duration: "876000h",
    })
    .catch(() => ({ error: true }));
  finish(error ? "pendiente" : "suspendido");
}
