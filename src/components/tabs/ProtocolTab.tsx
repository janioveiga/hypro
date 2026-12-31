import { DailyReports } from '../DailyReports';
import { useMonitoring } from '../settings/useMonitoring';
import { validateExchange } from '@/core/protocol/exchange';
import {describeExport} from '@/core/storage/dataDictionary';
import { reviewPeriod, type ManualPeriod } from '@/core/engine/reviewSchedule';
import {
  ExportPreview,
  logSummary,
  dateRange,
  type PreviewFile,
} from '../ExportPreview';
import { Expand } from '../Expand';
import { reviewForSharing } from '@/core/engine/reviewPrivacy';
import { BackupPanel } from '../BackupPanel';
import { useRef, useState } from 'react';
import { Download, FileUp } from 'lucide-react';
import { createReviewPacket } from '@/core/engine/reviewPacket';
import type { HyproBackupEnvelope } from '@/core/storage/backupService';
import { saveJsonFile } from '@/core/storage/saveJsonFile';
import { useShallow } from 'zustand/react/shallow';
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
  } = useBayGymStore(
    useShallow((s) => ({
      activePlan: s.activePlan,
      todayIso: s.todayIso,
      exportBackup: s.exportBackup,
      previewManualPlan: s.previewManualPlan,
      pendingPlanProposal: s.pendingPlanProposal,
      setReviewOpen: s.setReviewOpen,
    }))
  );
  const monitoramento = useMonitoring();
  const fileInput = useRef<HTMLInputElement>(null);
  const [custom, setCustom] = useState<ManualPeriod>();
  const [preview, setPreview] = useState<PreviewFile | null>(null);
  const [includeIdentity, setIncludeIdentity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [importError, setImportError] = useState('');
  if (!activePlan) return null;

  const plan = activePlan;
  const standard = reviewPeriod(plan, todayIso);
  const selected = custom ?? standard;
  function choose(period?: ManualPeriod) {
    setError('');
    setPreview(null);
    setCustom(period);
  }

  async function perform(task: () => Promise<void>, importing = false) {
    setImportError('');
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      const report = importing ? setImportError : setError;
      report(
        e instanceof Error
          ? e.message
          : 'Não foi possível abrir ou salvar o arquivo.',
      );
    } finally {
      setBusy(false);
    }
  }

  function download() {
    return perform(async () => {
      reviewPeriod(plan, todayIso, custom);
      const raw = await exportBackup();
      const { data } = JSON.parse(raw) as HyproBackupEnvelope;
      const packet = createReviewPacket(data, todayIso, custom);
      const share = {
        ...reviewForSharing(packet,includeIdentity) as object,
        tarefa:'revisao', contrato:'1.0.0', catalogo_versao:'gymbay-3.0',
        monitoramento, versao_base:packet.plano_ativo.versao
      };
      validateExchange('revisao',share);
      const { history, details } = logSummary(data);
      setPreview({
        name: `baygym-revisao-${includeIdentity ? 'com-perfil-' : ''}${todayIso}.json`,
        raw: JSON.stringify(describeExport(share)),
        title: 'Revisão para o agente',
        details,
        summary:
          'Histórico completo · ' +
          history +
          '. Resumo de ' +
          dateRange(packet.periodo.inicio, packet.periodo.fim) +
          '.',
        privacy:
          (includeIdentity
            ? 'Com nome e identificadores locais.'
            : 'Sem nome do perfil e com códigos locais substituídos.') +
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
      setCustom(undefined);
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

      <section className="protocol-section space-y-3" aria-label="Revisão com agente">
        <div className="space-y-1">
          <span className="protocol-badge bay-pill bg-[var(--tint)] text-[var(--ink)]">Revisão com agente</span>
          <p className="text-xs text-[var(--muted-ink)]">
            Arquivo para análise e proposta de novo plano. Não substitui um backup restaurável.
          </p>
        </div>

        <div className="bay-card p-4 space-y-3">
          <h2 className="font-display text-lg font-bold">
            1. Envie os dados ao agente
          </h2>
          <p className="text-sm">
            O arquivo leva todo o histórico. As datas abaixo valem apenas para o
            resumo e os cálculos desta exportação.
          </p>
          <details className="text-sm space-y-2">
            <summary className="font-bold">Período do resumo</summary>
            <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy}>
              <label className="min-w-0">
                Data inicial
                <input
                  type="date"
                  className="bay-input w-full min-w-0"
                  max={todayIso}
                  value={selected.inicio}
                  onChange={(e) =>
                    choose({ ...selected, inicio: e.target.value })
                  }
                />
              </label>
              <label className="min-w-0">
                Data final
                <input
                  type="date"
                  className="bay-input w-full min-w-0"
                  max={todayIso}
                  value={selected.fim}
                  onChange={(e) => choose({ ...selected, fim: e.target.value })}
                />
              </label>
            </fieldset>
            <p>
              As duas datas contam. O calendário de revisões permanece igual. A
              tendência do peso considera de 28 a 40 dias até a data final.
            </p>
            {custom && (
              <button
                type="button"
                disabled={busy}
                className="bay-btn bay-btn-soft w-full"
                onClick={() => choose()}
              >
                Restaurar período padrão
              </button>
            )}
          </details>
          <p className="text-sm font-semibold">
            {selected.inicio && selected.fim
              ? dateRange(selected.inicio, selected.fim)
              : 'Informe as duas datas.'}
          </p>
          <button
            type="button"
            role="switch"
            aria-label="Incluir nome e identificadores locais"
            aria-checked={includeIdentity}
            disabled={busy}
            className="bay-btn bay-btn-soft w-full"
            onClick={() => {
              setPreview(null);
              setIncludeIdentity(!includeIdentity);
            }}
          >
            Incluir identificação · {includeIdentity ? 'Sim' : 'Não'}
          </button>
          <p className="text-sm" role="status">
            {includeIdentity
              ? 'O arquivo incluirá o nome do perfil e os identificadores locais.'
              : 'Os identificadores locais serão substituídos por códigos.'}{' '}
            O histórico contém dados de saúde. Textos livres ainda podem
            identificar você. Confira o arquivo antes de compartilhar.
          </p>
          {error && (
            <p role="alert" className="text-sm break-words">
              {error}
            </p>
          )}
          <Expand>
            {preview && (
              <ExportPreview
                file={preview}
                busy={busy}
                confirm={confirmExport}
                cancel={() => {
                  choose();
                  setIncludeIdentity(false);
                }}
              />
            )}
          </Expand>
          {!preview && (
            <button
              type="button"
              disabled={busy}
              onClick={() => download()}
              className="bay-btn bay-btn-primary w-full"
            >
              <Download size={18} /> Exportar para o agente
            </button>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer font-bold">
              O que pedir ao agente?
            </summary>
            <p className="mt-2 select-text">
              Use a skill revisao com este arquivo. Confira o contexto científico,
              as edições manuais e a execução no período escolhido. Preserve a
              agenda opcional e os exercícios bloqueados. Se faltarem pesagens,
              não estime uma nova meta calórica. Devolva a proposta em JSON com o
              protocolo, as fontes verificadas, as incertezas e o resumo das decisões.
            </p>
          </details>
        </div>

        <div className="bay-card p-4 space-y-3">
          <h2 className="font-display text-lg font-bold">
            2. Confira o novo plano
          </h2>
          <p className="text-sm">
            Escolha o arquivo JSON que o agente devolveu. Você poderá comparar as
            mudanças antes de confirmar.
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
              if (file)
                void perform(
                  async () => previewManualPlan(await file.text()),
                  true,
                );
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
            className="bay-btn bay-btn-ink w-full"
          >
            <FileUp size={18} /> Importar plano atualizado
          </button>
          {importError && (
            <p role="alert" className="text-sm break-words">
              {importError}
            </p>
          )}
          {pendingPlanProposal && (
            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="bay-btn bay-btn-soft w-full"
            >
              Rever proposta pendente
            </button>
          )}
        </div>
      </section>

      <section className="protocol-section space-y-2" aria-label="Relatório diário">
        <div className="space-y-1">
          <span className="protocol-badge bay-pill bg-[var(--tint)] text-[var(--ink)]">Relatório diário</span>
          <p className="text-xs text-[var(--muted-ink)]">
            Recorte analítico para leitura ou análise externa, sem restaurar uma conta.
          </p>
        </div>
        <DailyReports />
      </section>

      <section className="protocol-section space-y-2" aria-label="Backup restaurável">
        <div className="space-y-1">
          <span className="protocol-badge bay-pill bg-[var(--tint)] text-[var(--ink)]">Backup restaurável</span>
          <p className="text-xs text-[var(--muted-ink)]">
            Use estas cópias para guardar, restaurar ou migrar seus registros neste aparelho.
          </p>
        </div>
        <BackupPanel id="protocol-backup-import" />
      </section>
    </section>
  );
}
