import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addFood, DailyLogError, getDb, LIMITS, listPresets, MEALS, removePreset } from '../db';
import type { Meal, Preset } from '../db/types';
import { mealForTime } from '../checkin/meal';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { TextField } from './ui/TextField';
import { showToast } from './ui/toast';
import { emitWaterChanged } from '../lib/waterEvents';
import { useTheme } from '../theme';
import { FoodModeChips, type FoodMode } from './FoodModeChips';

type Props = { visible: boolean; userId: string; onClose: () => void; onSwitch?: (m: FoodMode) => void };

/** Add food: pick the meal, tap one of your usual foods or type it, Save. Saved foods become one-tap chips. */
export function AddFoodSheet({ visible, userId, onClose, onSwitch }: Props) {
  const { t } = useTranslation();
  const { colors, font, radius } = useTheme();
  const [meal, setMeal] = useState<Meal>(() => mealForTime(new Date()));
  const [late, setLate] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [presets, setPresets] = useState<Preset[]>([]);
  const [busy, setBusy] = useState(false);

  const loadPresets = useCallback(async (m: Meal) => setPresets(await listPresets(await getDb(), userId, 'food', m)), [userId]);
  // Start fresh for the next time the sheet opens.
  const close = () => { setMeal(mealForTime(new Date())); setLate(false); setText(''); setError(undefined); onClose(); };
  useEffect(() => {
    if (!visible) return;
    let active = true;
    void getDb().then((db) => listPresets(db, userId, 'food', meal)).then((rows) => { if (active) setPresets(rows); });
    return () => { active = false; };
  }, [visible, meal, userId]);

  async function log(value: string) {
    if (busy) return;
    setBusy(true);
    try {
      await addFood(await getDb(), userId, { meal, late, text: value });
      emitWaterChanged();
      showToast('success', t('food.added'));
      close();
    } catch (e) {
      setError(e instanceof DailyLogError && e.code === 'tooLong' ? t('food.tooLong') : t('food.empty'));
    } finally {
      setBusy(false);
    }
  }

  function confirmRemove(p: Preset) {
    Alert.alert(t('food.removeTitle'), p.text, [
      { text: t('food.removeNo'), style: 'cancel' },
      { text: t('food.removeYes'), style: 'destructive', onPress: () => void getDb().then((db) => removePreset(db, userId, p.id)).then(() => loadPresets(meal)) },
    ]);
  }

  return (
    <BottomSheet visible={visible} onClose={close} accessibilityLabel={t('food.title')}>
      {onSwitch ? <FoodModeChips value="food" onChange={(m) => { if (m !== 'food') { close(); onSwitch(m); } }} /> : null}
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', marginBottom: 12 }}>{t('food.title')}</Text>
      <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('food.meal')}</Text>
      <View style={styles.chips}>
        {MEALS.map((m) => <Chip key={m} label={t(`food.${m}`)} selected={meal === m} onPress={() => setMeal(m)} />)}
        <Chip label={t('food.late')} selected={late} onPress={() => setLate((v) => !v)} />
      </View>
      {presets.length > 0 ? (
        <>
          <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('food.saved')} · {t('food.removeHelp')}</Text>
          <View style={styles.chips}>
            {presets.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={t('food.presetLabel', { text: p.text })} accessibilityHint={t('food.removeHelp')} onPress={() => void log(p.text)} onLongPress={() => confirmRemove(p)} style={[styles.preset, { borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill }]}>
                <Text style={{ color: colors.text, fontSize: font('body') }} numberOfLines={1}>{p.text}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      <View style={styles.field}>
        <TextField label={t('food.what')} value={text} onChangeText={(v) => { setText(v); setError(undefined); }} maxLength={LIMITS.food + 1} multiline error={error} />
      </View>
      <Button label={t('food.save')} onPress={() => void log(text)} loading={busy} style={styles.save} />
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ label: { marginTop: 12, marginBottom: 8 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, preset: { minHeight: 44, maxWidth: '100%', paddingHorizontal: 16, justifyContent: 'center', borderWidth: 1.5 }, field: { marginTop: 16 }, save: { marginTop: 16 } });
