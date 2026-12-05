import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getDb, getWaterUnits } from '../db';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { CUSTOM_MAX_ML, DEFAULT_UNITS, formatTime, resolveTodayTime, singleFlight, type InputError, type UnitName, type WaterUnits } from '../lib/water';
import { inputErrorText } from './inputError';
import { BottomSheet } from './ui/BottomSheet';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { useTheme } from '../theme';

type Props = { visible: boolean; userId: string; onClose: () => void; onLogged: (result: LoggedResult) => void };
const STEP = 50;
const MIN = 50;
const UNIT_NAMES: UnitName[] = ['glass', 'cup', 'katori'];

/** Add water: one amount, - and + in 50 ml steps, chips for your saved sizes, a time row, one Add button. */
export function AddWaterSheet({ visible, userId, onClose, onLogged }: Props) {
  const { t } = useTranslation();
  const { colors, radius, font } = useTheme();
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [ml, setMl] = useState<number>(DEFAULT_UNITS.glass);
  const [timeOpen, setTimeOpen] = useState(false);
  const [timeText, setTimeText] = useState('');
  const [timeError, setTimeError] = useState<InputError | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void getDb().then((db) => getWaterUnits(db, userId)).then((u) => { if (active) { setUnits(u); setMl(u.glass); } });
    return () => { active = false; };
  }, [visible, userId]);

  const close = () => { setTimeOpen(false); setTimeText(''); setTimeError(null); setSaveError(false); onClose(); };
  const percent = Math.max(0, Math.min(100, Math.round((ml / 1000) * 100)));

  const submit = useMemo(() => singleFlight(async (amount: number, when: Date | undefined) => {
    setBusy(true);
    try {
      onLogged(await logWater(userId, amount, when));
      close();
    } catch {
      setSaveError(true);
    } finally {
      setBusy(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [userId, onLogged, onClose]);

  function add() {
    let when: Date | undefined;
    if (timeOpen && timeText.trim()) {
      const result = resolveTodayTime(timeText, new Date());
      if (!result.ok) { setTimeError(result.error); return; }
      when = result.value;
    }
    void submit(ml, when);
  }

  return (
    <BottomSheet visible={visible} onClose={close} accessibilityLabel={t('water.sheet.title')}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700' }}>{t('water.sheet.title')}</Text>
      <View style={styles.center}>
        <View accessible accessibilityRole="image" accessibilityLabel={t('water.sheet.glassLabel', { percent })} style={[styles.glass, { borderColor: colors.primary, borderRadius: radius.md }]}>
          <View style={{ height: `${percent}%`, backgroundColor: colors.primarySoft, borderTopWidth: 3, borderTopColor: colors.primary }} />
        </View>
        <View style={styles.stepper}>
          <Button variant="secondary" label="−" accessibilityLabel={t('water.sheet.less')} onPress={() => setMl((v) => Math.max(MIN, v - STEP))} disabled={ml <= MIN} style={styles.step} />
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontSize: 40, fontWeight: '700', minWidth: 130, textAlign: 'center' }}>{t('water.sheet.amount', { ml })}</Text>
          <Button variant="secondary" label="+" accessibilityLabel={t('water.sheet.more')} onPress={() => setMl((v) => Math.min(CUSTOM_MAX_ML, v + STEP))} disabled={ml >= CUSTOM_MAX_ML} style={styles.step} />
        </View>
      </View>
      <View style={styles.chips}>
        {UNIT_NAMES.map((name) => <Chip key={name} label={`${t(`water.units.${name}`)} ${units[name]}`} accessibilityLabel={t('water.quickLabel', { name: t(`water.units.${name}`), ml: units[name] })} selected={ml === units[name]} onPress={() => setMl(units[name])} />)}
      </View>
      <View style={styles.timeRow}>
        <Text style={{ color: colors.text, fontSize: font('body'), flex: 1 }}>{t('water.timeRow', { time: timeOpen && timeText.trim() ? timeText : t('water.timeNow') })}</Text>
        <Button variant="text" label={timeOpen ? t('water.timeUseNow') : t('water.timeChange')} onPress={() => { setTimeOpen((v) => !v); setTimeText(''); setTimeError(null); }} />
      </View>
      {timeOpen ? (
        <>
          <TextInput value={timeText} onChangeText={(v) => { setTimeText(v); setTimeError(null); }} keyboardType="numbers-and-punctuation" accessibilityLabel={t('water.timeEntry')} placeholder={formatTime(new Date())} placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface, fontSize: font('body') }]} />
          {timeError ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error, fontSize: font('caption') }}>{inputErrorText(t, timeError)}</Text> : null}
        </>
      ) : null}
      {saveError ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error, fontSize: font('body') }}>{t('water.saveFailed')}</Text> : null}
      <Button label={t('water.sheet.add')} accessibilityLabel={`${t('water.sheet.add')}, ${ml} ml`} onPress={add} loading={busy} style={styles.add} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 16, marginVertical: 16 },
  glass: { width: 96, height: 128, borderWidth: 3, justifyContent: 'flex-end', overflow: 'hidden' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  step: { minWidth: 64 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  timeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  input: { minHeight: 52, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16 },
  add: { marginTop: 12 },
});
