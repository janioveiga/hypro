import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MotionGlobalConfig } from 'framer-motion';
import { App } from '@/App';
import { Choice } from '@/components/Choice';
import { handleAppBackAction } from '@/components/dialogFocus';
import HistoryTab from '@/components/tabs/HistoryTab';
import { ProtocolTab } from '@/components/tabs/ProtocolTab';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';
import { createValidSamplePlan } from '../fixtures/samplePlan';

const capMocks = vi.hoisted(() => ({
  isNative: false,
  remove: vi.fn(async () => {}),
  exitApp: vi.fn(async () => {}),
  listener: null as null | (() => void),
}));

vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      isNativePlatform: () => capMocks.isNative,
    },
  };
});
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async (_event: string, cb: () => void) => {
      capMocks.listener = cb;
      return { remove: capMocks.remove };
    }),
    exitApp: capMocks.exitApp,
  },
}));
vi.mock('@/components/avatar/Baymax3DCompanion', () => ({ Baymax3DCompanion: () => null }));

function touchPointer(type: 'pointerDown' | 'pointerUp' | 'pointerCancel', el: HTMLElement) {
  const ev = createEvent[type](el);
  Object.defineProperty(ev, 'pointerType', { value: 'touch' });
  fireEvent(el, ev);
}

let initialState: ReturnType<typeof useBayGymStore.getState>;

beforeEach(async () => {
  initialState = useBayGymStore.getState();
  capMocks.isNative = false;
  capMocks.listener = null;
  capMocks.remove.mockClear();
  capMocks.exitApp.mockClear();
  const repo = new WebHyproRepository({ forceMemory: true });
  setBayGymRepositoryForTesting(repo);
  useBayGymStore.setState({
    initialized: true,
    activeTab: 'treino',
    settingsOpen: false,
    reviewOpen: false,
    activeExerciseExecutionId: null,
    workoutSessions: [],
    exerciseExecutions: [],
    setLogs: [],
    allCardioLogs: [],
    allMealLogs: [],
    allHydrationLogs: [],
    recentSleepLogs: [],
    recentCheckins: [],
  });
  await useBayGymStore.getState().importPlanJsonOrBackup(JSON.stringify(createValidSamplePlan()));
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  MotionGlobalConfig.skipAnimations = false;
  vi.restoreAllMocks();
  setBayGymRepositoryForTesting(null);
  useBayGymStore.setState(initialState, true);
});

describe('GymBay 3.21 Navegação (E8–E12)', () => {
  it('E8: shows temporary rail tooltip on hover/focus/long-press, resets suppressClick on pointerCancel and hides on menu navigation', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    render(<App />);
    const histBtn = screen.getByRole('button', { name: 'Treinos' });

    // Non-visible focus (e.g. after mouse click) must NOT show tooltip
    fireEvent.focus(histBtn);
    expect(screen.queryByRole('tooltip')).toBeNull();

    // Keyboard focus (:focus-visible) shows tooltip and hides on blur
    const origMatches = histBtn.matches.bind(histBtn);
    vi.spyOn(histBtn, 'matches').mockImplementation((sel) =>
      sel === ':focus-visible' ? true : origMatches(sel)
    );
    fireEvent.focus(histBtn);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Treinos');
    fireEvent.blur(histBtn);
    expect(screen.queryByRole('tooltip')).toBeNull();

    // Pointer hover shows tooltip
    fireEvent.pointerEnter(histBtn, { pointerType: 'mouse' });
    expect(screen.getByRole('tooltip')).toHaveTextContent('Treinos');
    fireEvent.pointerLeave(histBtn, { pointerType: 'mouse' });
    expect(screen.queryByRole('tooltip')).toBeNull();

    // Touch long-press shows tooltip and suppresses navigation click
    touchPointer('pointerDown', histBtn);
    act(() => {
      vi.advanceTimersByTime(460);
    });
    expect(screen.getByRole('tooltip')).toHaveTextContent('Treinos');
    touchPointer('pointerUp', histBtn);
    fireEvent.click(histBtn);
    expect(useBayGymStore.getState().activeTab).toBe('treino');

    // Tooltip auto-hides
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(screen.queryByRole('tooltip')).toBeNull();

    // Long-press cancelled must NOT swallow the next keyboard/short activation
    touchPointer('pointerDown', histBtn);
    act(() => {
      vi.advanceTimersByTime(460);
    });
    touchPointer('pointerCancel', histBtn);
    fireEvent.click(histBtn);
    expect(useBayGymStore.getState().activeTab).toBe('historico');

    // Selecting an item from Rotina flyout closes menu without leaving tooltip stuck
    const routineBtn = screen.getByRole('button', { name: 'Rotina' });
    fireEvent.click(routineBtn);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Água' }));
    expect(useBayGymStore.getState().activeTab).toBe('agua');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('E9: provides useful shortcuts in empty Histórico', () => {
    render(<HistoryTab />);
    expect(screen.getByText('Ainda não há registros.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Biblioteca' }));
    expect(useBayGymStore.getState().activeTab).toBe('biblioteca');
    fireEvent.click(screen.getByRole('button', { name: 'Ir para Hoje' }));
    expect(useBayGymStore.getState().activeTab).toBe('treino');
  });

  it('E10: separates Revisão com agente, Relatório diário and Backup restaurável', () => {
    render(<ProtocolTab />);
    expect(screen.getByRole('region', { name: 'Revisão com agente' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Relatório diário' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Backup restaurável' })).toBeInTheDocument();
    expect(screen.getByText(/Não substitui um backup restaurável/i)).toBeInTheDocument();
  });

  it('E11/E12: groups SettingsDrawer into 4 sections and restores focus on close and Choice Escape', async () => {
    render(<App />);
    const settingsBtn = screen.getByRole('button', { name: 'Configurações do GymBay' });
    settingsBtn.focus();
    fireEvent.click(settingsBtn);

    expect(await screen.findByRole('heading', { name: 'Configurações GymBay' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Aparência e exibição' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Perfil e rotina de treino' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Conta e assistente' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Backup e versão' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fechar configurações' }));
    expect(useBayGymStore.getState().settingsOpen).toBe(false);
    expect(document.activeElement).toBe(settingsBtn);

    // Choice Escape closes listbox, sets aria-expanded=false and restores focus
    cleanup();
    MotionGlobalConfig.skipAnimations = true;
    render(
      <Choice aria-label="Teste seletor" defaultValue="a">
        <option value="a">Opção A</option>
        <option value="b">Opção B</option>
      </Choice>
    );
    const combo = screen.getByRole('combobox', { name: 'Teste seletor' });
    fireEvent.click(combo);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(combo).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(combo, { key: 'Escape' });
    expect(combo).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(combo);
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  });

  it('E12: prioritizes overlays, Biblioteca and tabs before hidden exercise runner, and integrates Capacitor backButton', async () => {
    const calls: string[] = [];
    const base = {
      settingsOpen: false,
      reviewOpen: false,
      menuOpen: false,
      baymaxExpanded: false,
      activeExerciseExecutionId: null as string | null,
      activeTab: 'treino' as const,
      baseTab: 'historico' as const,
      setSettingsOpen: (v: boolean) => calls.push(`settings:${v}`),
      setReviewOpen: (v: boolean) => calls.push(`review:${v}`),
      setMenuOpen: (v: boolean) => calls.push(`menu:${v}`),
      setBaymaxExpanded: (v: boolean) => calls.push(`baymax:${v}`),
      closeExerciseRunner: () => calls.push('runner:close'),
      setActiveTab: (t: string) => calls.push(`tab:${t}`),
    };

    expect(handleAppBackAction({ ...base, settingsOpen: true, reviewOpen: true })).toBe(true);
    expect(handleAppBackAction({ ...base, reviewOpen: true, menuOpen: true })).toBe(true);
    expect(handleAppBackAction({ ...base, menuOpen: true, baymaxExpanded: true })).toBe(true);
    expect(handleAppBackAction({ ...base, baymaxExpanded: true, activeExerciseExecutionId: 'e1' })).toBe(true);
    // Biblioteca and non-treino tabs MUST precede hidden activeExerciseExecutionId
    expect(handleAppBackAction({ ...base, activeTab: 'biblioteca', activeExerciseExecutionId: 'e1' })).toBe(true);
    expect(handleAppBackAction({ ...base, activeTab: 'metricas', activeExerciseExecutionId: 'e1' })).toBe(true);
    expect(handleAppBackAction({ ...base, activeExerciseExecutionId: 'e1' })).toBe(true);
    expect(handleAppBackAction(base)).toBe(false);

    expect(calls).toEqual([
      'settings:false',
      'review:false',
      'menu:false',
      'baymax:false',
      'tab:historico',
      'tab:treino',
      'runner:close',
    ]);

    // Native backButton subscription & cleanup
    capMocks.isNative = true;
    const view = render(<App />);
    await act(async () => {});
    expect(capMocks.listener).toBeTypeOf('function');
    useBayGymStore.setState({ settingsOpen: true });
    act(() => capMocks.listener?.());
    expect(useBayGymStore.getState().settingsOpen).toBe(false);
    expect(capMocks.exitApp).not.toHaveBeenCalled();

    // Unhandled back at root Hoje calls exitApp
    act(() => capMocks.listener?.());
    expect(capMocks.exitApp).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(capMocks.remove).toHaveBeenCalled();
  });
});
