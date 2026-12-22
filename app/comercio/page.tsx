import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../src/server/supabase";
import {
  directory,
  view,
  type Directory,
  type View,
} from "../../src/modules/commerce/application/contracts";
import { ars } from "../../src/modules/treasury/application/contracts";
import { operate } from "./actions";
import { Advances, Payment } from "./payment";
import s from "../personas/people.module.css";
const titles = {
  ventas: "Ventas",
  cobro: "Financiación",
  trabajo: "Taller",
  gasto: "Gastos",
  credito: "Créditos",
  agenda: "Agenda",
  conciliar: "Conciliación",
};
const messages: Record<string, string> = {
  ok: "Operación registrada.",
  datos: "Revisá fechas, importes, anticipos y condiciones del plan.",
  permiso: "Te falta un permiso para esta operación.",
  conflicto: "El registro cambió o ya está vinculado. Revisá el historial.",
  sobrepago: "El importe supera el saldo pendiente.",
  fondos_insuficientes:
    "La liquidación supera los fondos acreditados disponibles para este titular.",
  imputacion_invalida: "Revisá la imputación de comisión y fondos del titular.",
  cuenta_invalida: "Revisá el tipo y la fecha de apertura de la cuenta.",
  reserva_ajena: "Hay una reserva para otro comprador.",
  mandato_vencido: "El mandato debe estar vigente hoy y en la fecha de venta.",
  cheque_invalido: "Revisá el importe, las fechas y el estado del cheque.",
  seleccionar_movimiento:
    "Elegí el movimiento bancario que coincide con la fecha, cuenta, importe y sentido.",
  error:
    "No se pudo confirmar la operación. Revisá el historial antes de reintentar.",
};
type Props = { data: Directory; vista: View };
type Row = Directory["filas"][number];
const date = (s: string) => s.split("-").reverse().join("/");
const positive = (s?: string | null) => !!s && /[1-9]/.test(s);
function Form({
  data,
  vista,
  action,
  title,
  row,
  children,
}: Props & {
  action: string;
  title: string;
  row?: Row;
  children: React.ReactNode;
}) {
  return (
    <details>
      <summary>{title}</summary>
      <form action={operate}>
        <input type="hidden" name="clave" value={crypto.randomUUID()} />
        <input type="hidden" name="vista" value={vista} />
        <input type="hidden" name="accion" value={action} />
        {row && <input type="hidden" name="id" value={row.id} />}
        <label>
          Fecha
          <input
            type="date"
            name="fecha"
            defaultValue={data.hoy}
            max={data.hoy}
            required
          />
        </label>
        {children}
        <button>Confirmar</button>
      </form>
    </details>
  );
}
function Concept() {
  return (
    <>
      <label>
        Concepto
        <input required name="concepto" maxLength={120} />
      </label>
      <label>
        Importe en ARS
        <input required inputMode="decimal" name="importe" />
      </label>
    </>
  );
}
function Create({ data, vista }: Props) {
  const can = (p: string) => data.permisos.includes(p);
  if (
    !can("personas.ver") ||
    !["ventas", "trabajo", "gasto", "credito"].includes(vista)
  )
    return null;
  const sale = vista === "ventas";
  if ((sale || vista === "trabajo") && !can("stock.ver")) return null;
  if (
    sale
      ? !can("ventas.registrar") || !can("caja.ver")
      : !can("obligaciones.registrar")
  )
    return null;
  const role = sale
    ? "Comprador"
    : vista === "trabajo"
      ? "Taller"
      : vista === "credito"
        ? "Acreedor"
        : "Proveedor opcional";
  return (
    <section>
      <Form
        data={data}
        vista={vista}
        action={sale ? "venta" : vista}
        title={
          sale
            ? "Registrar venta"
            : vista === "trabajo"
              ? "Registrar trabajo"
              : vista === "gasto"
                ? "Registrar gasto"
                : "Registrar crédito"
        }
      >
        {(sale || vista === "trabajo") && (
          <label>
            Ingreso de stock
            <select name={sale ? "unidad" : "id"} required defaultValue="">
              <option value="">Seleccioná una unidad</option>
              {data.stock.map((i) => (
                <option key={i.id} value={sale ? i.id + "/" + i.version : i.id}>
                  {i.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {role}
          <select
            name={sale ? "comprador_id" : "persona_id"}
            required={vista !== "gasto" && (!sale || !can("personas.editar"))}
            defaultValue=""
          >
            <option value="">Elegí una ficha</option>
            {data.personas.map((p) => (
              <option value={p.id} key={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        {sale ? (
          <>
            {can("personas.editar") && (
              <label>
                O nuevo comprador individual
                <input name="nuevo_comprador" maxLength={120} />
              </label>
            )}
            <label>
              Precio base en ARS
              <input required inputMode="decimal" name="precio_base" />
            </label>
            <Advances
              options={{ cuentas: data.cuentas, cheques: data.cheques }}
            />
            <p style={{ gridColumn: "1/-1" }}>
              Si queda un saldo, completá las cuotas y el primer vencimiento. El
              interés se aplica solo al saldo financiado.
            </p>
            <label>
              Interés
              <select name="modalidad_interes">
                <option value="fija">Fijo en ARS</option>
                <option value="porcentual">Porcentaje</option>
              </select>
            </label>
            <label>
              Valor del interés
              <input
                name="valor_interes"
                defaultValue="0"
                required
                inputMode="decimal"
              />
            </label>
            <label>
              Cuotas mensuales
              <input name="cantidad_cuotas" type="number" min={1} max={120} />
            </label>
            <label>
              Primer vencimiento
              <input name="primer_vencimiento" type="date" />
            </label>
          </>
        ) : (
          <>
            <Concept />
            {vista === "credito" && (
              <label>
                Vencimiento opcional
                <input name="vencimiento" type="date" />
              </label>
            )}
            {vista === "gasto" && (
              <label>
                Categoría
                <input name="categoria" required maxLength={80} />
              </label>
            )}
          </>
        )}
      </Form>
    </section>
  );
}
function Actions({ data, vista, row }: { row: Row } & Props) {
  const can = (p: string) => data.permisos.includes(p);
  const props = { data, vista, row };
  const options = { cuentas: data.cuentas, cheques: data.cheques };
  if (vista === "agenda") return null;
  if (vista === "conciliar")
    return (
      <Form {...props} title="Conciliar cheque" action="conciliar">
        <input type="hidden" name="version" value={row.version} />
        <label>
          Banco
          <select name="cuenta_id" required defaultValue="">
            <option value="">Seleccioná la cuenta</option>
            {data.cuentas
              .filter((c) => c.tipo === "banco")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
          </select>
        </label>
        <label>
          Movimiento
          <select name="movimiento_id">
            <option value="">Crear si no hay coincidencias</option>
            {row.movimientos?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </label>
      </Form>
    );
  const incoming = vista === "cobro";
  const payment =
    can("caja.ver") &&
    can(
      incoming
        ? "planes.cobrar"
        : vista === "ventas"
          ? "mandatos.liquidar"
          : "obligaciones.pagar",
    );
  return (
    <>
      {payment && positive(vista === "ventas" ? row.reservado : row.saldo) && (
        <Form
          {...props}
          title={
            incoming
              ? "Registrar cobro"
              : vista === "ventas"
                ? "Liquidar al titular"
                : "Registrar pago"
          }
          action={
            incoming
              ? "cobro"
              : vista === "ventas"
                ? "liquidacion"
                : "pagar_" + vista
          }
        >
          <Payment options={options} incoming={incoming} customer={incoming} />
        </Form>
      )}
      {payment && positive(row.por_recibir) && (
        <Form {...props} title="Recibir desembolso" action="desembolso">
          <Payment options={options} incoming />
        </Form>
      )}
      {(incoming || vista === "credito") &&
        can(incoming ? "planes.cobrar" : "obligaciones.registrar") && (
          <Form
            {...props}
            title="Agregar cargo"
            action={incoming ? "cargo_plan" : "cargo_credito"}
          >
            <Concept />
          </Form>
        )}
    </>
  );
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const client = await sessionClient();
  if (!client || !(await client.auth.getUser()).data.user)
    redirect("/personas");
  const vista = view.catch("ventas").parse(params.vista);
  const pagina = z.coerce
    .number()
    .int()
    .min(0)
    .max(100000)
    .catch(0)
    .parse(params.pagina);
  const { data: raw, error } = await client.rpc("listar_comercio", {
    vista,
    pagina,
  });
  const parsed = directory.safeParse(raw);
  if (!parsed.success)
    return (
      <main className={s.page}>
        <a href="/personas">Personas</a>
        <section role="alert">
          {error?.code === "42501"
            ? messages.permiso
            : "No se pudo consultar el registro."}
        </section>
      </main>
    );
  const data = parsed.data;
  return (
    <main className={s.page}>
      <header>
        YENSEN · GESTIÓN<h1>{titles[vista]}</h1>
      </header>
      <nav>
        <a href="/personas">Personas</a>
        {data.permisos.includes("stock.ver") && <a href="/stock">Stock</a>}
        {data.permisos.includes("caja.ver") && (
          <>
            <a href="/caja">Caja y cheques</a>
            <a href="/comercio/pagos">Historial de pagos</a>
          </>
        )}
      </nav>
      <nav aria-label="Operaciones">
        {view.options
          .filter(
            (v) =>
              v !== "conciliar" ||
              (data.permisos.includes("cheques.conciliar") &&
                data.permisos.includes("caja.ver")),
          )
          .map((v) => (
            <a
              key={v}
              aria-current={vista === v ? "page" : undefined}
              href={"?vista=" + v}
            >
              {titles[v]}
            </a>
          ))}
      </nav>
      {params.estado && Object.hasOwn(messages, params.estado) && (
        <section role={params.estado === "ok" ? "status" : "alert"}>
          {messages[params.estado]}
        </section>
      )}
      <Create data={data} vista={vista} />
      {!data.filas.length && (
        <section>
          {vista === "conciliar"
            ? "Sin cheques vinculados pendientes de conciliación. Registrá el depósito o la entrega en Caja."
            : "Sin registros para mostrar."}
        </section>
      )}
      {data.filas.slice(0, 20).map((row) => (
        <section key={row.id}>
          <h2>{row.nombre}</h2>
          <p>
            {vista === "agenda" && row.fecha < data.hoy ? "Vencida · " : ""}
            {date(row.fecha)} · {ars(row.importe)}
          </p>
          {row.saldo && (
            <p>
              <strong>
                {vista === "ventas" ? "Pendiente del titular" : "Saldo"}{" "}
                {ars(row.saldo)}
              </strong>
            </p>
          )}
          {row.reservado && row.comision && (
            <p>
              Comisión {ars(row.comision)} · Fondos reservados{" "}
              {ars(row.reservado)}
            </p>
          )}
          {row.por_recibir && <p>Por recibir {ars(row.por_recibir)}</p>}
          {row.preparacion && row.deuda_taller && (
            <p>
              Preparación del ingreso {ars(row.preparacion)} · Deuda total del
              taller {ars(row.deuda_taller)}
            </p>
          )}
          <Actions data={data} vista={vista} row={row} />
        </section>
      ))}
      <nav>
        {pagina > 0 && (
          <a href={"?vista=" + vista + "&pagina=" + (pagina - 1)}>Anterior</a>
        )}
        {data.filas.length > 20 && (
          <a href={"?vista=" + vista + "&pagina=" + (pagina + 1)}>Siguiente</a>
        )}
      </nav>
    </main>
  );
}
