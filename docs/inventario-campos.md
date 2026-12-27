# Inventário agregado do backup

## Verificações estruturais

- 18 registros nas 18 coleções presentes de 18 previstas. 0 chaves primárias repetidas.
- 0 ocorrências de campo obrigatório ausente ou nulo indevido. 0 planos com JSON ilegível.
- Versões ativas — 1. 0 sessões sem versão correspondente.
- 0 execuções sem sessão. 0 séries sem execução.

O denominador conta os objetos que podem conter o campo. Zero e falso são valores. Nulos, textos em branco, objetos e listas vazios são excluídos da coluna de preenchimento. Uma lista vazia pode ser válida. Falhas contam apenas propriedades obrigatórias ausentes ou nulas sem previsão de nulo. As regras vêm dos tipos TypeScript. Não há valores de usuários neste arquivo.

A origem é o fluxo funcional, incluindo cadastro manual e importação quando disponíveis. A finalidade indica o papel do campo dentro desse fluxo. As referências são pistas estáticas por identificador, sujeitas a homônimos. Sem referência direta, um campo ainda pode ser transportado dentro de um objeto. A classificação de privacidade de cada seção abrange todos os campos em contexto.

## user_profile

Anamnese e Perfil · manter preferências, restrições e metas. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em UserProfile — 1.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| modo | 'manual' \| 'assistente' | não | 1/1 | 0 | Anamnese e Perfil | modo | src/components/onboarding/OnboardingFlow.tsx |
| id | 'default' | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| nome | string | sim | 1/1 | 0 | Anamnese e Perfil | nome | src/components/accounts/AccountSwitcher.tsx |
| idade | number | sim | 1/1 | 0 | Anamnese e Perfil | idade | src/components/onboarding/OnboardingFlow.tsx |
| sexo | BiologicalSex | sim | 1/1 | 0 | Anamnese e Perfil | sexo | src/components/onboarding/OnboardingFlow.tsx |
| altura_cm | number \| null | sim | 1/1 | 0 | Anamnese e Perfil | altura cm | src/components/onboarding/OnboardingFlow.tsx |
| peso_inicial_kg | number \| null | sim | 1/1 | 0 | Anamnese e Perfil | peso inicial kg | src/components/onboarding/OnboardingFlow.tsx |
| gordura_corporal_estimada_pct | number \| null | sim | 0/1 | 0 | Anamnese e Perfil | gordura corporal estimada pct | src/components/onboarding/OnboardingFlow.tsx |
| objetivo_principal | string | sim | 1/1 | 0 | Anamnese e Perfil | objetivo principal | src/components/onboarding/OnboardingFlow.tsx |
| meta_objetivo | MetaObjetivo \| null | sim | 1/1 | 0 | Anamnese e Perfil | meta objetivo | src/components/onboarding/OnboardingFlow.tsx |
| meta_objetivo.descricao | string \| null | não | 1/1 | 0 | Anamnese e Perfil | descricao | src/components/onboarding/OnboardingFlow.tsx |
| meta_objetivo.valor_alvo | number \| null | não | 0/1 | 0 | Anamnese e Perfil | valor alvo | src/components/onboarding/OnboardingFlow.tsx |
| meta_objetivo.unidade | string \| null | não | 0/1 | 0 | Anamnese e Perfil | unidade | src/components/onboarding/OnboardingFlow.tsx |
| meta_objetivo.prazo_semanas | number \| null | não | 1/1 | 0 | Anamnese e Perfil | prazo semanas | src/components/onboarding/OnboardingFlow.tsx |
| meta_objetivo.data_alvo | string \| null | não | 1/1 | 0 | Anamnese e Perfil | data calculada ou importada | src/components/onboarding/OnboardingFlow.tsx |
| nivel_experiencia | ExperienceLevel | sim | 1/1 | 0 | Anamnese e Perfil | nivel experiencia | src/components/onboarding/OnboardingFlow.tsx |
| disponibilidade_dias_semana_lista | DayOfWeek[] | sim | 1/1 | 0 | Anamnese e Perfil | disponibilidade dias semana lista | src/components/onboarding/OnboardingFlow.tsx |
| duracao_sessao_min | { min: number; max: number } | sim | 1/1 | 0 | Anamnese e Perfil | duracao sessao min | src/components/onboarding/OnboardingFlow.tsx |
| duracao_sessao_min.min | number | sim | 1/1 | 0 | Anamnese e Perfil | min | src/components/Choice.tsx |
| duracao_sessao_min.max | number | sim | 1/1 | 0 | Anamnese e Perfil | max | src/components/Choice.tsx |
| duracao_por_dia_min | DurationPerDayMap \| null | sim | 1/1 | 0 | Anamnese e Perfil | duracao por dia min | src/components/onboarding/OnboardingFlow.tsx |
| janela_horario_preferencial | string \| null | sim | 0/1 | 0 | Anamnese e Perfil | janela horario preferencial | src/components/onboarding/OnboardingFlow.tsx |
| equipamentos | string | sim | 1/1 | 0 | Anamnese e Perfil | equipamentos | src/components/onboarding/OnboardingFlow.tsx |
| restricoes_movimento | string[] | sim | 0/1 | 0 | Anamnese e Perfil | restricoes movimento | src/components/onboarding/OnboardingFlow.tsx |
| preferencias_rotina | string | sim | 0/1 | 0 | Anamnese e Perfil | preferencias rotina | src/components/onboarding/OnboardingFlow.tsx |
| intervalo_revisao_dias | number | sim | 1/1 | 0 | Anamnese e Perfil | intervalo revisao dias | src/components/onboarding/OnboardingFlow.tsx |
| data_inicio_creatina | string \| null | sim | 1/1 | 0 | Anamnese e Perfil | data inicio creatina | src/components/onboarding/OnboardingFlow.tsx |
| usa_creatina | boolean | sim | 1/1 | 0 | Anamnese e Perfil | usa creatina | src/components/onboarding/OnboardingFlow.tsx |
| modelo_agente_protocolo | string | sim | 1/1 | 0 | Anamnese e Perfil | modelo agente protocolo | src/components/onboarding/OnboardingFlow.tsx |
| modelo_assistente_rapido | string | sim | 1/1 | 0 | Anamnese e Perfil | modelo assistente rapido | src/components/onboarding/OnboardingFlow.tsx |
| created_at | string | sim | 1/1 | 0 | Automático ou importado | instante de criação | src/components/onboarding/OnboardingFlow.tsx |
| updated_at | string | sim | 1/1 | 0 | Automático ou importado | última alteração | src/components/onboarding/OnboardingFlow.tsx |

## plan_versions

Plano e Protocolo · versionar prescrição e revisão. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em PlanVersionRecord — 1.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| version | number | sim | 1/1 | 0 | Plano e Protocolo | version | src/components/tabs/HistoryTab.tsx |
| schema_version | string | sim | 1/1 | 0 | Automático ou importado | compatibilidade do formato | src/core/catalog/demoPlan.ts |
| created_at | string | sim | 1/1 | 0 | Automático ou importado | instante de criação | src/components/onboarding/OnboardingFlow.tsx |
| next_review_date | string | sim | 1/1 | 0 | Plano e Protocolo | agendamento da próxima revisão | src/core/storage/backupRecords.ts |
| trigger_event | string | sim | 1/1 | 0 | Plano e Protocolo | motivo da revisão | src/core/storage/backupRecords.ts |
| plan_json | string | sim | 1/1 | 0 | Plano e Protocolo | prescrição completa serializada | src/components/tabs/HistoryTab.tsx |
| plan_json.schema_version | '1.1.0' | sim | 1/1 | 0 | Automático ou importado | compatibilidade do formato | src/core/catalog/demoPlan.ts |
| plan_json.versao | number | sim | 1/1 | 0 | Plano manual ou assistido | versao | src/components/review/SeasonRecapModal.tsx |
| plan_json.intervalo_revisao_dias | number | sim | 1/1 | 0 | Plano manual ou assistido | intervalo revisao dias | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.data_criacao | string | sim | 1/1 | 0 | Plano manual ou assistido | data criacao | src/core/catalog/demoPlan.ts |
| plan_json.data_proxima_revisao | string | sim | 1/1 | 0 | Plano manual ou assistido | data proxima revisao | src/components/review/SeasonRecapModal.tsx |
| plan_json.perfil_resumo | PerfilResumo | sim | 1/1 | 0 | Plano manual ou assistido | perfil resumo | src/core/catalog/demoPlan.ts |
| plan_json.perfil_resumo.objetivo_principal | string | sim | 1/1 | 0 | Plano manual ou assistido | objetivo principal | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.meta_objetivo | MetaObjetivo \| null | não | 1/1 | 0 | Plano manual ou assistido | meta objetivo | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.meta_objetivo.descricao | string \| null | não | 1/1 | 0 | Plano manual ou assistido | descricao | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.meta_objetivo.valor_alvo | number \| null | não | 0/1 | 0 | Plano manual ou assistido | valor alvo | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.meta_objetivo.unidade | string \| null | não | 0/1 | 0 | Plano manual ou assistido | unidade | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.meta_objetivo.prazo_semanas | number \| null | não | 1/1 | 0 | Plano manual ou assistido | prazo semanas | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.meta_objetivo.data_alvo | string \| null | não | 1/1 | 0 | Plano manual ou assistido | data calculada ou importada | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.nivel_experiencia | ExperienceLevel | sim | 1/1 | 0 | Plano manual ou assistido | nivel experiencia | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.disponibilidade_dias_semana | number | sim | 1/1 | 0 | Plano manual ou assistido | disponibilidade dias semana | src/core/catalog/demoPlan.ts |
| plan_json.perfil_resumo.disponibilidade_dias_semana_lista | DayOfWeek[] | sim | 1/1 | 0 | Plano manual ou assistido | disponibilidade dias semana lista | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.duracao_sessao_min | { min: number; max: number } | sim | 1/1 | 0 | Plano manual ou assistido | duracao sessao min | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.duracao_sessao_min.min | number | sim | 1/1 | 0 | Plano manual ou assistido | min | src/components/Choice.tsx |
| plan_json.perfil_resumo.duracao_sessao_min.max | number | sim | 1/1 | 0 | Plano manual ou assistido | max | src/components/Choice.tsx |
| plan_json.perfil_resumo.duracao_por_dia_min | DurationPerDayMap \| null | não | 1/1 | 0 | Plano manual ou assistido | duracao por dia min | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.janela_horario_preferencial | string \| null | não | 0/1 | 0 | Plano manual ou assistido | janela horario preferencial | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.peso_referencia_kg | number \| null | não | 1/1 | 0 | Plano manual ou assistido | peso referencia kg | src/core/catalog/demoPlan.ts |
| plan_json.perfil_resumo.gordura_corporal_estimada_pct | number \| null | não | 0/1 | 0 | Plano manual ou assistido | gordura corporal estimada pct | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.altura_cm | number \| null | não | 1/1 | 0 | Plano manual ou assistido | altura cm | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.sexo | BiologicalSex | não | 1/1 | 0 | Plano manual ou assistido | sexo | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.restricoes_movimento | string[] | sim | 0/1 | 0 | Plano manual ou assistido | restricoes movimento | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.perfil_resumo.equipamentos | string | não | 1/1 | 0 | Plano manual ou assistido | equipamentos | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.macrociclo_anual | { duracao_semanas: number; fases: MacrocyclePhase[]; } | sim | 1/1 | 0 | Plano manual ou assistido | macrociclo anual | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.duracao_semanas | number | sim | 1/1 | 0 | Plano manual ou assistido | duracao semanas | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases | MacrocyclePhase[] | sim | 0/1 | 0 | Plano manual ou assistido | fases | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].id | string | sim | 0/0 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| plan_json.macrociclo_anual.fases[].nome | string | sim | 0/0 | 0 | Plano manual ou assistido | nome | src/components/accounts/AccountSwitcher.tsx |
| plan_json.macrociclo_anual.fases[].tipo | PhaseType | sim | 0/0 | 0 | Plano manual ou assistido | tipo | src/components/review/SeasonRecapModal.tsx |
| plan_json.macrociclo_anual.fases[].semanas_inicio | number | sim | 0/0 | 0 | Plano manual ou assistido | semanas inicio | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].semanas_fim | number | sim | 0/0 | 0 | Plano manual ou assistido | semanas fim | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].foco | string | sim | 0/0 | 0 | Plano manual ou assistido | foco | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].volume_alvo_faixa | string | sim | 0/0 | 0 | Plano manual ou assistido | volume alvo faixa | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].rir_alvo_faixa | string | sim | 0/0 | 0 | Plano manual ou assistido | rir alvo faixa | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].reps_compostos | string | sim | 0/0 | 0 | Plano manual ou assistido | reps compostos | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].reps_isoladores | string | sim | 0/0 | 0 | Plano manual ou assistido | reps isoladores | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].descanso_compostos_seg | string | sim | 0/0 | 0 | Plano manual ou assistido | descanso compostos seg | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].estrategia_nutricional | string | sim | 0/0 | 0 | Plano manual ou assistido | estrategia nutricional | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].condicional | boolean | sim | 0/0 | 0 | Plano manual ou assistido | condicional | src/core/catalog/demoPlan.ts |
| plan_json.macrociclo_anual.fases[].condicao_ativacao | string \| null | não | 0/0 | 0 | Plano manual ou assistido | condicao ativacao | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo | { id: string; nome: string; tipo_fase: ActiveMesocyclePhaseType; duracao_semanas: number; semana_atual: number; parametros_fixos_ciclo: { divisao_treino: string; dias_semana_mapa: DayScheduleSlot[]; grupos_musculares_canonicos: MuscleGroup[]; volume_semanal_base_por_grupo: Record<string, number>; volume_efetivo_estimado_base_por_grupo: Record<string, number>; protocolo_aquecimento_especifico: { aquecimento_geral_min: number; mobilidade_dinamica: string; primeiro_composto_por_padrao: Array<{ serie: number; pct_carga_trabalho: number; reps: string; descanso_seg: number; rir_minimo: number; }>; exercicios_subsequentes_mesmo_grupo: string; regra_registro_app: string; }; regra_progressao: Record<string, unknown>; regras_decisao: { gate_clinico_dor: unknown; gatilhos_deload: string; gatilhos_ajuste_volume: string; gatilhos_troca_exercicio: string; gatilhos_nutricao: string; }; [key: string]: unknown; }; metas_diarias_e_por_serie: { nutricao_diaria: DailyNutritionTarget; hidratacao_meta_ml: number; sono_horas_meta: { min: number; ideal: number }; cardio_prescricao: CardioPrescription; suplementacao_diaria: CreatineSupplement[]; sessoes_treino: PrescribedWorkoutSession[]; }; metas_semanais_dinamicas: WeeklyDynamicTarget[]; } | sim | 1/1 | 0 | Plano manual ou assistido | mesociclo ativo | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.id | string | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| plan_json.mesociclo_ativo.nome | string | sim | 1/1 | 0 | Plano manual ou assistido | nome | src/components/accounts/AccountSwitcher.tsx |
| plan_json.mesociclo_ativo.tipo_fase | ActiveMesocyclePhaseType | sim | 1/1 | 0 | Plano manual ou assistido | tipo fase | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.duracao_semanas | number | sim | 1/1 | 0 | Plano manual ou assistido | duracao semanas | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.semana_atual | number | sim | 1/1 | 0 | Plano manual ou assistido | semana atual | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo | { divisao_treino: string; dias_semana_mapa: DayScheduleSlot[]; grupos_musculares_canonicos: MuscleGroup[]; volume_semanal_base_por_grupo: Record<string, number>; volume_efetivo_estimado_base_por_grupo: Record<string, number>; protocolo_aquecimento_especifico: { aquecimento_geral_min: number; mobilidade_dinamica: string; primeiro_composto_por_padrao: Array<{ serie: number; pct_carga_trabalho: number; reps: string; descanso_seg: number; rir_minimo: number; }>; exercicios_subsequentes_mesmo_grupo: string; regra_registro_app: string; }; regra_progressao: Record<string, unknown>; regras_decisao: { gate_clinico_dor: unknown; gatilhos_deload: string; gatilhos_ajuste_volume: string; gatilhos_troca_exercicio: string; gatilhos_nutricao: string; }; [key: string]: unknown; } | sim | 1/1 | 0 | Plano manual ou assistido | parametros fixos ciclo | src/components/review/SeasonRecapModal.tsx |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.divisao_treino | string | sim | 1/1 | 0 | Plano manual ou assistido | divisao treino | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.dias_semana_mapa | DayScheduleSlot[] | sim | 1/1 | 0 | Plano manual ou assistido | dias semana mapa | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.dias_semana_mapa[].dia_semana | DayOfWeek | sim | 7/7 | 0 | Plano manual ou assistido | dia semana | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.dias_semana_mapa[].tipo_dia | 'treino' \| 'descanso_cardio' \| 'descanso_total' | sim | 7/7 | 0 | Plano manual ou assistido | tipo dia | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.dias_semana_mapa[].sessao_id | string \| null | sim | 1/7 | 0 | Plano manual ou assistido | referência à sessão do plano | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.grupos_musculares_canonicos | MuscleGroup[] | sim | 1/1 | 0 | Plano manual ou assistido | grupos musculares canonicos | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.volume_semanal_base_por_grupo | Record<string, number> | sim | 1/1 | 0 | Plano manual ou assistido | volume semanal base por grupo | src/components/review/SeasonRecapModal.tsx |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.volume_efetivo_estimado_base_por_grupo | Record<string, number> | sim | 1/1 | 0 | Plano manual ou assistido | volume efetivo estimado base por grupo | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.protocolo_aquecimento_especifico | { aquecimento_geral_min: number; mobilidade_dinamica: string; primeiro_composto_por_padrao: Array<{ serie: number; pct_carga_trabalho: number; reps: string; descanso_seg: number; rir_minimo: number; }>; exercicios_subsequentes_mesmo_grupo: string; regra_registro_app: string; } | sim | 1/1 | 0 | Plano manual ou assistido | protocolo aquecimento especifico | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.protocolo_aquecimento_especifico.aquecimento_geral_min | number | sim | 1/1 | 0 | Plano manual ou assistido | aquecimento geral min | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.protocolo_aquecimento_especifico.mobilidade_dinamica | string | sim | 1/1 | 0 | Plano manual ou assistido | mobilidade dinamica | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.protocolo_aquecimento_especifico.primeiro_composto_por_padrao | Array<{ serie: number; pct_carga_trabalho: number; reps: string; descanso_seg: number; rir_minimo: number; }> | sim | 1/1 | 0 | Plano manual ou assistido | primeiro composto por padrao | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.protocolo_aquecimento_especifico.exercicios_subsequentes_mesmo_grupo | string | sim | 1/1 | 0 | Plano manual ou assistido | exercicios subsequentes mesmo grupo | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.protocolo_aquecimento_especifico.regra_registro_app | string | sim | 1/1 | 0 | Plano manual ou assistido | regra registro app | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.regra_progressao | Record<string, unknown> | sim | 1/1 | 0 | Plano manual ou assistido | regra progressao | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.regras_decisao | { gate_clinico_dor: unknown; gatilhos_deload: string; gatilhos_ajuste_volume: string; gatilhos_troca_exercicio: string; gatilhos_nutricao: string; } | sim | 1/1 | 0 | Plano manual ou assistido | regras decisao | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.regras_decisao.gate_clinico_dor | unknown | sim | 1/1 | 0 | Plano manual ou assistido | gate clinico dor | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.regras_decisao.gatilhos_deload | string | sim | 1/1 | 0 | Plano manual ou assistido | gatilhos deload | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.regras_decisao.gatilhos_ajuste_volume | string | sim | 1/1 | 0 | Plano manual ou assistido | gatilhos ajuste volume | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.regras_decisao.gatilhos_troca_exercicio | string | sim | 1/1 | 0 | Plano manual ou assistido | gatilhos troca exercicio | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.parametros_fixos_ciclo.regras_decisao.gatilhos_nutricao | string | sim | 1/1 | 0 | Plano manual ou assistido | gatilhos nutricao | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie | { nutricao_diaria: DailyNutritionTarget; hidratacao_meta_ml: number; sono_horas_meta: { min: number; ideal: number }; cardio_prescricao: CardioPrescription; suplementacao_diaria: CreatineSupplement[]; sessoes_treino: PrescribedWorkoutSession[]; } | sim | 1/1 | 0 | Plano manual ou assistido | metas diarias e por serie | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria | DailyNutritionTarget | sim | 1/1 | 0 | Plano manual ou assistido | nutricao diaria | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.calorias_kcal | number | sim | 1/1 | 0 | Plano manual ou assistido | calorias kcal | src/components/review/SeasonRecapModal.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.proteina_g | number | sim | 1/1 | 0 | Plano manual ou assistido | proteina g | src/components/DayCards.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.carboidrato_g | number | sim | 1/1 | 0 | Plano manual ou assistido | carboidrato g | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.gordura_g | number | sim | 1/1 | 0 | Plano manual ou assistido | gordura g | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.fibras_g | number | sim | 1/1 | 0 | Plano manual ou assistido | fibras g | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.diferenciar_dia_treino_descanso | boolean | sim | 1/1 | 0 | Plano manual ou assistido | diferenciar dia treino descanso | src/components/tabs/MacrosTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.nutricao_diaria.observacao | string | não | 0/1 | 0 | Plano manual ou assistido | observacao | src/components/tabs/HistoryTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.hidratacao_meta_ml | number | sim | 1/1 | 0 | Plano manual ou assistido | hidratacao meta ml | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sono_horas_meta | { min: number; ideal: number } | sim | 1/1 | 0 | Plano manual ou assistido | sono horas meta | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sono_horas_meta.min | number | sim | 1/1 | 0 | Plano manual ou assistido | min | src/components/Choice.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sono_horas_meta.ideal | number | sim | 1/1 | 0 | Plano manual ou assistido | ideal | src/components/DayCards.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao | CardioPrescription | sim | 1/1 | 0 | Plano manual ou assistido | cardio prescricao | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao.frequencia_semanal | number | sim | 1/1 | 0 | Plano manual ou assistido | frequencia semanal | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao.duracao_sessao_min | number | sim | 1/1 | 0 | Plano manual ou assistido | duracao sessao min | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao.modalidades_sugeridas | string[] | sim | 1/1 | 0 | Plano manual ou assistido | modalidades sugeridas | src/components/tabs/CardioTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao.intensidade | string | sim | 1/1 | 0 | Plano manual ou assistido | intensidade | src/components/tabs/CardioTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao.impacto | 'baixo' \| 'moderado' \| 'alto' | sim | 1/1 | 0 | Plano manual ou assistido | impacto | src/components/tabs/CardioTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao.relacao_treino | string | sim | 1/1 | 0 | Plano manual ou assistido | relacao treino | src/components/tabs/CardioTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.cardio_prescricao.dias_sugeridos | DayOfWeek[] \| null | não | 0/1 | 0 | Plano manual ou assistido | dias sugeridos | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria | CreatineSupplement[] | sim | 1/1 | 0 | Plano manual ou assistido | suplementacao diaria | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria[].nome | 'Creatina Monohidratada' | sim | 1/1 | 0 | Plano manual ou assistido | nome | src/components/accounts/AccountSwitcher.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria[].dose | string | sim | 1/1 | 0 | Plano manual ou assistido | dose | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria[].frequencia | string | sim | 1/1 | 0 | Plano manual ou assistido | frequencia | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.suplementacao_diaria[].observacao | string | sim | 1/1 | 0 | Plano manual ou assistido | observacao | src/components/tabs/HistoryTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino | PrescribedWorkoutSession[] | sim | 1/1 | 0 | Plano manual ou assistido | sessoes treino | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].sessao_id | string | sim | 1/1 | 0 | Plano manual ou assistido | referência à sessão do plano | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].nome | string | sim | 1/1 | 0 | Plano manual ou assistido | nome | src/components/accounts/AccountSwitcher.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].dia_semana | DayOfWeek | sim | 1/1 | 0 | Plano manual ou assistido | dia semana | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].duracao_alvo_min | number | sim | 1/1 | 0 | Plano manual ou assistido | duracao alvo min | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios | PrescribedExercise[] | sim | 1/1 | 0 | Plano manual ou assistido | exercicios | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].exercicio_id | string | sim | 1/1 | 0 | Plano manual ou assistido | exercicio id | src/components/planner/PlanEditor.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].ordem | number | sim | 1/1 | 0 | Plano manual ou assistido | ordem | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].nome | string | sim | 1/1 | 0 | Plano manual ou assistido | nome | src/components/accounts/AccountSwitcher.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].grupo_primario | MuscleGroup | sim | 1/1 | 0 | Plano manual ou assistido | grupo primario | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].grupos_sinergistas | MuscleGroup[] | sim | 1/1 | 0 | Plano manual ou assistido | grupos sinergistas | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].padrao_movimento | string | sim | 1/1 | 0 | Plano manual ou assistido | padrao movimento | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].carga_axial | AxialLoad | sim | 1/1 | 0 | Plano manual ou assistido | carga axial | src/components/tabs/WorkoutTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].equipamento | string | não | 1/1 | 0 | Plano manual ou assistido | equipamento | src/components/tabs/WorkoutTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].possui_modelo_3d | boolean | não | 1/1 | 0 | Plano manual ou assistido | possui modelo 3d | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].series_aquecimento_sugeridas | WarmupSetPrescription[] | sim | 1/1 | 0 | Plano manual ou assistido | series aquecimento sugeridas | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].series_aquecimento_sugeridas[].pct_carga_trabalho | number | sim | 1/1 | 0 | Plano manual ou assistido | pct carga trabalho | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].series_aquecimento_sugeridas[].reps | string | sim | 1/1 | 0 | Plano manual ou assistido | reps | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].series_aquecimento_sugeridas[].descanso_seg | number | sim | 1/1 | 0 | Plano manual ou assistido | descanso seg | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].series_validas_base | number | sim | 1/1 | 0 | Plano manual ou assistido | series validas base | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].reps_alvo_min | number | sim | 1/1 | 0 | Plano manual ou assistido | reps alvo min | src/components/tabs/WorkoutTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].reps_alvo_max | number | sim | 1/1 | 0 | Plano manual ou assistido | reps alvo max | src/components/tabs/WorkoutTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].rir_alvo_min | number | sim | 1/1 | 0 | Plano manual ou assistido | rir alvo min | src/components/tabs/WorkoutTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].rir_alvo_max | number | sim | 1/1 | 0 | Plano manual ou assistido | rir alvo max | src/components/tabs/WorkoutTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].descanso_alvo_seg | number | sim | 1/1 | 0 | Plano manual ou assistido | descanso alvo seg | src/components/tabs/WorkoutTab.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].descanso_min_seg | number | não | 1/1 | 0 | Plano manual ou assistido | descanso min seg | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].descanso_max_seg | number | não | 1/1 | 0 | Plano manual ou assistido | descanso max seg | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].tipo_serie_padrao | 'trabalho' | sim | 1/1 | 0 | Plano manual ou assistido | tipo serie padrao | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].permite_serie_calibracao | boolean | não | 1/1 | 0 | Plano manual ou assistido | permite serie calibracao | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino[].exercicios[].notas_tecnicas_biomecanica | string | não | 1/1 | 0 | Plano manual ou assistido | notas tecnicas biomecanica | src/components/tabs/ActiveExerciseRunner.tsx |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas | WeeklyDynamicTarget[] | sim | 1/1 | 0 | Plano manual ou assistido | metas semanais dinamicas | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].semana_mesociclo | number | sim | 4/4 | 0 | Plano manual ou assistido | semana mesociclo | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].foco_semana | string | sim | 4/4 | 0 | Plano manual ou assistido | foco semana | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].rir_alvo_compostos | string | sim | 4/4 | 0 | Plano manual ou assistido | rir alvo compostos | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].rir_alvo_isoladores | string | sim | 4/4 | 0 | Plano manual ou assistido | rir alvo isoladores | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].ajustes_series_por_exercicio | Record<string, number> | sim | 0/4 | 0 | Plano manual ou assistido | ajustes series por exercicio | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].volume_semanal_total_series_validas | number | sim | 4/4 | 0 | Plano manual ou assistido | volume semanal total series validas | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].volume_semanal_por_grupo | Record<string, number> | sim | 4/4 | 0 | Plano manual ou assistido | volume semanal por grupo | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].peso_corporal_meta_kg | number \| null | sim | 0/4 | 0 | Plano manual ou assistido | peso corporal meta kg | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].peso_corporal_faixa_min_kg | number \| null | sim | 0/4 | 0 | Plano manual ou assistido | peso corporal faixa min kg | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].peso_corporal_faixa_max_kg | number \| null | sim | 0/4 | 0 | Plano manual ou assistido | peso corporal faixa max kg | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].observacao_peso | string | não | 0/4 | 0 | Plano manual ou assistido | observacao peso | src/core/catalog/demoPlan.ts |
| plan_json.mesociclo_ativo.metas_semanais_dinamicas[].incluir_calibracao_rir | boolean | sim | 4/4 | 0 | Plano manual ou assistido | incluir calibracao rir | src/core/catalog/demoPlan.ts |
| plan_json.override_temporario | TemporaryOverride | sim | 1/1 | 0 | Plano manual ou assistido | override temporario | src/components/review/SeasonRecapModal.tsx |
| plan_json.override_temporario.ativo | boolean | sim | 1/1 | 0 | Plano manual ou assistido | ativo | src/components/review/SeasonRecapModal.tsx |
| plan_json.override_temporario.tipo | 'deload' \| 'retomada_pos_pausa' \| 'ajuste_sono' \| null | sim | 0/1 | 0 | Plano manual ou assistido | tipo | src/components/review/SeasonRecapModal.tsx |
| plan_json.override_temporario.data_inicio | string \| null | sim | 0/1 | 0 | Plano manual ou assistido | data inicio | src/core/catalog/demoPlan.ts |
| plan_json.override_temporario.data_fim | string \| null | sim | 0/1 | 0 | Plano manual ou assistido | data fim | src/core/catalog/demoPlan.ts |
| plan_json.override_temporario.multiplicador_series | number \| null | sim | 0/1 | 0 | Plano manual ou assistido | multiplicador series | src/core/catalog/demoPlan.ts |
| plan_json.override_temporario.rir_alvo | string \| null | sim | 0/1 | 0 | Plano manual ou assistido | rir alvo | src/core/catalog/demoPlan.ts |
| plan_json.override_temporario.auto_reverter | boolean | sim | 1/1 | 0 | Plano manual ou assistido | auto reverter | src/core/catalog/demoPlan.ts |
| plan_json.override_temporario.motivo | string \| null | sim | 0/1 | 0 | Plano manual ou assistido | motivo | src/components/review/SeasonRecapModal.tsx |
| plan_json.estado_controle | ControlState | sim | 1/1 | 0 | Plano manual ou assistido | estado controle | src/components/planner/PlanEditor.tsx |
| plan_json.estado_controle.sinal_pendente_dieta | string \| null | sim | 0/1 | 0 | Plano manual ou assistido | sinal pendente dieta | src/core/catalog/demoPlan.ts |
| plan_json.estado_controle.sinal_pendente_volume | Record<string, unknown> \| null | sim | 0/1 | 0 | Plano manual ou assistido | sinal pendente volume | src/core/catalog/demoPlan.ts |
| plan_json.estado_controle.mediana_fadiga_pessoal | number \| null | sim | 0/1 | 0 | Plano manual ou assistido | mediana fadiga pessoal | src/core/catalog/demoPlan.ts |
| plan_json.estado_controle.exercicios_bloqueados | BlockedExerciseEntry[] | sim | 0/1 | 0 | Plano manual ou assistido | exercicios bloqueados | src/components/planner/PlanEditor.tsx |
| plan_json.estado_controle.exercicios_bloqueados[].exercicio_id | string | sim | 0/0 | 0 | Plano manual ou assistido | exercicio id | src/components/planner/PlanEditor.tsx |
| plan_json.estado_controle.exercicios_bloqueados[].nome | string | sim | 0/0 | 0 | Plano manual ou assistido | nome | src/components/accounts/AccountSwitcher.tsx |
| plan_json.estado_controle.exercicios_bloqueados[].motivo | string | sim | 0/0 | 0 | Plano manual ou assistido | motivo | src/components/review/SeasonRecapModal.tsx |
| plan_json.estado_controle.exercicios_bloqueados[].data_bloqueio | string | sim | 0/0 | 0 | Plano manual ou assistido | data bloqueio | Sem referência direta |
| plan_json.estado_controle.exercicios_bloqueados[].origem | 'auditoria_agente' \| 'usuario_manual' | não | 0/0 | 0 | Plano manual ou assistido | origem | Sem referência direta |
| plan_json.estado_controle.ultima_calibracao_rir | string \| null | sim | 0/1 | 0 | Plano manual ou assistido | ultima calibracao rir | src/core/catalog/demoPlan.ts |
| plan_json.estado_controle.tendencia_peso_28_40d_kg_sem | number \| null | sim | 0/1 | 0 | Plano manual ou assistido | tendencia peso 28 40d kg sem | src/core/catalog/demoPlan.ts |
| plan_json.estado_controle.data_inicio_creatina | string \| null | não | 1/1 | 0 | Plano manual ou assistido | data inicio creatina | src/components/onboarding/OnboardingFlow.tsx |
| plan_json.estado_controle.alerta_clinico_resumo | string \| null | não | 0/1 | 0 | Plano manual ou assistido | alerta clinico resumo | src/core/catalog/demoPlan.ts |
| plan_json.historico_ajustes | AdjustmentHistoryEntry[] | sim | 1/1 | 0 | Plano manual ou assistido | historico ajustes | src/components/review/SeasonRecapModal.tsx |
| plan_json.historico_ajustes[].versao | number | sim | 1/1 | 0 | Plano manual ou assistido | versao | src/components/review/SeasonRecapModal.tsx |
| plan_json.historico_ajustes[].data | string | sim | 1/1 | 0 | Plano manual ou assistido | data | src/components/ActivityFeedback.tsx |
| plan_json.historico_ajustes[].tipo_evento | AdjustmentEventType | sim | 1/1 | 0 | Plano manual ou assistido | tipo evento | src/core/catalog/demoPlan.ts |
| plan_json.historico_ajustes[].resumo_alteracoes | string[] | sim | 1/1 | 0 | Plano manual ou assistido | resumo alteracoes | src/core/catalog/demoPlan.ts |
| plan_json.historico_ajustes[].justificativa_evidencia | string | sim | 1/1 | 0 | Plano manual ou assistido | justificativa evidencia | src/components/review/SeasonRecapModal.tsx |
| plan_json.historico_ajustes[].orientacao_clinica_curta | string \| null | não | 0/1 | 0 | Plano manual ou assistido | orientacao clinica curta | src/core/catalog/demoPlan.ts |
| report_markdown | string \| null | sim | 1/1 | 0 | Plano e Protocolo | relatório da revisão | src/components/tabs/ReviewActions.tsx |
| summary_diff_markdown | string \| null | sim | 1/1 | 0 | Plano e Protocolo | comparação entre versões | src/core/storage/backupRecords.ts |
| is_active | boolean | sim | 1/1 | 0 | Automático ou importado | seleção do plano vigente | src/core/engine/focus.ts |

## disabled_exercises

Preferências · impedir nova prescrição. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em DisabledExerciseRecord — 0.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| exercicio_id | string | sim | 0/0 | 0 | Preferências | exercicio id | src/components/planner/PlanEditor.tsx |
| motivo | string | sim | 0/0 | 0 | Preferências | motivo | src/components/review/SeasonRecapModal.tsx |
| disabled_at | string | sim | 0/0 | 0 | Preferências | disabled at | src/core/storage/backupRecords.ts |

## clinical_flags

Alerta de dor · sinalizar bloqueio ou cautela. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em ClinicalFlagRecord — 0.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| exercicio_id | string | sim | 0/0 | 0 | Alerta de dor | exercicio id | src/components/planner/PlanEditor.tsx |
| status | ClinicalFlagStatus | sim | 0/0 | 0 | Alerta de dor | status | src/components/tabs/ActiveExerciseRunner.tsx |
| updated_at | string | sim | 0/0 | 0 | Automático ou importado | última alteração | src/components/onboarding/OnboardingFlow.tsx |
| note | string \| null | sim | 0/0 | 0 | Alerta de dor | note | src/components/tabs/HistoryTab.tsx |

## workout_sessions

Hoje e Treinos · localizar a sessão e medir duração. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em WorkoutSessionLog — 1.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| date | string | sim | 1/1 | 0 | Automático ou importado | dia de referência | src/components/WeeklyFocus.tsx |
| plan_version | number | sim | 1/1 | 0 | Automático ou importado | versão usada na sessão | src/components/tabs/HistoryTab.tsx |
| sessao_id | string | sim | 1/1 | 0 | Hoje e Treinos | referência à sessão do plano | src/components/planner/PlanEditor.tsx |
| started_at | string | sim | 1/1 | 0 | Automático ou importado | início | src/components/tabs/ActiveExerciseRunner.tsx |
| finished_at | string \| null | sim | 1/1 | 0 | Automático ou importado | término | src/components/tabs/ActiveExerciseRunner.tsx |
| tempo_total_treino_min | number \| null | sim | 1/1 | 0 | Hoje e Treinos | tempo total treino min | src/components/tabs/HistoryTab.tsx |
| override_type_applied | string \| null | sim | 0/1 | 0 | Hoje e Treinos | ajuste de prescrição aplicado | src/core/storage/backupRecords.ts |
| status | 'in_progress' \| 'completed' \| 'abandoned' | sim | 1/1 | 0 | Hoje e Treinos | status | src/components/tabs/ActiveExerciseRunner.tsx |

## exercise_executions

Execução de treino · associar exercício e prescrição. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em ExerciseExecutionLog — 1.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| session_id | string | sim | 1/1 | 0 | Automático ou importado | vínculo com sessão gravada | src/components/tabs/HistoryTab.tsx |
| exercicio_id | string | sim | 1/1 | 0 | Execução de treino | exercicio id | src/components/planner/PlanEditor.tsx |
| substituted_exercicio_id | string \| null | sim | 0/1 | 0 | Execução de treino | exercício substituto | src/components/tabs/ActiveExerciseRunner.tsx |
| substitution_reason | string \| null | sim | 0/1 | 0 | Execução de treino | motivo da substituição | src/core/engine/metricsEngine.ts |
| ordem_prescrita | number | sim | 1/1 | 0 | Execução de treino | ordem prescrita | src/components/tabs/SelfAssessmentTab.tsx |
| ordem_executada | number | sim | 1/1 | 0 | Automático ou importado | ordem executada | src/components/tabs/HistoryTab.tsx |
| concluido_direto | boolean | sim | 1/1 | 0 | Execução de treino | distingue conclusão sem cronometragem | src/components/tabs/HistoryTab.tsx |
| prescribed_sets | number | sim | 1/1 | 0 | Execução de treino | quantidade de séries prevista | src/components/tabs/ActiveExerciseRunner.tsx |
| prescribed_reps_min | number | sim | 1/1 | 0 | Execução de treino | mínimo de repetições | src/components/tabs/ActiveExerciseRunner.tsx |
| prescribed_reps_max | number | sim | 1/1 | 0 | Execução de treino | máximo de repetições | src/components/tabs/ActiveExerciseRunner.tsx |
| prescribed_rir_min | number | sim | 1/1 | 0 | Execução de treino | mínimo de repetições em reserva | src/components/tabs/ActiveExerciseRunner.tsx |
| prescribed_rir_max | number | sim | 1/1 | 0 | Execução de treino | máximo de repetições em reserva | src/components/tabs/ActiveExerciseRunner.tsx |
| prescribed_rest_seg | number | sim | 1/1 | 0 | Execução de treino | referência de descanso em segundos | src/components/tabs/ActiveExerciseRunner.tsx |

## set_logs

Séries e Treinos · avaliar execução e descanso. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em SetLog — 2.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 2/2 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| exercise_execution_id | string | sim | 2/2 | 0 | Automático ou importado | vínculo com exercício executado | src/components/tabs/ActiveExerciseRunner.tsx |
| set_index | number | sim | 2/2 | 0 | Automático ou importado | posição da série | src/components/tabs/ActiveExerciseRunner.tsx |
| tipo_serie | SetType | sim | 2/2 | 0 | Séries e Treinos | tipo serie | src/components/tabs/ActiveExerciseRunner.tsx |
| status_serie | SetStatus | sim | 2/2 | 0 | Séries e Treinos | status serie | src/components/tabs/ActiveExerciseRunner.tsx |
| carga_kg | number \| null | sim | 2/2 | 0 | Séries e Treinos | carga kg | src/components/tabs/ActiveExerciseRunner.tsx |
| reps_feitas | number \| null | sim | 2/2 | 0 | Séries e Treinos | reps feitas | src/components/tabs/ActiveExerciseRunner.tsx |
| rir_real | number \| null | sim | 2/2 | 0 | Séries e Treinos | repetições em reserva ao encerrar | src/components/tabs/ActiveExerciseRunner.tsx |
| tempo_execucao_serie_seg | number \| null | sim | 2/2 | 0 | Séries e Treinos | tempo execucao serie seg | src/components/tabs/ActiveExerciseRunner.tsx |
| descanso_real_seg | number \| null | sim | 2/2 | 0 | Séries e Treinos | descanso real seg | src/components/tabs/ActiveExerciseRunner.tsx |
| amplitude_rom | RomRating \| null | sim | 2/2 | 0 | Séries e Treinos | amplitude de movimento | src/components/tabs/ActiveExerciseRunner.tsx |
| fadiga_alta_serie | boolean | sim | 2/2 | 0 | Séries e Treinos | fadiga alta serie | src/components/tabs/ActiveExerciseRunner.tsx |
| dor_0_10 | number \| null | sim | 0/2 | 0 | Séries e Treinos | dor 0 10 | src/components/tabs/ActiveExerciseRunner.tsx |
| red_flags | RedFlag[] | sim | 0/2 | 0 | Séries e Treinos | sinais clínicos de alerta | src/components/tabs/ActiveExerciseRunner.tsx |
| started_at | string | sim | 2/2 | 0 | Automático ou importado | início | src/components/tabs/ActiveExerciseRunner.tsx |
| finished_at | string \| null | sim | 2/2 | 0 | Automático ou importado | término | src/components/tabs/ActiveExerciseRunner.tsx |

## cardio_logs

Cardio e Treinos · medir atividade aeróbica. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em CardioLog — 1.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| date | string | sim | 1/1 | 0 | Automático ou importado | dia de referência | src/components/WeeklyFocus.tsx |
| is_alternativo | boolean | sim | 1/1 | 0 | Cardio e Treinos | is alternativo | src/components/tabs/CardioTab.tsx |
| modalidade | string | sim | 1/1 | 0 | Cardio e Treinos | modalidade | src/components/tabs/CardioTab.tsx |
| intensidade | CardioIntensity | sim | 1/1 | 0 | Cardio e Treinos | intensidade | src/components/tabs/CardioTab.tsx |
| impacto | CardioImpact | sim | 1/1 | 0 | Cardio e Treinos | impacto | src/components/tabs/CardioTab.tsx |
| relacao_treino | CardioTrainingRelation | sim | 1/1 | 0 | Cardio e Treinos | relacao treino | src/components/tabs/CardioTab.tsx |
| duracao_meta_min | number | sim | 1/1 | 0 | Cardio e Treinos | duracao meta min | src/components/tabs/CardioTab.tsx |
| duracao_real_seg | number | sim | 1/1 | 0 | Cardio e Treinos | duracao real seg | src/components/tabs/CardioTab.tsx |
| tempo_prolongado_seg | number | sim | 1/1 | 0 | Cardio e Treinos | tempo prolongado seg | src/components/tabs/CardioTab.tsx |
| started_at | string | sim | 1/1 | 0 | Automático ou importado | início | src/components/tabs/ActiveExerciseRunner.tsx |
| finished_at | string \| null | sim | 1/1 | 0 | Automático ou importado | término | src/components/tabs/ActiveExerciseRunner.tsx |

## meal_logs

Alimentação · contabilizar consumo. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em MealLog — 0.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 0/0 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| date | string | sim | 0/0 | 0 | Automático ou importado | dia de referência | src/components/WeeklyFocus.tsx |
| logged_at | string | sim | 0/0 | 0 | Automático ou importado | instante do lançamento | src/components/tabs/HydrationTab.tsx |
| nome_refeicao | string | sim | 0/0 | 0 | Alimentação | nome refeicao | src/components/tabs/HistoryTab.tsx |
| carboidrato_g | number | sim | 0/0 | 0 | Alimentação | carboidrato g | src/components/planner/PlanEditor.tsx |
| fibras_g | number | sim | 0/0 | 0 | Alimentação | fibras g | src/components/planner/PlanEditor.tsx |
| proteina_g | number | sim | 0/0 | 0 | Alimentação | proteina g | src/components/DayCards.tsx |
| gordura_g | number | sim | 0/0 | 0 | Alimentação | gordura g | src/components/planner/PlanEditor.tsx |
| calorias_kcal | number | sim | 0/0 | 0 | Alimentação | calorias kcal | src/components/review/SeasonRecapModal.tsx |
| origem_registro | MealOrigin | sim | 0/0 | 0 | Alimentação | origem registro | src/components/tabs/MacrosTab.tsx |
| confianca_ia | 'baixa' \| 'media' \| 'alta' \| null | sim | 0/0 | 0 | Alimentação | confianca ia | src/components/tabs/MacrosTab.tsx |
| itens | MealFoodItem[] | sim | 0/0 | 0 | Alimentação | itens | src/components/tabs/MacrosTab.tsx |
| itens[].nome | string | sim | 0/0 | 0 | Alimentação | nome | src/components/accounts/AccountSwitcher.tsx |
| itens[].porcao_estimada | string | sim | 0/0 | 0 | Alimentação | porcao estimada | src/core/ai/macroVisionService.ts |
| itens[].carboidrato_g | number | sim | 0/0 | 0 | Alimentação | carboidrato g | src/components/planner/PlanEditor.tsx |
| itens[].fibras_g | number | sim | 0/0 | 0 | Alimentação | fibras g | src/components/planner/PlanEditor.tsx |
| itens[].proteina_g | number | sim | 0/0 | 0 | Alimentação | proteina g | src/components/DayCards.tsx |
| itens[].gordura_g | number | sim | 0/0 | 0 | Alimentação | gordura g | src/components/planner/PlanEditor.tsx |
| itens[].calorias_kcal | number | sim | 0/0 | 0 | Alimentação | calorias kcal | src/components/review/SeasonRecapModal.tsx |

## meal_favorites

Alimentação · reaproveitar refeições. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em MealFavorite — 0.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 0/0 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| nome_refeicao | string | sim | 0/0 | 0 | Alimentação | nome refeicao | src/components/tabs/HistoryTab.tsx |
| carboidrato_g | number | sim | 0/0 | 0 | Alimentação | carboidrato g | src/components/planner/PlanEditor.tsx |
| fibras_g | number | sim | 0/0 | 0 | Alimentação | fibras g | src/components/planner/PlanEditor.tsx |
| proteina_g | number | sim | 0/0 | 0 | Alimentação | proteina g | src/components/DayCards.tsx |
| gordura_g | number | sim | 0/0 | 0 | Alimentação | gordura g | src/components/planner/PlanEditor.tsx |
| calorias_kcal | number | sim | 0/0 | 0 | Alimentação | calorias kcal | src/components/review/SeasonRecapModal.tsx |
| itens | MealFoodItem[] | sim | 0/0 | 0 | Alimentação | itens | src/components/tabs/MacrosTab.tsx |
| itens[].nome | string | sim | 0/0 | 0 | Alimentação | nome | src/components/accounts/AccountSwitcher.tsx |
| itens[].porcao_estimada | string | sim | 0/0 | 0 | Alimentação | porcao estimada | src/core/ai/macroVisionService.ts |
| itens[].carboidrato_g | number | sim | 0/0 | 0 | Alimentação | carboidrato g | src/components/planner/PlanEditor.tsx |
| itens[].fibras_g | number | sim | 0/0 | 0 | Alimentação | fibras g | src/components/planner/PlanEditor.tsx |
| itens[].proteina_g | number | sim | 0/0 | 0 | Alimentação | proteina g | src/components/DayCards.tsx |
| itens[].gordura_g | number | sim | 0/0 | 0 | Alimentação | gordura g | src/components/planner/PlanEditor.tsx |
| itens[].calorias_kcal | number | sim | 0/0 | 0 | Alimentação | calorias kcal | src/components/review/SeasonRecapModal.tsx |
| created_at | string | sim | 0/0 | 0 | Automático ou importado | instante de criação | src/components/onboarding/OnboardingFlow.tsx |

## pending_ai_queue

Análise de refeições · retomar solicitação pendente. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em PendingAiQueueItem — 0.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 0/0 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| type | 'meal_photo' \| 'meal_text' | sim | 0/0 | 0 | Análise de refeições | type | src/components/ActivityFeedback.tsx |
| target_date | string | sim | 0/0 | 0 | Análise de refeições | target date | src/core/ai/macroVisionService.ts |
| text_prompt | string \| null | sim | 0/0 | 0 | Análise de refeições | descrição fornecida para análise | src/core/ai/macroVisionService.ts |
| image_base64 | string \| null | sim | 0/0 | 0 | Análise de refeições | imagem fornecida para análise | src/core/ai/macroVisionService.ts |
| mime_type | string \| null | sim | 0/0 | 0 | Análise de refeições | mime type | src/core/ai/avatarAssistantService.ts |
| status | 'pending' \| 'processing' \| 'failed' | sim | 0/0 | 0 | Análise de refeições | status | src/components/tabs/ActiveExerciseRunner.tsx |
| error_message | string \| null | sim | 0/0 | 0 | Análise de refeições | diagnóstico de falha | src/core/ai/macroVisionService.ts |
| created_at | string | sim | 0/0 | 0 | Automático ou importado | instante de criação | src/components/onboarding/OnboardingFlow.tsx |

## hydration_logs

Água · acumular consumo diário. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em HydrationLog — 1.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| date | string | sim | 1/1 | 0 | Automático ou importado | dia de referência | src/components/WeeklyFocus.tsx |
| logged_at | string | sim | 1/1 | 0 | Automático ou importado | instante do lançamento | src/components/tabs/HydrationTab.tsx |
| agua_ml | number | sim | 1/1 | 0 | Água | agua ml | src/components/DayCards.tsx |
| modo_registro | HydrationMode | sim | 1/1 | 0 | Água | modo registro | src/components/tabs/HydrationTab.tsx |

## sleep_logs

Sono · acompanhar recuperação. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em SleepLog — 1.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| date | string | sim | 1/1 | 0 | Automático ou importado | dia de referência | src/components/WeeklyFocus.tsx |
| horas_sono | number | sim | 1/1 | 0 | Sono | horas sono | src/components/DayCards.tsx |
| qualidade_sono | 1 \| 2 \| 3 \| 4 \| 5 | sim | 1/1 | 0 | Sono | qualidade sono | src/components/tabs/HistoryTab.tsx |
| observacao | string \| null | sim | 0/1 | 0 | Sono | observacao | src/components/tabs/HistoryTab.tsx |

## daily_checkins

Autoavaliação · acompanhar rotina e medidas. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em DailyCheckinLog — 1.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| date | string | sim | 1/1 | 0 | Automático ou importado | dia de referência | src/components/WeeklyFocus.tsx |
| fadiga_1_5 | 1 \| 2 \| 3 \| 4 \| 5 \| null | sim | 1/1 | 0 | Autoavaliação | grau de cansaço informado | src/components/tabs/HistoryTab.tsx |
| nota_excecao_tipo | ExceptionType | sim | 1/1 | 0 | Autoavaliação | nota excecao tipo | src/components/tabs/HistoryTab.tsx |
| nota_excecao_texto | string \| null | sim | 0/1 | 0 | Autoavaliação | contexto de mudança de rotina | src/components/tabs/HistoryTab.tsx |
| creatina_tomada | boolean \| null | sim | 1/1 | 0 | Autoavaliação | creatina tomada | src/components/tabs/HistoryTab.tsx |
| peso_jejum_kg | number \| null | sim | 0/1 | 0 | Autoavaliação | peso jejum kg | src/components/tabs/HistoryTab.tsx |
| cintura_cm | number \| null | sim | 0/1 | 0 | Autoavaliação | cintura cm | src/components/tabs/HistoryTab.tsx |

## gamification_state

Automático · manter progresso do perfil. Pessoal, vinculado ao perfil. Total de registros em GamificationState — 1.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | 'default' | sim | 1/1 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| total_xp | number | sim | 1/1 | 0 | Automático | experiência acumulada | src/components/tabs/SelfAssessmentTab.tsx |
| level | number | sim | 1/1 | 0 | Automático | nível alcançado | src/components/avatar/BayGymAvatars.tsx |
| current_streak_days | number | sim | 1/1 | 0 | Automático | sequência atual | src/App.tsx |
| longest_streak_days | number | sim | 1/1 | 0 | Automático | maior sequência | src/core/storage/backupRecords.ts |
| badges | string[] | sim | 1/1 | 0 | Automático | conquistas | src/components/tabs/SelfAssessmentTab.tsx |
| last_active_date | string \| null | sim | 1/1 | 0 | Automático | último dia com atividade | src/core/storage/backupRecords.ts |

## gamification_events

Automático · justificar recompensa e pontuação. Pessoal, vinculado ao perfil. Total de registros em GamificationEvent — 7.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 7/7 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| date | string | sim | 7/7 | 0 | Automático ou importado | dia de referência | src/components/WeeklyFocus.tsx |
| created_at | string | sim | 7/7 | 0 | Automático ou importado | instante de criação | src/components/onboarding/OnboardingFlow.tsx |
| category | 'treino' \| 'cardio' \| 'macros' \| 'hidratacao' \| 'sono' \| 'autoavaliacao' \| 'deload' | sim | 7/7 | 0 | Automático | category | src/core/storage/backupRecords.ts |
| xp | number | sim | 7/7 | 0 | Automático | xp | src/core/storage/backupRecords.ts |
| label | string | sim | 7/7 | 0 | Automático | label | src/components/DayCards.tsx |
| precision_bonus | boolean | sim | 7/7 | 0 | Automático | bônus por precisão | src/core/engine/gamificationEngine.ts |

## avatar_insights

Assistente · armazenar orientação. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em AvatarInsight — 0.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| id | string | sim | 0/0 | 0 | Automático ou importado | identificador local | src/components/Choice.tsx |
| created_at | string | sim | 0/0 | 0 | Automático ou importado | instante de criação | src/components/onboarding/OnboardingFlow.tsx |
| source | 'local' \| 'gemini' | sim | 0/0 | 0 | Assistente | source | src/core/ai/avatarAssistantService.ts |
| mood | 'turbo' \| 'pr' \| 'calibracao' \| 'deload' \| 'atencao' \| 'neutro' | sim | 0/0 | 0 | Assistente | mood | src/components/avatar/Baymax3DCompanion.tsx |
| message | string | sim | 0/0 | 0 | Assistente | message | src/components/onboarding/OnboardingFlow.tsx |

## active_timer

Cronômetro · retomar atividade. Pessoal, pode revelar dados sensíveis de saúde. Total de registros em ActiveTimerSnapshot — 0.

| Campo | Tipo | Obrigatório | Preenchidos | Falhas | Origem | Finalidade no fluxo | Referência |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| kind | 'workout_set' \| 'workout_rest' \| 'cardio' | sim | 0/0 | 0 | Cronômetro | kind | src/components/ActivityFeedback.tsx |
| ref_id | string | sim | 0/0 | 0 | Cronômetro | atividade vinculada | src/components/tabs/ActiveExerciseRunner.tsx |
| started_at | string | sim | 0/0 | 0 | Automático ou importado | início | src/components/tabs/ActiveExerciseRunner.tsx |
| paused_at | string \| null | sim | 0/0 | 0 | Cronômetro | início da pausa | src/components/tabs/CardioTab.tsx |
| accumulated_paused_ms | number | sim | 0/0 | 0 | Cronômetro | pausas acumuladas em milissegundos | src/core/engine/metricsEngine.ts |
| target_sec | number | sim | 0/0 | 0 | Cronômetro | duração prevista em segundos | src/components/tabs/ActiveExerciseRunner.tsx |
| cardio_meta | { isAlternativo: boolean; modalidade: string; intensidade: CardioIntensity; impacto: CardioImpact; duracaoMetaMin: number; prolonging: boolean; } | não | 0/0 | 0 | Cronômetro | dados de retomada do cardio | src/components/tabs/CardioTab.tsx |
| cardio_meta.isAlternativo | boolean | sim | 0/0 | 0 | Cronômetro | sessão extra | src/components/tabs/CardioTab.tsx |
| cardio_meta.modalidade | string | sim | 0/0 | 0 | Cronômetro | modalidade | src/components/tabs/CardioTab.tsx |
| cardio_meta.intensidade | CardioIntensity | sim | 0/0 | 0 | Cronômetro | intensidade | src/components/tabs/CardioTab.tsx |
| cardio_meta.impacto | CardioImpact | sim | 0/0 | 0 | Cronômetro | impacto | src/components/tabs/CardioTab.tsx |
| cardio_meta.duracaoMetaMin | number | sim | 0/0 | 0 | Cronômetro | duração prevista em minutos | src/components/tabs/CardioTab.tsx |
| cardio_meta.prolonging | boolean | sim | 0/0 | 0 | Cronômetro | continuação após atingir a meta | src/components/tabs/CardioTab.tsx |
| set_execution | { started_at: string; elapsed_sec: number } | não | 0/0 | 0 | Cronômetro | set execution | src/components/tabs/ActiveExerciseRunner.tsx |
| set_execution.started_at | string | sim | 0/0 | 0 | Automático ou importado | início | src/components/tabs/ActiveExerciseRunner.tsx |
| set_execution.elapsed_sec | number | sim | 0/0 | 0 | Cronômetro | tempo decorrido em segundos | src/components/tabs/ActiveExerciseRunner.tsx |
