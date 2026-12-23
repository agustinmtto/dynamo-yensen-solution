import { test } from "node:test";
import assert from "node:assert/strict";
import {
  panelCommand,
  acknowledge,
  pendingNotice,
} from "../app/gestion/usePanelCommand";

test("FIN-01 · corte antes y después del commit, por operador y pestaña", async (t) => {
  const actor = crypto.randomUUID();
  const slots: Record<string, string> = {};
  const storage = Object.assign(
    Object.create({
      getItem: (k: string) => slots[k] ?? null,
      setItem: (k: string, v: string) => (slots[k] = v),
      removeItem: (k: string) => delete slots[k],
    }),
    {},
  );
  const before = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: new Proxy(storage, {
      ownKeys: () => Object.keys(slots),
      getOwnPropertyDescriptor: () => ({
        configurable: true,
        enumerable: true,
      }),
    }),
  });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, "sessionStorage", before);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  });
  const commits = new Set<string>();
  const sent: string[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      assert.equal(headers.get("x-actor"), actor);
      if (init.method !== "POST")
        return Response.json({
          confirmed: commits.has(headers.get("x-recibo")!),
        });
      const key = headers.get("x-peticion")!;
      sent.push(key);
      if (sent.length === 1)
        return Response.json({ error: "Storage" }, { status: 503 });
      commits.add(key);
      throw Error("connection reset");
    },
  );
  for (const input of [
    { kind: "mandatos", agreementFile: "data:application/pdf;base64,QUJD" },
    { action: "reserve" },
    { action: "sale" },
    { action: "settleMandate", amount: 12345.67 },
    { action: "cancelPayment" },
    { action: "reverse" },
    { kind: "cuotas" },
    { kind: "vehiculos", v: { photo: "webp" } },
  ]) {
    sent.length = 0;
    const send = panelCommand(actor);
    const first = send(input);
    await assert.rejects(send(input), /en curso/);
    await assert.rejects(first, /No se recibió/);
    await assert.rejects(send({ ...input, id: "otro" }), /anterior/);
    await assert.rejects(send(input), /No se recibió/);
    assert.equal(sent.length, 2);
    assert.equal(sent[0], sent[1]);
    assert.doesNotMatch(JSON.stringify(slots), /QUJD|webp|12345\.67/);
    assert.equal(await pendingNotice(crypto.randomUUID()), "");
    assert.match(await pendingNotice(actor), /confirmado/);
    for (let n = 0; n < 2; n++)
      await assert.rejects(panelCommand(actor)(input), /ya se registró/);
    assert.equal(sent.length, 2);
    await acknowledge(actor);
    assert.equal(await pendingNotice(actor), "");
  }
  assert.equal(commits.size, 8);
});
