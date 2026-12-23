import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../../src/server/supabase";
const path = "/comercio/pagos";
export async function reverse(form: FormData) {
  "use server";
  const client = await sessionClient(true);
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/personas");
  const args = z
    .object({
      pago: z.uuid(),
      clave_peticion: z.uuid(),
      razon: z.string().trim().min(1).max(300),
    })
    .safeParse(Object.fromEntries(form));
  if (!args.success) redirect(path + "?estado=error");
  const { error } = await client.rpc("anular_pago", args.data);
  redirect(path + "?estado=" + (error ? "error" : "ok"));
}
