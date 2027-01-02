import type { RedFlag } from '@/core/types/logs';

export type PainZone = 'verde' | 'amarelo' | 'vermelho';

export interface PainGateSetSample {
  date: string;
  dor_0_10: number | null;
  red_flags: RedFlag[];
}

export interface PainGateAdvisory {
  exercicio_id: string;
  zone: PainZone;
  latestPainScore: number | null;
  consecutiveModerateSessions: number;
  triggeredRedFlags: RedFlag[];
  discreetNotice: string | null;
  allowAutoSwap: boolean;
  /** Clinical Gate NEVER hard-blocks UI; user retains manual disable/re-enable control. */
  hardBlock: false;
}

/**
 * Evaluates discreet clinical pain traffic light for an exercise:
 * - Green (0-2): no advisory
 * - Yellow (3-4 in >= 2 consecutive sessions): discreet biomechanical adaptation chip
 * - Red (>= 5 or any red flag): discreet coral stop/clinical notice, `allowAutoSwap: false`
 * NEVER hard-blocks the UI (`hardBlock: false` always).
 */
export function evaluatePainGate(
  exercicioId: string,
  recentSetsDesc: PainGateSetSample[]
): PainGateAdvisory {
  if (recentSetsDesc.length === 0) {
    return {
      exercicio_id: exercicioId,
      zone: 'verde',
      latestPainScore: null,
      consecutiveModerateSessions: 0,
      triggeredRedFlags: [],
      discreetNotice: null,
      allowAutoSwap: true,
      hardBlock: false,
    };
  }

  // Group by session date descending (newest first)
  const byDate = new Map<string, { maxPain: number | null; redFlags: Set<RedFlag> }>();
  for (const s of recentSetsDesc) {
    const day = s.date.slice(0, 10);
    const cur = byDate.get(day) ?? { maxPain: null, redFlags: new Set<RedFlag>() };
    if (s.dor_0_10 !== null) {
      cur.maxPain = cur.maxPain === null ? s.dor_0_10 : Math.max(cur.maxPain, s.dor_0_10);
    }
    for (const rf of s.red_flags ?? []) {
      cur.redFlags.add(rf);
    }
    byDate.set(day, cur);
  }

  const sessionsDesc = Array.from(byDate.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([, val]) => val);

  const latest = sessionsDesc[0];
  const latestPain = latest.maxPain;
  const latestRedFlags = Array.from(latest.redFlags);

  // Red Zone: latest pain >= 5 OR any red flag
  if ((latestPain !== null && latestPain >= 5) || latestRedFlags.length > 0) {
    return {
      exercicio_id: exercicioId,
      zone: 'vermelho',
      latestPainScore: latestPain,
      consecutiveModerateSessions: 0,
      triggeredRedFlags: latestRedFlags,
      discreetNotice:
        'Atenção clínica: dor >= 5/10 ou sinal de alerta. Interrompa este exercício e considere avaliação médica/fisioterápica (troca automática desativada).',
      allowAutoSwap: false,
      hardBlock: false,
    };
  }

  // Count consecutive sessions from newest with pain >= 3 (so 6 -> 4 stays Yellow instead of dropping to Green)
  let consecutiveModerate = 0;
  for (const s of sessionsDesc) {
    if (s.maxPain !== null && s.maxPain >= 3) {
      consecutiveModerate += 1;
    } else {
      break;
    }
  }

  if (consecutiveModerate >= 2) {
    return {
      exercicio_id: exercicioId,
      zone: 'amarelo',
      latestPainScore: latestPain,
      consecutiveModerateSessions: consecutiveModerate,
      triggeredRedFlags: [],
      discreetNotice:
        'Dor 3–4/10 persistente (>= 2 sessões): considere adaptar a biomecânica (máquina estável, pegada neutra ou ajuste de amplitude).',
      allowAutoSwap: true,
      hardBlock: false,
    };
  }

  return {
    exercicio_id: exercicioId,
    zone: 'verde',
    latestPainScore: latestPain,
    consecutiveModerateSessions: consecutiveModerate,
    triggeredRedFlags: [],
    discreetNotice: null,
    allowAutoSwap: true,
    hardBlock: false,
  };
}
