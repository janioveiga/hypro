import { mkdtempSync, rmSync } from 'node:fs';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { openTestDatabase } from './sqliteHarness';
import {
  WebHyproRepository,
  exportBackupJson,
  validateAndImportBackupJson,
} from '@/core/storage';
import { validateBackupRelationships } from '@/core/storage/backupRecords';
import type {
  ActiveTimerSnapshot,
  ExerciseExecutionLog,
  GamificationEvent,
  GamificationState,
  SetLog,
  WorkoutSessionLog,
} from '@/core/types/logs';

describe('GymBay 3.23 Task 2 — Transactional deleteWorkoutSession (IndexedDB & SQLite)', () => {
  it.each(['IndexedDB', 'SQLite'])(
    'atomically removes session, executions, sets, timer, session XP events and updates gamification/clinical flags in %s without leaving orphans',
    async (engine) => {
      vi.stubGlobal('indexedDB', new IDBFactory());
      const dir = mkdtempSync('./.test-gymbay-del-');
      const native = engine === 'SQLite' ? openTestDatabase(`${dir}/daily.db`) : null;
      const repo = native?.repo ?? new WebHyproRepository({ dbName: 'del-session-test' });
      onTestFinished(() => {
        native?.close();
        vi.unstubAllGlobals();
        rmSync(dir, { recursive: true, force: true });
      });

      const keepSession: WorkoutSessionLog = {
        id: 'ws-keep',
        date: '2027-01-10',
        plan_version: 1,
        sessao_id: 'seg_upper_a',
        started_at: '2027-01-10T10:00:00.000Z',
        finished_at: '2027-01-10T10:45:00.000Z',
        tempo_total_treino_min: 45,
        override_type_applied: null,
        status: 'completed',
      };
      const keepExec: ExerciseExecutionLog = {
        id: 'ex-keep',
        session_id: 'ws-keep',
        exercicio_id: 'supino_inclinado_halteres',
        substituted_exercicio_id: null,
        substitution_reason: null,
        ordem_prescrita: 1,
        ordem_executada: 1,
        concluido_direto: false,
        prescribed_sets: 3,
        prescribed_reps_min: 8,
        prescribed_reps_max: 12,
        prescribed_rir_min: 1,
        prescribed_rir_max: 2,
        prescribed_rest_seg: 90,
      };
      const keepSet: SetLog = {
        id: 'set-keep',
        exercise_execution_id: 'ex-keep',
        set_index: 1,
        tipo_serie: 'trabalho',
        status_serie: 'concluida',
        carga_kg: 30,
        reps_feitas: 10,
        rir_real: 2,
        tempo_execucao_serie_seg: 35,
        descanso_real_seg: 90,
        amplitude_rom: 'completa',
        fadiga_alta_serie: false,
        dor_0_10: 0,
        red_flags: [],
        started_at: '2027-01-10T10:05:00.000Z',
        finished_at: '2027-01-10T10:05:35.000Z',
      };

      const dropSession: WorkoutSessionLog = {
        id: 'ws-drop',
        date: '2027-01-11',
        plan_version: 1,
        sessao_id: 'seg_upper_a',
        started_at: '2027-01-11T10:00:00.000Z',
        finished_at: null,
        paused_at: '2027-01-11T10:08:00.000Z',
        accumulated_paused_ms: 0,
        tempo_total_treino_min: null,
        override_type_applied: null,
        status: 'in_progress',
      };
      const dropExec: ExerciseExecutionLog = {
        ...keepExec,
        id: 'ex-drop',
        session_id: 'ws-drop',
      };
      const dropSet: SetLog = {
        ...keepSet,
        id: 'set-drop',
        exercise_execution_id: 'ex-drop',
        carga_kg: 40,
        dor_0_10: 4,
      };

      await repo.saveWorkoutSession(keepSession, [keepExec]);
      await repo.saveSetLog(keepSet);
      await repo.saveWorkoutSession(dropSession, [dropExec]);
      await repo.saveSetLog(dropSet);

      const timer: ActiveTimerSnapshot = {
        kind: 'workout_rest',
        ref_id: 'ex-drop:1',
        started_at: '2027-01-11T10:05:00.000Z',
        paused_at: '2027-01-11T10:08:00.000Z',
        accumulated_paused_ms: 0,
        target_sec: 90,
      };
      await repo.saveActiveTimer(timer);

      const keepEvent: GamificationEvent = {
        id: 'xp-water',
        date: '2027-01-11',
        created_at: '2027-01-11T09:00:00.000Z',
        category: 'hidratacao',
        xp: 10,
        label: 'Água',
        precision_bonus: false,
      };
      const dropEvent: GamificationEvent = {
        id: 'xp-drop',
        date: '2027-01-11',
        created_at: '2027-01-11T10:04:00.000Z',
        category: 'treino',
        xp: 38,
        label: 'Série registrada',
        precision_bonus: true,
        session_id: 'ws-drop',
      };
      await repo.addGamificationEvent(keepEvent);
      await repo.addGamificationEvent(dropEvent);
      await repo.saveClinicalFlag({
        exercicio_id: 'supino_inclinado_halteres',
        status: 'alerta_amarelo',
        updated_at: '2027-01-11T10:04:00.000Z',
        note: 'Dor 4/10',
      });
      await repo.saveClinicalFlag({
        exercicio_id: 'agachamento_livre',
        status: 'alerta_amarelo',
        updated_at: '2027-01-09T10:00:00.000Z',
        note: 'Dor anterior',
      });

      const rolledBackGam: GamificationState = {
        id: 'default',
        total_xp: 10,
        level: 1,
        current_streak_days: 1,
        longest_streak_days: 1,
        badges: [],
        last_active_date: '2027-01-11',
      };

      await repo.deleteWorkoutSession('ws-drop', {
        clearActiveTimer: true,
        gamificationState: rolledBackGam,
        removeGamificationEventIds: ['xp-drop'],
        clinicalFlagsToReplace: [
          {
            exercicio_id: 'agachamento_livre',
            status: 'alerta_amarelo',
            updated_at: '2027-01-09T10:00:00.000Z',
            note: 'Dor anterior',
          },
        ],
      });

      expect((await repo.getWorkoutSessions()).map((s) => s.id)).toEqual(['ws-keep']);
      expect((await repo.getAllExerciseExecutions()).map((e) => e.id)).toEqual(['ex-keep']);
      expect((await repo.getAllSetLogs()).map((s) => s.id)).toEqual(['set-keep']);
      expect(await repo.getActiveTimer()).toBeNull();
      expect((await repo.getGamificationEvents()).map((e) => e.id)).toEqual(['xp-water']);
      expect((await repo.getGamificationState()).total_xp).toBe(10);
      expect((await repo.getClinicalFlags()).map((f) => f.exercicio_id)).toEqual(['agachamento_livre']);

      // Snapshot and full backup roundtrip pass referential integrity checks
      const snap = await repo.exportSnapshot();
      expect(() => validateBackupRelationships(snap)).not.toThrow();
      const json = await exportBackupJson(repo, 'complete', '2027-01-11');
      await expect(
        validateAndImportBackupJson(new WebHyproRepository({ forceMemory: true }), json)
      ).resolves.toBeDefined();
    }
  );
});
