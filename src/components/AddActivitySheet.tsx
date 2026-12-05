import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ACTIVITY_KINDS, ACTIVITY_MINUTES, addActivity, getDb } from '../db';
import type { ActivityKind } from '../db/types';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { showToast } from './ui/toast';
import { emitWaterChanged } from '../lib/waterEvents';
import { useTheme } from '../theme';

type Props = { visible: boolean; userId: string; onClose: () => void };

/** Log an activity: pick what you did, pick how long, Save. */
export function AddActivitySheet({ visible, userId, onClose }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const [kind, setKind] = useState<ActivityKind | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => { setKind(null); setMinutes(null); onClose(); };
  async function save() {
    if (!kind || !minutes || busy) return;
    setBusy(true);
    try {
      await addActivity(await getDb(), userId, { kind, minutes });
      emitWaterChanged();
      showToast('success', t('activity.added'));
      close();
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={close} accessibilityLabel={t('activity.title')}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 12 }}>{t('activity.title')}</Text>
      <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('activity.kind')}</Text>
      <View style={styles.chips}>{ACTIVITY_KINDS.map((k) => <Chip key={k} label={t(`activity.${k}`)} selected={kind === k} onPress={() => setKind(k)} />)}</View>
      <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('activity.minutes')}</Text>
      <View style={styles.chips}>{ACTIVITY_MINUTES.map((m) => <Chip key={m} label={t('activity.min', { n: m })} selected={minutes === m} onPress={() => setMinutes(m)} />)}</View>
      <Button label={t('activity.save')} onPress={() => void save()} disabled={!kind || !minutes} loading={busy} style={styles.save} />
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ label: { marginTop: 12, marginBottom: 8 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, save: { marginTop: 20 } });
