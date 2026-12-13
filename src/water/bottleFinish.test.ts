import { checkFinish, timeToday } from './bottleFinish';

const now = new Date(2026, 11, 12, 11, 0);
const dayStartMs = new Date(2026, 11, 12, 4, 0).getTime();

describe('finish bottle', () => {
  it('reads HH:MM on today', () => {
    expect(timeToday('9:30', now)).toBe(new Date(2026, 11, 12, 9, 30).getTime());
    expect(timeToday('25:00', now)).toBeNull();
  });
  it('checks the times', () => {
    expect(checkFinish({ size: 500, part: 1, from: 'x', to: '10:00', now, dayStartMs })).toEqual({ ok: false, error: 'times' });
    expect(checkFinish({ size: 500, part: 1, from: '09:00', to: '12:00', now, dayStartMs })).toEqual({ ok: false, error: 'future' });
    expect(checkFinish({ size: 500, part: 1, from: '10:00', to: '09:00', now, dayStartMs })).toEqual({ ok: false, error: 'order' });
  });
  it('works out the amount and the parts', () => {
    const r = checkFinish({ size: 650, part: 0.75, from: '09:00', to: '11:00', now, dayStartMs });
    expect(r.ok && r.ml).toBe(490);
    expect(r.ok && r.parts.reduce((s, p) => s + p.ml, 0)).toBe(490);
    expect(r.ok && r.parts.length).toBe(5);
  });
});

describe('finish bottle after logging steps', () => {
  it('logs only what is still missing', () => {
    const r = checkFinish({ size: 500, part: 1, from: '09:00', to: '11:00', now, dayStartMs, drunkMl: 300 });
    expect(r.ok && r.ml).toBe(200);
    expect(r.ok && r.parts.reduce((s, p) => s + p.ml, 0)).toBe(200);
  });
  it('logs nothing when it was all logged already', () => {
    const r = checkFinish({ size: 500, part: 0.5, from: '09:00', to: '11:00', now, dayStartMs, drunkMl: 300 });
    expect(r).toMatchObject({ ok: true, ml: 0, parts: [] });
  });
});
