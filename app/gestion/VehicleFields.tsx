import type { Dispatch, SetStateAction } from "react";
import { ChevronRight } from "lucide-react";
import { Gallery } from "../shared";
import {
  requiredFields,
  formatMoneyInput,
  mandateFields,
  moneyFields,
  dates,
  label,
  options,
  type Item,
  type Fields,
} from "../business";
import { publicCar } from "./editorShared";
export function EntryType({
  r,
  canManageMandates,
  draft,
  setDraft,
}: {
  r: Item;
  canManageMandates: boolean;
  draft: Fields;
  setDraft: Dispatch<SetStateAction<Fields>>;
}) {
  return (
    <>
      {" "}
      {r.kind === "vehiculos" && (
        <fieldset className="entrySwitch">
          <legend>Tipo de ingreso *</legend>
          <div className="switchButtons">
            {["Propio", "Mandato de venta"].map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={draft.entryType === o}
                className={draft.entryType === o ? "selected" : ""}
                disabled={!!r.id || (o === "Mandato de venta" && !canManageMandates)}
                onClick={() => setDraft((d) => ({ ...d, entryType: o }))}
              >
                {o}
              </button>
            ))}
          </div>
          {r.id && (
            <small>
              Tipo y costo de ingreso quedan registrados en el alta. Si hay un
              error, revisalo con administración antes de operar.
            </small>
          )}
          <input type="hidden" name="entryType" value={draft.entryType || ""} />
        </fieldset>
      )}
    </>
  );
}
export function VehiclePhotos({
  r,
  canUpload,
  photoRequired,
  activeMandate,
  open,
}: {
  r: Item;
  canUpload: boolean;
  photoRequired: boolean;
  activeMandate?: Item;
  open: (item: Item) => void;
}) {
  return (
    <>
      {" "}
      {r.kind === "vehiculos" && Number(r.v.photoCount) > 0 && (
        <p>
          Fotos guardadas en Publicaciones: {r.v.photoCount}.
          {!r.v.photo && " La portada se verá cuando el anuncio esté visible."}
        </p>
      )}
      {r.kind === "vehiculos" &&
        (r.id && publicCar(r).photo ? (
          <Gallery car={publicCar(r)} />
        ) : canUpload && (
          <label>
            <span className="fieldHead">
              {Number(r.v.photoCount) > 0
                ? "Agregar otra foto"
                : "Foto de publicación"}{" "}
              {photoRequired && <span className="requiredMark">*</span>}
            </span>
            <input
              required={photoRequired}
              type="file"
              name="photo"
              accept="image/png,image/jpeg,image/webp"
            />
          </label>
        ))}
      {r.kind === "vehiculos" && activeMandate && (
        <p className="caution">
          Mandato {activeMandate.v.status === "Vencido" ? "vencido" : "activo"}.{" "}
          <button
            type="button"
            className="back"
            onClick={() => open(activeMandate)}
          >
            Consultar mandato <ChevronRight size={15} />
          </button>
        </p>
      )}
    </>
  );
}
export function MandateFields({
  r,
  draft,
  inlineMandate,
  confirmed,
  canRead,
}: {
  r: Item;
  draft: Fields;
  inlineMandate: boolean;
  confirmed: boolean;
  canRead: boolean;
}) {
  return (
    <>
      {" "}
      {inlineMandate && (
        <section className="mandateBlock">
          <h3>Datos del mandato de venta</h3>
          <p>Al guardar se crea el encargo vinculado al vehículo.</p>
          <div className="split fields">
            {mandateFields.map((f) => {
              const optionsList = options("mandatos", f);
              const required = requiredFields("mandatos", {}).includes(f);
              return (
                <label
                  key={f}
                  className={["name", "agreement"].includes(f) ? "full" : ""}
                >
                  <span className="fieldHead">
                    {label("mandatos", f)}{" "}
                    {required && <span className="requiredMark">*</span>}
                  </span>
                  {optionsList ? (
                    <select
                      name={"mandate_" + f}
                      required={required}
                      defaultValue=""
                    >
                      <option value="" disabled>
                        Seleccionar
                      </option>
                      {optionsList.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      name={"mandate_" + f}
                      required={required}
                      placeholder={f === "tax" ? "11 dígitos" : undefined}
                      inputMode={
                        moneyFields.includes(f) ? "decimal" : undefined
                      }
                      type={dates.includes(f) ? "date" : "text"}
                      onChange={
                        moneyFields.includes(f)
                          ? (e) => {
                              e.target.value = formatMoneyInput(e.target.value);
                            }
                          : undefined
                      }
                    />
                  )}
                </label>
              );
            })}
          </div>
        </section>
      )}
      {r.id &&
        r.kind === "vehiculos" &&
        draft.state === "Fuera de stock" &&
        r.v.state !== draft.state && (
          <label>
            Motivo del retiro *
            <input required name="withdrawalReason" maxLength={300} />
            <small>
              El retiro cierra el ingreso y el mandato si corresponde.
            </small>
          </label>
        )}
      {r.id && r.kind === "mandatos" && (
        <p>
          Los cambios de condiciones quedan en el historial. Para corregir los datos de identidad del titular, revisá Personas.
        </p>
      )}
      {(inlineMandate || r.kind === "mandatos") && canRead && (
        <label>
          Copia del acuerdo (PDF, opcional)
          {!confirmed && (
            <input type="file" name="agreementFile" accept="application/pdf" />
          )}
          {typeof r.v.agreementFile === "string" && (
            <a href={r.v.agreementFile} download="Acuerdo Yensen.pdf">
              Descargar acuerdo guardado
            </a>
          )}
        </label>
      )}
    </>
  );
}
