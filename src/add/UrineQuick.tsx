// Track signal's Quick log card (Daily Log Next UrineQuick): one tap on a colour logs a bathroom visit now, with its
// colour (the same 4 steps as the home-screen Urine widget), so the next sip, Home, the Water tab, the widgets and the
// reminders move together. 5 seconds to undo. DLN uses a slider that logs on let-go; Parn keeps one tap per colour.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { KitText, Tappable, useToast } from '../components/kit';
import { getDb } from '../db';
import { addBodySignals, deleteEntry } from '../db/dailyLogs';
import { C } from '../dln/design/jsPalette';
import { haptic } from '../lib/haptics';
import { formatTime } from '../lib/water';
import { emitWaterChanged } from '../lib/waterEvents';
import { URINE_LEVELS, type UrineLevel } from '../logic/urine';
import { emitRemindersChanged } from '../reminders/events';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';

/** DLN URINE_TRACK: very light, light, yellow, dark, taken from the Track signal drops. */
export const URINE_TRACK = [C.c_f4f6f1, C.c_f1e38a, C.c_ecd25a, C.c_e2b93a] as const;

export function UrineQuick({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const toast = useToast();
  const [done, setDone] = useState('');

  const log = async (level: UrineLevel) => {
    try {
      const db = await getDb();
      const now = new Date();
      const [row] = await addBodySignals(db, userId, { urine: level }, now);
      emitWaterChanged();
      emitRemindersChanged();
      const line = t('add.signal.quick.logged', { level: t(`add.signal.quick.level.${level}`).toLocaleLowerCase(i18n.language), time: formatTime(now) });
      setDone(line);
      toast({
        message: line,
        kind: 'success',
        actionLabel: t('home.undo'),
        onAction: () =>
          void getDb()
            .then(async (d) => {
              await deleteEntry(d, userId, 'body_signals', row.id);
              emitWaterChanged();
              emitRemindersChanged();
              setDone('');
              toast({ message: t('add.signal.quick.removed') });
            })
            .catch(() => undefined),
      });
    } catch {
      haptic.warn();
      toast({ message: t('add.signal.saveFailed'), kind: 'warning' });
    }
  };

  return (
    <View style={styles.wrap} testID="urine-quick">
      <View style={styles.row}>
        {URINE_LEVELS.map((level) => (
          <Tappable key={level} label={t('add.signal.quick.log', { level: t(`add.signal.quick.level.${level}`) })} hapticKind="success" onPress={() => void log(level)} style={styles.step} testID={`urine-quick-${level}`}>
            <View style={[styles.swatch, { backgroundColor: URINE_TRACK[level], borderColor: colors.line, borderRadius: radius.pill }]} />
            <KitText size="caption" tone="text2" align="center">{t(`add.signal.quick.level.${level}`)}</KitText>
          </Tappable>
        ))}
      </View>
      <View accessibilityLiveRegion="polite">
        <KitText size="caption" tone="text3">{done || t('add.signal.quick.hint')}</KitText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  step: { flex: 1, alignItems: 'center', gap: 4, minHeight: size.tap, paddingVertical: 4 },
  swatch: { width: size.tap - 12, height: size.tap - 12, borderWidth: size.line },
});
