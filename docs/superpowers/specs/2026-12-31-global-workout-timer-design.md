# GymBay 3.23 — Botão Iniciar Treino, Timer Global, Pausa, Interrupção com Reversão e Série Avulsa

## Intenção e motivo
Permitir controle explícito do ciclo de vida do treino: iniciar o treino com um cronômetro global persistente que só para ao encerrar ou pausar, interromper descartando integralmente os dados e XP da sessão, e avisar o usuário caso tente executar uma série sem iniciar o treino (oferecendo iniciar o treino ou executar a série em modo avulso sem registrar no banco de dados).

## Objetivos, não-objetivos e anti-objetivos
- **Objetivos:**
  - Botão explícito `Iniciar treino` que cria a sessão `in_progress` e inicia o timer global persistente por timestamp (`started_at`, `paused_at`, `accumulated_paused_ms`).
  - Barra global fixa/visível em todas as abas enquanto houver treino `in_progress`, exibindo tempo ativo em tempo real (`MM:SS` / `HH:MM:SS`) com `Pausar`/`Retomar`, `Encerrar` e `Interromper`.
  - Pausa real descontada de `tempo_total_treino_min` ao finalizar, pausando também eventual timer de série/descanso ativo da sessão.
  - `Interromper treino` com diálogo `<dialog>` de confirmação irreversível que remove transacionalmente (SQLite + IndexedDB) `set_logs`, `exercise_executions`, `workout_sessions`, `active_timers` da sessão, eventos de XP daquela sessão (`session_id`) revertendo `total_xp`/`level` (e `streak`/`last_active_date` apenas se não houver outros registros hoje), além de recalcular `lastWorkingLoads`, `painAdvisories`, `clinical_flags`, `doubleProgressionReady` e `themeMode`.
  - Aviso `<dialog>` ao tentar abrir exercício/série sem treino iniciado, avisando explicitamente que **essa série não será registrada no banco** caso escolha `Iniciar série sem registrar o treino`, ao lado de `Iniciar treino`.
  - Modo avulso 100% em memória no `ActiveExerciseRunner`: cronômetro local de série/descanso, 3D clínico e campos funcionam, mas nenhuma gravação ocorre no banco de dados nem gera XP, com faixa discreta informando que a série não será registrada no banco e atalho para iniciar o treino.
- **Não-objetivos:** alterar catálogo de exercícios, cardio, 3D ou regras científicas do protocolo; adicionar backend ou alterar modelo de dados de backups antigos de forma incompatível.
- **Anti-objetivos:** gravar séries órfãs sem `workout_sessions` (quebraria `validateBackupRelationships`); perder XP de água/sono/refeições/cardio feitos no mesmo dia ao interromper o treino; quebrar restauração de backups pré-3.23.

## Restrições
- 100% local-first / offline-first.
- Todos os timers calculados a partir de timestamps ISO persistidos (sobrevive a bloqueio de tela e reload).
- Compatibilidade total com backups anteriores (campos novos estritamente opcionais com `withOptional` em `backupRecords.ts`, zero `ALTER TABLE` no SQLite graças a `payload_json`).
- Respeitar `elevation.css`, acessibilidade (`<dialog>` nativo, retorno de foco, `Escape`, botão Voltar do Android), 3 modos de animação (`Mínimo`/`Máximo`/`Ultra`) e estúdio clínico `.clinical-studio`.

## Abordagens avaliadas
1. **Abordagem escolhida (campos opcionais na `WorkoutSessionLog` + `deleteWorkoutSession` transacional + modo avulso 100% em memória):**
   - Mantém o `ActiveTimerSnapshot` livre para série/descanso/cardio simultâneos ao timer global.
   - Preserva integridade referencial 100% em `backupRecords.ts` (zero `set_logs`/`exercise_executions` órfãos).
   - Permite rollback exato de XP via `GamificationEvent.session_id` opcional sem tocar outros hábitos do dia.
2. **Descartada — gravar série avulsa no banco sem sessão ou em sessão oculta:** quebraria `validateBackupRelationships` (séries sem sessão) ou poluiria Histórico, Métricas e Revisão de 20 dias contrariando "sem registrar no treino".
3. **Descartada — usar `active_timer` para o timer global:** `active_timer` é singleton e impediria rodar cronômetro de série/descanso simultaneamente ao timer global do treino.

## Decisões acordadas com o usuário
- Opção A: clicar em `Iniciar treino` inicia o timer global e mantém o usuário na lista de exercícios pronto para abrir qualquer exercício; pausar congela o timer global e eventual timer de série/descanso até `Retomar`.
- `Interromper treino` remove todos os dados da sessão e reverte o XP ganho nela (com diálogo de confirmação).
- Ao tentar fazer uma série sem iniciar o treino, exibir aviso com `Iniciar treino` e `Iniciar série sem registrar o treino`, informando claramente que **essa série não será registrada no banco**.

## Escopo de implementação
- Tipos & engine: `WorkoutSessionLog` (`paused_at?`, `accumulated_paused_ms?`), `GamificationEvent` (`session_id?`), helper `computeWorkoutElapsedMs(session, nowMs)` em `src/core/engine/metricsEngine.ts`, cálculo de tempo em `history.ts`.
- Storage & backup: `deleteWorkoutSession` transacional em `HyproRepository`, `SqliteHyproRepository`, `WebHyproRepository`; `withOptional` em `backupRecords.ts` e `dataDictionary.ts`.
- Store (`useBayGymStore.ts`): `startWorkoutSession`, `toggleWorkoutPause`, `abandonWorkoutSession` (com reversão de XP e recálculo de `clinical_flags`/derivados), `pauseActiveTimer`/`resumeActiveTimer` sincronizados com pausa do treino, e vínculo `session_id` em `awardXp`.
- UI: barra global de treino ativo em `App.tsx` (ou `WorkoutSessionBar.tsx`), fluxo de `Iniciar treino` + `<dialog>` de aviso (iniciar treino vs. série sem registrar no banco) + modo avulso em `WorkoutTab.tsx` e `ActiveExerciseRunner.tsx`.
- Testes: unitários (engine, adapters SQLite/Web, backup roundtrip, store rollback de XP/clinical_flags) + testes de UI (`workoutTimer323.test.tsx`) + verificação visual e regressão.
