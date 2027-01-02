import { useMonitoring } from '../settings/useMonitoring';
import { validateExchange } from '@/core/protocol/exchange';
import { describeExport } from '@/core/storage/dataDictionary';
import { useState } from 'react';
import { Download } from 'lucide-react';
import { buildInitialPlanningPrompt } from '@/core/ai/prompts';
import type { UserProfile } from '@/core/types/logs';
import { saveJsonFile } from '@/core/storage/saveJsonFile';
import { getTodayIsoLocal, useBayGymStore } from '@/state/useBayGymStore';

export function InitialExport({ profile }: { profile: UserProfile }) {
  const save = useBayGymStore((s) => s.saveInitialProfile);
  const disabled = useBayGymStore((s) => s.disabledExercises);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const monitoramento = useMonitoring();
  const build = () => {
    const packet = {
      ...JSON.parse(buildInitialPlanningPrompt(profile, new Set(disabled.map(d=>d.exercicio_id))).userPrompt),
      contrato:'1.0.0', catalogo_versao:'gymbay-3.0', monitoramento,
    };
    return JSON.stringify(describeExport(packet),null,2);
  };
  const content = open ? build() : null;
  async function download() {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      if (!profile.disponibilidade_dias_semana_lista.length)
        throw Error('Selecione ao menos um dia.');
      const json = content ?? build();
      validateExchange('anamnese',JSON.parse(json));
      await save(profile);
      const result = await saveJsonFile(
        'gymbay-planejamento-' + getTodayIsoLocal() + '.json',
        json,
      );
      setMessage(
        result.shared
          ? 'Anamnese salva. Use a skill planejamento_inicial. Na tela inicial, importe a proposta em JSON e confira o plano antes de aplicar.'
          : 'Anamnese salva no perfil. Compartilhamento cancelado.',
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Não foi possível preparar a anamnese.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="bay-card p-4 space-y-3"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="font-bold">Primeiro plano com agente externo</summary>
      <p className="text-sm">
        Sem chave de IA. A anamnese fica salva neste perfil. O arquivo inclui
        dados de saúde, medidas iniciais, metas, rotina, restrições e o catálogo de exercícios. O
        nome do perfil fica de fora. Confira seus textos livres antes de
        compartilhar.
      </p>
      {content && (
        <p className="text-sm font-bold">
          Uma anamnese · {JSON.parse(content).catalogo_ativo.length} exercícios
          · Sem histórico diário
        </p>
      )}
      {content && (
        <details className="text-sm">
          <summary>Conferir o JSON de planejamento</summary>
          <pre
            className="max-h-64 overflow-auto whitespace-pre-wrap break-words select-text"
            tabIndex={0}
          >
            {content}
          </pre>
        </details>
      )}
      <button
        type="button"
        disabled={busy}
        className="bay-btn bay-btn-soft w-full"
        onClick={(e) => {
          if (e.currentTarget.form?.reportValidity()) void download();
        }}
      >
        <Download size={18} /> Salvar e exportar anamnese
      </button>
      <p className="text-sm">
        Use a skill planejamento_inicial com este arquivo. Importe o plano
        devolvido na tela inicial.
      </p>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
