import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DailyReports } from '@/components/DailyReports';
import { saveJsonFile } from '@/core/storage/saveJsonFile';
import { WebHyproRepository } from '@/core/storage';
import { setBayGymRepositoryForTesting, useBayGymStore } from '@/state/useBayGymStore';

vi.mock('@/core/storage/saveJsonFile', () => ({ saveJsonFile: vi.fn() }));

it('previews only the requested water field and exports exactly that preview after confirmation', async () => {
  setBayGymRepositoryForTesting(new WebHyproRepository({ forceMemory: true }));
  try {
    const state = useBayGymStore.getState;
    await state().init();
    await state().addHydration(250);
    render(<DailyReports />);
    fireEvent.click(screen.getByText('Relatórios diários'));
    expect(await screen.findByText('250 ml')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Personalizar e exportar'));
    fireEvent.click(screen.getByText(/^Água ·/));
    fireEvent.click(screen.getByText('Volume de água ingerido'));
    fireEvent.click(screen.getByText('Preparar relatório (1)'));
    const confirm = await screen.findByText('Confirmar exportação do relatório');
    expect(saveJsonFile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Ver arquivo JSON'));
    const raw = document.querySelector('pre')!.textContent!;
    expect(JSON.parse(raw).data).toEqual({ hydration_logs: [{date: state().todayIso, agua_ml: 250}] });
    fireEvent.click(confirm);
    await waitFor(() => expect(saveJsonFile).toHaveBeenCalledWith(expect.stringContaining('.json'), raw));
  } finally {
    cleanup();
    setBayGymRepositoryForTesting(null);
  }
});
