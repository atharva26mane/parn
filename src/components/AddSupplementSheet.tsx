import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addSupplement, DailyLogError, getDb, LIMITS, listPresets, removePreset } from '../db';
import type { Preset } from '../db/types';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';
import { showToast } from './ui/toast';
import { FoodModeChips, type FoodMode } from './FoodModeChips';
import { emitWaterChanged } from '../lib/waterEvents';
import { useTheme } from '../theme';

type Props = { visible: boolean; userId: string; onClose: () => void; onSwitch: (m: FoodMode) => void };

/** Supplement: tap one you take often, or type a name and optional dose. Saved ones become one-tap chips. */
export function AddSupplementSheet({ visible, userId, onClose, onSwitch }: Props) {
  const { t } = useTranslation();
  const { colors, radius, font } = useTheme();
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [presets, setPresets] = useState<Preset[]>([]);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const close = () => { setName(''); setDose(''); setError(undefined); onClose(); };

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void getDb().then((db) => listPresets(db, userId, 'supplement')).then((rows) => { if (active) setPresets(rows); });
    return () => { active = false; };
  }, [visible, userId, version]);

  async function log(n: string, d: string) {
    if (busy) return;
    setBusy(true);
    try {
      await addSupplement(await getDb(), userId, { name: n, dose: d });
      emitWaterChanged();
      showToast('success', t('supplement.added'));
      close();
    } catch (e) {
      setError(e instanceof DailyLogError && e.code === 'tooLong' ? t('supplement.tooLong') : t('supplement.empty'));
    } finally {
      setBusy(false);
    }
  }

  function confirmRemove(p: Preset) {
    Alert.alert(t('food.removeTitle'), p.text, [
      { text: t('food.removeNo'), style: 'cancel' },
      { text: t('food.removeYes'), style: 'destructive', onPress: () => void getDb().then((db) => removePreset(db, userId, p.id)).then(() => setVersion((v) => v + 1)) },
    ]);
  }

  return (
    <BottomSheet visible={visible} onClose={close} accessibilityLabel={t('supplement.title')}>
      <FoodModeChips value="supplement" onChange={(m) => { if (m !== 'supplement') { close(); onSwitch(m); } }} />
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700' }}>{t('supplement.title')}</Text>
      {presets.length > 0 ? (
        <>
          <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('supplement.saved')} · {t('food.removeHelp')}</Text>
          <View style={styles.chips}>
            {presets.map((p) => {
              const label = p.dose ? `${p.text} · ${p.dose}` : p.text;
              return (
                <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={t('supplement.presetLabel', { text: label })} accessibilityHint={t('food.removeHelp')} onPress={() => void log(p.text, p.dose ?? '')} onLongPress={() => confirmRemove(p)} style={[styles.preset, { borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill }]}>
                  <Text style={{ color: colors.text, fontSize: font('body') }} numberOfLines={1}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      <View style={styles.field}><TextField label={t('supplement.name')} value={name} onChangeText={(v) => { setName(v); setError(undefined); }} maxLength={LIMITS.supplementName + 1} error={error} /></View>
      <View style={styles.field}><TextField label={t('supplement.dose')} placeholder={t('supplement.dosePlaceholder')} value={dose} onChangeText={setDose} maxLength={LIMITS.dose + 1} /></View>
      <Button label={t('supplement.save')} onPress={() => void log(name, dose)} loading={busy} style={styles.save} />
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ label: { marginTop: 12, marginBottom: 8 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, preset: { minHeight: 44, maxWidth: '100%', paddingHorizontal: 16, justifyContent: 'center', borderWidth: 1.5 }, field: { marginTop: 12 }, save: { marginTop: 16 } });
