"use client";
import { useState } from "react";
import type { Directory } from "../../src/modules/commerce/application/contracts";
type Options = Pick<Directory, "cuentas" | "cheques">;
export function Payment({
  options,
  line,
  incoming,
  customer = false,
}: {
  options: Options;
  line?: number;
  incoming: boolean;
  customer?: boolean;
}) {
  const [medium, setMedium] = useState("efectivo");
  const [direct, setDirect] = useState(false);
  const field = (name: string) =>
    line === undefined ? name : line + "." + name;
  return (
    <>
      <label>
        Importe en ARS
        <input name={field("importe")} inputMode="decimal" required />
      </label>
      <label>
        Medio
        <select
          name={field("medio")}
          value={medium}
          onChange={(e) => setMedium(e.target.value)}
        >
          <option value="efectivo">Efectivo</option>
          <option value="transferencia">Transferencia</option>
          <option value="cheque">Cheque</option>
          {line !== undefined && <option value="permuta">Permuta</option>}
        </select>
      </label>
      {customer && (
        <label>
          Recibe
          <select
            name={field("destino")}
            onChange={(e) => setDirect(e.target.value === "titular")}
          >
            <option value="yensen">Yensen</option>
            <option value="titular">Titular del mandato</option>
          </select>
        </label>
      )}
      {customer && !direct && (
        <label>
          Imputación
          <select name={field("imputacion")}>
            <option value="automatica">Automática</option>
            <option value="comision">Comisión</option>
            <option value="titular">Fondos del titular</option>
          </select>
        </label>
      )}
      {medium === "permuta" ? (
        <>
          <label>
            Marca
            <input required name={field("marca")} />
          </label>
          <label>
            Modelo
            <input required name={field("modelo")} />
          </label>
          <label>
            Patente
            <input required name={field("patente")} />
          </label>
        </>
      ) : direct ? (
        <label>
          Referencia
          <input required={medium === "cheque"} name={field("referencia")} />
        </label>
      ) : medium === "cheque" ? (
        <label>
          Cheque registrado en Caja
          <select required name={field("cheque_id")} defaultValue="">
            <option value="">Elegí un cheque</option>
            {options.cheques
              .filter((c) => c.tipo === (incoming ? "tercero" : "propio"))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
          </select>
        </label>
      ) : (
        <label>
          Cuenta
          <select required name={field("cuenta_id")} defaultValue="">
            <option value="">Elegí una cuenta</option>
            {options.cuentas
              .filter(
                (c) => c.tipo === (medium === "efectivo" ? "caja" : "banco"),
              )
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
          </select>
        </label>
      )}
    </>
  );
}
export function Advances({ options }: { options: Options }) {
  const [lines, setLines] = useState<number[]>([]);
  return (
    <div style={{ gridColumn: "1/-1" }}>
      {lines.map((line, index) => (
        <fieldset key={line}>
          <legend>Anticipo {index + 1}</legend>
          <input type="hidden" name="linea" value={line} />
          <Payment options={options} line={line} incoming customer />
          <button
            type="button"
            onClick={() => setLines(lines.filter((l) => l !== line))}
          >
            Quitar
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        disabled={lines.length >= 20}
        onClick={() => setLines([...lines, (lines.at(-1) ?? 0) + 1])}
      >
        Agregar anticipo
      </button>
    </div>
  );
}
