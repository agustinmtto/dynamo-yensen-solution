import { accessPanel } from "../../../src/server/access";
import { invite, permissions, suspend } from "./actions";
import s from "../people.module.css";
const messages: Record<string, string> = {
  denegado: "No se pudo autorizar el cambio.",
  datos: "Revisá los campos obligatorios.",
  config: "Falta configurar el servicio administrativo de Auth.",
  correo:
    "No se pudo enviar la invitación. Revisá si el correo ya está registrado.",
  vinculo:
    "Se envió el correo pero falló la vinculación. La cuenta no tiene acceso. Revisá la identidad en Auth antes de reintentar.",
  invitado: "Invitación enviada. Asigná los permisos de la nueva cuenta.",
  guardado: "Permisos actualizados.",
  conflicto:
    "Otra persona modificó los permisos. Revisá los cambios y volvé a intentar.",
  pendiente:
    "Se cerraron las sesiones y se suspendió el acceso a Gestión. Reintentá el bloqueo de nuevos ingresos en Auth.",
  suspendido: "Cuenta suspendida y sesiones revocadas.",
};
export default async function Team({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const panel = await accessPanel();
  const { estado } = await searchParams;
  return (
    <main className={s.page}>
      <header>
        YENSEN · GESTIÓN<h1>Equipo y permisos</h1>
      </header>
      <nav>
        <a href="/personas">← Personas</a>
      </nav>
      {!panel ? (
        <section>
          Necesitás una sesión con permiso para administrar accesos.
        </section>
      ) : (
        <>
          {estado && Object.hasOwn(messages, estado) && (
            <section role="status">{messages[estado]}</section>
          )}
          <section>
            <h3>Invitar al equipo</h3>
            <p>Las nuevas cuentas empiezan sin permisos.</p>
            <form action={invite}>
              <label>
                Nombre
                <input name="nombre" required maxLength={120} />
              </label>
              <label>
                Correo electrónico
                <input name="email" type="email" required />
              </label>
              <button>Enviar invitación</button>
            </form>
          </section>
          {panel.team.usuarios.map((u) => (
            <section key={u.id + u.permisos.join(",")} aria-label={u.nombre}>
              <h3>{u.nombre}</h3>
              <p>
                {u.estado === "activo" ? "Activo" : "Suspendido"} ·{" "}
                {u.permisos.length} permisos · ID {u.id.slice(0, 8)}{" "}
                {u.id === panel.team.actor && "· Tu cuenta"}
              </p>
              {u.id !== panel.team.actor &&
                (u.estado === "activo" ? (
                  <>
                    <details>
                      <summary>Editar permisos</summary>
                      <form action={permissions}>
                        <input type="hidden" name="destino" value={u.id} />
                        {u.permisos.map((p) => (
                          <input key={p} type="hidden" name="antes" value={p} />
                        ))}
                        <fieldset>
                          <legend>Acciones autorizadas</legend>
                          {panel.team.permisos.map((p) => (
                            <label key={p.codigo}>
                              <input
                                type="checkbox"
                                name="permiso"
                                value={p.codigo}
                                defaultChecked={u.permisos.includes(p.codigo)}
                              />
                              {p.descripcion}
                            </label>
                          ))}
                        </fieldset>
                        <button>Guardar permisos</button>
                      </form>
                    </details>
                    <details>
                      <summary>Suspender acceso</summary>
                      <p>
                        Se retirarán todos los permisos y se cerrarán las
                        sesiones.
                      </p>
                      <form action={suspend}>
                        <input type="hidden" name="destino" value={u.id} />
                        <label>
                          Motivo
                          <input name="motivo" required maxLength={300} />
                        </label>
                        <button>Confirmar suspensión</button>
                      </form>
                    </details>
                  </>
                ) : (
                  <form action={suspend}>
                    <input type="hidden" name="destino" value={u.id} />
                    <button>Reintentar bloqueo en Auth</button>
                  </form>
                ))}
            </section>
          ))}
        </>
      )}
    </main>
  );
}
