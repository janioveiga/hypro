import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  BellRing,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  Settings,
  Sparkles,
  Utensils,
} from 'lucide-react';
import {
  BayGymAvatarBadge,
  getArmorTierForLevel,
} from '@/components/avatar/BayGymAvatars';
import { Baymax3DCompanion } from '@/components/avatar/Baymax3DCompanion';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { WorkoutTab } from '@/components/tabs/WorkoutTab';
import {
  computeLevelFromXp,
  type PhysiologicalThemeMode,
} from '@/core/engine/gamificationEngine';
import { useBayGymStore, type BayGymTabId } from '@/state/useBayGymStore';

const THEME_LABELS: Record<PhysiologicalThemeMode, { label: string; emoji: string }> = {
  pr: { label: 'Modo PR', emoji: '🔥' },
  turbo: { label: 'Turbo', emoji: '⚡' },
  calibracao: { label: 'Calibração', emoji: '🧪' },
  deload: { label: 'Deload', emoji: '🛡️' },
  atencao: { label: 'Atenção', emoji: '🩺' },
};

const TABS: Array<{
  id: BayGymTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  activeBg: string;
}> = [
  { id: 'treino', label: 'Treino', icon: Dumbbell, activeBg: 'bg-[#E63946] text-white' },
  { id: 'cardio', label: 'Cardio', icon: Activity, activeBg: 'bg-[#FF6B00] text-white' },
  { id: 'macros', label: 'Macros', icon: Utensils, activeBg: 'bg-[#10B981] text-white' },
  { id: 'agua', label: 'Água', icon: Droplets, activeBg: 'bg-[#0EA5E9] text-white' },
  { id: 'sono', label: 'Sono', icon: Moon, activeBg: 'bg-[#6366F1] text-white' },
  { id: 'checkin', label: 'Check-in', icon: ClipboardCheck, activeBg: 'bg-[#F59E0B] text-[#111318]' },
];

export const App: React.FC = () => {
  const {
    initialized,
    loading,
    error,
    activeTab,
    selectedAvatarId,
    hasGeminiKey,
    userProfile,
    activePlan,
    resolvedDay,
    gamification,
    avatarInsights,
    themeMode,
    reviewDue,
    init,
    setActiveTab,
    setSettingsOpen,
    setReviewOpen,
    requestAvatarInsight,
    clearError,
  } = useBayGymStore();

  const [heroExpanded, setHeroExpanded] = useState(false);
  const [askingAi, setAskingAi] = useState(false);

  useEffect(() => {
    if (!initialized) {
      void init();
    }
  }, [initialized, init]);

  const levelInfo = computeLevelFromXp(gamification.total_xp);
  const armorTier = getArmorTierForLevel(levelInfo.level);
  const latestInsight = avatarInsights[0] ?? null;
  const themeMeta = THEME_LABELS[themeMode];

  const handleAskInsight = async () => {
    setAskingAi(true);
    try {
      await requestAvatarInsight(hasGeminiKey);
    } finally {
      setAskingAi(false);
    }
  };

  if (!initialized || (loading && !activePlan)) {
    return (
      <div
        data-theme-mode={themeMode}
        className="min-h-dvh max-w-[460px] mx-auto px-4 flex flex-col items-center justify-center gap-3 text-center"
      >
        <div className="w-14 h-14 rounded-2xl bg-[#E63946] text-white font-display font-bold text-2xl flex items-center justify-center border-2 border-[#111318] shadow-[0_4px_0_#111318] animate-bounce">
          B
        </div>
        <p className="font-display font-bold text-base">Inicializando BayGym...</p>
      </div>
    );
  }

  if (!activePlan) {
    return (
      <div data-theme-mode={themeMode}>
        <OnboardingFlow />
      </div>
    );
  }

  return (
    <div
      data-theme-mode={themeMode}
      className="min-h-dvh max-w-[460px] mx-auto flex flex-col relative"
    >
      {/* Sticky BayGym Header */}
      <header className="sticky top-0 z-30 bg-[#F5F6FA]/95 backdrop-blur-md border-b-2 border-[#111318] px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          {/* Left: Mini Avatar + Name + XP Level */}
          <button
            type="button"
            onClick={() => setHeroExpanded((v) => !v)}
            aria-expanded={heroExpanded}
            className="flex items-center gap-2.5 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer"
          >
            <BayGymAvatarBadge avatarId={selectedAvatarId} size={42} className="shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display font-bold text-base leading-none tracking-tight">
                  BayGym
                </span>
                <span
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-[#111318]"
                  style={{
                    backgroundColor: armorTier.badgeColor,
                    color: armorTier.textColor,
                  }}
                >
                  Nv {levelInfo.level}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mt-1">
                <div className="w-20 h-2 rounded-full border border-[#111318] bg-white overflow-hidden">
                  <div
                    className="h-full bg-[#E63946] transition-all duration-300"
                    style={{ width: `${levelInfo.progressPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-num font-bold text-[#525866]">
                  {gamification.total_xp} XP
                </span>
              </div>
            </div>
          </button>

          {/* Right: Theme Pill + Review Trigger + Settings */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className="bay-pill text-[11px]"
              style={{
                backgroundColor: 'var(--bay-accent-soft)',
                color: 'var(--bay-accent-ink)',
              }}
            >
              {themeMeta.emoji} {themeMeta.label}
            </span>

            {reviewDue && (
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                aria-label="Revisão científica periódica disponível"
                className="w-10 h-10 rounded-xl border-2 border-[#111318] bg-[#FFE4E6] text-[#E63946] flex items-center justify-center shadow-[0_2px_0_#111318] animate-pulse"
              >
                <BellRing className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Configurações do BayGym"
              className="w-10 h-10 rounded-xl border-2 border-[#111318] bg-white text-[#111318] flex items-center justify-center shadow-[0_2px_0_#111318]"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="flex-1 px-3.5 pt-3.5 pb-24 space-y-3.5">
        {error && (
          <div
            role="alert"
            className="bay-card-sm bg-[#FFE4E6] p-3 flex items-center justify-between gap-2 text-xs font-bold text-[#9F1239]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              className="px-2 py-1 rounded-lg bg-white border border-[#111318] text-[#111318]"
            >
              OK
            </button>
          </div>
        )}

        {/* Expandable Baymax 3D Hero Card ("Operação Big Hero") */}
        <section aria-label="Companheiro Baymax" className="bay-card p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="bay-pill bg-[#FFE4E6] text-[#111318]">
                🤖 {armorTier.name}
              </span>
              <span className="bay-pill bg-white text-[#111318]">
                <Flame className="w-3.5 h-3.5 text-[#FF6B00]" />
                {gamification.current_streak_days}d
              </span>
              <span className="text-[11px] font-semibold text-[#525866]">
                v{activePlan.versao} · Próx. rev. {activePlan.data_proxima_revisao}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setHeroExpanded((v) => !v)}
              aria-expanded={heroExpanded}
              aria-label={heroExpanded ? 'Recolher Baymax 3D' : 'Expandir Baymax 3D'}
              className="w-9 h-9 rounded-xl border-2 border-[#111318] bg-white flex items-center justify-center shrink-0"
            >
              {heroExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          <AnimatePresence initial={false}>
            {heroExpanded && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden pt-2"
              >
                <Baymax3DCompanion
                  level={levelInfo.level}
                  mood={latestInsight?.mood ?? 'neutro'}
                  themeMode={themeMode}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Baymax Speech Bubble + Ask AI Tip */}
          <div className="mt-2.5 p-3 rounded-2xl bg-[#F5F6FA] border-2 border-[#111318] flex items-start justify-between gap-2.5">
            <p className="text-xs leading-relaxed text-[#111318] font-medium">
              <strong className="font-bold text-[#E63946]">Baymax: </strong>
              {latestInsight?.message ??
                `Olá${userProfile?.nome ? `, ${userProfile.nome}` : ''}! Pronto para séries limpas hoje?`}
            </p>
            <button
              type="button"
              disabled={askingAi}
              onClick={handleAskInsight}
              className="bay-btn bay-btn-soft text-[11px] px-2.5 min-h-[36px] shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E63946]" />
              {askingAi ? '...' : hasGeminiKey ? 'Dica IA' : 'Scan'}
            </button>
          </div>
        </section>

        {/* Active Tab View */}
        {activeTab === 'treino' && <WorkoutTab />}

        {activeTab === 'cardio' && (
          <section className="bay-card p-5 space-y-2">
            <h2 className="font-display font-bold text-lg">Cardio</h2>
            <p className="text-sm text-[#525866]">
              Meta prescrita: {resolvedDay?.cardioPrescription.frequencia_semanal ?? 0}×/sem ·{' '}
              {resolvedDay?.cardioPrescription.duracao_sessao_min ?? 0} min (
              {resolvedDay?.cardioPrescription.intensidade ?? 'Z2'}).
            </p>
          </section>
        )}

        {activeTab === 'macros' && (
          <section className="bay-card p-5 space-y-2">
            <h2 className="font-display font-bold text-lg">Macros & Nutrição</h2>
            <p className="text-sm text-[#525866]">
              Meta diária: {resolvedDay?.nutrition.calorias_kcal ?? 0} kcal · P{' '}
              {resolvedDay?.nutrition.proteina_g ?? 0}g · C{' '}
              {resolvedDay?.nutrition.carboidrato_g ?? 0}g · G{' '}
              {resolvedDay?.nutrition.gordura_g ?? 0}g · Fibras{' '}
              {resolvedDay?.nutrition.fibras_g ?? 0}g.
            </p>
          </section>
        )}

        {activeTab === 'agua' && (
          <section className="bay-card p-5 space-y-2">
            <h2 className="font-display font-bold text-lg">Hidratação</h2>
            <p className="text-sm text-[#525866]">
              Meta diária: {resolvedDay?.hydrationMetaMl ?? 2500} ml.
            </p>
          </section>
        )}

        {activeTab === 'sono' && (
          <section className="bay-card p-5 space-y-2">
            <h2 className="font-display font-bold text-lg">Sono & Recuperação</h2>
            <p className="text-sm text-[#525866]">
              Meta de sono: {resolvedDay?.sleepMeta.min ?? 7}h–{resolvedDay?.sleepMeta.ideal ?? 8}h.
            </p>
          </section>
        )}

        {activeTab === 'checkin' && (
          <section className="bay-card p-5 space-y-2">
            <h2 className="font-display font-bold text-lg">Check-in & Evolução</h2>
            <p className="text-sm text-[#525866]">
              Fadiga diária, creatina, notas de exceção, peso/cintura opcionais e emblemas Operação Big Hero.
            </p>
          </section>
        )}
      </main>

      {/* 6-Tab Colorful Cartoon Bottom Navigation Bar */}
      <nav
        aria-label="Navegação principal do BayGym"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] z-30 bg-white/95 backdrop-blur-md border-t-2 border-[#111318] px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-6 gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 transition-all border-2 ${
                  active
                    ? `${tab.activeBg} border-[#111318] shadow-[0_2px_0_#111318] -translate-y-0.5`
                    : 'bg-transparent border-transparent text-[#525866] hover:bg-[#F5F6FA]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-bold leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default App;
