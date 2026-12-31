# BayGym — Agent Instructions & Development Environment

> Read `HANDOFF_CONTEXT.md` and `docs/superpowers/specs/2026-12-26-hypro-design.md` before making any changes.
> Every rule below is binding across all AI agents (Antigravity, Claude Code, Codex, Cursor, etc.).

## 1. Project Identity
- **App Name:** BayGym
- **GitHub Repository:** `janioveiga/hypro` (private, active branch `feat/hypro-v1`)
- **Android `applicationId`:** `com.janioveiga.baygym`
- **Upstream Scientific Protocol Repo:** `janioveiga/protocolo-hipertrofia-2027` (`schema_version: 1.1.0`)
- **Backup Filename Convention:** `baygym-backup-YYYY-MM-DD.json`

## 2. Hard Product & Scientific Invariants (NEVER Violate)
1. **100% Local-First / Offline-First:** Zero cloud backend, zero user login servers, 1 profile per device. All daily workflows (workout, timers, cardio, hydration, sleep, self-assessment, history, local scientific engine) must work offline.
2. **BYOK Privacy & SDK:**
   - Accept compatible HTTPS Chat Completions, Responses and Messages APIs through provider.ts. Enforce the same local Hipertrofia 2027 validation for every provider.
   - For Gemini use ONLY `@google/genai` (`>= 3.8.0`) with the **Interactions API** (`ai.interactions.create`) and **`store: false`**.
   - NEVER use deprecated models (`gemini-2.5-*`, `gemini-2.0-*`, `gemini-1.5-*`). Defaults: `gemini-4-neon` (Protocol Agent) and `gemini-helium` (Meal Vision & Avatar), user-configurable in Settings.
   - NEVER include any provider key in SQLite tables, backup exports, logs, or git commits.
3. **Closed Exercise Catalog (`<= 50`):**
   - `src/core/catalog/exerciseCatalog.ts` currently holds **48 canonical exercises** across all 9 canonical muscle groups (`peito`, `costas`, `quadriceps`, `posterior_coxa`, `deltoides`, `triceps`, `biceps`, `panturrilhas`, `core`).
   - 20 exercises map 1-to-1 to MIT-licensed anatomical `.glb` files bundled offline in `public/models/` (OpenGym3D). Never buy paid packs or break the `<= 50` cap.
4. **Strict Visual Duality:**
   - **UI, Gamification & Mascot:** **Operação Big Hero / Baymax** theme — Marshmallow White (`#FFFFFF` / `#F5F6FA`), Ink Black (`#111318`), Signature Armor Red (`#E63946`), vibrant cartoon-tech surfaces, dynamic physiological color accents, interactive procedural 3D Baymax companion (`Baymax3DCompanion.tsx`) evolving through 4 Armor Tiers by XP, 7 selectable team avatars, and themed badges.
   - **Exercise 3D Viewer (`Exercise3DViewer.tsx`) & Fallback (`AnatomicalMuscleMap.tsx`):** MUST stay **100% objective, clinical, and technical** (neutral `#F1F5F9` studio, NEVER cartoon!).
5. **Explicitly Excluded Scope (NEVER Add):**
   - Menstrual cycle tracking (`ciclo_menstrual_*`)
   - Daily steps / NEAT (`passos_diarios`)
   - Supplements other than **Creatine Monohydrate** (NO Whey Protein or others)
6. **Optional Weight & Waist:** Fasting weight and waist circumference are strictly OPTIONAL. When missing or `< 3 weigh-ins/week`, `metricsEngine` sets `peso_status: "insuficiente_congelar_calorias"` so caloric targets stay frozen while training/recovery audits proceed normally.
7. **Clinical Pain Gate & Manual Exercise Disabling:**
   - Keep `0–2` Green / `3–4` Yellow / `>= 5` or red flags Red logic intact (`allowAutoSwap: false` on Red).
   - UI warnings MUST remain **discreet** (soft chip/banner — NO giant blocking modals).
   - NEVER auto-lock exercises (`hardBlock: false` always). Users can manually **Desativar / Reativar** any exercise with 1 tap (synced into `exercicios_bloqueados` for the next review/replan).
8. **Workout Fidelity & Timers:**
   - All timers (set execution, rest timer, cardio pause/extend) MUST compute from persisted ISO timestamps (`ActiveTimerSnapshot`) so screen lock/reload preserves exact elapsed & exceeded seconds.
   - Rest timer starts **immediately** on Finish Set so form-filling time automatically counts as rest.
   - `Concluir Direto` awards minimal completion XP (`+10 XP`, `precision_bonus: false`), is excluded from `e1RM`/RIR/Double Progression, and is reported in `volume_nao_verificado_series`.
   - `Trocar só hoje` (`substituted_exercicio_id`) credits muscle-group volume to the executed exercise without polluting the prescribed exercise's `e1RM`/Double Progression.

## 3. Environment & Verification Commands
Run `./scripts/bootstrap-dev-env.sh` on any new machine/container to verify Node 22+, Java 21, Android SDK, install dependencies, rebuild `esbuild` if needed, and run the full verification suite:
```bash
npm test            # Vitest (must pass 100%, 3.15 baseline 210 tests across 51 files)
npm run typecheck   # tsc --noEmit (must exit 0)
npm run build       # tsc -b && vite build (must exit 0)
```

## 4. Recommended Skills, MCPs & Subagent Roster
- **Process & Quality Skills:** TDD (`test-driven-development`), `verification-before-completion`, `modern-web-guidance` (native `<dialog>`, accessible forms), `gemini-api-dev`.
- **MCP Servers:** `gemini-api` (official SDK docs), `chrome-devtools` (mobile `390x844` visual & WebGL 3D verification).
- **Specialized Subagent Contracts:** Reusable system prompts live in `.agents/subagents/`:
  - `.agents/subagents/core-engineer.md`
  - `.agents/subagents/ai-engineer.md`
  - `.agents/subagents/ui-3d-engineer.md`
  - `.agents/subagents/code-reviewer.md`
