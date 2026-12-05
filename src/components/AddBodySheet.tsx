import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addBodySignals, BODY_SIGNALS, getDb, getSetting, setSetting } from '../db';
import type { BodySignalName } from '../db/types';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Chip } from './ui/Chip';
import { showToast } from './ui/toast';
import { emitWaterChanged } from '../lib/waterEvents';
import { useTheme } from '../theme';

type Props = { visible: boolean; userId: string; onClose: () => void };
export const bodyConsentKey = (userId: string) => `body.consent:${userId}`;

/** Body signals. Health data: off until the person turns it on here, and only the signals they tap are saved. */
export function AddBodySheet({ visible, userId, onClose }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const [consent, setConsent] = useState<boolean | null>(null);
  const [levels, setLevels] = useState<Partial<Record<BodySignalName, number>>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void getDb().then((db) => getSetting(db, bodyConsentKey(userId))).then((v) => { if (active) setConsent(v === 'yes'); });
    return () => { active = false; };
  }, [visible, userId]);

  const close = () => { setLevels({}); onClose(); };
  async function agree() {
    await setSetting(await getDb(), bodyConsentKey(userId), 'yes');
    setConsent(true);
  }
  async function save() {
    if (busy || Object.keys(levels).length === 0) return;
    setBusy(true);
    try {
      await addBodySignals(await getDb(), userId, levels);
      emitWaterChanged();
      showToast('success', t('body.saved'));
      close();
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={close} accessibilityLabel={t('body.title')}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 12 }}>{t('body.title')}</Text>
      {consent !== true ? (
        <Card style={styles.gap}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('body'), fontWeight: '700' }}>{t('body.consentTitle')}</Text>
          <Text style={{ color: colors.text, fontSize: font('body') }}>{t('body.consentBody')}</Text>
          <Button label={t('body.consentYes')} onPress={() => void agree()} />
          <Button variant="text" label={t('body.consentNo')} onPress={close} />
        </Card>
      ) : (
        <>
          <Text style={{ color: colors.muted, fontSize: font('caption'), marginBottom: 8 }}>{t('body.pick')}</Text>
          {BODY_SIGNALS.map((s) => (
            <View key={s} style={styles.row}>
              <Text style={{ color: colors.text, fontSize: font('body'), fontWeight: '600', marginBottom: 6 }}>{t(`body.${s}`)}</Text>
              <View style={styles.chips}>
                {[0, 1, 2].map((lvl) => (
                  <Chip key={lvl} label={t(`body.${s}${lvl}`)} selected={levels[s] === lvl} onPress={() => setLevels((cur) => (cur[s] === lvl ? Object.fromEntries(Object.entries(cur).filter(([k]) => k !== s)) : { ...cur, [s]: lvl }))} />
                ))}
              </View>
            </View>
          ))}
          <Text style={{ color: colors.muted, fontSize: font('caption'), marginTop: 8 }}>{t('body.note')}</Text>
          <Button label={t('body.save')} onPress={() => void save()} disabled={Object.keys(levels).length === 0} loading={busy} style={styles.save} />
        </>
      )}
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ gap: { gap: 10 }, row: { marginTop: 10 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, save: { marginTop: 16 } });
