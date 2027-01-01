import { describe, expect, it } from 'vitest';
import { computeWorkoutElapsedMs, formatWorkoutClock } from '@/core/engine/metricsEngine';
import { historyWorkoutTime } from '@/core/engine/history';
import {
  WebHyproRepository,
  exportBackupJson,
  validateAndImportBackupJson,
} from '@/core/storage';
import type { GamificationEvent, WorkoutSessionLog } from '@/core/types/logs';

describe('GymBay 3.23 Task 1 — Workout timer helpers & backward-compatible backup schema', () => {
  it('computes active workout elapsed ms discounting accumulated and active pauses', () => {
    const start = '2027-01-11T10:00:00.000Z';
    const running: WorkoutSessionLog = {
      id: 'ws-1',
      date: '2027-01-11',
      plan_version: 1,
      sessao_id: 'seg_upper_a',
      started_at: start,
      finished_at: null,
      tempo_total_treino_min: null,
      override_type_applied: null,
      status: 'in_progress',
      paused_at: null,
      accumulated_paused_ms: 120_000,
    };

    // 10 min wall time - 2 min paused = 8 min active
    expect(computeWorkoutElapsedMs(running, Date.parse('2027-01-11T10:10:00.000Z'))).toBe(480_000);

    // Frozen while paused at 10:10 even when now is 10:25
    const paused: WorkoutSessionLog = {
      ...running,
      paused_at: '2027-01-11T10:10:00.000Z',
    };
    expect(computeWorkoutElapsedMs(paused, Date.parse('2027-01-11T10:25:00.000Z'))).toBe(480_000);

    // Finished while paused: elapsed stops at paused_at, never negative
    const finishedWhilePaused: WorkoutSessionLog = {
      ...paused,
      finished_at: '2027-01-11T10:30:00.000Z',
      status: 'completed',
    };
    expect(computeWorkoutElapsedMs(finishedWhilePaused, Date.parse('2027-01-11T10:35:00.000Z'))).toBe(480_000);

    // Legacy session without optional pause fields
    const legacy: WorkoutSessionLog = {
      id: 'ws-legacy',
      date: '2027-01-10',
      plan_version: 1,
      sessao_id: 'seg_upper_a',
      started_at: start,
      finished_at: '2027-01-11T10:05:00.000Z',
      tempo_total_treino_min: 5,
      override_type_applied: null,
      status: 'completed',
    };
    expect(computeWorkoutElapsedMs(legacy, Date.parse('2027-01-11T10:20:00.000Z'))).toBe(300_000);
  });

  it('formats workout clock as MM:SS under 1h and H:MM:SS from 1h onward', () => {
    expect(formatWorkoutClock(0)).toBe('00:00');
    expect(formatWorkoutClock(125_000)).toBe('02:05');
    expect(formatWorkoutClock(3_661_000)).toBe('1:01:01');
    expect(formatWorkoutClock(-5000)).toBe('00:00');
  });

  it('uses pause-adjusted elapsed time in historyWorkoutTime', () => {
    const session: WorkoutSessionLog = {
      id: 'ws-paused-hist',
      date: '2027-01-11',
      plan_version: 1,
      sessao_id: 'seg_upper_a',
      started_at: '2027-01-11T10:00:00.000Z',
      finished_at: '2027-01-11T10:50:00.000Z',
      paused_at: null,
      accumulated_paused_ms: 20 * 60_000,
      tempo_total_treino_min: 30,
      override_type_applied: null,
      status: 'completed',
    };
    const result = historyWorkoutTime(session, [], []);
    expect(result.seconds).toBe(30 * 60);
    expect(result.estimated).toBe(false);
  });

  it('accepts both legacy backups and 3.23 backups with paused_at/accumulated_paused_ms/session_id, rejecting invalid values', async () => {
    const repo = new WebHyproRepository({ forceMemory: true });
    const session323: WorkoutSessionLog = {
      id: 'ws-323',
      date: '2027-01-11',
      plan_version: 1,
      sessao_id: 'seg_upper_a',
      started_at: '2027-01-11T10:00:00.000Z',
      finished_at: null,
      tempo_total_treino_min: null,
      override_type_applied: null,
      status: 'in_progress',
      paused_at: '2027-01-11T10:05:00.000Z',
      accumulated_paused_ms: 30_000,
    };
    const xpEvent323: GamificationEvent = {
      id: 'xp-323',
      date: '2027-01-11',
      created_at: '2027-01-11T10:02:00.000Z',
      category: 'treino',
      xp: 30,
      label: 'Série registrada',
      precision_bonus: true,
      session_id: 'ws-323',
    };
    await repo.saveWorkoutSession(session323, []);
    await repo.addGamificationEvent(xpEvent323);

    const exported = await exportBackupJson(repo, 'complete', '2027-01-11');
    const target = new WebHyproRepository({ forceMemory: true });
    await expect(validateAndImportBackupJson(target, exported)).resolves.toBeDefined();

    // Legacy envelope without optional fields still imports cleanly
    const parsed = JSON.parse(exported);
    delete parsed.data.workout_sessions[0].paused_at;
    delete parsed.data.workout_sessions[0].accumulated_paused_ms;
    delete parsed.data.gamification_events[0].session_id;
    const legacyTarget = new WebHyproRepository({ forceMemory: true });
    await expect(
      validateAndImportBackupJson(legacyTarget, JSON.stringify(parsed))
    ).resolves.toBeDefined();

    // Negative accumulated_paused_ms is rejected
    const invalid = JSON.parse(exported);
    invalid.data.workout_sessions[0].accumulated_paused_ms = -100;
    await expect(
      validateAndImportBackupJson(new WebHyproRepository({ forceMemory: true }), JSON.stringify(invalid))
    ).rejects.toThrow();
  });
});
