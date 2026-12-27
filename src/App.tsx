import { WeeklyFocus } from "@/components/WeeklyFocus";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from "framer-motion";
import { seconds } from "@/components/interactions";
import { History } from "lucide-react";
import { ActivityFeedback } from "@/components/ActivityFeedback";
import { DayCards } from "@/components/DayCards";
import {
  AccountPicker,
  isSignedOut,
} from "@/components/accounts/AccountSwitcher";
import React, { lazy, Suspense, useEffect, useState } from "react";
import {
  Activity,
  UserRound,
  BellRing,
  ChartNoAxesColumn,
  ChevronDown,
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
const tabs: Record<
  BayGymTabId,
  { label: string; icon: LucideIcon; view: React.ComponentType }
> = {
  historico: {
    label: "Treinos",
    icon: History,
    view: lazy(() => import("@/components/tabs/HistoryTab")),
  },
  perfil: { label: "Perfil", icon: UserRound, view: OnboardingFlow },
  treino: { label: "Hoje", icon: Dumbbell, view: WorkoutTab },
  cardio: {
    label: "Cardio",
    icon: Activity,
    view: lazy(() =>
      import("@/components/tabs/CardioTab").then((m) => ({
        default: m.CardioTab,
      })),
    ),
  },
  macros: {
    label: "Alimentação",
    icon: Utensils,
    view: lazy(() =>
      import("@/components/tabs/MacrosTab").then((m) => ({
        default: m.MacrosTab,
      })),
    ),
  },
  agua: {
    label: "Água",
    icon: Droplets,
    view: lazy(() =>
      import("@/components/tabs/HydrationTab").then((m) => ({
        default: m.HydrationTab,
      })),
    ),
  },
  sono: {
    label: "Sono",
    icon: Moon,
    view: lazy(() =>
      import("@/components/tabs/SleepTab").then((m) => ({
        default: m.SleepTab,
      })),
    ),
  },
  checkin: {
    label: "Autoavaliação",
    icon: ClipboardCheck,
    view: lazy(() =>
      import("@/components/tabs/SelfAssessmentTab").then((m) => ({
        default: m.SelfAssessmentTab,
      })),
    ),
  },
  protocolo: {
    label: "Protocolo",
    icon: FileJson,
    view: lazy(() =>
      import("@/components/tabs/ProtocolTab").then((m) => ({
        default: m.ProtocolTab,
      })),
    ),
  },
  metricas: {
    label: "Métricas",
    icon: ChartNoAxesColumn,
    view: lazy(() =>
      import("@/components/tabs/MetricsTab").then((m) => ({
        default: m.MetricsTab,
      })),
    ),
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

export const App: React.FC = () => {
  const reduced = useReducedMotion();
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: reduced ? 0 : seconds, ease: "easeInOut" }}
    >
      {isSignedOut() ? <AccountPicker /> : <ActiveAccount />}
    </MotionConfig>
  );
};
function useMounted(open: boolean) {
  const [keep, set] = useState(open);
  useEffect(() => {
    if (open) {
      set(true);
      return;
    }
    const id = setTimeout(() => set(false), 400);
    return () => clearTimeout(id);
  }, [open]);
  return open || keep;
}
const ActiveAccount: React.FC = () => {
  const state = useBayGymStore();
  const {
    initialized,
    init,
    activeTab,
    activePlan,
    themeMode,
    activeExerciseExecutionId,
    gamification,
  } = state;
  const settingsMounted = useMounted(state.settingsOpen),
    reviewMounted = useMounted(state.reviewOpen);
  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState(false);
  const [tip, setTip] = useState(0);

  useEffect(() => {
    if (!initialized) void init();
    function refreshDay() {
      const current = useBayGymStore.getState();
      if (
        !document.hidden &&
        !current.loading &&
        !current.activeTimer &&
        current.todayIso !== getTodayIsoLocal()
      )
        void init();
    }
    document.addEventListener("visibilitychange", refreshDay);
    const timer = window.setInterval(refreshDay, 30000);
    return () => {
      document.removeEventListener("visibilitychange", refreshDay);
      window.clearInterval(timer);
    };
  }, [initialized, init]);

  if (!initialized)
    return (
      <p role="status" className="p-8 text-center">
        Abrindo o GymBay…
      </p>
    );
  if (!activePlan)
    return (
      <div data-theme-mode={themeMode}>
        <OnboardingFlow />
      </div>
    );

  const { level, progressPct } = computeLevelFromXp(gamification.total_xp);
  const View = tabs[activeTab].view;
  function link(id: BayGymTabId) {
    const { label, icon: Icon } = tabs[id];
    return (
      <button
        key={id}
        type="button"
        aria-current={activeTab === id ? "page" : undefined}
        onClick={() => {
          setMenu(false);
          setExpanded(false);
          state.setActiveTab(id);
          document.documentElement.scrollTop = 0;
        }}
      >
        {activeTab === id && (
          <motion.i
            className="nav-marker"
            layoutId={routine.includes(id) ? "routine-link" : "nav"}
          />
        )}
        <Icon aria-hidden size={22} />
        {label}
      </button>
    );
  }
  return (
    <div
      className="shell"
      data-theme-mode={themeMode}
      onKeyDown={(e) => {
        if (e.key === "Escape") setMenu(false);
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
          <ChevronDown size={17} />
        </button>
        <button
          aria-label="Abrir revisão científica"
          className={state.reviewDue ? "due" : ""}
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
      <nav className="rail" aria-label="Navegação principal do GymBay">
        {link("treino")}
        {link("historico")}
        {link("cardio")}

        <button
          className="routine"
          aria-expanded={menu}
          aria-controls="daily-menu"
          data-selected={routine.includes(activeTab)}
          onClick={() => setMenu(!menu)}
        >
          {routine.includes(activeTab) && (
            <motion.i className="nav-marker" layoutId="nav" />
          )}
          <LayoutGrid size={22} />
          Rotina
        </button>
        {link("metricas")}
        {link("protocolo")}
        {link("perfil")}
        <AnimatePresence>
          {menu && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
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
            className="shade"
            onClick={() => setMenu(false)}
          />
        )}
      </AnimatePresence>
      <ActivityFeedback />
      <AnimatePresence mode="wait" initial={false}>
        <motion.main
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          key={activeTab}
          className="space-y-4"
        >
          {state.error && (
            <div role="alert" className="bay-card p-4 text-sm">
              {state.error} <button onClick={state.clearError}>Fechar</button>
            </div>
          )}
          {activeTab === "treino" && !activeExerciseExecutionId && (
            <WeeklyFocus />
          )}
          <AnimatePresence>
            {expanded && (
              <motion.section
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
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
                    dias seguidos. Próxima revisão em{" "}
                    {new Date(
                      activePlan.data_proxima_revisao.slice(0, 10) +
                        "T12:00:00",
                    ).toLocaleDateString("pt-BR")}
                    .
                  </p>
                )}
              </motion.section>
            )}
          </AnimatePresence>
          {activeTab === "treino" &&
            !activeExerciseExecutionId &&
            !state.activeWorkoutSession && <DayCards />}
          <Suspense fallback={<p role="status">Carregando…</p>}>
            <View />
          </Suspense>
        </motion.main>
      </AnimatePresence>
      <Suspense fallback={null}>
        {reviewMounted && <SeasonRecapModal />}
        {settingsMounted && <SettingsDrawer />}
      </Suspense>
    </div>
  );
};
export default App;
