import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { login, confirmPanel } from "./gestion-ui";

import { localUrl as url, localContainer, inbox } from "./local";
const sql = (query: string) =>
  execFileSync(
    "docker",
    [
      "exec",
      localContainer,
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
async function mailLink(email: string, type: string) {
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

test("Accesos, clientes en Gestión, recuperación y cierre de sesiones", async ({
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
  const stock = await management.rpc("operar_stock", {
    accion: "ingresar", clave_peticion: randomUUID(),
    datos: {
      tipo: "propio", marca: "Ford", modelo: "Permisos", fecha_ingreso: "2024-01-01",
      costo_ingreso: "4321.99", chasis: "PRUEBA001",
    },
  });
  expect(stock.error).toBeNull();
  const { page: reader } = await operator("Lectura", [
    "personas.ver",
    "stock.ver",
  ]);
  await login(admin, email, pass);
  await admin.goto("/personas/equipo");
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
  await p.goto("/gestion#clientes");
  await button(p, "Nuevo cliente").click();
  const dialog = p.getByRole("dialog");
  const save = dialog.getByRole("button", {
    name: "Guardar cambios",
    exact: true,
  });
  await dialog.locator('[name="name"]').fill("Ficha sintética");
  const { row } = await confirmPanel(p, save);
  await p.getByPlaceholder("Buscar en esta sección").fill("#" + row.id);
  await p.locator("button.record-entry").click();
  await dialog.locator('[name="city"]').fill("Rosario");
  await confirmPanel(p, save);
  await reader.goto("/gestion#clientes");
  await reader.reload();
  await expect(
    reader
      .locator("button.record-entry")
      .filter({ hasText: "Ficha sintética" }),
  ).toContainText("Rosario");
  await expect(button(reader, "Nuevo cliente")).toHaveCount(0);
  await reader.goto("/gestion#vehiculos");
  await reader.getByPlaceholder("Buscar en esta sección").fill("#" + stock.data.id);
  await expect(reader.locator(".vehicleRow .reserveIcon")).toBeDisabled();
  await expect(reader.locator(".vehicleRow .sellIcon")).toBeDisabled();
  await expect(button(reader, "Nuevo vehículo")).toHaveCount(0);
  const listing = await reader.request.get("/api/panel?list=vehiculos&page=0");
  expect(listing.status()).toBe(200);
  const { items } = await listing.json();
  expect(items).toHaveLength(1);
  expect(items[0].id).toBe(stock.data.id);
  expect(items[0].v.opening ?? null).toBeNull();
  expect(items[0].v.chassis ?? null).toBeNull();
  const reserve = await reader.request.post("/api/panel", {
    headers: { "x-peticion": randomUUID() },
    data: { action: "reserve", id: stock.data.id, rev: 1, release: false },
  });
  expect(reserve.status()).toBe(403);
  expect(sql("select count(*) from negocio.reservas")).toBe("0");
  await reader.locator(".vehicleRow .record-entry").click();
  await expect(button(reader, "Guardar cambios")).toHaveCount(0);
  await reader.keyboard.press("Escape");
  await reader.goto("/gestion#cuentas");
  await expect(
    reader.getByText("Sin permiso para consultar caja y bancos."),
  ).toBeVisible();
  await expect(button(reader, "Registrar saldo inicial")).toHaveCount(0);
  await reader.goto("/personas/equipo");
  await expect(
    reader.getByText(/Necesitás una sesión con permiso/),
  ).toBeVisible();
  await reader.close();
  await confirmPanel(p, button(p, "Salir"));
  await p.goto("/personas/clave");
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
  for (const [rpc, accion] of [
    ["operar_stock", "reservar"],
    ["operar_caja", "apertura"],
    ["operar_comercio", "conciliar"],
  ]) {
    const result = await employee.rpc(rpc, {
      accion, clave_peticion: randomUUID(), datos: { id: stock.data.id, version: 1 },
    });
    expect(result.error?.code, accion).toBe("42501");
  }
  expect((await employee.rpc("acuerdo_panel", {
    clave: randomUUID(), datos: { mandato_id: randomUUID(), version: 1 },
  })).error?.code).toBe("42501");
  // Abrir con permiso y conservar el formulario mientras se revoca.
  await p.goto("/gestion#clientes");
  await button(p, "Nuevo cliente").click();
  await dialog.locator('[name="name"]').fill("Sin permiso");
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
  await confirmPanel(p, save, 403);
  await expect(dialog.getByRole("alert")).toContainText("Sin permiso");
  await p.reload();
  await expect(p.locator(".sideNav")).toBeVisible();
  await expect(button(p, "Nuevo cliente")).toHaveCount(0);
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
  await expect(button(p, "Ingresar")).toBeVisible();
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
