> Continuação do GymBay 3.15 em [ANTIGRAVITY.md](ANTIGRAVITY.md). As versões, contagens e a fila da seção 4 abaixo são históricas.

# BayGym — Complete Technical Handoff & Execution Context

> Atualização do protótipo 2.0 em 27/12/2026. O aplicativo agora inclui perfis locais, planejamento manual e assistido, edição de metas, histórico completo para o agente, métricas interativas e confirmações animadas. Veja o README para o fluxo atual. Os 84 testes passaram. Ainda é preciso validar a atualização em aparelho Android e a integração com uma chave real do Gemini. O texto abaixo registra o contexto anterior.

**Snapshot Date:** 2026-12-27  
**Repository:** `https://github.com/janioveiga/hypro` (private)  
**Active Branch:** `feat/hypro-v1` (pushed to `origin/feat/hypro-v1`)  
**App Brand:** **BayGym** (`com.janioveiga.baygym`)  
**Design Spec:** `docs/superpowers/specs/2026-12-26-hypro-design.md`  
**Implementation Plan:** `docs/superpowers/plans/2026-12-26-hypro-v1.md`  
**Agent Rules:** `AGENTS.md`

---

> **Atualização do protótipo.** Este documento registra a entrega anterior. Para a continuação, consulte [o escopo atualizado](docs/superpowers/plans/baygym-next.md) e [o fluxo manual](README.md). A aba Protocolo substitui a revisão pelo Gemini. As dicas do Baymax são fixas. A assinatura permanente e a validação em aparelho físico seguem pendentes.

## 1. Current Project Status (Exact Stopping Point)

**All 6 implementation milestones of v1 are built, tested, visually verified, and pushed to `feat/hypro-v1`.**

### Verified Working Right Now
- **Automated Test Suite (`npm test`):** **10/10 test files · 60/60 tests passing** (Vitest + jsdom + Testing Library).
- **TypeScript Strict Check (`npm run typecheck`):** **0 errors**.
- **Production Web/PWA Bundle (`npm run build`):** Builds cleanly (`dist/`, ~9.6s).
- **Live Mobile Visual & WebGL Audit (Chrome DevTools at `390x844`):**
  - Onboarding wizard (API key test, JSON/backup import, Offline Demo quick-start) verified.
  - Persistent IndexedDB reload verified (after fixing a concurrent `ensureLoaded()` race condition in `WebHyproRepository` via shared `loadPromise`).
  - Interactive 3D Baymax Companion (`Baymax3DCompanion.tsx`) verified rendering live in WebGL with glossy white marshmallow body, `●───●` eyes, green care chip, and 360° orbit.
  - Strictly Objective 3D `.glb` Exercise Viewer (`Exercise3DViewer.tsx`) verified loading `/models/squat.glb` live in WebGL with highlighted red quadriceps / orange core on a neutral studio grid.
  - Hydration, Sleep, Self-Assessment/History, and Workout tabs verified with **0 console errors**.
- **Capacitor 7 Android Project (`android/`):**
  - Configured for `com.janioveiga.baygym`, app name `BayGym`, synced with all 8 native plugins (`@capacitor-community/sqlite`, `@capacitor/app`, `@capacitor/camera`, `@capacitor/filesystem`, `@capacitor/haptics`, `@capacitor/local-notifications`, `@capacitor/preferences`, `@capacitor/share`).
  - `android/app/build.gradle` configured with env-driven Release signing (`BAYGYM_KEYSTORE_PATH`, `BAYGYM_KEYSTORE_PASSWORD`, `BAYGYM_KEY_ALIAS`, `BAYGYM_KEY_PASSWORD`).
  - `android/app/src/main/AndroidManifest.xml` configured with `INTERNET`, `CAMERA`, `POST_NOTIFICATIONS`, `VIBRATE`.
  - GitHub Actions Release APK workflow ready at `.github/workflows/android-release.yml` + helper `scripts/generate-release-keystore.sh`.

### Known Environment Limitation Encountered (Not a Code Bug)
1. **Gradle `./gradlew assembleRelease` inside the cloud VM:** Failed solely due to `HTTP 429 Too Many Requests` from `repo.maven.apache.org` (Maven Central rate-limiting the shared cloud container IP while downloading AGP 8.7.2 transitive dependencies). `android/build.gradle` uses standard `google()` + `mavenCentral()`, so building on a local machine or GitHub Actions CI (`android-release.yml`) resolves dependencies normally.
2. **Whole-branch automated subagent review:** The `hypro-code-reviewer` subagent hit an individual LLM quota error (`resource_exhausted`) right at the final review step; a manual grep/constraint audit was performed and passed, and running one fresh whole-branch review pass is recommended as the very first sanity check in the next session.

---

## 2. Commit History on `feat/hypro-v1`

| Commit | Summary |
|---|---|
| `2e100f3` | `docs: add approved Hypro design spec` |
| `10bc1f2` | `docs: add Hypro v1 implementation plan` |
| `f273d31` | `feat: scaffold Hypro project, v1.1.0 schema, types, 48-exercise catalog and 20 MIT 3D .glb assets` |
| `5abef90` | `feat(core): implement deterministic scientific engine with TDD` |
| `8a03faf` | `feat(storage): add local-first SQLite/web repository, secure keystore, and JSON backup` |
| `3ba4e02` | `feat(ai): implement Gemini BYOK Interactions API services, auto-repair, offline queue, and BayGym avatar assistant` |
| `c75b69b` | `feat(ui): build BayGym Operacao Big Hero theme, 3D Baymax companion, objective 3D viewer, onboarding and Workout tab` |
| `13623d9` | `feat(ui): complete Cardio, Macros, Hydration, Sleep, Self-Assessment/History, Season Recap, Settings and UI integration tests` |
| `bb22ec6` | `feat(android): add Capacitor Android Release signing, CI workflow, PWA manifest, README, and fix IndexedDB concurrent reload race` |

---

## 3. Complete Architecture & Module Map

### Core Domain Types & Schema
- `src/schemas/plano_ativo.schema.json` — Official `v1.1.0` JSON Schema (includes `intervalo_revisao_dias`, `disponibilidade_dias_semana_lista`, `duracao_por_dia_min`, `fibras_g`, `hidratacao_meta_ml`, `cardio_prescricao.dias_sugeridos`, Creatine-only `suplementacao_diaria`, `replanejamento_perfil` event, optional `peso_corporal_meta_kg`).
- `src/core/types/catalog.ts` — `MuscleGroup` (9 canonical groups), `AxialLoad`, `ExerciseCatalogItem`.
- `src/core/types/protocol.ts` — Full `PlanoAtivo` v1.1.0 interfaces.
- `src/core/types/logs.ts` — `UserProfile`, `PlanVersionRecord`, `WorkoutSessionLog`, `ExerciseExecutionLog` (with `substituted_exercicio_id`, `concluido_direto`, `ordem_prescrita/executada`), `SetLog` (`tipo_serie`, `status_serie`, `amplitude_rom`, `fadiga_alta_serie`, `dor_0_10`, `red_flags`), `DisabledExerciseRecord`, `CardioLog`, `MealLog`, `MealFavorite`, `PendingAiQueueItem`, `HydrationLog`, `SleepLog`, `DailyCheckinLog`, `GamificationEvent`, `GamificationState`, `AvatarInsight`, `ActiveTimerSnapshot`.

### Closed Exercise Catalog & 3D Assets
- `src/core/catalog/exerciseCatalog.ts` — **48 canonical exercises** (`<= 50` cap). 20 exercises set `possui_modelo_3d: true` pointing to MIT-licensed animated anatomical `.glb` files in `public/models/` (sourced from `AssiamahS/opengym3d`, license at `public/models/LICENSE-opengym3d.txt`).
- `src/core/catalog/demoPlan.ts` — `createDemoPlanoAtivoV1_1(todayIso)` (valid `v1.1.0` PPLUL 5x/week demo plan).

### Deterministic Scientific Engine (`src/core/engine/`)
- `schemaValidator.ts` — `validatePlanoAtivo`, `upgradeV1ToV1_1`, `resolveExerciseWeeklyDelta` (supports both `"<sessao_id>:<exercicio_id>"` and bare `"<exercicio_id>"`).
- `planResolver.ts` — `resolveDailyPlan` (week resolution, dynamic deltas, `override_temporario` active & auto-revert, auto-calculated 50%/70%/85% warmup weights, cardio day resolution, disabled flags).
- `metricsEngine.ts` — `computeE1rmAdjustedRir`, `evaluateSetProximity`, `computeElapsedTimerSec` (timestamp-safe), `computeReviewAggregates` (`null` vs `0` adherence separation, verified vs `volume_nao_verificado_series`, `troca_pontual` attribution, Double Progression gated on `amplitude_rom === 'completa'`, intra-set RIR plateau detector, optional 28–40d OLS weight slope freezing calories if `< 3/wk`, total real cardio time, sleep quality `<= 2` flag, exception `>= 30%` freeze).
- `painGate.ts` — `evaluatePainGate` (discreet Green/Yellow/Red advisories, `hardBlock: false`, Red `allowAutoSwap: false`).
- `gamificationEngine.ts` — `computeWorkoutXp` (precision bonuses vs `+10 XP` minimal for `Concluir Direto`), `computeLevelFromXp`, `computeDailyThemeMode` (`turbo | pr | calibracao | deload | atencao`).

### Local Persistence & Backup (`src/core/storage/`)
- `types.ts` — `HyproRepository` interface (16 tables + timers + disabled exercises + `replaceAllData`).
- `webStorageAdapter.ts` — `WebHyproRepository` (IndexedDB with shared `loadPromise` preventing concurrent reload races, plus `forceMemory` mode for Vitest).
- `sqliteAdapter.ts` — `SqliteHyproRepository` (`@capacitor-community/sqlite` native Android bridge) + `createHyproRepository()`.
- `secureKeyStore.ts` — Isolated BYOK Gemini API key storage (`@capacitor/preferences` on native, dedicated `hypro_secure_gemini_key` on Web). Never touched by backup export.
- `backupService.ts` — `exportBackupJson`, `validateAndImportBackupJson` (explicitly strips/forbids API keys, atomic restore).

### Gemini BYOK Layer (`src/core/ai/`)
- `geminiClient.ts` — `@google/genai` (`3.12.0`) Interactions API wrapper (`store: false`), `DEFAULT_PROTOCOL_MODEL = 'gemini-4-neon'`, `DEFAULT_FAST_MODEL = 'gemini-helium'`, `testGeminiApiKey`, `extractJsonFromOutput`.
- `prompts.ts` — Versioned scientific system prompts aligned with `protocolo-hipertrofia-2027` `v1.1.0`.
- `protocolAgentService.ts` — `generateInitialProtocol`, `runPeriodicReview`, `replanFromProfile` (all validate via `validatePlanoAtivo` + up to 2 automatic repair retries).
- `macroVisionService.ts` — `estimateMealFromPhotoOrText`, `compressImageToJpegBase64`, `queueOfflineMealEstimation`, `processPendingMealQueue`.
- `avatarAssistantService.ts` — `generateAvatarInsight` (strictly read-only BayGym companion) + `buildLocalDeterministicInsight` (100% offline).

### UI, 3D & State (`src/state/`, `src/components/`, `src/styles/`)
- `src/styles/theme.css` — BayGym Operação Big Hero cartoon theme (Marshmallow White, Ink Black, Armor Red `#E63946`, dynamic physiological `[data-theme-mode]` accents, `.clinical-studio` separation for 3D exercises, Modern Web Guidance `<dialog:modal>` scroll containment).
- `src/state/useBayGymStore.ts` — Complete Zustand store + safe Capacitor Haptics & Local Notifications wrappers.
- `src/components/avatar/Baymax3DCompanion.tsx` — Procedural Three.js glossy 3D Baymax companion with 4 unlockable Armor Tiers (`Modo Cuidado`, `Protótipo Carbono`, `Armadura 2.0`, `Overdrive San Fransokyo`), 360° drag, breathing, blinking, tap-to-fist-bump, plus SVG fallback.
- `src/components/avatar/BayGymAvatars.tsx` — 7 selectable cartoon avatars + 6 Operação Big Hero badges.
- `src/components/viewer3d/Exercise3DViewer.tsx` — Strictly objective Three.js `.glb` viewer (`GLTFLoader`, `OrbitControls`, Play/Pause, `0.5x | 1x`, Reset, IntersectionObserver rAF pause).
- `src/components/viewer3d/AnatomicalMuscleMap.tsx` — Strictly objective Front/Back anatomical SVG fallback.
- `src/components/onboarding/OnboardingFlow.tsx` — 3-step Anamnesis + API key + Import + Offline Demo wizard.
- `src/components/tabs/WorkoutTab.tsx` + `ActiveExerciseRunner.tsx` — Full workout tab & timestamp-safe execution/rest timer runner.
- `src/components/tabs/CardioTab.tsx`, `MacrosTab.tsx`, `HydrationTab.tsx`, `SleepTab.tsx`, `SelfAssessmentTab.tsx`.
- `src/components/review/SeasonRecapModal.tsx` — Periodic Review & Profile Replan visual diff (`vN → vN+1`).
- `src/components/settings/SettingsDrawer.tsx` — BYOK key, models, avatar picker, profile editor + Replan Now, Backup Export/Import (`baygym-backup-YYYY-MM-DD.json`).

---

## 4. Exact Next Steps for the Next AI Session (Priority Order)

1. **Build & Test Signed Android Release APK on Non-Rate-Limited Host / GitHub Actions:**
   - Generate a permanent Release keystore once using `./scripts/generate-release-keystore.sh` (or set GitHub Actions secrets `BAYGYM_KEYSTORE_BASE64`, `BAYGYM_KEYSTORE_PASSWORD`, `BAYGYM_KEY_ALIAS`, `BAYGYM_KEY_PASSWORD`).
   - Run `.github/workflows/android-release.yml` (or local `./android/gradlew -p android assembleRelease`) and smoke-test the `.apk` on a physical Android device (specifically verifying `@capacitor-community/sqlite`, Camera meal capture, Local Notifications on rest timer completion in background, Haptics, and Filesystem+Share backup export).
2. **Whole-Branch Independent Code Review & Small Polish:**
   - Run a fresh read-only review pass using `.agents/subagents/code-reviewer.md`.
   - Add a Vitest regression test for `WebHyproRepository` concurrent `Promise.all` IndexedDB reload (pinning the `loadPromise` fix from commit `bb22ec6`).
   - Add Vite `manualChunks` splitting (`three`, `framer-motion`, `@google/genai`) in `vite.config.ts` to reduce initial JS chunk size below 500 kB.
   - Optional: rename repo `janioveiga/hypro` → `janioveiga/baygym` (`gh repo rename baygym`) and merge `feat/hypro-v1` into `main` once device-verified.
3. **Sync Upstream Agent Repo (`janioveiga/protocolo-hipertrofia-2027`):**
   - Ensure the `v1.1.0` schema/skills (including composite `<sessao_id>:<exercicio_id>`, `cardio_prescricao.dias_sugeridos`, `replanejamento_perfil`, `troca_pontual`, `volume_nao_verificado_series`, and manual disable) are committed & pushed to `janioveiga/protocolo-hipertrofia-2027`.
4. **Phase 2 — iOS Build & Enhanced PWA:**
   - Generate PNG 192×192 / 512×512 app icons from `public/icon.svg` and add Capacitor iOS (`npx cap add ios`) when targeting iOS native distribution.

---

## 5. Quick Start Prompt for the Next AI

Copy-paste this into any new AI coding session after opening the repository:

> Leia `AGENTS.md`, `HANDOFF_CONTEXT.md` e `docs/superpowers/specs/2026-12-26-hypro-design.md` primeiro. Rode `./scripts/bootstrap-dev-env.sh` para validar o ambiente e os 60 testes existentes na branch `feat/hypro-v1`, e continue a partir da Seção 4 ("Exact Next Steps") respeitando todas as invariantes de `AGENTS.md`.
