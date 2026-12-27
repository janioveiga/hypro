import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { WebHyproRepository } from '@/core/storage/webStorageAdapter';
import type { PlanVersionRecord } from '@/core/types/logs';

it('preserves the active plan and history when an IndexedDB plan update aborts', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  const put = IDBObjectStore.prototype.put;
  const transactionSpy = vi.spyOn(IDBObjectStore.prototype, 'put');
  try {
    const dbName = 'baygym-plan-update';
    const repo = new WebHyproRepository({ dbName });
    const initial: PlanVersionRecord = {
      id: 'plan-1', version: 1, schema_version: '1.1.0', created_at: '2027-01-04T08:00:00Z',
      next_review_date: '2027-01-24', trigger_event: 'planejamento_inicial', plan_json: '{}',
      report_markdown: null, summary_diff_markdown: null, is_active: true,
    };
    const next = { ...initial, id: 'plan-2', version: 2 };
    const hydration = {
      id: 'water', date: '2027-01-04', logged_at: '2027-01-04T10:00:00Z',
      agua_ml: 300, modo_registro: 'copos' as const,
    };
    await repo.savePlanVersion(initial);
    await repo.saveHydrationLog(hydration);

    // Delegate the write before aborting so the test exercises transaction completion.
    transactionSpy.mockImplementationOnce(function (this: InstanceType<typeof IDBObjectStore>, value, key) {
      const request = put.call(this, value, key);
      this.transaction.abort();
      return request;
    });
    await expect(repo.savePlanVersion(next)).rejects.toThrow('cancelada');
    expect(await repo.getPlanVersions()).toEqual([initial]);
    expect(await new WebHyproRepository({ dbName }).getPlanVersions()).toEqual([initial]);

    await repo.savePlanVersion(next);
    const reloaded = new WebHyproRepository({ dbName });
    expect(await reloaded.getPlanVersions()).toEqual([next, { ...initial, is_active: false }]);
    expect(await reloaded.getActivePlanVersion()).toEqual(next);
    expect(await reloaded.getHydrationLogs()).toEqual([hydration]);
  } finally {
    transactionSpy.mockRestore();
    vi.unstubAllGlobals();
  }
});
