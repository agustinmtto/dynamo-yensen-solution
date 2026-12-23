"use client";
import { useEffect, useState } from "react";
import { Modal } from "../shared";
import { usePanelCommand, type CommandResult } from "./usePanelCommand";

type Person = {
  id: string;
  nombre: string;
  documento_fiscal: string | null;
  version: number;
  roles: string[];
  delete_reason: string | null;
};

export function People({
  actor,
  canTrash,
  canDelete,
  canRestore,
  close,
  persist,
}: {
  actor: string;
  canTrash: boolean;
  canDelete: boolean;
  canRestore: boolean;
  close: () => void;
  persist: (result: CommandResult) => void;
}) {
  const submit = usePanelCommand(actor);
  const [trash, setTrash] = useState(false);
  const [page, setPage] = useState(0);
  const [people, setPeople] = useState<Person[]>([]);
  const [selected, select] = useState<Person | null>(null);
  const [reason, setReason] = useState("");
  const [error, fail] = useState("");
  const [loading, wait] = useState(true);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    wait(true);
    setPeople([]);
    fail("");
    fetch(
      "/api/panel?people=" + (trash ? "trash" : "active") + "&page=" + page,
      { headers: { "x-actor": actor }, cache: "no-store" },
    )
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw Error(data.error);
        if (active) setPeople(data.filas);
      })
      .catch((e) => {
        if (active) fail(e.message);
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [actor, trash, page, revision]);
  return (
    <Modal title={trash ? "Papelera de personas" : "Personas"} close={close}>
      <div className="pad">
        {canTrash && (
          <button
            className="back"
            disabled={loading}
            onClick={() => {
              setTrash(!trash);
              setPage(0);
              select(null);
            }}
          >
            {trash ? "Ver personas activas" : "Ver papelera"}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {loading ? (
          <p>Cargando personas…</p>
        ) : (
          <>
            {!people.length && <p>No hay personas en este listado.</p>}
            {people.slice(0, 20).map((person) => (
              <div key={person.id} className="relation">
                <span>
                  {person.nombre}
                  <small>
                    {[
                      person.documento_fiscal,
                      ...person.roles,
                      person.delete_reason,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                {(trash ? canRestore : canDelete) && (
                  <button
                    className="back"
                    onClick={() => {
                      select(person);
                      setReason("");
                    }}
                  >
                    {trash ? "Restaurar" : "Dar de baja"}
                  </button>
                )}
              </div>
            ))}
            <div className="actions">
              <button disabled={page === 0} onClick={() => setPage(page - 1)}>
                Anterior
              </button>
              <button
                disabled={people.length <= 20}
                onClick={() => setPage(page + 1)}
              >
                Siguiente
              </button>
            </div>
          </>
        )}
        {selected && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              wait(true);
              fail("");
              try {
                const result = await submit({
                  action: trash ? "restorePerson" : "deletePerson",
                  id: selected.id,
                  rev: selected.version,
                  v: { reason },
                });
                persist(result);
                select(null);
                refresh((n) => n + 1);
              } catch (e) {
                fail(e instanceof Error ? e.message : "No se pudo guardar.");
              } finally {
                wait(false);
              }
            }}
          >
            <h3>
              {trash ? "Restaurar" : "Dar de baja"} {selected.nombre}
            </h3>
            <label>
              Motivo
              <input
                required
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className="actions">
              <button type="submit" disabled={loading}>
                Confirmar
              </button>
              <button type="button" onClick={() => select(null)}>
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
