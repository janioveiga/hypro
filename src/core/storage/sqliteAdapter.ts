import { accountStorageName } from './localAccounts';
import { Capacitor } from '@capacitor/core';
import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection,
  type capSQLiteSet,
} from '@capacitor-community/sqlite';
import type {
  ActiveTimerSnapshot,
  AvatarInsight,
  CardioLog,
  DailyCheckinLog,
  DisabledExerciseRecord,
  ExerciseExecutionLog,
  GamificationEvent,
  GamificationState,
  HydrationLog,
  MealFavorite,
  MealLog,
  PendingAiQueueItem,
  PlanVersionRecord,
  ProgressPhotoRecord,
  SetLog,
  SleepLog,
  UserProfile,
  WorkoutSessionLog,
} from '@/core/types/logs';
import {
  createDefaultGamificationState,
  type ClinicalFlagRecord,
  type HyproDatabaseSnapshot,
  type HyproRepository,
} from './types';
import { computeLastWorkingLoads, WebHyproRepository } from './webStorageAdapter';

const DB_NAME = accountStorageName('hypro_db');
const DB_VERSION = 1;
const DB_SCHEMA_VERSION = 3;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS user_profile (
  id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS plan_versions (
  id TEXT PRIMARY KEY NOT NULL,
  version INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS disabled_exercises (
  exercicio_id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS clinical_flags (
  exercicio_id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workout_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  started_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS exercise_executions (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL,
  ordem_executada INTEGER NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS set_logs (
  id TEXT PRIMARY KEY NOT NULL,
  exercise_execution_id TEXT NOT NULL,
  set_index INTEGER NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cardio_logs (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  started_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meal_logs (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  logged_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meal_favorites (
  id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pending_ai_queue (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hydration_logs (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  logged_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sleep_logs (
  date TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_checkins (
  date TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gamification_state (
  id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gamification_events (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS avatar_insights (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS progress_photos (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  taken_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS active_timers (
  id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ws_date ON workout_sessions(date);
CREATE INDEX IF NOT EXISTS idx_exec_session ON exercise_executions(session_id);
CREATE INDEX IF NOT EXISTS idx_set_exec ON set_logs(exercise_execution_id);
CREATE INDEX IF NOT EXISTS idx_cardio_date ON cardio_logs(date);
CREATE INDEX IF NOT EXISTS idx_meal_date ON meal_logs(date);
CREATE INDEX IF NOT EXISTS idx_hydro_date ON hydration_logs(date);
CREATE INDEX IF NOT EXISTS idx_progress_photos_date ON progress_photos(date);
`;

const ALL_TABLES = [
  'user_profile',
  'plan_versions',
  'disabled_exercises',
  'clinical_flags',
  'workout_sessions',
  'exercise_executions',
  'set_logs',
  'cardio_logs',
  'meal_logs',
  'meal_favorites',
  'pending_ai_queue',
  'hydration_logs',
  'sleep_logs',
  'daily_checkins',
  'gamification_state',
  'gamification_events',
  'avatar_insights',
  'progress_photos',
  'active_timers',
] as const;

export function parseRows<T>(rows?: Array<Record<string, unknown>>): T[] {
  if (!rows) return [];
  const parsed: T[] = [];
  for (const r of rows) {
    if (typeof r.payload_json !== 'string') continue;
    try {
      parsed.push(JSON.parse(r.payload_json) as T);
    } catch {
      console.warn('Registro JSON corrompido ignorado no banco local.');
    }
  }
  return parsed;
}

export async function runSqliteMigrations(db: Pick<SQLiteDBConnection, 'query' | 'execute'>): Promise<number> {
  const versionRes = await db.query('PRAGMA user_version');
  const current = Number(versionRes.values?.[0]?.user_version ?? 0);
  if (current < 1) {
    await db.execute(SCHEMA_SQL);
  }
  if (current < 2) {
    await db.execute('CREATE INDEX IF NOT EXISTS idx_plan_active ON plan_versions(is_active);');
    await db.execute('PRAGMA user_version = 2;');
  }
  if (current < 3) {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS progress_photos (
        id TEXT PRIMARY KEY NOT NULL,
        date TEXT NOT NULL,
        taken_at TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_progress_photos_date ON progress_photos(date);
    `);
    await db.execute('PRAGMA user_version = 3;');
  }
  return DB_SCHEMA_VERSION;
}

function buildDateWhere(fromDate?: string, toDate?: string): { clause: string; params: string[] } {
  const conditions: string[] = [];
  const params: string[] = [];
  if (fromDate) {
    conditions.push('date >= ?');
    params.push(fromDate.slice(0, 10));
  }
  if (toDate) {
    conditions.push('date <= ?');
    params.push(toDate.slice(0, 10));
  }
  return {
    clause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

/**
 * Native Capacitor SQLite repository (`@capacitor-community/sqlite`) for Android & iOS.
 */
export class SqliteHyproRepository implements HyproRepository {
  private readonly sqlite = new SQLiteConnection(CapacitorSQLite);
  private dbPromise: Promise<SQLiteDBConnection> | null = null;

  private async getDb(): Promise<SQLiteDBConnection> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = (async () => {
      try {
        const consistency = await this.sqlite.checkConnectionsConsistency();
        const isConn = (await this.sqlite.isConnection(DB_NAME, false)).result;
        const db =
          consistency.result && isConn
            ? await this.sqlite.retrieveConnection(DB_NAME, false)
            : await this.sqlite.createConnection(DB_NAME, false, 'no-encryption', DB_VERSION, false);

        await db.open();
        await db.execute('PRAGMA foreign_keys = ON;');
        await db.execute(SCHEMA_SQL);
        await runSqliteMigrations(db);
        return db;
      } catch (err) {
        this.dbPromise = null;
        throw err;
      }
    })();
    return this.dbPromise;
  }

  async closeConnection(): Promise<void> {
    if (!this.dbPromise) return;
    try {
      await this.dbPromise;
      await this.sqlite.closeConnection(DB_NAME, false);
    } catch {
      /* ignore close errors */
    } finally {
      this.dbPromise = null;
    }
  }

  async getUserProfile(): Promise<UserProfile | null> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM user_profile WHERE id = ?', ['default']);
    const items = parseRows<UserProfile>(res.values);
    return items[0] ?? null;
  }

  async saveUserProfile(profile: UserProfile, checkin?: DailyCheckinLog): Promise<void> {
    const db = await this.getDb();
    await db.executeSet(this.profileStatements(profile, checkin), true);
  }

  private profileStatements(profile: UserProfile, checkin?: DailyCheckinLog): capSQLiteSet[] {
    const statements: capSQLiteSet[] = [{
      statement: 'INSERT OR REPLACE INTO user_profile (id, payload_json) VALUES (?, ?)',
      values: ['default', JSON.stringify(profile)],
    }];
    if (checkin) statements.push({
      statement: 'INSERT OR REPLACE INTO daily_checkins (date, payload_json) VALUES (?, ?)',
      values: [checkin.date.slice(0, 10), JSON.stringify(checkin)],
    });
    return statements;
  }

  async getPlanVersions(): Promise<PlanVersionRecord[]> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json, is_active FROM plan_versions ORDER BY version DESC');
    const out: PlanVersionRecord[] = [];
    for (const row of res.values ?? []) {
      if (typeof row.payload_json !== 'string') continue;
      try {
        out.push({
          ...(JSON.parse(row.payload_json) as PlanVersionRecord),
          is_active: Number(row.is_active) === 1,
        });
      } catch {
        console.warn('Versão de plano corrompida ignorada no banco local.');
      }
    }
    return out;
  }

  async getActivePlanVersion(): Promise<PlanVersionRecord | null> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM plan_versions WHERE is_active = 1 LIMIT 1');
    const [active] = parseRows<PlanVersionRecord>(res.values);
    return active ? { ...active, is_active: true } : null;
  }

  async savePlanVersion(record: PlanVersionRecord, profile?: UserProfile, checkin?: DailyCheckinLog): Promise<void> {
    const db = await this.getDb();
    const statements = profile ? this.profileStatements(profile, checkin) : [];
    if (record.is_active) {
      statements.push({
        statement: 'UPDATE plan_versions SET is_active = 0 WHERE is_active = 1',
        values: [],
      });
    }
    statements.push({
      statement:
        'INSERT OR REPLACE INTO plan_versions (id, version, is_active, payload_json) VALUES (?, ?, ?, ?)',
      values: [record.id, record.version, record.is_active ? 1 : 0, JSON.stringify(record)],
    });
    await db.executeSet(statements, true);
  }

  async setActivePlanVersion(versionId: string): Promise<void> {
    const db = await this.getDb();
    const found = await db.query('SELECT id FROM plan_versions WHERE id = ? LIMIT 1', [versionId]);
    if (!found.values?.length) {
      throw new Error('Versão do plano não encontrada.');
    }
    await db.run('UPDATE plan_versions SET is_active = (id = ?)', [versionId]);
  }

  async setExerciseDisabled(
    exercicioId: string,
    disabled: boolean,
    motivo = 'Desativado manualmente pelo usuário'
  ): Promise<void> {
    const db = await this.getDb();
    if (disabled) {
      const record: DisabledExerciseRecord = {
        exercicio_id: exercicioId,
        motivo,
        disabled_at: new Date().toISOString(),
      };
      await db.run(
        'INSERT OR REPLACE INTO disabled_exercises (exercicio_id, payload_json) VALUES (?, ?)',
        [exercicioId, JSON.stringify(record)]
      );
    } else {
      await db.run('DELETE FROM disabled_exercises WHERE exercicio_id = ?', [exercicioId]);
    }
  }

  async getDisabledExercises(): Promise<DisabledExerciseRecord[]> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM disabled_exercises');
    return parseRows<DisabledExerciseRecord>(res.values);
  }

  async saveClinicalFlag(flag: ClinicalFlagRecord): Promise<void> {
    const db = await this.getDb();
    await db.run(
      'INSERT OR REPLACE INTO clinical_flags (exercicio_id, payload_json) VALUES (?, ?)',
      [flag.exercicio_id, JSON.stringify(flag)]
    );
  }

  async deleteClinicalFlag(exercicioId: string): Promise<void> {
    const db = await this.getDb();
    await db.run('DELETE FROM clinical_flags WHERE exercicio_id = ?', [exercicioId]);
  }

  async getClinicalFlags(): Promise<ClinicalFlagRecord[]> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM clinical_flags');
    return parseRows<ClinicalFlagRecord>(res.values);
  }

  async saveWorkoutSession(session: WorkoutSessionLog, initialExercises?: ExerciseExecutionLog[]): Promise<void> {
    const db = await this.getDb();
    if (initialExercises) {
      await db.executeSet([{
        statement: 'INSERT INTO workout_sessions (id, date, started_at, payload_json) VALUES (?, ?, ?, ?)',
        values: [session.id, session.date.slice(0,10), session.started_at, JSON.stringify(session)],
      }, ...initialExercises.map(row => ({
        statement: 'INSERT INTO exercise_executions (id, session_id, ordem_executada, payload_json) VALUES (?, ?, ?, ?)',
        values: [row.id, row.session_id, row.ordem_executada, JSON.stringify(row)],
      }))], true);
      return;
    }
    await db.run(
      'INSERT OR REPLACE INTO workout_sessions (id, date, started_at, payload_json) VALUES (?, ?, ?, ?)',
      [session.id, session.date.slice(0, 10), session.started_at, JSON.stringify(session)]
    );
  }

  async deleteWorkoutSession(
    sessionId: string,
    options?: import('./types').WorkoutSessionDeleteOptions
  ): Promise<void> {
    const db = await this.getDb();
    const statements: Array<{ statement: string; values: unknown[] }> = [
      {
        statement:
          'DELETE FROM set_logs WHERE exercise_execution_id IN (SELECT id FROM exercise_executions WHERE session_id = ?)',
        values: [sessionId],
      },
      {
        statement: 'DELETE FROM exercise_executions WHERE session_id = ?',
        values: [sessionId],
      },
      {
        statement: 'DELETE FROM workout_sessions WHERE id = ?',
        values: [sessionId],
      },
    ];

    if (options?.clearActiveTimer) {
      statements.push({
        statement: 'DELETE FROM active_timers WHERE id = ?',
        values: ['active'],
      });
    }

    if (options?.removeGamificationEventIds?.length) {
      for (const eventId of options.removeGamificationEventIds) {
        statements.push({
          statement: 'DELETE FROM gamification_events WHERE id = ?',
          values: [eventId],
        });
      }
    }

    if (options?.gamificationState) {
      statements.push({
        statement: 'INSERT OR REPLACE INTO gamification_state (id, payload_json) VALUES (?, ?)',
        values: ['default', JSON.stringify(options.gamificationState)],
      });
    }

    if (options?.clinicalFlagsToReplace) {
      statements.push({
        statement: 'DELETE FROM clinical_flags',
        values: [],
      });
      for (const flag of options.clinicalFlagsToReplace) {
        statements.push({
          statement: 'INSERT OR REPLACE INTO clinical_flags (exercicio_id, payload_json) VALUES (?, ?)',
          values: [flag.exercicio_id, JSON.stringify(flag)],
        });
      }
    }

    await db.executeSet(statements, true);
  }

  async getWorkoutSessions(fromDate?: string, toDate?: string): Promise<WorkoutSessionLog[]> {
    const db = await this.getDb();
    const { clause, params } = buildDateWhere(fromDate, toDate);
    const res = await db.query(
      `SELECT payload_json FROM workout_sessions ${clause} ORDER BY date ASC, started_at ASC`,
      params
    );
    return parseRows<WorkoutSessionLog>(res.values);
  }

  async getWorkoutSessionById(id: string): Promise<WorkoutSessionLog | null> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM workout_sessions WHERE id = ?', [id]);
    return parseRows<WorkoutSessionLog>(res.values)[0] ?? null;
  }

  async saveExerciseOrder(rows: ExerciseExecutionLog[]) {
    const db = await this.getDb();
    await db.executeSet(rows.map(row => ({
      statement: 'UPDATE exercise_executions SET ordem_executada = ?, payload_json = ? WHERE id = ?',
      values: [row.ordem_executada, JSON.stringify(row), row.id],
    })), true);
  }

  async saveExerciseExecution(execution: ExerciseExecutionLog, endTimer?: { rest?: SetLog }): Promise<void> {
    const db = await this.getDb();
    const statement = 'INSERT OR REPLACE INTO exercise_executions (id, session_id, ordem_executada, payload_json) VALUES (?, ?, ?, ?)';
    const values = [execution.id, execution.session_id, execution.ordem_executada, JSON.stringify(execution)];
    if (!endTimer) {
      await db.run(statement, values);
      return;
    }
    const batch: capSQLiteSet[] = [{ statement, values }];
    if (endTimer.rest) batch.push({
      statement: 'UPDATE set_logs SET payload_json = ? WHERE id = ? AND exercise_execution_id = ?',
      values: [JSON.stringify(endTimer.rest), endTimer.rest.id, execution.id],
    });
    batch.push({ statement: 'DELETE FROM active_timers WHERE id = ?', values: ['active'] });
    await db.executeSet(batch, true);
  }

  async getExerciseExecutionsBySession(sessionId: string): Promise<ExerciseExecutionLog[]> {
    const db = await this.getDb();
    const res = await db.query(
      'SELECT payload_json FROM exercise_executions WHERE session_id = ? ORDER BY ordem_executada ASC',
      [sessionId]
    );
    return parseRows<ExerciseExecutionLog>(res.values);
  }

  async getAllExerciseExecutions(): Promise<ExerciseExecutionLog[]> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM exercise_executions');
    return parseRows<ExerciseExecutionLog>(res.values);
  }

  async saveSetLog(setLog: SetLog): Promise<void> {
    const db = await this.getDb();
    await db.run(
      'INSERT OR REPLACE INTO set_logs (id, exercise_execution_id, set_index, payload_json) VALUES (?, ?, ?, ?)',
      [setLog.id, setLog.exercise_execution_id, setLog.set_index, JSON.stringify(setLog)]
    );
  }

  async deleteSetLog(id: string): Promise<void> {
    const db = await this.getDb();
    await db.run('DELETE FROM set_logs WHERE id = ?', [id]);
  }

  async getSetLogsByExecution(executionId: string): Promise<SetLog[]> {
    const db = await this.getDb();
    const res = await db.query(
      'SELECT payload_json FROM set_logs WHERE exercise_execution_id = ? ORDER BY set_index ASC',
      [executionId]
    );
    return parseRows<SetLog>(res.values);
  }

  async getAllSetLogs(): Promise<SetLog[]> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM set_logs');
    return parseRows<SetLog>(res.values);
  }

  async getLastWorkingLoadsByExercise(): Promise<Record<string, number>> {
    const [sessions, executions, sets] = await Promise.all([
      this.getWorkoutSessions(),
      this.getAllExerciseExecutions(),
      this.getAllSetLogs(),
    ]);
    return computeLastWorkingLoads(sessions, executions, sets);
  }

  async saveCardioLog(log: CardioLog): Promise<void> {
    const db = await this.getDb();
    await db.run(
      'INSERT OR REPLACE INTO cardio_logs (id, date, started_at, payload_json) VALUES (?, ?, ?, ?)',
      [log.id, log.date.slice(0, 10), log.started_at, JSON.stringify(log)]
    );
  }

  async getCardioLogs(fromDate?: string, toDate?: string): Promise<CardioLog[]> {
    const db = await this.getDb();
    const { clause, params } = buildDateWhere(fromDate, toDate);
    const res = await db.query(
      `SELECT payload_json FROM cardio_logs ${clause} ORDER BY date ASC, started_at ASC`,
      params
    );
    return parseRows<CardioLog>(res.values);
  }

  async saveMealLog(log: MealLog): Promise<void> {
    const db = await this.getDb();
    await db.run(
      'INSERT OR REPLACE INTO meal_logs (id, date, logged_at, payload_json) VALUES (?, ?, ?, ?)',
      [log.id, log.date.slice(0, 10), log.logged_at, JSON.stringify(log)]
    );
  }

  async deleteMealLog(
    id: string,
    options?: import('./types').MealLogDeleteOptions
  ): Promise<void> {
    const db = await this.getDb();
    if (!options?.gamificationState && !options?.removeGamificationEventIds?.length) {
      await db.run('DELETE FROM meal_logs WHERE id = ?', [id]);
      return;
    }
    const set: capSQLiteSet[] = [{ statement: 'DELETE FROM meal_logs WHERE id = ?', values: [id] }];
    if (options.gamificationState) {
      set.push({
        statement: 'INSERT OR REPLACE INTO gamification_state (id, payload_json) VALUES (?, ?)',
        values: ['default', JSON.stringify(options.gamificationState)],
      });
    }
    for (const evId of options.removeGamificationEventIds ?? []) {
      set.push({
        statement: 'DELETE FROM gamification_events WHERE id = ?',
        values: [evId],
      });
    }
    await db.executeSet(set, true);
  }

  async getMealLogs(fromDate?: string, toDate?: string): Promise<MealLog[]> {
    const db = await this.getDb();
    const { clause, params } = buildDateWhere(fromDate, toDate);
    const res = await db.query(
      `SELECT payload_json FROM meal_logs ${clause} ORDER BY date ASC, logged_at ASC`,
      params
    );
    return parseRows<MealLog>(res.values);
  }

  async saveMealFavorite(favorite: MealFavorite): Promise<void> {
    const db = await this.getDb();
    await db.run('INSERT OR REPLACE INTO meal_favorites (id, payload_json) VALUES (?, ?)', [
      favorite.id,
      JSON.stringify(favorite),
    ]);
  }

  async deleteMealFavorite(id: string): Promise<void> {
    const db = await this.getDb();
    await db.run('DELETE FROM meal_favorites WHERE id = ?', [id]);
  }

  async getMealFavorites(): Promise<MealFavorite[]> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM meal_favorites');
    return parseRows<MealFavorite>(res.values).sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  async enqueuePendingAiItem(item: PendingAiQueueItem): Promise<void> {
    const db = await this.getDb();
    await db.run(
      'INSERT OR REPLACE INTO pending_ai_queue (id, created_at, payload_json) VALUES (?, ?, ?)',
      [item.id, item.created_at, JSON.stringify(item)]
    );
  }

  async updatePendingAiItem(item: PendingAiQueueItem): Promise<void> {
    await this.enqueuePendingAiItem(item);
  }

  async removePendingAiItem(id: string): Promise<void> {
    const db = await this.getDb();
    await db.run('DELETE FROM pending_ai_queue WHERE id = ?', [id]);
  }

  async getPendingAiQueue(): Promise<PendingAiQueueItem[]> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM pending_ai_queue ORDER BY created_at ASC');
    return parseRows<PendingAiQueueItem>(res.values);
  }

  async saveHydrationLog(log: HydrationLog): Promise<void> {
    const db = await this.getDb();
    await db.run(
      'INSERT OR REPLACE INTO hydration_logs (id, date, logged_at, payload_json) VALUES (?, ?, ?, ?)',
      [log.id, log.date.slice(0, 10), log.logged_at, JSON.stringify(log)]
    );
  }

  async deleteHydrationLog(id: string): Promise<void> {
    const db = await this.getDb();
    await db.run('DELETE FROM hydration_logs WHERE id = ?', [id]);
  }

  async getHydrationLogs(fromDate?: string, toDate?: string): Promise<HydrationLog[]> {
    const db = await this.getDb();
    const { clause, params } = buildDateWhere(fromDate, toDate);
    const res = await db.query(
      `SELECT payload_json FROM hydration_logs ${clause} ORDER BY date ASC, logged_at ASC`,
      params
    );
    return parseRows<HydrationLog>(res.values);
  }

  async saveSleepLog(log: SleepLog): Promise<void> {
    const db = await this.getDb();
    await db.run('INSERT OR REPLACE INTO sleep_logs (date, payload_json) VALUES (?, ?)', [
      log.date.slice(0, 10),
      JSON.stringify(log),
    ]);
  }

  async getSleepLogs(fromDate?: string, toDate?: string): Promise<SleepLog[]> {
    const db = await this.getDb();
    const { clause, params } = buildDateWhere(fromDate, toDate);
    const res = await db.query(
      `SELECT payload_json FROM sleep_logs ${clause} ORDER BY date ASC`,
      params
    );
    return parseRows<SleepLog>(res.values);
  }

  async saveDailyCheckin(log: DailyCheckinLog): Promise<void> {
    const db = await this.getDb();
    await db.run('INSERT OR REPLACE INTO daily_checkins (date, payload_json) VALUES (?, ?)', [
      log.date.slice(0, 10),
      JSON.stringify(log),
    ]);
  }

  async getDailyCheckins(fromDate?: string, toDate?: string): Promise<DailyCheckinLog[]> {
    const db = await this.getDb();
    const { clause, params } = buildDateWhere(fromDate, toDate);
    const res = await db.query(
      `SELECT payload_json FROM daily_checkins ${clause} ORDER BY date ASC`,
      params
    );
    return parseRows<DailyCheckinLog>(res.values);
  }

  async getGamificationState(): Promise<GamificationState> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM gamification_state WHERE id = ?', [
      'default',
    ]);
    return parseRows<GamificationState>(res.values)[0] ?? createDefaultGamificationState();
  }

  async saveGamificationState(state: GamificationState): Promise<void> {
    const db = await this.getDb();
    await db.run('INSERT OR REPLACE INTO gamification_state (id, payload_json) VALUES (?, ?)', [
      'default',
      JSON.stringify(state),
    ]);
  }

  async addGamificationEvent(event: GamificationEvent): Promise<void> {
    const db = await this.getDb();
    await db.run(
      'INSERT OR REPLACE INTO gamification_events (id, created_at, payload_json) VALUES (?, ?, ?)',
      [event.id, event.created_at, JSON.stringify(event)]
    );
  }

  async saveGamificationAward(state: GamificationState, event: GamificationEvent): Promise<void> {
    const db = await this.getDb();
    await db.executeSet(
      [
        {
          statement: 'INSERT OR REPLACE INTO gamification_state (id, payload_json) VALUES (?, ?)',
          values: ['default', JSON.stringify(state)],
        },
        {
          statement:
            'INSERT OR REPLACE INTO gamification_events (id, created_at, payload_json) VALUES (?, ?, ?)',
          values: [event.id, event.created_at, JSON.stringify(event)],
        },
      ],
      true
    );
  }

  async getGamificationEvents(): Promise<GamificationEvent[]> {
    const db = await this.getDb();
    const res = await db.query(
      'SELECT payload_json FROM gamification_events ORDER BY created_at DESC'
    );
    return parseRows<GamificationEvent>(res.values);
  }

  async saveAvatarInsight(insight: AvatarInsight): Promise<void> {
    const db = await this.getDb();
    await db.run(
      'INSERT OR REPLACE INTO avatar_insights (id, created_at, payload_json) VALUES (?, ?, ?)',
      [insight.id, insight.created_at, JSON.stringify(insight)]
    );
  }

  async getAvatarInsights(limit?: number): Promise<AvatarInsight[]> {
    const db = await this.getDb();
    const sql =
      typeof limit === 'number'
        ? 'SELECT payload_json FROM avatar_insights ORDER BY created_at DESC LIMIT ?'
        : 'SELECT payload_json FROM avatar_insights ORDER BY created_at DESC';
    const res = await db.query(sql, typeof limit === 'number' ? [limit] : []);
    return parseRows<AvatarInsight>(res.values);
  }

  async saveActiveTimer(timer: ActiveTimerSnapshot): Promise<void> {
    const db = await this.getDb();
    await db.run('INSERT OR REPLACE INTO active_timers (id, payload_json) VALUES (?, ?)', [
      'active',
      JSON.stringify(timer),
    ]);
  }

  async getActiveTimer(): Promise<ActiveTimerSnapshot | null> {
    const db = await this.getDb();
    const res = await db.query('SELECT payload_json FROM active_timers WHERE id = ?', ['active']);
    return parseRows<ActiveTimerSnapshot>(res.values)[0] ?? null;
  }

  async clearActiveTimer(): Promise<void> {
    const db = await this.getDb();
    await db.run('DELETE FROM active_timers WHERE id = ?', ['active']);
  }

  async saveProgressPhoto(photo: ProgressPhotoRecord): Promise<void> {
    const db = await this.getDb();
    await db.run(
      `INSERT OR REPLACE INTO progress_photos (id, date, taken_at, payload_json) VALUES (?, ?, ?, ?)`,
      [photo.id, photo.date.slice(0, 10), photo.taken_at, JSON.stringify(photo)]
    );
  }

  async deleteProgressPhoto(id: string): Promise<void> {
    const db = await this.getDb();
    await db.run(`DELETE FROM progress_photos WHERE id = ?`, [id]);
  }

  async getProgressPhotos(): Promise<ProgressPhotoRecord[]> {
    const db = await this.getDb();
    const res = await db.query(
      `SELECT payload_json FROM progress_photos ORDER BY date ASC, taken_at ASC`
    );
    return parseRows<ProgressPhotoRecord>(res.values);
  }

  async exportSnapshot(): Promise<HyproDatabaseSnapshot> {
    const [
      user_profile,
      plan_versions,
      disabled_exercises,
      clinical_flags,
      workout_sessions,
      exercise_executions,
      set_logs,
      cardio_logs,
      meal_logs,
      meal_favorites,
      pending_ai_queue,
      hydration_logs,
      sleep_logs,
      daily_checkins,
      gamification_state,
      gamification_events,
      avatar_insights,
      progress_photos,
      active_timer,
    ] = await Promise.all([
      this.getUserProfile(),
      this.getPlanVersions(),
      this.getDisabledExercises(),
      this.getClinicalFlags(),
      this.getWorkoutSessions(),
      this.getAllExerciseExecutions(),
      this.getAllSetLogs(),
      this.getCardioLogs(),
      this.getMealLogs(),
      this.getMealFavorites(),
      this.getPendingAiQueue(),
      this.getHydrationLogs(),
      this.getSleepLogs(),
      this.getDailyCheckins(),
      this.getGamificationState(),
      this.getGamificationEvents(),
      this.getAvatarInsights(),
      this.getProgressPhotos(),
      this.getActiveTimer(),
    ]);

    return {
      user_profile,
      plan_versions,
      disabled_exercises,
      clinical_flags,
      workout_sessions,
      exercise_executions,
      set_logs,
      cardio_logs,
      meal_logs,
      meal_favorites,
      pending_ai_queue,
      hydration_logs,
      sleep_logs,
      daily_checkins,
      gamification_state,
      gamification_events,
      avatar_insights,
      progress_photos,
      active_timer,
    };
  }

  async replaceAllData(snapshot: HyproDatabaseSnapshot): Promise<void> {
    const db = await this.getDb();
    const statements: capSQLiteSet[] = [];

    for (const table of ALL_TABLES) {
      statements.push({ statement: `DELETE FROM ${table}`, values: [] });
    }

    if (snapshot.user_profile) {
      statements.push({
        statement: 'INSERT INTO user_profile (id, payload_json) VALUES (?, ?)',
        values: ['default', JSON.stringify(snapshot.user_profile)],
      });
    }
    for (const pv of snapshot.plan_versions) {
      statements.push({
        statement:
          'INSERT INTO plan_versions (id, version, is_active, payload_json) VALUES (?, ?, ?, ?)',
        values: [pv.id, pv.version, pv.is_active ? 1 : 0, JSON.stringify(pv)],
      });
    }
    for (const d of snapshot.disabled_exercises) {
      statements.push({
        statement: 'INSERT INTO disabled_exercises (exercicio_id, payload_json) VALUES (?, ?)',
        values: [d.exercicio_id, JSON.stringify(d)],
      });
    }
    for (const cf of snapshot.clinical_flags) {
      statements.push({
        statement: 'INSERT INTO clinical_flags (exercicio_id, payload_json) VALUES (?, ?)',
        values: [cf.exercicio_id, JSON.stringify(cf)],
      });
    }
    for (const ws of snapshot.workout_sessions) {
      statements.push({
        statement:
          'INSERT INTO workout_sessions (id, date, started_at, payload_json) VALUES (?, ?, ?, ?)',
        values: [ws.id, ws.date.slice(0, 10), ws.started_at, JSON.stringify(ws)],
      });
    }
    for (const ex of snapshot.exercise_executions) {
      statements.push({
        statement:
          'INSERT INTO exercise_executions (id, session_id, ordem_executada, payload_json) VALUES (?, ?, ?, ?)',
        values: [ex.id, ex.session_id, ex.ordem_executada, JSON.stringify(ex)],
      });
    }
    for (const s of snapshot.set_logs) {
      statements.push({
        statement:
          'INSERT INTO set_logs (id, exercise_execution_id, set_index, payload_json) VALUES (?, ?, ?, ?)',
        values: [s.id, s.exercise_execution_id, s.set_index, JSON.stringify(s)],
      });
    }
    for (const c of snapshot.cardio_logs) {
      statements.push({
        statement:
          'INSERT INTO cardio_logs (id, date, started_at, payload_json) VALUES (?, ?, ?, ?)',
        values: [c.id, c.date.slice(0, 10), c.started_at, JSON.stringify(c)],
      });
    }
    for (const m of snapshot.meal_logs) {
      statements.push({
        statement:
          'INSERT INTO meal_logs (id, date, logged_at, payload_json) VALUES (?, ?, ?, ?)',
        values: [m.id, m.date.slice(0, 10), m.logged_at, JSON.stringify(m)],
      });
    }
    for (const f of snapshot.meal_favorites) {
      statements.push({
        statement: 'INSERT INTO meal_favorites (id, payload_json) VALUES (?, ?)',
        values: [f.id, JSON.stringify(f)],
      });
    }
    for (const q of snapshot.pending_ai_queue) {
      statements.push({
        statement:
          'INSERT INTO pending_ai_queue (id, created_at, payload_json) VALUES (?, ?, ?)',
        values: [q.id, q.created_at, JSON.stringify(q)],
      });
    }
    for (const h of snapshot.hydration_logs) {
      statements.push({
        statement:
          'INSERT INTO hydration_logs (id, date, logged_at, payload_json) VALUES (?, ?, ?, ?)',
        values: [h.id, h.date.slice(0, 10), h.logged_at, JSON.stringify(h)],
      });
    }
    for (const sl of snapshot.sleep_logs) {
      statements.push({
        statement: 'INSERT INTO sleep_logs (date, payload_json) VALUES (?, ?)',
        values: [sl.date.slice(0, 10), JSON.stringify(sl)],
      });
    }
    for (const dc of snapshot.daily_checkins) {
      statements.push({
        statement: 'INSERT INTO daily_checkins (date, payload_json) VALUES (?, ?)',
        values: [dc.date.slice(0, 10), JSON.stringify(dc)],
      });
    }
    statements.push({
      statement: 'INSERT INTO gamification_state (id, payload_json) VALUES (?, ?)',
      values: ['default', JSON.stringify(snapshot.gamification_state ?? createDefaultGamificationState())],
    });
    for (const ge of snapshot.gamification_events) {
      statements.push({
        statement:
          'INSERT INTO gamification_events (id, created_at, payload_json) VALUES (?, ?, ?)',
        values: [ge.id, ge.created_at, JSON.stringify(ge)],
      });
    }
    for (const ai of snapshot.avatar_insights) {
      statements.push({
        statement:
          'INSERT INTO avatar_insights (id, created_at, payload_json) VALUES (?, ?, ?)',
        values: [ai.id, ai.created_at, JSON.stringify(ai)],
      });
    }
    for (const photo of snapshot.progress_photos ?? []) {
      statements.push({
        statement:
          'INSERT INTO progress_photos (id, date, taken_at, payload_json) VALUES (?, ?, ?, ?)',
        values: [photo.id, photo.date.slice(0, 10), photo.taken_at, JSON.stringify(photo)],
      });
    }
    if (snapshot.active_timer) {
      statements.push({
        statement: 'INSERT INTO active_timers (id, payload_json) VALUES (?, ?)',
        values: ['active', JSON.stringify(snapshot.active_timer)],
      });
    }

    await db.executeSet(statements, true);
  }

  async clearAll(): Promise<void> {
    const db = await this.getDb();
    const statements: capSQLiteSet[] = ALL_TABLES.map((table) => ({
      statement: `DELETE FROM ${table}`,
      values: [],
    }));
    await db.executeSet(statements, true);
  }
}

let lastActiveRepository: HyproRepository | null = null;

/**
 * Factory returning native Capacitor SQLite repository on Android/iOS and IndexedDB/memory repository on Web/PWA/tests.
 */
export function createHyproRepository(): HyproRepository {
  lastActiveRepository = Capacitor.isNativePlatform()
    ? new SqliteHyproRepository()
    : new WebHyproRepository({ dbName: accountStorageName('hypro_local_db') });
  return lastActiveRepository;
}

export async function closeActiveRepository(): Promise<void> {
  if (!lastActiveRepository?.closeConnection) return;
  await lastActiveRepository.closeConnection();
  lastActiveRepository = null;
}
