import { it, expect } from 'vitest';
import { buildInitialPlanningPrompt } from '@/core/ai/prompts';
import {
  WebHyproRepository,
  exportBackupJson,
  validateAndImportBackupJson,
} from '@/core/storage';
import { profileFromProtocol } from '@/core/storage/backupScopes';
import { createValidSamplePlan } from '../fixtures/samplePlan';

it('names blank fields in both exports, preserves zero, false and empty lists, and accepts old files', async () => {
  const repo = new WebHyproRepository({ forceMemory: true });
  const profile = profileFromProtocol(
    createValidSamplePlan(),
    new Date().toISOString(),
  );
  profile.meta_objetivo = { descricao: 'Teste', valor_alvo: 0, unidade: ' ' };
  profile.usa_creatina = false;
  profile.restricoes_movimento = [];
  await repo.saveUserProfile(profile);
  const file = JSON.parse(await exportBackupJson(repo));
  const agent = JSON.parse(buildInitialPlanningPrompt(profile).userPrompt);
  for (const fields of [agent.perfil_usuario, file.data.user_profile]) {
    expect(fields.meta_objetivo).toEqual({
      descricao: 'Teste',
      valor_alvo: 0,
      unidade: null,
      prazo_semanas: null,
      data_alvo: null,
    });
    expect(fields.duracao_por_dia_min.domingo).toBeNull();
    expect(fields.preferencias_rotina).toBeNull();
    expect(fields.usa_creatina).toBe(false);
    expect(fields.restricoes_movimento).toEqual([]);
  }
  expect(agent.perfil_usuario).not.toHaveProperty('nome');
  expect(agent.perfil_usuario).not.toHaveProperty('id');
  const restored = new WebHyproRepository({ forceMemory: true });
  await validateAndImportBackupJson(restored, JSON.stringify(file));
  expect((await restored.getUserProfile())?.preferencias_rotina).toBe('');
  expect((await restored.getUserProfile())?.meta_objetivo?.valor_alvo).toBe(0);
  file.data.user_profile = {
    ...profile,
    meta_objetivo: { descricao: 'Nova meta' },
  };
  await validateAndImportBackupJson(restored, JSON.stringify(file));
  expect((await restored.getUserProfile())?.meta_objetivo).toMatchObject({
    descricao: 'Nova meta',
    valor_alvo: 0,
  });
});
