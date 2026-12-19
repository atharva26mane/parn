// Asked once: Android 14 and later need the user's OK before a call-like alert can show over the lock screen.
// One sheet with a button to the right settings page. Closing it is fine; Settings → Alerts keeps the same button.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, KitText } from '../components/kit';
import { getDb } from '../db';
import { ALERT_KINDS, fullScreenAsked, getSavedAlertStyles, markFullScreenAsked } from '../reminders/alerts';
import { callsAvailable, canFullScreen, openFullScreenSettings } from '../reminders/call';

/** True when the one-time question should show: call-like alerts are in use here and the permission is missing. */
export async function shouldAskFullScreen(userId: string): Promise<boolean> {
  if (!callsAvailable() || canFullScreen()) return false;
  const db = await getDb();
  if (await fullScreenAsked(db, userId)) return false;
  const styles = await getSavedAlertStyles(db, userId);
  return ALERT_KINDS.some((k) => styles[k] === 'call');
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
        <Button label={t('alerts.permission.button')} onPress={() => { openFullScreenSettings(); setOpen(false); }} testID="fullscreen-ask-open" />
      </View>
    </BottomSheet>
  );
}

const s = StyleSheet.create({ body: { gap: 16, paddingBottom: 8 } });
