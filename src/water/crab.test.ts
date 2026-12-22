import { crabMood, type CrabInput } from './crab';

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);
const base: CrabInput = { now: at(12), total: 1000, goal: 2500, wakeAt: at(7), sleepAt: at(23), behind: false, happyUntil: 0 };

describe('crab pal mood', () => {
  test('asleep at night, party at the goal, happy after a sip, sleepy when behind, else ok', () => {
    expect(crabMood({ ...base, now: at(6) })).toBe('asleep');
    expect(crabMood({ ...base, now: at(6, 50) })).toBe('ok');
    expect(crabMood({ ...base, now: at(23, 30) })).toBe('asleep');
    expect(crabMood({ ...base, total: 2500 })).toBe('party');
    expect(crabMood({ ...base, happyUntil: at(12, 1).getTime() })).toBe('happy');
    expect(crabMood({ ...base, behind: true })).toBe('sleepy');
    expect(crabMood(base)).toBe('ok');
  });
});

describe('crab claws and motion (DLN .pal)', () => {
  it('claws up when happy, down when sleepy', () => {
    const { crabClaw, CRAB_MOTION } = jest.requireActual('./crab') as typeof import('./crab');
    expect(crabClaw('party')).toBe(28);
    expect(crabClaw('happy')).toBe(28);
    expect(crabClaw('sleepy')).toBe(-22);
    expect(crabClaw('ok')).toBe(0);
    expect(CRAB_MOTION.danceMs * CRAB_MOTION.danceTimes).toBe(4000);
  });
});
