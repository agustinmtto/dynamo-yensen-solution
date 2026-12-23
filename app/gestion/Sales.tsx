"use client";

import { cents, decimal, installmentGroups } from "../ars";
import { usePanelCommand } from "./usePanelCommand";
import { useState } from "react";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { Modal } from "../shared";
import { day, dateLabel } from "../model";
import { commissionSplit, saleSettlement } from "../finance";
import {
  amountLabel,
  financingTotals,
  type InterestMode,
  moneyInputValue,
  balance,
  choices,
  formatMoneyInput,
  readMoney,
  title,
  stockCanOperate,
  byId,
  type Item,
  type PanelAccount,
  type Fields,
} from "../business";

type PaymentDraft = {
  method: string;
  amount: string;
  reference: string;
  checkNumber: string;
  issuer: string;
  due: string;
  brand: string;
  model: string;
  plate: string;
  bank: string;
  account: string;
  destination: string;
  allocation: string;
};
const blankPayment = (): PaymentDraft => ({
  method: "Efectivo",
  amount: "",
  reference: "",
  checkNumber: "",
  issuer: "",
  due: "",
  brand: "",
  model: "",
  plate: "",
  bank: "",
  account: "",
  destination: "Yensen",
  allocation: "Automática",
});
const money = (value: string) =>
  cents(readMoney(value)) || 0;
type Props = {
  accounts: PanelAccount[];
  rows: Item[];
  initialCar?: string;
  close: () => void;
  complete: (updates: Item[]) => void;
};
export function SaleWizard({
  accounts,
  rows,
  close,
  complete,
  initialCar,
}: Props) {
  const [step, setStep] = useState(0),
    [car, setCar] = useState(initialCar || ""),
    [client, setClient] = useState(""),
    [customer, setCustomer] = useState<Fields>({}),
    [newCustomer, setNewCustomer] = useState(false),
    [date, setDate] = useState(day()),
    [price, setPrice] = useState(
      moneyInputValue(
        rows.find(
          (x) =>
            x.kind === "mandatos" &&
            x.v.car === initialCar &&
            x.v.status === "Activo",
        )?.v.agreedPrice ?? rows.find((x) => x.id === initialCar)?.v.price,
      ),
    ),
    [interestMode, setInterestMode] = useState<InterestMode>("Sin interés"),
    [interestValue, setInterestValue] = useState(""),
    [payments, setPayments] = useState<PaymentDraft[]>([]),
    [installments, setInstallments] = useState(""),
    [firstDue, setFirstDue] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const index = byId(rows),
    vehicle = index.get(car),
    customerName = newCustomer
      ? String(customer.name || "")
      : String(index.get(client)?.v.name || "");
  const mandate = rows.find(
    (x) => x.kind === "mandatos" && x.v.car === car && x.v.status === "Activo",
  );
  const cash = accounts.filter((a) => a.tipo === "caja");
  const defaultCash = cash.length === 1 ? cash[0].id : "";
  const eligible = rows.filter(stockCanOperate);
  const paid = payments.reduce((n, p) => n + money(p.amount), 0),
    totals = financingTotals(
      money(price),
      paid,
      interestMode,
      money(interestValue) / 100,
    ),
    { principal, interest, final, financed } = totals;
  const schedule = installmentGroups(financed, Number(installments))
    .map(group => group.count + (group.count === 1 ? " cuota de " : " cuotas de ") +
      amountLabel(group.cents / 100, "$"))
    .join(" y ");
  const commission = mandate
    ? commissionSplit(
        money(price) / 100,
        final / 100,
        mandate.v.commissionType,
        mandate.v.commission,
      )
    : undefined;
  const direct = payments
    .filter((x) => x.destination === "Titular")
    .reduce((t, x) => t + money(x.amount), 0);
  const mandateInfo =
    mandate && commission ? (
      <div className="interestSummary">
        <div>
          <span>Precio pactado con el titular</span>
          <b>{amountLabel(mandate.v.agreedPrice, "$")}</b>
        </div>
        <div>
          <span>
            Comisión acordada{" "}
            {mandate.v.commissionType === "Porcentaje"
              ? mandate.v.commission + "%"
              : ""}
          </span>
          <b>{amountLabel(commission.commission, "$")}</b>
        </div>
        <div>
          <span>Importe del titular</span>
          <b>{amountLabel(commission.owner, "$")}</b>
        </div>
        <div>
          <span>Ingreso propio de Yensen</span>
          <b>{amountLabel(commission.commission, "$")}</b>
        </div>
      </div>
    ) : null;
  function modify(i: number, key: keyof PaymentDraft, value: string) {
    setPayments((a) =>
      a.map((p, j) =>
        j === i
          ? {
              ...p,
              [key]: value,
              ...(key === "method"
                ? {
                    account: value === "Efectivo" ? defaultCash : "",
                    ...(mandate && value === "Vehículo recibido"
                      ? { destination: "Titular" }
                      : {}),
                  }
                : {}),
            }
          : p,
      ),
    );
  }
  function advance() {
    setError("");
    if (step === 0) {
      if (date > day()) return setError("La fecha de venta no puede ser futura.");
      if (vehicle?.v.date && date < String(vehicle.v.date)) return setError("La venta no puede ser anterior al ingreso del vehículo.");
      if (
        !vehicle ||
        !date ||
        money(price) <= 0 ||
        (!newCustomer && !client) ||
        (newCustomer &&
          (!String(customer.name || "").trim() ||
            !String(customer.phone || "").trim()))
      )
        return setError("Completá los datos de la operación.");
      if (!vehicle.v.entryType)
        return setError(
          "Completá el tipo de ingreso del vehículo desde Vehículos.",
        );
    }
    if (step === 1) {
      if (
        payments.some(
          (p) =>
            money(p.amount) <= 0 ||
            (p.method === "Cheque" &&
              (!p.checkNumber || (p.destination !== "Titular" && (!p.due || !p.bank)))) ||
            (["Transferencia", "Efectivo"].includes(p.method) &&
              p.destination !== "Titular" &&
              !p.account) ||
            (p.method === "Vehículo recibido" &&
              (!p.brand || !p.model || !p.plate)),
        )
      )
        return setError("Completá cada medio de pago.");
      if (mandate && commission && direct > Math.round(commission.owner * 100))
        return setError(
          "Separá los pagos al titular de la comisión de Yensen.",
        );
      if (cents(final / 100) !== final || !Number.isSafeInteger(principal))
        return setError("Importe fuera de rango.");
      if (principal < 0) return setError("Los pagos superan el precio final.");
      if (
        principal > 0 &&
        interestMode !== "Sin interés" &&
        (!interestValue.trim() || !Number.isFinite(readMoney(interestValue)))
      )
        return setError("Indicá el interés de la financiación.");
      if (
        financed > 0 &&
        (!Number.isInteger(Number(installments)) ||
          Number(installments) < 1 ||
          Number(installments) > 120 ||
          !firstDue ||
          firstDue < date)
      )
        return setError(
          "El saldo pendiente necesita un plan con cantidad de cuotas y primer vencimiento.",
        );
      if (financed > 0 && !schedule)
        return setError("Cada cuota debe ser de al menos $ 0,01. Reducí la cantidad de cuotas.");
    }
    setStep(step + 1);
  }
  const submitCommand = usePanelCommand();
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const data = await submitCommand({
        action: "sale",
        rev: vehicle?.rev,
        car,
        client: newCustomer ? undefined : client,
        customer: newCustomer ? customer : undefined,
        date,
        price: decimal(money(price)),
        payments: payments.map((p) => ({
          ...p,
          amount: decimal(money(p.amount)),
        })),
        installments: Number(installments),
        firstDue,
        interestMode: principal > 0 ? interestMode : "Sin interés",
        interestValue: decimal(
          principal > 0 && interestMode !== "Sin interés"
            ? money(interestValue)
            : 0,
        ),
      });
      complete(data.updates);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal wide title="Registrar venta" close={busy ? () => {} : close}>
      <div className="pad saleWizard">
        <div className="wizardSteps">
          {["Operación", "Forma de pago", "Confirmar"].map((x, i) => (
            <span
              key={x}
              className={i === step ? "active" : i < step ? "complete" : ""}
            >
              {i + 1} · {x}
            </span>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (step < 2) advance();
            else void submit();
          }}
        >
          <div className="wizardBody">
            {step === 0 && (
              <>
                <label>
                  Vehículo *
                  <select
                    required
                    disabled={!!initialCar}
                    value={car}
                    onChange={(e) => {
                      setCar(e.target.value);
                      const v = index.get(e.target.value);
                      const m = rows.find(
                        (x) =>
                          x.kind === "mandatos" &&
                          x.v.car === e.target.value &&
                          x.v.status === "Activo",
                      );
                      setPrice(moneyInputValue(m?.v.agreedPrice ?? v?.v.price));
                    }}
                  >
                    <option disabled value="">
                      Seleccionar vehículo
                    </option>
                    {eligible.map((x) => (
                      <option key={x.id} value={x.id}>
                        {title(x, index)} ·{" "}
                        {x.v.entryType || "Ingreso pendiente"}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Cliente *
                  <select
                    required={!newCustomer}
                    disabled={newCustomer}
                    value={client}
                    onChange={(e) => setClient(e.target.value)}
                  >
                    <option value="">Seleccionar cliente</option>
                    {rows
                      .filter((r) => r.kind === "clientes")
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {title(x, index)}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="inlineAdd"
                  onClick={() => setNewCustomer(!newCustomer)}
                >
                  {newCustomer ? "Elegir cliente existente" : "Nuevo cliente"}
                </button>
                {newCustomer && (
                  <div className="split">
                    {["name", "phone", "city", "tax"].map((k, i) => (
                      <label key={k}>
                        {
                          ["Nombre *", "Teléfono *", "Localidad", "CUIL/CUIT"][
                            i
                          ]
                        }
                        <input
                          required={i < 2}
                          value={customer[k] || ""}
                          onChange={(e) =>
                            setCustomer((p) => ({ ...p, [k]: e.target.value }))
                          }
                        />
                      </label>
                    ))}
                  </div>
                )}
                {mandate && (
                  <div className="interestSummary">
                    <div><span>Precio público{vehicle?.v.publicationStatus && vehicle.v.publicationStatus !== "publicado" ? " (sin publicar)" : ""}</span><b>{vehicle?.v.price != null ? amountLabel(vehicle.v.price, "ARS") : "Sin publicar"}</b></div>
                    <div><span>Precio acordado</span><b>{amountLabel(mandate.v.agreedPrice, "ARS")}</b></div>
                  </div>
                )}
                <div className="split">
                  <label>
                    Fecha de venta *
                    <input
                      type="date"
                      min={String(vehicle?.v.date ?? "")}
                      max={day()}
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </label>
                  <label>
                    Precio base (ARS) *
                    <input
                      required
                      inputMode="decimal"
                      placeholder="Sin precio definido"
                      value={price}
                      onChange={(e) =>
                        setPrice(formatMoneyInput(e.target.value))
                      }
                    />
                  </label>
                </div>
              </>
            )}
            {step === 1 && (
              <>
                {mandateInfo}
                {mandate && (
                  <p>
                    Indicá quién recibe cada pago. Si Yensen cobra fondos del
                    titular, quedarán pendientes de liquidación.
                  </p>
                )}
                <div className="saleTotals">
                  <div>
                    <small>Precio base</small>
                    <strong>{amountLabel(money(price) / 100, "$")}</strong>
                  </div>
                  <div>
                    <small>Pagos</small>
                    <strong>{amountLabel(paid / 100, "$")}</strong>
                  </div>
                  <div>
                    <small>
                      {principal < 0 ? "Exceso" : "Saldo a financiar"}
                    </small>
                    <strong>
                      {amountLabel(Math.abs(financed) / 100, "$")}
                    </strong>
                  </div>
                </div>
                {payments.map((p, i) => (
                  <section className="paymentCard" key={i}>
                    <div className="boxHead">
                      <b>Medio de pago {i + 1}</b>
                      <button
                        type="button"
                        aria-label="Quitar pago"
                        onClick={() =>
                          setPayments((a) => a.filter((_, j) => i !== j))
                        }
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                    <div className="split">
                      <label>
                        Medio *
                        <select
                          value={p.method}
                          onChange={(e) => modify(i, "method", e.target.value)}
                        >
                          {[
                            "Efectivo",
                            "Transferencia",
                            "Cheque",
                            "Vehículo recibido",
                          ].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Importe (ARS) *
                        <input
                          required
                          inputMode="decimal"
                          value={p.amount}
                          onChange={(e) =>
                            modify(
                              i,
                              "amount",
                              formatMoneyInput(e.target.value),
                            )
                          }
                        />
                      </label>
                    </div>
                    {mandate && (
                      <label>
                        Recibe el pago
                        <select
                          value={p.destination}
                          onChange={(e) =>
                            modify(i, "destination", e.target.value)
                          }
                        >
                          <option>Yensen</option>
                          <option>Titular</option>
                        </select>
                      </label>
                    )}
                    {mandate && p.destination === "Yensen" && (
                      <label>
                        Imputación en Yensen
                        <select
                          value={p.allocation}
                          onChange={(e) =>
                            modify(i, "allocation", e.target.value)
                          }
                        >
                          <option>Automática</option>
                          <option>Comisión</option>
                          <option>Fondos del titular</option>
                        </select>
                      </label>
                    )}
                    {p.destination === "Yensen" &&
                      ["Transferencia", "Efectivo"].includes(p.method) && (
                        <label>
                          {p.method === "Efectivo"
                            ? "Caja de ingreso *"
                            : "Cuenta bancaria *"}
                          <select
                            required
                            value={p.account}
                            onChange={(e) =>
                              modify(i, "account", e.target.value)
                            }
                          >
                            <option value="">Seleccionar cuenta</option>
                            {accounts
                              .filter(
                                (a) =>
                                  a.tipo ===
                                  (p.method === "Efectivo" ? "caja" : "banco"),
                              )
                              .map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.nombre}
                                </option>
                              ))}
                          </select>
                        </label>
                      )}
                    {(p.method === "Efectivo" ||
                      p.method === "Transferencia") && (
                      <label>
                        Referencia opcional
                        <input
                          value={p.reference}
                          onChange={(e) =>
                            modify(i, "reference", e.target.value)
                          }
                        />
                      </label>
                    )}
                    {p.method === "Cheque" && (
                      <div className="split">
                        {p.destination !== "Titular" && <label>
                          Banco *
                          <input
                            required
                            value={p.bank}
                            onChange={(e) => modify(i, "bank", e.target.value)}
                          />
                        </label>}
                        <label>
                          Número *
                          <input
                            required
                            value={p.checkNumber}
                            onChange={(e) =>
                              modify(i, "checkNumber", e.target.value)
                            }
                          />
                        </label>
                        {p.destination !== "Titular" && <>
                        <label>
                          Librador
                          <input
                            value={p.issuer}
                            onChange={(e) =>
                              modify(i, "issuer", e.target.value)
                            }
                          />
                        </label>
                        <label>
                          Vencimiento *
                          <input
                            required
                            type="date"
                            value={p.due}
                            onChange={(e) => modify(i, "due", e.target.value)}
                          />
                        </label>
                        </>}
                      </div>
                    )}
                    {p.method === "Vehículo recibido" && (
                      <div className="split">
                        <label>
                          Marca *
                          <select
                            required
                            value={p.brand}
                            onChange={(e) => modify(i, "brand", e.target.value)}
                          >
                            <option value="" disabled>
                              Seleccionar
                            </option>
                            {choices.brand.map((b) => (
                              <option key={b}>{b}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Modelo *
                          <input
                            required
                            value={p.model}
                            onChange={(e) => modify(i, "model", e.target.value)}
                          />
                        </label>
                        <label>
                          Patente *
                          <input
                            required
                            value={p.plate}
                            onChange={(e) =>
                              modify(i, "plate", e.target.value.toUpperCase())
                            }
                          />
                        </label>
                      </div>
                    )}
                  </section>
                ))}
                <button
                  className="inlineAdd"
                  type="button"
                  onClick={() =>
                    setPayments((a) => [
                      ...a,
                      {
                        ...blankPayment(),
                        account: defaultCash,
                        amount:
                          principal > 0
                            ? formatMoneyInput(
                                String(principal / 100).replace(".", ","),
                              )
                            : "",
                      },
                    ])
                  }
                >
                  <Plus size={16} /> Agregar pago
                </button>
                {principal > 0 && (
                  <section className="mandateBlock">
                    <h3>Financiación</h3>
                    <div className="split">
                      <label>
                        Interés
                        <select
                          name="interestMode"
                          value={interestMode}
                          onChange={(e) => {
                            setInterestMode(e.target.value as InterestMode);
                            setInterestValue("");
                          }}
                        >
                          {["Sin interés", "Porcentaje", "Monto fijo"].map(
                            (x) => (
                              <option key={x}>{x}</option>
                            ),
                          )}
                        </select>
                      </label>
                      {interestMode !== "Sin interés" && (
                        <label>
                          {interestMode === "Porcentaje"
                            ? "Porcentaje (%) *"
                            : "Interés fijo (ARS) *"}
                          <input
                            required
                            inputMode="decimal"
                            name="interestValue"
                            value={interestValue}
                            onChange={(e) =>
                              setInterestValue(formatMoneyInput(e.target.value))
                            }
                          />
                        </label>
                      )}
                    </div>
                    <div className="interestSummary">
                      <div>
                        <span>Precio base</span>
                        <b>{amountLabel(money(price) / 100, "$")}</b>
                      </div>
                      <div>
                        <span>Pagos y entregas</span>
                        <b>{amountLabel(paid / 100, "$")}</b>
                      </div>
                      <div>
                        <span>Interés sobre saldo</span>
                        <b>{amountLabel(interest / 100, "$")}</b>
                      </div>
                      <div>
                        <span>Precio final actualizado</span>
                        <b>{amountLabel(final / 100, "$")}</b>
                      </div>
                      <div>
                        <span>Saldo financiado</span>
                        <b>{amountLabel(financed / 100, "$")}</b>
                      </div>
                    </div>
                    <div className="split">
                      <label>
                        Cuotas *
                        <input
                          required
                          type="number"
                          min="1"
                          max="120"
                          step="1"
                          value={installments}
                          onChange={(e) => setInstallments(e.target.value)}
                        />
                      </label>
                      <label>
                        Primer vencimiento *
                        <input
                          required
                          type="date"
                          min={date}
                          value={firstDue}
                          onChange={(e) => setFirstDue(e.target.value)}
                        />
                      </label>
                    </div>
                    {schedule && <p>{schedule}</p>}
                  </section>
                )}
              </>
            )}
            {step === 2 && (
              <div className="confirmation">
                <h3>{vehicle?.v.name}</h3>
                <p>
                  {customerName} · {dateLabel(date)}
                </p>
                <div className="planNet">
                  <small>Precio final de venta</small>
                  <strong>{amountLabel(final / 100, "$")}</strong>
                </div>
                <div className="interestSummary">
                  <div>
                    <span>Precio base</span>
                    <b>{amountLabel(money(price) / 100, "$")}</b>
                  </div>
                  <div>
                    <span>Interés</span>
                    <b>{amountLabel(interest / 100, "$")}</b>
                  </div>
                </div>
                {payments.map((p, i) => (
                  <div className="relation" key={i}>
                    <span>
                      {p.method}
                      {mandate && " · " + p.destination}
                    </span>
                    <b>{amountLabel(money(p.amount) / 100, "$")}</b>
                  </div>
                ))}
                {mandateInfo}
                {financed > 0 && (
                  <div className="relation">
                    <span>
                      Plan de {installments} cuotas
                      <small>{schedule}</small>
                    </span>
                    <b>{amountLabel(financed / 100, "$")}</b>
                  </div>
                )}
                <p>
                  Se registrará la venta y el vehículo quedará vendido.
                  {vehicle?.v.entryType === "Mandato de venta"
                    ? " También se cerrará el mandato."
                    : ""}
                </p>
              </div>
            )}
            {error && (
              <p className="caution" role="alert">
                {error}
              </p>
            )}
            <div className="wizardFooter">
              {step > 0 && (
                <button
                  type="button"
                  className="back"
                  disabled={busy}
                  onClick={() => {
                    setStep(step - 1);
                    setError("");
                  }}
                >
                  ← Atrás
                </button>
              )}
              <button className="btn" disabled={busy}>
                {step === 2
                  ? busy
                    ? "Registrando…"
                    : "Confirmar venta"
                  : "Continuar"}
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}

export function SaleDetails({
  canSettle,
  sale,
  rows,
  close,
  back,
  open,
  accounts,
  onUpdate,
}: {
  sale: Item;
  canSettle: boolean;
  rows: Item[];
  close: () => void;
  back?: () => void;
  open?: (row: Item) => void;
  accounts: PanelAccount[];
  onUpdate: (rows: Item[]) => void;
}) {
  const settlement = saleSettlement(sale, rows),
    [liquidating, setLiquidating] = useState(false),
    [liquidAmount, setLiquidAmount] = useState(""),
    [liquidAccount, setLiquidAccount] = useState(""),
    [liquidDate, setLiquidDate] = useState(day()),
    [liquidError, setLiquidError] = useState(""),
    [liquidBusy, setLiquidBusy] = useState(false);
  const submitCommand = usePanelCommand();
  async function liquidate() {
    setLiquidBusy(true);
    setLiquidError("");
    try {
      const data = await submitCommand({
        action: "settleMandate",
        sale: sale.id,
        amount: decimal(money(liquidAmount)),
        account: liquidAccount,
        date: liquidDate,
      });
      onUpdate(data.updates);
      setLiquidating(false);
    } catch (e) {
      setLiquidError(e instanceof Error ? e.message : "Error al liquidar");
    } finally {
      setLiquidBusy(false);
    }
  }
  const index = byId(rows),
    vehicle = index.get(String(sale.v.car)),
    client = index.get(String(sale.v.client));
  const payments = rows.filter(
      (x) => x.kind === "pagos" && x.v.sale === sale.id,
    ),
    plan = rows.find((x) => x.kind === "planes" && x.v.sale === sale.id);
  return (
    <Modal title={"Venta: " + [vehicle?.v.name || sale.v.name, vehicle?.v.plate].filter(Boolean).join(" · ")} close={close} back={back}>
      <div className="pad">
        <small>Venta registrada · {dateLabel(String(sale.v.date))}</small>
        <h2>{vehicle?.v.name || sale.v.name}</h2>
        <p>{client?.v.name}</p>
        <div className="planNet">
          <small>Precio final</small>
          <strong>{amountLabel(sale.v.amount, "$")}</strong>
        </div>
        {sale.v.basePrice != null && (
          <div className="interestSummary">
            <div>
              <span>Precio base</span>
              <b>{amountLabel(sale.v.basePrice, "$")}</b>
            </div>
            <div>
              <span>Interés</span>
              <b>{amountLabel(sale.v.interestAmount, "$")}</b>
            </div>
          </div>
        )}

        {settlement.isMandate && (
          <div className="interestSummary">
            <div>
              <span>Comisión de Yensen</span>
              <b>{amountLabel(settlement.commission, "$")}</b>
            </div>
            <div>
              <span>Importe del titular</span>
              <b>{amountLabel(settlement.owner, "$")}</b>
            </div>
            <div>
              <span>Pagos directos al titular</span>
              <b>{amountLabel(settlement.direct, "$")}</b>
            </div>
            <div>
              <span>Liquidado por Yensen</span>
              <b>{amountLabel(settlement.settled, "$")}</b>
            </div>
            <div>
              <span>Fondos del titular en caja y bancos</span>
              <b>{amountLabel(settlement.held, "$")}</b>
            </div>
            <div>
              <span>Pendiente de liquidación</span>
              <b>{amountLabel(settlement.pending, "$")}</b>
            </div>
            {canSettle && settlement.held > 0 && (
              <button
                className="inlineAdd"
                type="button"
                onClick={() => {
                  setLiquidating(!liquidating);
                  setLiquidAmount(
                    settlement.held > 0 ? moneyInputValue(settlement.held) : "",
                  );
                }}
              >
                Registrar liquidación al titular
              </button>
            )}
            {liquidating && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void liquidate();
                }}
              >
                <div className="pad" style={{ padding: 0 }}>
                  <label>
                    Importe
                    <input
                      required
                      inputMode="decimal"
                      value={liquidAmount}
                      onChange={(e) =>
                        setLiquidAmount(formatMoneyInput(e.target.value))
                      }
                    />
                  </label>
                  <label>
                    Cuenta
                    <select
                      required
                      value={liquidAccount}
                      onChange={(e) => setLiquidAccount(e.target.value)}
                    >
                      <option value="">Seleccionar cuenta</option>
                      {accounts.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Fecha
                    <input
                      required
                      type="date"
                      min={String(sale.v.date ?? "")}
                      max={day()}
                      value={liquidDate}
                      onChange={(e) => setLiquidDate(e.target.value)}
                    />
                  </label>
                  {liquidError && <p className="caution">{liquidError}</p>}
                  <button className="btn" disabled={liquidBusy}>
                    Guardar liquidación
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
        {payments.length > 0 && <h3>Pagos recibidos</h3>}
        {payments.map((p) => (
          <div key={p.id} className="relation">
            <span>
              {p.v.method}
              {settlement.isMandate &&
                " · " + String(p.v.destination || "Yensen")}
              <small>
                {p.v.tradeDetail ||
                  index.get(String(p.v.tradeCar))?.v.name ||
                  index.get(String(p.v.check))?.v.name ||
                  p.v.note}
                {p.v.reference && <> · Referencia {p.v.reference}</>}
                {settlement.isMandate && p.v.destination !== "Titular" && p.v.allocation &&
                  <> · {p.v.allocation}</>}
              </small>
            </span>
            <b>{amountLabel(p.v.amount, "$")}</b>
          </div>
        ))}
        {plan && (
          <>
            <div className="planNet">
              <small>Saldo financiado pendiente</small>
              <strong>
                {amountLabel(Math.max(0, balance(plan, rows) || 0), "$")}
              </strong>
            </div>
            {open && <button className="btn" onClick={() => open(plan)}>
              Ver plan y cuotas <ChevronRight size={17} />
            </button>}
          </>
        )}
      </div>
    </Modal>
  );
}
