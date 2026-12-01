import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TodoItem } from '../db/todos';
import type { Todo, WaterLog } from '../db/types';
import type { WeekDay, Streak } from '../lib/streak';
import type { Sip } from '../plan/engine';
import { formatTime, type UnitName, type WaterUnits } from '../lib/water';
import { useTheme } from '../theme';
import { GlassCard } from './GlassCard';
import { LogRow } from './LogRow';
import { TodoRow } from './TodoRow';
import { canEdit } from '../db/logs';

function Heading({ children }: { children: string }) {
  const theme = useTheme();
  return <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>{children}</Text>;
}

function ActionButton({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.action, { borderColor: theme.colors.primary, borderRadius: theme.radius.pill, backgroundColor: strong ? theme.colors.primary : 'transparent', minHeight: Math.max(theme.touchTarget, 44) }]}
    >
      <Text style={{ color: strong ? theme.colors.onPrimary : theme.colors.primary, fontSize: theme.font('body'), fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

export function ProverbCard({ text }: { text: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <GlassCard label={t('home.proverbLabel')}>
      <Text style={{ color: theme.colors.text, fontSize: theme.font('body'), fontStyle: 'italic' }}>{text}</Text>
    </GlassCard>
  );
}

export function HomeTodos({ items, onToggle, onOpen, onLongPress, onSeeAll, onAdd }: { items: TodoItem[]; onToggle: (t: Todo) => void; onOpen: (t: Todo) => void; onLongPress: (t: Todo) => void; onSeeAll: () => void; onAdd: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shown = items.slice(0, 3);
  return (
    <GlassCard>
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}><Heading>{t('home.todosTitle')}</Heading></View>
        <ActionButton label={t('home.seeAll')} onPress={onSeeAll} />
      </View>
      {shown.length === 0 ? (
        <>
          <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('home.todosEmpty')}</Text>
          <ActionButton label={t('home.todosAdd')} onPress={onAdd} strong />
        </>
      ) : shown.map((i) => <TodoRow key={i.todo.id} todo={i.todo} carried={i.carried} onToggle={onToggle} onOpen={onOpen} onLongPress={onLongPress} />)}
      {items.length > 3 ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('home.moreTodos', { count: items.length - 3 })}</Text> : null}
    </GlassCard>
  );
}

const UNIT_NAMES: UnitName[] = ['glass', 'cup', 'katori'];

/** Glass, Cup, Katori and Custom: one tap logs (Custom opens the amount sheet). */
export function WaterQuickAdd({ units, onLog, onCustom }: { units: WaterUnits; onLog: (ml: number) => void; onCustom: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <GlassCard>
      <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption'), fontWeight: '700' }}>{t('home.quickAdd')}</Text>
      <View style={styles.chips}>
        {UNIT_NAMES.map((name) => (
          <Pressable
            key={name}
            onPress={() => onLog(units[name])}
            accessibilityRole="button"
            accessibilityLabel={t('water.quickLabel', { name: t(`water.units.${name}`), ml: units[name] })}
            style={[styles.chip, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.md, minHeight: Math.max(theme.touchTarget, 56) }]}
          >
            <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t(`water.units.${name}`)}</Text>
            <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('caption') }}>{t('water.quickMl', { ml: units[name] })}</Text>
          </Pressable>
        ))}
        <Pressable
          onPress={onCustom}
          accessibilityRole="button"
          accessibilityLabel={t('quick.custom')}
          style={[styles.chip, { borderColor: theme.colors.primary, borderWidth: 2, borderRadius: theme.radius.md, minHeight: Math.max(theme.touchTarget, 56) }]}
        >
          <Text style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('home.custom')}</Text>
        </Pressable>
      </View>
    </GlassCard>
  );
}

const MAX_PLANNED_SHOWN = 6;

/** Today's water on one list: what was logged, then what is planned. Each group is labelled in words. */
export function WaterTimeline({ logs, planned, onEdit }: { logs: WaterLog[]; planned: Sip[]; onEdit: (l: WaterLog) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shown = planned.slice(0, MAX_PLANNED_SHOWN);
  const sub = { color: theme.colors.muted, fontSize: theme.font('caption'), fontWeight: '700' as const };
  return (
    <GlassCard>
      <Heading>{t('home.timelineTitle')}</Heading>
      <Text accessibilityRole="header" style={sub}>{t('home.logged')}</Text>
      {logs.length === 0 ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('water.noLogsToday')}</Text> : logs.map((l) => <LogRow key={l.id} log={l} editable={canEdit(l)} onPress={onEdit} />)}
      <Text accessibilityRole="header" style={sub}>{t('home.planned')}</Text>
      {shown.length === 0 ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('home.nothingPlanned')}</Text> : shown.map((s) => (
        <Text key={s.at.getTime()} accessibilityLabel={t('home.plannedRowLabel', { ml: s.ml, time: formatTime(s.at) })} style={{ color: theme.colors.text, fontSize: theme.font('body'), minHeight: 32 }}>
          {t('home.plannedRow', { ml: s.ml, time: formatTime(s.at) })}
        </Text>
      ))}
      {planned.length > MAX_PLANNED_SHOWN ? <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('home.morePlanned', { count: planned.length - MAX_PLANNED_SHOWN })}</Text> : null}
    </GlassCard>
  );
}

export type ListRow = { id: string; text: string; label: string; onPress: () => void };

/** Short list card for food, supplements or notes, with a friendly empty state and one action. */
export function ListCard({ title, rows, emptyText, emptyAction, onEmptyAction }: { title: string; rows: ListRow[]; emptyText: string; emptyAction: string; onEmptyAction: () => void }) {
  const theme = useTheme();
  return (
    <GlassCard>
      <Heading>{title}</Heading>
      {rows.length === 0 ? (
        <>
          <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{emptyText}</Text>
          <ActionButton label={emptyAction} onPress={onEmptyAction} strong />
        </>
      ) : rows.map((r) => (
        <Pressable key={r.id} onPress={r.onPress} accessibilityRole="button" accessibilityLabel={r.label} style={[styles.listRow, { borderColor: theme.colors.border }]}>
          <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{r.text}</Text>
        </Pressable>
      ))}
    </GlassCard>
  );
}

export function WeekStrip({ days, todayKey, locale }: { days: WeekDay[]; todayKey: string; locale: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <GlassCard>
      <Heading>{t('home.weekTitle')}</Heading>
      <View style={styles.week}>
        {days.map((d) => {
          const [y, m, dd] = d.key.split('-').map(Number);
          const day = d.key === todayKey ? t('history.today') : new Date(y, m - 1, dd).toLocaleDateString(locale, { weekday: 'short' });
          return (
            <View key={d.key} accessible accessibilityLabel={t('home.weekDayLabel', { day, ml: d.ml, status: d.met ? t('home.goalMet') : t('home.goalNotMet') })} style={styles.dayCell}>
              <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{day}</Text>
              <Text style={{ color: d.met ? theme.colors.success : theme.colors.muted, fontSize: theme.font('title'), fontWeight: '800' }}>{d.met ? '\u2713' : '\u2013'}</Text>
              <Text style={{ color: theme.colors.text, fontSize: theme.font('caption') }}>{d.ml}</Text>
            </View>
          );
        })}
      </View>
    </GlassCard>
  );
}

export function StreakLine({ streak }: { streak: Streak }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <GlassCard>
      <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>
        {t('home.streak', { count: streak.current, best: streak.best })}
      </Text>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  action: { borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexGrow: 1, flexBasis: '22%', minWidth: 72, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 6 },
  listRow: { minHeight: 44, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCell: { flex: 1, alignItems: 'center', gap: 2, minHeight: 64 },
});
