import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MetricsTab } from '@/components/tabs/MetricsTab';
import { MonitoringPanel } from '@/components/settings/MonitoringPanel';
import { keys } from '@/core/storage/profileSettings';
import { defaults } from '@/core/storage/monitoring';
import { useBayGymStore } from '@/state/useBayGymStore';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(keys.monitoring);
  localStorage.removeItem(keys.showCalories);
});
it('hides a panel without deleting data and resets only the metric switches', () => {
  localStorage.setItem(keys.showCalories, 'false');
  localStorage.setItem(keys.monitoring, JSON.stringify(Object.fromEntries(Object.keys(defaults).map(k=>[k,false]))));
  const previous = useBayGymStore.getState().recentSleepLogs;
  render(<MetricsTab/>);
  expect(screen.getByText(/indicadores estão ocultos/)).toBeVisible();
  fireEvent.click(screen.getByText('Escolher indicadores'));
  fireEvent.click(screen.getByRole('switch',{name:'Média de sono'}));
  expect(screen.getByRole('region',{name:'Média de sono'})).toBeVisible();
  cleanup();
  render(<MetricsTab/>);
  expect(screen.getByRole('region',{name:'Média de sono'})).toBeVisible();
  fireEvent.click(screen.getByText('Escolher indicadores'));
  fireEvent.click(screen.getByText('Restaurar indicadores padrão'));
  expect(JSON.parse(localStorage.getItem(keys.monitoring)!)).toMatchObject({sleepToday:false,waterToday:false,sleepHours:true,water:true});
  expect(useBayGymStore.getState().recentSleepLogs).toBe(previous);
});
it('reports a failed write without changing the selected state',()=>{
  render(<MonitoringPanel/>);
  fireEvent.click(screen.getByText('Monitoramento'));
  const water=screen.getByRole('switch',{name:'Água'});
  vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('quota');});
  fireEvent.click(water);
  expect(water).toHaveAttribute('aria-checked','true');
  expect(screen.getByRole('alert')).toBeVisible();
});
