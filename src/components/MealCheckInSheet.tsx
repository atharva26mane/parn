import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addFood, getDb, getWaterUnits, LIMITS, listPresets } from '../db';
import type { Preset } from '../db/types';
import type { MomentMeal } from '../checkin/mealMoment';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { emitWaterChanged } from '../lib/waterEvents';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { FacesRow, faceToScore } from './ui/FacesRow';
import { TextField } from './ui/TextField';
import { useTheme } from '../theme';

type Water = 'none' | 'half' | 'glass';
type Props = { meal: MomentMeal | null; userId: string; onClose: (skip: boolean) => void; onLogged: (r: LoggedResult) => void };

/** Meal moment: what you ate, how full, water with the meal. Done or Skip. Never blocks Home. */
export function MealCheckInSheet({ meal, userId, onClose, onLogged }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const [text, setText] = useState('');
  const [face, setFace] = useState<number | null>(null);
  const [water, setWater] = useState<Water>('none');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!meal) return;
    let active = true;
    void getDb().then((db) => listPresets(db, userId, 'food', meal)).then((rows) => { if (active) setPresets(rows); });
    return () => { active = false; };
  }, [meal, userId]);

  const finish = (skip: boolean) => { setText(''); setFace(null); setWater('none'); setError(undefined); onClose(skip); };

  async function done() {
    if (!meal || busy) return;
    if (!text.trim()) { setError(t('meal.needFood')); return; }
    setBusy(true);
    try {
      const db = await getDb();
      await addFood(db, userId, { meal, text, fullness: face === null ? null : faceToScore(face) });
      emitWaterChanged();
      if (water !== 'none') {
        const glass = (await getWaterUnits(db, userId)).glass;
        onLogged(await logWater(userId, water === 'glass' ? glass : Math.max(50, Math.round(glass / 2 / 50) * 50)));
      }
      finish(false);
    } catch {
      setError(t('food.empty'));
    } finally {
      setBusy(false);
    }
  }

  const faces: [string, string, string, string, string] = [t('meal.f0'), t('meal.f1'), t('meal.f2'), t('meal.f3'), t('meal.f4')];
  return (
    <BottomSheet visible={meal !== null} onClose={() => finish(false)} accessibilityLabel={meal ? t(`meal.title.${meal}`) : ''}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700' }}>{meal ? t(`meal.title.${meal}`) : ''}</Text>
      <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('meal.what')}</Text>
      {presets.length > 0 ? <View style={styles.chips}>{presets.map((p) => <Chip key={p.id} label={p.text} selected={text === p.text} onPress={() => { setText(p.text); setError(undefined); }} />)}</View> : null}
      <View style={styles.field}><TextField label={t('food.what')} value={text} onChangeText={(v) => { setText(v); setError(undefined); }} maxLength={LIMITS.food + 1} error={error} /></View>
      <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('meal.full')}</Text>
      <FacesRow value={face} onChange={setFace} labels={faces} />
      <Text style={[styles.label, { color: colors.muted, fontSize: font('caption') }]}>{t('meal.water')}</Text>
      <View style={styles.chips}>{(['none', 'half', 'glass'] as Water[]).map((w) => <Chip key={w} label={t(`meal.${w}`)} selected={water === w} onPress={() => setWater(w)} />)}</View>
      <Button label={t('meal.done')} onPress={() => void done()} loading={busy} style={styles.done} />
      <Button variant="text" label={t('meal.skip')} onPress={() => finish(true)} />
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ label: { marginTop: 14, marginBottom: 8 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, field: { marginTop: 8 }, done: { marginTop: 18 } });
