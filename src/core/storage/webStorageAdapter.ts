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
  createEmptyDatabaseSnapshot,
  type ClinicalFlagRecord,
  type HyproDatabaseSnapshot,
  type HyproRepository,
} from './types';

export interface WebHyproRepositoryOptions {
  dbName?: string;
  forceMemory?: boolean;
}

const IDB_STORE_NAME = 'hypro_state';
const IDB_SNAPSHOT_KEY = 'snapshot_v1';

function matchesDateRange(date: string, fromDate?: string, toDate?: string): boolean {
  const d = date.slice(0, 10);
  if (fromDate && d < fromDate.slice(0, 10)) return false;
  if (toDate && d > toDate.slice(0, 10)) return false;
  return true;
}

function upsertByKey<T>(list: T[], item: T, keyFn: (x: T) => string): T[] {
  const key = keyFn(item);
  const idx = list.findIndex((existing) => keyFn(existing) === key);
  if (idx >= 0) {
    const next = [...list];
    next[idx] = item;
    return next;
  }
  return [...list, item];
}

/**
 * Computes the latest working load (`carga_kg`) per canonical exercise ID from stored sessions,
 * executions, and sets (ignoring warmups, skipped sets, `concluido_direto`, and swaps).
 */
export function computeLastWorkingLoads(
  sessions: WorkoutSessionLog[],
  executions: ExerciseExecutionLog[],
  sets: SetLog[]
): Record<string, number> {
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const execById = new Map(executions.map((e) => [e.id, e]));

  const latestByExercise = new Map<string, { sortKey: string; loadKg: number }>();

  for (const s of sets) {
    if (s.tipo_serie !== 'trabalho' || s.status_serie === 'pulada' || s.carga_kg === null || s.carga_kg <= 0) {
      continue;
    }
    const exec = execById.get(s.exercise_execution_id);
    if (!exec || exec.concluido_direto) continue;

    const session = sessionById.get(exec.session_id);
    if (session && (session.status === 'abandoned' || session.override_type_applied === 'deload')) {
      continue;
    }

    const exerciseId = exec.substituted_exercicio_id ?? exec.exercicio_id;
    const sessionSort = session ? `${session.date}T${session.started_at}` : s.started_at;
    const sortKey = `${sessionSort}:${String(s.set_index).padStart(3, '0')}`;

    const prev = latestByExercise.get(exerciseId);
    if (!prev || sortKey >= prev.sortKey) {
      latestByExercise.set(exerciseId, { sortKey, loadKg: s.carga_kg });
    }
  }

  const result: Record<string, number> = {};
  for (const [exId, entry] of latestByExercise.entries()) {
    result[exId] = entry.loadKg;
  }
  return result;
}

/**
 * IndexedDB-backed local-first repository with transparent in-memory fallback
 * (works seamlessly in Browser, PWA, and Vitest jsdom).
 */
export class WebHyproRepository implements HyproRepository {
  private readonly dbName: string;
  private readonly useIndexedDb: boolean;
  private memorySnapshot: HyproDatabaseSnapshot = createEmptyDatabaseSnapshot();
  private loadPromise: Promise<void> | null = null;
  private loadError: Error | null = null;
  private pendingWrite: Promise<void> = Promise.resolve();
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(options: WebHyproRepositoryOptions = {}) {
    this.dbName = options.dbName ?? 'hypro_local_db';
    this.useIndexedDb = !options.forceMemory && typeof indexedDB !== 'undefined';
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error ?? new Error('Falha ao abrir IndexedDB'));
      };
      request.onblocked = () => {
        this.dbPromise = null;
        reject(new Error('Banco local bloqueado por outra aba. Feche abas antigas e tente novamente.'));
      };
    });
    return this.dbPromise;
  }

  private ensureLoaded(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = (async () => {
      if (!this.useIndexedDb) return;

      try {
        const db = await this.openDb();
        const loaded = await new Promise<HyproDatabaseSnapshot | undefined>((resolve, reject) => {
          const tx = db.transaction(IDB_STORE_NAME, 'readonly');
          const req = tx.objectStore(IDB_STORE_NAME).get(IDB_SNAPSHOT_KEY);
          req.onsuccess = () => resolve(req.result as HyproDatabaseSnapshot | undefined);
          req.onerror = () => reject(req.error);
        });
        if (loaded) {
          this.memorySnapshot = { ...createEmptyDatabaseSnapshot(), ...structuredClone(loaded) };
        }
        this.loadError = null;
      } catch (error) {
        // Keep loadError visible and clear loadPromise so an explicit retry can re-attempt reading.
        this.loadError = error instanceof Error ? error : new Error('Falha ao carregar o histórico local.');
        this.loadPromise = null;
      }
    })();
    return this.loadPromise;
  }

  getLoadError(): Error | null {
    return this.loadError;
  }

  async closeConnection(): Promise<void> {
    if (!this.dbPromise) return;
    try {
      const db = await this.dbPromise;
      db.close();
    } catch {
      /* ignore close errors */
    } finally {
      this.dbPromise = null;
    }
  }

  private queueWrite(write: () => Promise<void>): Promise<void> {
    const result = this.pendingWrite.then(write);
    this.pendingWrite = result.catch(() => {});
    return result;
  }

  private async writeSnapshot(
    snapshot: HyproDatabaseSnapshot,
    planVersions = snapshot.plan_versions
  ): Promise<void> {
    if (!this.useIndexedDb) return;
    if (this.loadError) throw this.loadError;
    const db = await this.openDb();
    // IndexedDB clones the payload synchronously when put is called.
    const payload = { ...snapshot, plan_versions: planVersions };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Gravação no IndexedDB cancelada.'));
      tx.objectStore(IDB_STORE_NAME).put(payload, IDB_SNAPSHOT_KEY);
    });
  }

  private async mutateSnapshot(
    updater: (current: HyproDatabaseSnapshot) => HyproDatabaseSnapshot
  ): Promise<void> {
    await this.ensureLoaded();
    await this.queueWrite(async () => {
      const next = updater(this.memorySnapshot);
      await this.writeSnapshot(next);
      this.memorySnapshot = next;
    });
  }

  async getUserProfile(): Promise<UserProfile | null> {
    await this.ensureLoaded();
    return this.memorySnapshot.user_profile ? structuredClone(this.memorySnapshot.user_profile) : null;
  }

  async saveUserProfile(profile: UserProfile, checkin?: DailyCheckinLog): Promise<void> {
    await this.ensureLoaded();
    await this.queueWrite(async () => {
      const snapshot = this.withProfile(profile, checkin);
      await this.writeSnapshot(snapshot);
      this.memorySnapshot.user_profile = snapshot.user_profile;
      if (checkin) this.memorySnapshot.daily_checkins = snapshot.daily_checkins;
    });
  }

  private withProfile(profile: UserProfile, checkin?: DailyCheckinLog) {
    const current = this.memorySnapshot;
    return {
      ...current, user_profile: structuredClone(profile),
      daily_checkins: checkin
        ? upsertByKey(current.daily_checkins, structuredClone(checkin), c => c.date.slice(0, 10))
        : current.daily_checkins,
    };
  }

  async getPlanVersions(): Promise<PlanVersionRecord[]> {
    await this.ensureLoaded();
    return structuredClone(
      [...this.memorySnapshot.plan_versions].sort((a, b) => b.version - a.version)
    );
  }

  async getActivePlanVersion(): Promise<PlanVersionRecord | null> {
    await this.ensureLoaded();
    const active = this.memorySnapshot.plan_versions.find((p) => p.is_active);
    return active ? structuredClone(active) : null;
  }

  private async updatePlanVersions(
    update: (versions: PlanVersionRecord[]) => PlanVersionRecord[], profile?: UserProfile, checkin?: DailyCheckinLog
  ): Promise<void> {
    await this.ensureLoaded();
    await this.queueWrite(async () => {
      const versions = update(this.memorySnapshot.plan_versions);
      const snapshot = profile ? this.withProfile(profile, checkin) : this.memorySnapshot;
      await this.writeSnapshot(snapshot, versions);
      if (profile) this.memorySnapshot.user_profile = snapshot.user_profile;
      if (checkin) this.memorySnapshot.daily_checkins = snapshot.daily_checkins;
      this.memorySnapshot.plan_versions = versions;
    });
  }

  async savePlanVersion(record: PlanVersionRecord, profile?: UserProfile, checkin?: DailyCheckinLog): Promise<void> {
    const cloned = structuredClone(record);
    await this.updatePlanVersions((versions) => upsertByKey(
      cloned.is_active ? versions.map((plan) => ({ ...plan, is_active: false })) : versions,
      cloned,
      (plan) => plan.id
    ), profile, checkin);
  }

  async setActivePlanVersion(versionId: string): Promise<void> {
    await this.updatePlanVersions((versions) => {
      if (!versions.some((plan) => plan.id === versionId)) {
        throw new Error('Versão do plano não encontrada.');
      }
      return versions.map((plan) => ({
        ...plan,
        is_active: plan.id === versionId,
      }));
    });
  }

  async setExerciseDisabled(exercicioId: string, disabled: boolean, motivo = 'Desativado manualmente pelo usuário'): Promise<void> {
    await this.mutateSnapshot((current) => {
      if (disabled) {
        const record: DisabledExerciseRecord = {
          exercicio_id: exercicioId,
          motivo,
          disabled_at: new Date().toISOString(),
        };
        return {
          ...current,
          disabled_exercises: upsertByKey(current.disabled_exercises, record, (d) => d.exercicio_id),
        };
      }
      return {
        ...current,
        disabled_exercises: current.disabled_exercises.filter((d) => d.exercicio_id !== exercicioId),
      };
    });
  }

  async getDisabledExercises(): Promise<DisabledExerciseRecord[]> {
    await this.ensureLoaded();
    return structuredClone(this.memorySnapshot.disabled_exercises);
  }

  async saveClinicalFlag(flag: ClinicalFlagRecord): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      clinical_flags: upsertByKey(current.clinical_flags, structuredClone(flag), (f) => f.exercicio_id),
    }));
  }

  async deleteClinicalFlag(exercicioId: string): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      clinical_flags: current.clinical_flags.filter((f) => f.exercicio_id !== exercicioId),
    }));
  }

  async getClinicalFlags(): Promise<ClinicalFlagRecord[]> {
    await this.ensureLoaded();
    return structuredClone(this.memorySnapshot.clinical_flags);
  }

  async saveWorkoutSession(session: WorkoutSessionLog, initialExercises?: ExerciseExecutionLog[]): Promise<void> {
    await this.mutateSnapshot((current) => {
      const sessions = upsertByKey(current.workout_sessions, structuredClone(session), (s) => s.id);
      let exercises = current.exercise_executions;
      if (initialExercises) {
        exercises = initialExercises.reduce(
          (acc, row) => upsertByKey(acc, structuredClone(row), (e) => e.id),
          current.exercise_executions
        );
      }
      return { ...current, workout_sessions: sessions, exercise_executions: exercises };
    });
  }

  async deleteWorkoutSession(
    sessionId: string,
    options?: import('./types').WorkoutSessionDeleteOptions
  ): Promise<void> {
    await this.mutateSnapshot((current) => {
      const removedExecIds = new Set(
        current.exercise_executions.filter((e) => e.session_id === sessionId).map((e) => e.id)
      );
      const removedXpIds = new Set(options?.removeGamificationEventIds ?? []);
      return {
        ...current,
        workout_sessions: current.workout_sessions.filter((s) => s.id !== sessionId),
        exercise_executions: current.exercise_executions.filter((e) => e.session_id !== sessionId),
        set_logs: current.set_logs.filter((s) => !removedExecIds.has(s.exercise_execution_id)),
        active_timer: options?.clearActiveTimer ? null : current.active_timer,
        gamification_state: options?.gamificationState
          ? structuredClone(options.gamificationState)
          : current.gamification_state,
        gamification_events: removedXpIds.size
          ? current.gamification_events.filter((e) => !removedXpIds.has(e.id))
          : current.gamification_events,
        clinical_flags: options?.clinicalFlagsToReplace
          ? structuredClone(options.clinicalFlagsToReplace)
          : current.clinical_flags,
      };
    });
  }

  async getWorkoutSessions(fromDate?: string, toDate?: string): Promise<WorkoutSessionLog[]> {
    await this.ensureLoaded();
    return structuredClone(
      this.memorySnapshot.workout_sessions
        .filter((s) => matchesDateRange(s.date, fromDate, toDate))
        .sort((a, b) => a.date.localeCompare(b.date) || a.started_at.localeCompare(b.started_at))
    );
  }

  async getWorkoutSessionById(id: string): Promise<WorkoutSessionLog | null> {
    await this.ensureLoaded();
    const found = this.memorySnapshot.workout_sessions.find((s) => s.id === id);
    return found ? structuredClone(found) : null;
  }

  async saveExerciseOrder(rows: ExerciseExecutionLog[]) {
    await this.mutateSnapshot((current) => {
      const byId = new Map(rows.map((row) => [row.id, structuredClone(row)]));
      return {
        ...current,
        exercise_executions: current.exercise_executions.map((row) => byId.get(row.id) ?? row),
      };
    });
  }

  async saveExerciseExecution(execution: ExerciseExecutionLog, endTimer?: { rest?: SetLog }): Promise<void> {
    await this.mutateSnapshot((current) => {
      const exercises = upsertByKey(current.exercise_executions, structuredClone(execution), (e) => e.id);
      const validRest =
        endTimer?.rest && endTimer.rest.exercise_execution_id === execution.id
          ? endTimer.rest
          : undefined;
      return {
        ...current,
        exercise_executions: exercises,
        ...(endTimer ? { active_timer: null } : {}),
        ...(validRest ? { set_logs: upsertByKey(current.set_logs, structuredClone(validRest), (s) => s.id) } : {}),
      };
    });
  }

  async getExerciseExecutionsBySession(sessionId: string): Promise<ExerciseExecutionLog[]> {
    await this.ensureLoaded();
    return structuredClone(
      this.memorySnapshot.exercise_executions
        .filter((e) => e.session_id === sessionId)
        .sort((a, b) => a.ordem_executada - b.ordem_executada)
    );
  }

  async getAllExerciseExecutions(): Promise<ExerciseExecutionLog[]> {
    await this.ensureLoaded();
    return structuredClone(this.memorySnapshot.exercise_executions);
  }

  async saveSetLog(setLog: SetLog): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      set_logs: upsertByKey(current.set_logs, structuredClone(setLog), (s) => s.id),
    }));
  }

  async deleteSetLog(id: string): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      set_logs: current.set_logs.filter((s) => s.id !== id),
    }));
  }

  async getSetLogsByExecution(executionId: string): Promise<SetLog[]> {
    await this.ensureLoaded();
    return structuredClone(
      this.memorySnapshot.set_logs
        .filter((s) => s.exercise_execution_id === executionId)
        .sort((a, b) => a.set_index - b.set_index)
    );
  }

  async getAllSetLogs(): Promise<SetLog[]> {
    await this.ensureLoaded();
    return structuredClone(this.memorySnapshot.set_logs);
  }

  async getLastWorkingLoadsByExercise(): Promise<Record<string, number>> {
    await this.ensureLoaded();
    return computeLastWorkingLoads(
      this.memorySnapshot.workout_sessions,
      this.memorySnapshot.exercise_executions,
      this.memorySnapshot.set_logs
    );
  }

  async saveCardioLog(log: CardioLog): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      cardio_logs: upsertByKey(current.cardio_logs, structuredClone(log), (c) => c.id),
    }));
  }

  async getCardioLogs(fromDate?: string, toDate?: string): Promise<CardioLog[]> {
    await this.ensureLoaded();
    return structuredClone(
      this.memorySnapshot.cardio_logs
        .filter((c) => matchesDateRange(c.date, fromDate, toDate))
        .sort((a, b) => a.date.localeCompare(b.date) || a.started_at.localeCompare(b.started_at))
    );
  }

  async saveMealLog(log: MealLog): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      meal_logs: upsertByKey(current.meal_logs, structuredClone(log), (m) => m.id),
    }));
  }

  async deleteMealLog(
    id: string,
    options?: import('./types').MealLogDeleteOptions
  ): Promise<void> {
    await this.mutateSnapshot((current) => {
      const removedEventIds = options?.removeGamificationEventIds
        ? new Set(options.removeGamificationEventIds)
        : null;
      return {
        ...current,
        meal_logs: current.meal_logs.filter((m) => m.id !== id),
        gamification_state: options?.gamificationState
          ? structuredClone(options.gamificationState)
          : current.gamification_state,
        gamification_events: removedEventIds
          ? current.gamification_events.filter((ev) => !removedEventIds.has(ev.id))
          : current.gamification_events,
      };
    });
  }

  async getMealLogs(fromDate?: string, toDate?: string): Promise<MealLog[]> {
    await this.ensureLoaded();
    return structuredClone(
      this.memorySnapshot.meal_logs
        .filter((m) => matchesDateRange(m.date, fromDate, toDate))
        .sort((a, b) => a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) || a.logged_at.localeCompare(b.logged_at))
    );
  }

  async saveMealFavorite(favorite: MealFavorite): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      meal_favorites: upsertByKey(current.meal_favorites, structuredClone(favorite), (f) => f.id),
    }));
  }

  async deleteMealFavorite(id: string): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      meal_favorites: current.meal_favorites.filter((f) => f.id !== id),
    }));
  }

  async getMealFavorites(): Promise<MealFavorite[]> {
    await this.ensureLoaded();
    return structuredClone(
      [...this.memorySnapshot.meal_favorites].sort((a, b) => a.created_at.localeCompare(b.created_at))
    );
  }

  async enqueuePendingAiItem(item: PendingAiQueueItem): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      pending_ai_queue: upsertByKey(current.pending_ai_queue, structuredClone(item), (q) => q.id),
    }));
  }

  async updatePendingAiItem(item: PendingAiQueueItem): Promise<void> {
    await this.enqueuePendingAiItem(item);
  }

  async removePendingAiItem(id: string): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      pending_ai_queue: current.pending_ai_queue.filter((q) => q.id !== id),
    }));
  }

  async getPendingAiQueue(): Promise<PendingAiQueueItem[]> {
    await this.ensureLoaded();
    return structuredClone(
      [...this.memorySnapshot.pending_ai_queue].sort((a, b) => a.created_at.localeCompare(b.created_at))
    );
  }

  async saveHydrationLog(log: HydrationLog): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      hydration_logs: upsertByKey(current.hydration_logs, structuredClone(log), (h) => h.id),
    }));
  }

  async deleteHydrationLog(id: string): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      hydration_logs: current.hydration_logs.filter((h) => h.id !== id),
    }));
  }

  async getHydrationLogs(fromDate?: string, toDate?: string): Promise<HydrationLog[]> {
    await this.ensureLoaded();
    return structuredClone(
      this.memorySnapshot.hydration_logs
        .filter((h) => matchesDateRange(h.date, fromDate, toDate))
        .sort((a, b) => a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) || a.logged_at.localeCompare(b.logged_at))
    );
  }

  async saveSleepLog(log: SleepLog): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      sleep_logs: upsertByKey(current.sleep_logs, structuredClone(log), (s) => s.date.slice(0, 10)),
    }));
  }

  async getSleepLogs(fromDate?: string, toDate?: string): Promise<SleepLog[]> {
    await this.ensureLoaded();
    return structuredClone(
      this.memorySnapshot.sleep_logs
        .filter((s) => matchesDateRange(s.date, fromDate, toDate))
        .sort((a, b) => a.date.localeCompare(b.date))
    );
  }

  async saveDailyCheckin(log: DailyCheckinLog): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      daily_checkins: upsertByKey(current.daily_checkins, structuredClone(log), (c) => c.date.slice(0, 10)),
    }));
  }

  async getDailyCheckins(fromDate?: string, toDate?: string): Promise<DailyCheckinLog[]> {
    await this.ensureLoaded();
    return structuredClone(
      this.memorySnapshot.daily_checkins
        .filter((c) => matchesDateRange(c.date, fromDate, toDate))
        .sort((a, b) => a.date.localeCompare(b.date))
    );
  }

  async getGamificationState(): Promise<GamificationState> {
    await this.ensureLoaded();
    return structuredClone(this.memorySnapshot.gamification_state);
  }

  async saveGamificationState(state: GamificationState): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      gamification_state: structuredClone(state),
    }));
  }

  async addGamificationEvent(event: GamificationEvent): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      gamification_events: upsertByKey(current.gamification_events, structuredClone(event), (e) => e.id),
    }));
  }

  async saveGamificationAward(state: GamificationState, event: GamificationEvent): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      gamification_state: structuredClone(state),
      gamification_events: upsertByKey(current.gamification_events, structuredClone(event), (e) => e.id),
    }));
  }

  async getGamificationEvents(): Promise<GamificationEvent[]> {
    await this.ensureLoaded();
    return structuredClone(
      [...this.memorySnapshot.gamification_events].sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      )
    );
  }

  async saveAvatarInsight(insight: AvatarInsight): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      avatar_insights: upsertByKey(current.avatar_insights, structuredClone(insight), (i) => i.id),
    }));
  }

  async getAvatarInsights(limit?: number): Promise<AvatarInsight[]> {
    await this.ensureLoaded();
    const sorted = [...this.memorySnapshot.avatar_insights].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
    return structuredClone(typeof limit === 'number' ? sorted.slice(0, limit) : sorted);
  }

  async saveProgressPhoto(photo: ProgressPhotoRecord): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      progress_photos: upsertByKey(current.progress_photos ?? [], structuredClone(photo), (p) => p.id),
    }));
  }

  async deleteProgressPhoto(id: string): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      progress_photos: (current.progress_photos ?? []).filter((p) => p.id !== id),
    }));
  }

  async getProgressPhotos(): Promise<ProgressPhotoRecord[]> {
    await this.ensureLoaded();
    return structuredClone(
      [...(this.memorySnapshot.progress_photos ?? [])].sort(
        (a, b) => a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) || a.taken_at.localeCompare(b.taken_at)
      )
    );
  }

  async saveActiveTimer(timer: ActiveTimerSnapshot): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      active_timer: structuredClone(timer),
    }));
  }

  async getActiveTimer(): Promise<ActiveTimerSnapshot | null> {
    await this.ensureLoaded();
    return this.memorySnapshot.active_timer ? structuredClone(this.memorySnapshot.active_timer) : null;
  }

  async clearActiveTimer(): Promise<void> {
    await this.mutateSnapshot((current) => ({
      ...current,
      active_timer: null,
    }));
  }

  async exportSnapshot(): Promise<HyproDatabaseSnapshot> {
    await this.ensureLoaded();
    return structuredClone(this.memorySnapshot);
  }

  async replaceAllData(snapshot: HyproDatabaseSnapshot): Promise<void> {
    await this.mutateSnapshot(() => ({ ...createEmptyDatabaseSnapshot(), ...structuredClone(snapshot) }));
  }

  async clearAll(): Promise<void> {
    await this.mutateSnapshot(() => createEmptyDatabaseSnapshot());
  }
}
