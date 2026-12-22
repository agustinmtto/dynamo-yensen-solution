"use client";

import { useRef } from "react";
import type { Item } from "../business";

type CommandResult = { row: Item; updates: Item[] };
type Attempt = { body: string; key: string; pending: boolean };

// La clave pertenece al envío del formulario, no a cada intento de transporte.
// No guardar importes, documentos ni claves en almacenamiento del navegador.
export function usePanelCommand() {
  const attempt = useRef<Attempt | null>(null);
  return async (input: object): Promise<CommandResult> => {
    const body = JSON.stringify(input);
    if (attempt.current?.pending) throw Error("El envío sigue en curso.");
    if (attempt.current && attempt.current.body !== body)
      throw Error(
        "El envío anterior quedó sin confirmar. Revisá el historial antes de iniciar otra operación.",
      );
    const current = attempt.current ?? {
      body,
      key: crypto.randomUUID(),
      pending: false,
    };
    current.pending = true;
    attempt.current = current;
    try {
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
