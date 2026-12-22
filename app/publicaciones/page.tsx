import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "../../src/server/supabase";
import { edit } from "./actions";
import s from "../personas/people.module.css";
const row = z.object({
  ingreso_id: z.uuid(),
  unidad: z.string(),
  stock: z.string(),
  id: z.uuid().nullable(),
  version: z.number().int(),
  estado: z.string().nullable(),
  descripcion: z.string().nullable(),
  precio_ars: z.string().nullable(),
  visible: z.boolean(),
  fotos: z
    .array(z.object({ id: z.uuid(), posicion: z.number(), baja: z.boolean() }))
    .nullable(),
});
const messages: Record<string, string> = {
  ok: "Cambios guardados.",
  permiso: "Sin permiso para editar anuncios.",
  conflicto:
    "Revisá la versión, la disponibilidad de la unidad, la reserva y la vigencia del mandato.",
  datos: "Revisá la descripción, el precio y el estado del anuncio.",
  foto: "No se pudo subir la foto. Usá JPG, PNG o WebP de hasta 900 KB.",
};
function Form({
  item,
  accion,
  title,
  children,
}: {
  item: z.infer<typeof row>;
  accion: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <form action={edit}>
      <input type="hidden" name="clave" value={crypto.randomUUID()} />
      <input type="hidden" name="accion" value={accion} />
      <input type="hidden" name="ingreso_id" value={item.ingreso_id} />
      <input type="hidden" name="version" value={item.version} />
      {item.id && <input type="hidden" name="id" value={item.id} />}
      {children}
      {["retirar", "ocultar", "restaurar"].includes(accion) && (
        <label>
          Motivo
          <input name="motivo" maxLength={300} required />
        </label>
      )}
      <button>{title}</button>
    </form>
  );
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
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
  const { data, error } = await client.rpc("listar_publicaciones", { pagina });
  const parsed = z
    .object({ permisos: z.array(z.string()), filas: z.array(row) })
    .safeParse(data);
  if (!parsed.success)
    return (
      <main className={s.page}>
        <a href="/personas">Personas</a>
        <section role="alert">
          {error?.code === "42501"
            ? messages.permiso
            : "No se pudieron consultar los anuncios."}
        </section>
      </main>
    );
  const can = (p: string) => parsed.data.permisos.includes(p);
  return (
    <main className={s.page}>
      <header>
        YENSEN · GESTIÓN<h1>Anuncios</h1>
      </header>
      <nav>
        <a href="/personas">Personas</a>
        <a href="/stock">Stock</a>
        <a href="/">Ver portal</a>
      </nav>
      {params.estado && Object.hasOwn(messages, params.estado) && (
        <section role={params.estado === "ok" ? "status" : "alert"}>
          {messages[params.estado]}
        </section>
      )}
      {!parsed.data.filas.length && (
        <section>No hay ingresos abiertos.</section>
      )}
      {parsed.data.filas.slice(0, 20).map((item) => (
        <section key={item.ingreso_id}>
          <h2>{item.unidad}</h2>
          <p>
            {item.stock} · {item.estado ?? "Sin anuncio"} ·{" "}
            {item.visible ? "Visible en el portal" : "Fuera del portal"}
          </p>
          <Form
            item={item}
            accion="guardar"
            title={item.id ? "Guardar cambios" : "Crear borrador"}
          >
            <label>
              Descripción pública
              <textarea
                name="descripcion"
                rows={4}
                required
                maxLength={1500}
                defaultValue={item.descripcion ?? ""}
              />
            </label>
            <label>
              Precio en ARS, opcional
              <input
                name="precio_ars"
                inputMode="decimal"
                defaultValue={item.precio_ars ?? ""}
              />
            </label>
          </Form>
          {item.id && (
            <>
              {item.estado === "publicado" ? (
                <Form item={item} accion="pausar" title="Pausar anuncio" />
              ) : (
                item.stock === "disponible" && (
                  <Form item={item} accion="publicar" title="Publicar" />
                )
              )}
              <details>
                <summary>Fotos y retiro</summary>
                <p>
                  La primera foto activa es la portada. Evitá patentes y datos
                  privados.
                </p>
                <Form item={item} accion="foto" title="Agregar foto">
                  <label>
                    JPG, PNG o WebP de hasta 900 KB
                    <input
                      type="file"
                      name="imagen"
                      accept="image/jpeg,image/png,image/webp"
                      required
                    />
                  </label>
                </Form>
                {item.fotos?.map((f) => (
                  <div key={f.id}>
                    <p>
                      Foto {f.posicion}
                      {f.baja ? " · Oculta" : ""}
                    </p>
                    {item.visible && !f.baja && (
                      <img
                        alt={"Foto " + f.posicion}
                        width={180}
                        src={"/api/catalogo/foto/" + f.id}
                      />
                    )}
                    {can(
                      f.baja ? "registros.restaurar" : "registros.dar_baja",
                    ) && (
                      <Form
                        item={item}
                        accion={f.baja ? "restaurar" : "ocultar"}
                        title={f.baja ? "Restaurar foto" : "Ocultar foto"}
                      >
                        <input type="hidden" name="foto_id" value={f.id} />
                      </Form>
                    )}
                  </div>
                ))}
                <Form item={item} accion="retirar" title="Retirar anuncio" />
              </details>
            </>
          )}
        </section>
      ))}
      <nav>
        {pagina > 0 && <a href={"?pagina=" + (pagina - 1)}>Anterior</a>}
        {parsed.data.filas.length > 20 && (
          <a href={"?pagina=" + (pagina + 1)}>Siguiente</a>
        )}
      </nav>
    </main>
  );
}
