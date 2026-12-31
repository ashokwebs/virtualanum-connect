/**
 * Deterministic SHA-256 hashing helpers using standard Web Crypto API
 * (works identically in modern browsers and Node 20+).
 */
export const GENESIS_HASH = '0'.repeat(64);

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface AuditChainFields {
  seq: number;
  actor_id: number;
  actor_role: string;
  action: string;
  table_name: string;
  record_pk: string;
  payload_json: string;
  prev_hash: string;
}

export async function computeAuditEntryHash(fields: AuditChainFields): Promise<string> {
  const canonical = [
    String(fields.seq),
    String(fields.actor_id),
    fields.actor_role,
    fields.action,
    fields.table_name,
    fields.record_pk,
    fields.payload_json,
    fields.prev_hash,
  ].join('|');
  return sha256Hex(canonical);
}
