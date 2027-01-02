import { scientificMemory } from './scientificMemory';
import { planFields, snapshotFields } from '../storage/exportFields';
import { reviewPeriod, type ManualPeriod } from '@/core/engine/reviewSchedule';
import { getPromptCatalogSummary } from '@/core/catalog/exerciseCatalog';
import type { HyproDatabaseSnapshot } from '@/core/storage/types';
import type { PlanoAtivo } from '@/core/types/protocol';
import { computeAdaptiveCalibration } from './adaptiveCalibration';
import { computeReviewAggregates } from './metricsEngine';

function groupBy<T>(items: readonly T[], keyFor: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFor(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

const day = (date: string) => date.slice(0, 10);

function withoutSecrets<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (key, item: unknown) =>
      /(api[_-]?key|gemini[_-]?key|secret)/i.test(key) ? undefined : item
    )
  ) as T;
}

export function createReviewPacket(snapshot: HyproDatabaseSnapshot, todayIso: string, custom?: ManualPeriod) {
  const active = snapshot.plan_versions.find((version) => version.is_active);
  if (!active) throw new Error('Nenhum plano ativo encontrado.');
  const plano = planFields(withoutSecrets(JSON.parse(active.plan_json) as PlanoAtivo));
  const { inicio, fim } = reviewPeriod(plano, todayIso, custom);
  const inPeriod = <T extends { date: string }>(records: T[]) =>
    records.filter(({ date }) => day(date) >= inicio && day(date) <= fim);

  const executions = groupBy(snapshot.exercise_executions, (record) => record.session_id);
  const sets = groupBy(snapshot.set_logs, (record) => record.exercise_execution_id);
  const fields = snapshotFields(snapshot);
  const profile = fields.user_profile;

  let inicioHistorico: string | null = null;
  let fimHistorico: string | null = null;
  for (const records of [
    snapshot.workout_sessions,
    snapshot.cardio_logs,
    snapshot.meal_logs,
    snapshot.hydration_logs,
    snapshot.sleep_logs,
    snapshot.daily_checkins,
  ]) {
    for (const record of records) {
      const date = day(record.date);
      if (inicioHistorico === null || date < inicioHistorico) inicioHistorico = date;
      if (fimHistorico === null || date > fimHistorico) fimHistorico = date;
    }
  }

  const dadosCompletos = withoutSecrets({
    ...fields,
    plan_versions: fields.plan_versions.map(({ plan_json, original_json: _original, ...version }) => {
      let cleanPlanJson = plan_json;
      try {
        cleanPlanJson = JSON.stringify(withoutSecrets(JSON.parse(plan_json)));
      } catch {
        // Keep raw string if an old archived version is malformed
      }
      return {
        ...version,
        plan_json: cleanPlanJson,
      };
    }),
    pending_ai_queue: snapshot.pending_ai_queue
      .filter((item) => item.type !== 'meal_photo')
      .map(({ image_base64: _image, ...item }) => item),
    // Local body progress photos stay strictly on-device and are never included in review packets
    progress_photos: [],
  });

  const calibracaoLocal = computeAdaptiveCalibration({
    todayIso: fim,
    activePlan: plano,
    creatineStartDate: profile?.data_inicio_creatina ?? plano.estado_controle?.data_inicio_creatina ?? null,
    workoutSessions: snapshot.workout_sessions,
    exerciseExecutions: snapshot.exercise_executions,
    setLogs: snapshot.set_logs,
    mealLogs: snapshot.meal_logs,
    sleepLogs: snapshot.sleep_logs,
    dailyCheckins: snapshot.daily_checkins,
    hasPainWarning: snapshot.clinical_flags.some(
      (f) => f.status === 'alerta_amarelo' || f.status === 'alerta_vermelho'
    ),
  });

  return {
    periodo: { inicio, fim },
    ...scientificMemory(snapshot.plan_versions, active.version),
    historico: { inicio: inicioHistorico, fim: fimHistorico },
    dados_completos: dadosCompletos,
    plano_ativo: plano,
    calibracao_adaptativa_local: {
      peso_ewma_kg: calibracaoLocal.weight.latestEwmaKg,
      tendencia_peso_kg_sem_robusta: calibracaoLocal.weight.weeklySlopeKg,
      outliers_peso_filtrados: calibracaoLocal.weight.outliersFiltered,
      creatina_dias_mascarados: calibracaoLocal.weight.creatineMaskedCount,
      confianca_peso: calibracaoLocal.weight.confidence,
      tdee_adaptativo_kcal: calibracaoLocal.tdee.tdeeKcal,
      tdee_delta_vs_plano_kcal: calibracaoLocal.tdee.deltaVsPlanKcal,
      tdee_confianca: calibracaoLocal.tdee.confidence,
      rir_vies_estimado: calibracaoLocal.rir.estimatedBiasRir,
      rir_status: calibracaoLocal.rir.status,
      prontidao_score_0_100: calibracaoLocal.readiness.score,
      prontidao_nivel: calibracaoLocal.readiness.level,
      deload_reativo_recomendado: calibracaoLocal.readiness.recommendReactiveDeload,
    },
    perfil: profile && {
      idade: profile.idade,
      sexo: profile.sexo,
      altura_cm: profile.altura_cm,
      peso_inicial_kg: profile.peso_inicial_kg,
      objetivo_principal: profile.objetivo_principal,
      meta_objetivo: profile.meta_objetivo,
      nivel_experiencia: profile.nivel_experiencia,
      disponibilidade_dias_semana_lista: profile.disponibilidade_dias_semana_lista,
      duracao_sessao_min: profile.duracao_sessao_min,
      duracao_por_dia_min: profile.duracao_por_dia_min,
      equipamentos: profile.equipamentos,
      restricoes_movimento: profile.restricoes_movimento,
      data_inicio_creatina: profile.data_inicio_creatina,
      usa_creatina: profile.usa_creatina,
    },
    catalogo_exercicios_permitidos: getPromptCatalogSummary(),
    exercicios_bloqueados: snapshot.disabled_exercises.map(({ exercicio_id }) => exercicio_id),
    agregados: computeReviewAggregates(
      plano,
      {
        workoutSessions: snapshot.workout_sessions,
        exerciseExecutions: snapshot.exercise_executions,
        setLogs: snapshot.set_logs,
        cardioLogs: snapshot.cardio_logs,
        mealLogs: snapshot.meal_logs,
        hydrationLogs: snapshot.hydration_logs,
        sleepLogs: snapshot.sleep_logs,
        dailyCheckins: snapshot.daily_checkins,
      },
      inicio,
      fim
    ),
    resumo_logs: {
      treino: inPeriod(snapshot.workout_sessions)
        .filter((session) => session.status !== 'abandoned')
        .map((session) => ({
        data: day(session.date),
        versao_plano: session.plan_version,
        sessao_id: session.sessao_id,
        status: session.status,
        tempo_total_treino_min: session.tempo_total_treino_min,
        exercicios: (executions.get(session.id) ?? []).map((exec) => ({
          exercicio_id: exec.exercicio_id,
          ordem_prescrita: exec.ordem_prescrita,
          ordem_executada: exec.ordem_executada,
          concluido_direto: exec.concluido_direto,
          encerramento: exec.encerramento ?? null,
          series_prescritas: exec.prescribed_sets,
          reps_alvo: [exec.prescribed_reps_min, exec.prescribed_reps_max],
          rir_alvo: [exec.prescribed_rir_min, exec.prescribed_rir_max],
          descanso_alvo_seg: exec.prescribed_rest_seg,
          troca_pontual: exec.substituted_exercicio_id
            ? {
                exercicio_prescrito_id: exec.exercicio_id,
                exercicio_executado_id: exec.substituted_exercicio_id,
              }
            : null,
          series: (sets.get(exec.id) ?? []).map(
            ({
              set_index,
              meta_individual,
              tipo_serie,
              status_serie,
              carga_kg,
              reps_feitas,
              rir_real,
              descanso_real_seg,
              tempo_execucao_serie_seg,
              amplitude_rom,
              fadiga_alta_serie,
              observacao_padrao, observacao_personalizada,
              dor_0_10,
              red_flags,
            }) => ({
              set_index,
              meta_individual: meta_individual ?? null,
              tipo_serie,
              status_serie,
              carga_kg,
              reps_feitas,
              rir_real,
              descanso_real_seg,
              tempo_execucao_serie_seg,
              amplitude_rom,
              fadiga_alta_serie,
              observacao_padrao: observacao_padrao ?? null,
              observacao_personalizada: observacao_personalizada ?? null,
              dor_0_10,
              red_flags,
            })
          ),
        })),
      })),
      cardio: inPeriod(fields.cardio_logs).map(
        ({
          date,
          is_alternativo,
          origem_registro,
          distancia_km,
          modalidade,
          duracao_meta_min,
          duracao_real_seg,
          tempo_prolongado_seg,
          intensidade,
          impacto,
          relacao_treino,
        }) => ({
          data: day(date),
          is_alternativo,
          origem_registro,
          distancia_km,
          modalidade,
          duracao_meta_min,
          duracao_real_min:
            (Math.max(0, duracao_real_seg) + Math.max(0, tempo_prolongado_seg)) / 60,
          tempo_prolongado_seg,
          intensidade,
          impacto,
          relacao_treino,
        })
      ),
      nutricao: Array.from(
        groupBy(
          inPeriod(snapshot.meal_logs),
          (row) => `${day(row.date)}:${row.origem_registro}`
        ).values(),
        (meals) => ({
          data: day(meals[0].date),
          origem_registro: meals[0].origem_registro,
          calorias_kcal: meals.reduce((sum, row) => sum + row.calorias_kcal, 0),
          proteina_g: meals.reduce((sum, row) => sum + row.proteina_g, 0),
          carboidrato_g: meals.reduce((sum, row) => sum + row.carboidrato_g, 0),
          gordura_g: meals.reduce((sum, row) => sum + row.gordura_g, 0),
          fibras_g: meals.reduce((sum, row) => sum + row.fibras_g, 0),
        })
      ),
      hidratacao: Array.from(
        groupBy(
          inPeriod(snapshot.hydration_logs),
          (row) => `${day(row.date)}:${row.modo_registro}`
        ).values(),
        (logs) => ({
          data: day(logs[0].date),
          modo_registro: logs[0].modo_registro,
          agua_ml: logs.reduce((sum, row) => sum + row.agua_ml, 0),
        })
      ),
      sono: inPeriod(snapshot.sleep_logs).map(({ date, horas_sono, qualidade_sono }) => ({
        data: day(date),
        horas_sono,
        qualidade_sono,
      })),
      autoavaliacao: inPeriod(snapshot.daily_checkins).map(
        ({ date, fadiga_1_5, nota_excecao_tipo, creatina_tomada, peso_jejum_kg, cintura_cm }) => ({
          data: day(date),
          fadiga_1_5,
          nota_excecao: nota_excecao_tipo,
          creatina_tomada,
          peso_jejum_kg,
          cintura_cm,
        })
      ),
    },
  };
}
