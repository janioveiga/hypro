# GymBay 3.23 — Timer Global de Treino, Pausa, Interrupção com Reversão e Série Avulsa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar controle explícito de início do treino com cronômetro global persistente (`Pausar`/`Retomar`, `Encerrar`, `Interromper` com exclusão transacional + reversão de XP) e aviso com opção de `Iniciar treino` ou `Iniciar série sem registrar o treino` (modo avulso 100% em memória, sem gravação no banco).

**Architecture:** O timer global vive na própria `WorkoutSessionLog` via campos opcionais (`paused_at`, `accumulated_paused_ms`) para rodar em paralelo ao `ActiveTimerSnapshot` (série/descanso/cardio) e manter 100% de compatibilidade com backups antigos. A interrupção usa `deleteWorkoutSession` transacional no SQLite (`executeSet`) e atômico no IndexedDB (`writeSnapshot`), removendo a árvore inteira da sessão (`set_logs` → `exercise_executions` → `workout_sessions` → `active_timers` da sessão) e revertendo apenas os `gamification_events` vinculados àquele `session_id`. A série sem registrar o treino roda em estado efêmero dentro do `ActiveExerciseRunner`, sem qualquer escrita na store ou no banco.

**Tech Stack:** React 19, TypeScript 5.8, Zustand 5 (`useShallow`), Vitest 3 + Testing Library, Capacitor SQLite + IndexedDB, Ajv (validação de backup), Playwright (verificação visual).

**Spec:** `docs/superpowers/specs/2026-12-31-global-workout-timer-design.md`

## Global Constraints

- 100% local-first / offline-first; zero backend e zero novos pacotes npm.
- Todos os cronômetros calculados a partir de timestamps ISO persistidos (`started_at`, `paused_at`, `accumulated_paused_ms`) para sobreviver a reload e tela bloqueada.
- Compatibilidade total com backups pré-3.23: todo campo novo em `workout_sessions` e `gamification_events` é opcional e validado via `withOptional` em `src/core/storage/backupRecords.ts`; zero `ALTER TABLE` no SQLite.
- Aviso explícito ao usuário em português de que **"essa série não será registrada no banco"** tanto no diálogo de confirmação quanto na faixa do modo avulso.
- Preservar acessibilidade (`<dialog>` nativo, `useReturnFocus`, `Escape`, botão Voltar do Android em `src/App.tsx`), os 3 modos de animação (`Mínimo`/`Máximo`/`Ultra`), `elevation.css`, `.clinical-studio` isolado e zero vazamento de `.agents/rules/gymbay-ux-checklist.md` ou `.superpowers/`.
- Versionamento final único em `3.23` (`versionCode 126`) após revisão independente e verificação visual.

## Review Focus

1. **Interromper treino após registrar água/refeição/sono no mesmo dia:** reverter o XP da sessão NÃO pode remover eventos de outros hábitos do dia nem zerar `current_streak_days`/`last_active_date` se houver outro evento no mesmo dia (`Task 3`).
2. **Interromper treino após registrar dor >= 3 na sessão descartada:** `clinical_flags` gravada somente pela sessão interrompida deve ser reconciliada/removida sem apagar alertas legítimos de sessões anteriores (`Task 2` e `Task 3`).
3. **Finalizar treino enquanto ele está pausado:** o tempo desde `paused_at` até `finished_at` precisa ser descontado do `tempo_total_treino_min`, não somado como treino ativo (`Task 1` e `Task 3`).
4. **Série avulsa ("sem registrar no banco") seguida de fechamento ou troca de aba:** zero escrita em `workout_sessions`, `exercise_executions`, `set_logs`, `active_timers`, `clinical_flags` ou `gamification_events`, e backup continua 100% válido (`Task 4`).
5. **Diálogo de confirmação (`Interromper` e `Treino não iniciado`) sob tecla `Escape`, botão Voltar do Android e retorno de foco:** fechar qualquer diálogo via `Escape` ou `backButton` deve restaurar o foco ao acionador sem acionar saída do app (`Task 4`).

---

### Task 1: Tipos, cálculo de tempo com pausa e schema de backup retrocompatível

**Files:**
- Modify: `src/core/types/logs.ts`
- Modify: `src/core/engine/metricsEngine.ts`
- Modify: `src/core/engine/history.ts`
- Modify: `src/core/storage/backupRecords.ts`
- Modify: `src/core/storage/dataDictionary.ts`
- Test: `tests/core/workoutTimerSchema.test.ts`

**Interfaces:**
- Produces:
  - `WorkoutSessionLog.paused_at?: string | null` e `WorkoutSessionLog.accumulated_paused_ms?: number` (`src/core/types/logs.ts`)
  - `GamificationEvent.session_id?: string | null` (`src/core/types/logs.ts`)
  - `computeWorkoutElapsedMs(session: Pick<WorkoutSessionLog, 'started_at' | 'finished_at' | 'paused_at' | 'accumulated_paused_ms'>, nowMs?: number): number` (`src/core/engine/metricsEngine.ts`)
  - `formatWorkoutClock(elapsedMs: number): string` (`src/core/engine/metricsEngine.ts`) — `MM:SS` abaixo de 1h, `H:MM:SS` a partir de 1h.

- [ ] **Step 1: Write failing tests in `tests/core/workoutTimerSchema.test.ts`**

Test cases:
- `computeWorkoutElapsedMs` retorna tempo ativo descontando `accumulated_paused_ms` enquanto rodando, congela no `paused_at` enquanto pausado, e desconta a pausa final se `finished_at` ocorrer enquanto pausado (nunca retorna `< 0`).
- `formatWorkoutClock` formata `0` → `"00:00"`, `125_000` → `"02:05"`, `3_661_000` → `"1:01:01"`.
- `historyWorkoutTime` reconhece `tempo_total_treino_min` já descontado de pausas sem confundir com wall-time bruto em sessões normais.
- `validateBackupEnvelope` aceita tanto backup antigo (sem `paused_at`, `accumulated_paused_ms`, `session_id`) quanto backup 3.23 (com esses campos preenchidos e `null`), e rejeita tipos inválidos (ex.: `accumulated_paused_ms: -5` ou string).

- [ ] **Step 2: Run test to verify RED**

Run: `npx vitest run tests/core/workoutTimerSchema.test.ts`
Expected: FAIL (`computeWorkoutElapsedMs` / `formatWorkoutClock` not defined; backup schema rejects new fields).

- [ ] **Step 3: Implement types, engine helpers and backup schema**

- Em `src/core/types/logs.ts`: adicionar `paused_at?: string | null; accumulated_paused_ms?: number;` em `WorkoutSessionLog` e `session_id?: string | null;` em `GamificationEvent`.
- Em `src/core/engine/metricsEngine.ts`: exportar `computeWorkoutElapsedMs` e `formatWorkoutClock` (também re-exportar em `src/core/engine/index.ts` se existir barrel).
- Em `src/core/engine/history.ts`: ajustar `elapsedMinutes` em `historyWorkoutTime` usando `computeWorkoutElapsedMs(session, Date.parse(session.finished_at))`.
- Em `src/core/storage/backupRecords.ts`: envolver `workout_sessions` com `withOptional(..., { paused_at: timestampOrNull, accumulated_paused_ms: { type: 'number', minimum: 0 } })` e `gamification_events` com `withOptional(..., { session_id: nullable(id) })`.
- Em `src/core/storage/dataDictionary.ts`: documentar `accumulated_paused_ms` e `session_id` (caso ausentes).

- [ ] **Step 4: Run test to verify GREEN**

Run: `npx vitest run tests/core/workoutTimerSchema.test.ts tests/core/backupService.test.ts`
Expected: PASS.

---

### Task 2: Exclusão transacional de sessão no SQLite e IndexedDB (`deleteWorkoutSession`)

**Files:**
- Modify: `src/core/storage/types.ts`
- Modify: `src/core/storage/webStorageAdapter.ts`
- Modify: `src/core/storage/sqliteAdapter.ts`
- Test: `tests/core/workoutSessionDelete.test.ts`

**Interfaces:**
- Consumes: `WorkoutSessionLog`, `GamificationState`, `ClinicalFlagRecord` (`src/core/types/logs.ts`, `src/core/storage/types.ts`)
- Produces:
  ```ts
  export interface WorkoutSessionDeleteOptions {
    clearActiveTimer?: boolean;
    gamificationState?: GamificationState;
    removeGamificationEventIds?: string[];
    clinicalFlagsToReplace?: ClinicalFlagRecord[];
  }
  // Em HyproRepository:
  deleteWorkoutSession(sessionId: string, options?: WorkoutSessionDeleteOptions): Promise<void>;
  ```

- [ ] **Step 1: Write failing tests in `tests/core/workoutSessionDelete.test.ts`**

Test cases:
- `WebHyproRepository.deleteWorkoutSession(sessionId, options)` remove atomicamente a sessão, todas as suas `exercise_executions`, todos os seus `set_logs`, limpa `active_timer` quando `clearActiveTimer: true`, remove apenas os `gamification_events` listados em `removeGamificationEventIds`, atualiza `gamification_state` e substitui `clinical_flags` quando fornecido — preservando integralmente outras sessões, séries, hábitos e eventos.
- `exportSnapshot()` + `validateBackupRelationships` após `deleteWorkoutSession` passa sem nenhum registro órfão.
- `SqliteHyproRepository.deleteWorkoutSession` executa todas as operações via `db.executeSet(..., true)` em transação única (verificado com mock leve do driver SQLite confirmando statements SQL de `DELETE` para `set_logs`, `exercise_executions`, `workout_sessions`, `active_timers`, `gamification_events`, `clinical_flags` e `INSERT OR REPLACE` de `gamification_state` / `clinical_flags`).

- [ ] **Step 2: Run test to verify RED**

Run: `npx vitest run tests/core/workoutSessionDelete.test.ts`
Expected: FAIL (`deleteWorkoutSession is not a function`).

- [ ] **Step 3: Implement `deleteWorkoutSession` in `types.ts`, `webStorageAdapter.ts` and `sqliteAdapter.ts`**

- `webStorageAdapter.ts`: dentro de `queueWrite`, filtrar `workout_sessions`, `exercise_executions`, `set_logs` (pelos `executionIds` da sessão), opcionalmente `active_timer = null`, `gamification_events`, `gamification_state` e `clinical_flags`, gravando um único `writeSnapshot(...)`.
- `sqliteAdapter.ts`: buscar `id` das `exercise_executions` da sessão, montar array de statements e executar com `await db.executeSet(statements, true)` (transação atômica única).

- [ ] **Step 4: Run test to verify GREEN**

Run: `npx vitest run tests/core/workoutSessionDelete.test.ts`
Expected: PASS.

---

### Task 3: Ciclo de vida na store (`startWorkoutSession`, `toggleWorkoutPause`, `finishWorkoutSession` com pausas e `abandonWorkoutSession` com reversão de XP e `clinical_flags`)

**Files:**
- Modify: `src/state/useBayGymStore.ts`
- Test: `tests/ui/workoutSessionStore.test.ts`

**Interfaces:**
- Consumes: `computeWorkoutElapsedMs` (`Task 1`), `HyproRepository.deleteWorkoutSession` (`Task 2`)
- Produces em `BayGymState`:
  - `startWorkoutSession: (sessaoIdOverride?: string) => Promise<WorkoutSessionLog | null>`
  - `toggleWorkoutPause: () => Promise<WorkoutSessionLog | null>`
  - `abandonWorkoutSession: () => Promise<void>`
  - `awardXp(..., options?: { sessionId?: string })` (retrocompatível)

- [ ] **Step 1: Write failing tests in `tests/ui/workoutSessionStore.test.ts`**

Test cases:
- `startWorkoutSession` cria sessão `in_progress` com `paused_at: null`, `accumulated_paused_ms: 0`, sem abrir `activeExerciseExecutionId`.
- `toggleWorkoutPause` pausa a sessão (`paused_at` preenchido) e também pausa um `activeTimer` de `workout_set`/`workout_rest` da sessão; ao chamar novamente, limpa `paused_at`, acumula o intervalo em `accumulated_paused_ms` e retoma o `activeTimer` da sessão (sem tocar em timer de `cardio`).
- `finishWorkoutSession` desconta `accumulated_paused_ms` (e pausa em andamento caso finalize pausado) ao calcular `tempo_total_treino_min`.
- `abandonWorkoutSession` apaga sessão, execuções, séries e `activeTimer` da sessão; reverte exatamente o XP ganho nas séries/conclusões diretas da sessão (recalculando `level`), **mantém intactos** XP/eventos/streak de `hidratacao`/`macros` registrados durante a sessão, e quando não há outros eventos no dia restaura `last_active_date` e `current_streak_days` com base nos eventos anteriores; além disso, recalcula `lastWorkingLoads`, `painAdvisories` e remove `clinical_flags` que só existiam por dor na sessão descartada (mantendo flags de sessões anteriores).

- [ ] **Step 2: Run test to verify RED**

Run: `npx vitest run tests/ui/workoutSessionStore.test.ts`
Expected: FAIL (`startWorkoutSession` / `toggleWorkoutPause` / `abandonWorkoutSession` undefined).

- [ ] **Step 3: Implement store actions in `src/state/useBayGymStore.ts`**

- `ensureActiveWorkoutSession` inicializa `paused_at: null` e `accumulated_paused_ms: 0`.
- `startWorkoutSession` delega para `ensureActiveWorkoutSession`.
- `toggleWorkoutPause` atualiza `WorkoutSessionLog` + persiste via `repo.saveWorkoutSession`, e pausa/retoma `activeTimer` caso pertença à sessão (mesma fórmula de `toggleCardioTimerPause`, reutilizando `paused_at` / `accumulated_paused_ms`).
- `finishWorkoutSession` usa `computeWorkoutElapsedMs(session, Date.parse(finishedAt))` para `tempo_total_treino_min` e zera `paused_at: null`.
- `awardXp` aceita `sessionId?: string` e persiste em `event.session_id`; `logSet` e `completeExerciseDirect` passam `exec.session_id`.
- `abandonWorkoutSession`:
  1. Identifica `session = activeWorkoutSession` (`status === 'in_progress'`).
  2. Filtra `workoutSessions`, `exerciseExecutions`, `setLogs` removendo a sessão.
  3. Busca todos `gamification_events` no repo (`repo.getGamificationEvents()`), separa os com `e.session_id === session.id`, calcula `revertedXp`, `nextTotalXp = Math.max(0, prev.total_xp - revertedXp)` e `level = computeLevelFromXp(nextTotalXp).level`.
  4. Para `streak`/`last_active_date`: verifica se existe algum evento restante na data `session.date.slice(0, 10)`. Se sim, mantém `current_streak_days` e `last_active_date`. Se não, recalcula `last_active_date` como a maior data dos eventos restantes (ou `null`) e `current_streak_days` como a sequência contígua terminando em `last_active_date` (ou `0`).
  5. Recomputa `lastWorkingLoads` e `computeDerivedState(...)` sobre os registros restantes; reconcilia `clinical_flags` (mantendo flags existentes cujo exercício ainda tem `painAdvisories` amarelo/vermelho ou `status === 'liberado_manualmente'`, removendo as que eram exclusivas da sessão descartada).
  6. Chama `repo.deleteWorkoutSession(session.id, { clearActiveTimer, gamificationState, removeGamificationEventIds, clinicalFlagsToReplace })`, limpa `writeLastExercise(null)` e atualiza o estado Zustand atomicamente (`activeWorkoutSession: null`, `activeExerciseExecutionId: null`, listas e derivados atualizados).

- [ ] **Step 4: Run test to verify GREEN**

Run: `npx vitest run tests/ui/workoutSessionStore.test.ts`
Expected: PASS.

---

### Task 4: Barra Global do Timer, Diálogo de Aviso (Iniciar vs. Sem Registro), Modo Avulso em Memória & Ajustes de UI/Testes

**Files:**
- Create: `src/components/WorkoutSessionBar.tsx`
- Modify: `src/App.tsx`
- Modify: `src/components/tabs/WorkoutTab.tsx`
- Modify: `src/components/tabs/ActiveExerciseRunner.tsx`
- Modify: `src/styles/premium.css`
- Modify: `tests/ui/fixes316.test.tsx` (alinhar E2 ao novo comportamento de `Iniciar treino`)
- Modify: `scripts/visual-regression.cjs` e `scripts/perf-stress.cjs` (iniciar treino antes de clicar em exercício para testar runner oficial)
- Create: `tests/ui/workoutTimer323.test.tsx`

**Interfaces:**
- Consumes: `startWorkoutSession`, `toggleWorkoutPause`, `finishWorkoutSession`, `abandonWorkoutSession`, `computeWorkoutElapsedMs`, `formatWorkoutClock`, `useReturnFocus`, `useVisibleClock`
- Produces:
  - `WorkoutSessionBar` montado em `src/App.tsx` (visível em todas as abas quando `activeWorkoutSession?.status === 'in_progress'`).
  - `ActiveExerciseRunner` com prop opcional `ephemeral?: boolean` e `onStartOfficialWorkout?: () => Promise<void>`.

- [ ] **Step 1: Write failing UI tests in `tests/ui/workoutTimer323.test.tsx`**

Test cases:
- Clicar em `Iniciar treino` no Hero inicia a sessão e exibe a barra global com cronômetro `00:00` + botões `Pausar`, `Encerrar` e `Interromper` (visível mesmo ao trocar para `Métricas` ou `Protocolo`).
- Clicar em `Pausar` alterna para `Retomar` e congela o timer; clicar em `Retomar` continua a contagem.
- Clicar em `Interromper` abre `<dialog>` de confirmação avisando perda irreversível de dados e XP; confirmar apaga sessão/séries/XP e some a barra; `Escape` fecha o diálogo mantendo o treino e restaurando foco.
- Sem treino iniciado, clicar em `Iniciar` de um exercício abre `<dialog>` com aviso explícito de que **"essa série não será registrada no banco"** e os botões **`Iniciar treino`** e **`Iniciar série sem registrar o treino`**.
- Escolher **`Iniciar série sem registrar o treino`** abre o runner com banner visível avisando que **essa série não será registrada no banco**, permite iniciar/finalizar série e registrar na memória local sem criar `workoutSessions`, `exerciseExecutions`, `setLogs`, `activeTimer` ou `gamificationEvents` na store/repositório.
- Escolher **`Iniciar treino`** no diálogo inicia a sessão oficial + timer global e abre o runner registrando normalmente.

- [ ] **Step 2: Run test to verify RED**

Run: `npx vitest run tests/ui/workoutTimer323.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement UI components and styles**

- `src/components/WorkoutSessionBar.tsx`:
  - Usa `useBayGymStore(useShallow(...))` para ler apenas `activeWorkoutSession`, `activePlan`, `toggleWorkoutPause`, `finishWorkoutSession`, `abandonWorkoutSession`, `setActiveTab`.
  - Renderiza barra compacta e responsiva (`role="region" aria-label="Treino em andamento"`) com relógio em tempo real (`useVisibleClock`, 1s quando rodando, congelado quando pausado via `computeWorkoutElapsedMs` + `formatWorkoutClock`), indicador `Em andamento` / `Pausado`, botões `Pausar`/`Retomar`, `Encerrar` e `Interromper`.
  - `<dialog>` nativo de confirmação para `Interromper` (com `useReturnFocus`, `onCancel`, botão `Cancelar` e botão destrutivo `Descartar treino e XP`).
- `src/App.tsx`: renderizar `<WorkoutSessionBar />` dentro de `.shell.gymbay` logo abaixo do `<header className="appbar">` (visível em todas as abas).
- `src/components/tabs/WorkoutTab.tsx`:
  - Remover `lastWorkingLoads` não utilizado do `useShallow`.
  - Hero `Iniciar treino` chama `startWorkoutSession(effectiveSession.sessao_id)` com guard contra duplo clique e alerta de erro; quando `sessionInProgress`, exibe `Continuar treino` abrindo o próximo exercício.
  - Clicar em `Iniciar` de um card (ou `Concluir direto`) quando `!sessionInProgress && !done` abre `<dialog>` nativo (`unstartedPrompt`) com `useReturnFocus`:
    - Título: `Treino não iniciado`
    - Texto: `Você ainda não iniciou o treino de hoje. Se continuar sem iniciar, essa série não será registrada no banco de dados nem contará para métricas, histórico ou XP.`
    - Botões: `Iniciar treino` (primário), `Iniciar série sem registrar o treino` (soft), `Cancelar`.
  - Ao escolher `Iniciar série sem registrar o treino`, armazena `ephemeralExercise: ResolvedExercise` no estado local de `WorkoutTab` e renderiza `<ActiveExerciseRunner execution={ephemeralExecution} prescribed={ephemeralExercise} ephemeral onClose={() => setEphemeralExercise(null)} onStartOfficialWorkout={...} />`.
- `src/components/tabs/ActiveExerciseRunner.tsx`:
  - Quando `ephemeral === true`:
    - Exibe banner `role="status"` claro no topo: `Modo avulso — essa série não será registrada no banco de dados.` + botão `Iniciar treino`.
    - Mantém `ephemeralSets` e `ephemeralTimer` apenas em `useState` local (calculados por timestamp ISO para precisão), sem chamar `startSetTimer`, `finishSetAndStartRest`, `logSet`, `finishExercise` ou `clearActiveTimer` na store.
  - Quando `!ephemeral && activeWorkoutSession?.paused_at`:
    - Exibe faixa discreta `Treino pausado` com botão `Retomar treino` chamando `toggleWorkoutPause()`.
- `src/styles/premium.css`: estilizar `.workout-session-bar`, `.workout-session-bar-actions`, `.runner-ephemeral-banner` e `.runner-paused-banner` respeitando `elevation.css`, temas Claro/Escuro, targets `>= 48px` (ou compactos acessíveis), sem overflow em `320px`–`1366px` e paisagem.
- Atualizar `tests/ui/fixes316.test.tsx` (E2 hero `Iniciar treino` cria sessão uma vez sem duplo disparo e muda para `Continuar treino` que abre o 1º exercício), `scripts/visual-regression.cjs` e `scripts/perf-stress.cjs` (clicar `Iniciar treino` antes de abrir `.exercise-row button:enabled`).

- [ ] **Step 4: Run full test suite, typecheck, build & visual verification**

Run:
- `./scripts/check-compact.sh all` (todos os testes, `typecheck`, `build`)
- Verificação visual em Chromium (`320`, `360`, `390` Escuro, `430`, `768`, `1366`, `844x390` paisagem) + inspeção das capturas (barra global rodando/pausada, diálogo de aviso, modo avulso, diálogo de interrupção).
- Revisão independente (`research`, `Model: "inherit"`) do diff completo `git diff gymbay-3.22`.
- Bump único para `3.23` (`versionCode 126`), atualizar baseline visual (`--update-baseline` apenas após aprovação visual da mudança intencional na tela `series-360` se aplicável), validar `visual-regression.cjs` `0.000%`, `ui-handoff.cjs`, `git diff --check`, commit/merge/tag `gymbay-3.23`/push e gerar `GymBay-3.23-debug.apk`.
