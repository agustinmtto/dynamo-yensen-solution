import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { testApi, treasuryFlow } from "./treasury";
import { inventoryFlow } from "./inventory";

process.loadEnvFile(".env.local");
const url = "http://127.0.0.1:54321";
const sql = (query: string) =>
  execFileSync(
    "docker",
    [
      "exec",
      "supabase_db_Yensen_Software",
      "psql",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-Atc",
      query,
    ],
    { encoding: "utf8" },
  ).trim();
const password = () => randomUUID() + "!Aa3";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function login(p: Page, email: string, pass: string) {
  await p.goto("/personas");
  await p.getByLabel("Correo electrónico").fill(email);
  await p.getByLabel("Contraseña", { exact: true }).fill(pass);
  await button(p, "Ingresar").click();
  await expect(button(p, "Cerrar sesión")).toBeVisible();
}
async function mailLink(email: string, type: string) {
  const inbox = "http://127.0.0.1:54324/api/v1";
  let fragment = "";
  await expect
    .poll(async () => {
      const list = await (await fetch(inbox + "/messages")).json();
      for (const m of list.messages) {
        if (m.To[0].Address !== email) continue;
        const mail = await (await fetch(inbox + "/message/" + m.ID)).json();
        const href = mail.HTML.match(/href="([^"]+)"/)?.[1].replaceAll(
          "&amp;",
          "&",
        );
        if (
          href?.startsWith(
            "http://127.0.0.1:3120/personas/clave#tipo=" + type + "&token=",
          )
        ) {
          fragment = new URL(href).hash;
          return true;
        }
      }
      return false;
    })
    .toBe(true);
  return "/personas/clave" + fragment;
}
async function useLink(p: Page, link: string, pass: string) {
  await p.goto(link);
  await p.getByLabel("Nueva contraseña").fill(pass);
  await button(p, "Guardar contraseña").click();
  await expect(p.getByRole("status")).toContainText("Contraseña guardada");
}

test("Equipo, permisos, fichas, recuperación y cierre de sesiones", async ({
  page: admin,
  browser,
}) => {
  expect(process.env.SUPABASE_URL).toBe(url);
  expect(sql("select count(*) from auth.users")).toBe("0");
  expect(sql("select count(*) from negocio.personas")).toBe("0");
  const service = createClient(url, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const email = "admin-" + randomUUID() + "@example.com",
    pass = password();
  const { data, error } = await service.auth.admin.createUser({
    email,
    password: pass,
    email_confirm: true,
  });
  expect(error).toBeNull();
  const management = createClient(url, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    db: { schema: "api" },
    auth: { persistSession: false },
  });
  await management.auth.signInWithPassword({ email, password: pass });
  expect((await management.rpc("equipo")).error?.code).toBe("42501");
  sql(`select privado.alta_usuario('${data.user!.id}','Administrador')`);
  const self = sql("select id from privado.usuarios");
  expect(
    (
      await management.rpc("actualizar_permisos", {
        destino: self,
        anteriores: [],
        nuevos: [],
      })
    ).error?.code,
  ).toBe("42501");
  expect(
    (
      await management.rpc("suspender_usuario", {
        destino: self,
        motivo: "Prueba",
      })
    ).error?.code,
  ).toBe("42501");
  async function operator(name: string, permissions: string[]) {
    const email = "operador-" + randomUUID() + "@example.com",
      pass = password();
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: pass,
      email_confirm: true,
    });
    expect(error).toBeNull();
    const destino = sql(
      `select privado.alta_usuario('${data.user!.id}','${name}')`,
    );
    const assign = () =>
      management.rpc("actualizar_permisos", {
        destino,
        anteriores: [],
        nuevos: permissions,
      });
    expect((await assign()).error).toBeNull();
    expect((await assign()).error?.message).toBe("conflicto");
    const page = await browser.newPage();
    await login(page, email, pass);
    return { page, email, pass, destino };
  }
  const {
    page: reader,
    email: secondEmail,
    pass: secondPass,
    destino,
  } = await operator("Lectura", ["personas.ver", "stock.ver"]);
  const { page: reviewer } = await operator("Revisión", [
    "personas.ver",
    "personas.editar",
    "registros.ver_papelera",
    "registros.restaurar",
    "auditoria.ver",
  ]);
  await login(admin, email, pass);
  await admin.getByText("Equipo y permisos").click();
  const name = "Operador de prueba",
    mail = "operador-" + randomUUID() + "@example.com",
    first = password();
  await admin.getByLabel("Nombre").fill(name);
  await admin.getByLabel("Correo electrónico").fill(mail);
  await button(admin, "Enviar invitación").click();
  const account = admin.getByRole("region", { name });
  await expect(account).toBeVisible();
  await account.getByText("Editar permisos").click();
  for (const label of [
    "Ver personas",
    "Crear y editar personas",
    "Dar de baja",
  ])
    await account.getByLabel(label, { exact: true }).check();
  await account.getByText("Guardar permisos").click();
  await expect(admin.getByRole("status")).toHaveText("Permisos actualizados.");
  const p = await browser.newPage();
  const invite = await mailLink(mail, "invite");
  await useLink(p, invite, first);
  await p.goto(invite);
  await p.getByLabel("Nueva contraseña").fill(password());
  await button(p, "Guardar contraseña").click();
  await expect(p.getByRole("status")).toContainText("enlace venció");
  await login(p, mail, first);
  await expect(p.getByText("Equipo y permisos")).toHaveCount(0);
  await p.getByText("+ Nueva persona").click();
  await p.getByLabel("Nombre o razón social").fill("Ficha sintética");
  await p.getByLabel("titular", { exact: true }).check();
  await button(p, "Guardar ficha").click();
  await expect(
    p.getByRole("heading", { name: "Ficha sintética" }),
  ).toBeVisible();
  await p.getByText("Editar ficha").click();
  await p.getByLabel("Localidad").last().fill("Rosario");
  await p.getByRole("button", { name: "Guardar ficha" }).last().click();
  await expect(p.getByText("Rosario")).toBeVisible();
  await reader.reload();
  await expect(reader.getByText("Rosario")).toBeVisible();
  await expect(reader.getByText("Editar ficha")).toHaveCount(0);
  await expect(reader.getByText("Ver papelera")).toHaveCount(0);
  await p.getByText("Dar de baja").click();
  await p.getByLabel("Motivo").fill("Verificar papelera");
  await button(p, "Confirmar baja").click();
  await expect(p.getByText("No hay personas en esta página.")).toBeVisible();
  await reader.reload();
  await expect(reader.getByText("Ficha sintética")).toHaveCount(0);
  await reviewer.getByText("Ver papelera").click();
  await reviewer.getByText("Restaurar", { exact: true }).click();
  await reviewer.getByLabel("Motivo").fill("Restauración verificada");
  await button(reviewer, "Confirmar restauración").click();
  await reviewer.getByText("Últimos cambios").click();
  await expect(reviewer.getByText(/Operador de prueba · baja/)).toBeVisible();
  await expect(reviewer.getByText(/Revisión · restaurar/)).toBeVisible();
  await inventoryFlow(admin, reader, management, (id) => {
    // Solo sobre el mandato sintético de esta prueba en Supabase local.
    expect(
      sql(`update negocio.mandatos set desde=privado.hoy()-2,
      hasta=privado.hoy()-1 where id='${id}' returning id`),
    ).toContain(id);
  });
  const secondApi = testApi();
  expect(
    (
      await secondApi.auth.signInWithPassword({
        email: secondEmail,
        password: secondPass,
      })
    ).error,
  ).toBeNull();
  await treasuryFlow(admin, reader, management, secondApi, destino);
  await reader.close();
  await reviewer.close();
  await button(p, "Cerrar sesión").click();
  await p.getByText("Olvidé mi contraseña").click();
  await p.getByLabel("Correo de recuperación").fill(mail);
  await button(p, "Enviar enlace").click();
  const second = password();
  await useLink(p, await mailLink(mail, "recovery"), second);
  await login(p, mail, second);
  const employee = createClient(url, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    db: { schema: "api" },
    auth: { persistSession: false },
  });
  const { data: session } = await employee.auth.signInWithPassword({
    email: mail,
    password: second,
  });
  expect(session.session).toBeTruthy();
  expect((await employee.rpc("equipo")).error?.code).toBe("42501");
  await admin.goto("/personas/equipo");
  await account.getByText("Editar permisos").click();
  await account.getByLabel("Crear y editar personas").uncheck();
  await account.getByText("Guardar permisos").click();
  await expect(admin.getByRole("status")).toHaveText("Permisos actualizados.");
  const denied = await employee.rpc("guardar_persona", {
    accion: "crear",
    clave_peticion: randomUUID(),
    datos: { tipo: "humana", nombre: "Sin permiso", roles: ["cliente"] },
  });
  expect(denied.error?.code).toBe("42501");
  await p.reload();
  await expect(p.getByText("+ Nueva persona")).toHaveCount(0);
  await account.getByText("Suspender acceso").click();
  await account.getByLabel("Motivo").fill("Fin de prueba");
  await account.getByText("Confirmar suspensión").click();
  await expect(admin.getByRole("status")).toContainText("Cuenta suspendida");
  expect(
    (await employee.rpc("listar_personas", { papelera: false, pagina: 0 }))
      .error?.code,
  ).toBe("42501");
  expect(
    sql(
      `select count(*) from auth.sessions where user_id='${session.user!.id}'`,
    ),
  ).toBe("0");
  await p.reload();
  await expect(p.getByText("Ficha sintética")).toHaveCount(0);
  expect(
    (
      await employee.auth.refreshSession({
        refresh_token: session.session!.refresh_token,
      })
    ).error,
  ).toBeTruthy();
  expect(
    (await employee.auth.signInWithPassword({ email: mail, password: second }))
      .error,
  ).toBeTruthy();
  await p.close();
});
