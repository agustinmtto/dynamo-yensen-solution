"use client";
import { useEffect, useState } from "react";
import { setPassword } from "./actions";
import s from "../people.module.css";
export default function Password() {
  const [params, set] = useState<URLSearchParams>();
  useEffect(() => {
    set(new URLSearchParams(window.location.hash.slice(1)));
  }, []);
  const type = params?.get("tipo"),
    token = params?.get("token");
  return (
    <main className={s.page}>
      <header>
        YENSEN · GESTIÓN
        <h1>{type === "invite" ? "Activar cuenta" : "Cambiar contraseña"}</h1>
      </header>
      <section>
        {!params ? (
          "Leyendo enlace…"
        ) : token && (type === "invite" || type === "recovery") ? (
          <form action={setPassword}>
            <input type="hidden" name="tipo" value={type} />
            <input type="hidden" name="token" value={token} />
            <label>
              Nueva contraseña
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                placeholder="Al menos 12 caracteres"
              />
            </label>
            <button>Guardar contraseña</button>
          </form>
        ) : (
          "Enlace incompleto. Pedí un nuevo correo."
        )}
      </section>
      <a href="/personas">Volver al ingreso</a>
    </main>
  );
}
