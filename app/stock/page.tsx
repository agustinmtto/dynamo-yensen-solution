import { connection } from "next/server";
import { redirect } from "next/navigation";
import { sessionClient } from "../../src/server/supabase";
import {
  stock,
  contacts,
} from "../../src/modules/inventory/application/contracts";
import { Intake, Operations } from "./forms";
import s from "../personas/people.module.css";
import t from "./stock.module.css";

const messages: Record<string, string> = {
  ok: "Operación registrada.",
  datos: "Revisá fechas, importes y campos obligatorios.",
  permiso: "No tenés autorización para esa operación.",
  duplicado:
    "Ya existe esa patente o chasis. Si volvió una unidad, buscala en Historial para reingresarla.",
  conflicto:
    "La unidad cambió. Revisá el estado actual antes de volver a intentar.",
  sin_vigencia: "El mandato está fuera de vigencia.",
  reservado: "Liberá la reserva antes de cambiar el estado.",
  fecha_reserva:
    "El vencimiento debe ser desde hoy y dentro de la vigencia del mandato.",
  archivo: "No se pudo guardar el archivo privado.",
  pdf: "Elegí un PDF válido de hasta 700 KB.",
  error: "No se pudo confirmar la operación. Revisá el registro.",
};
function date(value: string) {
  return value.split("-").reverse().join("/");
}
const tabs: Record<string, string> = {
  actual: "Stock actual",
  mandatos: "Mandatos",
  historial: "Historial",
  papelera: "Papelera",
};
type Params = {
  vista?: string;
  pagina?: string;
  buscar?: string;
  persona?: string;
  estado?: string;
};
async function Directory({ params }: { params: Params }) {
  const client = await sessionClient();
  if (!client) return <section>Falta configurar Supabase.</section>;
  if (!(await client.auth.getUser()).data.user) redirect("/personas");
  const vista =
    params.vista && Object.hasOwn(tabs, params.vista) ? params.vista : "actual";
  const pagina = Math.max(
    0,
    Math.min(100000, parseInt(params.pagina || "0", 10) || 0),
  );
  const buscar = String(params.buscar ?? "")
      .trim()
      .slice(0, 80),
    persona = String(params.persona ?? "")
      .trim()
      .slice(0, 80);
  const response = await client.rpc("listar_stock", { vista, pagina, buscar });
  const parsed = stock.safeParse(response.data);
  if (!parsed.success)
    return (
      <section>
        {response.error?.code === "42501"
          ? messages.permiso
          : "No se pudo cargar el stock."}
      </section>
    );
  const can = (code: string) => parsed.data.permisos.includes(code);
  const people =
    can("personas.ver") && (can("stock.reservar") || can("mandatos.gestionar"));
  const list = contacts.safeParse(
    people
      ? (await client.rpc("contactos_stock", { buscar: persona })).data
      : [],
  );
  const ctx = {
    can,
    contacts: list.success ? list.data : [],
    today: parsed.data.hoy,
  };
  const link = (v: string, n = 0) =>
    "/stock?" +
    new URLSearchParams({ vista: v, pagina: String(n), buscar, persona });
  return (
    <>
      <nav className={t.tabs}>
        {Object.entries(tabs).map(([k, name]) =>
          k === "papelera" && !can("registros.ver_papelera") ? null : (
            <a
              key={k}
              href={link(k)}
              aria-current={k === vista ? "page" : undefined}
            >
              {name}
            </a>
          ),
        )}
      </nav>
      <section>
        <form action="/stock">
          <input type="hidden" name="vista" value={vista} />
          <label>
            Buscar unidad
            <input
              name="buscar"
              placeholder={
                can("stock.editar")
                  ? "Marca, modelo o patente"
                  : "Marca o modelo"
              }
              defaultValue={buscar}
              maxLength={80}
            />
          </label>
          {people && (
            <label>
              Filtrar personas para formularios
              <input
                name="persona"
                placeholder="Nombre de titular o comprador"
                defaultValue={persona}
                maxLength={80}
              />
            </label>
          )}
          <button>Buscar</button>
        </form>
        {ctx.contacts.length === 40 && (
          <p>
            Se muestran 40 opciones. Filtrá por nombre para encontrar otras
            personas.
          </p>
        )}
        {!list.success && <p>No se pudieron cargar las personas.</p>}
      </section>
      {vista === "actual" && can("stock.editar") && (
        <section>
          <Intake ctx={ctx} />
        </section>
      )}
      {!parsed.data.filas.length && (
        <section>No hay unidades para mostrar.</section>
      )}
      {parsed.data.filas.slice(0, 20).map((p) => {
        const m = p.mandato;
        const status = p.fecha_salida
          ? "Retirado"
          : m?.estado === "vencido"
            ? "Mandato vencido"
            : p.reserva
              ? "Reservado"
              : p.estado === "disponible"
                ? "Disponible"
                : "En preparación";
        return (
          <section
            key={p.id + "-" + p.version}
            aria-label={p.marca + " " + p.modelo}
          >
            <div className={t.line}>
              <h3>
                {p.marca} {p.modelo} {p.version_modelo}
              </h3>
              <strong>{status}</strong>
            </div>
            <p>
              {[
                p.patente,
                p.anio,
                p.color,
                p.km != null ? p.km.toLocaleString("es-AR") + " km" : null,
                p.carroceria,
                p.combustible,
                p.caja,
                p.chasis,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p>
              {m ? "Mandato" : "Propio"} · Ingreso {date(p.fecha_ingreso)}{" "}
              {p.fecha_salida && " · Salida " + date(p.fecha_salida)}{" "}
              {p.costo_ingreso && " · Costo ARS " + p.costo_ingreso}
            </p>
            {p.nota_interna && <p>{p.nota_interna}</p>}
            {m && (
              <p>
                {m.titular} · {date(m.desde)}{" "}
                {m.hasta ? "al " + date(m.hasta) : "· Sin vencimiento"}{" "}
                {m.precio &&
                  " · ARS " +
                    m.precio +
                    " · Comisión " +
                    m.comision +
                    (m.modalidad === "fija" ? " ARS" : " %")}{" "}
                {m.referencia}
              </p>
            )}
            {p.reserva && (
              <p>
                Reserva · {p.reserva.comprador ?? "Sin comprador visible"} ·{" "}
                {p.reserva.hasta
                  ? "Hasta " + date(p.reserva.hasta)
                  : "Sin vencimiento"}
              </p>
            )}
            <Operations p={p} ctx={ctx} trash={vista === "papelera"} />
          </section>
        );
      })}
      <nav>
        {pagina > 0 && <a href={link(vista, pagina - 1)}>Anterior</a>}
        <span>Página {pagina + 1}</span>
        {parsed.data.filas.length > 20 && (
          <a href={link(vista, pagina + 1)}>Siguiente</a>
        )}
      </nav>
    </>
  );
}
export default async function Inventory({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  await connection();
  const params = await searchParams;
  return (
    <main className={s.page}>
      <header>
        YENSEN · GESTIÓN<h1>Vehículos</h1>
      </header>
      <nav>
        <a href="/personas">← Personas y equipo</a>
        <a href="/caja">Caja y cheques</a>
      </nav>
      {params.estado && Object.hasOwn(messages, params.estado) && (
        <section role="status">{messages[params.estado]}</section>
      )}
      <Directory params={params} />
    </main>
  );
}
