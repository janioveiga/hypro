import { MonitoringPanel } from './MonitoringPanel';
import {BackupPanel} from '../BackupPanel';
import { startSettingsDrag } from './settingsScroll';
import releases from '@/releases.json';
import { useModalDialog } from '@/components/useModalDialog';
import {Appearance} from '@/components/Appearance';
import {AiConnection} from '@/components/AiConnection';
import { AccountSwitcher } from '@/components/accounts/AccountSwitcher';
import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  BAYMAX_AVATARS,
  BayGymAvatarBadge,
} from '@/components/avatar/BayGymAvatars';
import { DAYS_OF_WEEK, type DayOfWeek, type DurationPerDayMap } from '@/core/types/protocol';
import { Capacitor } from '@capacitor/core';
import { useShallow } from 'zustand/react/shallow';
import {
  getExactAlarmStatus,
  openExactAlarmSettings,
  useBayGymStore,
} from '@/state/useBayGymStore';

const DAY_LABELS: Record<DayOfWeek, string> = {
  segunda: 'Seg',
  terca: 'Ter',
  quarta: 'Qua',
  quinta: 'Qui',
  sexta: 'Sex',
  sabado: 'Sáb',
  domingo: 'Dom',
};

export const SettingsDrawer: React.FC = () => {
  const {
    settingsOpen,
    selectedAvatarId,
    userProfile,
    setSettingsOpen,
    setSelectedAvatar,
    updateUserProfile,
    generateProfileReplanProposal,
  } = useBayGymStore(
    useShallow((s) => ({
      settingsOpen: s.settingsOpen,
      selectedAvatarId: s.selectedAvatarId,
      userProfile: s.userProfile,
      setSettingsOpen: s.setSettingsOpen,
      setSelectedAvatar: s.setSelectedAvatar,
      updateUserProfile: s.updateUserProfile,
      generateProfileReplanProposal: s.generateProfileReplanProposal,
    }))
  );

  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [objetivo, setObjetivo] = useState<string>(userProfile?.objetivo_principal ?? '');
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>(
    userProfile?.disponibilidade_dias_semana_lista ?? [
      'segunda',
      'terca',
      'quarta',
      'quinta',
      'sexta',
    ]
  );
  const [durationPerDay, setDurationPerDay] = useState<Record<DayOfWeek, number>>({
    segunda: userProfile?.duracao_por_dia_min?.segunda ?? 60,
    terca: userProfile?.duracao_por_dia_min?.terca ?? 60,
    quarta: userProfile?.duracao_por_dia_min?.quarta ?? 60,
    quinta: userProfile?.duracao_por_dia_min?.quinta ?? 60,
    sexta: userProfile?.duracao_por_dia_min?.sexta ?? 60,
    sabado: userProfile?.duracao_por_dia_min?.sabado ?? 45,
    domingo: userProfile?.duracao_por_dia_min?.domingo ?? 45,
  });
  const [restricoes, setRestricoes] = useState<string>(
    (userProfile?.restricoes_movimento ?? []).join(', ')
  );
  const [intervaloRevisao, setIntervaloRevisao] = useState<string>(
    String(userProfile?.intervalo_revisao_dias ?? '')
  );
  const [creatineStartDate, setCreatineStartDate] = useState<string>(
    userProfile?.data_inicio_creatina ?? ''
  );

  const [replanning, setReplanning] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const isAndroidNative = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  const [exactAlarmStatus, setExactAlarmStatus] = useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('unsupported');

  useModalDialog(dialogRef, settingsOpen, { animated: true });

  useEffect(() => {
    if (!isAndroidNative || !settingsOpen) return;
    let active = true;
    void getExactAlarmStatus().then((status) => {
      if (active) setExactAlarmStatus(status);
    });
    return () => { active = false; };
  }, [isAndroidNative, settingsOpen]);

  useEffect(() => {
    if (!userProfile) return;
    setObjetivo(userProfile.objetivo_principal);
    setSelectedDays(userProfile.disponibilidade_dias_semana_lista);
    setDurationPerDay({
      segunda: userProfile.duracao_por_dia_min?.segunda ?? userProfile.duracao_sessao_min.max ?? 60,
      terca: userProfile.duracao_por_dia_min?.terca ?? userProfile.duracao_sessao_min.max ?? 60,
      quarta: userProfile.duracao_por_dia_min?.quarta ?? userProfile.duracao_sessao_min.max ?? 60,
      quinta: userProfile.duracao_por_dia_min?.quinta ?? userProfile.duracao_sessao_min.max ?? 60,
      sexta: userProfile.duracao_por_dia_min?.sexta ?? userProfile.duracao_sessao_min.max ?? 60,
      sabado: userProfile.duracao_por_dia_min?.sabado ?? 45,
      domingo: userProfile.duracao_por_dia_min?.domingo ?? 45,
    });
    setRestricoes(userProfile.restricoes_movimento.join(', '));
    setIntervaloRevisao(String(userProfile.intervalo_revisao_dias ?? ''));
    setCreatineStartDate(userProfile.data_inicio_creatina ?? '');
  }, [userProfile, settingsOpen]);

  const toggleDay = (day: DayOfWeek) => {
    setSelectedDays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return DAYS_OF_WEEK.filter((d) => prev.includes(d) || d === day);
    });
  };

  const buildUpdatedProfilePatch = () => {
    const durMap: DurationPerDayMap = {};
    const activeDurs: number[] = [];
    for (const day of DAYS_OF_WEEK) {
      if (selectedDays.includes(day)) {
        const val = Math.max(20, Math.min(180, Number(durationPerDay[day]) || 60));
        durMap[day] = val;
        activeDurs.push(val);
      } else {
        durMap[day] = null;
      }
    }
    const minDur = activeDurs.length > 0 ? Math.min(...activeDurs) : 45;
    const maxDur = activeDurs.length > 0 ? Math.max(...activeDurs) : 60;

    return {
      objetivo_principal: objetivo.trim() || userProfile?.objetivo_principal || 'Hipertrofia',
      disponibilidade_dias_semana_lista: selectedDays,
      duracao_sessao_min: { min: minDur, max: maxDur },
      duracao_por_dia_min: durMap,
      restricoes_movimento: restricoes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      intervalo_revisao_dias: intervaloRevisao ? Number(intervaloRevisao) : null,
      data_inicio_creatina: creatineStartDate.trim() || null,
    };
  };

  const handleSaveProfileOnly = async () => {
    setStatusError(null);
    setStatusFeedback(null);
    try {
      await updateUserProfile(buildUpdatedProfilePatch());
      setStatusFeedback(intervaloRevisao ? 'Alterações salvas. Intervalo atualizado.' : 'Alterações salvas. Sem revisão agendada.');
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : 'Não foi possível salvar.');
    }
  };

  const handleSaveAndReplan = async () => {
    if (!userProfile) return;
    setStatusError(null);
    setStatusFeedback(null);
    setReplanning(true);
    try {
      const patch = buildUpdatedProfilePatch();
      await generateProfileReplanProposal({
        ...userProfile,
        ...patch,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Falha ao replanejar com o assistente.');
    } finally {
      setReplanning(false);
    }
  };

  return (
    <dialog
      onCancel={event=>{event.preventDefault();setSettingsOpen(false)}}
      ref={dialogRef}
      aria-labelledby="settings-drawer-title"
      onClose={() => {
        setSettingsOpen(false);
      }}
      className="p-0"
    >
      {(
        <div onPointerDown={startSettingsDrag} tabIndex={0} role="region" aria-label="Opções do aplicativo" className="preferences p-4 space-y-5 overflow-y-auto">
          {/* Drawer Header */}
          <div className="flex items-center justify-between gap-2 border-b-2 border-[#111318] pb-3">
            <div>
              <h1 id="settings-drawer-title" className="font-display font-bold text-lg">
                Configurações GymBay
              </h1>
              <p className="text-xs text-[#525866]">
                Seus registros ficam neste aparelho.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              aria-label="Fechar configurações"
              className="w-10 h-10 rounded-xl border-2 border-[#111318] bg-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {statusFeedback && (
            <div className="bay-card-sm bg-[#D1FAE5] text-[#064E3B] p-3 text-xs font-bold">
              {statusFeedback}
            </div>
          )}
          {statusError && (
            <div role="alert" className="bay-card-sm bg-[#FFE4E6] text-[#9F1239] p-3 text-xs font-bold">
              {statusError}
            </div>
          )}

          <div className="settings-group" role="region" aria-label="Aparência e exibição">
            <h2 className="settings-group-title">Aparência e exibição</h2>
            <Appearance />
            <MonitoringPanel />
            <section className="space-y-2.5 pt-2" aria-label="Avatar Operação Big Hero">
              <h3 className="font-display font-bold text-sm">Avatar Operação Big Hero (7 skins)</h3>
              <div className="grid grid-cols-2 gap-2">
                {BAYMAX_AVATARS.map((av) => {
                  const selected = selectedAvatarId === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      aria-pressed={selected}
                      data-selected={selected || undefined}
                      onClick={() => setSelectedAvatar(av.id)}
                      className={`p-2 rounded-xl flex items-center gap-2 text-left min-h-[54px] relative ${
                        selected ? 'option-selected' : 'bg-[var(--surface)] text-[var(--ink)]'
                      }`}
                    >
                      {selected && <span className="selection-cue" aria-hidden="true" />}
                      <BayGymAvatarBadge avatarId={av.id} size={36} className="shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight truncate">{av.name}</p>
                        <p className="text-xs opacity-80 truncate">{av.tagline}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="settings-group" role="region" aria-label="Perfil e rotina de treino">
            <h2 className="settings-group-title flex items-center gap-1.5">
              <User className="w-4 h-4 text-[var(--brand)]" aria-hidden="true" />
              Perfil e rotina de treino
            </h2>
            <section className="space-y-3" aria-label="Perfil e disponibilidade">
              <div className="space-y-1">
                <label htmlFor="settings-goal" className="text-xs font-bold block">
                  Objetivo Principal
                </label>
                <input
                  id="settings-goal"
                  type="text"
                  value={objetivo}
                  onChange={(e) => setObjetivo(e.target.value)}
                  className="bay-input text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold">Dias disponíveis na semana</p>
                <div data-multiple className="grid grid-cols-7 gap-1">
                  {DAYS_OF_WEEK.map((day) => {
                    const active = selectedDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={active}
                        data-selected={active || undefined}
                        onClick={() => toggleDay(day)}
                        className={`min-h-[44px] rounded-lg border-2 text-xs font-bold ${
                          active
                            ? 'option-selected text-white'
                            : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink)]'
                        }`}
                      >
                        {DAY_LABELS[day]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-day duration */}
              <div className="grid grid-cols-2 gap-2">
                {selectedDays.map((day) => (
                  <div key={day} className="space-y-0.5">
                    <label htmlFor={`dur-${day}`} className="text-xs font-bold block">
                      {DAY_LABELS[day]} (min)
                    </label>
                    <input
                      id={`dur-${day}`}
                      type="number"
                      min={20}
                      max={180}
                      value={durationPerDay[day]}
                      onChange={(e) =>
                        setDurationPerDay((prev) => ({
                          ...prev,
                          [day]: Number(e.target.value),
                        }))
                      }
                      className="bay-input text-xs font-mono-num min-h-[44px]"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <label htmlFor="settings-limitations" className="text-xs font-bold block">
                  Limitações / Restrições (separadas por vírgula)
                </label>
                <input
                  id="settings-limitations"
                  type="text"
                  value={restricoes}
                  onChange={(e) => setRestricoes(e.target.value)}
                  placeholder="Ex: ombro direito sensível, lombar"
                  className="bay-input text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="settings-review-days" className="text-xs font-bold block">
                    Intervalo entre revisões em dias (opcional)
                  </label>
                  <input
                    id="settings-review-days"
                    type="number"
                    min={7}
                    placeholder="Sem agendamento"
                    value={intervaloRevisao}
                    onChange={(e) => setIntervaloRevisao(e.target.value)}
                    className="bay-input text-sm font-mono-num"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="settings-creatine-date" className="text-xs font-bold block">
                    Início da Creatina
                  </label>
                  <input
                    id="settings-creatine-date"
                    type="date"
                    value={creatineStartDate}
                    onChange={(e) => setCreatineStartDate(e.target.value)}
                    className="bay-input text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSaveProfileOnly()}
                  className="bay-btn bay-btn-soft w-full text-xs"
                >
                  <Check className="w-4 h-4" />
                  Salvar Alterações
                </button>

                <button
                  type="button"
                  disabled={replanning}
                  onClick={() => void handleSaveAndReplan()}
                  className="bay-btn bay-btn-primary w-full text-xs"
                >
                  <Sparkles className="w-4 h-4" />
                  {replanning
                    ? 'Replanejando com o assistente...'
                    : 'Salvar e Replanejar Agora com o Agente'}
                </button>
              </div>
            </section>
          </div>

          {isAndroidNative && (
            <div className="settings-group" role="region" aria-label="Alarmes Android">
              <h2 className="settings-group-title">Alarmes exatos de descanso</h2>
              <section className="bay-card p-4 space-y-2 text-sm">
                <p>
                  {exactAlarmStatus === 'granted'
                    ? 'Ativo: o aviso de descanso dispara no segundo exato mesmo com a tela apagada.'
                    : 'Ative os alarmes exatos no Android para evitar atrasos no aviso de descanso durante o treino.'}
                </p>
                <button
                  type="button"
                  onClick={() => void openExactAlarmSettings().then(() => getExactAlarmStatus()).then(setExactAlarmStatus)}
                  className="bay-btn bay-btn-soft w-full text-xs"
                >
                  Configurar no Android
                </button>
              </section>
            </div>
          )}

          <div className="settings-group" role="region" aria-label="Conta e assistente">
            <h2 className="settings-group-title">Conta e assistente</h2>
            <AccountSwitcher />
            <AiConnection />
          </div>

          <div className="settings-group" role="region" aria-label="Backup e versão">
            <h2 className="settings-group-title">Backup e versão</h2>
            <BackupPanel id="settings-backup-import" />
            <details className="text-sm">
              <summary>GymBay {releases[0].version} · O que mudou</summary>
              {releases.map((r) => (
                <p className="mt-3" key={r.code}>
                  <strong>{r.version}</strong> · {r.description}
                </p>
              ))}
            </details>
          </div>
        </div>
      )}
    </dialog>
  );
};
