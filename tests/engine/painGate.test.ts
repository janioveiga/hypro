import { describe, it, expect } from 'vitest';
import { evaluatePainGate } from '@/core/engine/painGate';

describe('painGate — discreet clinical pain traffic light (0-2 Green / 3-4 Yellow / >=5 or red flags Red)', () => {
  it('returns Green with no notice when pain is 0-2 or absent', () => {
    const res = evaluatePainGate('supino_inclinado_halter', [
      { date: '2027-01-11', dor_0_10: 2, red_flags: [] },
      { date: '2027-01-04', dor_0_10: 1, red_flags: [] },
    ]);
    expect(res.zone).toBe('verde');
    expect(res.discreetNotice).toBeNull();
    expect(res.hardBlock).toBe(false);
    expect(res.allowAutoSwap).toBe(true);
  });

  it('stays Green on a single 3-4/10 session, then triggers discreet Yellow biomechanical advisory on >= 2 consecutive sessions', () => {
    const singleSession = evaluatePainGate('agachamento_livre', [
      { date: '2027-01-11', dor_0_10: 3, red_flags: [] },
      { date: '2027-01-04', dor_0_10: 1, red_flags: [] },
    ]);
    expect(singleSession.zone).toBe('verde');
    expect(singleSession.hardBlock).toBe(false);

    const consecutiveTwo = evaluatePainGate('agachamento_livre', [
      { date: '2027-01-11', dor_0_10: 4, red_flags: [] },
      { date: '2027-01-04', dor_0_10: 3, red_flags: [] },
    ]);
    expect(consecutiveTwo.zone).toBe('amarelo');
    expect(consecutiveTwo.discreetNotice).toBeTruthy();
    expect(consecutiveTwo.hardBlock).toBe(false);
    expect(consecutiveTwo.allowAutoSwap).toBe(true);
    expect(consecutiveTwo.consecutiveModerateSessions).toBe(2);
  });

  it('triggers discreet Red coral stop/clinical advisory on pain >= 5 OR any red flag with allowAutoSwap=false and NEVER hard-blocks UI', () => {
    const highPain = evaluatePainGate('rdl_barra_halter', [
      { date: '2027-01-11', dor_0_10: 6, red_flags: [] },
    ]);
    expect(highPain.zone).toBe('vermelho');
    expect(highPain.allowAutoSwap).toBe(false);
    expect(highPain.hardBlock).toBe(false);
    expect(highPain.discreetNotice).toBeTruthy();

    const redFlagOnly = evaluatePainGate('desenvolvimento_barra', [
      { date: '2027-01-11', dor_0_10: 2, red_flags: ['irradiacao_formigamento'] },
    ]);
    expect(redFlagOnly.zone).toBe('vermelho');
    expect(redFlagOnly.allowAutoSwap).toBe(false);
    expect(redFlagOnly.hardBlock).toBe(false);
    expect(redFlagOnly.triggeredRedFlags).toEqual(['irradiacao_formigamento']);
  });
});
