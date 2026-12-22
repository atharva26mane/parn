// Daily Log Next's Weight sheet: this week's average, the change against last month, and two boxes (weight, and waist
// if you like). Saving adds a normal "weight" line ("Weight 72.5 kg, waist 82 cm"), so the trend reads it.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, KitText, TextField } from '../components/kit';
import { useTheme } from '../theme/core';
import { getDb } from '../db';
import { loadDiary } from '../db/diary';
import { dayKey } from '../lib/day';
import { haptic } from '../lib/haptics';
import { shiftKey } from '../logic/dates';
import type { SaveOp } from '../home/cardSave';
import type { AllData } from '../dln/storage/types';
import { num, weightStats, weightText } from '../dln/track/weight';
import { weightError } from './trackLogic';

const one = (v: number) => String(Math.round(v * 10) / 10);

/** Two soft boxes, this week's average and the change against last month (Daily Log Next's .tk-stats). */
export function WeightStats({ data, now }: { data: AllData; now: Date }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const box = [styles.stat, { backgroundColor: colors.accentSoft, borderRadius: radius.md }];
  const st = weightStats(data, now);
  if (isNaN(st.week) && isNaN(st.month)) return null;
  const d = Math.round(st.month * 10) / 10;
  return (
    <View style={styles.stats} testID="weight-stats">
      {!isNaN(st.week) ? (
        <View style={box}>
          <KitText size="subhead" role="bodyBold" tabular>{t('track.weight.kg', { kg: one(st.week) })}</KitText>
          <KitText size="caption" tone="text2">{t('track.weight.weekAvg')}</KitText>
        </View>
      ) : null}
      {!isNaN(st.month) ? (
        <View style={box}>
          <KitText size="subhead" role="bodyBold" tabular>{(d > 0 ? '+' : '') + t('track.weight.kg', { kg: one(d) })}</KitText>
          <KitText size="caption" tone="text2">
            {Math.abs(d) < 0.2 ? t('track.weight.same') : t(d < 0 ? 'track.weight.less' : 'track.weight.more', { kg: one(Math.abs(d)) })}
          </KitText>
        </View>
      ) : null}
    </View>
  );
}

type Props = {
  userId: string;
  busy?: boolean;
  onSave: (op: SaveOp) => void;
  /** Already-loaded days (Insights); otherwise the form loads the last 60 days for its numbers. */
  data?: AllData;
};

export function WeightForm({ userId, busy, onSave, data }: Props) {
  const { t } = useTranslation();
  const [kg, setKg] = useState('');
  const [waist, setWaist] = useState('');
  const [err, setErr] = useState<string | undefined>();
  const [own, setOwn] = useState<AllData>({});
  const now = new Date();

  useEffect(() => {
    if (data) return;
    let live = true;
    const today = dayKey(new Date());
    void getDb().then((db) => loadDiary(db, userId, shiftKey(today, -60), today)).then((d) => { if (live) setOwn(d); }).catch(() => undefined);
    return () => { live = false; };
  }, [data, userId]);

  const save = () => {
    if (busy) return;
    const e = weightError(kg, waist);
    if (e) { setErr(t(`track.weight.error.${e}`)); haptic.warn(); return; }
    const w = waist.trim() ? num(waist) : null;
    onSave({ table: 'entry', cat: 'weight', text: weightText(num(kg), w), at: null });
    setKg('');
    setWaist('');
  };

  return (
    <View style={styles.wrap} testID="weight-form">
      <WeightStats data={data ?? own} now={now} />
      <View style={styles.row}>
        <View style={styles.grow}>
          <TextField label={t('track.weight.kgLabel')} value={kg} onChangeText={(v) => { setKg(v); setErr(undefined); }} placeholder="72.5" keyboardType="decimal-pad" error={err} testID="weight-kg" />
        </View>
        <View style={styles.grow}>
          <TextField label={t('track.weight.waistLabel')} value={waist} onChangeText={(v) => { setWaist(v); setErr(undefined); }} placeholder="82" keyboardType="decimal-pad" testID="weight-waist" />
        </View>
      </View>
      <Button full label={t('track.weight.save')} onPress={save} loading={busy} testID="weight-save" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  stats: { flexDirection: 'row', gap: 8, marginVertical: 8 },
  stat: { flex: 1, gap: 4, padding: 12 },
  row: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
});
