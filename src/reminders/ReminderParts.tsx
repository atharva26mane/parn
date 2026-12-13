// Parts of the Reminders sheet, as in Daily Log Next's reminders sheet: the week day buttons, the alert pick, the meal
// pick, the time box and the Delete button that needs a second tap.
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button, Chip, Icons, KitText, SegmentedControl, Tappable } from '../components/kit';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { formatTime } from '../lib/water';
import { mealWhen } from '../add/describe';
import { DEFAULT_GAP, GAPS, LINK_MEALS, type MealLink, type MealReason, type MealSide } from './mealLink';
import { DAY_BUTTONS, DAY_KEYS, DELETE_ARM_MS, daysText, nextFire } from './sheet';

/** "Every day", "Weekdays", "Weekends" or "Mon, Wed, Fri". */
export function daysWords(t: TFunction, raw: string | null | undefined): string {
  const d = daysText(raw);
  if (d.key !== 'list') return t(`remSheet.days.${d.key}`);
  return d.days.map((n) => t(`remSheet.day.${DAY_KEYS[n]}`)).join(', ');
}

/** The small line under a row: "20 min after lunch · Weekdays · next in 2h", or "Every day · off". */
export function rowLine(t: TFunction, r: { time: string; days?: string | null }, on: boolean, now: Date, meal: string | null): string {
  const days = daysWords(t, r.days);
  const nx = on ? nextFire(r, now) : null;
  const base = nx ? t('remSheet.sub', { days, next: t(`remSheet.next.${nx.key}`, nx.key === 'day' ? { day: t(`remSheet.day.${DAY_KEYS[nx.day]}`) } : nx) }) : t('remSheet.subOff', { days });
  return meal ? `${meal} · ${base}` : base;
}

/** A meal reminder's reason today, as the row shows it: "After lunch · moved to 13:52", or the plain gap. */
export function mealLine(t: TFunction, link: MealLink, why: MealReason | null): string {
  if (why?.moved && why.at) return t(`reminders.meal.moved.${why.side}`, { meal: t(`reminders.meal.meals.${why.meal}`), time: formatTime(why.at) });
  const w = mealWhen(t, link);
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/** Seven round day buttons, Monday first. None picked means every day. */
export function DayButtons({ picked, onToggle, testID }: { picked: Record<number, boolean>; onToggle: (day: number) => void; testID: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.days} testID={testID}>
      {DAY_BUTTONS.map(([d, key]) => {
        const on = !!picked[d];
        return (
          <Tappable key={d} label={t(`remSheet.dayName.${key}`)} role="checkbox" state={{ checked: on }} hapticKind="tick" onPress={() => onToggle(d)} pressedStyle={{ opacity: 0.8 }} style={[styles.day, { borderRadius: radius.pill, backgroundColor: on ? colors.accent : colors.surface2 }]} testID={`${testID}-${d}`}>
            <KitText size="label" role="bodyBold" tone={on ? 'onAccent' : 'text'} align="center">{t(`remSheet.dayLetter.${key}`)}</KitText>
          </Tappable>
        );
      })}
    </View>
  );
}

export type AlertPickValue = 'default' | 'call' | 'normal';

/** A reminder's own alert: Default follows Settings → Alerts → Reminders. */
export function AlertPick({ value, onChange, defaultStyle, testID }: { value: AlertPickValue; onChange: (v: AlertPickValue) => void; defaultStyle: 'call' | 'normal'; testID: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.block}>
      <KitText size="label" role="bodySemi" tone="text2">{t('remSheet.alert')}</KitText>
      <SegmentedControl<AlertPickValue>
        label={t('remSheet.alert')}
        value={value}
        onChange={onChange}
        options={[
          { value: 'default', label: t('remSheet.alertDefault', { style: t(`alerts.style.${defaultStyle}`) }) },
          { value: 'call', label: t('alerts.style.call') },
          { value: 'normal', label: t('alerts.style.normal') },
        ]}
        testID={testID}
      />
    </View>
  );
}

/** Which meal, before or after, and the gap, as chips; the note says it moves with the logged meal. */
export function MealPick({ link, onChange, testID }: { link: MealLink; onChange: (l: MealLink) => void; testID: string }) {
  const { t } = useTranslation();
  const when = mealWhen(t, link);
  return (
    <View style={styles.block} testID={testID} accessibilityLabel={when}>
      <View style={styles.chips}>
        {LINK_MEALS.map((m) => <Chip key={m} label={t(`reminders.meal.mealsCap.${m}`)} selected={link.meal === m} onPress={() => onChange({ ...link, meal: m })} testID={`${testID}-${m}`} />)}
      </View>
      <View style={styles.chips}>
        {(['before', 'after'] as MealSide[]).map((side) => (
          <Chip key={side} label={t(`reminders.meal.sideCap.${side}`)} selected={link.side === side} onPress={() => onChange(side === link.side ? link : { ...link, side, gap: DEFAULT_GAP[side] })} testID={`${testID}-${side}`} />
        ))}
        {GAPS[link.side].map((g) => <Chip key={g} label={t('reminders.meal.gapValue', { gap: g })} selected={link.gap === g} onPress={() => onChange({ ...link, gap: g })} testID={`${testID}-gap-${g}`} />)}
      </View>
      <KitText size="caption" tone="text3">{t('remSheet.mealNote', { when: when.charAt(0).toUpperCase() + when.slice(1), meal: t(`reminders.meal.meals.${link.meal}`) })}</KitText>
    </View>
  );
}

function toDate(hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

/** The time box: shows "09:00" with a clock; a tap opens the phone's time picker. */
export function TimeBox({ value, onChange, label, testID, grow }: { value: string; onChange: (hhmm: string) => void; label: string; testID: string; grow?: boolean }) {
  const { colors, radius } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tappable label={`${label}, ${value}`} onPress={() => setOpen(true)} pressScale={1} pressedStyle={{ backgroundColor: colors.surfacePress }} style={[styles.time, grow ? styles.grow : null, { backgroundColor: colors.surface2, borderRadius: radius.input }]} testID={testID}>
        <KitText role="bodySemi" tabular style={styles.grow}>{value}</KitText>
        <Icons.ClockIcon size={size.iconSm} color={colors.text2} />
      </Tappable>
      {open ? (
        <DateTimePicker
          value={toDate(value)}
          mode="time"
          is24Hour
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(_, date) => {
            setOpen(false);
            if (date) onChange(formatTime(date));
          }}
        />
      ) : null}
    </>
  );
}

/** Delete needs a second tap within three seconds; the first tap only says "Tap again". */
export function DeleteButton({ onDelete, testID }: { onDelete: () => void; testID: string }) {
  const { t } = useTranslation();
  const [sure, setSure] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button
      small
      variant="danger"
      label={sure ? t('remSheet.tapAgain') : t('remSheet.delete')}
      onPress={() => {
        if (!sure) {
          setSure(true);
          timer.current = setTimeout(() => setSure(false), DELETE_ARM_MS);
          return;
        }
        clearTimeout(timer.current);
        onDelete();
      }}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Seven 44-wide days need 308; the row reaches 8 into the card's padding so they fit a 360-wide phone too.
  days: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -8 },
  day: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center' },
  time: { minHeight: size.control, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  grow: { flex: 1 },
});
