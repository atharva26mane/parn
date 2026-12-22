// Asked once, as Daily Log Next's FullScreenAsk: Android 14 and later need the user's OK before a call-like alert can
// show over the lock screen. One sheet with the reason, "Open settings" and "Not now"; Settings → Alerts keeps the row.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, KitText } from '../components/kit';
import { getDb, listReminders } from '../db';
import { ALERT_KINDS, fullScreenAsked, getSavedAlertStyles, markFullScreenAsked } from '../reminders/alerts';
import { callsAvailable, canFullScreen, openFullScreenSettings } from '../reminders/call';

/** True when the one-time question should show: call-like alerts are in use here and the permission is missing. */
export async function shouldAskFullScreen(userId: string): Promise<boolean> {
  if (!callsAvailable() || canFullScreen()) return false;
  const db = await getDb();
  if (await fullScreenAsked(db, userId)) return false;
  const styles = await getSavedAlertStyles(db, userId);
  if (ALERT_KINDS.some((k) => styles[k] === 'call')) return true;
  // A reminder that picked call-like for itself counts too.
  return (await listReminders(db, userId)).some((r) => r.alert_style === 'call');
}

export function FullScreenAsk({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    void shouldAskFullScreen(userId).then(async (ask) => {
      if (!ask || !live) return;
      setOpen(true);
      await markFullScreenAsked(await getDb(), userId);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [userId]);

  return (
    <BottomSheet visible={open} onClose={() => setOpen(false)} title={t('alerts.ask.title')} testID="fullscreen-ask">
      <View style={s.body}>
        <KitText tone="text2">{t('alerts.ask.text')}</KitText>
        <Button label={t('alerts.permission.button')} onPress={() => { setOpen(false); openFullScreenSettings(); }} testID="fullscreen-ask-open" />
        <Button variant="ghost" label={t('alerts.ask.later')} onPress={() => setOpen(false)} testID="fullscreen-ask-later" />
        <KitText size="caption" tone="text3">{t('alerts.ask.note')}</KitText>
      </View>
    </BottomSheet>
  );
}

const s = StyleSheet.create({ body: { gap: 16, paddingBottom: 8 } });
