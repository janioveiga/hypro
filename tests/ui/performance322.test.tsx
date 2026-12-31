import { Profiler } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { DailyOverview } from '@/components/DayCards';
import { WeeklyFocus } from '@/components/WeeklyFocus';
import { ProtocolTab } from '@/components/tabs/ProtocolTab';
import { SettingsDrawer } from '@/components/settings/SettingsDrawer';
import { SeasonRecapModal } from '@/components/review/SeasonRecapModal';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

vi.mock('@/components/avatar/Baymax3DCompanion', () => ({ Baymax3DCompanion: () => null }));

let initialState: ReturnType<typeof useBayGymStore.getState>;

beforeEach(async () => {
  initialState = useBayGymStore.getState();
  const repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({
    initialized: true,
    activeTab: 'treino',
    settingsOpen: true,
    reviewOpen: true,
    error: null,
    loading: false,
    activeExerciseExecutionId: null,
    disabledExercises: [],
    pendingAiQueue: [],
  });
  await useBayGymStore.getState().importPlanJsonOrBackup(JSON.stringify(createValidSamplePlan()));
});

afterEach(() => {
  cleanup();
  setBayGymRepositoryForTesting(null);
  useBayGymStore.setState(initialState, true);
});

const UNRELATED_UPDATES: Array<Record<string, unknown>> = [
  { error: 'erro-1' },
  { loading: true },
  { activeExerciseExecutionId: 'exec-unrelated-1' },
  { disabledExercises: [] },
  { pendingAiQueue: [] },
];

describe('GymBay 3.22 T3 — Renderizações por assinatura da store', () => {
  it('measures re-renders across 5 unrelated store updates', () => {
    const counts: Record<string, number> = {
      DailyOverview: 0,
      WeeklyFocus: 0,
      ProtocolTab: 0,
      SettingsDrawer: 0,
      SeasonRecapModal: 0,
    };

    const bump = (id: string) => {
      counts[id] = (counts[id] ?? 0) + 1;
    };

    render(
      <>
        <Profiler id="DailyOverview" onRender={bump}>
          <DailyOverview />
        </Profiler>
        <Profiler id="WeeklyFocus" onRender={bump}>
          <WeeklyFocus />
        </Profiler>
        <Profiler id="ProtocolTab" onRender={bump}>
          <ProtocolTab />
        </Profiler>
        <Profiler id="SettingsDrawer" onRender={bump}>
          <SettingsDrawer />
        </Profiler>
        <Profiler id="SeasonRecapModal" onRender={bump}>
          <SeasonRecapModal />
        </Profiler>
      </>
    );

    const afterMount = { ...counts };
    for (const patch of UNRELATED_UPDATES) {
      act(() => {
        useBayGymStore.setState(patch);
      });
    }

    const extra: Record<string, number> = {};
    for (const key of Object.keys(counts)) {
      extra[key] = counts[key] - afterMount[key];
    }

    console.log('PERF_322_RENDERS=' + JSON.stringify({ afterMount, extra }));

    if (!process.env.PERF_BASELINE) {
      for (const key of Object.keys(extra)) {
        expect(extra[key], `${key} re-renderizou ${extra[key]}x em updates não relacionados`).toBe(0);
      }
    }
  });

  it('re-renders only subscribed components on targeted store updates', () => {
    const counts: Record<string, number> = {
      DailyOverview: 0,
      WeeklyFocus: 0,
      ProtocolTab: 0,
      SettingsDrawer: 0,
      SeasonRecapModal: 0,
    };
    const bump = (id: string) => {
      counts[id] = (counts[id] ?? 0) + 1;
    };

    render(
      <>
        <Profiler id="DailyOverview" onRender={bump}>
          <DailyOverview />
        </Profiler>
        <Profiler id="WeeklyFocus" onRender={bump}>
          <WeeklyFocus />
        </Profiler>
        <Profiler id="ProtocolTab" onRender={bump}>
          <ProtocolTab />
        </Profiler>
        <Profiler id="SettingsDrawer" onRender={bump}>
          <SettingsDrawer />
        </Profiler>
        <Profiler id="SeasonRecapModal" onRender={bump}>
          <SeasonRecapModal />
        </Profiler>
      </>
    );

    const beforeWater = { ...counts };
    act(() => {
      useBayGymStore.setState({
        todayHydrationLogs: [
          {
            id: 'hyd-test-1',
            date: useBayGymStore.getState().todayIso,
            agua_ml: 300,
            modo_registro: 'copos',
            logged_at: '2027-01-11T12:00:00Z',
          },
        ],
      });
    });
    expect(counts.DailyOverview - beforeWater.DailyOverview).toBeGreaterThanOrEqual(1);
    expect(counts.WeeklyFocus - beforeWater.WeeklyFocus).toBe(0);
    expect(counts.ProtocolTab - beforeWater.ProtocolTab).toBe(0);
    expect(counts.SettingsDrawer - beforeWater.SettingsDrawer).toBe(0);
    expect(counts.SeasonRecapModal - beforeWater.SeasonRecapModal).toBe(0);

    const beforeSettings = { ...counts };
    act(() => {
      useBayGymStore.setState({ settingsOpen: false });
    });
    expect(counts.SettingsDrawer - beforeSettings.SettingsDrawer).toBeGreaterThanOrEqual(1);
    expect(counts.DailyOverview - beforeSettings.DailyOverview).toBe(0);
    expect(counts.WeeklyFocus - beforeSettings.WeeklyFocus).toBe(0);
    expect(counts.ProtocolTab - beforeSettings.ProtocolTab).toBe(0);
    expect(counts.SeasonRecapModal - beforeSettings.SeasonRecapModal).toBe(0);
  });
});
