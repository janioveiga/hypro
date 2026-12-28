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
  const choose = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  choose('Escuro');
  choose('Roxo');
  for (const [name, duration] of [['Ultra', 430], ['Mínimo', 0], ['Máximo', 350]] as const) {
    choose(name);
    expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    expect(motionLevel()).toBe(name);
    expect(motionMs()).toBe(duration);
    expect(root.style.getPropertyValue('--motion')).toBe(duration + 'ms');
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ mode: 'Escuro', color: 'Roxo', movement: name });
  }
  expect(root.dataset.scheme).toBe('dark');
  expect(root.style.getPropertyValue('--accent')).toBe('#9945ff');
});
