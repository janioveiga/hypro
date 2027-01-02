import { keys as settingsKeys } from "@/core/storage/profileSettings";
import { safeGetItem } from "@/core/utils/safeStorage";
import { useEffect, useState } from "react";
import { KeyRound, Eye, EyeOff } from "lucide-react";
import { Choice } from "./Choice";
import { Expand } from "./Expand";
import { secureKeyStore } from "@/core/storage";
import {
  decodeConnection,
  encodeConnection,
  formats,
  preset,
  reuseKey,
  type Format,
  type Configuration,
} from "@/core/ai/provider";
import { useShallow } from "zustand/react/shallow";
import { useBayGymStore } from "@/state/useBayGymStore";

export function AiConnection({
  onDraftChange,
}: {
  onDraftChange?: (key: string) => void;
}) {
  const { userProfile, hasAiKey, saveApiKey, clearApiKey, testApiKey } =
    useBayGymStore(
      useShallow((s) => ({
        userProfile: s.userProfile,
        hasAiKey: s.hasAiKey,
        saveApiKey: s.saveApiKey,
        clearApiKey: s.clearApiKey,
        testApiKey: s.testApiKey,
      }))
    );
  const [config, setConfig] = useState(() => {
    const format = safeGetItem(settingsKeys.provider) as Format | null;
    const base = preset(
      format && Object.hasOwn(formats, format) ? format : "gemini",
    );
    if (!format || !userProfile) return base;
    return {
      ...base,
      protocolModel: userProfile.modelo_agente_protocolo,
      fastModel: userProfile.modelo_assistente_rapido,
    };
  });
  const [key, setKey] = useState("");
  const [visible, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, say] = useState("");
  const [error, fail] = useState("");
  const [loading, load] = useState(hasAiKey && !onDraftChange);
  useEffect(() => {
    if (!loading) return;
    let live = true;
    secureKeyStore
      .getGeminiApiKey()
      .then((saved) => {
        if (live && saved)
          setConfig(decodeConnection(saved, userProfile).config);
      })
      .catch(() => {
        if (live)
          fail(
            "Não foi possível abrir a conexão salva. Configure outra chave.",
          );
      })
      .finally(() => {
        if (live) load(false);
      });
    return () => {
      live = false;
    };
  }, [loading, userProfile]);
  useEffect(() => {
    onDraftChange?.(key.trim() ? encodeConnection(config, key) : "");
  }, [key, config, onDraftChange]);
  function update(patch: Partial<Configuration>) {
    if ("endpoint" in patch || "provider" in patch) {
      setKey("");
      show(false);
    }
    setConfig({ ...config, ...patch });
    say("");
    fail("");
  }
  async function action(type: "test" | "save" | "remove") {
    if (busy) return;
    say("");
    fail("");
    setBusy(true);
    try {
      if (type === "remove") {
        await clearApiKey();
        setKey("");
        show(false);
        setConfig(preset("gemini"));
        say("Conexão removida.");
        return;
      }
      const secret =
        key.trim() ||
        reuseKey(
          config,
          onDraftChange ? null : await secureKeyStore.getGeminiApiKey(),
          userProfile,
        );
      const value = encodeConnection(config, secret);
      if (type === "test") {
        const result = await testApiKey(value);
        if (result.ok)
          say(
            "O modelo de planejamento respondeu em JSON. O plano será validado quando for gerado.",
          );
        else fail(result.error ?? "Não foi possível conectar.");
      } else {
        await saveApiKey(value);
        setKey("");
        show(false);
        say("Conexão salva neste perfil.");
      }
    } catch (e) {
      fail(
        e instanceof Error
          ? e.message
          : "Não foi possível configurar a conexão.",
      );
    } finally {
      setBusy(false);
    }
  }
  const gemini = config.provider === "gemini";
  const label = gemini ? "Chave de acesso ao Gemini" : "Chave de acesso";
  const fields = (
    <fieldset className="ai-fields" disabled={loading || busy}>
      <label>
        Formato da API
        <Choice
          aria-label="Formato da API"
          value={config.provider}
          onChange={(e) => update(preset(e.target.value as Format))}
        >
          {(Object.keys(formats) as Format[]).map((id) => (
            <option value={id} key={id}>
              {formats[id][0]}
            </option>
          ))}
        </Choice>
      </label>
      <Expand>
        {!gemini && (
          <label>
            Endereço completo da API
            <input
              type="url"
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
              value={config.endpoint}
              onChange={(e) => update({ endpoint: e.target.value })}
            />
          </label>
        )}
      </Expand>
      <label>
        Modelo de planejamento
        <input
          value={config.protocolModel}
          spellCheck={false}
          autoCapitalize="none"
          placeholder="Identificador fornecido pelo provedor"
          onChange={(e) => update({ protocolModel: e.target.value })}
        />
      </label>
      <details>
        <summary>Modelo para refeições</summary>
        <label>
          Modelo de texto e imagem
          <input
            value={config.fastModel}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Usar o modelo de planejamento"
            onChange={(e) => update({ fastModel: e.target.value })}
          />
        </label>
      </details>
      <div>
        <label>
          {label}
          <input
            type={visible ? "text" : "password"}
            aria-label={label}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            placeholder={hasAiKey ? "Digite para trocar a chave" : ""}
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              say("");
              fail("");
            }}
          />
        </label>
        {key && (
          <button
            type="button"
            className="flex items-center gap-2"
            onClick={() => show(!visible)}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
            {visible ? "Ocultar" : "Mostrar"} chave
          </button>
        )}
      </div>
      <p>
        Use um destino de confiança. Ao pedir uma análise, você envia o perfil,
        registros ou fotos ao provedor, conforme a ação. A retenção depende
        dele.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="bay-btn bay-btn-soft grow"
          onClick={() => action("test")}
        >
          Testar conexão
        </button>
        {!onDraftChange && (
          <button
            type="button"
            className="bay-btn bay-btn-primary grow"
            onClick={() => action("save")}
          >
            Salvar conexão
          </button>
        )}
      </div>
      <p role="status">
        {busy
          ? "Aguarde…"
          : message ||
            "O teste usa sua cota e envia apenas um exemplo fictício."}
      </p>
      {error && <p role="alert">{error}</p>}
      {!onDraftChange && hasAiKey && (
        <button
          className="bay-btn bay-btn-soft w-full"
          type="button"
          onClick={() => action("remove")}
        >
          Remover conexão
        </button>
      )}
    </fieldset>
  );
  return onDraftChange ? (
    fields
  ) : (
    <section>
      <details className="ai-settings">
        <summary>
          <KeyRound size={18} /> Assistente de IA{" "}
          <small>{hasAiKey ? "Configurado" : "Configurar"}</small>
        </summary>
        {fields}
      </details>
    </section>
  );
}
