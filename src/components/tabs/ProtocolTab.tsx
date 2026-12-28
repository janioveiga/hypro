import { ExportPreview, logSummary, dateRange, type PreviewFile } from '../ExportPreview';
import { Expand } from '../Expand';
import { reviewForSharing } from '@/core/engine/reviewPrivacy';
import {BackupPanel} from '../BackupPanel';
import { useRef, useState } from 'react';
import { Download, FileUp } from 'lucide-react';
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
  const [preview, setPreview] = useState<PreviewFile | null>(null);
  const [includeIdentity, setIncludeIdentity] = useState(false);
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

  function download() {
    return perform(async () => {
      const raw = await exportBackup();
      const { data } = JSON.parse(raw) as HyproBackupEnvelope;
      const packet = createReviewPacket(data, todayIso);
      const share = reviewForSharing(packet, includeIdentity);
      const { history, details } = logSummary(data);
      setPreview({
        name: `baygym-revisao-${includeIdentity ? 'com-perfil-' : ''}${todayIso}.json`,
        raw: JSON.stringify(share), title:'Revisão para o agente', details,
        summary: 'Histórico completo · '+history+'. Resumo de '+dateRange(packet.periodo.inicio,packet.periodo.fim)+'.',
        privacy: (includeIdentity ? 'Com nome e identificadores locais.' : 'Sem nome do perfil e com códigos locais substituídos.') +
          ' Inclui saúde e textos livres, sem fotos ou chave de acesso.',
      });
    });
  }

  function confirmExport() {
    if (!preview) return;
    return perform(async () => {
      await saveJsonFile(preview.name, preview.raw);
      setPreview(null);
      setIncludeIdentity(false);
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
          cálculos da revisão {activePlan.intervalo_revisao_dias
            ? `cobrem os últimos ${activePlan.intervalo_revisao_dias} dias.`
            : 'cobrem o período desde a criação do plano. Sem revisão agendada.'} As
          fotos pendentes e a chave de acesso ficam no aparelho.
        </p>
        <button type="button" role="switch" aria-label="Incluir nome e identificadores locais" aria-checked={includeIdentity}
          disabled={busy} className="bay-btn bay-btn-soft w-full"
          onClick={() => {setPreview(null);setIncludeIdentity(!includeIdentity)}}>
          Incluir identificação · {includeIdentity ? 'Sim' : 'Não'}
        </button>
        <p className="text-sm" role="status">
          {includeIdentity ? 'O arquivo incluirá o nome do perfil e os identificadores locais.' : 'Os identificadores locais serão substituídos por códigos.'}
          {' '}O histórico contém dados de saúde. Textos livres ainda podem identificar você. Confira o arquivo antes de compartilhar.
        </p>
        <Expand>
          {preview && <ExportPreview file={preview} busy={busy} confirm={confirmExport}
            cancel={()=>{setPreview(null);setIncludeIdentity(false)}} />}
        </Expand>
        {!preview && <button
          disabled={busy}
          onClick={() => download()}
          className="bay-btn bay-btn-primary w-full"
        >
          <Download size={18} /> Exportar para o agente
        </button>}
        <details className="text-sm">
          <summary className="cursor-pointer font-bold">O que pedir ao agente?</summary>
          <p className="mt-2 select-text">
            Use a skill de revisão periódica e mantenha o intervalo escolhido, inclusive se for nulo. Use os agregados e o resumo para avaliar a janela de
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
      <BackupPanel id="protocol-backup-import"/>
    </section>
  );
}
