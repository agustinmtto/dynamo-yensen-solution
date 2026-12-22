"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../src/server/supabase";
import { command } from "../../src/modules/people/application/contracts";

export async function login(form: FormData) {
  const client = await sessionClient(true);
  const input = z
    .object({ email: z.email(), password: z.string().min(1) })
    .safeParse(Object.fromEntries(form));
  if (!client || !input.success) redirect("/personas?estado=acceso");
  const { error } = await client.auth.signInWithPassword(input.data);
  redirect(error ? "/personas?estado=acceso" : "/personas");
}
export async function logout() {
  const client = await sessionClient(true);
  await client?.auth.signOut({ scope: "local" });
  redirect("/personas");
}
export async function save(form: FormData) {
  const client = await sessionClient(true);
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/personas?estado=acceso");
  const parsed = command.safeParse({
    ...Object.fromEntries(form),
    roles: form.getAll("roles"),
  });
  const key = z.uuid().safeParse(form.get("clave"));
  if (!parsed.success || !key.success) redirect("/personas?estado=datos");
  const { accion, ...datos } = parsed.data;
  const { error } = await client.rpc("guardar_persona", {
    accion,
    clave_peticion: key.data,
    datos,
  });
  const status = !error
    ? "guardado"
    : error.message === "persona_comprometida"
      ? "compromiso"
      : error.code === "42501"
        ? "permiso"
        : error.code === "23505"
          ? "duplicado"
          : error.message === "conflicto"
            ? "conflicto"
            : "error";
  redirect("/personas?estado=" + status);
}
