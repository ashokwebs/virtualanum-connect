import { PGlite } from '@electric-sql/pglite';
import { initDatabase } from './repository.js';

const DB_NAME = 'idb://virtualanum-connect-v1';
const CHANNEL_NAME = 'virtualanum-connect-sync';

let dbPromise: Promise<PGlite> | null = null;
let bc: BroadcastChannel | null = null;

export function getBrowserDb(): Promise<PGlite> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = new PGlite(DB_NAME);
      await db.waitReady;
      await initDatabase(db);
      return db;
    })();
  }
  return dbPromise;
}

export function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!bc) bc = new BroadcastChannel(CHANNEL_NAME);
  return bc;
}

export function notifyOtherTabs(reason: string): void {
  try {
    getSyncChannel()?.postMessage({ type: 'db_updated', reason, at: Date.now() });
  } catch {
    // BroadcastChannel unavailable in non-browser contexts
  }
}
