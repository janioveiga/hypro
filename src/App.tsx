import {useShallow} from 'zustand/react/shallow';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useWakeLock } from '@/core/utils/wakeLock';

import {
  AnimatePresence,
  MotionConfig,
  motion,
} from "framer-motion";
import { motionMs, timing, shift, systemReduced, useMotionLevel } from "@/components/movement";
import { handleAppBackAction, useReturnFocus } from "@/components/dialogFocus";
import { History, BookOpen } from "lucide-react";
import { ActivityFeedback } from "@/components/ActivityFeedback";
import { WorkoutSessionBar } from "@/components/WorkoutSessionBar";

import {
  AccountPicker,
  isSignedOut,
} from "@/components/accounts/AccountSwitcher";
import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Activity,
  UserRound,
  BellRing,
  ChartNoAxesColumn,
  ClipboardCheck,
  Droplets,
  Dumbbell,
  LayoutGrid,
  FileJson,
  Moon,
  Settings,
  Sparkles,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import {
  BayGymAvatarBadge,
  getArmorTierForLevel,
} from "@/components/avatar/BayGymAvatars";
import { Baymax3DCompanion } from "@/components/avatar/Baymax3DCompanion";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { MetricsTab } from "@/components/tabs/MetricsTab";
import { WorkoutTab } from "@/components/tabs/WorkoutTab";
import { computeLevelFromXp } from "@/core/engine/gamificationEngine";
import {
  getTodayIsoLocal,
  useBayGymStore,
  type BayGymTabId,
} from "@/state/useBayGymStore";

const SeasonRecapModal = lazy(() =>
  import("@/components/review/SeasonRecapModal").then((m) => ({
    default: m.SeasonRecapModal,
  })),
);
const SettingsDrawer = lazy(() =>
  import("@/components/settings/SettingsDrawer").then((m) => ({
    default: m.SettingsDrawer,
  })),
);
// Resolve a local chunk as soon as navigation is intended. A cancelled
// gesture only warms the module cache and never changes the current tab.
function deferredTab(load: () => Promise<{default:React.ComponentType}>) {
  let pending: ReturnType<typeof load> | undefined;
  const read = () => pending ??= load().catch(error => {
    pending = undefined;
    throw error;
  });
  return {
    view: lazy(read),
    preload: () => { void read().catch(() => {}); },
  };
}

const tabs: Record<
  BayGymTabId,
  { label: string; icon: LucideIcon; view: React.ComponentType; preload?: () => void }
> = {
  biblioteca: {
    label: "Biblioteca de exercícios",
    icon: BookOpen,
    ...deferredTab(() => import("@/components/library/Library")),
  },
  historico: {
    label: "Treinos",
    icon: History,
    ...deferredTab(() => import("@/components/tabs/HistoryTab")),
  },
  perfil: { label: "Perfil", icon: UserRound, view: OnboardingFlow },
  treino: { label: "Hoje", icon: Dumbbell, view: WorkoutTab },
  cardio: {
    label: "Cardio",
    icon: Activity,
    ...deferredTab(() =>
      import("@/components/tabs/CardioTab").then((m) => ({
        default: m.CardioTab,
      })),
    ),
  },
  macros: {
    label: "Alimentação",
    icon: Utensils,
    ...deferredTab(() =>
      import("@/components/tabs/MacrosTab").then((m) => ({
        default: m.MacrosTab,
      })),
    ),
  },
  agua: {
    label: "Água",
    icon: Droplets,
    ...deferredTab(() =>
      import("@/components/tabs/HydrationTab").then((m) => ({
        default: m.HydrationTab,
      })),
    ),
  },
  sono: {
    label: "Sono",
    icon: Moon,
    ...deferredTab(() =>
      import("@/components/tabs/SleepTab").then((m) => ({
        default: m.SleepTab,
      })),
    ),
  },
  checkin: {
    label: "Autoavaliação",
    icon: ClipboardCheck,
    ...deferredTab(() =>
      import("@/components/tabs/SelfAssessmentTab").then((m) => ({
        default: m.SelfAssessmentTab,
      })),
    ),
  },
  protocolo: {
    label: "Protocolo",
    icon: FileJson,
    ...deferredTab(() =>
      import("@/components/tabs/ProtocolTab").then((m) => ({
        default: m.ProtocolTab,
      })),
    ),
  },
  metricas: {
    label: "Métricas",
    icon: ChartNoAxesColumn,
    view: MetricsTab,
  },
};
const routine: BayGymTabId[] = ["macros", "agua", "sono", "checkin"];

// Prototype mode. Tips do not inspect the user's logs or use a model.
const tips = [
  "Beba água ao longo do dia, mesmo quando não treinar.",
  "Comece pelo aquecimento e aumente a carga aos poucos.",
  "Respeite o descanso entre as séries.",
  "Registre as repetições logo depois de cada série.",
];

// Opening a menu or toggling the assistant must not rebuild the entire
// route. The screen still subscribes directly to its own store changes.
const TabContent = React.memo(function TabContent({id}:{id: BayGymTabId}) {
  const View = tabs[id].view;
  return <View />;
});

export const App: React.FC = () => {
  const level = useMotionLevel();
  const reduced = level === "Mínimo";
  return (
    <MotionConfig
      reducedMotion={reduced ? "always" : "never"}
      transition={timing("expand")}
    >
      {isSignedOut() ? <AccountPicker /> : <ActiveAccount />}
    </MotionConfig>
  );
};
function useMounted(open: boolean) {
  const off = systemReduced();
  const [keep, set] = useState(open);
  useEffect(() => {
    if (open) {
      set(true);
      return;
    }
    if (off) { set(false); return; }
    const id = setTimeout(() => set(false), motionMs("menu") + 50);
    return () => clearTimeout(id);
  }, [open, off]);
  return open || keep;
}
const ActiveAccount: React.FC = () => {
  const state = useBayGymStore(useShallow((s) => ({
    libraryOrigin:s.libraryOrigin,initialized:s.initialized, init:s.init, activeTab:s.activeTab, activePlan:s.activePlan,
    themeMode:s.themeMode,
    gamification:s.gamification, settingsOpen:s.settingsOpen, reviewOpen:s.reviewOpen,
    setActiveTab:s.setActiveTab, selectedAvatarId:s.selectedAvatarId, reviewDue:s.reviewDue,
    setReviewOpen:s.setReviewOpen, setSettingsOpen:s.setSettingsOpen, error:s.error,
    clearError:s.clearError, activeWorkoutSession:s.activeWorkoutSession,
    activeTimer:s.activeTimer,
    activeExerciseExecutionId:s.activeExerciseExecutionId,
    openExerciseRunner:s.openExerciseRunner,
  })));
  useWakeLock(
    Boolean(
      state.activeTimer ||
      (state.activeWorkoutSession?.status === 'in_progress' && !state.activeWorkoutSession.paused_at)
    )
  );
  const {
    initialized,
    init,
    activeTab,
    activePlan,
    themeMode,
    gamification,
  } = state;
  const settingsMounted = useMounted(state.settingsOpen),
    reviewMounted = useMounted(state.reviewOpen);
  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState(false);
  const [tip, setTip] = useState(0);
  const [railHint, setRailHint] = useState<{ label: string; x: number; y: number } | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const hintHideTimer = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const dismissedUntilRef = useRef(0);
  const railRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef(menu);
  const expandedRef = useRef(expanded);
  menuRef.current = menu;
  expandedRef.current = expanded;

  // E12: Return focus to triggers when closing overlays/flyout
  useReturnFocus(state.settingsOpen);
  useReturnFocus(state.reviewOpen);
  useReturnFocus(menu);

  const inLibrary = activeTab === "biblioteca";
  const baseTab = inLibrary ? state.libraryOrigin?.tab ?? "treino" : activeTab;

  const clearHintTimers = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    if (hintHideTimer.current !== null) {
      window.clearTimeout(hintHideTimer.current);
      hintHideTimer.current = null;
    }
  };

  const showHint = (label: string, target: HTMLElement | null, autoHide = true) => {
    if (menuRef.current) return;
    if (hintHideTimer.current !== null) {
      window.clearTimeout(hintHideTimer.current);
      hintHideTimer.current = null;
    }
    const railRect = railRef.current?.getBoundingClientRect();
    const btnRect = target?.getBoundingClientRect();
    const x = railRect && btnRect
      ? Math.max(48, Math.min(window.innerWidth - 48, btnRect.left - railRect.left + btnRect.width / 2))
      : 0;
    const y = railRect && btnRect
      ? btnRect.top - railRect.top + btnRect.height / 2
      : 24;
    setRailHint({ label, x, y });
    if (autoHide) {
      hintHideTimer.current = window.setTimeout(() => {
        setRailHint(null);
        hintHideTimer.current = null;
      }, 1800);
    }
  };

  const hideHint = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    if (hintHideTimer.current !== null) {
      window.clearTimeout(hintHideTimer.current);
      hintHideTimer.current = null;
    }
    setRailHint(null);
  };

  useEffect(() => clearHintTimers, []);
  useEffect(() => {
    if (menu) hideHint();
  }, [menu]);
  useEffect(() => {
    hideHint();
  }, [activeTab]);

  useEffect(() => {
    if (!initialized) void init();
    function refreshDay() {
      const current = useBayGymStore.getState();
      if (
        !document.hidden &&
        !current.loading &&
        !current.activeTimer &&
        current.activeWorkoutSession?.status !== "in_progress" &&
        current.todayIso !== getTodayIsoLocal()
      )
        void init();
    }
    const onNativeResume = () => {
      window.dispatchEvent(new Event("baygym:app-resume"));
      refreshDay();
    };
    document.addEventListener("visibilitychange", refreshDay);
    const timer = window.setInterval(refreshDay, 30000);

    let active = true;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener("appStateChange", ({ isActive }) => {
        if (isActive) onNativeResume();
      }).then((h) => {
        if (active) handles.push(h);
        else void h.remove();
      }).catch(() => {});
      void CapApp.addListener("resume", onNativeResume).then((h) => {
        if (active) handles.push(h);
        else void h.remove();
      }).catch(() => {});
      void LocalNotifications.addListener("localNotificationActionPerformed", (action) => {
        const kind = action.notification?.extra?.kind;
        useBayGymStore.getState().setActiveTab(kind === "cardio" ? "cardio" : "treino");
      }).then((h) => {
        if (active) handles.push(h);
        else void h.remove();
      }).catch(() => {});
    }

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshDay);
      window.clearInterval(timer);
      for (const h of handles) void h.remove();
    };
  }, [initialized, init]);

  // E12: Android hardware Back button integration (Capacitor) — single subscription using refs
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let listener: { remove: () => Promise<void> } | null = null;
    void CapApp.addListener("backButton", () => {
      const store = useBayGymStore.getState();
      const openDialogs = Array.from(document.querySelectorAll("dialog[open]")) as HTMLDialogElement[];
      if (openDialogs.length > 0) {
        const top = openDialogs[openDialogs.length - 1];
        const labelId = top.getAttribute("aria-labelledby");
        const isTopDrawer =
          (labelId === "settings-drawer-title" && store.settingsOpen) ||
          (labelId === "season-recap-title" && store.reviewOpen);
        if (!isTopDrawer) {
          const cancelEvent = new Event("cancel", { cancelable: true });
          if (top.dispatchEvent(cancelEvent)) top.close?.();
          return;
        }
      }
      if (!store.activePlan) {
        const backEvent = new Event("baygym:onboarding-back", { cancelable: true });
        window.dispatchEvent(backEvent);
        if (backEvent.defaultPrevented) return;
        const hasActiveSession =
          store.activeWorkoutSession?.status === "in_progress" || store.activeTimer !== null;
        if (hasActiveSession) void CapApp.minimizeApp?.().catch(() => {});
        else void CapApp.exitApp();
        return;
      }
      const handled = handleAppBackAction({
        settingsOpen: store.settingsOpen,
        reviewOpen: store.reviewOpen,
        menuOpen: menuRef.current,
        baymaxExpanded: expandedRef.current,
        activeExerciseExecutionId: store.activeExerciseExecutionId,
        ephemeralPracticeExerciseId: store.ephemeralPracticeExerciseId,
        activeTab: store.activeTab,
        baseTab: store.activeTab === "biblioteca" ? store.libraryOrigin?.tab ?? "treino" : store.activeTab,
        setSettingsOpen: store.setSettingsOpen,
        setReviewOpen: store.setReviewOpen,
        setMenuOpen: setMenu,
        setBaymaxExpanded: setExpanded,
        closeExerciseRunner: () => store.openExerciseRunner(null),
        closeEphemeralRunner: () => store.setEphemeralPracticeExerciseId(null),
        setActiveTab: store.setActiveTab,
      });
      if (!handled) {
        const hasActiveSession =
          store.activeWorkoutSession?.status === "in_progress" || store.activeTimer !== null;
        if (hasActiveSession) void CapApp.minimizeApp?.().catch(() => {});
        else void CapApp.exitApp();
      }
    }).then((handle) => {
      if (active) listener = handle;
      else void handle.remove();
    }).catch(() => {});
    return () => {
      active = false;
      void listener?.remove();
    };
  }, []);

  if (!initialized)
    return (
      <p role="status" className="p-8 text-center">
        Abrindo o GymBay…
      </p>
    );
  if (!activePlan && state.error)
    return (
      <main
        data-theme-mode={themeMode}
        className="min-h-dvh max-w-[540px] mx-auto px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] flex items-center justify-center"
      >
        <section role="alert" className="bay-card p-6 space-y-4 w-full">
          <h1 className="font-display font-bold text-xl">Não foi possível abrir seus dados locais</h1>
          <p className="text-sm">{state.error}</p>
          <p className="text-xs opacity-80">
            Seus registros existentes não foram apagados nem substituídos pelo cadastro inicial.
          </p>
          <button
            type="button"
            onClick={() => void init()}
            className="bay-btn bay-btn-primary w-full"
          >
            Tentar novamente
          </button>
        </section>
      </main>
    );
  if (!activePlan)
    return (
      <div data-theme-mode={themeMode}>
        <OnboardingFlow />
      </div>
    );

  const { level, progressPct } = computeLevelFromXp(gamification.total_xp);

  const railPointerProps = (label: string, preload?: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      preload?.();
      suppressClick.current = false;
      const target = e.currentTarget;
      if (e.pointerType === "touch") {
        if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
        longPressTimer.current = window.setTimeout(() => {
          suppressClick.current = true;
          showHint(label, target, true);
          longPressTimer.current = null;
        }, 450);
      }
    },
    onPointerUp: () => {
      if (longPressTimer.current !== null) {
        window.clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }
    },
    onPointerCancel: () => {
      suppressClick.current = false;
      if (longPressTimer.current !== null) {
        window.clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }
    },
    onPointerEnter: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType !== "touch" && Date.now() >= dismissedUntilRef.current) {
        showHint(label, e.currentTarget, true);
      }
    },
    onPointerLeave: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType !== "touch") {
        suppressClick.current = false;
        hideHint();
      }
    },
    onFocus: (e: React.FocusEvent<HTMLButtonElement>) => {
      preload?.();
      const focusVisible = (() => {
        try { return e.currentTarget.matches(":focus-visible"); } catch { return true; }
      })();
      if (focusVisible) showHint(label, e.currentTarget, true);
    },
    onBlur: () => {
      suppressClick.current = false;
      hideHint();
    },
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => {
      if (suppressClick.current) e.preventDefault();
    },
  });

  function link(id: BayGymTabId) {
    const { label, icon: Icon, preload } = tabs[id];
    const inMenu = routine.includes(id);
    return (
      <button
        key={id}
        type="button"
        aria-label={label}
        title={label}
        aria-current={activeTab === id ? "page" : undefined}
        {...(!inMenu ? railPointerProps(label, preload) : { onPointerDown: preload, onFocus: preload })}
        onClick={(e) => {
          if (!inMenu && suppressClick.current) {
            e.preventDefault();
            suppressClick.current = false;
            return;
          }
          dismissedUntilRef.current = Date.now() + 700;
          hideHint();
          setMenu(false);
          setExpanded(false);
          state.setActiveTab(id);
        }}
      >
        {activeTab === id && (
          <motion.i
            className="nav-marker"
            layoutId={inMenu ? "routine-link" : "nav"}
          />
        )}
        <Icon aria-hidden size={22} />
        {inMenu && label}
      </button>
    );
  }
  return (
    <div
      className="shell gymbay"
      data-theme-mode={themeMode}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          hideHint();
          if (inLibrary && !menu && !state.settingsOpen && !state.reviewOpen && !e.defaultPrevented)
            state.setActiveTab(baseTab);
          setMenu(false);
        }
      }}
    >
      <header className="appbar">
        <button
          className="profile"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {activeTab==="treino" ? <UserRound size={30} color="var(--brand)" aria-hidden/> : <BayGymAvatarBadge avatarId={state.selectedAvatarId} size={42} />}
          <span>
            <strong>GymBay</strong>
            <small>
              Nível {level}{" "}
              <i>
                <b style={{ width: progressPct + "%" }} />
              </i>
            </small>
          </span>
        </button>
        <button
          type="button"
          className="library-shortcut"
          aria-label="Biblioteca de exercícios"
          title="Biblioteca de exercícios"
          aria-current={inLibrary ? "page" : undefined}
          onPointerDown={tabs.biblioteca.preload}
          onFocus={tabs.biblioteca.preload}
          onClick={() => {
            setMenu(false);
            setExpanded(false);
            state.setActiveTab(inLibrary ? baseTab : "biblioteca");
          }}
        >
          <BookOpen size={21} aria-hidden />
        </button>
        <button
          aria-label={state.reviewDue ? "Abrir revisão científica (revisão pendente)" : "Abrir revisão científica"}
          className={state.reviewDue ? "due" : ""}
          data-due={state.reviewDue ? "true" : undefined}
          onClick={() => state.setReviewOpen(true)}
        >
          <BellRing size={20} />
        </button>
        <button
          aria-label="Configurações do GymBay"
          onClick={() => state.setSettingsOpen(true)}
        >
          <Settings size={21} />
        </button>
      </header>
      <WorkoutSessionBar />
      <nav ref={railRef} className="rail" aria-label="Navegação principal do GymBay">
        {!menu && railHint && (
          <span
            className="rail-hint"
            role="tooltip"
            style={{ '--hint-x': `${railHint.x}px`, '--hint-y': `${railHint.y}px` } as React.CSSProperties}
          >
            {railHint.label}
          </span>
        )}
        {link("treino")}
        {link("historico")}
        {link("cardio")}

        <button
          className="routine"
          aria-label="Rotina"
          title="Rotina"
          aria-expanded={menu}
          aria-controls="daily-menu"
          data-selected={routine.includes(activeTab)}
          {...railPointerProps("Rotina")}
          onClick={(e) => {
            if (suppressClick.current) {
              e.preventDefault();
              suppressClick.current = false;
              return;
            }
            dismissedUntilRef.current = Date.now() + 700;
            hideHint();
            setMenu(!menu);
          }}
        >
          {routine.includes(activeTab) && (
            <motion.i className="nav-marker" layoutId="nav" />
          )}
          <LayoutGrid size={22} />
        </button>
        {link("metricas")}
        {link("protocolo")}
        {link("perfil")}
        <AnimatePresence>
          {menu && (
            <motion.div
              initial={{ opacity: 0, y: shift() }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: shift() }}
              transition={timing("menu")}
              className="flyout"
              id="daily-menu"
            >
              {routine.map(link)}
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
      <AnimatePresence>
        {menu && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={timing("menu")}
            className="shade"
            onClick={() => setMenu(false)}
          />
        )}
      </AnimatePresence>
      <ActivityFeedback />
      {/* A rotation or interrupted exit must never leave navigation waiting on an old view. */}
      {inLibrary && (
        <main key="biblioteca" data-view="biblioteca">
          <ErrorBoundary key="err-biblioteca" title="Não foi possível abrir a Biblioteca.">
            <Suspense fallback={<p role="status">Abrindo biblioteca…</p>}>
              <TabContent id="biblioteca" />
            </Suspense>
          </ErrorBoundary>
        </main>
      )}
      {/* Preserve the open form, timer and scroll position during a quick lookup. */}
      <main key={baseTab} hidden={inLibrary} className="space-y-4" data-view={baseTab}>
          {state.error && (
            <div role="alert" className="bay-card p-4 text-sm">
              {state.error} <button onClick={state.clearError}>Fechar</button>
            </div>
          )}
          <AnimatePresence>
            {expanded && (
              <motion.section
                initial={{ height: shift() ? 0 : "auto", opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: shift() ? 0 : "auto", opacity: 0 }}
                className="hangar"
                aria-label="Companheiro Baymax"
              >
                <div className="city">
                  <Baymax3DCompanion
                    level={level}
                    mood="neutro"
                    themeMode={themeMode}
                    compact={!expanded}
                  />
                </div>
                <div className="brief">
                  <div>
                    <strong>Baymax</strong>
                    <p aria-live="polite">{tips[tip]}</p>
                  </div>
                  <button
                    aria-label="Pedir uma dica ao Baymax"
                    onClick={() => setTip((i) => (i + 1) % tips.length)}
                  >
                    <Sparkles size={17} /> Dica
                  </button>
                </div>
                {expanded && (
                  <p className="px-4 pb-4 text-sm">
                    {getArmorTierForLevel(level).name} · {gamification.total_xp}{" "}
                    pontos de experiência · {gamification.current_streak_days}{" "}
                    dias seguidos. {activePlan.data_proxima_revisao
                      ? 'Próxima revisão em ' + activePlan.data_proxima_revisao.slice(0, 10).split('-').reverse().join('/') + '.'
                      : 'Sem revisão agendada.'}
                  </p>
                )}
              </motion.section>
            )}
          </AnimatePresence>
          <ErrorBoundary key={baseTab}>
            <Suspense fallback={<p role="status">Carregando…</p>}>
              <TabContent id={baseTab} />
            </Suspense>
          </ErrorBoundary>
      </main>
      <Suspense fallback={null}>
        {reviewMounted && <SeasonRecapModal />}
        {settingsMounted && <SettingsDrawer />}
      </Suspense>
    </div>
  );
};
export default App;
