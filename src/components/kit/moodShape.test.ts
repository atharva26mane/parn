import { approach, colorAt, face, liftStops, N, outline, pathFrom, toT } from './moodShape';

const avgY = (pts: [number, number][]) => pts.reduce((s, p) => s + p[1], 0) / pts.length;

describe('mood shape maths (same as Daily Log)', () => {
  it('draws a closed outline of 120 points', () => {
    const pts = outline(0.5, 0);
    expect(pts).toHaveLength(N);
    const d = pathFrom(pts);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d.match(/C/g)).toHaveLength(N);
  });

  it('sits low and wide when sad, round and higher when happy', () => {
    const sad = outline(0, 0);
    const happy = outline(1, 0);
    expect(avgY(sad)).toBeGreaterThan(avgY(happy));
    const widest = (pts: [number, number][]) => Math.max(...pts.map((p) => Math.abs(p[0])));
    expect(widest(sad)).toBeGreaterThan(widest(happy));
  });

  it('moves the face from sad to happy', () => {
    const sad = face(0);
    const happy = face(1);
    expect(sad.brows).toHaveLength(2);
    expect(sad.eyeOpacity).toBe(1);
    expect(sad.arcOpacity).toBe(0);
    expect(happy.brows).toHaveLength(0);
    expect(happy.eyeOpacity).toBe(0);
    expect(happy.arcOpacity).toBe(1);
    // The mouth's middle point is below its corners for a smile (y grows downward).
    const mid = (m: string) => Number(m.split('Q0 ')[1].split(' ')[0]);
    const corner = (m: string) => Number(m.split(' ')[1].split('Q')[0]);
    expect(mid(happy.mouth)).toBeGreaterThan(corner(happy.mouth));
    expect(mid(sad.mouth)).toBeLessThan(corner(sad.mouth));
  });

  it('mixes the theme colours and lifts them in light mode', () => {
    const stops = ['#000000', '#ffffff'];
    expect(colorAt(stops, 0)).toBe('#000000');
    expect(colorAt(stops, 1)).toBe('#ffffff');
    expect(colorAt(stops, 0.5)).toBe('#808080');
    expect(liftStops(['#000000'], false)).toEqual(['#292929']);
    expect(liftStops(['#000000'], true)).toEqual(['#000000']);
  });

  it('maps 1 to 5 onto 0 to 1 and glides toward a new value', () => {
    expect([1, 3, 5, 9].map(toT)).toEqual([0, 0.5, 1, 1]);
    expect(approach(1, 5)).toBeCloseTo(1.88);
    expect(approach(4.999, 5)).toBe(5);
  });
});
