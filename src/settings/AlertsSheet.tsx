// Settings → Alerts, laid out as Daily Log Next's Alerts.tsx: the health check, "How each kind alerts you" (call-like or
// normal for each kind), Quiet for today (with the kinds it covers, until 4 AM, and "Turn off now"), and the call-like
// group: how long it vibrates, the full screen alerts row and "Try a call-like alert". Each of your own reminders picks
// its own style in Reminders, not here. Every choice applies at once.
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Chip, Icons, KitText, SegmentedControl, SettingsGroup, SettingsNote, SettingsRow, useToast } from '../components/kit';
import { getDb } from '../db';
import i18n from '../i18n';
import { haptic } from '../lib/haptics';
import { ALERT_KINDS, getSavedAlertStyles, getStopAfter, setAlertStyle, setStopAfter, STOP_AFTER, DEFAULT_ALERT_STYLE, type AlertKind, type AlertStyle, type StopAfter } from '../reminders/alerts';
import { callsAvailable, canFullScreen, openFullScreenSettings, scheduleCall } from '../reminders/call';
import { callLook, callSpec } from '../reminders/callSpec';
import { testCall } from '../../modules/parn-alarm';
import { emitRemindersChanged } from '../reminders/events';
import { healthItems, healthRefresh, runFix, useHealth } from '../reminders/health';
import { appLanguage } from '../reminders/lang';
import { loadQuiet, loadQuietKinds, quietToggle, setQuiet, type QuietPick } from '../reminders/quiet';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';

/** The id of the "Try a call-like alert" test when it has to be scheduled (an older build without native testCall). */
export const TEST_CALL_ID = 'test:call';
const TEST_CALL_DELAY_MS = 1500;

/**
 * "Try a call-like alert": one call-like alert now, with the person's theme and vibrate time (Daily Log Next testCall).
 * Its data is {"kind":"test"}, so a press logs nothing. Without the native testCall it is scheduled 1.5 s ahead.
 */
export async function sendTestCall(userId: string): Promise<void> {
  const db = await getDb();
  const lang = await appLanguage(userId);
  const t = i18n.getFixedT(lang);
  const look = await callLook(db, userId, lang);
  const spec = callSpec(look, { title: t('app.name'), body: t('alerts.call.testBody'), done: t('reminders.actions.done'), snooze: t('reminders.actions.snooze10'), kicker: t('glue.kicker.reminder') }, { kind: 'test' });
  if (testCall(spec)) return;
  scheduleCall(TEST_CALL_ID, new Date(Date.now() + TEST_CALL_DELAY_MS), false, spec);
}

/** One kind's row: a bell, its name and the Call-like / Normal choice (Daily Log Next's FormRow with an AttrSeg). */
function KindRow({ kind, value, onChange }: { kind: AlertKind; value: AlertStyle; onChange: (v: AlertStyle) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const options = (['call', 'normal'] as AlertStyle[]).map((v) => ({ value: v, label: t(`alerts.style.${v}`) }));
  return (
    <View style={s.kind}>
      <View style={[s.icon, { backgroundColor: colors.catMeds, borderRadius: radius.pill }]}>
        <Icons.Bell size={size.iconSm} color={colors.surface} weight="regular" />
      </View>
      <KitText role="bodySemi" style={s.grow}>{t(`alerts.kind.${kind}`)}</KitText>
      <View style={s.seg}>
        <SegmentedControl<AlertStyle> label={t(`alerts.kind.${kind}`)} options={options} value={value} onChange={onChange} testID={`alerts-${kind}`} />
      </View>
    </View>
  );
}

export function AlertsSheet({ visible, userId, onClose }: { visible: boolean; userId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [styles_, setStyles] = useState<Record<AlertKind, AlertStyle>>(DEFAULT_ALERT_STYLE);
  const [stop, setStop] = useState<StopAfter>('2m');
  const [fullScreen, setFullScreen] = useState(true);
  const [quiet, setQuietOn] = useState(false);
  const [kinds, setKinds] = useState<QuietPick>('all');
  const health = useHealth();
  const calls = callsAvailable();

  const load = useCallback(async () => {
    const db = await getDb();
    setStyles(await getSavedAlertStyles(db, userId));
    setStop(await getStopAfter(db, userId));
    setFullScreen(!callsAvailable() || canFullScreen());
    const on = (await loadQuiet(db, userId)) > 0;
    setQuietOn(on);
    setKinds(on ? await loadQuietKinds(db, userId) : 'all');
    healthRefresh(userId);
  }, [userId]);

  useEffect(() => {
    if (!visible) return;
    void Promise.resolve().then(load);
    // Coming back from Android's settings page: check the permission again.
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      setFullScreen(!callsAvailable() || canFullScreen());
      healthRefresh(userId);
    });
    return () => sub.remove();
  }, [visible, load, userId]);

  const saveQuiet = async (on: boolean, pick: QuietPick) => {
    setQuietOn(on);
    setKinds(pick);
    await setQuiet(await getDb(), userId, on, new Date(), pick);
    emitRemindersChanged();
  };
  const pickQuiet = async (on: boolean) => {
    haptic.tick();
    await saveQuiet(on, 'all');
  };
  const pickQuietKind = async (pick: AlertKind | 'all') => {
    haptic.tick();
    await saveQuiet(true, quietToggle(kinds, pick));
  };
  const pickStyle = async (kind: AlertKind, v: AlertStyle) => {
    setStyles((x) => ({ ...x, [kind]: v }));
    await setAlertStyle(await getDb(), userId, kind, v);
    emitRemindersChanged();
  };
  const pickStop = async (v: StopAfter) => {
    setStop(v);
    await setStopAfter(await getDb(), userId, v);
    emitRemindersChanged();
  };
  const tryCall = async () => {
    await sendTestCall(userId);
    toast({ message: t('alerts.call.testSent'), kind: 'success' });
  };

  const stopOptions = STOP_AFTER.map((v) => ({ value: v, label: t(`alerts.stopShort.${v}`) }));
  const checks = health ? healthItems(health.st, health.ctx, t) : [];
  const has = (k: AlertKind) => kinds !== 'all' && kinds.includes(k);

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('alerts.title')} testID="alerts-sheet">
      <View style={s.body}>
        {checks.length ? (
          <SettingsGroup title={t('alerts.health.title')} testID="alerts-health" style={s.flush}>
            {checks.map((c) => (
              <SettingsRow
                key={c.key}
                kind="custom"
                icon={c.ok ? Icons.CheckCircle : Icons.Warning}
                iconColor={c.ok ? 'good' : 'warn'}
                title={c.label}
                description={c.sub}
                right={!c.ok && c.fix ? <Button small variant="secondary" label={t('alerts.health.fix')} onPress={() => runFix(c, openFullScreenSettings)} testID={`alerts-fix-${c.key}`} /> : null}
                testID={`alerts-health-${c.key}`}
              />
            ))}
          </SettingsGroup>
        ) : null}
        <SettingsGroup title={t('alerts.kindsTitle')} testID="alerts-kinds" style={s.flush}>
          {ALERT_KINDS.map((k) => <KindRow key={k} kind={k} value={styles_[k]} onChange={(v) => void pickStyle(k, v)} />)}
          <SettingsNote text={t('alerts.callNote')} testID="alerts-note" />
        </SettingsGroup>
        <SettingsGroup title={t('alerts.quiet.title')} testID="alerts-quiet-group" style={s.flush}>
          <SettingsRow
            kind="switch"
            icon={Icons.Moon}
            iconColor="catSleep"
            title={t('alerts.quiet.title')}
            description={quiet ? t('alerts.quiet.until') : t('alerts.quiet.sub')}
            checked={quiet}
            onChange={(v) => void pickQuiet(v)}
            testID="alerts-quiet"
          />
          {quiet ? (
            <View style={s.add} testID="alerts-quiet-kinds">
              <KitText size="label" role="bodyBold" tone="text2" header style={s.h3}>{t('alerts.quiet.keep')}</KitText>
              <View style={s.chips}>
                <Chip label={t('alerts.quiet.all')} selected={kinds === 'all'} onPress={() => void pickQuietKind('all')} testID="alerts-quiet-all" />
                {ALERT_KINDS.map((k) => <Chip key={k} label={t(`alerts.kind.${k}`)} selected={has(k)} onPress={() => void pickQuietKind(k)} testID={`alerts-quiet-${k}`} />)}
              </View>
            </View>
          ) : null}
          <SettingsNote text={t('alerts.quiet.note')} />
          {quiet ? <SettingsRow icon={Icons.Bell} iconColor="accent" title={t('alerts.quiet.turnOff')} hint={t('alerts.quiet.turnOffHint')} chevron={false} onPress={() => void pickQuiet(false)} testID="alerts-quiet-off" /> : null}
        </SettingsGroup>
        <SettingsGroup title={t('alerts.call.title')} testID="alerts-call" style={s.flush}>
          <View style={s.add}>
            <KitText size="label" role="bodyBold" tone="text2" header style={s.h3}>{t('alerts.call.vibrateFor')}</KitText>
            <SegmentedControl<StopAfter> label={t('alerts.call.vibrateFor')} options={stopOptions} value={stop} onChange={(v) => void pickStop(v)} testID="alerts-stop" />
          </View>
          <SettingsNote text={t('alerts.call.note')} />
          {calls && fullScreen ? (
            <SettingsRow kind="custom" icon={Icons.Bell} iconColor="good" title={t('alerts.call.full')} description={t('alerts.call.fullSub')} right={<KitText size="label" tone="text2">{t('alerts.call.fullOn')}</KitText>} testID="alerts-full" />
          ) : null}
          {calls && !fullScreen ? (
            <SettingsRow icon={Icons.Bell} iconColor="warn" title={t('alerts.call.full')} description={t('alerts.call.fullSub')} value={t('alerts.call.fullAllow')} onPress={openFullScreenSettings} testID="alerts-allow" />
          ) : null}
          {calls ? <SettingsRow icon={Icons.PaperPlaneRight} title={t('alerts.call.test')} value={t('alerts.call.testNow')} chevron={false} onPress={() => void tryCall()} testID="alerts-test-call" /> : null}
        </SettingsGroup>
      </View>
    </BottomSheet>
  );
}

const s = StyleSheet.create({
  body: { gap: 16, paddingBottom: 8 },
  flush: { marginBottom: 0 },
  // Daily Log Next's .r4-add (16 above and below, 12 at the sides) with its .r4-h3 heading (16 in from the sides).
  add: { gap: 12, paddingHorizontal: 12, paddingVertical: 16 },
  h3: { marginHorizontal: 16 },
  kind: { minHeight: size.rowMin, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16 },
  icon: { width: size.setIcon, height: size.setIcon, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  seg: { flexBasis: 176, flexShrink: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
