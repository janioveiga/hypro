import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useBayGymStore } from '@/state/useBayGymStore';
import { App } from '@/App';
import { Baymax3DCompanion } from '@/components/avatar/Baymax3DCompanion';

const capMocks = vi.hoisted(() => ({
  native: true,
  exitApp: vi.fn(async () => {}),
  minimizeApp: vi.fn(async () => {}),
  listeners: new Map<string, (payload?: unknown) => void>(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => capMocks.native,
    getPlatform: () => (capMocks.native ? 'android' : 'web'),
    registerPlugin: () => ({ read: vi.fn(), write: vi.fn(), clear: vi.fn() }),
  },
  registerPlugin: () => ({ read: vi.fn(), write: vi.fn(), clear: vi.fn() }),
}));

vi.mock('@capacitor/app', () => ({
  App: {
    exitApp: capMocks.exitApp,
    minimizeApp: capMocks.minimizeApp,
    addListener: vi.fn(async (event: string, cb: (payload?: unknown) => void) => {
      capMocks.listeners.set(event, cb);
      return { remove: async () => { capMocks.listeners.delete(event); } };
    }),
  },
}));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    addListener: vi.fn(async () => ({ remove: async () => {} })),
    checkPermissions: vi.fn(async () => ({ display: 'granted' })),
    requestPermissions: vi.fn(async () => ({ display: 'granted' })),
    createChannel: vi.fn(async () => {}),
    cancel: vi.fn(async () => {}),
    schedule: vi.fn(async () => {}),
    checkExactNotificationSetting: vi.fn(async () => ({ exact_alarm: 'granted' })),
    changeExactNotificationSetting: vi.fn(async () => ({ exact_alarm: 'granted' })),
  },
}));

beforeEach(() => {
  capMocks.native = true;
  capMocks.exitApp.mockClear();
  capMocks.minimizeApp.mockClear();
  capMocks.listeners.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('GymBay 3.26 — ErrorBoundary, boot recovery, Back safety, and WebGL fallback', () => {
  it('renders Portuguese recovery UI on ErrorBoundary catch and recovers on retry', () => {
    let shouldThrow = true;
    function Boom() {
      if (shouldThrow) throw new Error('boom');
      return <p>Recuperado com sucesso</p>;
    }
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/erro inesperado/i);
    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(screen.getByText('Recuperado com sucesso')).toBeInTheDocument();
  });

  it('shows recovery screen instead of OnboardingFlow when startup fails with a storage error', () => {
    useBayGymStore.setState({
      initialized: true,
      activePlan: null,
      error: 'Falha ao abrir IndexedDB',
    });
    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao abrir IndexedDB');
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
    expect(screen.queryByText(/Comece criando seu perfil/i)).not.toBeInTheDocument();
  });

  it('minimizes instead of exiting app on Android Back when a workout session or timer is active', async () => {
    useBayGymStore.setState({
      initialized: true,
      activePlan: null,
      error: 'Erro temporário',
      activeTab: 'treino',
      settingsOpen: false,
      reviewOpen: false,
      activeExerciseExecutionId: null,
      ephemeralPracticeExerciseId: null,
      activeTimer: {
        kind: 'workout_rest',
        ref_id: 'ex1:1',
        started_at: new Date().toISOString(),
        paused_at: null,
        accumulated_paused_ms: 0,
        target_sec: 90,
      },
      activeWorkoutSession: {
        id: 'ws1',
        date: '2027-01-10',
        plan_version: 1,
        sessao_id: 's1',
        started_at: new Date().toISOString(),
        finished_at: null,
        status: 'in_progress',
        tempo_total_treino_min: null,
        override_type_applied: null,
      },
    });
    render(<App />);
    await waitFor(() => expect(capMocks.listeners.has('backButton')).toBe(true));

    await act(async () => {
      capMocks.listeners.get('backButton')?.();
    });
    expect(capMocks.minimizeApp).toHaveBeenCalledTimes(1);
    expect(capMocks.exitApp).not.toHaveBeenCalled();

    useBayGymStore.setState({ activeTimer: null, activeWorkoutSession: null });
    await act(async () => {
      capMocks.listeners.get('backButton')?.();
    });
    expect(capMocks.exitApp).toHaveBeenCalledTimes(1);
  });

  it('renders SVG fallback cleanly for Baymax3DCompanion without WebGL', async () => {
    render(<Baymax3DCompanion level={1} mood="neutro" themeMode="turbo" compact />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Companheiro Baymax/i })).toBeInTheDocument()
    );
  });
});
