// Settings → Alerts: Quiet for today, call-like or normal for each kind of alert, how long a call-like alert vibrates,
// each reminder's own choice, the full-screen permission and the health check. Every choice applies at once.
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Alert, BottomSheet, Button, Chip, Icons, KitText, SegmentedControl, SettingsGroup, SettingsRow } from '../components/kit';
import { editReminder, getDb, listReminders, type CustomReminder } from '../db';
import { haptic } from '../lib/haptics';
import { ALERT_KINDS, getSavedAlertStyles, getStopAfter, setAlertStyle, setStopAfter, STOP_AFTER, DEFAULT_ALERT_STYLE, type AlertKind, type AlertStyle, type StopAfter } from '../reminders/alerts';
import { callsAvailable, canFullScreen, openFullScreenSettings } from '../reminders/call';
import { emitRemindersChanged } from '../reminders/events';
import { healthItems, healthRefresh, runFix, useHealth } from '../reminders/health';
import { loadQuiet, setQuiet } from '../reminders/quiet';

type Own = 'default' | AlertStyle;

export function AlertsSheet({ visible, userId, onClose }: { visible: boolean; userId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [styles_, setStyles] = useState<Record<AlertKind, AlertStyle>>(DEFAULT_ALERT_STYLE);
  const [stop, setStop] = useState<StopAfter>('2m');
  const [reminders, setReminders] = useState<CustomReminder[]>([]);
  const [fullScreen, setFullScreen] = useState(true);
  const [quiet, setQuietOn] = useState(false);
  const health = useHealth();

  const load = useCallback(async () => {
    const db = await getDb();
    setStyles(await getSavedAlertStyles(db, userId));
    setStop(await getStopAfter(db, userId));
    setReminders(await listReminders(db, userId));
    setFullScreen(!callsAvailable() || canFullScreen());
    setQuietOn((await loadQuiet(db, userId)) > 0);
    healthRefresh(userId);
  }, [userId]);

  useEffect(() => {
    if (!visible) return;
    void Promise.resolve().then(load);
    // Coming back from Android's settings page: check the permission again.
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setFullScreen(!callsAvailable() || canFullScreen());
      healthRefresh(userId);
    });
    return () => sub.remove();
  }, [visible, load, userId]);

  const pickQuiet = async (on: boolean) => {
    haptic.tick();
    setQuietOn(on);
    await setQuiet(await getDb(), userId, on);
    emitRemindersChanged();
  };

  const pickStyle = async (kind: AlertKind, v: AlertStyle) => {
    setStyles((s) => ({ ...s, [kind]: v }));
    await setAlertStyle(await getDb(), userId, kind, v);
    emitRemindersChanged();
  };
  const pickStop = async (v: StopAfter) => {
    haptic.tick();
    setStop(v);
    await setStopAfter(await getDb(), userId, v);
    emitRemindersChanged();
  };
  const pickOwn = async (r: CustomReminder, v: Own) => {
    haptic.tick();
    const next = v === 'default' ? null : v;
    setReminders((list) => list.map((x) => (x.id === r.id ? { ...x, alert_style: next } : x)));
    await editReminder(await getDb(), userId, r.id, { alertStyle: next });
    emitRemindersChanged();
  };

  const styleOptions = (['call', 'normal'] as AlertStyle[]).map((v) => ({ value: v, label: t(`alerts.style.${v}`) }));
  const anyCall = ALERT_KINDS.some((k) => styles_[k] === 'call') || reminders.some((r) => r.alert_style === 'call');
  const checks = health ? healthItems(health.st, health.ctx, t) : [];

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('alerts.title')} testID="alerts-sheet">
      <View style={s.body}>
        <SettingsGroup testID="alerts-quiet-group">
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
        </SettingsGroup>
        {!fullScreen && anyCall ? (
          <Alert
            tone="warn"
            title={t('alerts.permission.title')}
            text={t('alerts.permission.text')}
            actions={<Button small variant="secondary" label={t('alerts.permission.button')} onPress={openFullScreenSettings} testID="alerts-allow" />}
            testID="alerts-permission"
          />
        ) : null}
        {ALERT_KINDS.map((k) => (
          <View key={k} style={s.group}>
            <KitText size="label" role="bodyBold" tone="text2">{t(`alerts.kind.${k}`)}</KitText>
            <SegmentedControl<AlertStyle> label={t(`alerts.kind.${k}`)} options={styleOptions} value={styles_[k]} onChange={(v) => void pickStyle(k, v)} testID={`alerts-${k}`} />
          </View>
        ))}
        <View style={s.group}>
          <KitText size="label" role="bodyBold" tone="text2">{t('alerts.stopAfter')}</KitText>
          <View style={s.chips}>
            {STOP_AFTER.map((v) => <Chip key={v} label={t(`alerts.stop.${v}`)} selected={stop === v} onPress={() => void pickStop(v)} testID={`alerts-stop-${v}`} />)}
          </View>
        </View>
        {reminders.length ? (
          <View style={s.group}>
            <KitText size="label" role="bodyBold" tone="text2">{t('alerts.yourReminders')}</KitText>
            {reminders.map((r) => {
              const own: Own = r.alert_style === 'call' || r.alert_style === 'normal' ? r.alert_style : 'default';
              return (
                <View key={r.id} style={s.reminder} testID={`alerts-rem-${r.id}`}>
                  <KitText size="body">{r.title} · {r.time}</KitText>
                  <View style={s.chips}>
                    <Chip label={t('alerts.own.default', { style: t(`alerts.style.${styles_.reminder}`) })} selected={own === 'default'} onPress={() => void pickOwn(r, 'default')} testID={`alerts-rem-${r.id}-default`} />
                    <Chip label={t('alerts.style.call')} selected={own === 'call'} onPress={() => void pickOwn(r, 'call')} testID={`alerts-rem-${r.id}-call`} />
                    <Chip label={t('alerts.style.normal')} selected={own === 'normal'} onPress={() => void pickOwn(r, 'normal')} testID={`alerts-rem-${r.id}-normal`} />
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
        {checks.length ? (
          <SettingsGroup title={t('alerts.health.title')} testID="alerts-health">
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
        <KitText size="label" tone="text3">{t('alerts.note')}</KitText>
      </View>
    </BottomSheet>
  );
}

const s = StyleSheet.create({
  body: { gap: 20, paddingBottom: 8 },
  group: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reminder: { gap: 8 },
});
