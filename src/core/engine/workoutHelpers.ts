import { getCatalogExercise } from '@/core/catalog/exerciseCatalog';
import type { ExerciseExecutionLog, SetLog, WorkoutSessionLog } from '@/core/types/logs';

export type EquipmentKind =
  | 'barra'
  | 'halteres'
  | 'maquina'
  | 'cabo'
  | 'peso_corporal'
  | 'outro';

export interface EquipmentIncrementSpec {
  kind: EquipmentKind;
  label: string;
  primaryStep: number;
  steps: number[];
  supportsBarbellPlates: boolean;
  isBodyweight: boolean;
}

export interface BarbellPlateBreakdown {
  barWeightKg: number;
  totalKg: number;
  perSideKg: number;
  platesPerSide: number[];
  remainderKg: number;
}

export interface PreviousSessionSetSummary {
  date: string;
  sets: Array<{
    set_index: number;
    carga_kg: number | null;
    reps_feitas: number | null;
    rir_real: number | null;
    e1rm: number | null;
  }>;
  bestE1rm: number | null;
  maxLoadKg: number | null;
}

export interface LivePrEvaluation {
  currentE1rm: number | null;
  isE1rmPr: boolean;
  isLoadPr: boolean;
  previousBestE1rm: number | null;
  previousMaxLoadKg: number | null;
}

const STANDARD_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export function classifyEquipment(equipment?: string | null): EquipmentKind {
  const norm = (equipment ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!norm) return 'outro';
  if (norm.includes('peso corporal') || norm.includes('peso_corporal') || norm.includes('calisten')) {
    return 'peso_corporal';
  }
  if (norm.includes('barra') || norm.includes('smith') || norm.includes('ez')) {
    return 'barra';
  }
  if (norm.includes('halter') || norm.includes('kettlebell')) {
    return 'halteres';
  }
  if (norm.includes('cabo') || norm.includes('polia')) {
    return 'cabo';
  }
  if (norm.includes('maquina') || norm.includes('leg press') || norm.includes('hack') || norm.includes('banco')) {
    return 'maquina';
  }
  return 'outro';
}

export function getEquipmentIncrementSpec(
  exercicioId: string,
  fallbackEquipment?: string | null
): EquipmentIncrementSpec {
  const catalog = getCatalogExercise(exercicioId);
  const eqText = catalog?.equipamento ?? fallbackEquipment ?? '';
  const kind = classifyEquipment(eqText);

  switch (kind) {
    case 'barra':
      return {
        kind,
        label: 'Barra',
        primaryStep: 2.5,
        steps: [1.25, 2.5, 5],
        supportsBarbellPlates: !eqText.toLowerCase().includes('smith'),
        isBodyweight: false,
      };
    case 'halteres':
      return {
        kind,
        label: 'Halteres',
        primaryStep: 2.5,
        steps: [1, 2, 2.5],
        supportsBarbellPlates: false,
        isBodyweight: false,
      };
    case 'cabo':
      return {
        kind,
        label: 'Cabo / Polia',
        primaryStep: 2.5,
        steps: [2.5, 5],
        supportsBarbellPlates: false,
        isBodyweight: false,
      };
    case 'maquina':
      return {
        kind,
        label: 'Máquina',
        primaryStep: 2.5,
        steps: [2.5, 5],
        supportsBarbellPlates: false,
        isBodyweight: false,
      };
    case 'peso_corporal':
      return {
        kind,
        label: 'Peso corporal',
        primaryStep: 2.5,
        steps: [2.5, 5],
        supportsBarbellPlates: false,
        isBodyweight: true,
      };
    default:
      return {
        kind: 'outro',
        label: eqText || 'Equipamento',
        primaryStep: 2.5,
        steps: [1, 2.5, 5],
        supportsBarbellPlates: false,
        isBodyweight: false,
      };
  }
}

export function computeBarbellPlates(
  totalKg: number,
  barWeightKg = 20
): BarbellPlateBreakdown | null {
  if (!Number.isFinite(totalKg) || totalKg <= barWeightKg) {
    return null;
  }
  const perSideRaw = (totalKg - barWeightKg) / 2;
  let remaining = Math.round(perSideRaw * 100) / 100;
  const plates: number[] = [];

  for (const plate of STANDARD_PLATES_KG) {
    while (remaining + 0.001 >= plate) {
      plates.push(plate);
      remaining = Math.round((remaining - plate) * 100) / 100;
    }
  }

  return {
    barWeightKg,
    totalKg,
    perSideKg: Math.round(perSideRaw * 100) / 100,
    platesPerSide: plates,
    remainderKg: Math.max(0, Math.round(remaining * 2 * 100) / 100),
  };
}

export function computeLiveE1rm(loadKg: number | null, reps: number | null): number | null {
  if (loadKg === null || reps === null || loadKg <= 0 || reps <= 0) return null;
  if (reps === 1) return Math.round(loadKg * 10) / 10;
  // Epley estimate (same canonical formula as metricsEngine)
  return Math.round(loadKg * (1 + reps / 30) * 10) / 10;
}

export function estimateSetTargetSec(repsMin: number, repsMax: number, tipo?: string): number {
  if (tipo === 'aquecimento') return 35;
  const midReps = Math.max(1, Math.round((repsMin + repsMax) / 2));
  // ~3.5s per rep (controlled eccentric + concentric), clamped to [25s, 90s]
  return Math.min(90, Math.max(25, Math.round(midReps * 3.5)));
}

export function getPreviousSessionSets(
  exercicioId: string,
  workoutSessions: WorkoutSessionLog[],
  exerciseExecutions: ExerciseExecutionLog[],
  setLogs: SetLog[],
  excludeSessionId?: string | null
): PreviousSessionSetSummary | null {
  const completedSessionById = new Map<string, WorkoutSessionLog>();
  for (const ws of workoutSessions) {
    if (ws.status !== 'completed') continue;
    if (excludeSessionId && ws.id === excludeSessionId) continue;
    if (ws.override_type_applied === 'deload') continue;
    completedSessionById.set(ws.id, ws);
  }

  const matchingExecs = exerciseExecutions
    .filter((ex) => {
      const exId = ex.substituted_exercicio_id ?? ex.exercicio_id;
      if (exId !== exercicioId) return false;
      if (ex.concluido_direto) return false;
      return completedSessionById.has(ex.session_id);
    })
    .map((ex) => ({
      ex,
      session: completedSessionById.get(ex.session_id)!,
    }))
    .sort((a, b) => b.session.date.localeCompare(a.session.date) || b.session.started_at.localeCompare(a.session.started_at));

  if (matchingExecs.length === 0) return null;

  // Compute all-time best across completed non-deload sessions for PR comparison
  let bestE1rm: number | null = null;
  let maxLoadKg: number | null = null;
  let latestEntry: PreviousSessionSetSummary | null = null;

  for (const { ex, session } of matchingExecs) {
    const workingSets = setLogs
      .filter(
        (s) =>
          s.exercise_execution_id === ex.id &&
          s.tipo_serie !== 'aquecimento' &&
          s.status_serie !== 'pulada' &&
          s.carga_kg !== null &&
          s.reps_feitas !== null
      )
      .sort((a, b) => a.set_index - b.set_index);

    if (workingSets.length === 0) continue;

    for (const s of workingSets) {
      if (s.carga_kg !== null && (maxLoadKg === null || s.carga_kg > maxLoadKg)) {
        maxLoadKg = s.carga_kg;
      }
      const e1rm = computeLiveE1rm(s.carga_kg, s.reps_feitas);
      if (e1rm !== null && (bestE1rm === null || e1rm > bestE1rm)) {
        bestE1rm = e1rm;
      }
    }

    if (!latestEntry) {
      latestEntry = {
        date: session.date.slice(0, 10),
        sets: workingSets.map((s) => ({
          set_index: s.set_index,
          carga_kg: s.carga_kg,
          reps_feitas: s.reps_feitas,
          rir_real: s.rir_real,
          e1rm: computeLiveE1rm(s.carga_kg, s.reps_feitas),
        })),
        bestE1rm: null,
        maxLoadKg: null,
      };
    }
  }

  if (!latestEntry) return null;
  return {
    ...latestEntry,
    bestE1rm,
    maxLoadKg,
  };
}

export function evaluateLiveSetPr(
  loadKg: number | null,
  reps: number | null,
  previousSummary: PreviousSessionSetSummary | null
): LivePrEvaluation {
  const currentE1rm = computeLiveE1rm(loadKg, reps);
  if (!previousSummary || currentE1rm === null || loadKg === null) {
    return {
      currentE1rm,
      isE1rmPr: false,
      isLoadPr: false,
      previousBestE1rm: previousSummary?.bestE1rm ?? null,
      previousMaxLoadKg: previousSummary?.maxLoadKg ?? null,
    };
  }
  const isE1rmPr =
    previousSummary.bestE1rm !== null && currentE1rm > previousSummary.bestE1rm + 0.05;
  const isLoadPr =
    previousSummary.maxLoadKg !== null && loadKg > previousSummary.maxLoadKg + 0.05;
  return {
    currentE1rm,
    isE1rmPr,
    isLoadPr,
    previousBestE1rm: previousSummary.bestE1rm,
    previousMaxLoadKg: previousSummary.maxLoadKg,
  };
}

/**
 * Plays a short, soft, zero-asset double-tone chime via Web Audio API when rest reaches 00:00.
 * Gracefully no-ops in headless/test/restricted environments.
 */
export function playSoftRestChime(): void {
  try {
    const AudioCtx =
      typeof window !== 'undefined'
        ? (window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
        : undefined;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 soft harmonic fifth
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.3);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 700);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}
