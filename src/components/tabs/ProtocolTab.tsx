import { useRef, useState } from 'react';
import { Download, FileUp, ShieldCheck } from 'lucide-react';
import { createReviewPacket } from '@/core/engine/reviewPacket';
import type { HyproBackupEnvelope } from '@/core/storage/backupService';
import { saveJsonFile } from '@/core/storage/saveJsonFile';
import { useBayGymStore } from '@/state/useBayGymStore';
import { ReviewActions } from './ReviewActions';

export function ProtocolTab() {
  const {
    activePlan,
    todayIso,
    exportBackup,
    previewManualPlan,
    pendingPlanProposal,
    setReviewOpen,
  } = useBayGymStore();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!activePlan) return null;

  async function perform(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir ou salvar o arquivo.');
    } finally {
      setBusy(false);
    }
  }

  function download(complete: boolean) {
    return perform(async () => {
      const raw = await exportBackup();
      if (complete) return saveJsonFile(`baygym-backup-${todayIso}.json`, raw);
      const { data } = JSON.parse(raw) as HyproBackupEnvelope;
      const packet = createReviewPacket(data, todayIso);
      await saveJsonFile(`baygym-revisao-${todayIso}.json`, JSON.stringify(packet));
    });
  }

  return (
    <section className="space-y-4" aria-label="Protocolo">
      <div>
        <h1 className="font-display text-2xl font-bold">Revisão do plano</h1>
        <p className="text-sm">
          A versão {activePlan.versao} está ativa. Você decide quando atualizar.
        </p>
      </div>
      <ReviewActions />
      <div className="bay-card p-4 space-y-3">
        <h2 className="font-display text-lg font-bold">1. Envie os dados ao agente</h2>
        <p className="text-sm">
          O arquivo inclui seus registros desde o primeiro dia e os planos anteriores. O resumo e os
          cálculos da revisão cobrem os últimos {activePlan.intervalo_revisao_dias || 20} dias. As
          fotos pendentes e a chave de acesso ficam no aparelho.
        </p>
        <button
          disabled={busy}
          onClick={() => download(false)}
          className="bay-btn bay-btn-primary w-full"
        >
          <Download size={18} /> Exportar para o agente
        </button>
        <details className="text-sm">
          <summary className="cursor-pointer font-bold">O que pedir ao agente?</summary>
          <p className="mt-2 select-text">
            Use a skill revisao_20_dias. Use os agregados e o resumo para avaliar a janela de
            revisão e consulte o histórico completo quando precisar. Respeite os exercícios
            bloqueados e mantenha a meta de calorias se faltarem pesagens. Entregue o plano completo
            na versão {activePlan.versao + 1} como arquivo plano_ativo.json, seguindo o esquema
            1.1.0.
          </p>
        </details>
      </div>
      <div className="bay-card p-4 space-y-3">
        <h2 className="font-display text-lg font-bold">2. Confira o novo plano</h2>
        <p className="text-sm">
          Escolha o arquivo JSON que o agente devolveu. Você poderá comparar as mudanças antes de
          confirmar.
        </p>
        <input
          ref={fileInput}
          type="file"
          hidden
          aria-label="Importar plano atualizado"
          accept="application/json,.json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void perform(async () => previewManualPlan(await file.text()));
          }}
        />
        <button
          disabled={busy}
          onClick={() => fileInput.current?.click()}
          className="bay-btn bay-btn-ink w-full"
        >
          <FileUp size={18} /> Importar plano atualizado
        </button>
        {pendingPlanProposal && (
          <button onClick={() => setReviewOpen(true)} className="bay-btn bay-btn-soft w-full">
            Rever proposta pendente
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="bay-card p-3 text-sm text-red-800 break-words">
          {error}
        </p>
      )}
      <div className="bay-card p-4 space-y-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <ShieldCheck size={20} /> Cópia pessoal
        </h2>
        <p className="text-sm">
          Guarde todo o histórico, incluindo os planos anteriores e as fotos pendentes. A chave de
          acesso fica no aparelho.
        </p>
        <button
          disabled={busy}
          onClick={() => download(true)}
          className="bay-btn bay-btn-soft w-full"
        >
          <Download size={18} /> Exportar todos os dados
        </button>
      </div>
    </section>
  );
}
