import {ExportPreview, logSummary, dateRange, type PreviewFile} from "./ExportPreview";
import type {HyproBackupEnvelope} from "@/core/storage/backupService";
import { useRef, useState } from "react";
import { storageDictionary } from "@/core/storage/dataDictionary";
import { BookOpen, Download, ShieldCheck, Upload } from "lucide-react";
import {
  previewBackupImport,
  type BackupImportSummary,
} from "@/core/storage/backupService";
import type { ExportScope, RestoreMode } from "@/core/storage/backupScopes";
import { saveJsonFile } from "@/core/storage/saveJsonFile";
import { useBayGymStore, getTodayIsoLocal } from "@/state/useBayGymStore";
import { Expand } from "./Expand";

export function BackupPanel({ id }: { id: string }) {
  const input = useRef<HTMLInputElement>(null);
  const exportBackup = useBayGymStore((s) => s.exportBackup);
  const importBackup = useBayGymStore((s) => s.importBackup);
  const [pending, setPending] = useState<{
    raw: string;
    name: string;
    summary: BackupImportSummary;
    simple: boolean;
  } | null>(null);
  const [preview, setPreview] = useState<PreviewFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [message, say] = useState("");
  const [error, fail] = useState("");
  async function work(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    say("");
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(
        e instanceof Error
          ? e.message
          : "Não foi possível processar o arquivo.",
      );
    } finally {
      setBusy(false);
    }
  }
  function download(scope: ExportScope) {
    void work(async () => {
      const name =
        (scope === "simple" ? "gymbay-20-dias-" : "baygym-backup-") +
        getTodayIsoLocal() +
        ".json";
      setPending(null);
      setPreview(null);
      const raw = await exportBackup(scope);
      const { data, period } = JSON.parse(raw) as HyproBackupEnvelope;
      const { history, details } = logSummary(data);
      const photos = data.pending_ai_queue.filter(item => item.image_base64).length;
      setPreview({
        name, raw, details,
        title: scope === 'simple' ? 'Cópia simples' : 'Cópia completa',
        summary: period ? 'Recorte de '+dateRange(period.start, period.end)+'. '+history : 'Histórico completo · '+history,
        privacy: period
          ? 'Protocolo e dados de saúde do período. Sem perfil separado, fotos ou configurações.'
          : 'Inclui dados pessoais, saúde, preferências e histórico de planos. Fotos pendentes ('+photos+'). Guarde em local privado.',
      });
    });
  }
  function downloadDictionary() {
    void work(async () => {
      const dictionary = storageDictionary();
      const result = await saveJsonFile(
        `GymBay-${dictionary.versao_app}-dicionario.json`,
        JSON.stringify(dictionary, null, 2),
      );
      say(
        result.shared
          ? "Dicionário preparado. O arquivo contém apenas as definições dos campos."
          : "Compartilhamento cancelado.",
      );
    });
  }
  function confirmExport() {
    if (!preview) return;
    void work(async () => {
      const result = await saveJsonFile(preview.name, preview.raw);
      setPreview(null);
      say(
        result.shared
          ? "Arquivo preparado. Guarde a cópia em local privado."
          : "Compartilhamento cancelado.",
      );
    });
  }
  function restore(mode: RestoreMode) {
    if (!pending) return;
    void work(async () => {
      await importBackup(pending.raw, mode);
      setPending(null);
      setReplacing(false);
      say(
        mode === "merge"
          ? "Registros mesclados com o histórico deste perfil."
          : "Histórico substituído pela cópia completa.",
      );
    });
  }
  return (
    <section className="bay-card p-4 space-y-3" aria-label="Cópia pessoal">
      <h2 className="flex items-center gap-2 font-display font-bold">
        <ShieldCheck size={20} /> {id === "settings-backup-import" ? "Cópia de segurança" : "Cópia pessoal"}
      </h2>
      <p className="text-sm">
        A cópia simples traz o protocolo ativo e os últimos 20 dias, incluindo
        hoje. A completa inclui todo o histórico deste perfil, as preferências e
        as fotos pendentes. A chave de IA fica no aparelho.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          className="bay-btn bay-btn-soft"
          onClick={() => download("simple")}
        >
          <Download size={18} />
          Exportar últimos 20 dias
        </button>
        <button
          type="button"
          disabled={busy}
          className="bay-btn bay-btn-soft"
          onClick={() => download("complete")}
        >
          <Download size={18} />
          Exportar todos os dados
        </button>
      </div>
      <button
        type="button"
        disabled={busy}
        className="bay-btn bay-btn-soft w-full"
        onClick={downloadDictionary}
      >
        <BookOpen size={18} aria-hidden />
        Exportar dicionário de dados
      </button>
      <Expand>
        {preview && <ExportPreview file={preview} busy={busy} confirm={confirmExport}
          cancel={()=>setPreview(null)} />}
      </Expand>
      <input
        ref={input}
        type="file"
        hidden
        id={id}
        aria-label="Selecionar cópia pessoal"
        accept=".json,application/json"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setPending(null);
          setPreview(null);
          setReplacing(false);
          void work(async () => {
            const raw = await file.text();
            const summary = previewBackupImport(raw);
            setPending({
              raw,
              name: file.name,
              summary,
              simple: summary.scope === "simple",
            });
          });
        }}
      />
      <button
        type="button"
        disabled={busy}
        className="bay-btn bay-btn-ink w-full"
        onClick={() => input.current?.click()}
      >
        <Upload size={18} />
        Importar cópia
      </button>
      <Expand>
        {pending && (
          <div className="space-y-3 text-sm break-words">
            <p>
              {pending.name} · {pending.summary.planVersionsCount} versões de
              plano · {pending.summary.workoutsCount} treinos ·{" "}
              {pending.summary.daysCount} dias com registros.
            </p>
            {!replacing ? (
              <>
                <p>
                  Ao mesclar, você mantém os registros ausentes da cópia. O
                  arquivo atualiza registros com o mesmo identificador, sono e
                  autoavaliação da mesma data e preferências incluídas.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  className="bay-btn bay-btn-primary w-full"
                  onClick={() => restore("merge")}
                >
                  Mesclar registros
                </button>
                {!pending.simple && (
                  <button
                    type="button"
                    disabled={busy}
                    className="bay-btn bay-btn-soft w-full"
                    onClick={() => setReplacing(true)}
                  >
                    Substituir histórico…
                  </button>
                )}
              </>
            ) : (
              <>
                <p role="alert">
                  Atenção! Você vai apagar os dados deste perfil que não constam
                  no arquivo. Essa ação é permanente.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  className="bay-btn bay-btn-primary w-full"
                  onClick={() => restore("replace")}
                >
                  Confirmar substituição completa
                </button>
              </>
            )}
            <button
              type="button"
              disabled={busy}
              className="bay-btn bay-btn-soft w-full"
              onClick={() => {
                setPending(null);
                setReplacing(false);
                fail("");
              }}
            >
              Cancelar
            </button>
          </div>
        )}
      </Expand>
      {error && (
        <p role="alert" className="text-sm break-words">
          {error}
        </p>
      )}
      {(busy || message) && (
        <p role="status" className="text-sm">
          {busy ? "Preparando os dados…" : message}
        </p>
      )}
    </section>
  );
}
