import { type Car } from "../model";
import { amountLabel, type Store, type Item, type Fields } from "../business";
export const actions: Record<string, string> = {
  clientes: "Nuevo cliente",
  mecanicos: "Nuevo taller",
  vehiculos: "Nuevo vehículo",
  cuotas: "Registrar cargo o cobro",
  cheques: "Nuevo cheque",
  trabajos: "Nuevo arreglo",
  movimientos: "Registrar pago a taller",
  creditos: "Nuevo crédito",
  vencimientos: "Registrar cargo o pago",
  cuentas: "Registrar saldo inicial",
  gastos: "Nuevo gasto",
};

export function access(store: Store) {
  const has = (...codes: string[]) =>
    codes.every((c) => store.permissions?.includes(c));
  const canCreate = (kind: string) => {
    switch (kind) {
      case "clientes":
      case "mecanicos":
        return has("personas.ver", "personas.editar");
      case "vehiculos":
        return has("stock.ver", "stock.editar");
      case "mandatos":
        return has("stock.ver", "personas.ver", "mandatos.gestionar");
      case "cheques":
        return has("caja.ver", "cheques.conciliar");
      case "cuentas":
        return has("caja.ver", "caja.ajustar");
      case "trabajos":
        return has(
          "comercio.ver",
          "obligaciones.registrar",
          "stock.ver",
          "personas.ver",
        );
      case "gastos":
      case "creditos":
        return has("comercio.ver", "obligaciones.registrar", "personas.ver");
      case "movimientos":
      case "vencimientos":
        return has("comercio.ver", "obligaciones.pagar", "caja.ver");
      case "cuotas":
        return has("comercio.ver", "planes.cobrar", "caja.ver");
      case "ventas":
        return has(
          "comercio.ver",
          "ventas.registrar",
          "stock.ver",
          "personas.ver",
          "caja.ver",
        );
      default:
        return true;
    }
  };
  return { has, canCreate };
}
export const api = "/api/panel";
export function publicCar(r: Item) {
  return {
    name: "",
    version: "",
    year: null,
    km: null,
    price: null,
    gear: "",
    fuel: "",
    state: "Disponible",
    ...r.v,
    id: r.id,
    tasks: [],
  } as Car;
}
export function blank(kind: string, v: Fields = {}): Item {
  return {
    kind,
    id: "",
    v,
    rev: 0,

    issue: "",
    suggest: "",
  };
}
export function msg(e: unknown) {
  return e instanceof Error ? e.message : "No se pudo conectar.";
}

export function signedLabel(value: number, minus = "a favor", plus = "") {
  return amountLabel(Math.abs(value)) + " " + (value < 0 ? minus : plus);
}
export const getCaption = (kind: string) =>
  kind === "vehiculos"
    ? "Trabajos con importe"
    : kind === "planes"
      ? "Saldo de movimientos"
      : kind === "mecanicos"
        ? "Saldo con el taller"
        : kind === "creditos"
          ? "Saldo pendiente del crédito"
          : "Saldo según movimientos";
