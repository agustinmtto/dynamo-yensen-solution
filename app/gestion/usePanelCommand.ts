"use client";

import { useRef } from "react";
import type { Item } from "../business";

type CommandResult = { row: Item; updates: Item[] };
type Attempt = { body: string; key: string; pending: boolean };

// Únicamente un UUID de correlación y una huella por pestaña.
// La solicitud, el documento y los valores del formulario viven en memoria.
const prefix = "yensen.intento.";
async function slotFor(body: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(body),
  );
  return (
    prefix +
    Array.from(new Uint8Array(digest), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("")
  );
}
async function confirmed(key: string) {
  const response = await fetch("/api/panel", {
    headers: { "x-recibo": key },
    cache: "no-store",
  });
  if (!response.ok) throw Error("No se pudo consultar el envío anterior.");
  const result = await response.json();
  if (typeof result.confirmed !== "boolean") throw Error("Recibo inválido.");
  return result.confirmed;
}
export async function pendingNotice() {
  const slots = Object.keys(sessionStorage).filter((s) => s.startsWith(prefix));
  if (!slots.length) return "";
  for (const slot of slots) {
    const key = sessionStorage.getItem(slot);
    if (key && (await confirmed(key)))
      return "Hay un envío anterior confirmado. Revisá el historial antes de repetirlo.";
  }
  return "Quedó un envío sin confirmar. Revisá el historial o reintentá con los mismos datos.";
}

export function usePanelCommand() {
  const attempt = useRef<Attempt | null>(null);
  return async (input: object): Promise<CommandResult> => {
    const body = JSON.stringify(input);
    if (attempt.current?.pending) throw Error("El envío sigue en curso.");
    if (attempt.current && attempt.current.body !== body)
      throw Error(
        "El envío anterior quedó sin confirmar. Revisá el historial antes de iniciar otra operación.",
      );
    const retry = attempt.current !== null;
    const current = attempt.current ?? {
      body,
      key: crypto.randomUUID(),
      pending: false,
    };
    current.pending = true;
    attempt.current = current;
    let slot: string;
    try {
      slot = await slotFor(body);
      const previous = sessionStorage.getItem(slot);
      if (previous) {
        current.key = previous;
        const committed = await confirmed(previous);
        // Tras reabrir, impedir una segunda escritura. En el editor original
        // los pagos se reenvían con la misma clave para recuperar la fila.
        if (
          committed &&
          (!retry ||
            !(
              "kind" in input &&
              input.kind === "gastos" &&
              "id" in input &&
              input.id
            ))
        ) {
          sessionStorage.removeItem(slot);
          attempt.current = null;
          throw Error(
            "El envío anterior ya se registró. Actualizá el panel para ver el resultado.",
          );
        }
      }
      sessionStorage.setItem(slot, current.key);
      const response = await fetch("/api/panel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-peticion": current.key,
        },
        body,
      });
      const result = await response.json();
      if (response.status >= 500) throw Error();
      sessionStorage.removeItem(slot);
      attempt.current = null;
      if (!response.ok) throw Error(result.error || "No se pudo guardar.");
      return result;
    } catch (error) {
      if (attempt.current)
        throw Error(
          "No se recibió confirmación. Reintentá sin cambiar los datos o revisá el historial.",
        );
      throw error;
    } finally {
      current.pending = false;
    }
  };
}
