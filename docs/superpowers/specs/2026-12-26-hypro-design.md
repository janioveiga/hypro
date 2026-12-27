# Documento de Design — Hypro (App Local-First de Hipertrofia em Malha Fechada)

**Data:** 2026-12-26  
**Status:** Pronto para aprovação do usuário (pós-Builder Check)  
**Nome proposto do App / Repositório:** **Hypro** (*Hipertrofia + Protocolo*) → `janioveiga/hypro` (`applicationId`: `com.janioveiga.hypro`)  
**Escopo / Tamanho:** Projeto completo em repositório separado (Fase 1: Android Release APK; Fase 2: iOS nativo + PWA)  
**Base Científica de Referência:** `janioveiga/protocolo-hipertrofia-2027` (`schema_version: 1.1.0`, retrocompatível na importação com `1.0.0`)

---

## 1. Intenção e o "Porquê"

Construir um aplicativo pessoal (para o criador e um pequeno círculo de pessoas) que transforma o sistema científico de treinamento em malha fechada do repositório `protocolo-hipertrofia-2027` em uma experiência diária **rápida, 100% local, offline-first, gamificada e tecnologicamente fluida**.

O protocolo científico já resolve o motor de decisão de treinamento (volume fracional, carga axial, Progressão Dupla, calibração de RIR, filtro dietético anti-ruído de 28–40 dias, separação entre `plano_base` e `override_temporario` de deload, e Gate Clínico de dor). O **Hypro** elimina o atrito diário fechando a malha no celular:

1. O usuário instala o APK, informa sua própria chave de API do Gemini (**BYOK**) e preenche a **Anamnese Inicial** (objetivo + meta/prazo, disponibilidade semanal por dia, duração diária, limitações e equipamentos).
2. O app envia a anamnese + catálogo fechado (≤ 50 exercícios) ao **Agente Protocolo** via API do Gemini e gera o `plano_ativo.json` (`v1.1.0`, `versao: 1`), que entra em vigor instantaneamente nas 6 abas diárias.
3. Diariamente, o usuário registra tudo **100% localmente** (sem depender de internet na academia).
4. A cada ciclo configurável (padrão **20 dias**, ou sob demanda ao alterar o perfil), o app envia agregados matemáticos pré-calculados localmente + resumo dos logs ao **Agente Protocolo**, exibe um **Relatório de Temporada** com o diff claro `vN → vN+1` e instaura automaticamente a nova versão após confirmação do usuário.

---

## 2. Objetivos, Não-Objetivos e Anti-Objetivos

### Objetivos (Goals)
- **Execução diária 100% local e offline-first:** treinos, timers (execução e descanso), cardio, hidratação, sono, autoavaliação, histórico, alertas locais e motor científico funcionam sem internet.
- **Economia real de tokens (BYOK):** chamadas pesadas do Agente Protocolo acontecem apenas na anamnese inicial, revisões periódicas (padrão 20 dias) e replanejamentos sob demanda; estimativa de macros por foto/texto e dicas opcionais do Avatar usam modelos rápidos e econômicos.
- **Arquitetura Híbrida (Determinístico + LLM):** toda matemática (`e1RM_ajustado_RIR`, volume direto/sinergista, carga axial, regressão linear de peso, detector de platô intra-séries, validação de JSON Schema) roda localmente em código tipado com TDD — nunca delegada ao LLM.
- **Visualização 3D objetiva dentro de catálogo fechado (≤ 50 exercícios):** modelos `.glb` objetivos gratuitos onde disponíveis + mapa anatômico técnico objetivo onde não existir `.glb` gratuito.
- **UI gamificada, vibrante e dinâmica:** base Preto e Branco de alto contraste com cores vivas dinâmicas (reagindo ao estado fisiológico), animações fluidas e Avatar/Assistente estilo cartoon — mantendo separação estrita do visual **objetivo** do viewer 3D de exercícios.
- **Flexibilidade real na academia e na rotina:** suporte a reordenação de exercícios, séries puladas/extras, conclusão direta, **troca pontual de exercício em 1 sessão** (máquina quebrada/ocupada) e **botão de replanejar com o agente** ao mudar disponibilidade/rotina nas Configurações.
- **Portabilidade sem backend:** Exportar e Importar backup completo (`.json`) em 1 toque (excluindo sempre a chave de API do Gemini).
- **Distribuição Android segura para atualizações:** build **Release assinado** com `applicationId` fixo desde o 1º APK para atualizar por cima sem perder os dados locais no SQLite.

### Não-Objetivos (Non-Goals)
- **Zero backend / servidor central / login / nuvem proprietária:** persistência 100% no dispositivo.
- **Múltiplos perfis no mesmo celular:** 1 perfil por instalação.
- **Variáveis explicitamente removidas do escopo:**
  - Ciclo menstrual (`ciclo_menstrual_*`);
  - Passos diários / NEAT (`passos_diarios`);
  - Outros suplementos além de **Creatina Monohidratada** (sem Whey Protein ou outros).
- **Obrigatoriedade de balança ou fita métrica:** peso em jejum e cintura são campos **opcionais** na Autoavaliação (se ausentes/insuficientes, apenas ajustes calóricos congelam).
- **Modelos 3D cartoon ou pagos:** apenas visualizações objetivas gratuitas.
- **Troca automática de exercício em Dor Zona Vermelha (`≥ 5/10` ou *red flags*):** proibido pelo Gate Clínico.

### Anti-Objetivos (O que caracterizaria fracasso)
- **Atrito na academia:** perder cronômetro de descanso ao bloquear a tela, precisar das duas mãos entre séries ou travar sem 4G.
- **Alertas clínicos invasivos:** pop-ups gigantes ou bloqueios duros — o Gate Clínico exibe apenas **avisos discretos** na UI, preservando o rigor clínico nos dados e na revisão.
- **Gamificação anti-científica:** premiar falha muscular em compostos, pular descanso ou usar `Concluir Direto` como atalho de XP.
- **Corrupção de protocolo pelo LLM:** aceitar JSON fora do schema `v1.1.0`, `exercicio_id` fora do catálogo, soma semanal inconsistente ou exercício bloqueado re-prescrito.

---

## 3. Restrições (Constraints)

1. **Repositório separado:** código do app em repositório independente (proposto: `janioveiga/hypro`, recomendado **privado** para uso pessoal/amigos e maior liberdade de empacotamento; confirmável antes da criação).
2. **Assinatura Android Release desde o Build #1:** `applicationId` fixo (`com.janioveiga.hypro`) e keystore persistente (local/GitHub Actions Secrets) para permitir atualizações in-place sem perda de dados SQLite.
3. **Chave API BYOK segura:** armazenada no Android Keystore via plugin Capacitor; **nunca** exportada em backups, logs ou prompts.
4. **Privacidade nas chamadas Gemini:** `store: false` por padrão na Interactions API (`@google/genai`).
5. **Catálogo fechado:** no máximo **50 exercícios canônicos**.
6. **Sincronização de Schema (`v1.1.0`) e Retrocompatibilidade (`v1.0.0`):**
   - *[Decisão técnica proposta]* O app embarca sua própria cópia versionada de `plano_ativo.schema.json` (`v1.1.0`) sincronizada com `janioveiga/protocolo-hipertrofia-2027` (que o criador atualiza no repo do agente).
   - *[Decisão técnica proposta]* Caso o usuário importe um `plano_ativo.json` legado `v1.0.0` (com IDs prefixados por sessão como `push_supino_reto`), o app preenche defaults seguros (`intervalo_revisao_dias = 20`, `hidratacao_meta_ml`, `fibras_g`) e executa exercícios não-mapeados com o **fallback anatômico objetivo** até que a próxima revisão normalize para os IDs canônicos do catálogo.

---

## 4. Abordagens Consideradas e Decisão

| Abordagem | Stack Principal | Prós | Contras / Trade-offs |
|---|---|---|---|
| **1. React + TypeScript + Capacitor + Three.js (Escolhida)** | React + TS + Vite + Tailwind + Framer Motion + Three.js + Capacitor + SQLite + `@google/genai` | Three.js nativo para `.glb` objetivos (mesma base do OpenGym3D); SDK oficial `@google/genai` + `Ajv` para JSON Schema; APK Android Release nativo + atalho PWA para iOS; inspeção visual e WebGL direta no Chrome DevTools durante o build. | Exige cuidado de performance em WebView (pausar canvas 3D fora de foco, `.glb` leves); timers em background dependem de timestamps persistidos + notificações locais Capacitor. |
| **2. Flutter Nativo** | Flutter/Dart + Drift (SQLite) + Rive + WebView 3D + REST Gemini | 120fps Impeller e Foreground Service nativo de primeira linha. | 3D `.glb` exige ponte WebView; sem SDK oficial `@google/genai` BYOK (cliente REST manual); iOS para amigos exige Mac/CI + Apple Developer. |
| **3. React Native + Expo** | React Native + Expo + SQLite + Reanimated + Filament/WebView | EAS Build compila iOS na nuvem sem Mac. | Engine 3D `.glb` tem maior atrito com New Architecture; sem atalho PWA; complexidade extra para Android-first. |

**Decisão confirmada pelo usuário:** **Abordagem 1 (React + TypeScript + Vite + Capacitor + Three.js + SQLite)**.

---

## 5. Arquitetura do Sistema

```mermaid
flowchart TB
    UI["UI Gamificada P&B + Cores Dinâmicas\n(React + Tailwind + Framer Motion + Avatar Cartoon)"]
    V3D["Visualizador 3D Objetivo\n(Three.js .glb + Fallback Mapa Anatômico)"]

    subgraph Core["Camada de Domínio Local (TypeScript Puro + TDD)"]
        PR["Plan Resolver\n(plano_base + semana dinâmica + override_temporario)"]
        ME["Metrics Engine\n(e1RM_RIR, volume direto/efetivo/não-verificado,\nplatô RIR, OLS peso, aderências)"]
        PG["Pain Gate\n(Semáforo discreto 0-2 / 3-4 / >=5 + liberação manual)"]
        GE["Gamification Engine\n(XP de Precisão + XP mínimo Concluir Direto)"]
        SV["Schema & Math Validator\n(Ajv v1.1.0 + compat v1.0.0 + somas exatas + catálogo <=50)"]
    end

    subgraph Data["Persistência 100% Local"]
        DB[("SQLite Nativo\n(@capacitor-community/sqlite)\n+ Adapter Web/IndexedDB")]
        KS[("Secure Storage\n(Android Keystore — API Key BYOK)")]
        BK["Export / Import\nSnapshot JSON (sem API Key)"]
    end

    subgraph AI["Camada Gemini BYOK (@google/genai, store: false)"]
        PA["Agente Protocolo\n(Anamnese, Revisão Periódica e Replanejamento de Perfil)"]
        MV["Visão / Texto de Macros\n(Estimativa + Fila Offline)"]
        AV["Avatar / Assistente\n(Análises simples — somente leitura)"]
    end

    UI --> V3D
    UI --> Core
    UI --> Data
    Core --> DB
    Core --> AI
    AI --> KS
    AI --> SV
    SV --> DB
    DB <--> BK
```

### 5.1 Camada de Dados Local (SQLite)

Uso de `@capacitor-community/sqlite` no Android (e adapter IndexedDB/`sql.js` no navegador para dev/PWA) atrás de uma interface única `StorageRepository`.

**Tabelas principais:**
1. `user_profile` — anamnese completa (`objetivo_principal`, `meta_objetivo_json`, idade, peso inicial opcional, altura, sexo, `nivel_experiencia`, `disponibilidade_dias_semana_lista_json`, `duracao_sessao_min_json`, `duracao_por_dia_min_json`, `janela_horario_preferencial`, equipamentos, limitações, `intervalo_revisao_dias` padrão `20`, `data_inicio_creatina`, modelos Gemini configurados).
2. `plan_versions` — histórico imutável (`version`, `schema_version`, `created_at`, `next_review_date`, `trigger_event`: `planejamento_inicial | revisao_periodica | replanejamento_perfil`, `plan_json`, `report_markdown`, `summary_diff_markdown`, `is_active`).
3. `exercise_catalog` — catálogo fechado (≤ 50 exercícios): `exercicio_id`, `nome`, `grupo_primario`, `grupos_sinergistas_json`, `padrao_movimento`, `carga_axial`, `equipamento`, `glb_asset_path` (nullable), `has_3d_model`, `muscle_map_key`, `default_cues`.
4. `workout_sessions` — `id`, `date`, `plan_version`, `sessao_id`, `started_at`, `finished_at`, `tempo_total_treino_min`, `override_type_applied`, `status` (`in_progress | completed | abandoned`).
5. `exercise_executions` — `id`, `session_id`, `exercicio_id` (prescrito), `substituted_exercicio_id` (nullable — quando há **troca pontual de 1 sessão**), `substitution_reason` (nullable), `ordem_prescrita`, `ordem_executada`, `concluido_direto` (bool), `prescribed_sets`, `prescribed_reps_min`, `prescribed_reps_max`, `prescribed_rir_min`, `prescribed_rir_max`, `prescribed_rest_seg`.
6. `set_logs` — `id`, `exercise_execution_id`, `set_index`, `tipo_serie` (`aquecimento | trabalho | calibracao`), `status_serie` (`concluida | pulada | extra`), `carga_kg`, `reps_feitas`, `rir_real`, `tempo_execucao_serie_seg`, `descanso_real_seg`, `amplitude_rom` (`completa | parcial | comprometida`), `fadiga_alta_serie` (bool), `dor_0_10` (nullable), `red_flags_json` (nullable), `started_at`, `finished_at`.
7. `clinical_flags` — *[Decisão técnica proposta]* rastreio local discreto de alertas clínicos intra-ciclo e desbloqueios manuais (`exercicio_id`, `status`: `alerta_amarelo | alerta_vermelho | liberado_manualmente`, `updated_at`, `note`).
8. `cardio_logs` — `id`, `date`, `is_alternativo`, `modalidade`, `intensidade` (`Z2 | moderada | alta`), `impacto` (`baixo | moderado | alto`), `relacao_treino` (`antes | pos | separado_3h+ | descanso`), `duracao_meta_min`, `duracao_real_seg`, `tempo_prolongado_seg`, `started_at`, `finished_at`.
9. `meal_logs` — `id`, `date`, `logged_at`, `nome_refeicao`, `carboidrato_g`, `fibras_g`, `proteina_g`, `gordura_g`, `calorias_kcal`, `origem_registro` (`manual | foto_gemini | texto_gemini | favorito`), `confianca_ia` (nullable), `itens_json`.
10. `meal_favorites` — refeições recorrentes para registro em 1 toque.
11. `pending_ai_queue` — fila local offline de fotos/textos de refeições aguardando conexão.
12. `hydration_logs` — `id`, `date`, `logged_at`, `agua_ml`, `modo_registro` (`copos | estimativa_fim_dia`).
13. `sleep_logs` — `id`, `date` (único/dia), `horas_sono`, `qualidade_sono` (`1–5`), `observacao`.
14. `daily_checkins` — `id`, `date` (único/dia), `fadiga_1_5`, `nota_excecao_tipo` (`nenhuma | doenca | viagem | semana_atipica | outra`), `nota_excecao_texto`, `creatina_tomada` (bool), `peso_jejum_kg` (nullable / opcional), `cintura_cm` (nullable / opcional).
15. `gamification_state` & `gamification_events` — XP, nível, streaks, conquistas e histórico.
16. `avatar_insights` — histórico local de avisos/análises curtas.

**Backup (Exportar / Importar):**
- Snapshot único `hypro-backup-YYYY-MM-DD.json` com `backup_version`, timestamp e dump completo das tabelas acima (**nunca** inclui a chave API do Gemini).
- Importação valida schema/versão, mostra prévia quantitativa e aplica restauração atômica em transação SQLite (`@capacitor/filesystem` + `@capacitor/share` no Android).

---

## 6. Motor Científico Determinístico (`src/core/engine/`)

Toda lógica matemática e de validação roda localmente em TypeScript puro, 100% coberta por TDD (Vitest):

1. **Resolução Diária do Plano (`planResolver`):**
   - Resolve semana atual do mesociclo e aplica `metas_semanais_dinamicas[semana].ajustes_series_por_exercicio`.
   - *[Decisão técnica proposta]* Suporta tanto chave qualificada `"<sessao_id>:<exercicio_id>"` (quando o mesmo exercício canônico aparece em 2 sessões da semana com deltas diferentes) quanto chave simples `"<exercicio_id>"` (aplicada a cada ocorrência).
   - Aplica `override_temporario` dentro de `[data_inicio, data_fim]` e reverte automaticamente após `data_fim` (`auto_reverter === true`) sem mutar `plano_base`.
   - Calcula cargas sugeridas das séries de aquecimento (`50% / 70% / 85%`) pela última carga de trabalho registrada naquele `exercicio_id` canônico.
   - *[Decisão técnica proposta]* Resolve em quais dias exibir os cards de Cardio usando `cardio_prescricao.dias_sugeridos` (se presente), com fallback para dias `"descanso_cardio"` em `dias_semana_mapa` + dias de treino de superiores até completar `frequencia_semanal`.

2. **Métricas, Desvios e Semântica de `Concluir Direto` / Troca Pontual (`metricsEngine`):**
   - `e1RM_ajustado_RIR = carga_kg * (1 + (reps_feitas + rir_real) / 30)` — estritamente sobre `tipo_serie === "trabalho"`, `status_serie !== "pulada"` e `concluido_direto === false` (excluindo 1ª sessão pós-salto de carga).
   - **`Concluir Direto`:** conta como presença na aderência de sessão e é enviado ao Agente de Revisão em um balde separado **`volume_nao_verificado_series`** (nunca misturado ao volume verificado com telemetria nem ao `e1RM`/RIR/Progressão Dupla).
   - **Troca Pontual (1 sessão):** quando `substituted_exercicio_id != null`, o volume das séries feitas é creditado ao `grupo_primario` e `grupos_sinergistas` do exercício executado (mantendo o volume semanal real do músculo), sem contaminar o histórico de `e1RM` ou Progressão Dupla do exercício originalmente prescrito — e enviado como campo `troca_pontual` no resumo da revisão.
   - **Progressão Dupla:** dispara alerta *"Pronto para subir carga!"* apenas quando todas as séries válidas prescritas fecham `>= reps_alvo_max` dentro do `rir_alvo` com `amplitude_rom === "completa"`.
   - **Detector de Platô Intra-Séries (Subestimação de RIR):** sinaliza `>= 3` séries seguidas com reps idênticas, mesma carga, descanso adequado e `1–2 RIR` por `>= 2` sessões seguidas.
   - **Contabilidade de Volume & Desvios:** calcula volume direto, volume efetivo (`diretas + 0.5 * sinergistas`), `carga_axial: "alta"`, séries `puladas` e séries `extras` (extras entram no volume realizado auditado, nunca no `plano_base`).
   - **Aderências separadas (`null` vs `0`):** `aderencia_registro` separada de `aderencia_meta`.
   - **Tendência de Peso (Opcional):** OLS × 7 dias em janela de 28–40 dias quando há `>= 3` pesagens/semana; se ausente/insuficiente, marca `peso_status: "insuficiente_congelar_calorias"`.
   - **Medidor em Tempo Real na Série:** indica quão próxima a série recém-registrada ficou do protocolo (reps, RIR, ROM, descanso).

3. **Gate Clínico de Dor (`painGate` — Discreto na UI, Seguro no Ciclo):**
   - `0–2/10`: Verde (sem aviso).
   - `3–4/10` (≥ 2 sessões consecutivas): aviso discreto (chip/banner suave) sugerindo atenção biomecânica.
   - `≥ 5/10` ou *red flags*: aviso discreto destacado em cor coral recomendando interromper o exercício e procurar avaliação clínica.
   - **Sem travamento automático:** o app nunca bloqueia/trava o exercício na marra. Se o usuário decidir não fazer mais um exercício (por dor ou preferência), pode **desativá-lo manualmente** com 1 toque (e **reativá-lo** quando quiser) nas Configurações ou no card do exercício — o que entra em `exercicios_bloqueados` na próxima revisão/replanejamento.

4. **Validação Rígida (`schemaValidator`):**
   - Valida contra `plano_ativo.schema.json` (`v1.1.0`) via `Ajv` + invariantes matemáticas (somas exatas por `grupo_primario` na base e em cada semana dinâmica, dias dentro de `disponibilidade_dias_semana_lista`, duração ≤ `duracao_por_dia_min`, todos `exercicio_id` no catálogo fechado e fora de `exercicios_bloqueados`, `suplementacao_diaria` restrita a Creatina).
   - Até **2 tentativas automáticas de auto-reparo** enviando os erros exatos de validação ao Gemini.

5. **Gamificação de Precisão (`gamificationEngine`):**
   - **XP Completo + Bônus de Precisão:** premiado por cumprir descanso alvo (±20%), acertar faixa de RIR, manter `amplitude_rom === "completa"`, executar série de calibração, bater sono/hidratação/macros/creatina e respeitar deload.
   - **`Concluir Direto`:** concede apenas **XP mínimo de presença** (sem bônus de precisão), evitando transformar atalhos em farm de XP.

---

## 7. Integração com a API do Gemini (BYOK)

- **SDK:** `@google/genai` (`>= 3.8.0`), Interactions API (`ai.interactions.create(...)`) com `store: false` por padrão.
- **Modelos (configuráveis nas Configurações):**
  - **Agente Protocolo** (`planejamento_inicial`, `revisao_20_dias`, `replanejamento_perfil`): padrão **`gemini-4-neon`** (opções: `gemini-4-carbon` ou `gemini-helium`).
  - **Visão/Texto de Macros** e **Avatar/Assistente**: padrão **`gemini-helium`** (opção econômica: `gemini-3.5-flash-lite`).
- **3 Serviços Isolados:**
  1. `protocolAgentService`:
     - *Anamnese Inicial:* gera `plano_ativo.json` (`v1.1.0`, `versao: 1`) + resumo executivo.
     - *Revisão Periódica (`intervalo_revisao_dias`):* recebe `plano_ativo.json` (`vN`) + agregados pré-calculados + resumo dos logs (incluindo `volume_nao_verificado_series` e `troca_pontual`) + catálogo fechado → gera Relatório Técnico, `plano_ativo.json` (`vN+1`) validado e resumo de alterações (`diff`).
     - *Replanejamento de Perfil Sob Demanda:* acionado quando o usuário altera disponibilidade semanal/diária, equipamentos, objetivo ou limitações nas Configurações e confirma **"Atualizar protocolo com o Agente"** → preserva `estado_controle` e histórico de cargas, gera `vN+1` (`tipo_evento: "replanejamento_perfil"`) com tela de diff antes de aplicar.
  2. `macroVisionService`: foto comprimida (JPEG) e/ou texto natural → JSON `{ itens[], carboidrato_g, fibras_g, proteina_g, gordura_g, calorias_kcal, confianca, observacao_curta }`.
  3. `avatarAssistantService`: recebe resumo leve dos últimos 3–7 dias → devolve dicas/avisos curtos (**somente leitura** — nunca altera `plano_ativo.json`).

---

## 8. Experiência do Usuário, Visual e Fluxo das 6 Abas

### 8.1 Linguagem Visual Dupla
- **Interface & Avatar (P&B + Cores Vivas Dinâmicas + Cartoon Moderno):** base Preto (`#0B0B0F`) e Branco (`#FAFAFA`), alto contraste, animações elásticas (Framer Motion) e Avatar Cartoon reativo no cabeçalho. A cor vibrante de destaque alterna dinamicamente conforme o estado fisiológico (Verde-Lima = recuperação ótima; Laranja Elétrico = Progressão Dupla / PR; Violeta = Semana de Calibração; Ciano = Deload ativo; Âmbar/Coral discreto = atenção de sono/dor).
- **Visualizador de Exercícios 3D (100% Objetivo / Técnico):** modelo anatômico limpo `.glb` com rotação 360°, `Play/Pause`, velocidade (`0.5x | 1x`) e destaque objetivo de músculos primários e sinergistas. Exercícios sem `.glb` gratuito usam **mapa muscular anatômico vetorial objetivo** (frente/costas) + observações biomecânicas.

### 8.2 Fluxos Principais
- **Onboarding:** inserção/validação da chave Gemini (ou importar backup `.json`) → Wizard de Anamnese (incluindo objetivo, grade semanal Seg–Dom, duração por dia, intervalo de revisão e creatina) → geração animada do plano `v1` → entrada direta no painel diário.
- **6 Abas Diárias:**
  1. **Treino:** sessão do dia, lista reordenável (`ordem_prescrita` vs `ordem_executada`), card com 3D objetivo + notas + badge Progressão Dupla, ações **`Iniciar`**, **`Concluir Direto`** (XP mínimo) e **`Trocar só hoje`** (picker filtrado pelo mesmo `grupo_primario` no catálogo ≤ 50). No fluxo guiado: aquecimentos calculados (puláveis) → séries de trabalho/calibração (puláveis ou com séries extras) → timer de execução → ao finalizar série, **timer de descanso inicia imediatamente** (tempo preenchendo conta como descanso; persiste timestamp + notificação/vibração local; pode ultrapassar a meta) enquanto o usuário preenche em 1 mão Carga, Reps, RIR, Amplitude (ROM), "Muito cansado" e campo retrátil opcional de Dor (`0–10` + *red flags*), com medidor de proximidade do protocolo em tempo real.
  2. **Cardio:** cards do cardio prescrito (com timer pausável/retomável em background e opção de **Prolongar**) + botão **Cardio Alternativo** (`is_alternativo: true`) com o mesmo fluxo e `relacao_treino` inferida automaticamente.
  3. **Macros:** barras/anéis de Kcal, Proteína, Carboidratos, Gorduras e **Fibras (`fibras_g`)** + entrada em 3 velocidades: **Foto (Gemini Vision + fila offline)**, **Texto natural (Gemini)** e **Manual / Favoritos / Copiar de ontem**.
  4. **Hidratação:** gráfico animado vs. `hidratacao_meta_ml` + histórico 7 dias + adição por copos (`+200 / +300 / +500 ml` / livre) ou **Estimativa do fim do dia**.
  5. **Sono:** horas estimadas vs. meta + qualidade do sono (`1–5`) + tendência semanal.
  6. **Autoavaliação (& Histórico):** fadiga diária (`1–5` com âncoras fixas), tag `nota_excecao`, check diário de **Creatina**, campos **opcionais** de Peso em jejum e Cintura, acesso ao **Histórico Completo** destacando claramente itens **não preenchidos** (*missing data*), desvios de protocolo, versões anteriores e gestão de **Exercícios Bloqueados** (desbloqueio manual).
- **Configurações & Revisão:** gestão da API Key (Keystore), seletor de modelos Gemini, edição de perfil/disponibilidade com botão **"Atualizar protocolo com o Agente"**, intervalo de revisão configurável, **Exportar/Importar Backup JSON**, e tela interativa **Season Recap** para revisar e instaurar `vN → vN+1`.

---

## 9. Catálogo Fechado (≤ 50 Exercícios) e Assets 3D Gratuitos

- Catálogo canônico com **45–50 exercícios** cobrindo os 9 grupos musculares canônicos (pesos livres, máquinas, cabos e peso corporal para viabilizar trocas biomecânicas e substituições pontuais).
- Curadoria estrita de `.glb` gratuitos e objetivos (OpenGym3D / Mesh2Motion CC0 / animações abertas verificadas), otimizados (~50–250 KB) e embutidos em `public/models/` para funcionamento 100% offline. Onde não houver `.glb` gratuito verificado, `has_3d_model: false` ativa o mapa anatômico objetivo.

---

## 10. Ambiente de Desenvolvimento (Skills, Subagentes, Plugins e Release Android)

- **Skills:** `writing-plans`, `test-driven-development`, `subagent-driven-development`, `verification-before-completion`, `modern-web-guidance`, `web-app-development`, `gemini-api-dev`, `a11y-debugging`.
- **Plugins / MCPs:** `chrome-devtools` MCP (auditoria mobile + WebGL 3D), `gemini-api` MCP, `github` CLI (`gh`).
- **Subagentes especializados no build:**
  1. *Core Científico & SQLite* (`exercise_catalog`, `schemaValidator`, `planResolver`, `metricsEngine`, `painGate`, `gamificationEngine`, SQLite + Export/Import + suíte TDD Vitest);
  2. *Integração Gemini BYOK* (`@google/genai`, prompts versionados `v1.1.0`, fila offline, auto-reparo de schema);
  3. *UI Gamificada, Fluxo de Treino & 3D Viewer* (tema dinâmico P&B + neon, Avatar cartoon, 6 abas, troca pontual, timers e Three.js + mapa anatômico);
  4. *Empacotamento Android Release (Capacitor)* (plugins nativos, configuração de assinatura Release + workflow de build `.apk`).

---

## 11. O Que Fica a Cargo do Implementador (Builder Discretion)

- Organização interna de pastas, gerenciador de estado leve (Zustand vs Context) e roteamento.
- Escolha entre `three` puro encapsulado vs `@react-three/fiber` (priorizando estabilidade e peso no WebView Android).
- Pacote específico de plugin Capacitor para Android Keystore compatível com a versão instalada do Capacitor.
- Curvas exatas de animação, tabela numérica exata de XP/níveis/medalhas e microcopy PT-BR do Avatar.
- Lista final de quais exercícios dos ≤ 50 recebem `.glb` empacotado conforme verificação de licença na coleta de assets.
- Estratégia de compressão JPEG no cliente antes do envio de fotos de refeição ao Gemini.
