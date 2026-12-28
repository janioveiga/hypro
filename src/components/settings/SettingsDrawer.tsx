import { motionMs } from '@/components/movement';
import {Expand} from '@/components/Expand';
import {Appearance} from '@/components/Appearance';
import {Choice} from '@/components/Choice';
import { AccountSwitcher } from '@/components/accounts/AccountSwitcher';
import React, { useEffect, useRef, useState } from 'react';
import { saveJsonFile } from '@/core/storage/saveJsonFile';
import {
  Check,
  Cpu,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  BAYMAX_AVATARS,
  BayGymAvatarBadge,
} from '@/components/avatar/BayGymAvatars';
import {
  FAST_MODEL_OPTIONS,
  PROTOCOL_MODEL_OPTIONS,
} from '@/core/ai/geminiClient';
import { DAYS_OF_WEEK, type DayOfWeek, type DurationPerDayMap } from '@/core/types/protocol';
import { useBayGymStore } from '@/state/useBayGymStore';
import { previewBackupImport, type BackupImportSummary } from '@/core/storage/backupService';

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
    todayIso,
    settingsOpen,
    hasGeminiKey,
    selectedAvatarId,
    userProfile,
    setSettingsOpen,
    setSelectedAvatar,
    testApiKey,
    saveApiKey,
    clearApiKey,
    updateUserProfile,
    generateProfileReplanProposal,
    exportBackup,
    importBackup,
  } = useBayGymStore();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  // API Key state
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile & Model state
  const [protocolModel, setProtocolModel] = useState<string>(
    userProfile?.modelo_agente_protocolo ?? PROTOCOL_MODEL_OPTIONS[0]
  );
  const [fastModel, setFastModel] = useState<string>(
    userProfile?.modelo_assistente_rapido ?? FAST_MODEL_OPTIONS[0]
  );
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
    String(userProfile?.intervalo_revisao_dias ?? 20)
  );
  const [creatineStartDate, setCreatineStartDate] = useState<string>(
    userProfile?.data_inicio_creatina ?? ''
  );

  const [replanning, setReplanning] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<{
    raw: string;
    name: string;
    summary: BackupImportSummary;
  } | null>(null);
  const [importingBackup, setImportingBackup] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (settingsOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', 'true');
        }
      }
    } else if (dialog.open) {
      if(dialog.animate && motionMs() > 0){
        const exit=dialog.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(16px)'}],{duration:motionMs(),easing:'cubic-bezier(.23,.82,.27,1)'})
        exit.onfinish=()=>dialog.close()
        return ()=>exit.cancel()
      }
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [settingsOpen]);

  useEffect(() => {
    if (!userProfile) return;
    setProtocolModel(userProfile.modelo_agente_protocolo);
    setFastModel(userProfile.modelo_assistente_rapido);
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
    setIntervaloRevisao(String(userProfile.intervalo_revisao_dias || 20));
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
      intervalo_revisao_dias: Math.max(7, Math.min(60, Number(intervaloRevisao) || 20)),
      data_inicio_creatina: creatineStartDate.trim() || null,
      modelo_agente_protocolo: protocolModel,
      modelo_assistente_rapido: fastModel,
    };
  };

  const handleSaveApiKey = async () => {
    if (!apiKeyInput.trim()) return;
    await saveApiKey(apiKeyInput.trim());
    setApiKeyInput('');
    setKeyFeedback({ ok: true, text: 'Chave Gemini salva com segurança no dispositivo!' });
  };

  const handleTestApiKey = async () => {
    if (!apiKeyInput.trim()) {
      setKeyFeedback({ ok: false, text: 'Digite uma chave Gemini para testar.' });
      return;
    }
    setTestingKey(true);
    setKeyFeedback(null);
    const res = await testApiKey(apiKeyInput.trim());
    setTestingKey(false);
    setKeyFeedback({
      ok: res.ok,
      text: res.ok ? 'Conexão com Gemini validada!' : res.error ?? 'Falha na validação.',
    });
  };

  const handleClearApiKey = async () => {
    await clearApiKey();
    setApiKeyInput('');
    setKeyFeedback({ ok: true, text: 'Chave Gemini removida do dispositivo.' });
  };

  const handleSaveProfileOnly = async () => {
    setStatusError(null);
    const patch = buildUpdatedProfilePatch();
    await updateUserProfile(patch);
    setStatusFeedback('Alterações salvas localmente! Valem na próxima revisão.');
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
      setStatusError(err instanceof Error ? err.message : 'Falha ao replanejar com Gemini.');
    } finally {
      setReplanning(false);
    }
  };

  const handleExportBackup = async () => {
    setStatusError(null);
    try {
      const jsonStr = await exportBackup();
      const fileName = `baygym-backup-${todayIso}.json`;

      await saveJsonFile(fileName, jsonStr);

      setStatusFeedback(`Backup ${fileName} exportado (sua chave de acesso nunca é exportada).`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro ao exportar backup JSON.');
    }
  };

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusError(null);
    setStatusFeedback(null);
    setPendingBackup(null);
    try {
      const raw = await file.text();
      const summary = previewBackupImport(raw);
      if (dialogRef.current?.open) setPendingBackup({ raw, name: file.name, summary });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Arquivo de backup inválido.');
    }
  };

  const handleConfirmBackup = async () => {
    if (!pendingBackup || importingBackup) return;
    setImportingBackup(true);
    setStatusError(null);
    try {
      const summary = await importBackup(pendingBackup.raw);
      setPendingBackup(null);
      setStatusFeedback(
        `Backup restaurado: ${summary.planVersionsCount} versão(ões), ${summary.workoutsCount} treino(s)!`
      );
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro ao restaurar backup.');
    } finally {
      setImportingBackup(false);
    }
  };

  return (
    <dialog
      onCancel={event=>{event.preventDefault();setSettingsOpen(false)}}
      ref={dialogRef}
      aria-labelledby="settings-drawer-title"
      onClose={() => {
        setPendingBackup(null);
        setSettingsOpen(false);
      }}
      className="p-0"
    >
      {(
        <div className="preferences p-4 space-y-5 max-h-[88dvh] overflow-y-auto">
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

          <Appearance/><AccountSwitcher/>
          <section className="space-y-2.5" aria-label="Chave do Gemini">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-sm flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#E63946]" />
                Chave do Gemini
              </h2>
              <span
                className={`bay-pill text-[10px] ${
                  hasGeminiKey ? 'bg-[#D1FAE5] text-[#064E3B]' : 'bg-[#EEF1F8] text-[#525866]'
                }`}
              >
                {hasGeminiKey ? 'Configurada ✓' : 'Não configurada'}
              </span>
            </div>

            <div className="relative">
              <label htmlFor="settings-gemini-key" className="visually-hidden">
                Nova chave do Gemini
              </label>
              <input
                id="settings-gemini-key"
                type={showApiKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={hasGeminiKey ? '•••••••••••••••• (digite para substituir)' : 'AIza...'}
                className="bay-input text-sm pr-12"
              />
              <button
                type="button"
                aria-label={showApiKey ? 'Ocultar chave de acesso' : 'Mostrar chave de acesso'}
                onClick={() => setShowApiKey((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center bg-transparent border-0 cursor-pointer"
              >
                {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={!apiKeyInput.trim()}
                onClick={() => void handleSaveApiKey()}
                className="bay-btn bay-btn-primary text-xs px-2"
              >
                <Save className="w-3.5 h-3.5" />
                Salvar
              </button>
              <button
                type="button"
                disabled={testingKey || !apiKeyInput.trim()}
                onClick={() => void handleTestApiKey()}
                className="bay-btn bay-btn-soft text-xs px-2"
              >
                {testingKey ? '...' : 'Testar'}
              </button>
              <button
                type="button"
                disabled={!hasGeminiKey}
                onClick={() => void handleClearApiKey()}
                className="bay-btn bay-btn-soft text-xs px-2 text-[#E63946]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar
              </button>
            </div>

            {keyFeedback && (
              <p
                className={`text-xs font-bold ${
                  keyFeedback.ok ? 'text-[#059669]' : 'text-[#E63946]'
                }`}
              >
                {keyFeedback.text}
              </p>
            )}
          </section>

          {/* 2. Gemini Models */}
          <section className="space-y-2.5 border-t border-[#111318]/15 pt-4" aria-label="Modelos Gemini">
            <h2 className="font-display font-bold text-sm flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-[#6366F1]" />
              Modelos Gemini
            </h2>
            <div className="grid grid-cols-1 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="settings-protocol-model" className="text-xs font-bold block">
                  Agente de Protocolo & Revisão
                </label>
                <Choice
                  id="settings-protocol-model"
                  value={protocolModel}
                  onChange={(e) => setProtocolModel(e.target.value)}
                  className="bay-input text-sm"
                >
                  {PROTOCOL_MODEL_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Choice>
              </div>
              <div className="space-y-1">
                <label htmlFor="settings-fast-model" className="text-xs font-bold block">
                  Visão de Macros & Dicas do Avatar
                </label>
                <Choice
                  id="settings-fast-model"
                  value={fastModel}
                  onChange={(e) => setFastModel(e.target.value)}
                  className="bay-input text-sm"
                >
                  {FAST_MODEL_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Choice>
              </div>
            </div>
          </section>

          {/* 3. Avatar Operação Big Hero Picker */}
          <section className="space-y-2.5 border-t border-[#111318]/15 pt-4" aria-label="Avatar Operação Big Hero">
            <h2 className="font-display font-bold text-sm">Avatar Operação Big Hero (7 skins)</h2>
            <div className="grid grid-cols-2 gap-2">
              {BAYMAX_AVATARS.map((av) => {
                const selected = selectedAvatarId === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedAvatar(av.id)}
                    className={`p-2 rounded-xl border-2 border-[#111318] flex items-center gap-2 text-left min-h-[54px] ${
                      selected
                        ? 'bg-[#FFE4E6] shadow-[0_3px_0_#111318]'
                        : 'bg-white'
                    }`}
                  >
                    <BayGymAvatarBadge avatarId={av.id} size={36} className="shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold leading-tight truncate">{av.name}</p>
                      <p className="text-[10px] text-[#525866] truncate">{av.tagline}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Profile, Availability & Review Interval */}
          <section className="space-y-3 border-t border-[#111318]/15 pt-4" aria-label="Perfil e disponibilidade">
            <h2 className="font-display font-bold text-sm flex items-center gap-1.5">
              <User className="w-4 h-4 text-[#10B981]" />
              Perfil, Disponibilidade & Revisão
            </h2>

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
              <div className="grid grid-cols-7 gap-1">
                {DAYS_OF_WEEK.map((day) => {
                  const active = selectedDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDay(day)}
                      className={`min-h-[40px] rounded-lg border-2 border-[#111318] text-[11px] font-bold ${
                        active ? 'bg-[#E63946] text-white' : 'bg-white text-[#111318]'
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
                  <label htmlFor={`dur-${day}`} className="text-[11px] font-bold block">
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
                    className="bay-input text-xs font-mono-num min-h-[40px]"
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
                  Intervalo revisão (dias)
                </label>
                <input
                  id="settings-review-days"
                  type="number"
                  min={7}
                  max={60}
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
                  ? 'Replanejando com Gemini...'
                  : 'Salvar e Replanejar Agora com o Agente'}
              </button>
            </div>
          </section>

          {/* 5. 100% Local Backup Export / Import */}
          <section className="space-y-2.5 border-t border-[#111318]/15 pt-4" aria-label="Backup local JSON">
            <h2 className="font-display font-bold text-sm flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0EA5E9]" />
              Cópia de segurança
            </h2>
            <p className="text-[11px] text-[#525866]">
              Seus treinos, planos e histórico ficam apenas neste aparelho. Sua chave do Gemini{' '}
              <strong>NUNCA</strong> é incluída no arquivo exportado.
            </p>

            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportBackupFile}
              className="visually-hidden"
              id="settings-backup-import"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleExportBackup()}
                className="bay-btn bay-btn-soft text-xs"
              >
                <Download className="w-4 h-4" />
                Exportar cópia
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                disabled={importingBackup}
                className="bay-btn bay-btn-ink text-xs"
              >
                <Upload className="w-4 h-4" />
                Importar cópia
              </button>
            </div>

            <Expand>{pendingBackup && (
              <div className="space-y-2 rounded-lg border border-[#111318]/15 p-3">
                <p role="status" className="text-sm">
                  O arquivo {pendingBackup.name} contém {pendingBackup.summary.planVersionsCount} versão(ões) do plano,{' '}
                  {pendingBackup.summary.workoutsCount} treino(s) e registros de {pendingBackup.summary.daysCount} dia(s).
                  Restaurar o backup substituirá os dados locais.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="bay-btn bay-btn-primary text-xs"
                    onClick={() => void handleConfirmBackup()}
                    disabled={importingBackup}
                  >
                    {importingBackup ? 'Restaurando…' : 'Confirmar restauração'}
                  </button>
                  <button
                    type="button"
                    className="bay-btn bay-btn-soft text-xs"
                    onClick={() => setPendingBackup(null)}
                    disabled={importingBackup}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}</Expand>
          </section>
        </div>
      )}
    </dialog>
  );
};
