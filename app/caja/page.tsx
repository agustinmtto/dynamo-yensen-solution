import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../src/server/supabase";
import {
  ars,
  book,
  type Book,
} from "../../src/modules/treasury/application/contracts";
import {
  AccountState,
  CheckActions,
  Entries,
  NewAccounts,
  NewChecks,
  Reverse,
} from "./forms";
import s from "../personas/people.module.css";
import c from "./treasury.module.css";

const messages: Record<string, string> = {
  ok: "Operación registrada.",
  pago_vinculado: "Hay un pago vinculado. Revisá la operación de origen.",
  conflicto: "La operación cambió o ya está resuelta. Revisá el historial.",
  datos:
    "Revisá los campos. Ingresá importes positivos con hasta dos decimales y fechas válidas.",
  permiso: "Tu usuario no tiene permiso para esta operación.",
  duplicado:
    "Ya existe esa cuenta, cheque o reversión. Verificá el historial antes de continuar.",
  apertura_tardia: "La apertura solo se permite antes de operar en la cuenta.",
  fecha_anterior: "La fecha no puede ser anterior a la apertura.",
  cuenta_ocupada: "La cuenta tiene saldo o cheques pendientes.",
  error:
    "No se pudo confirmar el resultado. Verificá el historial antes de reintentar.",
};
const date = (value: string) => value.split("-").reverse().join("/");
const labels = {
  cartera: "En cartera",
  emitido: "Emitido",
  entregado: "Entregado",
  depositado: "Depositado",
  cobrado: "Cobrado",
  debitado: "Debitado",
  anulado: "Anulado",
};
const classes = {
  apertura: "Apertura",
  ajuste: "Ajuste",
  operacion: "Operación",
  bancario: "Movimiento bancario",
  reversion: "Reversión",
};
const instant = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

function Accounts({
  data,
  trash,
  filter,
}: {
  data: Book;
  trash: boolean;
  filter?: string;
}) {
  const can = (permission: string) => data.permisos.includes(permission);
  const edit = can("caja.ajustar");
  return (
    <>
      <section>
        <h2>{trash ? "Cuentas dadas de baja" : "Cuentas en pesos"}</h2>
        {!trash && (
          <p>
            El saldo surge del libro. Si hay saldo inicial, registralo una única
            vez antes del primer movimiento o cheque propio.
          </p>
        )}
        {!data.cuentas.length && (
          <p>{trash ? "La papelera está vacía." : "Todavía no hay cuentas."}</p>
        )}
        {edit && !trash && <NewAccounts />}
      </section>
      <div className={c.accounts}>
        {data.cuentas.map((a) => (
          <section
            aria-label={a.nombre}
            key={a.id + a.version + a.permite_apertura}
          >
            <small>
              {[a.banco || "Caja", a.referencia].filter(Boolean).join(" · ")}
            </small>
            <h3>{a.nombre}</h3>
            <strong className={c.balance}>{ars(a.saldo)}</strong>
            {trash ? (
              <p>{a.motivo}</p>
            ) : (
              <a
                aria-current={filter === a.id ? "page" : undefined}
                href={"/caja?cuenta=" + a.id + "#libro"}
              >
                Ver movimientos
              </a>
            )}
            {edit && !trash && <Entries account={a} today={data.hoy} />}
            {edit &&
              can(trash ? "registros.restaurar" : "registros.dar_baja") && (
                <AccountState account={a} trash={trash} />
              )}
          </section>
        ))}
      </div>
    </>
  );
}

function Ledger({ data, filter }: { data: Book; filter?: string }) {
  const account = data.cuentas.find((a) => a.id === filter);
  return (
    <section id="libro">
      <div className={c.line}>
        <h2>{account?.nombre ?? "Todos los movimientos"}</h2>
        {filter && <a href="/caja#libro">Ver todas las cuentas</a>}
      </div>
      {!data.movimientos.length && <p>No hay movimientos para mostrar.</p>}
      {data.movimientos.slice(0, 20).map((m) => (
        <article key={m.id} aria-label={m.detalle}>
          <div className={c.line}>
            <h3>
              {classes[m.clase]} · {m.cuenta}
            </h3>
            <strong className={m.sentido === "ingreso" ? c.in : c.out}>
              {m.sentido === "ingreso" ? "+" : "−"} {ars(m.importe)}
            </strong>
          </div>
          <p>{m.detalle}</p>
          <small>
            {date(m.fecha)} · {m.autor} · Ref. {m.id.slice(0, 8)}
            {m.revertido_por &&
              " · Revertido por " + m.revertido_por.slice(0, 8)}
            {m.reversa_de_id && " · Revierte " + m.reversa_de_id.slice(0, 8)}
          </small>
          {data.permisos.includes("caja.ajustar") && m.reversible && (
            <Reverse movement={m} today={data.hoy} filter={filter} />
          )}
        </article>
      ))}
    </section>
  );
}

function Checks({ data }: { data: Book }) {
  const edit = data.permisos.includes("cheques.conciliar");
  return (
    <>
      <section>
        <h2>Cheques</h2>
        <p>
          Registrar, entregar o depositar un cheque no modifica el saldo. La
          acreditación y el débito se concilian por separado.
        </p>
        {edit && <NewChecks data={data} />}
        {!data.cheques.length && <p>Todavía no hay cheques.</p>}
      </section>
      {data.cheques.slice(0, 20).map((ch) => (
        <section key={ch.id + ch.version} aria-label={"Cheque " + ch.numero}>
          <div className={c.line}>
            <h3>
              {ch.banco} · N.º {ch.numero}
            </h3>
            <strong>{ars(ch.importe)}</strong>
          </div>
          <p>
            {ch.tipo === "propio"
              ? "Propio · " + ch.cuenta
              : "De tercero · " + ch.librador}
            {ch.beneficiario && " · Para " + ch.beneficiario}
            {ch.recibido_de && " · Recibido de " + ch.recibido_de}
          </p>
          <p>
            {ch.emision && "Emisión " + date(ch.emision) + " · "}Vencimiento{" "}
            {date(ch.vencimiento)}
          </p>
          <strong className={c.badge}>{labels[ch.estado]}</strong>
          <details>
            <summary>Historial del cheque</summary>
            {ch.eventos.map((event, index) => (
              <p key={index}>
                {instant.format(new Date(event.fecha))} · {event.autor} ·{" "}
                {event.estado}
                {event.motivo && " · " + event.motivo}
              </p>
            ))}
          </details>
          {edit && <CheckActions check={ch} />}
        </section>
      ))}
    </>
  );
}

type Params = Record<string, string | undefined>;
async function Directory({ params }: { params: Params }) {
  const client = await sessionClient();
  if (!client) return <section>Falta configurar Supabase.</section>;
  if (!(await client.auth.getUser()).data.user) redirect("/personas");
  const view = z
    .enum(["libro", "cheques", "papelera"])
    .catch("libro")
    .parse(params.vista);
  const page = z.coerce
    .number()
    .int()
    .min(0)
    .max(100000)
    .catch(0)
    .parse(params.pagina);
  const filter =
    view === "libro" ? z.uuid().safeParse(params.cuenta).data : undefined;
  const { data: raw, error } = await client.rpc("listar_caja", {
    vista: view,
    pagina: page,
    cuenta_id_filtro: filter,
  });
  const parsed = book.safeParse(raw);
  if (!parsed.success)
    return (
      <section role="alert">
        {error?.code === "42501"
          ? messages.permiso
          : "No se pudieron cargar los datos de caja."}
      </section>
    );
  const data = parsed.data;
  const pages = view === "cheques" ? data.cheques : data.movimientos;
  const url = (n: number) =>
    "/caja?vista=" +
    view +
    "&pagina=" +
    n +
    (filter ? "&cuenta=" + filter : "") +
    (view === "libro" ? "#libro" : "");
  return (
    <>
      <nav className={c.tabs} aria-label="Secciones de caja">
        <a href="/caja" aria-current={view === "libro" ? "page" : undefined}>
          Libro de caja
        </a>
        <a
          href="/caja?vista=cheques"
          aria-current={view === "cheques" ? "page" : undefined}
        >
          Cheques
        </a>
        {data.permisos.includes("registros.ver_papelera") && (
          <a
            href="/caja?vista=papelera"
            aria-current={view === "papelera" ? "page" : undefined}
          >
            Papelera
          </a>
        )}
      </nav>
      {view === "cheques" ? (
        <Checks data={data} />
      ) : (
        <Accounts data={data} trash={view === "papelera"} filter={filter} />
      )}
      {view === "libro" && <Ledger data={data} filter={filter} />}
      {view !== "papelera" && (page > 0 || pages.length > 20) && (
        <nav>
          {page > 0 && <a href={url(page - 1)}>Anterior</a>}Página {page + 1}
          {pages.length > 20 && <a href={url(page + 1)}>Siguiente</a>}
        </nav>
      )}
    </>
  );
}
export default async function Cash({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  await connection();
  const params = await searchParams;
  return (
    <main className={s.page + " " + c.page}>
      <header>
        YENSEN · GESTIÓN<h1>Caja y cheques</h1>
      </header>
      <nav>
        <a href="/personas">← Personas y equipo</a>
        <a href="/stock">Vehículos</a>
      </nav>
      {params.estado && Object.hasOwn(messages, params.estado) && (
        <section role={params.estado === "ok" ? "status" : "alert"}>
          {messages[params.estado]}
        </section>
      )}
      <Directory params={params} />
    </main>
  );
}
