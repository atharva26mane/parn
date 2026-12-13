import { DEFAULT_GAP, detectMealLink, mealFire, mealNear, plainTime, validLink, type MealLink } from './mealLink';

const day = new Date(2026, 11, 13, 9, 0);
const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);

describe('finding the meal in typed words', () => {
  it.each([
    ['Take vitamin D after lunch', { meal: 'lunch', side: 'after', gap: 20 }],
    ['post breakfast tablet', { meal: 'breakfast', side: 'after', gap: 20 }],
    ['walk before dinner', { meal: 'dinner', side: 'before', gap: 30 }],
    ['pre-lunch water', { meal: 'lunch', side: 'before', gap: 30 }],
    ['lunch ke baad dawai', { meal: 'lunch', side: 'after', gap: 20 }],
    ['raat ke khane se pehle', { meal: 'dinner', side: 'before', gap: 30 }],
    ['दोपहर के खाने के बाद दवा', { meal: 'lunch', side: 'after', gap: 20 }],
    ['नाश्ते से पहले पानी', { meal: 'breakfast', side: 'before', gap: 30 }],
    ['दुपारच्या जेवणानंतर गोळी', { meal: 'lunch', side: 'after', gap: 20 }],
    ['रात्रीच्या जेवणाआधी फिरायला जा', { meal: 'dinner', side: 'before', gap: 30 }],
  ])('%s', (text, want) => {
    expect(detectMealLink(text, day)).toEqual(want);
  });

  it('takes the meal nearest the clock when none is named', () => {
    expect(detectMealLink('khane ke baad dawai', at(13))).toEqual({ meal: 'lunch', side: 'after', gap: 20 });
    expect(detectMealLink('खाने के बाद', at(21))).toEqual({ meal: 'dinner', side: 'after', gap: 20 });
    expect(mealNear(at(7))).toBe('breakfast');
  });

  it('finds nothing without a meal, or when before and after are both said', () => {
    expect(detectMealLink('Call mom after 5', day)).toBeNull();
    expect(detectMealLink('Water every afternoon', day)).toBeNull();
    expect(detectMealLink('before and after lunch', day)).toBeNull();
    expect(detectMealLink('after lunch or dinner', day)).toBeNull();
  });

  it('allows only the gap choices for each side', () => {
    expect(DEFAULT_GAP).toEqual({ after: 20, before: 30 });
    expect(validLink({ meal: 'lunch', side: 'after', gap: 30 })).toBe(true);
    expect(validLink({ meal: 'lunch', side: 'after', gap: 45 })).toBe(false);
    expect(validLink({ meal: 'lunch', side: 'before', gap: 45 })).toBe(true);
    expect(validLink({ meal: 'lunch', side: 'before', gap: 20 })).toBe(false);
  });

  it('keeps a plain time for older app builds', () => {
    expect(plainTime({ meal: 'lunch', side: 'after', gap: 20 }, '13:15')).toBe('13:35');
    expect(plainTime({ meal: 'breakfast', side: 'before', gap: 45 }, '08:30')).toBe('07:45');
  });
});

describe('when a meal reminder fires', () => {
  const after: MealLink = { meal: 'lunch', side: 'after', gap: 20 };
  const before: MealLink = { meal: 'dinner', side: 'before', gap: 30 };

  it('after: the usual time plus the gap when the meal is not logged', () => {
    expect(mealFire({ link: after, usual: '13:15', day, loggedAt: null, now: at(10), fired: false })).toEqual({ kind: 'at', at: at(13, 35), moved: false });
  });
  it('after: moves with the logged meal', () => {
    expect(mealFire({ link: after, usual: '13:15', day, loggedAt: at(13, 32), now: at(13, 33), fired: false })).toEqual({ kind: 'at', at: at(13, 52), moved: true });
  });
  it('before: the usual time minus the gap', () => {
    expect(mealFire({ link: before, usual: '20:30', day, loggedAt: null, now: at(10), fired: false })).toEqual({ kind: 'at', at: at(20, 0), moved: false });
  });
  it('before: fires now when the meal is logged earlier and it has not fired', () => {
    expect(mealFire({ link: before, usual: '20:30', day, loggedAt: at(19, 40), now: at(19, 41), fired: false })).toEqual({ kind: 'now', at: at(19, 41), moved: true });
  });
  it('before: skipped when the meal is already over or it already fired', () => {
    expect(mealFire({ link: before, usual: '20:30', day, loggedAt: at(19, 0), now: at(19, 45), fired: false })).toEqual({ kind: 'skip' });
    expect(mealFire({ link: before, usual: '20:30', day, loggedAt: at(19, 40), now: at(19, 41), fired: true })).toEqual({ kind: 'skip' });
  });
  it('before: a meal logged after the reminder time changes nothing', () => {
    expect(mealFire({ link: before, usual: '20:30', day, loggedAt: at(20, 10), now: at(20, 11), fired: true })).toEqual({ kind: 'at', at: at(20, 0), moved: false });
  });
});
