import { clock, findTimes, parseWhen, timeNear, timesMatch } from './time';
import { bucket, dueFor } from './todoDue';

// Same cases as Daily Log's tests/time-tests.js.
const TODAY = '2026-12-12'; // a Saturday

describe('findTimes / parseWhen', () => {
  const cases: [string, string, string | null][] = [
    ['call my mom at 3.45 pm, add it to the to-do list and add a reminder', '15:45', null],
    ['call mom at 3.45 pm', '15:45', null],
    ['call mom at 3:45 pm', '15:45', null],
    ['call mom at 3:45', '15:45', null],
    ['call mom at 15:45', '15:45', null],
    ['call mom at 3 pm', '15:00', null],
    ['call mom at quarter to 4', '15:45', null],
    ['call mom at quarter past 4', '16:15', null],
    ['call mom at half past 3', '15:30', null],
    ['call mom at 20 to 4', '15:40', null],
    ['call mom tomorrow 9 am', '09:00', '2026-12-13'],
    ['call mom tomorrow at 9:30 am', '09:30', '2026-12-13'],
    ['call mom at 12 am', '00:00', null],
    ['call mom at 12 pm', '12:00', null],
    ['call mom at noon', '12:00', null],
    ['call mom tonight at 9', '21:00', TODAY],
    ['call mom at 7 in the morning', '07:00', null],
    ["call mom at 5 o'clock", '17:00', null],
    ['take tablet at 08:30', '08:30', null],
    ['buy 2.50 kg rice', '', null],
  ];
  it.each(cases)('%s', (text, time, due) => {
    const w = parseWhen(text, TODAY);
    expect(w.time).toBe(time);
    expect(w.due).toBe(due);
  });

  it('marks bare times as ambiguous', () => {
    expect(findTimes('call at 3:45')[0].ambiguous).toBe(true);
    expect(findTimes('call at 3:45 pm')[0].ambiguous).toBe(false);
  });

  it('reads day words', () => {
    expect(parseWhen('day after tomorrow', TODAY).due).toBe('2026-12-14');
    expect(parseWhen('in 3 days', TODAY).due).toBe('2026-12-15');
    expect(parseWhen('in two weeks', TODAY).due).toBe('2026-12-26');
    expect(parseWhen('on 20 dec', TODAY).due).toBe('2026-12-20');
    expect(parseWhen('on 5 jan', TODAY).due).toBe('2027-01-05');
    expect(parseWhen('next week', TODAY).due).toBe('2026-12-14');
    expect(parseWhen('this weekend', TODAY).due).toBe(TODAY);
    expect(parseWhen('on monday', TODAY).due).toBe('2026-12-14');
    expect(parseWhen('next month', TODAY).due).toBe('2027-01-01');
    expect(parseWhen('nothing here', TODAY).due).toBeNull();
  });
});

describe('timesMatch', () => {
  it.each([
    ['I will add call mom at 3:45 PM to your to-do and set a reminder.', ['15:45', '15:45'], true],
    ['I will remind you at 15:45.', ['15:45'], true],
    ['I will remind you at 3:45.', ['15:45'], true],
    ['I will remind you at 3:45 PM.', ['21:00'], false],
    ['Okay, added.', ['21:00'], true],
  ])('%s', (reply, times, ok) => {
    expect(timesMatch(reply, times.map((time) => ({ time })))).toBe(ok);
  });
});

describe('clock and timeNear', () => {
  it('reads typed times by field', () => {
    expect(clock('6:45 am')).toBe('06:45');
    expect(clock('6.45pm')).toBe('18:45');
    expect(clock('11', 'bed')).toBe('23:00');
    expect(clock('12', 'bed')).toBe('00:00');
    expect(clock('8', 'dinner')).toBe('20:00');
    expect(clock('2', 'lunch')).toBe('14:00');
    expect(clock('06:30', 'bed')).toBe('06:30');
    expect(clock('25:00')).toBeNull();
    expect(clock('soon')).toBeNull();
  });
  it('picks the closer reading', () => {
    expect(timeNear('8:15', '19:00')).toBe('20:15');
    expect(timeNear('8:15', '07:30')).toBe('08:15');
    expect(timeNear('8:15 pm', '07:30')).toBe('20:15');
  });
});

describe('dueFor and bucket', () => {
  it('works out due days', () => {
    expect(dueFor('today', TODAY)).toBe(TODAY);
    expect(dueFor('tomorrow', TODAY)).toBe('2026-12-13');
    expect(dueFor('week', TODAY)).toBe('2026-12-20'); // Sunday is 1 day away, so the next one
    expect(dueFor('week', '2026-12-09')).toBe('2026-12-13');
    expect(dueFor('2weeks', TODAY)).toBe('2026-12-26');
    expect(dueFor('month', TODAY)).toBe('2026-12-31');
    expect(dueFor('month', '2026-12-30')).toBe('2027-01-31');
  });
  it('groups due days', () => {
    expect(bucket('2026-12-10', TODAY)).toBe('today');
    expect(bucket('2026-12-13', TODAY)).toBe('tomorrow');
    expect(bucket('2026-12-19', TODAY)).toBe('week');
    expect(bucket('2026-12-26', TODAY)).toBe('2weeks');
    expect(bucket('2027-01-20', TODAY)).toBe('month');
  });
});

it('does not read "this month" as Monday', () => {
  expect(parseWhen('pay rent this month', '2026-12-12').due).toBe('2026-12-31');
});
