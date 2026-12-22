import { sessionClient } from "../../src/server/supabase";
import {
  type Person,
  result,
  roles,
} from "../../src/modules/people/application/contracts";
import { login, logout, save } from "./actions";
import { recover } from "./clave/actions";
import s from "./people.module.css";
import { randomUUID } from "node:crypto";
import { connection } from "next/server";
const messages: Record<string, string> = {
  compromiso:
    "Antes de la baja, cerrá el mandato o liberá la reserva de esta persona.",
  correo:
    "Si la cuenta existe, recibirás un correo con un enlace de recuperación.",
  clave: "Contraseña guardada. Ingresá con tu nueva contraseña.",
  enlace:
    "El enlace venció o no se pudo guardar la contraseña. Solicitá otro correo.",
  acceso: "Revisá el correo y la contraseña o volvé a ingresar.",
  datos: "Revisá los campos y seleccioná al menos un rol.",
  permiso: "Tu usuario no tiene permiso para esta operación.",
  duplicado: "Ya hay una persona activa con ese documento.",
  conflicto: "La ficha cambió. Revisá la última versión antes de continuar.",
  guardado: "Cambios guardados.",
  error:
    "No se pudo confirmar la operación. Verificá la ficha antes de repetirla.",
};
function Identity({ p }: { p?: Person }) {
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
function Editor({ p }: { p?: Person }) {
  return (
    <details>
      <summary>{p ? "Editar ficha" : "+ Nueva persona"}</summary>
      <form action={save}>
        <Identity p={p} />
        <label>
          Nombre o razón social
          <input
            name="nombre"
            defaultValue={p?.nombre}
            required
            maxLength={120}
          />
        </label>
        <label>
          Tipo
          <select name="tipo" defaultValue={p?.tipo}>
            <option value="humana">Persona humana</option>
            <option value="juridica">Persona jurídica</option>
          </select>
        </label>
        <label>
          CUIT o CUIL
          <input
            name="documento_fiscal"
            defaultValue={p?.documento_fiscal ?? ""}
            pattern="[0-9]{11}"
            placeholder="11 dígitos sin guiones"
          />
        </label>
        <label>
          Teléfono
          <input
            name="telefono"
            defaultValue={p?.telefono ?? ""}
            maxLength={40}
          />
        </label>
        <label>
          Localidad
          <input
            name="localidad"
            defaultValue={p?.localidad ?? ""}
            maxLength={100}
          />
        </label>
        <label>
          Notas
          <input name="notas" defaultValue={p?.notas ?? ""} maxLength={1000} />
        </label>
        <fieldset>
          <legend>Roles comerciales · elegí al menos uno</legend>
          {roles.map((r) => (
            <label key={r}>
              <input
                type="checkbox"
                name="roles"
                value={r}
                defaultChecked={p ? p.roles.includes(r) : r === "cliente"}
              />
              {r}
            </label>
          ))}
        </fieldset>
        <button name="accion" value={p ? "editar" : "crear"}>
          Guardar ficha
        </button>
      </form>
    </details>
  );
}
async function Content({ trash, page }: { trash: boolean; page: number }) {
  const client = await sessionClient();
  if (!client)
    return (
      <section>Falta configurar la conexión a Supabase en el servidor.</section>
    );
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user)
    return (
      <section>
        <h2>Ingresar a Gestión</h2>
        <form action={login}>
          <label>
            Correo electrónico
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Contraseña
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button>Ingresar</button>
        </form>
        <details>
          <summary>Olvidé mi contraseña</summary>
          <form action={recover}>
            <label>
              Correo de recuperación
              <input name="email" type="email" required />
            </label>
            <button>Enviar enlace</button>
          </form>
        </details>
      </section>
    );
  const { data, error } = await client.rpc("listar_personas", {
    papelera: trash,
    pagina: page,
  });
  const rows = result.safeParse(data);
  const admin = rows.success
    ? rows.data.permisos.includes("accesos.administrar")
    : error?.code === "42501" && !(await client.rpc("equipo")).error;
  const bar = (
    <nav>
      <a href="/personas">Personas activas</a>
      {(!rows.success || rows.data.permisos.includes("stock.ver")) && (
        <a href="/stock">Vehículos</a>
      )}
      {(!rows.success || rows.data.permisos.includes("caja.ver")) && (
        <a href="/caja">Caja y cheques</a>
      )}
      {rows.success && rows.data.permisos.includes("comercio.ver") && (
        <a href="/comercio">Ventas y obligaciones</a>
      )}
      {rows.success && rows.data.permisos.includes("finanzas.ver") && (
        <a href="/informes">Inicio y finanzas</a>
      )}
      {rows.success &&
        rows.data.permisos.includes("publicaciones.editar") &&
        rows.data.permisos.includes("stock.ver") && (
          <a href="/publicaciones">Anuncios</a>
        )}
      {admin && <a href="/personas/equipo">Equipo y permisos</a>}
      <form action={logout}>
        <button>Cerrar sesión</button>
      </form>
    </nav>
  );
  if (error || !rows.success)
    return (
      <>
        {bar}
        <section>
          {error?.code === "42501"
            ? messages.permiso
            : "No se pudo cargar el listado."}
        </section>
      </>
    );
  const can = (c: string) => rows.data.permisos.includes(c);
  const edit = can("personas.editar");
  const url = (n: number) =>
    "/personas?pagina=" + n + (trash ? "&papelera=1" : "");
  return (
    <>
      {bar}
      <nav>
        <strong>
          {trash ? "Papelera" : "Directorio"} · Página {page + 1}
        </strong>
        {!trash && can("registros.ver_papelera") && (
          <a href="?papelera=1">Ver papelera</a>
        )}
      </nav>
      {!trash && edit && (
        <section>
          <Editor />
        </section>
      )}
      {!rows.data.filas.length && (
        <section>
          {trash
            ? "La papelera está vacía."
            : "No hay personas en esta página."}
        </section>
      )}
      {rows.data.filas.slice(0, 20).map((p) => (
        <section key={p.id}>
          <h3>{p.nombre}</h3>
          <p>
            {p.roles.join(" · ")} · Persona{" "}
            {p.tipo === "humana" ? "humana" : "jurídica"}
          </p>
          <p>
            {[
              p.documento_fiscal,
              p.telefono,
              p.localidad,
              p.notas,
              p.delete_reason,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {!trash && edit && <Editor p={p} />}
          {edit &&
            can(trash ? "registros.restaurar" : "registros.dar_baja") && (
              <details>
                <summary>{trash ? "Restaurar" : "Dar de baja"}</summary>
                <form action={save}>
                  <Identity p={p} />
                  <label>
                    Motivo
                    <input name="motivo" required maxLength={300} />
                  </label>
                  <button name="accion" value={trash ? "restaurar" : "baja"}>
                    Confirmar {trash ? "restauración" : "baja"}
                  </button>
                </form>
              </details>
            )}
          {p.historial && (
            <details>
              <summary>Últimos cambios</summary>
              {p.historial.map((h, i) => (
                <p key={i}>
                  {new Date(h.created_at).toLocaleString("es-AR", {
                    timeZone: "America/Argentina/Buenos_Aires",
                  })}{" "}
                  · {h.autor} · {h.accion} {h.motivo}
                </p>
              ))}
            </details>
          )}
        </section>
      ))}
      <nav>
        {page > 0 && <a href={url(page - 1)}>Anterior</a>}
        {rows.data.filas.length > 20 && <a href={url(page + 1)}>Siguiente</a>}
      </nav>
    </>
  );
}
export default async function People({
  searchParams,
}: {
  searchParams: Promise<{
    estado?: string;
    papelera?: string;
    pagina?: string;
  }>;
}) {
  await connection();
  const params = await searchParams;
  return (
    <main className={s.page}>
      <header>
        YENSEN · GESTIÓN<h1>Personas</h1>
      </header>
      {params.estado && Object.hasOwn(messages, params.estado) && (
        <section role="status">{messages[params.estado]}</section>
      )}
      <Content
        trash={params.papelera === "1"}
        page={Math.min(
          100000,
          Math.max(0, parseInt(params.pagina ?? "0", 10) || 0),
        )}
      />
    </main>
  );
}
