import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../../src/server/supabase";
import { ars } from "../../../src/modules/treasury/application/contracts";
import s from "../../personas/people.module.css";
const path = "/comercio/pagos";
async function reverse(form: FormData) {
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
const schema = z.array(
  z.object({
    id: z.uuid(),
    origen: z.uuid(),
    fecha: z.iso.date(),
    medio: z.string(),
    concepto: z.string(),
    importe: z.string().regex(/^\d+\.\d{2}$/),
    estado: z.string(),
    cuenta: z.string().nullable(),
    reversible: z.boolean(),
  }),
);
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string; estado?: string }>;
}) {
  await connection();
  const client = await sessionClient();
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/personas");
  const params = await searchParams;
  const pagina = z.coerce
    .number()
    .int()
    .min(0)
    .max(100000)
    .catch(0)
    .parse(params.pagina);
  const { data } = await client.rpc("historial_pagos", { pagina });
  const rows = schema.safeParse(data);
  return (
    <main className={s.page}>
      <header>
        YENSEN · GESTIÓN<h1>Historial de pagos</h1>
      </header>
      <nav>
        <a href="/comercio">Ventas y obligaciones</a>
        <a href="/caja">Caja</a>
      </nav>
      {params.estado === "ok" && (
        <section role="status">
          Pago anulado. Se reabrió el saldo y se registró el movimiento opuesto.
        </section>
      )}
      {params.estado === "error" && (
        <section role="alert">
          Revisá el historial, el permiso de anulación y que la cuenta y la
          persona estén activas.
        </section>
      )}
      {!rows.success ? (
        <section role="alert">No se pudo consultar el historial.</section>
      ) : (
        <>
          {!rows.data.length && <section>Sin pagos.</section>}
          {rows.data.slice(0, 20).map((p) => (
            <section key={p.id}>
              <h2>
                {p.concepto} · {ars(p.importe)}
              </h2>
              <p>
                {p.fecha} · {p.medio} · {p.cuenta} · {p.estado}
              </p>
              <p>
                Pago {p.id}
                <br />
                Origen {p.origen}
              </p>
              {p.reversible && (
                <details>
                  <summary>Anular pago</summary>
                  <p>
                    Esta operación reabre la deuda y genera un movimiento
                    opuesto con fecha de hoy.
                  </p>
                  <form action={reverse}>
                    <input type="hidden" name="pago" value={p.id} />
                    <input
                      type="hidden"
                      name="clave_peticion"
                      value={crypto.randomUUID()}
                    />
                    <label>
                      Motivo
                      <input name="razon" maxLength={300} required />
                    </label>
                    <button>Confirmar anulación</button>
                  </form>
                </details>
              )}
            </section>
          ))}
          <nav>
            {pagina > 0 && <a href={"?pagina=" + (pagina - 1)}>Anterior</a>}
            {rows.data.length > 20 && (
              <a href={"?pagina=" + (pagina + 1)}>Siguiente</a>
            )}
          </nav>
        </>
      )}
    </main>
  );
}
