// The Reminders sheet, as in Daily Log Next (Settings → Reminders): alerts on this phone, a test alert and the Alerts
// row; the water plan and the water reminders switch; your own reminders (tap a row to change it, a switch to turn it
// off, week days, a meal link, its own alert, Delete with a second tap); and a form to add one.
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Icons, KitText, SettingsGroup, SettingsRow, Switch, Tappable, TextField, useToast } from '../components/kit';
import { addReminder, editReminder, getDb, listReminders, setEntryDeleted, type CustomReminder } from '../db';
import { mealWhen } from '../add/describe';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { stripMealBits } from '../logic/localParse';
import { DEFAULT_ALERT_STYLE, getSavedAlertStyles, getStopAfter, type AlertKind, type AlertStyle, type StopAfter } from './alerts';
import { mealToday, type MealCtx } from './custom';
import { emitRemindersChanged } from './events';
import { loadMealCtx } from './mealCtx';
import { detectMealLink, reminderLink, type MealLink } from './mealLink';
import { getRemindersEnabled, setRemindersEnabled } from './prefs';
import { askNotifications, cancelWaterReminders, sendTestReminder } from './sync';
import { useNotificationPermission } from './usePermission';
import { alertsSummary, LABEL_MAX, parseDays, pickedDays, pickedFrom, reminderOn, sortReminders } from './sheet';
import { AlertPick, DayButtons, DeleteButton, MealPick, TimeBox, mealLine, rowLine, type AlertPickValue } from './ReminderParts';

type Props = {
  visible: boolean;
  userId: string;
  onClose: () => void;
  /** Settings → Alerts. The sheet closes first, as in Daily Log Next. */
  onOpenAlerts: () => void;
  /** The water plan (the Water tab). */
  onOpenWaterPlan: () => void;
};

export function RemindersSheet(props: Props) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} title={t('remSheet.title')} testID="reminders-sheet" toasts>
      {/* Made fresh on each open, so the edit row and the add form start empty. */}
      {props.visible ? <Body {...props} /> : null}
    </BottomSheet>
  );
}

type Loaded = { list: CustomReminder[]; styles: Record<AlertKind, AlertStyle>; stop: StopAfter; waterOn: boolean; meal: MealCtx | null };

function Body({ userId, onClose, onOpenAlerts, onOpenWaterPlan }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const perm = useNotificationPermission();
  const [data, setData] = useState<Loaded>({ list: [], styles: DEFAULT_ALERT_STYLE, stop: '2m', waterOn: true, meal: null });
  const [editId, setEditId] = useState('');

  const load = useCallback(async () => {
    const db = await getDb();
    const now = new Date();
    const [list, styles, stop, waterOn, meal] = await Promise.all([listReminders(db, userId), getSavedAlertStyles(db, userId), getStopAfter(db, userId), getRemindersEnabled(db, userId), loadMealCtx(db, userId, now)]);
    setData({ list, styles, stop, waterOn, meal: meal.ctx });
  }, [userId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  // Every change re-plans the phone's alerts and reloads the list.
  const changed = useCallback(async () => {
    emitRemindersChanged();
    await load();
  }, [load]);
  const guard = useCallback(async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch {
      toast({ message: t('remSheet.toast.failed'), kind: 'warning' });
    }
  }, [t, toast]);

  const sum = alertsSummary(data.styles, data.stop);
  const summary = sum.key === 'normal' ? t('remSheet.summary.normal') : t(`remSheet.summary.${sum.key}`, { ...sum, stop: t(`remSheet.stopShort.${sum.stop}`) });
  const now = new Date();
  const items = sortReminders(data.list);

  const setPhone = async (next: boolean) => {
    // Android owns this switch: turning it on asks once, then opens Android settings; off always opens them.
    if (next && (await askNotifications())) { perm.recheck(); emitRemindersChanged(); return; }
    perm.openSettings();
  };
  const setWater = (next: boolean) => guard(async () => {
    setData((d) => ({ ...d, waterOn: next }));
    await setRemindersEnabled(await getDb(), userId, next);
    if (!next) await cancelWaterReminders();
    emitRemindersChanged();
  });

  return (
    <>
      <SettingsGroup title={t('remSheet.phone')} testID="rem-phone">
        <SettingsRow kind="switch" icon={Icons.Bell} iconColor="catMeds" title={t('remSheet.alertsOn')} description={perm.allowed === false ? t('remSheet.alertsOffNote') : t('remSheet.alertsOnNote')} checked={perm.allowed === true} onChange={(v) => void setPhone(v)} testID="rem-push" />
        <SettingsRow icon={Icons.PaperPlaneRight} title={t('remSheet.test')} value={t('remSheet.testValue')} onPress={() => void guard(async () => { await sendTestReminder(userId); toast({ message: t('reminders.test.sent'), kind: 'success' }); })} testID="rem-test" />
        <SettingsRow icon={Icons.Vibrate} iconColor="catMeds" title={t('remSheet.alerts')} value={summary} onPress={() => { onClose(); onOpenAlerts(); }} testID="rem-alerts" />
      </SettingsGroup>
      <SettingsGroup title={t('remSheet.water')} testID="rem-water">
        <SettingsRow icon={Icons.Drop} iconColor="water" title={t('remSheet.waterPlan')} onPress={() => { onClose(); onOpenWaterPlan(); }} testID="rem-wp" />
        <SettingsRow kind="switch" icon={Icons.Bell} iconColor="water" title={t('reminders.switch.title')} description={t('reminders.switch.help')} checked={data.waterOn} onChange={(v) => void setWater(v)} testID="rem-water-on" />
      </SettingsGroup>
      <SettingsGroup title={t('remSheet.own')} testID="rem-own">
        {items.length ? items.map((r) => (r.id === editId ? (
          <EditRow key={r.id} r={r} defaultStyle={data.styles.reminder} onDone={() => setEditId('')} onSaved={changed} guard={guard} userId={userId} />
        ) : (
          <ReminderRow key={r.id} r={r} now={now} meal={data.meal} onEdit={() => setEditId(r.id)} onSwitch={(on) => void guard(async () => {
            setData((d) => ({ ...d, list: d.list.map((x) => (x.id === r.id ? { ...x, is_on: on ? 1 : 0 } : x)) }));
            await editReminder(await getDb(), userId, r.id, { on });
            await changed();
          })} />
        ))) : <KitText key="empty" size="caption" tone="text3" style={styles.note}>{t('remSheet.empty')}</KitText>}
      </SettingsGroup>
      <SettingsGroup title={t('remSheet.add')} testID="rem-add-panel">
        <AddForm userId={userId} defaultStyle={data.styles.reminder} onAdded={changed} guard={guard} />
      </SettingsGroup>
    </>
  );
}

function ReminderRow({ r, now, meal, onEdit, onSwitch }: { r: CustomReminder; now: Date; meal: MealCtx | null; onEdit: () => void; onSwitch: (on: boolean) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const on = reminderOn(r);
  const link = reminderLink(r);
  const why = link && meal && on ? mealToday(r, meal, now) : null;
  const sub = rowLine(t, r, on, now, link ? mealLine(t, link, why) : null);
  return (
    <Tappable label={t('remSheet.edit', { title: r.title })} hint={sub} onPress={onEdit} pressScale={1} pressedStyle={{ backgroundColor: colors.surface2 }} style={styles.rem} testID={`rem-row-${r.id}`}>
      <KitText size="subhead" role="bodyBold" tabular tone={on ? 'text' : 'text3'}>{r.time}</KitText>
      <View style={styles.grow}>
        <KitText role="bodySemi" tone={on ? 'text' : 'text3'}>{r.title}</KitText>
        <KitText size="caption" tone="text3">{sub}</KitText>
      </View>
      <Switch label={t('remSheet.onOff', { title: r.title })} value={on} onChange={onSwitch} testID={`rem-on-${r.id}`} />
      <Icons.CaretRight size={size.iconSm} color={colors.text3} />
    </Tappable>
  );
}

type Guard = (fn: () => Promise<void>) => Promise<void>;
const own = (v: AlertPickValue) => (v === 'default' ? null : v);

function EditRow({ r, userId, defaultStyle, onDone, onSaved, guard }: { r: CustomReminder; userId: string; defaultStyle: AlertStyle; onDone: () => void; onSaved: () => Promise<void>; guard: Guard }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [title, setTitle] = useState(r.title);
  const [time, setTime] = useState(r.time);
  const [link, setLink] = useState<MealLink | null>(() => reminderLink(r));
  const [days, setDays] = useState(() => pickedFrom(parseDays(r.days)));
  const [alert, setAlert] = useState<AlertPickValue>(r.alert_style === 'call' || r.alert_style === 'normal' ? r.alert_style : 'default');
  const save = () => guard(async () => {
    if (!title.trim() || (!link && !time)) { toast({ message: t('remSheet.toast.needName'), kind: 'warning' }); return; }
    // Save also turns the reminder back on, as in Daily Log Next.
    await editReminder(await getDb(), userId, r.id, { title, ...(link ? { link } : { link: null, time }), days: pickedDays(days), alertStyle: own(alert), on: true });
    onDone();
    toast({ message: t('remSheet.toast.saved'), kind: 'success' });
    await onSaved();
  });
  const del = () => guard(async () => {
    await setEntryDeleted(await getDb(), userId, 'reminders', r.id, true);
    onDone();
    toast({ message: t('remSheet.toast.deleted') });
    await onSaved();
  });
  return (
    <View style={styles.form} testID={`rem-edit-${r.id}`}>
      <TextField label={t('remSheet.name')} value={title} onChangeText={setTitle} maxLength={LABEL_MAX} testID="rem-edit-name" />
      {link ? (
        <>
          <MealPick link={link} onChange={setLink} testID="rem-edit-meal" />
          <View style={styles.start}><Button small variant="ghost" label={t('remSheet.useClock')} onPress={() => setLink(null)} testID="rem-edit-clock" /></View>
        </>
      ) : (
        <View style={styles.block}>
          <KitText size="label" role="bodySemi" tone="text2">{t('remSheet.time')}</KitText>
          <TimeBox value={time} onChange={setTime} label={t('remSheet.time')} testID="rem-edit-time" />
        </View>
      )}
      <DayButtons picked={days} onToggle={(d) => setDays((p) => ({ ...p, [d]: !p[d] }))} testID="rem-edit-days" />
      <KitText size="caption" tone="text3">{t('remSheet.daysNote')}</KitText>
      <AlertPick value={alert} onChange={setAlert} defaultStyle={defaultStyle} testID="rem-edit-alert" />
      <View style={styles.buttons}>
        <Button small variant="outline" label={t('remSheet.save')} onPress={() => void save()} testID="rem-edit-save" />
        <Button small variant="ghost" label={t('remSheet.cancel')} onPress={onDone} testID="rem-edit-cancel" />
        <DeleteButton onDelete={() => void del()} testID="rem-edit-delete" />
      </View>
    </View>
  );
}

function AddForm({ userId, defaultStyle, onAdded, guard }: { userId: string; defaultStyle: AlertStyle; onAdded: () => Promise<void>; guard: Guard }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [label, setLabel] = useState('');
  const [time, setTime] = useState('09:00');
  // "vitamin D after lunch": linked to a meal, picked below instead of a clock time.
  const [link, setLink] = useState<MealLink | null>(null);
  const [linkFrom, setLinkFrom] = useState('');
  const [days, setDays] = useState<Record<number, boolean>>({});
  const [alert, setAlert] = useState<AlertPickValue>('default');
  const type = (v: string) => {
    setLabel(v);
    // Meal words pick the meal; other words typed later do not undo a pick made by hand.
    const l = detectMealLink(v, new Date());
    const key = l ? `${l.meal}${l.side}${l.gap}` : '';
    if (key !== linkFrom) { setLink(l); setLinkFrom(key); }
  };
  const add = () => guard(async () => {
    const raw = label.trim();
    const title = link ? stripMealBits(raw).trim() || raw : raw;
    if (!title || (!link && !time)) { toast({ message: t('remSheet.toast.needName'), kind: 'warning' }); return; }
    await addReminder(await getDb(), userId, { title, time, repeat: 'daily', link, days: pickedDays(days), alertStyle: own(alert) });
    setLabel(''); setDays({}); setAlert('default'); setLink(null); setLinkFrom('');
    toast({ message: link ? t('remSheet.toast.addedMeal', { when: mealWhen(t, link) }) : t('remSheet.toast.added'), kind: 'success' });
    await onAdded();
  });
  return (
    <View style={styles.form}>
      <TextField label={t('remSheet.what')} value={label} onChangeText={type} placeholder={t('remSheet.placeholder')} maxLength={LABEL_MAX} testID="rem-add-name" />
      {link ? <MealPick link={link} onChange={setLink} testID="rem-add-meal" /> : null}
      <View style={styles.addRow}>
        {link ? null : <TimeBox value={time} onChange={setTime} label={t('remSheet.time')} testID="rem-add-time" grow />}
        <View style={link ? styles.grow : null}>
          <Button variant="primary" icon={Icons.Plus} label={t('remSheet.addButton')} onPress={() => void add()} full={!!link} testID="rem-add" />
        </View>
      </View>
      <DayButtons picked={days} onToggle={(d) => setDays((p) => ({ ...p, [d]: !p[d] }))} testID="rem-add-days" />
      <KitText size="caption" tone="text3">{t('remSheet.daysNote')}</KitText>
      <AlertPick value={alert} onChange={setAlert} defaultStyle={defaultStyle} testID="rem-add-alert" />
    </View>
  );
}

const styles = StyleSheet.create({
  rem: { minHeight: size.rowMin, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  note: { padding: 16 },
  form: { gap: 12, padding: 16 },
  block: { gap: 8 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  start: { flexDirection: 'row' },
  grow: { flex: 1 },
});
