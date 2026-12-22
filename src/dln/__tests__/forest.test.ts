// Ported from Daily Log Next tests/unit/forest.test.ts (the forest part; the ghost race, crab and tree scene are not used in Parn).
import * as fr from '../forest/forest';
import type { AllData, Entry } from '../storage/types';

const w = (ml: number, time: string): Entry => ({
  id: ml + time,
  text: 'water ' + ml + 'ml',
  cat: 'water',
  time,
  createdAt: 1,
});
const mlOf = (e: Entry) => +(e.text.match(/(\d+)\s*ml/) || [0, 0])[1] || 0;
const totalOf = (data: AllData) => (k: string) =>
  (data[k] || []).filter((e) => e.cat === 'water').reduce((s, e) => s + mlOf(e), 0);

describe('forest', () => {
  it('hash and day names', () => {
    expect(fr.forestHash('')).toBeCloseTo(2166136261 / 4294967295);
    expect(fr.forestHash('2026-12-12')).toBe(fr.forestHash('2026-12-12'));
    expect(fr.forestHash('a')).not.toBe(fr.forestHash('b'));
    expect(fr.niceDay('2026-12-12')).toBe('Sat 12 Dec');
  });

  const data: AllData = {
    '2026-12-05': [w(2500, '09:00')],
    '2026-12-06': [w(1600, '09:00')],
    '2026-12-07': [w(500, '09:00')],
    '2026-12-08': [w(2500, '09:00')],
    '2026-12-09': [w(2600, '09:00')],
    '2026-12-10': [],
    '2026-12-11': [w(3000, '09:00')],
    '2026-12-12': [w(1000, '09:00')],
  };
  const T = '2026-12-12';
  const wo = totalOf(data);

  it('day kinds', () => {
    const first = fr.firstDay(data, T);
    expect(first).toBe('2026-12-05');
    expect(fr.firstDay({}, T)).toBe(T);
    expect(fr.dayKind('2026-12-13', first, T, wo, 2500).k).toBe('future');
    expect(fr.dayKind(T, first, T, wo, 2500)).toEqual({ k: 'grow', ml: 1000, p: 0.4, today: true });
    expect(fr.dayKind('2026-12-04', first, T, wo, 2500).k).toBe('none');
    expect(fr.dayKind('2026-12-05', first, T, wo, 2500).k).toBe('tree');
    expect(fr.dayKind('2026-12-06', first, T, wo, 2500).k).toBe('young'); // 64%
    expect(fr.dayKind('2026-12-07', first, T, wo, 2500).k).toBe('dry');
  });

  it('stats: trees, best streak, current streak from yesterday', () => {
    const st = fr.forestStats('2026-12-05', T, wo, 2500);
    expect(st).toEqual({ trees: 4, best: 2, cur: 1 });
    const done = { ...data, [T]: [w(2500, '09:00')] };
    expect(fr.forestStats('2026-12-05', T, totalOf(done), 2500)).toEqual({ trees: 5, best: 2, cur: 2 });
    expect(fr.forestStripSub(st)).toBe('4 trees');
    expect(fr.forestStripSub({ trees: 5, best: 2, cur: 2 })).toBe('5 trees, 2-day streak');
    expect(fr.forestStripSub({ trees: 1, best: 1, cur: 1 })).toBe('1 tree');
    expect(fr.forestStripSub({ trees: 0, best: 0, cur: 0 })).toBe('Reach your goal to grow your first tree');
    expect(fr.forestStatLabels({ trees: 1, best: 3, cur: 0 })).toEqual([
      ['1', 'tree'],
      ['0', 'day streak'],
      ['3', 'best streak'],
    ]);
  });

  it('grid of 8 weeks, front row is this week from Monday', () => {
    const cells = fr.forestCells('2026-12-05', T, wo, 2500);
    expect(cells.length).toBe(56);
    expect(cells[49].key).toBe('2026-12-07');
    expect(cells[55].key).toBe('2026-12-13');
    expect(cells[0].key).toBe('2026-10-19');
    expect(cells[0].scale).toBeCloseTo(0.52);
    expect(cells[55].scale).toBeCloseTo(1);
    expect(cells[54].label).toBe('Sat 12 Dec: 1,000 ml, growing now');
    expect(cells[55].label).toBe('Sun 13 Dec: coming up');
    expect(cells[0].label).toBe('Mon 19 Oct: before you started');
  });

  it('captions', () => {
    const first = '2026-12-05';
    const K = (k: string) => fr.dayKind(k, first, T, wo, 2500);
    expect(fr.forestCaption('', null)).toBe('Tap a tree to see that day.');
    expect(fr.forestCaption('2026-12-05', K('2026-12-05'))).toBe('Sat 5 Dec: 2,500 ml. Goal reached, a tree grew.');
    expect(fr.forestCaption('2026-12-06', K('2026-12-06'))).toBe('Sun 6 Dec: 1,600 ml. Close, a young tree.');
    expect(fr.forestCaption('2026-12-07', K('2026-12-07'))).toBe('Mon 7 Dec: 500 ml. A dry day.');
    expect(fr.forestCaption(T, K(T))).toBe('Sat 12 Dec: 1,000 ml. Today. Your tree grows as you drink.');
    expect(fr.forestCaption('2026-12-13', K('2026-12-13'))).toBe('Sun 13 Dec: not here yet.');
    expect(fr.forestCaption('2026-12-01', K('2026-12-01'))).toBe('Tue 1 Dec: before you started.');
  });

  it('plants', () => {
    expect(fr.treeVariant(0.2)).toBe('pine');
    expect(fr.treeVariant(0.5)).toBe('round');
    expect(fr.treeVariant(0.9)).toBe('tall');
    expect(fr.plantSvg('tree', 0.2, 1)).toContain('scale(0.940)');
    expect(fr.plantSvg('young', 0.5, 1)).toContain('scale(0.500)');
    expect(fr.plantSvg('grow', 0.9, 0.5)).toContain('scale(0.520)');
    expect(fr.plantSvg('grow', 0.9, 0)).not.toContain('scale(');
    expect(fr.plantSvg('none', 0.1, 0)).toContain('circle');
    expect(fr.stripDays('2026-12-05', T, wo, 2500).map((d) => d.kind.k)).toEqual([
      'young',
      'dry',
      'tree',
      'tree',
      'dry',
      'tree',
      'grow',
    ]);
    expect(fr.shouldPlant(false, true, false)).toBe(true);
    expect(fr.shouldPlant(null, true, false)).toBe(false);
    expect(fr.shouldPlant(false, true, true)).toBe(false);
  });
});
