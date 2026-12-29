import { DatabaseSync } from "node:sqlite";
import {
  SqliteHyproRepository,
  SCHEMA_SQL,
} from "@/core/storage/sqliteAdapter";

// Exercise the Android repository's SQL verbatim, substituting only the Capacitor bridge.
export function openTestDatabase(path: string) {
  const db = new DatabaseSync(path);
  db.exec(SCHEMA_SQL);
  const repo = new SqliteHyproRepository();
  Reflect.set(
    repo,
    "dbPromise",
    Promise.resolve({
      run: (sql: string, values: (string|number|null)[] = []) => db.prepare(sql).run(...values),
      query: (sql: string, values: string[] = []) => ({
        values: db.prepare(sql).all(...values),
      }),
      executeSet: (batch: { statement: string; values: string[] }[]) => {
        db.exec("BEGIN");
        try {
          for (const row of batch) db.prepare(row.statement).run(...row.values);
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      },
    }),
  );
  return { repo, exec: (sql: string) => db.exec(sql), close: () => db.close() };
}
