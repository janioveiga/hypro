import { isDoubleProgressionReady } from '@/core/engine/metricsEngine';
import {withMeasurements} from '@/core/engine/measurements';
import { measurementKeys, type MeasurementPatch } from '@/core/types/measurements';
import { planFields } from "@/core/storage/exportFields";
import { reviewStart, reviewIsDue, schedule } from '@/core/engine/reviewSchedule';
import {profileFromProtocol,type ExportScope,type RestoreMode} from '@/core/storage/backupScopes';
import {keys as preferenceKeys, readSettings} from '@/core/storage/profileSettings';
import { switchPage } from "@/components/pageTransition";
import {clientFor, decodeConnection, testConnection} from '@/core/ai/provider';
import type { HistoryEdit } from '@/core/engine/history';
import { createReviewPacket } from '@/core/engine/reviewPacket';
import { accountStorageName } from '@/core/storage/localAccounts';
import { safeGetItem, safeRemoveItem, safeSetItem } from '@/core/utils/safeStorage';
import { genId, getTodayIsoLocal, shiftIsoDays as addDaysIso } from '@/core/utils/timeAndId';
import { parseProposal } from '@/core/engine/protocolExchange';
import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { BayGymAvatarId } from '@/components/avatar/BayGymAvatars';
import {
  DEFAULT_FAST_MODEL,
  DEFAULT_PROTOCOL_MODEL,
  estimateMealFromPhotoOrText,
  generateInitialProtocol,
  processPendingMealQueue,
  queueOfflineMealEstimation,
  replanFromProfile,
  runPeriodicReview,
  type MealEstimationResult,
} from '@/core/ai';
import { createDemoPlanoAtivoV1_1 } from '@/core/catalog/demoPlan';
import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import {
  computeDailyThemeMode,
  computeElapsedTimerSec,
  computeLevelFromXp,
  computeReviewAggregates,
  computeWorkoutElapsedMs,
  computeWorkoutXp,
  evaluatePainGate,
  resolveDailyPlan,
  resolvePrescribedSessionForDate,
  upgradeV1ToV1_1,
  validatePlanoAtivo,
  type PainGateAdvisory,
  type PhysiologicalThemeMode,
  type ResolvedDayPlan,
  type ResolvedSession,
  type ReviewAggregates,
} from '@/core/engine';
import {
  createDefaultGamificationState,
  createHyproRepository,
  computeLastWorkingLoads,
  exportBackupJson,
  secureKeyStore,
  validateAndImportBackupJson,
  type BackupImportSummary,
  type HyproRepository,
} from '@/core/storage';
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
  ProgressPhotoAngle,
  ProgressPhotoRecord,
  SetLog,
  SleepLog,
  UserProfile,
  WorkoutSessionLog,
} from '@/core/types/logs';
import type { DailyNutritionTarget, PlanoAtivo } from '@/core/types/protocol';

export { getTodayIsoLocal };

export type BayGymTabId = 'biblioteca' | 'historico' | 'treino' | 'cardio' | 'macros' | 'agua' | 'sono' | 'checkin' | 'metricas' | 'protocolo' | 'perfil';

const AVATAR_STORAGE_KEY = accountStorageName('baygym_avatar_id');
const LAST_EXERCISE_KEY = accountStorageName('gymbay.lastExercise.v1');
const REST_NOTIFICATION_ID = 42001;

type LastExercisePointer = { sessionId: string; executionId: string };
function readLastExercise(): LastExercisePointer | null {
  try {
    const raw = safeGetItem(LAST_EXERCISE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.sessionId === 'string' && typeof parsed?.executionId === 'string') {
      return { sessionId: parsed.sessionId, executionId: parsed.executionId };
    }
  } catch {
    /* ignore malformed pointer */
  }
  return null;
}
function writeLastExercise(pointer: LastExercisePointer | null): void {
  if (!pointer) safeRemoveItem(LAST_EXERCISE_KEY);
  else safeSetItem(LAST_EXERCISE_KEY, JSON.stringify(pointer));
}

export function getLastExerciseForSession(sessionId: string): string | null {
  const pointer = readLastExercise();
  return pointer?.sessionId === sessionId ? pointer.executionId : null;
}

let repoInstance: HyproRepository | null = null;
function getRepo(): HyproRepository {
  if (!repoInstance) {
    repoInstance = createHyproRepository();
  }
  return repoInstance;
}

export function setBayGymRepositoryForTesting(repo: HyproRepository | null): void {
  repoInstance = repo;
}

// Only seed the intake date. A later edit in Medidas takes precedence over a
// repeated export, and blank intake fields must not clear unrelated day data.
async function intakeCheckin(profile: UserProfile, previous: UserProfile | null) {
  const baseline = profile.medidas_iniciais;
  const before = previous?.medidas_iniciais;
  const date = baseline?.date ?? before?.date;
  if (!date) return;
  const [row] = await getRepo().getDailyCheckins(date, date);
  const patch: MeasurementPatch = {};
  for (const key of measurementKeys) {
    const oldValue = before?.date === date ? before[key] : null;
    const value = baseline?.[key] ?? null;
    if (value !== oldValue && (row?.[key] ?? null) === oldValue) patch[key] = value;
  }
  if (Object.keys(patch).length) return withMeasurements(row, date, getTodayIsoLocal(), patch);
}

function readStoredAvatar(): BayGymAvatarId {
  const val = safeGetItem(AVATAR_STORAGE_KEY) as BayGymAvatarId | null;
  return val || 'care';
}

function persistStoredAvatar(id: BayGymAvatarId): void {
  safeSetItem(AVATAR_STORAGE_KEY, id);
}

export async function triggerBayHaptic(kind: 'light' | 'medium' | 'heavy' = 'medium'): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      const style =
        kind === 'light'
          ? ImpactStyle.Light
          : kind === 'heavy'
            ? ImpactStyle.Heavy
            : ImpactStyle.Medium;
      await Haptics.impact({ style });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'heavy' ? 40 : kind === 'medium' ? 22 : 12);
    }
  } catch {
    // safe no-op on unsupported environments
  }
}

const REST_NOTIFICATION_CHANNEL_ID = 'gymbay_rest_timer';
let restChannelReady = false;

export async function scheduleRestEndNotification(
  delaySec: number,
  exerciseName: string
): Promise<void> {
  if (delaySec <= 0) return;
  try {
    if (!Capacitor.isNativePlatform()) return;
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return;
    }
    if (!restChannelReady && Capacitor.getPlatform() === 'android') {
      try {
        await LocalNotifications.createChannel({
          id: REST_NOTIFICATION_CHANNEL_ID,
          name: 'Descanso entre séries',
          description: 'Aviso ao concluir o descanso entre séries do treino',
          importance: 4,
          vibration: true,
        });
        restChannelReady = true;
      } catch {
        // Leave restChannelReady false so the next notification retries channel creation.
      }
    }
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_NOTIFICATION_ID,
          channelId: REST_NOTIFICATION_CHANNEL_ID,
          title: 'GymBay — Descanso concluído!',
          body: `Hora da próxima série de ${exerciseName}.`,
          schedule: {
            at: new Date(Date.now() + delaySec * 1000),
            allowWhileIdle: true,
          },
          extra: { kind: 'rest' },
          smallIcon: 'ic_stat_gymbay',
        },
      ],
    });
  } catch {
    // safe no-op on Web/jsdom
  }
}

export async function getExactAlarmStatus(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return 'unsupported';
  try {
    const status = await LocalNotifications.checkExactNotificationSetting();
    if (status.exact_alarm === 'granted') return 'granted';
    if (status.exact_alarm === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function openExactAlarmSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch {
    // ignore on older Android versions without exact alarm settings screen
  }
}

export async function cancelRestEndNotification(): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) return;
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] });
  } catch {
    // safe no-op
  }
}

const CARDIO_NOTIFICATION_ID = 42002;

export async function scheduleCardioEndNotification(
  delaySec: number,
  modalidade: string
): Promise<void> {
  if (delaySec <= 0) return;
  try {
    if (!Capacitor.isNativePlatform()) return;
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return;
    }
    if (!restChannelReady && Capacitor.getPlatform() === 'android') {
      try {
        await LocalNotifications.createChannel({
          id: REST_NOTIFICATION_CHANNEL_ID,
          name: 'Descanso e cronômetros',
          description: 'Avisos ao concluir o descanso entre séries ou a meta de cardio',
          importance: 4,
          vibration: true,
        });
        restChannelReady = true;
      } catch {
        // retry on next schedule
      }
    }
    await LocalNotifications.cancel({ notifications: [{ id: CARDIO_NOTIFICATION_ID }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: CARDIO_NOTIFICATION_ID,
          channelId: REST_NOTIFICATION_CHANNEL_ID,
          title: 'GymBay — Meta de cardio concluída!',
          body: `Seu tempo alvo de ${modalidade} chegou ao fim.`,
          schedule: {
            at: new Date(Date.now() + delaySec * 1000),
            allowWhileIdle: true,
          },
          extra: { kind: 'cardio' },
          smallIcon: 'ic_stat_gymbay',
        },
      ],
    });
  } catch {
    // safe no-op
  }
}

export async function cancelCardioEndNotification(): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) return;
    await LocalNotifications.cancel({ notifications: [{ id: CARDIO_NOTIFICATION_ID }] });
  } catch {
    // safe no-op
  }
}

export type OnboardingProfileInput = Omit<
  UserProfile,
  'id' | 'modelo_agente_protocolo' | 'modelo_assistente_rapido' | 'created_at' | 'updated_at'
>;

const nextRevision = (versions: PlanVersionRecord[]) =>
  versions.reduce((max, row) => Math.max(max, row.version), 0) + 1;

export interface PendingPlanProposal {
  originalJson?: string;
  triggerEvent: 'revisao_periodica' | 'replanejamento_perfil';
  previousPlan: PlanoAtivo;
  proposedPlan: PlanoAtivo;
  reportMarkdown: string;
  summaryDiffMarkdown: string;
}

interface DerivedAnalytics {
  resolvedDay: ResolvedDayPlan | null;
  painAdvisories: Record<string, PainGateAdvisory>;
  doubleProgressionReady: Record<string, boolean>;
  themeMode: PhysiologicalThemeMode;
  reviewDue: boolean;
}

function resolveSessionById(
  plan: PlanoAtivo,
  dateIso: string,
  sessaoId: string,
  lastLoads: Record<string, number>,
  disabledIds: Set<string>
): ResolvedSession | null {
  return resolvePrescribedSessionForDate(plan, dateIso, sessaoId, lastLoads, disabledIds);
}

function computeDerived(params: {
  plan: PlanoAtivo | null;
  todayIso: string;
  lastWorkingLoads: Record<string, number>;
  disabledExercises: DisabledExerciseRecord[];
  workoutSessions: WorkoutSessionLog[];
  exerciseExecutions: ExerciseExecutionLog[];
  setLogs: SetLog[];
  recentSleepLogs: SleepLog[];
  todayCheckin: DailyCheckinLog | null;
}): DerivedAnalytics {
  if (!params.plan) {
    return {
      resolvedDay: null,
      painAdvisories: {},
      doubleProgressionReady: {},
      themeMode: 'turbo',
      reviewDue: false,
    };
  }

  const disabledSet = new Set(params.disabledExercises.map((d) => d.exercicio_id));
  const resolvedDay = resolveDailyPlan(
    params.plan,
    params.todayIso,
    params.lastWorkingLoads,
    disabledSet
  );

  // Build pain advisories & double progression signals per exercise
  const sessionById = new Map(params.workoutSessions.map((ws) => [ws.id, ws]));
  const setsByExec = new Map<string, SetLog[]>();
  for (const s of params.setLogs) {
    const arr = setsByExec.get(s.exercise_execution_id) ?? [];
    arr.push(s);
    setsByExec.set(s.exercise_execution_id, arr);
  }

  const samplesByEx = new Map<string, Array<{ date: string; dor_0_10: number | null; red_flags: SetLog['red_flags'] }>>();
  const latestCompletedByEx = new Map<string, { date: string; exec: ExerciseExecutionLog; sets: SetLog[] }>();

  for (const exec of params.exerciseExecutions) {
    const session = sessionById.get(exec.session_id);
    if (session?.status === 'abandoned') continue;
    const date = session?.date ?? params.todayIso;
    const exId = exec.substituted_exercicio_id ?? exec.exercicio_id;
    const sets = setsByExec.get(exec.id) ?? [];

    const samples = samplesByEx.get(exId) ?? [];
    for (const s of sets) {
      if (s.status_serie === 'pulada') continue;
      samples.push({ date, dor_0_10: s.dor_0_10 ?? 0, red_flags: s.red_flags ?? [] });
    }
    samplesByEx.set(exId, samples);

    if (
      !exec.concluido_direto &&
      exec.substituted_exercicio_id === null &&
      session?.override_type_applied !== 'deload'
    ) {
      if (sets.some(s => s.tipo_serie !== 'aquecimento' && s.status_serie === 'concluida')) {
        const prev = latestCompletedByEx.get(exec.exercicio_id);
        if (!prev || date >= prev.date) {
          latestCompletedByEx.set(exec.exercicio_id, { date, exec, sets });
        }
      }
    }
  }

  const painAdvisories: Record<string, PainGateAdvisory> = {};
  let hasPainWarning = false;
  for (const [exId, samples] of samplesByEx.entries()) {
    const advisory = evaluatePainGate(exId, samples);
    painAdvisories[exId] = advisory;
    if (advisory.zone === 'amarelo' || advisory.zone === 'vermelho') {
      hasPainWarning = true;
    }
  }

  const doubleProgressionReady: Record<string, boolean> = {};
  let hasDoubleProgression = false;
  for (const [exId, rec] of latestCompletedByEx.entries()) {
    const ready = isDoubleProgressionReady(rec.exec, rec.sets);
    doubleProgressionReady[exId] = ready;
    if (ready) hasDoubleProgression = true;
  }

  const last7Sleep = params.recentSleepLogs.slice(-7);
  const lowQualityDays = last7Sleep.filter((s) => s.qualidade_sono <= 2).length;
  const latestSleep = last7Sleep[last7Sleep.length - 1];
  const sleepBelowMin = Boolean(
    latestSleep && latestSleep.horas_sono < resolvedDay.sleepMeta.min
  );
  const highFatigue = Boolean(
    params.todayCheckin?.fadiga_1_5 !== null &&
      params.todayCheckin?.fadiga_1_5 !== undefined &&
      params.todayCheckin.fadiga_1_5 >= 4
  );

  const themeMode = computeDailyThemeMode({
    hasPainWarning,
    lowSleepQualityAlert: lowQualityDays >= 3,
    sleepBelowMin,
    highFatigue,
    isDeloadActive: Boolean(resolvedDay.overrideActive && resolvedDay.overrideApplied?.tipo === 'deload'),
    isCalibrationWeek: resolvedDay.incluirCalibracaoRir,
    hasDoubleProgressionReady: hasDoubleProgression,
  });

  const reviewDue = reviewIsDue(params.plan, params.todayIso);

  return {
    resolvedDay,
    painAdvisories,
    doubleProgressionReady,
    themeMode,
    reviewDue,
  };
}

export interface BayGymState {
  editHistory: (edit: HistoryEdit) => Promise<void>;
  initialized: boolean;
  loading: boolean;
  error: string | null;
  todayIso: string;
  activeTab: BayGymTabId;
  libraryOrigin: { tab: Exclude<BayGymTabId,'biblioteca'>; scroll: number } | null;
  selectedAvatarId: BayGymAvatarId;
  hasAiKey: boolean;

  userProfile: UserProfile | null;
  activePlan: PlanoAtivo | null;
  planVersions: PlanVersionRecord[];
  resolvedDay: ResolvedDayPlan | null;
  selectedSessionId: string | null;
  disabledExercises: DisabledExerciseRecord[];
  lastWorkingLoads: Record<string, number>;

  workoutSessions: WorkoutSessionLog[];
  exerciseExecutions: ExerciseExecutionLog[];
  setLogs: SetLog[];
  activeWorkoutSession: WorkoutSessionLog | null;
  activeExerciseExecutionId: string | null;
  ephemeralPracticeExerciseId: string | null;
  activeTimer: ActiveTimerSnapshot | null;

  painAdvisories: Record<string, PainGateAdvisory>;
  doubleProgressionReady: Record<string, boolean>;

  todayCardioLogs: CardioLog[];
  allCardioLogs: CardioLog[];
  todayMeals: MealLog[];
  yesterdayMeals: MealLog[];
  allMealLogs: MealLog[];
  mealFavorites: MealFavorite[];
  pendingAiQueue: PendingAiQueueItem[];
  todayHydrationLogs: HydrationLog[];
  allHydrationLogs: HydrationLog[];
  todaySleepLog: SleepLog | null;
  recentSleepLogs: SleepLog[];
  todayCheckin: DailyCheckinLog | null;
  recentCheckins: DailyCheckinLog[];
  progressPhotos: ProgressPhotoRecord[];

  gamification: GamificationState;
  gamificationEvents: GamificationEvent[];
  avatarInsights: AvatarInsight[];
  themeMode: PhysiologicalThemeMode;
  reviewDue: boolean;
  settingsOpen: boolean;
  reviewOpen: boolean;
  pendingPlanProposal: PendingPlanProposal | null;

  // Navigation & UI
  init: () => Promise<void>;
  setActiveTab: (tab: BayGymTabId) => void;
  setSelectedAvatar: (id: BayGymAvatarId) => void;
  setSettingsOpen: (open: boolean) => void;
  setReviewOpen: (open: boolean) => void;
  clearError: () => void;

  // API Key & Onboarding
  testApiKey: (apiKey: string) => Promise<{ ok: boolean; error?: string }>;
  saveApiKey: (apiKey: string) => Promise<void>;
  clearApiKey: () => Promise<void>;
  saveInitialProfile: (profile: UserProfile) => Promise<void>;
  saveCustomPlan: (profile:UserProfile, draft:PlanoAtivo)=>Promise<void>;
  completeOnboardingWithDemo: (profileInput: OnboardingProfileInput) => Promise<void>;
  completeOnboardingWithAi: (
    profileInput: OnboardingProfileInput,
    apiKey: string
  ) => Promise<void>;
  importPlanJsonOrBackup: (rawJson: string) => Promise<{ kind: 'backup' | 'plan'; summary: string }>;

  // Workout Lifecycle
  selectSessionForToday: (sessaoId: string) => void;
  getEffectiveSessionForToday: () => ResolvedSession | null;
  ensureActiveWorkoutSession: (sessaoId?: string) => Promise<WorkoutSessionLog | null>;
  openExerciseRunner: (executionId: string | null) => void;
  setEphemeralPracticeExerciseId: (exercicioId: string | null) => void;
  reorderExercise: (executionId: string, direction: 'up' | 'down' | number) => Promise<void>;
  swapExerciseForToday: (
    executionId: string,
    newExercicioId: string,
    reason?: string
  ) => Promise<void>;
  finishExercise: (executionId: string) => Promise<void>;
  resumeExercise: (executionId: string) => Promise<void>;
  completeExerciseDirect: (executionId: string) => Promise<void>;
  toggleExerciseDisabled: (exercicioId: string, disabled: boolean, motivo?: string) => Promise<void>;
  startSetTimer: (executionId: string, setIndex: number, targetSec?: number) => Promise<ActiveTimerSnapshot>;
  finishSetAndStartRest: (
    executionId: string,
    setIndex: number,
    targetRestSec: number,
    exerciseName: string
  ) => Promise<ActiveTimerSnapshot>;
  clearActiveTimer: () => Promise<void>;
  adjustActiveRestTimer: (deltaSec: number) => Promise<ActiveTimerSnapshot | null>;
  logSet: (
    setLog: SetLog,
    target: { rirMin: number; rirMax: number; restSeg: number }
  ) => Promise<void>;
  deleteSetLog: (setId: string) => Promise<void>;
  startWorkoutSession: (sessaoIdOverride?: string) => Promise<WorkoutSessionLog | null>;
  toggleWorkoutPause: () => Promise<WorkoutSessionLog | null>;
  finishWorkoutSession: () => Promise<void>;
  abandonWorkoutSession: () => Promise<void>;

  // Cardio
  prolongCardio: (ref: string, meta: NonNullable<ActiveTimerSnapshot['cardio_meta']>) => Promise<void>;
  startCardioTimer: (targetMin: number, meta?: ActiveTimerSnapshot['cardio_meta']) => Promise<ActiveTimerSnapshot>;
  toggleCardioTimerPause: () => Promise<ActiveTimerSnapshot | null>;
  saveCardioLog: (log: Omit<CardioLog, 'id'>) => Promise<CardioLog>;

  // Meals / Macros
  addMealLog: (meal: Omit<MealLog, 'id' | 'logged_at'>) => Promise<MealLog>;
  updateMealLog: (
    id: string,
    patch: Partial<Omit<MealLog, 'id' | 'date' | 'logged_at'>>
  ) => Promise<MealLog | null>;
  deleteMealLog: (id: string) => Promise<void>;
  estimateMealWithAi: (params: {
    imageBase64?: string;
    mimeType?: string;
    textDescription?: string;
    targetDate?: string;
  }) => Promise<MealEstimationResult | { queuedOffline: true; item: PendingAiQueueItem }>;
  copyYesterdayMeals: (targetDate?: string) => Promise<number>;
  saveMealFavorite: (
    fav: Omit<MealFavorite, 'id' | 'created_at'> & { id?: string }
  ) => Promise<MealFavorite>;
  deleteMealFavorite: (id: string) => Promise<void>;
  deletePendingAiItem: (id: string) => Promise<void>;
  updateActivePlanNutrition: (patch: Partial<DailyNutritionTarget>) => Promise<void>;
  applyReactiveDeload: (days?: number) => Promise<void>;
  syncPendingAiQueue: () => Promise<{ processed: number; failed: number }>;

  // Local Progress Photos
  addProgressPhoto: (input: {
    date: string;
    imageBase64: string;
    mimeType: string;
    angle: ProgressPhotoAngle;
    note?: string | null;
  }) => Promise<ProgressPhotoRecord>;
  deleteProgressPhoto: (id: string) => Promise<void>;

  // Hydration, Sleep & Check-in
  addHydration: (
    aguaMl: number,
    modo?: 'copos' | 'estimativa_fim_dia',
    targetDate?: string
  ) => Promise<void>;
  deleteHydrationLog: (id: string) => Promise<void>;
  saveSleepLog: (
    horas: number,
    qualidade: 1 | 2 | 3 | 4 | 5,
    observacao?: string,
    targetDate?: string
  ) => Promise<void>;
  saveMeasurements: (date:string, patch:MeasurementPatch)=>Promise<void>;
  saveDailyCheckin: (
    input: Partial<Omit<DailyCheckinLog, 'id' | 'date'>>,
    targetDate?: string
  ) => Promise<void>;

  // Gamification & Avatar
  awardXp: (
    category: GamificationEvent['category'],
    xp: number,
    label: string,
    precisionBonus?: boolean,
    badgeToUnlock?: string,
    options?: { sessionId?: string; date?: string; mealId?: string }
  ) => Promise<void>;
  previewManualPlan: (text: string) => void;

  // Periodic Review, Replan & Backup
  computeLocalReviewAggregates: () => ReviewAggregates | null;
  generatePeriodicReviewProposal: () => Promise<PendingPlanProposal>;
  generateProfileReplanProposal: (updatedProfile: UserProfile) => Promise<PendingPlanProposal>;
  installPendingPlanProposal: () => Promise<void>;
  discardPendingPlanProposal: () => void;
  runPeriodicReviewWithAi: () => Promise<{
    plan: PlanoAtivo;
    reportMarkdown: string;
    summaryDiffMarkdown: string;
  }>;
  replanFromProfileWithAi: (updatedProfile: UserProfile) => Promise<{
    plan: PlanoAtivo;
    summaryDiffMarkdown: string;
  }>;
  updateUserProfile: (patch: Partial<UserProfile>) => Promise<void>;
  exportBackup: (scope?:ExportScope) => Promise<string>;
  importBackup: (rawJson: string,mode?:RestoreMode) => Promise<BackupImportSummary>;
}

function clampRoutineDate(targetDate: string | undefined, todayIso: string): string {
  const safeToday = todayIso.slice(0, 10);
  if (!targetDate) return safeToday;
  const candidate = targetDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return safeToday;
  return candidate > safeToday ? safeToday : candidate;
}

// Share the first write across the exercise list, drag and quick actions.
const startingWorkouts = new WeakMap<HyproRepository, Promise<WorkoutSessionLog>>();
// Guard concurrent workout lifecycle transitions (pause/finish/abandon) per repository.
const workoutTransitions = new WeakSet<HyproRepository>();

export class TimerBusyError extends Error {}

// One persisted timer slot per profile. Never replace an unrelated activity.
const startingTimers = new WeakSet<HyproRepository>();
async function startTimer(timer: ActiveTimerSnapshot, current: ActiveTimerSnapshot | null,
  publish: () => void, executionId?: string) {
  const repo = getRepo();
  if (startingTimers.has(repo)) throw new TimerBusyError('Aguarde o início do cronômetro.');
  if (current?.kind === 'cardio')
    throw new TimerBusyError('Finalize o cardio antes de iniciar outro cronômetro.');
  if (current && !(executionId && current.kind === 'workout_rest' && current.ref_id.startsWith(executionId + ':')))
    throw new TimerBusyError('Finalize a série ou o descanso em andamento na aba Hoje.');
  startingTimers.add(repo);
  try {
    await repo.saveActiveTimer(timer);
    publish();
    if (current?.kind === 'workout_rest') await cancelRestEndNotification();
    await triggerBayHaptic('medium');
    return timer;
  } finally {
    startingTimers.delete(repo);
  }
}

function runningToday(sessions: WorkoutSessionLog[], date: string, version?: number) {
  return sessions.filter(ws => ws.plan_version === version &&
    ws.date.slice(0, 10) === date && ws.status === 'in_progress');
}

export const useBayGymStore = create<BayGymState>((set, get) => ({
  initialized: false,
  loading: false,
  error: null,
  todayIso: getTodayIsoLocal(),
  activeTab: 'treino',
  libraryOrigin:null,
  selectedAvatarId: readStoredAvatar(),
  hasAiKey: false,

  userProfile: null,
  activePlan: null,
  planVersions: [],
  resolvedDay: null,
  selectedSessionId: null,
  disabledExercises: [],
  lastWorkingLoads: {},

  workoutSessions: [],
  exerciseExecutions: [],
  setLogs: [],
  activeWorkoutSession: null,
  activeExerciseExecutionId: null,
  ephemeralPracticeExerciseId: null,
  activeTimer: null,

  painAdvisories: {},
  doubleProgressionReady: {},

  todayCardioLogs: [],
  allCardioLogs: [],
  todayMeals: [],
  yesterdayMeals: [],
  allMealLogs: [],
  mealFavorites: [],
  pendingAiQueue: [],
  todayHydrationLogs: [],
  allHydrationLogs: [],
  todaySleepLog: null,
  recentSleepLogs: [],
  todayCheckin: null,
  recentCheckins: [],
  progressPhotos: [],

  gamification: createDefaultGamificationState(),
  gamificationEvents: [],
  avatarInsights: [],
  themeMode: 'turbo',
  reviewDue: false,
  settingsOpen: false,
  reviewOpen: false,
  pendingPlanProposal: null,

  init: async () => {
    set({ loading: true, error: null });
    try {
      const repo = getRepo();
      const todayIso = getTodayIsoLocal();
      const yesterdayIso = addDaysIso(todayIso, -1);

      const [
        hasAiKey,
        userProfile,
        planVersions,
        disabledExercises,
        workoutSessions,
        exerciseExecutions,
        setLogs,
        allCardioLogs,
        allMealLogs,
        mealFavorites,
        pendingAiQueue,
        allHydrationLogs,
        recentSleepLogs,
        recentCheckins,
        gamification,
        gamificationEvents,
        avatarInsights,
        progressPhotos,
        activeTimer,
      ] = await Promise.all([
        secureKeyStore.hasGeminiApiKey(),
        repo.getUserProfile(),
        repo.getPlanVersions(),
        repo.getDisabledExercises(),
        repo.getWorkoutSessions(),
        repo.getAllExerciseExecutions(),
        repo.getAllSetLogs(),
        repo.getCardioLogs(),
        repo.getMealLogs(),
        repo.getMealFavorites(),
        repo.getPendingAiQueue(),
        repo.getHydrationLogs(),
        repo.getSleepLogs(),
        repo.getDailyCheckins(),
        repo.getGamificationState(),
        repo.getGamificationEvents(),
        repo.getAvatarInsights(10),
        repo.getProgressPhotos(),
        repo.getActiveTimer(),
      ]);

      const loadErr = repo.getLoadError?.();
      if (loadErr) throw loadErr;

      const activePlanRec = planVersions.find(p => p.is_active);
      const lastWorkingLoads = computeLastWorkingLoads(workoutSessions, exerciseExecutions, setLogs);
      let activePlan: PlanoAtivo | null = null;
      if (activePlanRec) {
        try {
          const parsed = JSON.parse(activePlanRec.plan_json) as PlanoAtivo;
          activePlan = parsed.schema_version === '1.1.0' ? parsed : upgradeV1ToV1_1(parsed);
        } catch {
          throw new Error('Não foi possível ler o plano ativo salvo. Seus registros foram preservados.');
        }
      }

      const todayCardioLogs = allCardioLogs.filter((c) => c.date.slice(0, 10) === todayIso);
      const todayMeals = allMealLogs.filter((m) => m.date.slice(0, 10) === todayIso);
      const yesterdayMeals = allMealLogs.filter((m) => m.date.slice(0, 10) === yesterdayIso);
      const todayHydrationLogs = allHydrationLogs.filter((h) => h.date.slice(0, 10) === todayIso);
      const todaySleepLog = recentSleepLogs.find((s) => s.date.slice(0, 10) === todayIso) ?? null;
      const todayCheckin = recentCheckins.find((c) => c.date.slice(0, 10) === todayIso) ?? null;

      const derived = computeDerived({
        plan: activePlan,
        todayIso,
        lastWorkingLoads,
        disabledExercises,
        workoutSessions,
        exerciseExecutions,
        setLogs,
        recentSleepLogs,
        todayCheckin,
      });

      let preferences:ReturnType<typeof readSettings> = {};
      try { preferences = readSettings(); } catch {
        set({error:'Não foi possível carregar algumas preferências. O histórico foi preservado.'});
      }
      const saved = preferences.session;
      const selection = saved?.date === todayIso && saved.version === activePlan?.versao
        ? saved.id : null;
      const running = runningToday(workoutSessions, todayIso, activePlan?.versao);
      const activeWorkoutSession =
        [...running].reverse().find(ws => ws.sessao_id === selection) ?? running.at(-1) ??
        [...workoutSessions].reverse().find(ws => ws.plan_version === activePlan?.versao &&
          ws.date.slice(0, 10) === todayIso && ws.status === 'completed' &&
          (!selection || ws.sessao_id === selection)) ?? null;
      const selectedSessionId =
        activeWorkoutSession?.sessao_id ?? selection ?? derived.resolvedDay?.session?.sessao_id ?? null;
      const proposal = preferences.proposal;
      const pendingPlanProposal = activePlan && proposal &&
        JSON.stringify(planFields(proposal.previousPlan)) === JSON.stringify(planFields(activePlan))
          ? {...proposal, previousPlan:activePlan} : null;

      set({
        initialized: true,
        loading: false,
        selectedAvatarId:readStoredAvatar(),
        pendingPlanProposal,
        todayIso,
        hasAiKey,
        userProfile,
        activePlan,
        planVersions,
        resolvedDay: derived.resolvedDay,
        selectedSessionId,
        disabledExercises,
        lastWorkingLoads,
        workoutSessions,
        exerciseExecutions,
        setLogs,
        activeWorkoutSession,
        activeTimer,
        painAdvisories: derived.painAdvisories,
        doubleProgressionReady: derived.doubleProgressionReady,
        todayCardioLogs,
        allCardioLogs,
        todayMeals,
        yesterdayMeals,
        allMealLogs,
        mealFavorites,
        pendingAiQueue,
        todayHydrationLogs,
        allHydrationLogs,
        todaySleepLog,
        recentSleepLogs,
        todayCheckin,
        recentCheckins,
        progressPhotos,
        gamification,
        gamificationEvents,
        avatarInsights,
        themeMode: derived.themeMode,
        reviewDue: derived.reviewDue,
      });
    } catch (err) {
      set({
        initialized: true,
        loading: false,
        error: err instanceof Error ? err.message : 'Erro ao inicializar o GymBay.',
      });
    }
  },

  setActiveTab: (tab) => {
    const {activeTab,libraryOrigin}=get();
    const origin = tab==='biblioteca' && activeTab!=='biblioteca'
      ? {tab: activeTab, scroll: document.documentElement.scrollTop}
      : tab==='biblioteca' ? libraryOrigin : null;
    switchPage(activeTab, tab, () => set({activeTab:tab,libraryOrigin:origin}),
      activeTab==='biblioteca' && libraryOrigin?.tab===tab ? libraryOrigin.scroll : 0);
  },

  setSelectedAvatar: (id) => {
    persistStoredAvatar(id);
    set({ selectedAvatarId: id });
  },

  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setReviewOpen: (open) => set({ reviewOpen: open }),
  clearError: () => set({ error: null }),

  testApiKey: async (apiKey) => {
    return testConnection(apiKey, get().userProfile);
  },

  saveApiKey: async (apiKey) => {
    const {config} = decodeConnection(apiKey, get().userProfile);
    await secureKeyStore.setGeminiApiKey(apiKey);
    safeSetItem(preferenceKeys.provider, config.provider);
    await get().updateUserProfile({
      modelo_agente_protocolo: config.protocolModel,
      modelo_assistente_rapido: config.fastModel,
    });
    const has = await secureKeyStore.hasGeminiApiKey();
    set({ hasAiKey: has });
  },

  clearApiKey: async () => {
    await secureKeyStore.clearGeminiApiKey();
    safeRemoveItem(preferenceKeys.provider);
    set({ hasAiKey: false });
  },

  saveInitialProfile: async (profile) => {
    if (get().activePlan || await getRepo().getActivePlanVersion())
      throw Error('Já existe um plano ativo neste perfil.');
    if (profile.idade < 14 || profile.idade > 99 || !profile.objetivo_principal.trim())
      throw Error('Confira idade e objetivo antes de exportar.');
    schedule(profile.intervalo_revisao_dias, getTodayIsoLocal());
    const checkin = await intakeCheckin(profile, get().userProfile);
    await getRepo().saveUserProfile(profile, checkin);
    set({ userProfile: profile, ...(checkin && {
      recentCheckins: await getRepo().getDailyCheckins(),
      todayCheckin: checkin.date === get().todayIso ? checkin : get().todayCheckin,
    }) });
  },

  saveCustomPlan: async (profile, draft) => {
    const state = get();
    const current = state.activePlan;
    if (state.activeWorkoutSession?.status === 'in_progress' || state.activeTimer)
      throw new Error('Finalize o treino ou o cronômetro antes de alterar o plano.');
    if (current && current.versao !== draft.versao) throw new Error('O plano mudou. Reabra o editor.');
    const plan = structuredClone(draft);
    const today = getTodayIsoLocal();
    const now = new Date().toISOString();
    plan.versao = nextRevision(state.planVersions);
    if (!current || current.intervalo_revisao_dias !== profile.intervalo_revisao_dias)
      Object.assign(plan, schedule(profile.intervalo_revisao_dias, today));
    const trigger = current ? 'replanejamento_perfil' : 'planejamento_inicial';
    const summary = current ? 'Perfil, metas e divisão conferidos pelo usuário.' : 'Plano montado pelo usuário.';
    plan.historico_ajustes = [...(current?.historico_ajustes ?? []), {
      versao:plan.versao, data:today, tipo_evento:trigger, resumo_alteracoes:[summary],
      justificativa_evidencia:'Personalização manual, sem recomendação automática do agente.'
    }];
    const checked = validatePlanoAtivo(plan,{ disabledExerciseIds:new Set(state.disabledExercises.map(item=>item.exercicio_id)) });
    if (!checked.valid) throw new Error(checked.errors.slice(0,2).join(' '));
    const repo = getRepo();
    const checkin = current ? undefined : await intakeCheckin(profile, state.userProfile);
    const savedProfile = {
      ...profile,
      modelo_agente_protocolo: state.userProfile?.modelo_agente_protocolo ?? profile.modelo_agente_protocolo,
      modelo_assistente_rapido: state.userProfile?.modelo_assistente_rapido ?? profile.modelo_assistente_rapido,
      updated_at:now
    };
    await repo.savePlanVersion({
        id:genId('manual'),version:plan.versao,schema_version:plan.schema_version,
        created_at:now,next_review_date:plan.data_proxima_revisao,trigger_event:trigger,
        plan_json:JSON.stringify(plan),report_markdown:summary,summary_diff_markdown:summary,is_active:true,
    }, savedProfile, checkin);
    safeRemoveItem(preferenceKeys.proposal);
    set({pendingPlanProposal:null,activeTab:'treino',reviewOpen:false,selectedSessionId:null});
    await get().init();
  },

  completeOnboardingWithDemo: async (profileInput) => {
    set({ loading: true, error: null });
    try {
      const repo = getRepo();
      const nowIso = new Date().toISOString();
      const todayIso = getTodayIsoLocal();

      const profile: UserProfile = {
        ...profileInput,
        id: 'default',
        modelo_agente_protocolo: DEFAULT_PROTOCOL_MODEL,
        modelo_assistente_rapido: DEFAULT_FAST_MODEL,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const demoPlan = createDemoPlanoAtivoV1_1(todayIso);
      Object.assign(demoPlan, schedule(profile.intervalo_revisao_dias, todayIso));
      demoPlan.perfil_resumo.objetivo_principal =
        profile.objetivo_principal || demoPlan.perfil_resumo.objetivo_principal;
      demoPlan.perfil_resumo.meta_objetivo = profile.meta_objetivo;
      demoPlan.perfil_resumo.nivel_experiencia = profile.nivel_experiencia;
      demoPlan.perfil_resumo.peso_referencia_kg = profile.peso_inicial_kg;
      demoPlan.perfil_resumo.gordura_corporal_estimada_pct =
        profile.gordura_corporal_estimada_pct;
      demoPlan.perfil_resumo.altura_cm = profile.altura_cm;
      demoPlan.perfil_resumo.sexo = profile.sexo;
      demoPlan.perfil_resumo.equipamentos = profile.equipamentos;
      demoPlan.perfil_resumo.restricoes_movimento = profile.restricoes_movimento;
      if (!profile.usa_creatina) {
        demoPlan.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria = [];
        demoPlan.estado_controle.data_inicio_creatina = null;
      } else {
        demoPlan.estado_controle.data_inicio_creatina =
          profile.data_inicio_creatina || todayIso;
      }

      const check = validatePlanoAtivo(demoPlan, { enforceCatalog: true });
      if (!check.valid || !check.plan) {
        throw new Error(`Erro no protocolo modelo: ${check.errors.join('; ')}`);
      }

      await repo.saveUserProfile(profile);
      await repo.savePlanVersion({
        id: genId('plan_v1'),
        version: check.plan.versao,
        schema_version: check.plan.schema_version,
        created_at: nowIso,
        next_review_date: check.plan.data_proxima_revisao,
        trigger_event: 'planejamento_inicial',
        plan_json: JSON.stringify(check.plan),
        report_markdown:
          'Protocolo modelo PPLUL 5x v1.1.0 pronto para uso offline no GymBay.',
        summary_diff_markdown: 'Versão inicial instalada.',
        is_active: true,
      });

      await get().init();
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Falha ao inicializar o protocolo modelo.',
      });
      throw err;
    }
  },

  completeOnboardingWithAi: async (profileInput, apiKey) => {
    set({ loading: true, error: null });
    try {
      const repo = getRepo();
      const nowIso = new Date().toISOString();
      const {config} = decodeConnection(apiKey);

      const profile: UserProfile = {
        ...profileInput,
        id: 'default',
        modelo_agente_protocolo: config.protocolModel,
        modelo_assistente_rapido: config.fastModel,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const transport = clientFor(apiKey, 'plan', get().userProfile);
      const result = await generateInitialProtocol({
        profile,
        transport,
        model: profile.modelo_agente_protocolo,
      });

      Object.assign(result.plan, schedule(profile.intervalo_revisao_dias, getTodayIsoLocal()));
      await secureKeyStore.setGeminiApiKey(apiKey);
      safeSetItem(preferenceKeys.provider, config.provider);
      const checkin = await intakeCheckin(profile, get().userProfile);
      await repo.savePlanVersion({
        id: genId('plan_v1'),
        version: result.plan.versao,
        schema_version: result.plan.schema_version,
        created_at: nowIso,
        next_review_date: result.plan.data_proxima_revisao,
        trigger_event: 'planejamento_inicial',
        plan_json: JSON.stringify(result.plan),
        report_markdown: result.summaryMarkdown,
        summary_diff_markdown: 'Protocolo v1 gerado pelo assistente.',
        is_active: true,
      }, profile, checkin);

      await get().init();
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Falha ao gerar protocolo com o assistente.',
      });
      throw err;
    }
  },

  importPlanJsonOrBackup: async (rawJson) => {
    set({ loading: true, error: null });
    try {
      const repo = getRepo();
      const parsed = JSON.parse(rawJson.replace(/^\uFEFF/, '')) as Record<string, unknown>;

      if (parsed && typeof parsed === 'object' && 'backup_version' in parsed && 'data' in parsed) {
        const summary = await validateAndImportBackupJson(repo, rawJson);
        await get().init();
        return {
          kind: 'backup',
          summary: `Backup restaurado: ${summary.planVersionsCount} versão(ões), ${summary.workoutsCount} treino(s).`,
        };
      }

      const saved = await repo.getPlanVersions();
      const active = saved.find(p=>p.is_active);
      if (active && (active.id !== get().planVersions.find(r=>r.is_active)?.id ||
          get().activeWorkoutSession?.status==='in_progress' || get().activeTimer))
        throw Error('O plano mudou ou há um treino em andamento. Confira os dados e tente novamente.');
      const {plan,report,summary}=parseProposal(rawJson,active?JSON.parse(active.plan_json):null,
        new Set((await repo.getDisabledExercises()).map(d=>d.exercicio_id)));
      const check={plan};
      const nowIso = new Date().toISOString();
      check.plan.versao = nextRevision(await repo.getPlanVersions());
      const existingProfile = await repo.getUserProfile();
      if (existingProfile) Object.assign(check.plan, schedule(existingProfile.intervalo_revisao_dias, getTodayIsoLocal()));

      await repo.savePlanVersion({
        id: genId(`plan_v${check.plan.versao}`),
        version: check.plan.versao,
        schema_version: check.plan.schema_version,
        created_at: nowIso,
        next_review_date: check.plan.data_proxima_revisao,
        trigger_event: 'planejamento_inicial',
        original_json: rawJson,
        plan_json: JSON.stringify(check.plan),
        report_markdown: report,
        summary_diff_markdown: summary || `Versão v${check.plan.versao} importada.`,
        is_active: true,
      }, existingProfile ?? profileFromProtocol(check.plan,nowIso));

      await get().init();
      return {
        kind: 'plan',
        summary: `Plano v${check.plan.versao} (${check.plan.mesociclo_ativo.nome}) importado com sucesso!`,
      };
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Erro ao importar JSON.',
      });
      throw err;
    }
  },

  selectSessionForToday: (sessaoId) => {
    safeSetItem(preferenceKeys.session, JSON.stringify({date:get().todayIso,id:sessaoId,version:get().activePlan?.versao ?? 0}));
    const state = get();
    const running = runningToday(state.workoutSessions, state.todayIso, state.activePlan?.versao);
    const session = running.reverse().find(ws => ws.sessao_id === sessaoId);
    set({ selectedSessionId: sessaoId, activeExerciseExecutionId: null,
      activeWorkoutSession: session ?? state.activeWorkoutSession });

  },

  getEffectiveSessionForToday: () => {
    const state = get();
    if (!state.activePlan) return null;
    const disabledSet = new Set(state.disabledExercises.map((d) => d.exercicio_id));

    if (
      state.selectedSessionId &&
      state.resolvedDay?.session?.sessao_id !== state.selectedSessionId
    ) {
      return resolveSessionById(
        state.activePlan,
        state.todayIso,
        state.selectedSessionId,
        state.lastWorkingLoads,
        disabledSet
      );
    }

    return state.resolvedDay?.session ?? null;
  },

  ensureActiveWorkoutSession: async (sessaoIdOverride) => {
    const state = get();
    if (!state.activePlan) return null;

    const targetSessaoId =
      sessaoIdOverride ??
      state.selectedSessionId ??
      state.resolvedDay?.session?.sessao_id ??
      null;
    if (!targetSessaoId) return null;

    const repo = getRepo();
    const pending = startingWorkouts.get(repo);
    if (pending) {
      const started = await pending;
      return started.sessao_id === targetSessaoId ? started : get().ensureActiveWorkoutSession(targetSessaoId);
    }
    const previous = runningToday(state.workoutSessions, state.todayIso, state.activePlan.versao)
      .reverse().find(ws => ws.sessao_id === targetSessaoId);
    if (previous) {
      if (previous.id !== state.activeWorkoutSession?.id)
        set({ activeWorkoutSession: previous, selectedSessionId: targetSessaoId });
      return previous;
    }
    const disabledSet = new Set(state.disabledExercises.map((d) => d.exercicio_id));
    const resolvedSession = resolveSessionById(
      state.activePlan,
      state.todayIso,
      targetSessaoId,
      state.lastWorkingLoads,
      disabledSet
    );
    if (!resolvedSession) return null;

    const sessionLog: WorkoutSessionLog = {
      id: genId('ws'),
      date: state.todayIso,
      plan_version: state.activePlan.versao,
      sessao_id: resolvedSession.sessao_id,
      started_at: new Date().toISOString(),
      finished_at: null,
      paused_at: null,
      accumulated_paused_ms: 0,
      tempo_total_treino_min: null,
      override_type_applied: state.resolvedDay?.overrideActive
        ? state.resolvedDay.overrideApplied?.tipo ?? null
        : null,
      status: 'in_progress',
    };

    const newExecs: ExerciseExecutionLog[] = resolvedSession.exercicios.map((ex, idx) => ({
      id: genId('ex'),
      session_id: sessionLog.id,
      exercicio_id: ex.exercicio_id,
      substituted_exercicio_id: null,
      substitution_reason: null,
      ordem_prescrita: ex.ordem || idx + 1,
      ordem_executada: ex.ordem || idx + 1,
      concluido_direto: false,
      prescribed_sets: ex.series_alvo,
      prescribed_reps_min: ex.reps_alvo_min,
      prescribed_reps_max: ex.reps_alvo_max,
      prescribed_rir_min: ex.rir_alvo_min,
      prescribed_rir_max: ex.rir_alvo_max,
      prescribed_rest_seg: ex.descanso_alvo_seg,
    }));

    const start = repo.saveWorkoutSession(sessionLog, newExecs).then(() => {
      set(latest => ({
        activeWorkoutSession: sessionLog,
        selectedSessionId: resolvedSession.sessao_id,
        workoutSessions: [...latest.workoutSessions, sessionLog],
        exerciseExecutions: [...latest.exerciseExecutions, ...newExecs],
      }));
      return sessionLog;
    });
    startingWorkouts.set(repo, start);
    try {
      return await start;
    } finally {
      startingWorkouts.delete(repo);
    }
  },

  openExerciseRunner: (executionId) => {
    if (executionId) {
      const state = get();
      const ws = state.activeWorkoutSession;
      if (
        ws?.status === 'in_progress' &&
        state.exerciseExecutions.some((e) => e.id === executionId && e.session_id === ws.id)
      ) {
        writeLastExercise({ sessionId: ws.id, executionId });
      }
    }
    set({ activeExerciseExecutionId: executionId });
  },

  setEphemeralPracticeExerciseId: (exercicioId) => {
    set({ ephemeralPracticeExerciseId: exercicioId });
  },

  reorderExercise: async (executionId, direction) => {
    const state = get();
    const session = state.activeWorkoutSession;
    if (!session) return;

    const sessionExecs = state.exerciseExecutions
      .filter((e) => e.session_id === session.id)
      .sort((a, b) => a.ordem_executada - b.ordem_executada);

    const idx = sessionExecs.findIndex((e) => e.id === executionId);
    if (idx === -1) return;

    const target = typeof direction === 'number' ? direction : idx + (direction === 'up' ? -1 : 1);
    if (target < 0 || target >= sessionExecs.length || target === idx) return;
    const [moved] = sessionExecs.splice(idx, 1);
    sessionExecs.splice(target, 0, moved);
    const rows = sessionExecs.map((e,i) => ({...e, ordem_executada:i+1}));
    await getRepo().saveExerciseOrder(rows);
    const byId = new Map(rows.map(e=>[e.id,e]));
    set(s=>({exerciseExecutions:s.exerciseExecutions.map(e=>byId.get(e.id) ?? e)}));
    await triggerBayHaptic('light');
  },

  swapExerciseForToday: async (executionId, newExercicioId, reason = 'Troca pontual no dia') => {
    const state = get();
    const target = state.exerciseExecutions.find((e) => e.id === executionId);
    if (!target || state.setLogs.some((s) => s.exercise_execution_id === executionId && s.status_serie !== "pulada")) return;

    const updated: ExerciseExecutionLog = {
      ...target,
      substituted_exercicio_id: newExercicioId === target.exercicio_id ? null : newExercicioId,
      substitution_reason: newExercicioId === target.exercicio_id ? null : reason,
    };

    const repo = getRepo();
    await repo.saveExerciseExecution(updated);
    await triggerBayHaptic('medium');

    set({
      exerciseExecutions: state.exerciseExecutions.map((e) =>
        e.id === executionId ? updated : e
      ),
    });
  },

  finishExercise: async (executionId) => {
    const state = get();
    const session = state.activeWorkoutSession;
    const execution = state.exerciseExecutions.find((item) => item.id === executionId);
    if (!execution || execution.encerramento || execution.concluido_direto ||
        session?.status !== 'in_progress' || session.id !== execution.session_id) return;

    const now = new Date().toISOString();
    const sets = state.setLogs.filter((item) => item.exercise_execution_id === executionId);
    const completed = sets.filter((item) =>
      item.tipo_serie !== 'aquecimento' && item.status_serie === 'concluida'
    ).length;
    const timer = state.activeTimer;
    const prefix = executionId + ':';
    const ownsTimer = timer && timer.kind !== 'cardio' && timer.ref_id.startsWith(prefix);
    let rest: SetLog | undefined;
    if (ownsTimer && timer.kind === 'workout_rest') {
      const index = Number(timer.ref_id.slice(prefix.length));
      const saved = sets.find(item => item.set_index === index);
      if (saved && saved.status_serie !== 'pulada')
        rest = { ...saved, descanso_real_seg: computeElapsedTimerSec(timer, now).elapsedSec };
    }

    const updated: ExerciseExecutionLog = {
      ...execution,
      encerramento: {
        tipo: completed >= Math.max(1, execution.prescribed_sets) ? 'concluido' : 'antecipado',
        registrado_em: now,
      },
    };
    // A failed finish must leave the running timer and previous rest intact.
    await getRepo().saveExerciseExecution(updated, ownsTimer ? { rest } : undefined);
    set((latest) => ({
      ...(ownsTimer && latest.activeTimer === timer && { activeTimer: null }),
      ...(rest && { setLogs: latest.setLogs.map(row => row.id === rest.id ? rest : row) }),
      exerciseExecutions: latest.exerciseExecutions.map((e) => e.id === executionId ? updated : e),
      activeExerciseExecutionId: latest.activeExerciseExecutionId === executionId
        ? null : latest.activeExerciseExecutionId,
    }));
    if (ownsTimer) await cancelRestEndNotification();
    await triggerBayHaptic('medium');
  },

  resumeExercise: async (executionId) => {
    const { exerciseExecutions, activeWorkoutSession } = get();
    const execution = exerciseExecutions.find((e) => e.id === executionId);
    if (!execution?.encerramento || activeWorkoutSession?.status !== 'in_progress' ||
        activeWorkoutSession.id !== execution.session_id) return;
    const updated = { ...execution };
    delete updated.encerramento;
    await getRepo().saveExerciseExecution(updated);
    set((latest) => ({
      exerciseExecutions: latest.exerciseExecutions.map((e) => e.id === executionId ? updated : e),
      activeExerciseExecutionId: executionId,
    }));
  },

  completeExerciseDirect: async (executionId) => {
    const state = get();
    const target = state.exerciseExecutions.find((e) => e.id === executionId);
    if (!target || target.encerramento) return;
    const parentSession = state.workoutSessions.find((ws) => ws.id === target.session_id);
    if (parentSession?.status === 'completed') return;

    const updated: ExerciseExecutionLog = {
      ...target,
      concluido_direto: !target.concluido_direto,
    };

    const repo = getRepo();
    await repo.saveExerciseExecution(updated);

    if (
      updated.concluido_direto &&
      state.activeTimer &&
      state.activeTimer.kind !== 'cardio' &&
      state.activeTimer.ref_id.startsWith(`${executionId}:`)
    ) {
      await get().clearActiveTimer();
    }

    set((latest) => ({
      exerciseExecutions: latest.exerciseExecutions.map((e) =>
        e.id === executionId ? updated : e
      ),
    }));

    if (updated.concluido_direto) {
      const exLabel = `Concluído direto: ${getCatalogExercise(updated.exercicio_id)?.nome ?? updated.exercicio_id}`;
      const alreadyAwarded = get().gamificationEvents.some(
        (ev) => ev.session_id === updated.session_id && ev.label === exLabel
      );
      if (!alreadyAwarded) {
        const xpRes = computeWorkoutXp({
          exercises: [
            {
              exercicio_id: updated.exercicio_id,
              concluido_direto: true,
              sets: [],
              target: {
                rirMin: updated.prescribed_rir_min,
                rirMax: updated.prescribed_rir_max,
                restSeg: updated.prescribed_rest_seg,
              },
            },
          ],
        });
        await get().awardXp(
          'treino',
          xpRes.totalXp,
          exLabel,
          false,
          undefined,
          { sessionId: updated.session_id }
        );
      }
      await triggerBayHaptic('light');
    }
  },

  toggleExerciseDisabled: async (exercicioId, disabled, motivo) => {
    const repo = getRepo();
    await repo.setExerciseDisabled(
      exercicioId,
      disabled,
      motivo ?? 'Desativado manualmente pelo usuário'
    );
    const disabledExercises = await repo.getDisabledExercises();
    const state = get();
    const derived = computeDerived({
      plan: state.activePlan,
      todayIso: state.todayIso,
      lastWorkingLoads: state.lastWorkingLoads,
      disabledExercises,
      workoutSessions: state.workoutSessions,
      exerciseExecutions: state.exerciseExecutions,
      setLogs: state.setLogs,
      recentSleepLogs: state.recentSleepLogs,
      todayCheckin: state.todayCheckin,
    });
    await triggerBayHaptic('light');
    set({
      disabledExercises,
      resolvedDay: derived.resolvedDay,
      themeMode: derived.themeMode,
    });
  },

  editHistory: async (edit) => {
    const repo = getRepo();
    const replace = <T extends { id: string }>(rows: T[], record: T) =>
      rows.map((row) => row.id === record.id ? record : row);
    const ensureExists = (rows: { id: string }[], id: string) => {
      if (!rows.some((row) => row.id === id)) throw new Error('Registro não encontrado.');
    };
    const today = (date: string) => date.slice(0, 10) === get().todayIso;
    const record = edit.record;
    switch (edit.kind) {
      case 'workout':
        ensureExists(get().workoutSessions, record.id);
        await repo.saveWorkoutSession(edit.record);
        set((state) => ({
          workoutSessions: replace(state.workoutSessions, edit.record),
          activeWorkoutSession: state.activeWorkoutSession?.id === record.id
            ? edit.record : state.activeWorkoutSession,
        }));
        break;
      case 'set':
        ensureExists(get().setLogs, record.id);
        await repo.saveSetLog(edit.record);
        set((state) => ({ setLogs: replace(state.setLogs, edit.record) }));
        break;
      case 'cardio':
        ensureExists(get().allCardioLogs, record.id);
        await repo.saveCardioLog(edit.record);
        set((state) => {
          const logs = replace(state.allCardioLogs, edit.record);
          return { allCardioLogs: logs, todayCardioLogs: logs.filter((log) => today(log.date)) };
        });
        break;
      case 'meal':
        ensureExists(get().allMealLogs, record.id);
        await repo.saveMealLog(edit.record);
        set((state) => {
          const logs = replace(state.allMealLogs, edit.record);
          const yesterday = addDaysIso(state.todayIso, -1);
          return {
            allMealLogs: logs,
            todayMeals: logs.filter((log) => today(log.date)),
            yesterdayMeals: logs.filter((log) => log.date.slice(0, 10) === yesterday),
          };
        });
        break;
      case 'water':
        ensureExists(get().allHydrationLogs, record.id);
        await repo.saveHydrationLog(edit.record);
        set((state) => {
          const logs = replace(state.allHydrationLogs, edit.record);
          return { allHydrationLogs: logs, todayHydrationLogs: logs.filter((log) => today(log.date)) };
        });
        break;
      case 'sleep':
        ensureExists(get().recentSleepLogs, record.id);
        await repo.saveSleepLog(edit.record);
        set((state) => ({
          recentSleepLogs: replace(state.recentSleepLogs, edit.record),
          todaySleepLog: today(edit.record.date) ? edit.record : state.todaySleepLog,
        }));
        break;
      case 'checkin':
        ensureExists(get().recentCheckins, record.id);
        await repo.saveDailyCheckin(edit.record);
        set((state) => ({
          recentCheckins: replace(state.recentCheckins, edit.record),
          todayCheckin: today(edit.record.date) ? edit.record : state.todayCheckin,
        }));
        break;
    }
    if (!['workout', 'set', 'sleep', 'checkin'].includes(edit.kind)) return;
    const state = get();
    const lastWorkingLoads = edit.kind === 'set'
      ? computeLastWorkingLoads(state.workoutSessions, state.exerciseExecutions, state.setLogs)
      : state.lastWorkingLoads;
    const derived = computeDerived({ ...state, plan: state.activePlan, lastWorkingLoads });
    set({
      lastWorkingLoads,
      resolvedDay: derived.resolvedDay,
      painAdvisories: derived.painAdvisories,
      doubleProgressionReady: derived.doubleProgressionReady,
      themeMode: derived.themeMode,
    });
  },

  startSetTimer: async (executionId, setIndex, targetSec = 45) => {
    const timer: ActiveTimerSnapshot = {
      kind: 'workout_set',
      ref_id: `${executionId}:${setIndex}`,
      started_at: new Date().toISOString(),
      paused_at: null,
      accumulated_paused_ms: 0,
      target_sec: targetSec,
    };
    return startTimer(timer, get().activeTimer, () => set({ activeTimer: timer }), executionId);
  },

  finishSetAndStartRest: async (executionId, setIndex, targetRestSec, exerciseName) => {
    const refId = `${executionId}:${setIndex}`;
    const startedAt = new Date().toISOString();
    const activeTimer = get().activeTimer;
    if (activeTimer?.kind === 'workout_rest' && activeTimer.ref_id === refId) return activeTimer;

    const timer: ActiveTimerSnapshot = {
      kind: 'workout_rest',
      ref_id: refId,
      started_at: startedAt,
      paused_at: null,
      accumulated_paused_ms: 0,
      target_sec: Math.max(15, targetRestSec),
    };
    if (activeTimer?.kind === 'workout_set' && activeTimer.ref_id === refId) {
      timer.set_execution = {
        started_at: activeTimer.started_at,
        elapsed_sec: computeElapsedTimerSec(activeTimer, startedAt).elapsedSec,
      };
    }
    await getRepo().saveActiveTimer(timer);
    set({ activeTimer: timer });
    await triggerBayHaptic('heavy');
    await scheduleRestEndNotification(timer.target_sec, exerciseName);
    return timer;
  },

  clearActiveTimer: async () => {
    await Promise.all([cancelRestEndNotification(), cancelCardioEndNotification()]);
    await getRepo().clearActiveTimer();
    set({ activeTimer: null });
  },

  adjustActiveRestTimer: async (deltaSec) => {
    const current = get().activeTimer;
    if (!current || current.kind !== 'workout_rest') return null;
    const nextTarget = Math.max(15, current.target_sec + Math.round(deltaSec));
    const updated: ActiveTimerSnapshot = {
      ...current,
      target_sec: nextTarget,
    };
    await getRepo().saveActiveTimer(updated);
    set({ activeTimer: updated });

    const nowIso = new Date().toISOString();
    const { remainingSec } = computeElapsedTimerSec(updated, nowIso);
    if (remainingSec > 0 && !updated.paused_at) {
      const execId = updated.ref_id.split(':')[0];
      const exec = get().exerciseExecutions.find((e) => e.id === execId);
      const exId = exec?.substituted_exercicio_id ?? exec?.exercicio_id ?? '';
      const exName = getCatalogExercise(exId)?.nome ?? 'próxima série';
      await scheduleRestEndNotification(remainingSec, exName);
    } else {
      await cancelRestEndNotification();
    }
    await triggerBayHaptic('light');
    return updated;
  },

  deleteSetLog: async (setId) => {
    const state = get();
    const existing = state.setLogs.find((s) => s.id === setId);
    if (!existing) return;
    const exec = state.exerciseExecutions.find((e) => e.id === existing.exercise_execution_id);
    const parentSession = exec
      ? state.workoutSessions.find((ws) => ws.id === exec.session_id)
      : null;
    if (parentSession?.status === 'completed') return;

    const repo = getRepo();
    await repo.deleteSetLog(setId);

    const nextSets = state.setLogs.filter((s) => s.id !== setId);
    const lastWorkingLoads = computeLastWorkingLoads(
      state.workoutSessions,
      state.exerciseExecutions,
      nextSets
    );
    const derived = computeDerived({
      plan: state.activePlan,
      todayIso: state.todayIso,
      lastWorkingLoads,
      disabledExercises: state.disabledExercises,
      workoutSessions: state.workoutSessions,
      exerciseExecutions: state.exerciseExecutions,
      setLogs: nextSets,
      recentSleepLogs: state.recentSleepLogs,
      todayCheckin: state.todayCheckin,
    });

    if (exec) {
      const exId = exec.substituted_exercicio_id ?? exec.exercicio_id;
      const advisory = derived.painAdvisories[exId];
      if (advisory && (advisory.zone === 'amarelo' || advisory.zone === 'vermelho')) {
        await repo.saveClinicalFlag({
          exercicio_id: exId,
          status: advisory.zone === 'vermelho' ? 'alerta_vermelho' : 'alerta_amarelo',
          updated_at: new Date().toISOString(),
          note: advisory.discreetNotice,
        });
      } else {
        await repo.deleteClinicalFlag(exId);
      }
    }

    set({
      setLogs: nextSets,
      lastWorkingLoads,
      resolvedDay: derived.resolvedDay,
      painAdvisories: derived.painAdvisories,
      doubleProgressionReady: derived.doubleProgressionReady,
      themeMode: derived.themeMode,
    });
    await triggerBayHaptic('light');
  },

  logSet: async (setLog, target) => {
    const initialState = get();
    const parentExec = initialState.exerciseExecutions.find(
      (e) => e.id === setLog.exercise_execution_id
    );
    const parentSession = parentExec
      ? initialState.workoutSessions.find((ws) => ws.id === parentExec.session_id)
      : null;
    if (parentSession?.status === 'completed') return;

    const repo = getRepo();
    await repo.saveSetLog(setLog);

    const state = get();
    const existingIdx = state.setLogs.findIndex((s) => s.id === setLog.id);
    const prevSet = existingIdx >= 0 ? state.setLogs[existingIdx] : null;
    const nextSets =
      existingIdx >= 0
        ? state.setLogs.map((s) => (s.id === setLog.id ? setLog : s))
        : [...state.setLogs, setLog];

    // init already loaded the entire history. Use the post-write snapshot instead
    // of reading the same three tables back across the native bridge.
    const lastWorkingLoads = computeLastWorkingLoads(state.workoutSessions, state.exerciseExecutions, nextSets);

    // Recompute clinical pain gate & derived state
    const exec = state.exerciseExecutions.find((e) => e.id === setLog.exercise_execution_id);
    const derived = computeDerived({
      plan: state.activePlan,
      todayIso: state.todayIso,
      lastWorkingLoads,
      disabledExercises: state.disabledExercises,
      workoutSessions: state.workoutSessions,
      exerciseExecutions: state.exerciseExecutions,
      setLogs: nextSets,
      recentSleepLogs: state.recentSleepLogs,
      todayCheckin: state.todayCheckin,
    });

    if (exec) {
      const exId = exec.substituted_exercicio_id ?? exec.exercicio_id;
      const advisory = derived.painAdvisories[exId];
      if (advisory && (advisory.zone === 'amarelo' || advisory.zone === 'vermelho')) {
        await repo.saveClinicalFlag({
          exercicio_id: exId,
          status: advisory.zone === 'vermelho' ? 'alerta_vermelho' : 'alerta_amarelo',
          updated_at: new Date().toISOString(),
          note: advisory.discreetNotice,
        });
      } else {
        await repo.deleteClinicalFlag(exId);
      }
    }

    set({
      setLogs: nextSets,
      lastWorkingLoads,
      resolvedDay: derived.resolvedDay,
      painAdvisories: derived.painAdvisories,
      doubleProgressionReady: derived.doubleProgressionReady,
      themeMode: derived.themeMode,
    });

    // Award scientific XP for completed working / calibration sets
    if (existingIdx < 0 && setLog.tipo_serie !== 'aquecimento' && setLog.status_serie !== 'pulada' && exec) {
      const xpRes = computeWorkoutXp({
        exercises: [
          {
            exercicio_id: exec.substituted_exercicio_id ?? exec.exercicio_id,
            concluido_direto: false,
            sets: [
              {
                tipo_serie: setLog.tipo_serie,
                status_serie: setLog.status_serie,
                rir_real: setLog.rir_real,
                amplitude_rom: setLog.amplitude_rom,
                descanso_real_seg: setLog.descanso_real_seg,
              },
            ],
            target,
          },
        ],
      });

      const badge =
        setLog.tipo_serie === 'calibracao'
          ? 'precisao_lab'
          : xpRes.precision_bonus &&
              nextSets.filter((s) => s.amplitude_rom === 'completa' && s.tipo_serie !== 'aquecimento')
                .length >= 5
            ? 'chip_verde'
            : undefined;

      await get().awardXp(
        'treino',
        xpRes.totalXp,
        `Série registrada (${setLog.carga_kg ?? 0}kg × ${setLog.reps_feitas ?? 0})`,
        xpRes.precision_bonus,
        badge,
        { sessionId: exec.session_id }
      );
    } else if (
      existingIdx >= 0 &&
      prevSet &&
      prevSet.descanso_real_seg === null &&
      setLog.descanso_real_seg !== null &&
      setLog.tipo_serie !== 'aquecimento' &&
      setLog.status_serie !== 'pulada' &&
      exec &&
      target.restSeg > 0
    ) {
      const restMin = Math.round(target.restSeg * 0.8);
      const restMax = Math.round(target.restSeg * 1.25);
      if (setLog.descanso_real_seg >= restMin && setLog.descanso_real_seg <= restMax) {
        await get().awardXp(
          'treino',
          7,
          `Descanso na faixa prescrita (${setLog.descanso_real_seg}s)`,
          true,
          undefined,
          { sessionId: exec.session_id }
        );
      }
    }
  },

  startWorkoutSession: async (sessaoIdOverride) => {
    return get().ensureActiveWorkoutSession(sessaoIdOverride);
  },

  toggleWorkoutPause: async () => {
    const repo = getRepo();
    if (workoutTransitions.has(repo)) return null;
    const state = get();
    const session = state.activeWorkoutSession;
    if (!session || session.status !== 'in_progress') return null;

    workoutTransitions.add(repo);
    try {
      const nowIso = new Date().toISOString();
      const nowMs = Date.parse(nowIso);
      const isResuming = Boolean(session.paused_at);
      let updatedSession: WorkoutSessionLog;
      if (isResuming && session.paused_at) {
        const pauseDelta = Math.max(0, nowMs - Date.parse(session.paused_at));
        updatedSession = {
          ...session,
          paused_at: null,
          accumulated_paused_ms: (session.accumulated_paused_ms ?? 0) + pauseDelta,
        };
      } else {
        updatedSession = {
          ...session,
          paused_at: nowIso,
          accumulated_paused_ms: session.accumulated_paused_ms ?? 0,
        };
      }

      await repo.saveWorkoutSession(updatedSession);

      // Sync active workout_set / workout_rest timer belonging to this session (never touch cardio)
      const fresh = get();
      let nextTimer = fresh.activeTimer;
      const ownsTimer = Boolean(
        nextTimer &&
        nextTimer.kind !== 'cardio' &&
        fresh.exerciseExecutions.some(
          (row) => row.session_id === session.id && nextTimer!.ref_id.startsWith(`${row.id}:`)
        )
      );
      if (ownsTimer && nextTimer) {
        if (isResuming && nextTimer.paused_at) {
          const timerPauseDelta = Math.max(0, nowMs - Date.parse(nextTimer.paused_at));
          nextTimer = {
            ...nextTimer,
            paused_at: null,
            accumulated_paused_ms: (nextTimer.accumulated_paused_ms || 0) + timerPauseDelta,
          };
          await repo.saveActiveTimer(nextTimer);
          if (nextTimer.kind === 'workout_rest') {
            const remaining = computeElapsedTimerSec(nextTimer, nowIso).remainingSec;
            if (remaining > 0) {
              const execId = nextTimer.ref_id.split(':')[0];
              const exec = get().exerciseExecutions.find((e) => e.id === execId);
              const exName = exec
                ? getCatalogExercise(exec.substituted_exercicio_id ?? exec.exercicio_id)?.nome ?? 'exercício'
                : 'exercício';
              await scheduleRestEndNotification(remaining, exName);
            }
          }
        } else if (!isResuming && !nextTimer.paused_at) {
          nextTimer = {
            ...nextTimer,
            paused_at: nowIso,
          };
          await repo.saveActiveTimer(nextTimer);
          if (nextTimer.kind === 'workout_rest') {
            await cancelRestEndNotification();
          }
        }
      }

      await triggerBayHaptic('light');
      set((latest) => ({
        activeWorkoutSession: updatedSession,
        activeTimer: ownsTimer ? nextTimer : latest.activeTimer,
        workoutSessions: latest.workoutSessions.map((ws) =>
          ws.id === updatedSession.id ? updatedSession : ws
        ),
      }));
      return updatedSession;
    } finally {
      workoutTransitions.delete(repo);
    }
  },

  finishWorkoutSession: async () => {
    const repo = getRepo();
    if (workoutTransitions.has(repo)) return;
    const state = get();
    const session = state.activeWorkoutSession;
    if (!session || session.status !== 'in_progress') return;

    workoutTransitions.add(repo);
    try {
      const finishedAt = new Date().toISOString();
      const finishedMs = Date.parse(finishedAt);
      const activeMs = computeWorkoutElapsedMs(session, finishedMs);
      const totalPausedMs =
        (session.accumulated_paused_ms ?? 0) +
        (session.paused_at ? Math.max(0, finishedMs - Date.parse(session.paused_at)) : 0);
      const elapsedMin = Math.max(1, Math.round(activeMs / 60_000));

      const completed: WorkoutSessionLog = {
        ...session,
        finished_at: finishedAt,
        paused_at: null,
        accumulated_paused_ms: totalPausedMs,
        tempo_total_treino_min: elapsedMin,
        status: 'completed',
      };

      const beforeFinish = get();
      const runningTimer = beforeFinish.activeTimer;
      if (runningTimer && runningTimer.kind === 'workout_rest') {
        const sep = runningTimer.ref_id.indexOf(':');
        if (sep > 0) {
          const execId = runningTimer.ref_id.slice(0, sep);
          const setIdx = Number(runningTimer.ref_id.slice(sep + 1));
          const exec = beforeFinish.exerciseExecutions.find(
            (row) => row.id === execId && row.session_id === session.id
          );
          if (exec && Number.isFinite(setIdx)) {
            const matchingSet = beforeFinish.setLogs.find(
              (s) => s.exercise_execution_id === execId && s.set_index === setIdx
            );
            if (matchingSet && matchingSet.descanso_real_seg === null) {
              const elapsedRestSec = computeElapsedTimerSec(runningTimer, finishedAt).elapsedSec;
              await get().logSet(
                { ...matchingSet, descanso_real_seg: elapsedRestSec },
                {
                  rirMin: matchingSet.meta_individual?.rir_alvo ?? exec.prescribed_rir_min,
                  rirMax: matchingSet.meta_individual?.rir_alvo ?? exec.prescribed_rir_max,
                  restSeg: matchingSet.meta_individual?.descanso_seg ?? exec.prescribed_rest_seg,
                }
              );
            }
          }
        }
      }

      await repo.saveWorkoutSession(completed);
      const afterSave = get();
      const timer = afterSave.activeTimer;
      if (timer && timer.kind !== 'cardio' && afterSave.exerciseExecutions.some(
        row => row.session_id === session.id && timer.ref_id.startsWith(row.id + ':')
      )) await get().clearActiveTimer();

      const isDeload = Boolean(
        afterSave.resolvedDay?.overrideActive && afterSave.resolvedDay?.overrideApplied?.tipo === 'deload'
      );

      await get().awardXp(
        isDeload ? 'deload' : 'treino',
        isDeload ? 40 : 25,
        isDeload ? 'Sessão de deload respeitada!' : 'Treino concluído no GymBay!',
        true,
        isDeload ? 'escudo_recarga' : 'balalala',
        { sessionId: session.id }
      );

      await triggerBayHaptic('heavy');
      writeLastExercise(null);

      set((latest) => ({
        activeWorkoutSession: completed,
        activeExerciseExecutionId: null,
        ephemeralPracticeExerciseId: null,
        workoutSessions: latest.workoutSessions.map((ws) =>
          ws.id === completed.id ? completed : ws
        ),
      }));
    } finally {
      workoutTransitions.delete(repo);
    }
  },

  abandonWorkoutSession: async () => {
    const repo = getRepo();
    if (workoutTransitions.has(repo)) return;
    const initial = get();
    const session = initial.activeWorkoutSession;
    if (!session || session.status !== 'in_progress') return;

    workoutTransitions.add(repo);
    try {
      const removedExecIds = new Set(
        initial.exerciseExecutions.filter((e) => e.session_id === session.id).map((e) => e.id)
      );

      const timer = initial.activeTimer;
      const ownsTimer = Boolean(
        timer &&
        timer.kind !== 'cardio' &&
        Array.from(removedExecIds).some((execId) => timer.ref_id.startsWith(`${execId}:`))
      );
      if (ownsTimer) {
        await cancelRestEndNotification();
      }

      // Exact XP, streak & badge rollback for events generated exclusively by this abandoned session
      const allEvents = await repo.getGamificationEvents();
      const sessionEvents = allEvents.filter((ev) => ev.session_id === session.id);
      const remainingEvents = allEvents.filter((ev) => ev.session_id !== session.id);
      const revertedXp = sessionEvents.reduce((sum, ev) => sum + Math.max(0, ev.xp), 0);

      // Re-read fresh store state after async reads so concurrent habit logs are preserved
      const fresh = get();
      const nextSessions = fresh.workoutSessions.filter((ws) => ws.id !== session.id);
      const nextExecs = fresh.exerciseExecutions.filter((e) => e.session_id !== session.id);
      const nextSets = fresh.setLogs.filter((s) => !removedExecIds.has(s.exercise_execution_id));

      const prevGam = fresh.gamification;
      const nextTotalXp = Math.max(0, prevGam.total_xp - revertedXp);
      const { level: nextLevel } = computeLevelFromXp(nextTotalXp);

      const sessionDay = session.date.slice(0, 10);
      const hasOtherTodayActivity = remainingEvents.some((ev) => ev.date.slice(0, 10) === sessionDay);
      let nextLastActiveDate = prevGam.last_active_date;
      let nextStreak = prevGam.current_streak_days;
      let nextLongestStreak = prevGam.longest_streak_days;

      if (!hasOtherTodayActivity && prevGam.last_active_date === sessionDay) {
        const uniqueDates = Array.from(
          new Set(remainingEvents.map((ev) => ev.date.slice(0, 10)))
        ).sort();
        if (uniqueDates.length === 0) {
          nextLastActiveDate = null;
          nextStreak = 0;
          if (prevGam.longest_streak_days === prevGam.current_streak_days) {
            nextLongestStreak = 0;
          }
        } else {
          const latestDate = uniqueDates[uniqueDates.length - 1];
          nextLastActiveDate = latestDate;
          const dateSet = new Set(uniqueDates);
          let streakCount = 1;
          let cursor = latestDate;
          while (dateSet.has(addDaysIso(cursor, -1))) {
            cursor = addDaysIso(cursor, -1);
            streakCount += 1;
          }
          nextStreak = streakCount;

          if (prevGam.longest_streak_days === prevGam.current_streak_days) {
            let maxRun = 0;
            for (const d of uniqueDates) {
              if (!dateSet.has(addDaysIso(d, -1))) {
                let run = 1;
                let curr = d;
                while (dateSet.has(addDaysIso(curr, 1))) {
                  curr = addDaysIso(curr, 1);
                  run += 1;
                }
                if (run > maxRun) maxRun = run;
              }
            }
            nextLongestStreak = maxRun;
          }
        }
      }

      const nextBadges = prevGam.badges.filter((badge) => {
        if (badge === 'calibracao_sensores' && nextLongestStreak < 7) return false;
        if (
          badge === 'precisao_lab' &&
          !remainingEvents.some((ev) => ev.category === 'treino' && ev.precision_bonus)
        ) {
          return false;
        }
        return true;
      });

      const nextGam: GamificationState = {
        ...prevGam,
        total_xp: nextTotalXp,
        level: nextLevel,
        current_streak_days: nextStreak,
        longest_streak_days: Math.max(nextStreak, nextLongestStreak),
        badges: nextBadges,
        last_active_date: nextLastActiveDate,
      };

      const nextLastWorkingLoads = computeLastWorkingLoads(nextSessions, nextExecs, nextSets);
      const derived = computeDerived({
        plan: fresh.activePlan,
        todayIso: fresh.todayIso,
        lastWorkingLoads: nextLastWorkingLoads,
        disabledExercises: fresh.disabledExercises,
        workoutSessions: nextSessions,
        exerciseExecutions: nextExecs,
        setLogs: nextSets,
        recentSleepLogs: fresh.recentSleepLogs,
        todayCheckin: fresh.todayCheckin,
      });

      // Reconcile clinical_flags: preserve manual releases and rebuild status/note from recalculated painAdvisories
      const existingFlags = await repo.getClinicalFlags();
      const nowIso = new Date().toISOString();
      const nextClinicalFlags = existingFlags.flatMap((flag) => {
        if (flag.status === 'liberado_manualmente') return [flag];
        const advisory = derived.painAdvisories[flag.exercicio_id];
        if (!advisory || (advisory.zone !== 'amarelo' && advisory.zone !== 'vermelho')) {
          return [];
        }
        const expectedStatus =
          advisory.zone === 'vermelho' ? ('alerta_vermelho' as const) : ('alerta_amarelo' as const);
        return [
          flag.status === expectedStatus && flag.note === advisory.discreetNotice
            ? flag
            : {
                ...flag,
                status: expectedStatus,
                note: advisory.discreetNotice,
                updated_at: nowIso,
              },
        ];
      });

      await repo.deleteWorkoutSession(session.id, {
        clearActiveTimer: ownsTimer,
        gamificationState: nextGam,
        removeGamificationEventIds: sessionEvents.map((ev) => ev.id),
        clinicalFlagsToReplace: nextClinicalFlags,
      });

      writeLastExercise(null);
      await triggerBayHaptic('medium');

      const fallbackActive =
        nextSessions.find((ws) => ws.status === 'in_progress') ?? null;

      set((latest) => ({
        activeWorkoutSession: fallbackActive,
        activeExerciseExecutionId: null,
        activeTimer: ownsTimer ? null : latest.activeTimer,
        workoutSessions: latest.workoutSessions.filter((ws) => ws.id !== session.id),
        exerciseExecutions: latest.exerciseExecutions.filter((e) => e.session_id !== session.id),
        setLogs: latest.setLogs.filter((s) => !removedExecIds.has(s.exercise_execution_id)),
        lastWorkingLoads: nextLastWorkingLoads,
        resolvedDay: derived.resolvedDay,
        painAdvisories: derived.painAdvisories,
        doubleProgressionReady: derived.doubleProgressionReady,
        themeMode: derived.themeMode,
        gamification: nextGam,
        gamificationEvents: remainingEvents.slice(0, 40),
      }));
    } finally {
      workoutTransitions.delete(repo);
    }
  },

  prolongCardio: async (ref, meta) => {
    const current = get().activeTimer;
    if (current?.kind !== 'cardio' || current.ref_id !== ref) return;
    const updated = { ...current, cardio_meta: { ...meta, prolonging: true } };
    await getRepo().saveActiveTimer(updated);
    set({ activeTimer: updated });
  },

  startCardioTimer: async (targetMin, meta) => {
    const timer: ActiveTimerSnapshot = {
      kind: 'cardio',
      ref_id: genId('cardio_run'),
      ...(meta && { cardio_meta: meta }),
      started_at: new Date().toISOString(),
      paused_at: null,
      accumulated_paused_ms: 0,
      target_sec: Math.max(60, Math.round(targetMin * 60)),
    };
    const started = await startTimer(timer, get().activeTimer, () => set({ activeTimer: timer }));
    await scheduleCardioEndNotification(started.target_sec, meta?.modalidade ?? 'Cardio');
    return started;
  },

  toggleCardioTimerPause: async () => {
    const current = get().activeTimer;
    if (!current || current.kind !== 'cardio') return null;
    const nowIso = new Date().toISOString();

    let updated: ActiveTimerSnapshot;
    if (current.paused_at) {
      const pauseDelta = Math.max(0, Date.parse(nowIso) - Date.parse(current.paused_at));
      updated = {
        ...current,
        paused_at: null,
        accumulated_paused_ms: (current.accumulated_paused_ms || 0) + pauseDelta,
      };
    } else {
      updated = {
        ...current,
        paused_at: nowIso,
      };
    }
    await getRepo().saveActiveTimer(updated);
    if (updated.paused_at) {
      await cancelCardioEndNotification();
    } else {
      const { remainingSec } = computeElapsedTimerSec(updated, nowIso);
      if (remainingSec > 0) {
        await scheduleCardioEndNotification(
          remainingSec,
          updated.cardio_meta?.modalidade ?? 'Cardio'
        );
      }
    }
    await triggerBayHaptic('light');
    set({ activeTimer: updated });
    return updated;
  },

  saveCardioLog: async (input) => {
    const todayIso = get().todayIso;
    const targetDate = clampRoutineDate(input.date, todayIso);
    const record: CardioLog = {
      ...input,
      date: targetDate,
      id: genId('cardio'),
    };
    const repo = getRepo();
    await repo.saveCardioLog(record);
    window.dispatchEvent(new CustomEvent('baygym:activity-success', { detail: { kind: 'cardio', value: Math.round((record.duracao_real_seg + record.tempo_prolongado_seg) / 60) } }));
    // A manual log may be added while a set or rest timer is running.
    if (record.origem_registro !== 'manual' && get().activeTimer?.kind === 'cardio') {
      await get().clearActiveTimer();
    }
    const state = get();
    const nextAll = [...state.allCardioLogs, record];
    const nextToday = nextAll.filter((c) => c.date.slice(0, 10) === state.todayIso);
    set({ allCardioLogs: nextAll, todayCardioLogs: nextToday });
    await get().awardXp(
      'cardio',
      30,
      `Cardio concluído: ${record.modalidade} (${Math.round((record.duracao_real_seg + record.tempo_prolongado_seg) / 60)} min)`,
      true,
      undefined,
      { date: targetDate }
    );
    await triggerBayHaptic('heavy');
    return record;
  },

  addMealLog: async (input) => {
    const todayIso = get().todayIso;
    const targetDate = clampRoutineDate(input.date, todayIso);
    const meal: MealLog = {
      ...input,
      date: targetDate,
      id: genId('meal'),
      logged_at: new Date().toISOString(),
    };
    await getRepo().saveMealLog(meal);
    window.dispatchEvent(new CustomEvent('baygym:activity-success', { detail: { kind: 'meal', value: meal.nome_refeicao } }));
    const yesterdayIso = addDaysIso(todayIso, -1);
    set((s) => ({
      todayMeals: targetDate === s.todayIso ? [...s.todayMeals, meal] : s.todayMeals,
      yesterdayMeals: targetDate === yesterdayIso ? [...s.yesterdayMeals, meal] : s.yesterdayMeals,
      allMealLogs: [...s.allMealLogs, meal],
    }));
    await get().awardXp('macros', 15, `Refeição registrada: ${meal.nome_refeicao}`, false, undefined, {
      date: targetDate,
      mealId: meal.id,
    });
    await triggerBayHaptic('light');
    return meal;
  },

  updateMealLog: async (id, patch) => {
    const current = get().allMealLogs.find((m) => m.id === id);
    if (!current) return null;
    const updated: MealLog = {
      ...current,
      ...patch,
      id: current.id,
      date: current.date,
      logged_at: current.logged_at,
    };
    await getRepo().saveMealLog(updated);
    set((s) => ({
      todayMeals: s.todayMeals.map((m) => (m.id === id ? updated : m)),
      yesterdayMeals: s.yesterdayMeals.map((m) => (m.id === id ? updated : m)),
      allMealLogs: s.allMealLogs.map((m) => (m.id === id ? updated : m)),
    }));
    await triggerBayHaptic('light');
    return updated;
  },

  deleteMealLog: async (id) => {
    const repo = getRepo();
    const targetMeal = get().allMealLogs.find((m) => m.id === id);
    const allEvents = await repo.getGamificationEvents();
    const mealEvents = allEvents.filter((ev) => ev.meal_id === id);
    const removeIds = mealEvents.map((ev) => ev.id);

    if (removeIds.length === 0) {
      await repo.deleteMealLog(id);
      set((s) => ({
        todayMeals: s.todayMeals.filter((m) => m.id !== id),
        yesterdayMeals: s.yesterdayMeals.filter((m) => m.id !== id),
        allMealLogs: s.allMealLogs.filter((m) => m.id !== id),
      }));
      return;
    }

    const remainingEvents = allEvents.filter((ev) => ev.meal_id !== id);
    const revertedXp = mealEvents.reduce((sum, ev) => sum + Math.max(0, ev.xp), 0);
    const fresh = get();
    const prevGam = fresh.gamification;
    const nextTotalXp = Math.max(0, prevGam.total_xp - revertedXp);
    const { level: nextLevel } = computeLevelFromXp(nextTotalXp);

    const mealDay = targetMeal?.date.slice(0, 10) ?? mealEvents[0]?.date.slice(0, 10) ?? fresh.todayIso;
    const hasOtherDayActivity = remainingEvents.some((ev) => ev.date.slice(0, 10) === mealDay);
    let nextLastActiveDate = prevGam.last_active_date;
    let nextStreak = prevGam.current_streak_days;
    let nextLongestStreak = prevGam.longest_streak_days;

    if (!hasOtherDayActivity && prevGam.last_active_date === mealDay) {
      const uniqueDates = Array.from(
        new Set(remainingEvents.map((ev) => ev.date.slice(0, 10)))
      ).sort();
      if (uniqueDates.length === 0) {
        nextLastActiveDate = null;
        nextStreak = 0;
        if (prevGam.longest_streak_days === prevGam.current_streak_days) {
          nextLongestStreak = 0;
        }
      } else {
        const latestDate = uniqueDates[uniqueDates.length - 1];
        nextLastActiveDate = latestDate;
        const dateSet = new Set(uniqueDates);
        let streakCount = 1;
        let cursor = latestDate;
        while (dateSet.has(addDaysIso(cursor, -1))) {
          cursor = addDaysIso(cursor, -1);
          streakCount += 1;
        }
        nextStreak = streakCount;
        if (prevGam.longest_streak_days === prevGam.current_streak_days) {
          nextLongestStreak = Math.max(nextStreak, 0);
        }
      }
    }

    const updatedGam: GamificationState = {
      ...prevGam,
      total_xp: nextTotalXp,
      level: nextLevel,
      current_streak_days: nextStreak,
      longest_streak_days: nextLongestStreak,
      last_active_date: nextLastActiveDate,
    };

    await repo.deleteMealLog(id, {
      gamificationState: updatedGam,
      removeGamificationEventIds: removeIds,
    });
    const removedSet = new Set(removeIds);
    set((s) => ({
      todayMeals: s.todayMeals.filter((m) => m.id !== id),
      yesterdayMeals: s.yesterdayMeals.filter((m) => m.id !== id),
      allMealLogs: s.allMealLogs.filter((m) => m.id !== id),
      gamification: updatedGam,
      gamificationEvents: s.gamificationEvents.filter((ev) => !removedSet.has(ev.id)),
    }));
  },

  estimateMealWithAi: async ({ imageBase64, mimeType, textDescription, targetDate }) => {
    const apiKey = await secureKeyStore.getGeminiApiKey();
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    const enqueue = async () => {
      const item = await queueOfflineMealEstimation(getRepo(), {
        type: imageBase64 ? 'meal_photo' : 'meal_text',
        target_date: clampRoutineDate(targetDate, get().todayIso),
        text_prompt: textDescription ?? null,
        image_base64: imageBase64 ?? null,
        mime_type: mimeType ?? null,
      });
      const pendingAiQueue = await getRepo().getPendingAiQueue();
      set({ pendingAiQueue });
      return { queuedOffline: true as const, item };
    };

    if (isOffline || !apiKey) {
      return enqueue();
    }

    const transport = clientFor(apiKey, 'fast', get().userProfile);
    const model = get().userProfile?.modelo_assistente_rapido ?? DEFAULT_FAST_MODEL;
    try {
      return await estimateMealFromPhotoOrText({
        imageBase64,
        mimeType,
        textDescription,
        transport,
        model,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isNetworkFailure =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        err instanceof TypeError ||
        /failed to fetch|networkerror|network request failed|load failed|err_internet|offline|verifique a rede/i.test(
          msg
        );
      if (isNetworkFailure) {
        return enqueue();
      }
      throw err;
    }
  },

  copyYesterdayMeals: async (targetDateOverride) => {
    const state = get();
    const targetDate = clampRoutineDate(targetDateOverride, state.todayIso);
    const sourceDate = addDaysIso(targetDate, -1);
    const sourceMeals = state.allMealLogs.filter((m) => m.date.slice(0, 10) === sourceDate);
    if (sourceMeals.length === 0) return 0;

    // Prevent accidental double-copy of identical meals into the same target day
    const existingKeys = new Set(
      state.allMealLogs
        .filter((m) => m.date.slice(0, 10) === targetDate)
        .map(
          (m) =>
            `${m.nome_refeicao.trim().toLowerCase()}|${Math.round(m.calorias_kcal)}|${Math.round(m.proteina_g)}|${Math.round(m.carboidrato_g)}|${Math.round(m.gordura_g)}`
        )
    );
    const mealsToCopy = sourceMeals.filter((m) => {
      const key = `${m.nome_refeicao.trim().toLowerCase()}|${Math.round(m.calorias_kcal)}|${Math.round(m.proteina_g)}|${Math.round(m.carboidrato_g)}|${Math.round(m.gordura_g)}`;
      return !existingKeys.has(key);
    });
    if (mealsToCopy.length === 0) return 0;

    const repo = getRepo();
    const copied: MealLog[] = [];
    for (const m of mealsToCopy) {
      const next: MealLog = {
        ...m,
        id: genId('meal'),
        date: targetDate,
        logged_at: new Date().toISOString(),
        // Never propagate AI photo/text origin to copied meals so adherence metrics stay honest
        origem_registro: m.origem_registro === 'favorito' ? 'favorito' : 'manual',
        confianca_ia: null,
      };
      await repo.saveMealLog(next);
      copied.push(next);
    }
    const yesterdayIso = addDaysIso(state.todayIso, -1);
    set((s) => ({
      todayMeals: targetDate === s.todayIso ? [...s.todayMeals, ...copied] : s.todayMeals,
      yesterdayMeals: targetDate === yesterdayIso ? [...s.yesterdayMeals, ...copied] : s.yesterdayMeals,
      allMealLogs: [...s.allMealLogs, ...copied],
    }));
    await triggerBayHaptic('medium');
    return copied.length;
  },

  saveMealFavorite: async (favInput) => {
    const existingList = get().mealFavorites;
    const normalizedName = favInput.nome_refeicao.trim().toLowerCase();
    const existing =
      (favInput.id ? existingList.find((f) => f.id === favInput.id) : undefined) ??
      existingList.find((f) => f.nome_refeicao.trim().toLowerCase() === normalizedName);
    const fav: MealFavorite = {
      ...favInput,
      nome_refeicao: favInput.nome_refeicao.trim(),
      categoria: favInput.categoria ?? existing?.categoria ?? 'outro',
      observacao: favInput.observacao ?? existing?.observacao ?? null,
      id: existing?.id ?? genId('fav'),
      created_at: existing?.created_at ?? new Date().toISOString(),
    };
    await getRepo().saveMealFavorite(fav);
    const mealFavorites = await getRepo().getMealFavorites();
    set({ mealFavorites });
    return fav;
  },

  deleteMealFavorite: async (id) => {
    await getRepo().deleteMealFavorite(id);
    const mealFavorites = await getRepo().getMealFavorites();
    set({ mealFavorites });
  },

  deletePendingAiItem: async (id) => {
    await getRepo().removePendingAiItem(id);
    const pendingAiQueue = await getRepo().getPendingAiQueue();
    set({ pendingAiQueue });
  },

  updateActivePlanNutrition: async (patch) => {
    const { activePlan, planVersions, todayIso, lastWorkingLoads, disabledExercises } = get();
    if (!activePlan) {
      throw new Error('Nenhum plano ativo encontrado.');
    }
    const record = planVersions.find((row) => row.is_active);
    if (!record) {
      throw new Error('Registro do plano ativo indisponível.');
    }
    const nextPlan: PlanoAtivo = structuredClone(activePlan);
    const currentNut = nextPlan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria;
    nextPlan.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria = {
      ...currentNut,
      ...patch,
    };
    const checked = validatePlanoAtivo(nextPlan, { enforceCatalog: false });
    if (!checked.valid || !checked.plan) {
      throw new Error(checked.errors[0] || 'Metas nutricionais inválidas.');
    }
    const snapshot: PlanVersionRecord = {
      ...record,
      plan_json: JSON.stringify(checked.plan),
    };
    await getRepo().savePlanVersion(snapshot);
    const disabledSet = new Set(disabledExercises.map((d) => d.exercicio_id));
    const resolvedDay = resolveDailyPlan(checked.plan, todayIso, lastWorkingLoads, disabledSet);
    set({
      activePlan: checked.plan,
      resolvedDay,
      planVersions: planVersions.map((row) => (row.id === record.id ? snapshot : row)),
    });
  },

  applyReactiveDeload: async (days = 7) => {
    const state = get();
    if (!state.activePlan) {
      throw new Error('Nenhum plano ativo encontrado para aplicar deload.');
    }
    const record = state.planVersions.find((row) => row.is_active);
    if (!record) {
      throw new Error('Registro do plano ativo indisponível.');
    }
    const safeDays = Math.max(3, Math.min(14, Math.round(days)));
    const nextPlan: PlanoAtivo = structuredClone(state.activePlan);
    nextPlan.override_temporario = {
      ativo: true,
      tipo: 'deload',
      data_inicio: state.todayIso.slice(0, 10),
      data_fim: addDaysIso(state.todayIso.slice(0, 10), safeDays - 1),
      multiplicador_series: 0.6,
      rir_alvo: '3-4',
      auto_reverter: true,
      motivo: 'Deload reativo aplicado manualmente via Calibração Adaptativa Local.',
    };
    const checked = validatePlanoAtivo(nextPlan, { enforceCatalog: false });
    if (!checked.valid || !checked.plan) {
      throw new Error(checked.errors[0] || 'Falha ao aplicar deload reativo.');
    }
    const snapshot: PlanVersionRecord = {
      ...record,
      plan_json: JSON.stringify(checked.plan),
    };
    await getRepo().savePlanVersion(snapshot);
    const derived = computeDerived({
      plan: checked.plan,
      todayIso: state.todayIso,
      lastWorkingLoads: state.lastWorkingLoads,
      disabledExercises: state.disabledExercises,
      workoutSessions: state.workoutSessions,
      exerciseExecutions: state.exerciseExecutions,
      setLogs: state.setLogs,
      recentSleepLogs: state.recentSleepLogs,
      todayCheckin: state.todayCheckin,
    });
    set({
      activePlan: checked.plan,
      resolvedDay: derived.resolvedDay,
      themeMode: derived.themeMode,
      planVersions: state.planVersions.map((row) => (row.id === record.id ? snapshot : row)),
    });
    await triggerBayHaptic('medium');
  },

  addProgressPhoto: async (input) => {
    const photo: ProgressPhotoRecord = {
      id: genId('photo'),
      date: input.date.slice(0, 10),
      taken_at: new Date().toISOString(),
      image_base64: input.imageBase64,
      mime_type: input.mimeType || 'image/jpeg',
      angle: input.angle,
      note: input.note?.trim() ? input.note.trim() : null,
    };
    await getRepo().saveProgressPhoto(photo);
    const next = [...get().progressPhotos, photo].sort(
      (a, b) => a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) || a.taken_at.localeCompare(b.taken_at)
    );
    set({ progressPhotos: next });
    await triggerBayHaptic('light');
    return photo;
  },

  deleteProgressPhoto: async (id) => {
    await getRepo().deleteProgressPhoto(id);
    set({ progressPhotos: get().progressPhotos.filter((p) => p.id !== id) });
    await triggerBayHaptic('light');
  },

  syncPendingAiQueue: async () => {
    const apiKey = await secureKeyStore.getGeminiApiKey();
    if (!apiKey) {
      throw new Error('Configure sua chave de IA nas configurações para sincronizar a fila.');
    }
    const repo = getRepo();
    const transport = clientFor(apiKey, 'fast', get().userProfile);
    const model = get().userProfile?.modelo_assistente_rapido ?? DEFAULT_FAST_MODEL;
    const res = await processPendingMealQueue({ repo, transport, model });
    const [pendingAiQueue, allMealLogs] = await Promise.all([
      repo.getPendingAiQueue(),
      repo.getMealLogs(),
    ]);
    const todayIso = get().todayIso;
    const yesterdayIso = addDaysIso(todayIso, -1);
    const todayMeals = allMealLogs.filter((m) => m.date.slice(0, 10) === todayIso);
    const yesterdayMeals = allMealLogs.filter((m) => m.date.slice(0, 10) === yesterdayIso);
    set({ pendingAiQueue, todayMeals, yesterdayMeals, allMealLogs });
    return res;
  },

  addHydration: async (aguaMl, modo = 'copos', targetDateOverride) => {
    const state = get();
    const targetDate = clampRoutineDate(targetDateOverride, state.todayIso);
    const log: HydrationLog = {
      id: genId('hyd'),
      date: targetDate,
      logged_at: new Date().toISOString(),
      agua_ml: aguaMl,
      modo_registro: modo,
    };
    await getRepo().saveHydrationLog(log);
    const dayLogsBefore = state.allHydrationLogs.filter((h) => h.date.slice(0, 10) === targetDate);
    const nextDayTotal = dayLogsBefore.reduce((sum, item) => sum + item.agua_ml, aguaMl);
    window.dispatchEvent(
      new CustomEvent('baygym:activity-success', {
        detail: { kind: 'water', value: nextDayTotal, goal: state.resolvedDay?.hydrationMetaMl },
      })
    );
    set((s) => ({
      todayHydrationLogs:
        targetDate === s.todayIso ? [...s.todayHydrationLogs, log] : s.todayHydrationLogs,
      allHydrationLogs: [...s.allHydrationLogs, log],
    }));

    const meta = state.resolvedDay?.hydrationMetaMl ?? 2500;
    const daySleep = state.recentSleepLogs.find((s) => s.date.slice(0, 10) === targetDate) ?? null;
    const sleepHit = Boolean(
      daySleep && state.resolvedDay && daySleep.horas_sono >= state.resolvedDay.sleepMeta.min
    );
    await get().awardXp(
      'hidratacao',
      nextDayTotal >= meta ? 15 : 5,
      `Hidratação +${aguaMl} ml`,
      nextDayTotal >= meta,
      nextDayTotal >= meta && sleepHit ? 'bateria_100' : undefined,
      { date: targetDate }
    );
    await triggerBayHaptic('light');
  },

  deleteHydrationLog: async (id) => {
    await getRepo().deleteHydrationLog(id);
    set((s) => ({
      todayHydrationLogs: s.todayHydrationLogs.filter((h) => h.id !== id),
      allHydrationLogs: s.allHydrationLogs.filter((h) => h.id !== id),
    }));
  },

  saveSleepLog: async (horas, qualidade, observacao, targetDateOverride) => {
    const state = get();
    const targetDate = clampRoutineDate(targetDateOverride, state.todayIso);
    const existingForDay =
      state.recentSleepLogs.find((s) => s.date.slice(0, 10) === targetDate) ?? null;
    const log: SleepLog = {
      id: existingForDay?.id ?? `sleep_${targetDate}`,
      date: targetDate,
      horas_sono: horas,
      qualidade_sono: qualidade,
      observacao: observacao?.trim() || null,
    };
    const repo = getRepo();
    await repo.saveSleepLog(log);
    if (!existingForDay) {
      window.dispatchEvent(
        new CustomEvent('baygym:activity-success', {
          detail: { kind: 'sleep', value: horas, goal: state.resolvedDay?.sleepMeta.min },
        })
      );
    }
    const recentSleepLogs = await repo.getSleepLogs();
    const fresh = get();
    const nextTodaySleep =
      recentSleepLogs.find((s) => s.date.slice(0, 10) === fresh.todayIso) ?? null;
    const derived = computeDerived({
      plan: fresh.activePlan,
      todayIso: fresh.todayIso,
      lastWorkingLoads: fresh.lastWorkingLoads,
      disabledExercises: fresh.disabledExercises,
      workoutSessions: fresh.workoutSessions,
      exerciseExecutions: fresh.exerciseExecutions,
      setLogs: fresh.setLogs,
      recentSleepLogs,
      todayCheckin: fresh.todayCheckin,
    });
    set({
      todaySleepLog: nextTodaySleep,
      recentSleepLogs,
      themeMode: derived.themeMode,
    });
    const waterTotal = fresh.allHydrationLogs
      .filter((h) => h.date.slice(0, 10) === targetDate)
      .reduce((acc, h) => acc + h.agua_ml, 0);
    const waterHit = waterTotal >= (fresh.resolvedDay?.hydrationMetaMl ?? 2500);
    const sleepHit = horas >= (fresh.resolvedDay?.sleepMeta.min ?? 7);
    await get().awardXp(
      'sono',
      sleepHit ? 20 : 10,
      `Sono registrado: ${horas}h (qualidade ${qualidade}/5)`,
      sleepHit,
      sleepHit && waterHit ? 'bateria_100' : undefined,
      { date: targetDate }
    );
    await triggerBayHaptic('light');
  },

  saveMeasurements: async (date,patch) => {
    const repo=getRepo();
    const previous=get().recentCheckins.find(c=>c.date.slice(0,10)===date);
    const row=withMeasurements(previous,date,get().todayIso,patch);
    await repo.saveDailyCheckin(row);
    const recentCheckins=await repo.getDailyCheckins();
    set({recentCheckins,todayCheckin:recentCheckins.find(c=>c.date.slice(0,10)===get().todayIso)??null});
  },

  saveDailyCheckin: async (input, targetDateOverride) => {
    const state = get();
    const targetDate = clampRoutineDate(targetDateOverride, state.todayIso);
    const prev = state.recentCheckins.find((c) => c.date.slice(0, 10) === targetDate) ?? null;
    const next: DailyCheckinLog = {
      ...prev, ...input,
      id: prev?.id ?? `checkin_${targetDate}`,
      date: targetDate,
      fadiga_1_5: input.fadiga_1_5 !== undefined ? input.fadiga_1_5 : prev?.fadiga_1_5 ?? null,
      nota_excecao_tipo: input.nota_excecao_tipo ?? prev?.nota_excecao_tipo ?? 'nenhuma',
      nota_excecao_texto:
        input.nota_excecao_texto !== undefined
          ? input.nota_excecao_texto
          : prev?.nota_excecao_texto ?? null,
      creatina_tomada:
        input.creatina_tomada !== undefined ? input.creatina_tomada : prev?.creatina_tomada ?? null,
      peso_jejum_kg:
        input.peso_jejum_kg !== undefined ? input.peso_jejum_kg : prev?.peso_jejum_kg ?? null,
      cintura_cm: input.cintura_cm !== undefined ? input.cintura_cm : prev?.cintura_cm ?? null,
    };
    const repo = getRepo();
    await repo.saveDailyCheckin(next);
    const recentCheckins = await repo.getDailyCheckins();
    const fresh = get();
    const nextTodayCheckin =
      recentCheckins.find((c) => c.date.slice(0, 10) === fresh.todayIso) ?? null;
    const derived = computeDerived({
      plan: fresh.activePlan,
      todayIso: fresh.todayIso,
      lastWorkingLoads: fresh.lastWorkingLoads,
      disabledExercises: fresh.disabledExercises,
      workoutSessions: fresh.workoutSessions,
      exerciseExecutions: fresh.exerciseExecutions,
      setLogs: fresh.setLogs,
      recentSleepLogs: fresh.recentSleepLogs,
      todayCheckin: nextTodayCheckin,
    });
    set({
      todayCheckin: nextTodayCheckin,
      recentCheckins,
      themeMode: derived.themeMode,
    });
    await get().awardXp('autoavaliacao', 15, 'Check-in diário atualizado', true, undefined, {
      date: targetDate,
    });
    await triggerBayHaptic('light');
  },

  awardXp: async (category, xp, label, precisionBonus = false, badgeToUnlock, options) => {
    if (xp <= 0) return;
    const repo = getRepo();
    const state = get();
    const today = state.todayIso;
    const eventDate = options?.date ? clampRoutineDate(options.date, today) : today;
    const prev = state.gamification;

    let streak = prev.current_streak_days;
    let lastActiveDate = prev.last_active_date;
    if (eventDate === today) {
      if (prev.last_active_date !== today) {
        const yesterday = addDaysIso(today, -1);
        streak = prev.last_active_date === yesterday ? prev.current_streak_days + 1 : 1;
      }
      lastActiveDate = today;
    } else if (!prev.last_active_date) {
      lastActiveDate = eventDate;
      streak = 1;
    } else if (eventDate > prev.last_active_date) {
      const dayBefore = addDaysIso(eventDate, -1);
      streak = prev.last_active_date === dayBefore ? prev.current_streak_days + 1 : 1;
      lastActiveDate = eventDate;
    }

    const totalXp = prev.total_xp + xp;
    const { level } = computeLevelFromXp(totalXp);
    const badges = new Set(prev.badges);
    if (badgeToUnlock) badges.add(badgeToUnlock);
    if (streak >= 7) badges.add('calibracao_sensores');

    const updatedGam: GamificationState = {
      id: 'default',
      total_xp: totalXp,
      level,
      current_streak_days: streak,
      longest_streak_days: Math.max(prev.longest_streak_days, streak),
      badges: Array.from(badges),
      last_active_date: lastActiveDate,
    };

    const event: GamificationEvent = {
      id: genId('xp'),
      date: eventDate,
      created_at: new Date().toISOString(),
      category,
      xp,
      label,
      precision_bonus: precisionBonus,
      ...(options?.sessionId ? { session_id: options.sessionId } : {}),
      ...(options?.mealId ? { meal_id: options.mealId } : {}),
    };

    await repo.saveGamificationAward(updatedGam, event);
    set({
      gamification: updatedGam,
      gamificationEvents: [event, ...state.gamificationEvents].slice(0, 40),
    });
  },

  previewManualPlan: (text) => {
    const state = get();
    const current = state.activePlan;
    if (!current) throw new Error('Selecione um plano inicial antes da revisão.');
    const check = parseProposal(text,current,new Set(state.disabledExercises.map(d=>d.exercicio_id)));
    const history = check.plan.historico_ajustes.find(entry => entry.versao === check.plan!.versao);
    const next = { ...check.plan, versao: nextRevision(state.planVersions),
      ...schedule(current.intervalo_revisao_dias, getTodayIsoLocal()) };
    const proposal: PendingPlanProposal = {
      previousPlan: current, proposedPlan: next, originalJson: text,
      triggerEvent: history?.tipo_evento === 'replanejamento_perfil' ? 'replanejamento_perfil' : 'revisao_periodica',
      reportMarkdown: check.report,
      summaryDiffMarkdown: check.summary,
    };
    safeSetItem(preferenceKeys.proposal, JSON.stringify(proposal));
    set({pendingPlanProposal:proposal,reviewOpen:true});
  },

  computeLocalReviewAggregates: () => {
    const state = get();
    if (!state.activePlan) return null;
    const endIso = state.todayIso;
    const startIso = reviewStart(state.activePlan, endIso);
    return computeReviewAggregates(
      state.activePlan,
      {
        workoutSessions: state.workoutSessions,
        exerciseExecutions: state.exerciseExecutions,
        setLogs: state.setLogs,
        cardioLogs: state.allCardioLogs,
        mealLogs: state.allMealLogs,
        hydrationLogs: state.allHydrationLogs,
        sleepLogs: state.recentSleepLogs,
        dailyCheckins: state.recentCheckins,
      },
      startIso,
      endIso
    );
  },

  generatePeriodicReviewProposal: async () => {
    const state = get();
    if (!state.activePlan) {
      throw new Error('Nenhum plano ativo encontrado.');
    }
    const apiKey = await secureKeyStore.getGeminiApiKey();
    if (!apiKey) {
      throw new Error('Configure sua chave de IA nas configurações para executar a revisão IA.');
    }

    const repo = getRepo();
    const endIso = state.todayIso;
    const startIso = reviewStart(state.activePlan, endIso);

    const [
      workoutSessions,
      exerciseExecutions,
      setLogs,
      cardioLogs,
      mealLogs,
      hydrationLogs,
      sleepLogs,
      dailyCheckins,
    ] = await Promise.all([
      repo.getWorkoutSessions(),
      repo.getAllExerciseExecutions(),
      repo.getAllSetLogs(),
      repo.getCardioLogs(),
      repo.getMealLogs(),
      repo.getHydrationLogs(),
      repo.getSleepLogs(),
      repo.getDailyCheckins(),
    ]);

    const aggregates = computeReviewAggregates(
      state.activePlan,
      {
        workoutSessions,
        exerciseExecutions,
        setLogs,
        cardioLogs,
        mealLogs,
        hydrationLogs,
        sleepLogs,
        dailyCheckins,
      },
      startIso,
      endIso
    );

    const disabledSet = new Set(state.disabledExercises.map((d) => d.exercicio_id));
    const transport = clientFor(apiKey, 'plan', get().userProfile);
    const result = await runPeriodicReview({
      currentPlan: state.activePlan,
      aggregates,
      logsSummary: {
        periodo: { inicio: startIso, fim: endIso },
        exercicios_desativados: state.disabledExercises,
        registros: createReviewPacket(await repo.exportSnapshot(),endIso).resumo_logs,
      },
      transport,
      model: state.userProfile?.modelo_agente_protocolo ?? DEFAULT_PROTOCOL_MODEL,
      disabledExerciseIds: disabledSet,
    });

    const proposal: PendingPlanProposal = {
      triggerEvent: 'revisao_periodica',
      previousPlan: state.activePlan,
      proposedPlan: { ...result.plan, ...schedule(state.activePlan.intervalo_revisao_dias, getTodayIsoLocal()) },
      reportMarkdown: result.reportMarkdown,
      summaryDiffMarkdown: result.summaryDiffMarkdown,
    };
    safeSetItem(preferenceKeys.proposal, JSON.stringify(proposal));
    set({ pendingPlanProposal: proposal, reviewOpen: true });
    return proposal;
  },

  generateProfileReplanProposal: async (updatedProfile) => {
    const state = get();
    if (!state.activePlan) {
      throw new Error('Nenhum plano ativo encontrado.');
    }
    const apiKey = await secureKeyStore.getGeminiApiKey();
    if (!apiKey) {
      throw new Error('Configure sua chave de IA nas configurações para replanejar com IA.');
    }

    const {config} = decodeConnection(apiKey, state.userProfile);
    const savedProfile: UserProfile = {
      ...updatedProfile,
      modelo_agente_protocolo: config.protocolModel,
      modelo_assistente_rapido: config.fastModel,
      updated_at: new Date().toISOString(),
    };
    await state.updateUserProfile(savedProfile);
    const active = get().activePlan!;

    const disabledSet = new Set(state.disabledExercises.map((d) => d.exercicio_id));
    const transport = clientFor(apiKey, 'plan', get().userProfile);
    const result = await replanFromProfile({
      currentPlan: active,
      updatedProfile: savedProfile,
      transport,
      model: savedProfile.modelo_agente_protocolo ?? DEFAULT_PROTOCOL_MODEL,
      disabledExerciseIds: disabledSet,
    });

    const proposal: PendingPlanProposal = {
      triggerEvent: 'replanejamento_perfil',
      previousPlan: active,
      proposedPlan: { ...result.plan, ...schedule(active.intervalo_revisao_dias, getTodayIsoLocal()) },
      reportMarkdown: result.summaryDiffMarkdown,
      summaryDiffMarkdown: result.summaryDiffMarkdown,
    };
    safeSetItem(preferenceKeys.proposal, JSON.stringify(proposal));
    set({ pendingPlanProposal: proposal, settingsOpen: false, reviewOpen: true });
    return proposal;
  },

  installPendingPlanProposal: async () => {
    const pending = get().pendingPlanProposal;
    if (!pending) return;
    const proposal = { ...pending, proposedPlan: {
      ...pending.proposedPlan, ...schedule(pending.previousPlan.intervalo_revisao_dias, getTodayIsoLocal()),
    }};
    if (get().activeWorkoutSession?.status === 'in_progress' || get().activeTimer) {
      throw new Error('Finalize o treino ou o cronômetro antes de mudar o plano.');
    }
    if (proposal.previousPlan !== get().activePlan) {
      throw new Error('O plano mudou. Confira a proposta novamente.');
    }
    const kcal = (p:PlanoAtivo) => p.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal;
    if (!proposal.originalJson && proposal.triggerEvent === 'revisao_periodica' &&
        kcal(proposal.previousPlan)!==kcal(proposal.proposedPlan) &&
        get().computeLocalReviewAggregates()?.peso.peso_status !== 'valido')
      throw new Error('Estimativa automática indisponível por falta de pesagens. Ajuste a meta manualmente ou importe seu plano.');
    const check = validatePlanoAtivo(proposal.proposedPlan, {
      disabledExerciseIds: new Set(get().disabledExercises.map(item => item.exercicio_id)),
    });
    if (!check.valid) throw new Error('Revise a proposta antes de continuar. ' + check.errors[0]);
    const repo = getRepo();
    const nowIso = new Date().toISOString();
    const saved = await repo.getPlanVersions();
    if (proposal.originalJson) {
      if (saved.find(row => row.is_active)?.id !== get().planVersions.find(row => row.is_active)?.id)
        throw Error('O plano mudou. Confira a proposta novamente.');
      const source=saved.find(r=>r.is_active);
      if(!source || JSON.stringify(planFields(JSON.parse(source.plan_json)))!==JSON.stringify(planFields(proposal.previousPlan)))
        throw Error('O plano mudou. Confira a proposta novamente.');
      const checked=parseProposal(proposal.originalJson,proposal.previousPlan,
        new Set((await repo.getDisabledExercises()).map(d=>d.exercicio_id)));
      const comparison={...checked.plan,versao:proposal.proposedPlan.versao,
        intervalo_revisao_dias:proposal.proposedPlan.intervalo_revisao_dias,
        data_proxima_revisao:proposal.proposedPlan.data_proxima_revisao};
      if(JSON.stringify(planFields(comparison))!==JSON.stringify(planFields(proposal.proposedPlan)))
        throw Error('A proposta mudou. Confira o arquivo novamente.');
      proposal.proposedPlan.versao = nextRevision(saved);
    }
    await repo.savePlanVersion({
      ...(proposal.originalJson ? {original_json:proposal.originalJson} : {}),
      id: genId(`plan_v${proposal.proposedPlan.versao}`),
      version: proposal.proposedPlan.versao,
      schema_version: proposal.proposedPlan.schema_version,
      created_at: nowIso,
      next_review_date: proposal.proposedPlan.data_proxima_revisao,
      trigger_event: proposal.triggerEvent,
      plan_json: JSON.stringify(proposal.proposedPlan),
      report_markdown: proposal.reportMarkdown,
      summary_diff_markdown: proposal.summaryDiffMarkdown,
      is_active: true,
    });
    safeRemoveItem(preferenceKeys.proposal);
    safeRemoveItem(preferenceKeys.session);
    writeLastExercise(null);
    set({ pendingPlanProposal: null, reviewOpen: false, activeExerciseExecutionId:null, selectedSessionId:null });
    await get().init();
    await triggerBayHaptic('heavy');
  },

  discardPendingPlanProposal: () => {
    safeRemoveItem(preferenceKeys.proposal);
    set({ pendingPlanProposal: null });
  },

  runPeriodicReviewWithAi: async () => {
    const proposal = await get().generatePeriodicReviewProposal();
    await get().installPendingPlanProposal();
    return {
      plan: proposal.proposedPlan,
      reportMarkdown: proposal.reportMarkdown,
      summaryDiffMarkdown: proposal.summaryDiffMarkdown,
    };
  },

  replanFromProfileWithAi: async (updatedProfile) => {
    const proposal = await get().generateProfileReplanProposal(updatedProfile);
    await get().installPendingPlanProposal();
    return {
      plan: proposal.proposedPlan,
      summaryDiffMarkdown: proposal.summaryDiffMarkdown,
    };
  },

  updateUserProfile: async (patch) => {
    const current = get().userProfile;
    if (!current) return;
    const updated: UserProfile = {
      ...current,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    const { activePlan, planVersions, pendingPlanProposal } = get();
    const interval = updated.intervalo_revisao_dias;
    if (activePlan && 'intervalo_revisao_dias' in patch && activePlan.intervalo_revisao_dias !== interval) {
      const today = getTodayIsoLocal();
      const dates = schedule(interval, today);
      const next = { ...activePlan, ...dates };
      const record = planVersions.find(row => row.is_active);
      if (!record) throw new Error('Plano ativo indisponível.');
      const snapshot = { ...record, plan_json: JSON.stringify(next), next_review_date: next.data_proxima_revisao };
      await getRepo().savePlanVersion(snapshot, updated);
      const pending = pendingPlanProposal && {
        ...pendingPlanProposal, previousPlan: next,
        proposedPlan: { ...pendingPlanProposal.proposedPlan, ...dates },
      };
      set({ userProfile: updated, activePlan: next, reviewDue: reviewIsDue(next, today),
        planVersions: planVersions.map(row => row.id === record.id ? snapshot : row),
        pendingPlanProposal: pending });
      if (pending) safeSetItem(preferenceKeys.proposal, JSON.stringify(pending));
      return;
    }
    await getRepo().saveUserProfile(updated);
    set({ userProfile: updated });
  },

  exportBackup: async (scope) => {
    return exportBackupJson(getRepo(),scope,getTodayIsoLocal());
  },

  importBackup: async (rawJson,mode) => {
    const summary = await validateAndImportBackupJson(getRepo(), rawJson,mode);
    await get().init();
    return summary;
  },
}));
