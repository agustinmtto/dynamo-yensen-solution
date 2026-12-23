"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { recover, setPassword } from "./actions";
import s from "../people.module.css";
const messages: Record<string, string> = {
  correo:
    "Si la cuenta existe, recibirás un correo con un enlace de recuperación.",
  clave: "Contraseña guardada. Ingresá con tu nueva contraseña.",
  enlace:
    "El enlace venció o no se pudo guardar la contraseña. Solicitá otro correo.",
};

export default function Password() {
  return (
    <Suspense>
      <PasswordForm />
    </Suspense>
  );
}

function PasswordForm() {
  const status = useSearchParams().get("estado");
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
      {status && Object.hasOwn(messages, status) && (
        <section role="status">{messages[status]}</section>
      )}
      <section>
        {!params ? (
          "Leyendo enlace…"
        ) : !status && token && (type === "invite" || type === "recovery") ? (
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
          <form action={recover}>
            <label>
              Correo de recuperación
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <button>Enviar enlace</button>
          </form>
        )}
      </section>
      <a href="/gestion">Volver al ingreso</a>
    </main>
  );
}
