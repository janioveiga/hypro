import { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { exitMenu, motionMs } from '@/components/movement';
import { useReturnFocus } from '@/components/dialogFocus';
import { parseProposal } from '@/core/engine/protocolExchange';
import { schedule } from '@/core/engine/reviewSchedule';
import { getTodayIsoLocal, useBayGymStore, type BayGymState } from '@/state/useBayGymStore';
import { PlanChanges } from './PlanChanges';
import type { DayOfWeek } from '@/core/types/protocol';

const weekdays: Record<DayOfWeek, string> = {
  segunda: 'Segunda-feira', terca: 'Terça-feira', quarta: 'Quarta-feira',
  quinta: 'Quinta-feira', sexta: 'Sexta-feira', sabado: 'Sábado', domingo: 'Domingo',
};

function base(state: BayGymState) {
  return JSON.stringify({
    active: state.activePlan,
    versions: state.planVersions.map(({ id, version }) => [id, version]),
    profile: state.userProfile,
    disabled: state.disabledExercises,
    day: state.userProfile?.intervalo_revisao_dias ? getTodayIsoLocal() : null,
  });
}

export function prepareInitialPreview(raw: string) {
  const state = useBayGymStore.getState();
  const disabled = new Set(state.disabledExercises.map((item) => item.exercicio_id));
  const { plan, report, summary } = parseProposal(raw, state.activePlan, disabled);
  const proposed = {
    ...plan,
    versao: state.planVersions.reduce((n, row) => Math.max(n, row.version), 0) + 1,
    ...(state.userProfile && schedule(state.userProfile.intervalo_revisao_dias, getTodayIsoLocal())),
  };
  return { raw, proposed, previous: state.activePlan, report, summary, base: base(state) };
}

export function InitialPlanPreview({ preview, dismiss }: {
  preview: ReturnType<typeof prepareInitialPreview>;
  dismiss: () => void;
}) {
  useReturnFocus(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { proposed, previous, report, summary } = preview;
  const daily = proposed.mesociclo_ativo.metas_diarias_e_por_serie;
  const cardio = daily.cardio_prescricao;
  const sessions = daily.sessoes_treino;

  useEffect(() => {
    const node = dialog.current;
    if (!node || node.open) return;
    if (node.showModal) node.showModal();
    else node.open = true;
    node.querySelector('h2')?.focus();
    return () => node.close?.();
  }, []);

  function cancel() {
    if (busy) return;
    const node = dialog.current;
    if (node?.animate && motionMs('menu')) {
      setBusy(true);
      const anim = exitMenu(node);
      anim.onfinish = anim.oncancel = dismiss;
    } else dismiss();
  }

  async function confirmPlan() {
    const state = useBayGymStore.getState();
    if (base(state) !== preview.base) {
      setError('Os dados do plano mudaram. Cancele e selecione o arquivo novamente.');
      return;
    }
    setBusy(true);
    try {
      await state.importPlanJsonOrBackup(preview.raw);
      dismiss();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aplicar o plano.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="initial-preview-title"
      onCancel={(event) => { event.preventDefault(); cancel(); }}
      className="p-0"
    >
      <div className="max-h-[85dvh] overflow-y-auto p-4 space-y-4 [overflow-wrap:anywhere]">
        <div>
          <h2 id="initial-preview-title" className="text-lg font-bold" tabIndex={-1}>
            Confira o plano antes de importar
          </h2>
          <p className="text-sm">{proposed.mesociclo_ativo.nome} · Versão {proposed.versao}</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 text-sm">
          <section className="bay-card-sm p-3 space-y-1">
            <h3 className="font-bold">Semana</h3>
            <p>{sessions.length === 1 ? '1 treino' : sessions.length + ' treinos'}</p>
            <p>{cardio.frequencia_semanal
              ? 'Cardio · ' + cardio.frequencia_semanal + ' × ' + cardio.duracao_sessao_min + ' minutos'
              : 'Sem cardio previsto'}</p>
          </section>
          <section className="bay-card-sm p-3 space-y-1">
            <h3 className="font-bold">Metas diárias</h3>
            <p>{daily.nutricao_diaria.calorias_kcal.toLocaleString('pt-BR')} quilocalorias</p>
            <p>{daily.hidratacao_meta_ml.toLocaleString('pt-BR')} mililitros de água</p>
            <p>{daily.sono_horas_meta.ideal.toLocaleString('pt-BR')} horas de sono</p>
          </section>
        </div>
        {sessions.length > 0 && (
          <details className="text-sm">
            <summary className="font-bold">Treinos e exercícios</summary>
            {sessions.map((session, index) => (
              <div className="mt-2" key={index}>
                <strong>{weekdays[session.dia_semana]} · {session.nome} · {session.duracao_alvo_min} minutos</strong>
                {session.exercicios.map((exercise, i) => (
                  <p key={i}>{exercise.nome} · {exercise.series_validas_base} {exercise.series_validas_base === 1 ? 'série' : 'séries'}</p>
                ))}
              </div>
            ))}
          </details>
        )}
        {previous && <PlanChanges before={previous} after={proposed} />}
        {summary && summary !== report && <p className="text-sm whitespace-pre-wrap">{summary}</p>}
        {report && <p className="text-sm whitespace-pre-wrap">{report}</p>}
        <details className="text-sm">
          <summary className="font-bold">Conferir plano completo</summary>
          <pre tabIndex={0} className="max-h-64 overflow-auto whitespace-pre-wrap select-text">
            {JSON.stringify(proposed, null, 2)}
          </pre>
        </details>
        <p className="text-sm">{proposed.data_proxima_revisao
          ? 'Próxima revisão em ' + proposed.data_proxima_revisao.split('-').reverse().join('/')
          : 'Sem revisão agendada'}</p>
        {error && <p role="alert">{error}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" disabled={busy} onClick={confirmPlan} className="bay-btn bay-btn-primary">
            <CheckCircle2 size={18} aria-hidden /> Aplicar plano
          </button>
          <button type="button" disabled={busy} onClick={cancel} className="bay-btn bay-btn-soft">
            Cancelar
          </button>
        </div>
      </div>
    </dialog>
  );
}
