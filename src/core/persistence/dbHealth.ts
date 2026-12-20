import Dexie, { type Table } from 'dexie';

export interface HealthCheckRecord {
  id: string;
  checkedAtIso: string;
  schemaVersion: number;
}

class VialProBootstrapDB extends Dexie {
  healthChecks!: Table<HealthCheckRecord, string>;

  constructor() {
    super('vialpro_3d_db');
    this.version(1).stores({
      healthChecks: 'id, checkedAtIso',
    });
  }
}

export const bootstrapDb = new VialProBootstrapDB();

export interface DbHealthResult {
  ready: boolean;
  schemaVersion: number;
  lastCheckedAtIso: string | null;
}

export async function checkIndexedDbReady(): Promise<DbHealthResult> {
  const checkedAtIso = new Date().toISOString();
  const key = 'bootstrap_m0';
  try {
    await bootstrapDb.healthChecks.put({
      id: key,
      checkedAtIso,
      schemaVersion: 1,
    });
    const record = await bootstrapDb.healthChecks.get(key);
    return {
      ready: record?.id === key,
      schemaVersion: record?.schemaVersion ?? 1,
      lastCheckedAtIso: record?.checkedAtIso ?? null,
    };
  } catch {
    return {
      ready: false,
      schemaVersion: 1,
      lastCheckedAtIso: null,
    };
  }
}
