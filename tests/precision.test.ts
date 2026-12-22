import { test } from "node:test";
import assert from "node:assert/strict";
import { financingTotals, readMoney } from "../app/business";
import { commissionSplit } from "../app/finance";

test("ARS · el medio centavo se redondea como numeric de PostgreSQL", () => {
  assert.equal(financingTotals(6000, 1000, "Porcentaje", 0.57).interest, 29);
  assert.equal(commissionSplit(50, 50, "Porcentaje", 0.57).commission, 0.29);
  assert.equal(financingTotals(6000, 1000, "Monto fijo", 0.01).final, 6001);
  assert.equal(readMoney("0,01"), 0.01);
  assert.ok(Number.isNaN(readMoney("9999999999999999,99")));
});
