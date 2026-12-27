# BayGym — Protocolo Científico de Hipertrofia em Malha Fechada

**BayGym** é um aplicativo **100% local-first e offline-first** (Android Release APK via Capacitor + PWA) que integra o motor científico em malha fechada (`protocolo-hipertrofia-2027`, `schema_version: 1.1.0`) à API do Gemini com chave própria do usuário (**BYOK**), estética **Operação Big Hero** (Branco Marshmallow + Preto Nanquim + Vermelho Armadura + mascote 3D interativo estilo Baymax) e **visualização 3D estritamente objetiva** dos exercícios (`.glb` MIT/OpenGym3D + mapa anatômico vetorial).

---

## Principais Recursos

- **Motor Científico Determinístico (TDD — 100% Local):**
  - Validação rígida de JSON Schema `v1.1.0` (`Ajv`) + retrocompatibilidade de importação `v1.0.0` + somas exatas de séries diretas/sinergistas (`0,5×`) e carga axial.
  - `e1RM_ajustado_RIR`, Progressão Dupla (bloqueada se `amplitude_rom !== "completa"`), Detector de Platô Intra-Séries (subestimação de RIR), resolução semanal dinâmica (`<sessao_id>:<exercicio_id>` e `<exercicio_id>`), `override_temporario` de deload/retomada com auto-reversão, e regressão linear OLS de peso opcional (congelando ajustes calóricos se peso ausente/insuficiente).
  - Gate Clínico de Dor (`0–2` Verde / `3–4` Amarelo / `≥ 5` ou *red flags* Vermelho) exibido como **aviso discreto** na UI, sem travamento forçado — o usuário pode desativar/reativar manualmente qualquer exercício.
- **6 Abas Diárias Completas:**
  1. **Treino:** reordenação, visualização 3D `.glb` objetiva + mapa anatômico fallback, **`Iniciar`** (fluxo guiado com aquecimentos calculados, séries puladas/extras, timer de execução e **timer de descanso imediato** contando o tempo de preenchimento e ultrapassável), **`Concluir Direto`** (XP mínimo + `volume_nao_verificado`), **`Trocar só hoje`** (catálogo fechado ≤ 50 exercícios) e **`Desativar/Reativar`**.
  2. **Cardio:** cards prescritos, timer pausável/prolongável baseado em timestamp, **Cardio Alternativo** e inferência automática de `relacao_treino`.
  3. **Macros:** Calorias, Proteína, Carboidratos, Gorduras e **Fibras** em 3 velocidades (**Foto via Gemini Vision + fila offline**, **Texto Natural**, **Manual / Favoritos / Copiar de Ontem**).
  4. **Hidratação:** tanque animado vs. `hidratacao_meta_ml`, adição por copos ou estimativa do fim do dia e gráfico de 7 dias.
  5. **Sono:** horas estimadas vs. meta + qualidade `1–5` + tendência de 7 dias.
  6. **Autoavaliação & Histórico:** fadiga diária `1–5` com âncoras fixas, `nota_excecao`, check de **Creatina Monohidratada** (único suplemento), peso/cintura **opcionais**, histórico completo destacando **itens não preenchidos (*missing data*)** e evolução de armadura **Operação Big Hero**.
- **Camada Gemini BYOK (`@google/genai`, `store: false`):**
  - Agente Protocolo (`gemini-4-neon` padrão): Anamnese Inicial, Revisão Periódica (padrão 20 dias, configurável) e Replanejamento Sob Demanda ao editar o perfil, com **Season Recap (`vN → vN+1`)** e até 2 tentativas automáticas de auto-reparo de schema.
  - Estimador de Macros por Foto/Texto e Assistente BayGym somente-leitura (`gemini-helium` padrão).
- **Backup Local 100% Portátil:** Exportar e Importar `baygym-backup-YYYY-MM-DD.json` em 1 toque (a chave da API Gemini fica isolada no Keystore e **nunca** é exportada).

---

## Desenvolvimento Local

```bash
npm install
npm test            # Vitest (suíte TDD completa)
npm run typecheck   # tsc --noEmit
npm run dev         # Servidor web/PWA local (porta 5173)
npm run build       # Build de produção em dist/
```

---

## Build Android Release APK (Assinatura Persistente)

> **Importante:** Gere **uma única vez** o seu keystore de Release e guarde-o em local seguro (nunca faça commit de arquivos `.keystore`/`.jks`). Usar sempre a mesma assinatura garante que amigos atualizem o BayGym por cima sem apagar o banco SQLite local.

### 1. Gerar o keystore (uma vez)
```bash
./scripts/generate-release-keystore.sh ~/baygym-release.keystore baygym
```

### 2. Compilar APK Release assinado localmente
```bash
npm run cap:sync
cd android
BAYGYM_KEYSTORE_PATH=~/baygym-release.keystore \
BAYGYM_KEYSTORE_PASSWORD="SUA_SENHA_STORE" \
BAYGYM_KEY_ALIAS="baygym" \
BAYGYM_KEY_PASSWORD="SUA_SENHA_KEY" \
./gradlew assembleRelease
```
O APK final sai em `android/app/build/outputs/apk/release/app-release.apk`.

### 3. CI Automatizado (GitHub Actions)
Configure em **Settings → Secrets and variables → Actions** do repositório:
- `BAYGYM_KEYSTORE_BASE64` (`base64 -w0 ~/baygym-release.keystore`)
- `BAYGYM_KEYSTORE_PASSWORD`
- `BAYGYM_KEY_ALIAS`
- `BAYGYM_KEY_PASSWORD`

Depois basta criar uma tag (`git tag v1.0.0 && git push --tags`) ou acionar manualmente o workflow **Android Release APK**.

---

## Licenças de Assets 3D
Os 20 modelos anatômicos `.glb` em `public/models/` são provenientes do projeto open-source **OpenGym3D** sob licença **MIT** (consulte `public/models/LICENSE-opengym3d.txt`).
