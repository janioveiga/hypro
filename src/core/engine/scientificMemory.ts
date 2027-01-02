import type { PlanVersionRecord } from '../types/logs';
import { checkContext, type Context } from '../protocol/exchange';

// The complete backup preserves the imported source byte for byte. A manual edit
// creates another revision, so walk backwards and retain the source revision.
export function scientificMemory(history: PlanVersionRecord[], active: number) {
  const versions = history
    .filter((v) => v.version <= active && v.original_json)
    .sort((a, b) => b.version - a.version);
  for (const row of versions) {
    let file;
    try {
      file = JSON.parse(row.original_json!.replace(/^\uFEFF/, ''));
    } catch {
      continue;
    }
    if (file?.contrato !== '1.0.0' || !file.contexto_cientifico) continue;
    const context: Context = file.contexto_cientifico;
    try {
      checkContext(context);
      return { contexto_anterior: context, versao_contexto: row.version };
    } catch {
      continue;
    }
  }
  return { contexto_anterior: null, versao_contexto: null };
}
