import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Appearance } from '@/components/Appearance';
import { motionLevel, motionMs } from '@/components/movement';
import { accountStorageName } from '@/core/storage/localAccounts';

afterEach(cleanup);

it('switches all animation levels immediately and saves them with the palette', () => {
  render(<Appearance />);
  const root = document.documentElement;
  const key = accountStorageName('gymbay.appearance.v1');
  const choose = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
  choose('Escuro');
  choose('Roxo');
  for (const [name, stored, duration] of [
    ['Máximo', 'Ultra', 235],
    ['Leve', 'Mínimo', 130],
    ['Médio', 'Máximo', 210],
  ] as const) {
    choose(name);
    expect(screen.getByRole('button', { name })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(motionLevel()).toBe(stored);
    expect(motionMs()).toBe(duration);
    expect(root.style.getPropertyValue('--motion')).toBe(duration + 'ms');
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
      mode: 'Escuro',
      color: 'Roxo',
      movement: stored,
    });
  }
  expect(root.dataset.scheme).toBe('dark');
  expect(root.style.getPropertyValue('--accent')).toBe('#9945ff');
});

it('uses per-action timing and removes decorative movement in Leve', async () => {
  const { setMotionLevel, shift, systemReduced } = await import(
    '@/components/movement'
  );
  const times = () =>
    (
      [
        'page',
        'data',
        'container',
        'menu',
        'press',
        'snap',
        'win',
        'expand',
      ] as const
    ).map((action) => motionMs(action));
  expect(systemReduced()).toBe(false);
  setMotionLevel('Mínimo');
  expect(shift()).toBe(0);
  expect(times().every((t) => t >= 80 && t <= 150)).toBe(true);
  setMotionLevel('Ultra');
  expect(times()).toEqual([235, 180, 345, 275, 125, 210, 370, 235]);
  setMotionLevel('Máximo');
  expect(times()).toEqual([210, 160, 290, 250, 110, 190, 310, 210]);
});
