"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { temporaryAuth } from "../../../src/server/access";

export async function recover(form: FormData) {
  const auth = temporaryAuth();
  const email = z.email().safeParse(form.get("email"));
  if (auth && email.success) await auth.resetPasswordForEmail(email.data);
  redirect("/personas?estado=correo");
}
export async function setPassword(form: FormData) {
  const input = z
    .object({
      tipo: z.enum(["invite", "recovery"]),
      token: z.string().min(16).max(256),
      password: z.string().min(12).max(128),
    })
    .safeParse(Object.fromEntries(form));
  const auth = temporaryAuth();
  if (!input.success || !auth) redirect("/personas?estado=enlace");
  const { tipo, token, password } = input.data;
  const { error } = await auth.verifyOtp({ type: tipo, token_hash: token });
  if (error) redirect("/personas?estado=enlace");
  const change = await auth.updateUser({ password });
  const closed = await auth.signOut({ scope: "global" });
  redirect(
    "/personas?estado=" + (change.error || closed.error ? "enlace" : "clave"),
  );
}
