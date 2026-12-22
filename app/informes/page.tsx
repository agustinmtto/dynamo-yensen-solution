import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../src/server/supabase";
import { ars } from "../../src/modules/treasury/application/contracts";
import s from "../personas/people.module.css";
const value = z
  .string()
  .regex(/^-?\d+\.\d{2}$/)
  .transform(ars);
const report = z.object({
  desde: z.iso.date(),
  hasta: z.iso.date(),
  hoy: z.iso.date(),
  permisos: z.array(z.string()),
  saldo: value,
  reservado: value,
  disponible: value,
  periodo: z.object({
    operaciones: z.number(),
    ventas: value,
    ingreso_comercial: value,
    entradas: value,
    salidas: value,
  }),
  deudas: z.object({
    cobrar: value,
    taller: value,
    gastos: value,
    creditos: value,
  }),
  meses: z.array(
    z.object({
      mes: z.iso.date(),
      propios: z.number(),
      mandatos: z.number(),
      importe: value,
    }),
  ),
});
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await connection();
  const client = await sessionClient();
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/personas");
  const params = z
    .object({ desde: z.iso.date().optional(), hasta: z.iso.date().optional() })
    .safeParse(await searchParams);
  const { data, error } = params.success
    ? await client.rpc("informes", params.data)
    : { data: null, error: null };
  const result = report.safeParse(data);
  if (!result.success)
    return (
      <main className={s.page}>
        <a href="/personas">Personas</a>
        <section role="alert">
          {error?.code === "42501"
            ? "Sin permiso para consultar finanzas."
            : "No se pudo consultar el informe. Revisá el período."}{" "}
          <a href="/informes">Volver al mes actual</a>
        </section>
      </main>
    );
  const d = result.data,
    p = d.periodo;
  return (
    <main className={s.page}>
      <header>
        YENSEN · GESTIÓN<h1>Inicio y finanzas</h1>
      </header>
      <nav>
        <a href="/personas">Personas</a>
        {d.permisos.includes("comercio.ver") && (
          <a href="/comercio?vista=agenda">Agenda de cuotas</a>
        )}
        {d.permisos.includes("caja.ver") && <a href="/caja">Libro de caja</a>}
      </nav>
      <section>
        <h2>Disponible hoy · {d.disponible}</h2>
        <p>
          Caja y bancos {d.saldo} · Reservado para titulares {d.reservado}
        </p>
        <p>Por cobrar a clientes {d.deudas.cobrar}</p>
        <p>
          Por pagar a talleres {d.deudas.taller} · Gastos {d.deudas.gastos} ·
          Créditos {d.deudas.creditos}
        </p>
      </section>
      <section>
        <h2>Últimos seis meses</h2>
        {d.meses.map((m) => (
          <p key={m.mes}>
            <strong>
              {m.mes.slice(5, 7)}/{m.mes.slice(0, 4)}
            </strong>{" "}
            · {m.propios} propios · {m.mandatos} mandatos · {m.importe}
          </p>
        ))}
      </section>
      <section>
        <h2>Actividad del período</h2>
        <form method="get">
          <label>
            Desde
            <input
              type="date"
              name="desde"
              defaultValue={d.desde}
              max={d.hoy}
              required
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              name="hasta"
              defaultValue={d.hasta}
              max={d.hoy}
              required
            />
          </label>
          <button>Aplicar período</button>
        </form>
        <p>
          {p.operaciones} ventas por {p.ventas} · Ingreso comercial{" "}
          {p.ingreso_comercial}
        </p>
        <p>
          Entradas al libro {p.entradas} · Salidas del libro {p.salidas}
        </p>
        <p>
          En mandatos el ingreso comercial incluye solo la comisión. El libro
          incluye aperturas, ajustes y reversiones según la fecha efectiva.
        </p>
      </section>
    </main>
  );
}
