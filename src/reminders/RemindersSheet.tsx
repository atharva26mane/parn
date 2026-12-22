// The Reminders sheet, as in Daily Log Next (Settings → Reminders): the warning card when something on the phone can stop
// reminders; alerts on this phone, a test alert and the Alerts row; Phone setup (notifications, alarms and reminders,
// running in the background, full screen alerts, each On or Allow, and Test the silent buzz); the water plan (with its value) and the water reminders switch; your own reminders (tap a row to change it, a switch to turn it
// off, week days, a meal link, its own alert, Delete with a second tap); and a form to add one.
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Alert, BottomSheet, Button, Icons, KitText, SettingsGroup, SettingsNote, SettingsRow, Switch, Tappable, TextField, useToast } from '../components/kit';
import { addReminder, editReminder, getDb, getPlanPrefs, listReminders, setEntryDeleted, type CustomReminder } from '../db';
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
import { batteryOk, healthProblems, healthRefresh, runFix, useHealth, warnText, type HealthStatus } from './health';
import { openFullScreenSettings } from './call';
import { askBattery, buzzTestAvailable, canExactAlarms, exactAvailable, openExactAlarmSettings, testBuzz } from './phoneSetup';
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
  /** Opened from + to add one: the add form comes first (Daily Log Next jumps to it). */
  addFirst?: boolean;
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

type Loaded = { list: CustomReminder[]; styles: Record<AlertKind, AlertStyle>; stop: StopAfter; waterOn: boolean; meal: MealCtx | null; slot: number };

type SetupRowKey = 'notes' | 'exact' | 'battery' | 'full';
/**
 * Phone setup's rows, in Daily Log Next's order (PhoneSetup): Notifications, Alarms and reminders, Run in the
 * background, then Full screen alerts. Each is On or Allow; a tap on Allow opens the phone's page or question for it.
 */
export function setupRows(st: HealthStatus | null): { key: SetupRowKey; on: boolean }[] {
  if (!st) return [];
  const out: { key: SetupRowKey; on: boolean }[] = [{ key: 'notes', on: st.notes }];
  if (st.exact !== undefined) out.push({ key: 'exact', on: st.exact });
  if (st.restricted !== undefined || st.bucket !== undefined || st.unrestricted !== undefined) out.push({ key: 'battery', on: batteryOk(st) });
  if (st.fullScreen !== undefined) out.push({ key: 'full', on: st.fullScreen });
  return out;
}

/** Allow on a Phone setup row: exact alarms and the background question have their own pages (Daily Log Next allow()). */
export function fixSetupRow(key: SetupRowKey): void {
  if (key === 'full') openFullScreenSettings();
  else if (key === 'exact') runFix({ key, label: '', ok: false, sub: '', fix: 'exact' }, openFullScreenSettings);
  else if (key === 'battery') {
    if (!askBattery()) runFix({ key, label: '', ok: false, sub: '', fix: 'battery' }, openFullScreenSettings);
  } else runFix({ key, label: '', ok: false, sub: '', fix: 'notes' }, openFullScreenSettings);
}

const SETUP_ICON = { notes: Icons.Bell, exact: Icons.ClockIcon, battery: Icons.Moon, full: Icons.Bell } as const;

function Body({ userId, onClose, onOpenAlerts, onOpenWaterPlan, addFirst }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const perm = useNotificationPermission();
  const [data, setData] = useState<Loaded>({ list: [], styles: DEFAULT_ALERT_STYLE, stop: '2m', waterOn: true, meal: null, slot: 0 });
  const health = useHealth();
  // Ask the phone again on open and when coming back from its settings.
  useEffect(() => {
    healthRefresh(userId);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') healthRefresh(userId); });
    return () => sub.remove();
  }, [userId]);
  const [editId, setEditId] = useState('');

  const load = useCallback(async () => {
    const db = await getDb();
    const now = new Date();
    const [list, styles, stop, waterOn, meal, prefs] = await Promise.all([listReminders(db, userId), getSavedAlertStyles(db, userId), getStopAfter(db, userId), getRemindersEnabled(db, userId), loadMealCtx(db, userId, now), getPlanPrefs(db, userId)]);
    setData({ list, styles, stop, waterOn, meal: meal.ctx, slot: prefs.slotMinutes });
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
    if (next && (await askNotifications())) {
      perm.recheck();
      emitRemindersChanged();
      // Daily Log Next enableAlerts: with alerts on, ask for "Alarms and reminders" too, with its reason line.
      if (exactAvailable() && !canExactAlarms()) {
        toast({ message: t('extras.exact.why'), kind: 'info' });
        openExactAlarmSettings();
      }
      return;
    }
    perm.openSettings();
  };
  const setWater = (next: boolean) => guard(async () => {
    setData((d) => ({ ...d, waterOn: next }));
    await setRemindersEnabled(await getDb(), userId, next);
    if (!next) await cancelWaterReminders();
    emitRemindersChanged();
  });

  const problems = health ? healthProblems(health.st, health.ctx, t) : [];
  const setup = Platform.OS === 'android' && health ? setupRows(health.st) : [];
  const setupOff = setup.filter((r) => !r.on).length;
  const fixSetup = (key: SetupRowKey) => {
    fixSetupRow(key);
    healthRefresh(userId);
  };
  const buzz = () => {
    if (testBuzz()) toast({ message: t('extras.buzz.toast'), kind: 'info' });
  };
  const addGroup = (
    <SettingsGroup title={t('remSheet.add')} testID="rem-add-panel">
      <AddForm userId={userId} defaultStyle={data.styles.reminder} onAdded={changed} guard={guard} />
    </SettingsGroup>
  );

  // One column with no gap of its own: the groups bring their own 24 under them, so the sheet's gap does not add to it.
  return (
    <View>
      {problems.length ? (
        <Alert
          tone="warn"
          title={t('alerts.health.warnTitle')}
          text={warnText(problems, t)}
          actions={<Button small variant="secondary" label={t('alerts.health.fix')} onPress={() => { onClose(); onOpenAlerts(); }} testID="rem-health-fix" />}
          testID="rem-health"
        />
      ) : null}
      {problems.length ? <View style={styles.space} /> : null}
      {addFirst ? addGroup : null}
      <SettingsGroup title={t('remSheet.phone')} testID="rem-phone">
        <SettingsRow kind="switch" icon={Icons.Bell} iconColor="catMeds" title={t('remSheet.alertsOn')} description={perm.allowed === false ? t('remSheet.alertsOffNote') : t('remSheet.alertsOnNote')} checked={perm.allowed === true} onChange={(v) => void setPhone(v)} testID="rem-push" />
        <SettingsRow icon={Icons.PaperPlaneRight} title={t('remSheet.test')} value={t('remSheet.testValue')} onPress={() => void guard(async () => { await sendTestReminder(userId); toast({ message: t('reminders.test.sent'), kind: 'success' }); })} testID="rem-test" />
        <SettingsRow icon={Icons.Vibrate} iconColor="catMeds" title={t('remSheet.alerts')} value={summary} onPress={() => { onClose(); onOpenAlerts(); }} testID="rem-alerts" />
      </SettingsGroup>
      {setup.length ? (
        <SettingsGroup title={t('remSetup.title')} testID="rem-setup">
          {setup.map((r) => (
            r.on ? (
              <SettingsRow key={r.key} kind="custom" icon={SETUP_ICON[r.key]} iconColor="good" title={t(r.key === 'exact' ? 'extras.exact.label' : `remSetup.${r.key}`)} description={t(r.key === 'exact' ? 'extras.exact.rowWhy' : `remSetup.${r.key}Why`)} right={<KitText size="label" tone="text2">{t('remSetup.on')}</KitText>} testID={`rem-setup-${r.key}`} />
            ) : (
              <SettingsRow key={r.key} icon={SETUP_ICON[r.key]} iconColor="warn" title={t(r.key === 'exact' ? 'extras.exact.label' : `remSetup.${r.key}`)} description={t(r.key === 'exact' ? 'extras.exact.rowWhy' : `remSetup.${r.key}Why`)} value={t('remSetup.allow')} onPress={() => fixSetup(r.key)} testID={`rem-setup-${r.key}`} />
            )
          ))}
          {buzzTestAvailable() ? (
            <SettingsRow icon={Icons.Vibrate} iconColor="accent" title={t('extras.buzz.title')} description={t('extras.buzz.sub')} value={t('extras.buzz.now')} onPress={buzz} testID="rem-setup-buzz" />
          ) : null}
          <SettingsNote text={setupOff ? t('remSetup.someOff', { count: setupOff }) : t('remSetup.allSet')} testID="rem-setup-note" />
        </SettingsGroup>
      ) : null}
      <SettingsGroup title={t('remSheet.water')} testID="rem-water">
        <SettingsRow icon={Icons.Drop} iconColor="water" title={t('remSheet.waterPlan')} value={data.waterOn ? t('remSetup.wpEvery', { n: data.slot }) : t('remSetup.wpQuiet')} onPress={() => { onClose(); onOpenWaterPlan(); }} testID="rem-wp" />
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
      {addFirst ? null : addGroup}
    </View>
  );
}

function ReminderRow({ r, now, meal, onEdit, onSwitch }: { r: CustomReminder; now: Date; meal: MealCtx | null; onEdit: () => void; onSwitch: (on: boolean) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const on = reminderOn(r);
  const link = reminderLink(r);
  // Daily Log Next's .r4-rem.off: the time and words at 55 %.
  const off = on ? null : styles.off;
  const why = link && meal && on ? mealToday(r, meal, now) : null;
  const sub = rowLine(t, r, on, now, link ? mealLine(t, link, why) : null);
  return (
    <Tappable label={t('remSheet.edit', { title: r.title })} hint={sub} onPress={onEdit} pressScale={1} pressedStyle={{ backgroundColor: colors.surface2 }} style={styles.rem} testID={`rem-row-${r.id}`}>
      <View style={[styles.time, off]}>
        <KitText size="subhead" role="bodyBold" tabular>{r.time}</KitText>
      </View>
      <View style={[styles.grow, off]}>
        <KitText role="bodySemi">{r.title}</KitText>
        <KitText size="caption" role="bodyMedium" tone="text3">{sub}</KitText>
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
      <TextField label={t('remSheet.name')} value={title} onChangeText={(v) => setTitle(v.slice(0, LABEL_MAX))} testID="rem-edit-name" />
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
        <Button variant="outline" label={t('remSheet.save')} onPress={() => void save()} testID="rem-edit-save" />
        <Button variant="ghost" label={t('remSheet.cancel')} onPress={onDone} testID="rem-edit-cancel" />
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
      <TextField label={t('remSheet.what')} value={label} onChangeText={(v) => type(v.slice(0, LABEL_MAX))} placeholder={t('remSheet.placeholder')} testID="rem-add-name" />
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
  // Daily Log Next's .r4-rem (64 tall, the time at least 56 wide), .r4-edit and .r4-add (16 by 12).
  rem: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16 },
  time: { minWidth: 56 },
  off: { opacity: 0.55 },
  space: { height: 16 },
  note: { padding: 16 },
  form: { gap: 12, paddingVertical: 16, paddingHorizontal: 12 },
  block: { gap: 8 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  start: { flexDirection: 'row' },
  grow: { flex: 1 },
});
