// Desde 2^46 pesos dos centavos consecutivos pueden compartir representación.
// El panel todavía muestra Number. Rechazar importes que no sobreviven
// al viaje de ida y vuelta en centavos, incluso antes de llegar al SDK.
export function cents(value: unknown) {
  const match = /^(\d{1,16})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) return NaN;
  const n = Number(match[1] + (match[2] ?? "").padEnd(2, "0"));
  return n < 2 ** 46 * 100 && Math.round((n / 100) * 100) === n ? n : NaN;
}

export function decimal(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw Error("Importe fuera de rango.");
  return (BigInt(n) / 100n).toString() + "." + String(n % 100).padStart(2, "0");
}

// numeric(18,4) y ROUND de PostgreSQL para tasas no negativas.
export function percentOf(principal: number, rate: unknown) {
  const match = /^(\d{1,14})(?:\.(\d{1,4}))?$/.exec(String(rate));
  if (!match || !Number.isSafeInteger(principal)) return NaN;
  const scaled = BigInt(match[1] + (match[2] ?? "").padEnd(4, "0"));
  const result = Number((BigInt(principal) * scaled + 500000n) / 1000000n);
  return Number.isSafeInteger(result) ? result : NaN;
}

// Mismo orden que div y mod en privado.vender.
export function installmentGroups(total: number, count: number) {
  if (
    !Number.isSafeInteger(total) ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 120 ||
    total < count
  )
    return [];
  const base = Math.floor(total / count);
  const extra = total % count;
  return [
    { count: extra, cents: base + 1 },
    { count: count - extra, cents: base },
  ].filter((group) => group.count > 0);
}
