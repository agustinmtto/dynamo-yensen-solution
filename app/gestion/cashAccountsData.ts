import { operationFor, signedAmount, type Item } from "../business";
import { financeSummary, roundMoney } from "../finance";
import { clean } from "../model";
import { validDate } from "./dashboardData";

export type CashSummary = ReturnType<typeof financeSummary>;

export function cashMovementTotals(movements: Item[]) {
  let initial = 0,
    income = 0,
    expenses = 0,
    hasInitial = false;
  for (const movement of movements) {
    const amount = signedAmount(movement);
    if (movement.v.amount == null || !Number.isFinite(amount)) continue;
    if (movement.v.category === "Saldo inicial") {
      initial += amount;
      hasInitial = true;
    } else if (operationFor(movement) === "Ingreso") {
      income += amount;
    } else if (operationFor(movement) === "Egreso") {
      expenses += Math.abs(amount);
    }
  }
  return {
    initial: roundMoney(initial),
    income: roundMoney(income),
    expenses: roundMoney(expenses),
    hasInitial,
  };
}

export function cashAccountsData(summary: CashSummary) {
  const accounts = summary.accountTotals.map((account) => {
    const { name, net } = account;
    const id = "id" in account ? account.id : undefined;
    const cash =
      "type" in account ? account.type === "caja" : clean(name) === "caja";
    const movements = summary.ledger.filter((r) =>
      id
        ? r.v.accountId === id
        : clean(String(r.v.account || "")) === clean(name),
    );
    return { id, cash, name, net, movements, ...cashMovementTotals(movements) };
  });
  const assigned = new Set(
    accounts.flatMap((account) => account.movements.map((r) => r.id)),
  );
  const unassigned = summary.ledger.filter((r) => !assigned.has(r.id));
  return {
    accounts,
    unassigned,
    withoutInitial: accounts.filter((a) => a.movements.length && !a.hasInitial)
      .length,
    review: summary.ledger.filter(
      (r) =>
        r.issue ||
        r.suggest ||
        r.v.amount == null ||
        !Number.isFinite(signedAmount(r)) ||
        !validDate(r.v.date),
    ).length,
  };
}
