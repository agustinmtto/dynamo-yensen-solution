import { randomUUID } from "node:crypto";
import type {
  Contact,
  Unit,
} from "../../src/modules/inventory/application/contracts";
import { changeStock } from "./actions";

export type Context = {
  today: string;
  can: (key: string) => boolean;
  contacts: Contact[];
};
function Key({ p }: { p?: Unit }) {
  return (
    <>
      <input type="hidden" name="clave" value={randomUUID()} />
      {p && (
        <>
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="version" value={p.version} />
        </>
      )}
    </>
  );
}
function Vehicle({
  p,
  mandate = p?.tipo === "mandato",
}: {
  p?: Unit;
  mandate?: boolean;
}) {
  return (
    <>
      <label>
        Marca
        <input name="marca" required maxLength={60} defaultValue={p?.marca} />
      </label>
      <label>
        Modelo
        <input
          name="modelo"
          required
          maxLength={100}
          defaultValue={p?.modelo}
        />
      </label>
      <label>
        Versión
        <input
          name="version_modelo"
          maxLength={100}
          defaultValue={p?.version_modelo ?? ""}
        />
      </label>
      <label>
        Año
        <input
          name="anio"
          type="number"
          min={1886}
          max={2200}
          defaultValue={p?.anio ?? ""}
        />
      </label>
      <label>
        Patente
        <input
          name="patente"
          required={mandate}
          maxLength={16}
          defaultValue={p?.patente ?? ""}
        />
      </label>
      <label>
        Chasis
        <input name="chasis" maxLength={32} defaultValue={p?.chasis ?? ""} />
      </label>
      <label>
        Carrocería
        <input
          name="carroceria"
          maxLength={50}
          defaultValue={p?.carroceria ?? ""}
        />
      </label>
      <label>
        Combustible
        <input
          name="combustible"
          maxLength={50}
          defaultValue={p?.combustible ?? ""}
        />
      </label>
      <label>
        Caja
        <input name="caja" maxLength={50} defaultValue={p?.caja ?? ""} />
      </label>
    </>
  );
}
function Details({ p }: { p?: Unit }) {
  return (
    <>
      <label>
        Kilometraje
        <input name="km" type="number" min={0} defaultValue={p?.km ?? ""} />
      </label>
      <label>
        Color
        <input name="color" maxLength={50} defaultValue={p?.color ?? ""} />
      </label>
      <label>
        Nota interna
        <input
          name="nota_interna"
          maxLength={1000}
          defaultValue={p?.nota_interna ?? ""}
        />
      </label>
    </>
  );
}
function People({ ctx, owner = false }: { ctx: Context; owner?: boolean }) {
  const options = ctx.contacts.filter(
    (c) => c.rol === (owner ? "titular" : "cliente"),
  );
  return (
    <label>
      {owner ? "Titular" : "Comprador (opcional)"}
      <select name={owner ? "titular_id" : "persona_id"} required={owner}>
        <option value="">{owner ? "Elegir titular" : "Sin comprador"}</option>
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nombre} {c.localidad} · {c.id.slice(0, 8)}
          </option>
        ))}
      </select>
      {owner && !options.length && (
        <small>Agregá una persona con rol titular o filtrá por nombre.</small>
      )}
    </label>
  );
}
export function Intake({ ctx, previous }: { ctx: Context; previous?: Unit }) {
  return (
    <>
      {[false, true].map((mandate) =>
        mandate &&
        (!ctx.can("mandatos.gestionar") || !ctx.can("personas.ver")) ? null : (
          <details key={String(mandate)}>
            <summary>
              {previous ? "Reingresar" : "Nuevo ingreso"}{" "}
              {mandate ? "por mandato" : "propio"}
            </summary>
            <form action={changeStock}>
              <Key />
              <input
                type="hidden"
                name="tipo"
                value={mandate ? "mandato" : "propio"}
              />
              {previous ? (
                <input
                  type="hidden"
                  name="vehiculo_id"
                  value={previous.vehiculo_id}
                />
              ) : (
                <Vehicle mandate={mandate} />
              )}
              <label>
                Fecha de ingreso
                <input
                  type="date"
                  name="fecha_ingreso"
                  defaultValue={ctx.today}
                  max={ctx.today}
                  required
                />
              </label>
              <Details />
              {mandate ? (
                <>
                  <People ctx={ctx} owner />
                  <label>
                    Desde
                    <input
                      type="date"
                      name="desde"
                      defaultValue={ctx.today}
                      max={ctx.today}
                      required
                    />
                  </label>
                  <label>
                    Hasta
                    <input type="date" name="hasta" min={ctx.today} />
                  </label>
                  <label>
                    Precio acordado (ARS)
                    <input
                      inputMode="decimal"
                      name="precio_acordado"
                      required
                    />
                  </label>
                  <label>
                    Comisión
                    <select name="tipo_comision">
                      <option value="porcentual">Porcentaje</option>
                      <option value="fija">Importe fijo en ARS</option>
                    </select>
                  </label>
                  <label>
                    Valor de comisión
                    <input inputMode="decimal" name="valor_comision" required />
                  </label>
                  <label>
                    Referencia
                    <input name="referencia" maxLength={250} />
                  </label>
                </>
              ) : (
                ctx.can("stock.ver_costos") && (
                  <label>
                    Costo de ingreso (ARS)
                    <input inputMode="decimal" name="costo_ingreso" />
                  </label>
                )
              )}
              <button name="accion" value="ingresar">
                Registrar ingreso
              </button>
            </form>
          </details>
        ),
      )}
    </>
  );
}

function Confirm({
  p,
  action,
  label,
  doc,
}: {
  p: Unit;
  action: string;
  label: string;
  doc?: string;
}) {
  const vehicle = ["baja", "restaurar"].includes(action);
  return (
    <details>
      <summary>{label}</summary>
      <form action={changeStock}>
        <Key p={vehicle ? undefined : p} />
        {vehicle && (
          <>
            <input type="hidden" name="vehiculo_id" value={p.vehiculo_id} />
            <input type="hidden" name="version" value={p.version_vehiculo} />
          </>
        )}
        {doc && <input type="hidden" name="documento_id" value={doc} />}
        <label>
          Motivo
          <input name="motivo" required maxLength={300} />
        </label>
        <button name="accion" value={action}>
          Confirmar
        </button>
      </form>
    </details>
  );
}

export function Operations({
  p,
  ctx,
  trash,
}: {
  p: Unit;
  ctx: Context;
  trash: boolean;
}) {
  const { can, today } = ctx,
    edit = can("stock.editar"),
    m = p.mandato,
    expired = m?.estado === "vencido";
  if (trash)
    return edit && can("registros.restaurar") ? (
      <Confirm p={p} action="restaurar" label="Restaurar vehículo" />
    ) : null;
  return (
    <>
      {m && can("mandatos.ver_documentos") && (
        <details>
          <summary>Documentos privados ({p.documentos.length})</summary>
          {p.documentos.map((d) => (
            <div key={d.id}>
              {d.ruta ? (
                <a href={"/stock/documento?ruta=" + encodeURIComponent(d.ruta)}>
                  {d.nombre} ↓
                </a>
              ) : (
                <p>{d.nombre} · Baja</p>
              )}
              {can("mandatos.gestionar") &&
                (d.ruta
                  ? can("registros.dar_baja") && (
                      <Confirm
                        p={p}
                        action="ocultar_pdf"
                        label="Dar de baja documento"
                        doc={d.id}
                      />
                    )
                  : can("registros.restaurar") && (
                      <Confirm
                        p={p}
                        action="restaurar_pdf"
                        label="Restaurar documento"
                        doc={d.id}
                      />
                    ))}
            </div>
          ))}
          {can("mandatos.gestionar") && (
            <form action={changeStock}>
              <Key p={p} />
              <input type="hidden" name="mandato_id" value={m.id} />
              <label>
                PDF de hasta 700 KB
                <input
                  type="file"
                  name="archivo"
                  accept="application/pdf"
                  required
                />
              </label>
              <button name="accion" value="adjuntar">
                Adjuntar PDF
              </button>
            </form>
          )}
        </details>
      )}
      {p.fecha_salida ? (
        edit &&
        p.libre && (
          <>
            <Intake ctx={ctx} previous={p} />
            {can("registros.dar_baja") && (
              <Confirm p={p} action="baja" label="Dar de baja vehículo" />
            )}
          </>
        )
      ) : (
        <>
          {can("stock.reservar") &&
            (p.reserva ? (
              <form action={changeStock}>
                <Key p={p} />
                <button name="accion" value="liberar">
                  Liberar reserva
                </button>
              </form>
            ) : (
              !expired && (
                <details>
                  <summary>Reservar</summary>
                  <form action={changeStock}>
                    <Key p={p} />
                    {can("personas.ver") && <People ctx={ctx} />}
                    <label>
                      Vencimiento (opcional)
                      <input
                        type="date"
                        name="vencimiento"
                        min={today}
                        max={m?.hasta ?? undefined}
                      />
                    </label>
                    <button name="accion" value="reservar">
                      Confirmar reserva
                    </button>
                  </form>
                </details>
              )
            ))}
          {edit && !expired && (
            <details>
              <summary>Editar ficha</summary>
              <form action={changeStock}>
                <Key p={p} />
                <Vehicle p={p} />
                <Details p={p} />
                <button name="accion" value="editar">
                  Guardar cambios
                </button>
              </form>
            </details>
          )}
          {edit && !p.reserva && (
            <>
              {!expired && (
                <form action={changeStock}>
                  <Key p={p} />
                  <button
                    name="accion"
                    value={
                      p.estado === "preparacion" ? "disponible" : "preparacion"
                    }
                  >
                    {p.estado === "preparacion"
                      ? "Marcar disponible"
                      : "Volver a preparación"}
                  </button>
                </form>
              )}
              {(!m || can("mandatos.gestionar")) && (
                <Confirm
                  p={p}
                  action="retirar"
                  label={m ? "Cerrar mandato y retirar" : "Retirar del stock"}
                />
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
