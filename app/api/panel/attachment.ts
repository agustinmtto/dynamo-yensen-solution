import { createHash } from "node:crypto";

// El nombre no contiene datos del titular. Un reintento idéntico apunta al
// mismo objeto inmutable y un contenido distinto jamás reutiliza ese objeto.
export function attachmentId(actor: string, request: string, content: Buffer) {
  const hash = createHash("sha256")
    .update(actor + ":" + request + ":")
    .update(content)
    .digest();
  hash[6] = (hash[6] & 0x0f) | 0x80;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const id = hash.toString("hex", 0, 16);
  return [
    id.slice(0, 8),
    id.slice(8, 12),
    id.slice(12, 16),
    id.slice(16, 20),
    id.slice(20),
  ].join("-");
}
