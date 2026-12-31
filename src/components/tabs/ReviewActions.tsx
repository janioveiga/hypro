import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useBayGymStore } from '@/state/useBayGymStore';

export function ReviewActions() {
  const s = useBayGymStore(
    useShallow((state) => ({
      planVersions: state.planVersions,
      userProfile: state.userProfile,
      reviewDue: state.reviewDue,
      activePlan: state.activePlan,
      hasAiKey: state.hasAiKey,
      setSettingsOpen: state.setSettingsOpen,
      generatePeriodicReviewProposal: state.generatePeriodicReviewProposal,
    }))
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const reports = s.planVersions
    .filter((p) => p.report_markdown)
    .sort((a, b) => b.version - a.version);
  return (
    <>
      {s.userProfile?.modo === 'assistente' && (
        <section className="bay-card p-4 space-y-3">
          <h2 className="font-bold">
            {s.reviewDue ? 'Já está na hora de revisar seu plano' : 'Revisão com o assistente'}
          </h2>
          <p className="text-sm">
            {!s.activePlan?.data_proxima_revisao ? 'Sem revisão agendada. ' : !s.reviewDue &&
              'Próxima revisão em ' +
                s.activePlan?.data_proxima_revisao.slice(0, 10).split('-').reverse().join('/') +
                '. '}
            Ao confirmar, o provedor escolhido recebe o plano e os registros do período. Essa consulta usa sua
            cota.
          </p>
          <button
            type="button"
            className="bay-btn bay-btn-primary w-full"
            disabled={busy}
            onClick={async () => {
              if (!s.hasAiKey) return s.setSettingsOpen(true);
              setBusy(true);
              setErr('');
              try {
                await s.generatePeriodicReviewProposal();
              } catch (e) {
                setErr(e instanceof Error ? e.message : 'Não foi possível revisar.');
              } finally {
                setBusy(false);
              }
            }}
          >
            <Sparkles size={18} />
            {busy
              ? 'Analisando o período…'
              : s.hasAiKey
                ? 'Gerar relatório e proposta'
                : 'Configurar chave de IA'}
          </button>
          {err && <p role="alert">{err}</p>}
        </section>
      )}
      {reports.length > 0 && (
        <details className="bay-card p-4">
          <summary className="font-bold">Relatórios e versões</summary>
          {reports.map((p) => (
            <details className="mt-3 text-sm" key={p.id}>
              <summary>
                Versão {p.version} · {p.created_at.slice(0, 10).split('-').reverse().join('/')}
              </summary>
              <p className="whitespace-pre-wrap break-words mt-2">{p.report_markdown}</p>
            </details>
          ))}
        </details>
      )}
    </>
  );
}
