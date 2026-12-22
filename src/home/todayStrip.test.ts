import { sleepParts } from './TodayStripCard';

describe('Today strip sleep (DLN fmtSleep)', () => {
  it('rounds the whole night to minutes, never "7h 60m"', () => {
    expect(sleepParts(7.999)).toEqual({ h: 8, m: '00' });
    expect(sleepParts(7.5)).toEqual({ h: 7, m: '30' });
    expect(sleepParts(6.0833)).toEqual({ h: 6, m: '05' });
  });
});
