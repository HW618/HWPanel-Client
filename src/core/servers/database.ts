import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

const DATABASE_NAME = 'hwpanel.db';
const SCHEMA_VERSION = 2;

let databasePromise: Promise<SQLiteDatabase> | null = null;

async function migrate(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((row?.user_version ?? 0) >= SCHEMA_VERSION) {
    return;
  }

  await db.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.execAsync(`
      CREATE TABLE IF NOT EXISTS servers (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        entrance TEXT,
        allow_self_signed INTEGER NOT NULL DEFAULT 0,
        auth_mode TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        last_seen_at TEXT,
        last_error TEXT,
        panel_version TEXT,
        hostname TEXT
      );

      CREATE UNIQUE INDEX IF NOT EXISTS servers_single_default
        ON servers (is_default) WHERE is_default = 1;

      CREATE TABLE IF NOT EXISTS overview_snapshots (
        server_id TEXT NOT NULL,
        net TEXT NOT NULL,
        body TEXT NOT NULL,
        saved_at TEXT NOT NULL,
        PRIMARY KEY (server_id, net)
      );
    `);
    await transaction.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

/** Opens (and migrates) the local metadata database once per process. */
export function getServerDatabase(): Promise<SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = openDatabaseAsync(DATABASE_NAME).then(async (db) => {
      await migrate(db);
      return db;
    });
  }
  return databasePromise;
}
