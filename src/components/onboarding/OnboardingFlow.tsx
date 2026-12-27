import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileUp,
  KeyRound,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Baymax3DCompanion } from '@/components/avatar/Baymax3DCompanion';
import {
  DAYS_OF_WEEK,
  type BiologicalSex,
  type DayOfWeek,
  type DurationPerDayMap,
  type ExperienceLevel,
} from '@/core/types/protocol';
import {
  getTodayIsoLocal,
  useBayGymStore,
  type OnboardingProfileInput,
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

const EXPERIENCE_OPTIONS: Array<{ value: ExperienceLevel; label: string; desc: string }> = [
  { value: 'iniciante', label: 'Iniciante', desc: 'Menos de 1 ano contínuo' },
  { value: 'destreinado_retorno', label: 'Retornando', desc: 'Já treinou, voltando agora' },
  { value: 'intermediario', label: 'Intermediário', desc: '1 a 3+ anos consistente' },
  { value: 'avancado', label: 'Avançado', desc: 'Alta maturidade técnica' },
];

export const OnboardingFlow: React.FC = () => {
  const {
    testApiKey,
    completeOnboardingWithDemo,
    completeOnboardingWithGemini,
    importPlanJsonOrBackup,
  } = useBayGymStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mode, setMode] = useState<'gemini' | 'demo'>('demo');

  // Step 1: API key & import
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 2: Full Anamnesis
  const [nome, setNome] = useState('');
  const [idade, setIdade] = useState('28');
  const [sexo, setSexo] = useState<BiologicalSex>('masculino');
  const [alturaCm, setAlturaCm] = useState('176');
  const [pesoKg, setPesoKg] = useState('');
  const [bfPct, setBfPct] = useState('');
  const [objetivo, setObjetivo] = useState('Hipertrofia muscular sustentável');
  const [metaDescricao, setMetaDescricao] = useState('Ganhar 4 kg de massa magra com técnica limpa');
  const [metaValor, setMetaValor] = useState('4');
  const [metaUnidade, setMetaUnidade] = useState('kg');
  const [metaPrazoSemanas, setMetaPrazoSemanas] = useState('24');
  const [experiencia, setExperiencia] = useState<ExperienceLevel>('intermediario');
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>([
    'segunda',
    'terca',
    'quarta',
    'quinta',
    'sexta',
  ]);
  const [durationPerDay, setDurationPerDay] = useState<Record<DayOfWeek, number>>({
    segunda: 60,
    terca: 60,
    quarta: 60,
    quinta: 60,
    sexta: 60,
    sabado: 45,
    domingo: 45,
  });
  const [janelaHorario, setJanelaHorario] = useState('07:00 - 08:30');
  const [equipamentos, setEquipamentos] = useState('Academia completa (barras, halteres, máquinas e cabos)');
  const [restricoes, setRestricoes] = useState('');
  const [usaCreatina, setUsaCreatina] = useState(true);
  const [dataInicioCreatina, setDataInicioCreatina] = useState(getTodayIsoLocal());
  const [intervaloRevisao, setIntervaloRevisao] = useState('20');

  // Step 3: Generation progress
  const [genError, setGenError] = useState<string | null>(null);
  const [genStage, setGenStage] = useState('Calibrando sensores biomecânicos...');

  const handleTestKey = async () => {
    setTestingKey(true);
    setKeyStatus(null);
    const res = await testApiKey(apiKey);
    setTestingKey(false);
    setKeyStatus({
      ok: res.ok,
      msg: res.ok ? 'Chave Gemini validada com sucesso!' : res.error ?? 'Falha ao validar a chave.',
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportFeedback(null);
    try {
      const text = await file.text();
      const res = await importPlanJsonOrBackup(text);
      setImportFeedback(res.summary);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Arquivo JSON inválido.');
    } finally {
      e.target.value = '';
    }
  };

  const toggleDay = (day: DayOfWeek) => {
    setSelectedDays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev; // keep at least 1 day
        return prev.filter((d) => d !== day);
      }
      return DAYS_OF_WEEK.filter((d) => prev.includes(d) || d === day);
    });
  };

  const buildProfileInput = (): OnboardingProfileInput => {
    const durMap: DurationPerDayMap = {};
    const activeDurations: number[] = [];
    for (const day of DAYS_OF_WEEK) {
      if (selectedDays.includes(day)) {
        const val = Math.max(20, Math.min(180, Number(durationPerDay[day]) || 60));
        durMap[day] = val;
        activeDurations.push(val);
      } else {
        durMap[day] = null;
      }
    }

    const minDur = activeDurations.length > 0 ? Math.min(...activeDurations) : 45;
    const maxDur = activeDurations.length > 0 ? Math.max(...activeDurations) : 60;

    return {
      nome: nome.trim() || 'Atleta BayGym',
      idade: Math.max(14, Math.min(99, Number(idade) || 28)),
      sexo,
      altura_cm: alturaCm.trim() ? Number(alturaCm) : null,
      peso_inicial_kg: pesoKg.trim() ? Number(pesoKg) : null,
      gordura_corporal_estimada_pct: bfPct.trim() ? Number(bfPct) : null,
      objetivo_principal: objetivo.trim() || 'Hipertrofia muscular',
      meta_objetivo: metaDescricao.trim()
        ? {
            descricao: metaDescricao.trim(),
            valor_alvo: metaValor.trim() ? Number(metaValor) : null,
            unidade: metaUnidade.trim() || null,
            prazo_semanas: metaPrazoSemanas.trim() ? Number(metaPrazoSemanas) : null,
            data_alvo: null,
          }
        : null,
      nivel_experiencia: experiencia,
      disponibilidade_dias_semana_lista: selectedDays,
      duracao_sessao_min: { min: minDur, max: maxDur },
      duracao_por_dia_min: durMap,
      janela_horario_preferencial: janelaHorario.trim() || null,
      equipamentos: equipamentos.trim() || 'Academia completa',
      restricoes_movimento: restricoes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      preferencias_rotina: '',
      intervalo_revisao_dias: Math.max(7, Math.min(60, Number(intervaloRevisao) || 20)),
      usa_creatina: usaCreatina,
      data_inicio_creatina: usaCreatina ? dataInicioCreatina || getTodayIsoLocal() : null,
    };
  };

  const handleAnamnesisSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep(3);
    setGenError(null);
    const profileInput = buildProfileInput();

    try {
      if (mode === 'gemini' && apiKey.trim()) {
        setGenStage('Consultando Agente Científico Gemini e validando schema v1.1.0...');
        await completeOnboardingWithGemini(profileInput, apiKey.trim());
      } else {
        setGenStage('Montando protocolo modelo PPLUL 5x v1.1.0 com catálogo canônico...');
        await completeOnboardingWithDemo(profileInput);
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Erro ao gerar protocolo.');
    }
  };

  const handleQuickDemoStart = async () => {
    setMode('demo');
    setStep(3);
    setGenError(null);
    setGenStage('Inicializando BayGym offline com protocolo modelo v1.1.0...');
    try {
      await completeOnboardingWithDemo(buildProfileInput());
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Falha ao iniciar protocolo modelo.');
    }
  };

  return (
    <div className="min-h-dvh max-w-[460px] mx-auto px-4 py-6 flex flex-col justify-between">
      {/* Progress Header */}
      <nav aria-label="Progresso do cadastro" className="mb-5">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#E63946] text-white font-display font-bold border-2 border-[#111318] shadow-[0_2px_0_#111318]">
              B
            </span>
            <span className="font-display font-bold text-lg tracking-tight">BayGym</span>
          </div>
          <span className="bay-pill bg-white text-[#111318]">Passo {step} de 3</span>
        </div>

        <ol className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((n) => (
            <li
              key={n}
              aria-current={step === n ? 'step' : undefined}
              className={`h-2.5 rounded-full border-2 border-[#111318] transition-colors ${
                step >= n ? 'bg-[#E63946]' : 'bg-white'
              }`}
            />
          ))}
        </ol>
      </nav>

      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.section
            key="step-1"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="space-y-4 flex-1"
          >
            <div className="bay-card p-5 text-center relative overflow-hidden">
              <div className="inline-flex items-center gap-1.5 bay-pill bg-[#FFE4E6] text-[#111318] mb-2">
                <Sparkles className="w-3.5 h-3.5 text-[#E63946]" />
                Operação Big Hero · 100% Local-First
              </div>

              <Baymax3DCompanion level={1} mood="neutro" themeMode="turbo" />

              <h1 className="text-2xl font-display font-bold mt-2 leading-tight">
                Olá, eu sou o Baymax!
              </h1>
              <p className="text-sm text-[#525866] mt-1.5 leading-relaxed">
                Seu companheiro científico de hipertrofia em malha fechada. Seus dados ficam 100% no
                seu aparelho.
              </p>
            </div>

            {/* Option A: Gemini API Key (BYOK) */}
            <div className="bay-card p-4 space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#E63946]" />
                <h2 className="font-display font-bold text-base">Conectar sua Gemini API Key</h2>
              </div>
              <p className="text-xs text-[#525866]">
                Opcional agora. Armazenada isoladamente e nunca incluída em backups.
              </p>

              <div className="space-y-1.5">
                <label htmlFor="onboarding-gemini-key" className="block text-xs font-bold">
                  Chave da API Gemini (AI Studio)
                </label>
                <div className="flex gap-2">
                  <input
                    id="onboarding-gemini-key"
                    name="gemini_api_key"
                    type={showKey ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      setKeyStatus(null);
                    }}
                    placeholder="AIzaSy..."
                    className="bay-input flex-1"
                  />
                  <button
                    type="button"
                    className="bay-btn bay-btn-soft px-3"
                    aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
                    aria-pressed={showKey}
                    onClick={() => setShowKey((s) => !s)}
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!apiKey.trim() || testingKey}
                  onClick={handleTestKey}
                  className="bay-btn bay-btn-soft flex-1 text-sm"
                >
                  {testingKey ? 'Testando...' : 'Testar Chave'}
                </button>
                <button
                  type="button"
                  disabled={!apiKey.trim()}
                  onClick={() => {
                    setMode('gemini');
                    setStep(2);
                  }}
                  className="bay-btn bay-btn-primary flex-1 text-sm"
                >
                  Continuar IA
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {keyStatus && (
                <p
                  role="status"
                  className={`text-xs font-semibold px-3 py-2 rounded-xl border-2 border-[#111318] ${
                    keyStatus.ok ? 'bg-[#D1FAE5] text-[#064E3B]' : 'bg-[#FFE4E6] text-[#9F1239]'
                  }`}
                >
                  {keyStatus.msg}
                </p>
              )}
            </div>

            {/* Option B: Offline Demo Quick-Start or Anamnesis */}
            <div className="bay-card p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-sm">Começar sem API Key</h2>
                  <p className="text-xs text-[#525866]">
                    Explore agora com protocolo PPLUL 5x v1.1.0 + modelos 3D offline.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={handleQuickDemoStart}
                  className="bay-btn bay-btn-ink w-full text-sm"
                >
                  <Zap className="w-4 h-4 text-[#FACC15]" />
                  Explorar com Protocolo Modelo (Offline)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('demo');
                    setStep(2);
                  }}
                  className="bay-btn bay-btn-soft w-full text-sm"
                >
                  Personalizar Anamnese (Offline)
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Option C: Import JSON / Backup */}
            <div className="bay-card-sm p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold">Já tem um protocolo ou backup?</p>
                <p className="text-[11px] text-[#525866]">
                  Importe `plano_ativo.json` (v1.0 ou v1.1) ou backup completo.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="visually-hidden"
                aria-label="Selecionar arquivo JSON para importar"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="bay-btn bay-btn-soft text-xs shrink-0"
              >
                <FileUp className="w-4 h-4" />
                Importar
              </button>
            </div>

            {importFeedback && (
              <p role="status" className="text-xs font-bold text-[#064E3B] bg-[#D1FAE5] p-3 rounded-xl border-2 border-[#111318]">
                {importFeedback}
              </p>
            )}
            {importError && (
              <p role="alert" className="text-xs font-bold text-[#9F1239] bg-[#FFE4E6] p-3 rounded-xl border-2 border-[#111318]">
                {importError}
              </p>
            )}
          </motion.section>
        )}

        {step === 2 && (
          <motion.section
            key="step-2"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="flex-1"
          >
            <form onSubmit={handleAnamnesisSubmit} className="space-y-4 pb-6" aria-labelledby="anamnesis-heading">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="bay-btn bay-btn-soft text-xs px-3"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar
                </button>
                <span className="bay-pill bg-[#FFE4E6] text-[#111318]">
                  {mode === 'gemini' ? 'Modo Gemini IA' : 'Modo Modelo Offline'}
                </span>
              </div>

              <div className="bay-card p-4 space-y-3.5">
                <h1 id="anamnesis-heading" className="text-xl font-display font-bold">
                  Anamnese BayGym
                </h1>

                <div className="space-y-1">
                  <label htmlFor="an-nome" className="block text-xs font-bold">
                    Nome <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="an-nome"
                    name="nome"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex.: Hiro"
                    className="bay-input"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="an-idade" className="block text-xs font-bold">
                      Idade *
                    </label>
                    <input
                      id="an-idade"
                      name="idade"
                      type="number"
                      min={14}
                      max={99}
                      required
                      value={idade}
                      onChange={(e) => setIdade(e.target.value)}
                      className="bay-input"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="an-sexo" className="block text-xs font-bold">
                      Sexo
                    </label>
                    <select
                      id="an-sexo"
                      name="sexo"
                      value={sexo}
                      onChange={(e) => setSexo(e.target.value as BiologicalSex)}
                      className="bay-input"
                    >
                      <option value="masculino">Masculino</option>
                      <option value="feminino">Feminino</option>
                      <option value="outro">Outro</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="an-altura" className="block text-xs font-bold">
                      Altura (cm)
                    </label>
                    <input
                      id="an-altura"
                      name="altura_cm"
                      type="number"
                      min={120}
                      max={230}
                      value={alturaCm}
                      onChange={(e) => setAlturaCm(e.target.value)}
                      className="bay-input"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="an-peso" className="block text-xs font-bold">
                      Peso (kg) <span className="font-normal text-[#525866]">(opcional)</span>
                    </label>
                    <input
                      id="an-peso"
                      name="peso_kg"
                      type="number"
                      step="0.1"
                      value={pesoKg}
                      onChange={(e) => setPesoKg(e.target.value)}
                      placeholder="Ex.: 78.0"
                      className="bay-input"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="an-bf" className="block text-xs font-bold">
                      % Gordura <span className="font-normal text-[#525866]">(opcional)</span>
                    </label>
                    <input
                      id="an-bf"
                      name="bf_pct"
                      type="number"
                      step="0.5"
                      value={bfPct}
                      onChange={(e) => setBfPct(e.target.value)}
                      placeholder="Ex.: 16"
                      className="bay-input"
                    />
                  </div>
                </div>
              </div>

              {/* Objetivo & Meta */}
              <div className="bay-card p-4 space-y-3">
                <h2 className="font-display font-bold text-base">Objetivo e Prazo</h2>
                <div className="space-y-1">
                  <label htmlFor="an-obj" className="block text-xs font-bold">
                    Objetivo Principal *
                  </label>
                  <input
                    id="an-obj"
                    name="objetivo"
                    required
                    value={objetivo}
                    onChange={(e) => setObjetivo(e.target.value)}
                    className="bay-input"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="an-meta-desc" className="block text-xs font-bold">
                    Meta Específica
                  </label>
                  <input
                    id="an-meta-desc"
                    name="meta_descricao"
                    value={metaDescricao}
                    onChange={(e) => setMetaDescricao(e.target.value)}
                    className="bay-input"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="an-meta-val" className="block text-xs font-bold">
                      Valor Alvo
                    </label>
                    <input
                      id="an-meta-val"
                      name="meta_valor"
                      type="number"
                      step="0.5"
                      value={metaValor}
                      onChange={(e) => setMetaValor(e.target.value)}
                      className="bay-input"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="an-meta-un" className="block text-xs font-bold">
                      Unidade
                    </label>
                    <input
                      id="an-meta-un"
                      name="meta_unidade"
                      value={metaUnidade}
                      onChange={(e) => setMetaUnidade(e.target.value)}
                      className="bay-input"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="an-meta-sem" className="block text-xs font-bold">
                      Prazo (sem)
                    </label>
                    <input
                      id="an-meta-sem"
                      name="meta_prazo"
                      type="number"
                      min={4}
                      value={metaPrazoSemanas}
                      onChange={(e) => setMetaPrazoSemanas(e.target.value)}
                      className="bay-input"
                    />
                  </div>
                </div>
              </div>

              {/* Experiência */}
              <fieldset className="bay-card p-4 space-y-2.5">
                <legend className="font-display font-bold text-base px-1">
                  Nível de Experiência
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {EXPERIENCE_OPTIONS.map((opt) => {
                    const checked = experiencia === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`cursor-pointer p-3 rounded-xl border-2 border-[#111318] transition-colors ${
                          checked ? 'bg-[#FFE4E6] shadow-[0_2px_0_#111318]' : 'bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="nivel_experiencia"
                          value={opt.value}
                          checked={checked}
                          onChange={() => setExperiencia(opt.value)}
                          className="visually-hidden"
                        />
                        <span className="block text-xs font-bold">{opt.label}</span>
                        <span className="block text-[11px] text-[#525866] mt-0.5">{opt.desc}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Grade Semanal Seg–Dom + Duração por Dia */}
              <fieldset className="bay-card p-4 space-y-3">
                <legend className="font-display font-bold text-base px-1">
                  Grade Semanal e Duração por Dia
                </legend>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAYS_OF_WEEK.map((day) => {
                    const active = selectedDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleDay(day)}
                        className={`min-h-[44px] rounded-xl border-2 border-[#111318] text-xs font-bold transition-all ${
                          active
                            ? 'bg-[#E63946] text-white shadow-[0_2px_0_#111318]'
                            : 'bg-white text-[#525866]'
                        }`}
                      >
                        {DAY_LABELS[day]}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2 pt-1">
                  {selectedDays.map((day) => (
                    <div key={day} className="flex items-center justify-between gap-3">
                      <label htmlFor={`dur-${day}`} className="text-xs font-bold w-16">
                        {DAY_LABELS[day]}:
                      </label>
                      <input
                        id={`dur-${day}`}
                        type="range"
                        min={25}
                        max={120}
                        step={5}
                        value={durationPerDay[day]}
                        onChange={(e) =>
                          setDurationPerDay((prev) => ({
                            ...prev,
                            [day]: Number(e.target.value),
                          }))
                        }
                        className="flex-1 accent-[#E63946]"
                      />
                      <span className="font-mono-num text-xs font-bold w-14 text-right">
                        {durationPerDay[day]} min
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1">
                  <label htmlFor="an-janela" className="block text-xs font-bold">
                    Janela de Horário Preferencial
                  </label>
                  <input
                    id="an-janela"
                    name="janela_horario"
                    value={janelaHorario}
                    onChange={(e) => setJanelaHorario(e.target.value)}
                    placeholder="Ex.: 07:00 - 08:30"
                    className="bay-input"
                  />
                </div>
              </fieldset>

              {/* Equipamentos, Limitações, Creatina & Revisão */}
              <div className="bay-card p-4 space-y-3">
                <h2 className="font-display font-bold text-base">
                  Estrutura, Saúde e Malha Fechada
                </h2>

                <div className="space-y-1">
                  <label htmlFor="an-equip" className="block text-xs font-bold">
                    Equipamentos Disponíveis
                  </label>
                  <input
                    id="an-equip"
                    name="equipamentos"
                    value={equipamentos}
                    onChange={(e) => setEquipamentos(e.target.value)}
                    className="bay-input"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="an-restr" className="block text-xs font-bold">
                    Limitações / Restrições (separadas por vírgula)
                  </label>
                  <input
                    id="an-restr"
                    name="restricoes"
                    value={restricoes}
                    onChange={(e) => setRestricoes(e.target.value)}
                    placeholder="Ex.: desconforto ombro direito em desenvolvimento atrás"
                    className="bay-input"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <input
                      id="an-creatina"
                      type="checkbox"
                      checked={usaCreatina}
                      onChange={(e) => setUsaCreatina(e.target.checked)}
                      className="w-5 h-5 accent-[#E63946]"
                    />
                    <label htmlFor="an-creatina" className="text-xs font-bold">
                      Uso Creatina Monohidratada
                    </label>
                  </div>
                  {usaCreatina && (
                    <input
                      aria-label="Data de início da creatina"
                      type="date"
                      value={dataInicioCreatina}
                      onChange={(e) => setDataInicioCreatina(e.target.value)}
                      className="bay-input w-auto text-xs"
                    />
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="an-revisao" className="block text-xs font-bold">
                    Intervalo de Revisão Científica (dias · padrão 20d)
                  </label>
                  <input
                    id="an-revisao"
                    name="intervalo_revisao"
                    type="number"
                    min={7}
                    max={60}
                    value={intervaloRevisao}
                    onChange={(e) => setIntervaloRevisao(e.target.value)}
                    className="bay-input"
                  />
                </div>
              </div>

              <button type="submit" className="bay-btn bay-btn-primary w-full text-base min-h-[52px]">
                <CheckCircle2 className="w-5 h-5" />
                {mode === 'gemini'
                  ? 'Gerar Protocolo v1 com Gemini'
                  : 'Instalar Protocolo v1 Offline'}
              </button>
            </form>
          </motion.section>
        )}

        {step === 3 && (
          <motion.section
            key="step-3"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bay-card p-6 text-center space-y-4 my-auto"
          >
            <Baymax3DCompanion level={2} mood={genError ? 'atencao' : 'calibracao'} />

            <h1 className="text-xl font-display font-bold">
              {genError ? 'Ops! Precisamos ajustar algo' : 'Preparando seu Protocolo v1'}
            </h1>
            <p className="text-sm text-[#525866]" role="status">
              {genError ?? genStage}
            </p>

            {!genError ? (
              <div className="h-3 w-full rounded-full border-2 border-[#111318] bg-[#EEF1F8] overflow-hidden">
                <motion.div
                  className="h-full bg-[#E63946]"
                  initial={{ width: '15%' }}
                  animate={{ width: ['20%', '88%', '65%', '95%'] }}
                  transition={{ duration: 2.2, repeat: Infinity }}
                />
              </div>
            ) : (
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="bay-btn bay-btn-soft flex-1 text-sm"
                >
                  Editar Dados
                </button>
                <button
                  type="button"
                  onClick={handleQuickDemoStart}
                  className="bay-btn bay-btn-primary flex-1 text-sm"
                >
                  Usar Modelo Offline
                </button>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
};
