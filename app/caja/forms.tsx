import { randomUUID } from "node:crypto";
import type { ReactNode } from "react";
import type { Book } from "../../src/modules/treasury/application/contracts";
import { operate } from "./actions";

type Account = Book["cuentas"][number];
type Check = Book["cheques"][number];
type Movement = Book["movimientos"][number];
function Form({
  label,
  action,
  children,
  view = "libro",
  filter,
}: {
  label: string;
  action: string;
  children: ReactNode;
  view?: string;
  filter?: string;
}) {
  return (
    <details>
      <summary>{label}</summary>
      <form action={operate}>
        <input type="hidden" name="accion" value={action} />
        <input type="hidden" name="vista" value={view} />
        <input type="hidden" name="clave" value={randomUUID()} />
        {filter && <input type="hidden" name="filtro" value={filter} />}
        {children}
        <button>Confirmar {label.toLowerCase()}</button>
      </form>
    </details>
  );
}
function Reason() {
  return (
    <label>
      Motivo o comprobante
      <input name="motivo" required maxLength={300} />
    </label>
  );
}
function Amount() {
  return (
    <label>
      Importe en ARS
      <input
        name="importe"
        inputMode="decimal"
        placeholder="Ej. 12500,50"
        pattern="[0-9]{1,16}([.,][0-9]{1,2})?"
        required
      />
    </label>
  );
}
function Day({ today, min }: { today: string; min?: string }) {
  return (
    <label>
      Fecha
      <input
        type="date"
        name="fecha"
        defaultValue={today}
        min={min}
        max={today}
        required
      />
    </label>
  );
}
export function NewAccounts() {
  return (
    <>
      {(["caja", "banco"] as const).map((type) => (
        <Form
          key={type}
          label={type === "caja" ? "Nueva caja" : "Nueva cuenta bancaria"}
          action="cuenta"
        >
          <input type="hidden" name="tipo" value={type} />
          <label>
            Nombre de cuenta
            <input name="nombre" maxLength={100} required />
          </label>
          {type === "banco" && (
            <label>
              Banco
              <input name="banco" maxLength={100} required />
            </label>
          )}
          <label>
            Referencia (opcional)
            <input name="referencia" maxLength={120} />
          </label>
        </Form>
      ))}
    </>
  );
}
export function AccountState({
  account,
  trash,
}: {
  account: Account;
  trash: boolean;
}) {
  return (
    <Form
      label={trash ? "Restaurar cuenta" : "Dar de baja"}
      action={trash ? "restaurar" : "baja"}
      view={trash ? "papelera" : "libro"}
    >
      <input type="hidden" name="cuenta_id" value={account.id} />
      <input type="hidden" name="version" value={account.version} />
      <Reason />
    </Form>
  );
}
export function Entries({
  account,
  today,
}: {
  account: Account;
  today: string;
}) {
  return (
    <>
      {[
        ...(account.permite_apertura
          ? [["apertura", "Saldo de apertura"]]
          : []),
        ["ajuste", "Ajuste de caja"],
        ...(account.tipo === "banco"
          ? [["bancario", "Movimiento bancario"]]
          : []),
      ].map(([action, label]) => (
        <Form key={action} action={action} label={label} filter={account.id}>
          <input type="hidden" name="cuenta_id" value={account.id} />
          <Day today={today} />
          <label>
            Sentido
            <select name="sentido" defaultValue="" required>
              <option disabled value="">
                Elegir sentido
              </option>
              <option value="ingreso">Ingreso</option>
              <option value="egreso">Egreso</option>
            </select>
          </label>
          <Amount />
          <Reason />
        </Form>
      ))}
    </>
  );
}
export function Reverse({
  movement,
  today,
  filter,
}: {
  movement: Movement;
  today: string;
  filter?: string;
}) {
  return (
    <Form label="Revertir movimiento" action="revertir" filter={filter}>
      <input type="hidden" name="id" value={movement.id} />
      <Day today={today} min={movement.fecha} />
      <Reason />
    </Form>
  );
}
export function NewChecks({ data }: { data: Book }) {
  const banks = data.cuentas.filter((c) => c.tipo === "banco");
  return (
    <>
      {(["tercero", "propio"] as const).map((type) => {
        const own = type === "propio";
        if (own && !banks.length)
          return (
            <p key={type}>
              Para emitir cheques propios necesitás una cuenta bancaria activa.
            </p>
          );
        return (
          <Form
            key={type}
            label={own ? "Cheque propio" : "Cheque de tercero"}
            action={type}
            view="cheques"
          >
            <label>
              Número de cheque
              <input name="numero" required maxLength={40} />
            </label>
            {own ? (
              <>
                <label>
                  Cuenta emisora
                  <select name="cuenta_id" defaultValue="" required>
                    <option value="" disabled>
                      Elegir banco
                    </option>
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nombre} · {b.banco}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Beneficiario (opcional)
                  <input name="beneficiario" maxLength={120} />
                </label>
              </>
            ) : (
              <>
                <label>
                  Banco
                  <input name="banco" required maxLength={100} />
                </label>
                <label>
                  Librador
                  <input name="librador" required maxLength={120} />
                </label>
                <label>
                  Recibido de (opcional)
                  <input name="recibido_de" maxLength={120} />
                </label>
              </>
            )}
            <Amount />
            <label>
              Emisión (opcional)
              <input name="emision" type="date" max={data.hoy} />
            </label>
            <label>
              Vencimiento
              <input name="vencimiento" type="date" required />
            </label>
          </Form>
        );
      })}
    </>
  );
}
export function CheckActions({ check }: { check: Check }) {
  if (check.estado !== "cartera" && check.estado !== "emitido") return null;
  const own = check.tipo === "propio";
  return (
    <>
      {[
        [
          own ? "entregar" : "depositar",
          own ? "Registrar entrega" : "Registrar depósito",
        ],
        ["anular", "Anular cheque"],
      ].map(([action, label]) => (
        <Form key={action} label={label} action={action} view="cheques">
          <input type="hidden" name="id" value={check.id} />
          <input type="hidden" name="version" value={check.version} />
          <Reason />
        </Form>
      ))}
    </>
  );
}
