import { MeasurementFields, parseMeasurement, type MeasurementDraft } from '../measurements/MeasurementFields';
import { measurementKeys, measurementValues } from '@/core/types/measurements';
import { InitialExport } from './InitialExport';
import {AiConnection} from '@/components/AiConnection';
import {Expand} from '@/components/Expand';
import {Choice} from '@/components/Choice';
import { useState, useEffect, lazy, Suspense } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  UserRound,
  CalendarDays,
  Target,
  SlidersHorizontal,
  Sparkles,
  Check,
} from 'lucide-react';
import { DAYS_OF_WEEK, type DayOfWeek, type MetaObjetivo } from '@/core/types/protocol';
import type { UserProfile } from '@/core/types/logs';
import { DEFAULT_FAST_MODEL, DEFAULT_PROTOCOL_MODEL } from '@/core/ai';
import { useShallow } from 'zustand/react/shallow';
import { useBayGymStore, getTodayIsoLocal } from '@/state/useBayGymStore';
import { AccountSwitcher, getActiveAccountName } from '@/components/accounts/AccountSwitcher';
import { Welcome } from './Welcome';

const PlanEditor = lazy(() =>
  import('../planner/PlanEditor').then((m) => ({ default: m.PlanEditor }))
);
const labels = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const GOALS = ['Hipertrofia muscular', 'Ganhar força', 'Melhorar o condicionamento', 'Reduzir gordura corporal', 'Treinar com regularidade'];
const DEADLINES = [4, 8, 12, 16, 24, 52];
const TIMES = ['Manhã', 'Tarde', 'Noite', 'Horário flexível'];
const GEAR = ['Academia completa', 'Halteres', 'Barra e anilhas', 'Máquinas', 'Elásticos', 'Peso corporal'];
const LIMITS = ['Ombro', 'Joelho', 'Lombar', 'Quadril', 'Punho', 'Tornozelo'];
const PREFERENCES = ['Treinos curtos', 'Treinar em casa', 'Treinar na academia'];
const FOOD = ['Vegetariana', 'Vegana', 'Intolerância à lactose', 'Horários irregulares'];
const SLEEP = ['Sono regular', 'Sono interrompido', 'Durmo pouco', 'Trabalho por turnos'];

function dateAfterWeeks(today: string, weeks: number) {
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + weeks * 7);
  return date.toISOString().slice(0, 10);
}

function ChoiceBoxes({ label, choices, value, onChange }: {
  label: string; choices: string[]; value: string; onChange: (value: string) => void;
}) {
  const entries = value.split(',').map((item) => item.trim()).filter(Boolean);
  const other = entries.filter((item) => !choices.includes(item)).join(', ');
  const [showOther, setShowOther] = useState(Boolean(other));
  const known = choices.filter((item) => entries.includes(item));
  return (
    <fieldset className="choice-boxes space-y-2">
      <legend className="font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((item) => (
          <label key={item} className="inline-flex flex-row items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
            <input type="checkbox" checked={known.includes(item)} onChange={(event) => {
              const next = event.target.checked ? [...known, item] : known.filter((entry) => entry !== item);
              onChange([...next, other].filter(Boolean).join(', '));
            }} />
            {item}
          </label>
        ))}
        <label className="inline-flex flex-row items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <input type="checkbox" checked={showOther} onChange={(event) => {
            setShowOther(event.target.checked);
            if (!event.target.checked) onChange(known.join(', '));
          }} /> Outro
        </label>
      </div>
      <Expand>{showOther && (
        <label className="block">Outro · {label}
          <input defaultValue={other} onChange={(event) => {
            onChange([...known, event.target.value].filter(Boolean).join(', '));
          }} />
        </label>
      )}</Expand>
    </fieldset>
  );
}

function splitPreferences(value: string) {
  const rows = value.split('\n');
  return {
    preferences: rows.filter((row) => !row.startsWith('Alimentação: ') && !row.startsWith('Sono: ')).join(', '),
    food: rows.find((row) => row.startsWith('Alimentação: '))?.slice('Alimentação: '.length) ?? '',
    sleep: rows.find((row) => row.startsWith('Sono: '))?.slice('Sono: '.length) ?? '',
  };
}

function fresh(): UserProfile {
  const now = new Date().toISOString();
  return {
    id: 'default',
    nome: getActiveAccountName(),
    idade: 0,
    sexo: 'outro',
    altura_cm: null,
    peso_inicial_kg: null,
    gordura_corporal_estimada_pct: null,
    objetivo_principal: 'Hipertrofia muscular',
    meta_objetivo: null,
    nivel_experiencia: 'iniciante',
    disponibilidade_dias_semana_lista: ['segunda', 'quarta', 'sexta'],
    duracao_sessao_min: { min: 60, max: 60 },
    duracao_por_dia_min: { segunda: 60, quarta: 60, sexta: 60 },
    janela_horario_preferencial: null,
    equipamentos: 'Academia completa',
    restricoes_movimento: [],
    preferencias_rotina: '',
    intervalo_revisao_dias: null,
    data_inicio_creatina: null,
    usa_creatina: false,
    modelo_agente_protocolo: DEFAULT_PROTOCOL_MODEL,
    modelo_assistente_rapido: DEFAULT_FAST_MODEL,
    created_at: now,
    updated_at: now,
    modo: 'manual',
  };
}
export function OnboardingFlow() {
  const store = useBayGymStore(
    useShallow((s) => ({
      activePlan: s.activePlan,
      completeOnboardingWithAi: s.completeOnboardingWithAi,
      completeOnboardingWithDemo: s.completeOnboardingWithDemo,
      generateProfileReplanProposal: s.generateProfileReplanProposal,
      hasAiKey: s.hasAiKey,
      saveApiKey: s.saveApiKey,
      saveCustomPlan: s.saveCustomPlan,
      setActiveTab: s.setActiveTab,
      userProfile: s.userProfile,
    }))
  );
  const current = store.activePlan;
  const [p, set] = useState<UserProfile>(() => store.userProfile ?? fresh());
  const [draft, setDraft] = useState<MeasurementDraft>(() => Object.fromEntries(
    measurementKeys.map(key => [key, String(p.medidas_iniciais?.[key] ?? '').replace('.', ',')])
  ));
  const preferences = splitPreferences(p.preferencias_rotina);
  const updatePreferences = (part: Partial<typeof preferences>) => {
    const next = { ...preferences, ...part };
    patch({ preferencias_rotina: [
      next.preferences, next.food && `Alimentação: ${next.food}`, next.sleep && `Sono: ${next.sleep}`,
    ].filter(Boolean).join('\n') });
  };
  const [limits, setLimits] = useState(p.restricoes_movimento.join(', '));
  const [step, go] = useState(current ? 1 : 0);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const patch = (part: Partial<UserProfile>) => set((old) => ({ ...old, ...part }));
  const meta = (m: MetaObjetivo) => patch({ meta_objetivo: { ...p.meta_objetivo, ...m } });
  const days = p.disponibilidade_dias_semana_lista;
  const changeDay = (day: DayOfWeek, n: number | null) => {
    const next = DAYS_OF_WEEK.filter((d) => (d === day ? n !== null : days.includes(d)));
    const map = { ...p.duracao_por_dia_min, [day]: n };
    const times = next.map((d) => map[d] ?? p.duracao_sessao_min.max);
    patch({
      disponibilidade_dias_semana_lista: next,
      duracao_por_dia_min: map,
      duracao_sessao_min: times.length
        ? { min: Math.min(...times), max: Math.max(...times) }
        : { min: 60, max: 60 },
    });
  };
  function jump(n: number) {
    go(n);
    fail('');
    document.documentElement.scrollTop = 0;
  }
  useEffect(() => {
    const onBack = (event: Event) => {
      if (step > (current ? 1 : 0)) {
        event.preventDefault();
        jump(step - 1);
      }
    };
    window.addEventListener('baygym:onboarding-back', onBack);
    return () => window.removeEventListener('baygym:onboarding-back', onBack);
  }, [step, current]);
  const profile = {
    ...p,
    nome: p.nome.trim() || 'Atleta GymBay',
    restricoes_movimento: limits
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    updated_at: new Date().toISOString(),
  };
  const assist = p.modo === 'assistente';
  async function run(action: () => Promise<void>) {
    setBusy(true);
    fail('');
    try {
      await action();
      document.documentElement.scrollTop = 0;
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }
  if (!step)
    return (
      <>
        <Welcome
          choose={(modo) => {
            patch({ modo });
            jump(1);
          }}
          demo={() =>
            run(() =>
              store.completeOnboardingWithDemo({
                ...fresh(),
                idade: 28,
                nome: getActiveAccountName() || 'Atleta GymBay',
                sexo: 'masculino',
                disponibilidade_dias_semana_lista: DAYS_OF_WEEK.slice(0, 5),
              })
            )
          }
        />
        {error && <p role="alert">{error}</p>}
      </>
    );
  if (step === 4)
    return (
      <main className="flow screen-in">
        <button className="back" onClick={() => jump(3)}>
          <ArrowLeft size={18} /> Voltar à anamnese
        </button>
        <Suspense fallback="Preparando o editor…">
          <PlanEditor
            profile={profile}
            plan={current}
            onSave={async (plan) => {
              if (assist && key.trim()) await store.saveApiKey(key.trim());
              await store.saveCustomPlan(profile, plan);
              document.documentElement.scrollTop = 0;
            }}
          />
        </Suspense>
      </main>
    );
  const sections = ['Perfil', 'Objetivos', 'Rotina'];
  return (
    <div className="flow">
      <header className="flex items-center justify-between">
        <button
          type="button"
          className="back"
          onClick={() => (step === 1 && current ? store.setActiveTab('treino') : jump(step - 1))}
        >
          <ArrowLeft size={18} /> Voltar
        </button>
        <strong>
          {current ? 'Meu perfil' : 'Anamnese'} · {step} de 3
        </strong>
      </header>
      <div className="steps">
        {sections.map((s, i) => (
          <button
            key={s}
            disabled={!current && i + 1 > step}
            aria-current={step === i + 1 ? 'step' : undefined}
            onClick={() => jump(i + 1)}
          >
            {[UserRound, Target, CalendarDays].map(
              (Icon, j) => j === i && <Icon key={j} size={17} />
            )}
            {s}
          </button>
        ))}
      </div>
      <form
        key={step}
        className="screen-in space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 1 && !current) {
            const values = measurementValues();
            for (const key of measurementKeys) {
              try {
                const text = draft[key]?.trim();
                if (text) values[key] = parseMeasurement(key, text);
              } catch (err) {
                const field = e.currentTarget.elements.namedItem(key);
                if (field instanceof HTMLInputElement) {
                  const panel = field.closest('details');
                  if (panel) panel.open = true;
                  field.focus();
                }
                fail((err as Error).message);
                return;
              }
            }
            patch({ medidas_iniciais: Object.values(values).some(v => v !== null)
              ? { date: p.medidas_iniciais?.date ?? getTodayIsoLocal(), ...values }
              : undefined });
          }
          if (step < 3) return jump(step + 1);
          if (profile.idade < 14 || profile.idade > 99 || !profile.objetivo_principal.trim()) {
            jump(profile.idade < 14 || profile.idade > 99 ? 1 : 2);
            fail('Preencha sua idade e seu objetivo.');
            return;
          }
          if (!days.length && assist && !current) {
            fail('Selecione ao menos um dia.');
            return;
          }
          if (assist && !current) {
            if (!key.trim()) {
              fail('Informe a chave de IA ou escolha o modo sem assistente.');
              return;
            }
            return void run(() => store.completeOnboardingWithAi(profile, key.trim()));
          }
          jump(4);
        }}
      >
        {step === 1 && (
          <>
            <h1>{current ? 'Seus dados' : 'Vamos conhecer você'}</h1>
            <section className="fields bay-card">
              <label>
                Nome
                <input
                  value={p.nome}
                  placeholder="Como quer ser chamado?"
                  onChange={(e) => patch({ nome: e.target.value })}
                />
              </label>
              <label>
                Idade em anos
                <input
                  required
                  type="number"
                  min={14}
                  max={99}
                  value={p.idade || ''}
                  onChange={(e) => patch({ idade: +e.target.value })}
                />
              </label>
              <label>
                Sexo
                <Choice
                  value={p.sexo}
                  onChange={(e) => patch({ sexo: e.target.value as UserProfile['sexo'] })}
                >
                  <option value="outro">Outro ou prefiro não informar</option>
                  <option value="feminino">Feminino</option>
                  <option value="masculino">Masculino</option>
                </Choice>
              </label>
              <label>
                Altura em centímetros
                <input
                  placeholder="Opcional"
                  type="number"
                  step="any"
                  min={80}
                  max={250}
                  value={p.altura_cm ?? ''}
                  onChange={(e) => patch({ altura_cm: e.target.value ? +e.target.value : null })}
                />
              </label>
              <label>
                Peso em quilogramas
                <input
                  placeholder="Opcional"
                  type="number"
                  step="any"
                  min={1}
                  max={600}
                  value={p.peso_inicial_kg ?? ''}
                  onChange={(e) =>
                    patch({ peso_inicial_kg: e.target.value ? +e.target.value : null })
                  }
                />
              </label>
              <label>
                Gordura corporal em porcentagem
                <input
                  placeholder="Opcional"
                  type="number"
                  min={1}
                  max={90}
                  step="any"
                  value={p.gordura_corporal_estimada_pct ?? ''}
                  onChange={(e) =>
                    patch({
                      gordura_corporal_estimada_pct: e.target.value ? +e.target.value : null,
                    })
                  }
                />
              </label>
            </section>
            {!current && (
              <details className="bay-card p-4 space-y-3">
                <summary className="font-bold">Medidas corporais (opcional)</summary>
                <p className="text-sm">Preencha só o que mediu. Os valores entram na anamnese e no histórico de medidas.</p>
                <MeasurementFields draft={draft} onChange={(key, value) =>
                  setDraft(old => ({ ...old, [key]: value }))} />
              </details>
            )}
            <div className="mode-toggle">
              {(['manual', 'assistente'] as const).map((m) => (
                <button
                  type="button"
                  key={m}
                  aria-pressed={(p.modo ?? 'manual') === m}
                  onClick={() => patch({ modo: m })}
                >
                  {m === 'manual' ? (
                    <>
                      <SlidersHorizontal size={17} />
                      Sem assistente
                    </>
                  ) : (
                    <>
                      <Sparkles size={17} />
                      Com assistente
                    </>
                  )}
                </button>
              ))}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h1>O que você quer alcançar?</h1>
            <section className="fields goal-fields bay-card">
              <label>
                <span>Objetivo principal</span>
                <Choice
                  aria-describedby="goal-help"
                  required
                  value={GOALS.includes(p.objetivo_principal) ? p.objetivo_principal : 'Outro'}
                  onChange={(e) => patch({ objetivo_principal: e.target.value === 'Outro' ? '' : e.target.value })}
                >
                  {GOALS.map((goal) => <option key={goal}>{goal}</option>)}
                  <option>Outro</option>
                </Choice>
              </label>
              <label>
                <span>Experiência</span>
                <Choice
                  value={p.nivel_experiencia}
                  onChange={(e) =>
                    patch({ nivel_experiencia: e.target.value as UserProfile['nivel_experiencia'] })
                  }
                >
                  {Object.entries({
                    iniciante: 'Iniciante',
                    destreinado_retorno: 'Retomando os treinos',
                    intermediario: 'Intermediário',
                    avancado: 'Avançado',
                  }).map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </Choice>
              </label>
              <small id="goal-help" className="goal-wide">Escolha o foco principal. Você pode registrar uma meta mais específica abaixo.</small>
              {!GOALS.includes(p.objetivo_principal) && (
                <label className="goal-wide"><span>Qual é seu objetivo?</span>
                  <input required value={p.objetivo_principal} onChange={(e) => patch({ objetivo_principal: e.target.value })} />
                </label>
              )}
              <label>
                <span>Minha meta</span>
                <Choice value={p.meta_objetivo?.descricao??''} onChange={e=>meta({descricao:e.target.value})}>
                <option value="">Escolha uma meta</option>
                {Array.from(new Set(['Treinar com regularidade','Aumentar a massa muscular','Reduzir a gordura corporal','Aumentar a força','Manter o peso','Melhorar a resistência',p.meta_objetivo?.descricao].filter((v):v is string=>!!v))).map(v=><option key={v} value={v}>{v}</option>)}
                </Choice>
              </label>
              <label>
                <span>Prazo da meta (opcional)</span>
                <Choice value={p.meta_objetivo?.prazo_semanas ?? ''} onChange={(e) => {
                  const weeks = Number(e.target.value) || null;
                  meta({ prazo_semanas: weeks, data_alvo: weeks ? dateAfterWeeks(getTodayIsoLocal(), weeks) : null });
                }}>
                  <option value="">Sem prazo</option>
                  {DEADLINES.map((weeks) => <option key={weeks} value={weeks}>{weeks} semanas</option>)}
                  {p.meta_objetivo?.prazo_semanas && !DEADLINES.includes(p.meta_objetivo.prazo_semanas) && (
                    <option value={p.meta_objetivo.prazo_semanas}>{p.meta_objetivo.prazo_semanas} semanas</option>
                  )}
                </Choice>
              </label>
              <label>
                <span>Valor desejado</span>
                <input
                  type="number"
                  step="any"
                  value={p.meta_objetivo?.valor_alvo ?? ''}
                  onChange={(e) => meta({ valor_alvo: e.target.value ? +e.target.value : null })}
                />
              </label>
              <label>
                <span>Unidade</span>
                <input
                  placeholder="Exemplo: treinos por semana"
                  value={p.meta_objetivo?.unidade ?? ''}
                  onChange={(e) => meta({ unidade: e.target.value })}
                />
              </label>
              {p.meta_objetivo?.data_alvo && (
                <div className="goal-date">
                  <span>Data prevista</span>
                  <output>{new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' })
                  .format(new Date(`${p.meta_objetivo.data_alvo}T12:00:00Z`))}</output>
                </div>
              )}
              <label>
                <span>Intervalo entre revisões em dias (opcional)</span>
                <input
                  type="number"
                  min={7}
                  placeholder="Sem agendamento"
                  value={p.intervalo_revisao_dias ?? ''}
                  onChange={(e) => patch({ intervalo_revisao_dias: e.target.value ? Number(e.target.value) : null })}
                />
              </label>
            </section>
          </>
        )}
        {step === 3 && (
          <>
            <h1>Quando você pode treinar?</h1>
            <section className="bay-card p-5 space-y-4">
              <p>Escolha os dias e indique quantos minutos tem em cada um.</p>
              <div className="week">
                {DAYS_OF_WEEK.map((day, i) => (
                  <button
                    type="button"
                    key={day}
                    aria-pressed={days.includes(day)}
                    onClick={() => changeDay(day, days.includes(day) ? null : 60)}
                  >
                    {labels[i]}
                  </button>
                ))}
              </div>
              <div className="time-grid">
                {days.map((day) => (
                  <label key={day}>
                    {labels[DAYS_OF_WEEK.indexOf(day)]}
                    <input
                      required
                      type="number"
                      min={15}
                      max={360}
                      value={(p.duracao_por_dia_min?.[day] ?? p.duracao_sessao_min.max) || ''}
                      onChange={(e) => changeDay(day, +e.target.value)}
                    />
                  </label>
                ))}
              </div>
            </section>
            <section className="fields bay-card">
              <ChoiceBoxes label="Horários preferidos" choices={TIMES}
                value={p.janela_horario_preferencial ?? ''} onChange={(value) => patch({ janela_horario_preferencial: value || null })} />
              <ChoiceBoxes label="Equipamentos disponíveis" choices={GEAR} value={p.equipamentos}
                onChange={(value) => patch({ equipamentos: value })} />
              <ChoiceBoxes label="Dores ou restrições de movimento" choices={LIMITS} value={limits} onChange={setLimits} />
              <ChoiceBoxes label="Preferências de treino" choices={PREFERENCES} value={preferences.preferences}
                onChange={(value) => updatePreferences({ preferences: value })} />
              <ChoiceBoxes label="Alimentação" choices={FOOD} value={preferences.food}
                onChange={(value) => updatePreferences({ food: value })} />
              <ChoiceBoxes label="Sono" choices={SLEEP} value={preferences.sleep}
                onChange={(value) => updatePreferences({ sleep: value })} />
              <button type="button" role="switch" aria-checked={p.usa_creatina}
                className="bay-btn bay-btn-soft flex items-center gap-2"
                onClick={() => patch({
                  usa_creatina: !p.usa_creatina,
                  data_inicio_creatina: p.usa_creatina ? null : getTodayIsoLocal(),
                })}>
                <Check aria-hidden="true" className={`motion-safe:transition-transform ${p.usa_creatina ? 'scale-100 text-[var(--brand)]' : 'scale-0'}`} />
                Uso creatina
              </button>
              <Expand>{p.usa_creatina && (
                <label>
                  Início do uso
                  <input
                    type="date"
                    value={p.data_inicio_creatina ?? ''}
                    onChange={(e) => patch({ data_inicio_creatina: e.target.value || null })}
                  />
                </label>
              )}</Expand>
            </section>
            {!current && <InitialExport profile={profile} />}
            {assist && (
              <section className="bay-card p-5 space-y-3">
                <p>
                  Para criar um plano com o assistente, você envia sua anamnese e usa sua cota. Depois
                  poderá editar o plano em Perfil.
                </p>
                {(!current || !store.hasAiKey) && (
                  <AiConnection onDraftChange={setKey}/>
                )}
                {current && (
                  <button
                    type="button"
                    className="bay-btn bay-btn-soft w-full"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        if (key.trim()) await store.saveApiKey(key.trim());
                        await store.generateProfileReplanProposal(profile);
                      })
                    }
                  >
                    Pedir nova proposta ao assistente
                  </button>
                )}
              </section>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="bay-btn bay-btn-primary w-full motion-safe:transition-transform active:scale-[0.98]" disabled={busy}>
          {busy
            ? 'Preparando seu plano…'
            : step < 3
              ? 'Continuar'
              : current
                ? 'Editar metas e treinos'
                : assist
                  ? 'Gerar meu plano'
                  : 'Montar meu treino'}
          <ArrowRight size={18} />
        </button>
        {current && step === 1 && (
          <button
            type="button"
            className="bay-btn bay-btn-soft w-full"
            onClick={() => {
              if (p.idade < 14 || p.idade > 99) {
                fail('Confira sua idade antes de continuar.');
                return;
              }
              jump(4);
            }}
          >
            Editar metas e treinos
          </button>
        )}
      </form>
      {current && <AccountSwitcher />}
    </div>
  );
}
