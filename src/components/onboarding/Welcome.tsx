import { ArrowRight, FileUp, SlidersHorizontal, Sparkles, Play } from 'lucide-react';
import { Baymax3DCompanion } from '@/components/avatar/Baymax3DCompanion';
import { useState, useRef } from 'react';
import { useBayGymStore } from '@/state/useBayGymStore';
import { previewBackupImport } from '@/core/storage/backupService';
import { AccountSwitcher } from '@/components/accounts/AccountSwitcher';
import { InitialPlanPreview, prepareInitialPreview } from '@/components/review/InitialPlanPreview';

export function Welcome({
  choose,
  demo,
}: {
  choose: (mode: 'manual' | 'assistente') => void;
  demo: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof prepareInitialPreview> | null>(null);
  const importFile = useBayGymStore((state) => state.importPlanJsonOrBackup);
  return (
    <main className="start-v2 screen-in">
      <header>
        <span className="face-logo" aria-hidden="true" />
        GymBay
      </header>
      <div className="city intro-city">
        <Baymax3DCompanion level={1} mood="neutro" themeMode="turbo" />
      </div>
      <h1>Como você quer treinar?</h1>
      <p>Você pode mudar de modo a qualquer momento.</p>
      <div className="modes">
        <button onClick={() => choose('manual')}>
          <i>
            <SlidersHorizontal />
          </i>
          <strong>Sem assistente</strong>
          <span>Calcule suas metas e monte seu treino, exercício por exercício.</span>
          <b>
            Montar meu plano <ArrowRight size={18} />
          </b>
        </button>
        <button onClick={() => choose('assistente')}>
          <i>
            <Sparkles />
          </i>
          <strong>Com assistente</strong>
          <span>Receba um plano do assistente e ajuste o que desejar. Use sua chave ou exporte a anamnese.</span>
          <b>
            Criar com o assistente <ArrowRight size={18} />
          </b>
        </button>
      </div>
      <footer>
        <button onClick={() => input.current?.click()}>
          <FileUp size={18} /> Importar
        </button>
        <button onClick={demo}>
          <Play size={17} />
          Explorar o treino de exemplo
        </button>
      </footer>
      <input
        ref={input}
        hidden
        type="file"
        accept=".json,application/json"
        aria-label="Selecionar arquivo JSON para importar"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setError('');
          try {
            const raw = await f.text();
            if (JSON.parse(raw.replace(/^\uFEFF/, ''))?.backup_version) {
              const summary = previewBackupImport(raw);
              if (
                !confirm(
                  'Restaurar ' +
                    summary.workoutsCount +
                    ' treinos e mesclar com esta conta? Registros coincidentes serão atualizados.'
                )
              )
                return;
              await importFile(raw);
            } else {
              setPreview(prepareInitialPreview(raw));
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Arquivo inválido.');
          }
        }}
      />
      {error && <p role="alert">{error}</p>}
      {preview && <InitialPlanPreview preview={preview} dismiss={() => setPreview(null)} />}
      <AccountSwitcher />
    </main>
  );
}
