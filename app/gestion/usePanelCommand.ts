"use client";

import { createContext, useContext, useMemo } from "react";
import { moneyFields, type Item, type Store } from "../business";
import { cents, decimal } from "../ars";

export const PanelActor = createContext<string | undefined>(undefined);

export type CommandResult = Omit<Store,"rows"> & { row: Item; updates: Item[] };
type Attempt = { body: string; key: string; pending: boolean };

// Únicamente un UUID de correlación y una huella por pestaña.
// La solicitud, el documento y los valores del formulario viven en memoria.
const prefix = (actor: string) => "yensen.intento." + actor + ".";
async function slotFor(actor: string, body: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(body),
  );
  return (
    prefix(actor) +
    Array.from(new Uint8Array(digest), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("")
  );
}
async function confirmed(actor: string, key: string) {
  const response = await fetch("/api/panel", {
    headers: { "x-recibo": key, "x-actor": actor },
    cache: "no-store",
  });
  if (!response.ok) throw Error("No se pudo consultar el envío anterior.");
  const result = await response.json();
  if (typeof result.confirmed !== "boolean") throw Error("Recibo inválido.");
  return result.confirmed;
}
export async function pendingNotice(actor: string) {
  const slots = Object.keys(sessionStorage).filter((s) =>
    s.startsWith(prefix(actor)),
  );
  if (!slots.length) return "";
  for (const slot of slots) {
    const key = sessionStorage.getItem(slot);
    if (key && (await confirmed(actor, key)))
      return "Hay un envío anterior confirmado. Revisá el historial antes de repetirlo.";
  }
  return "Quedó un envío sin confirmar. Revisá el historial o reintentá con los mismos datos.";
}

export async function acknowledge(actor: string) {
  for (const slot of Object.keys(sessionStorage).filter((s) =>
    s.startsWith(prefix(actor)),
  )) {
    const key = sessionStorage.getItem(slot);
    if (
      key &&
      (await confirmed(actor, key)) &&
      sessionStorage.getItem(slot) === key
    )
      sessionStorage.removeItem(slot);
  }
}

export function usePanelCommand(operator?: string) {
  const context = useContext(PanelActor);
  const actor = operator ?? context;
  return useMemo(() => panelCommand(actor), [actor]);
}

export function panelCommand(actor?: string) {
  let attempt: Attempt | null = null;
  return async (input: object): Promise<CommandResult> => {
    if (!actor) throw Error("Volvé a abrir Gestión.");
    const body = JSON.stringify(input, (name, value) =>
      moneyFields.includes(name) && typeof value === "number"
        ? decimal(cents(value))
        : value,
    );
    if (attempt?.pending) throw Error("El envío sigue en curso.");
    if (attempt && attempt.body !== body)
      throw Error(
        "El envío anterior quedó sin confirmar. Revisá el historial antes de iniciar otra operación.",
      );
    const retry = attempt !== null;
    const current = attempt ?? {
      body,
      key: crypto.randomUUID(),
      pending: false,
    };
    current.pending = true;
    attempt = current;
    let slot: string;
    try {
      slot = await slotFor(actor, body);
      const previous = sessionStorage.getItem(slot);
      if (previous) {
        current.key = previous;
        const committed = await confirmed(actor, previous);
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
          attempt = null;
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
          "x-actor": actor,
        },
        body,
      });
      const result = await response.json();
      if (response.status >= 500) throw Error();
      sessionStorage.removeItem(slot);
      attempt = null;
      if (!response.ok) throw Error(result.error || "No se pudo guardar.");
      return result;
    } catch (error) {
      if (attempt)
        throw Error(
          "No se recibió confirmación. Reintentá sin cambiar los datos o revisá el historial.",
        );
      throw error;
    } finally {
      current.pending = false;
    }
  };
}
