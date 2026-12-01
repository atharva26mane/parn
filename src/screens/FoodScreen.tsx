import { useCallback, useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getDb } from '../db/expoDb';
import { LIMITS, MEALS } from '../db/dailyLogs';
import { listPresets } from '../db/presets';
import type { Meal, Preset } from '../db/types';
import { ChoiceButton } from '../components/ChoiceButton';
import { PresetChips } from '../components/PresetChips';
import { SaveButton } from '../components/SaveButton';
import { ScreenFrame } from '../components/ScreenFrame';
import { TextField } from '../components/TextField';
import { logErrorText } from '../components/logError';
import { logFood, removeSavedPreset, type LoggedItem } from '../lib/dailyActions';
import { defaultMeal } from '../lib/meals';
import { useTheme } from '../theme';

type Props = { userId: string; onBack: () => void; onClose: () => void; onSaved: (item: LoggedItem) => void };

export function FoodScreen({ userId, onBack, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [meal, setMeal] = useState<Meal>(() => defaultMeal(new Date()));
  const [late, setLate] = useState(false);
  const [text, setText] = useState('');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const loadPresets = useCallback(async () => setPresets(await listPresets(await getDb(), userId, 'food', meal)), [userId, meal]);
  useEffect(() => { void Promise.resolve().then(loadPresets).catch(() => setPresets([])); }, [loadPresets]);

  async function save(value: string) {
    if (busy.current) return;
    busy.current = true;
    try {
      const item = await logFood(userId, { meal, late, text: value });
      onSaved(item);
      onClose();
    } catch (e) {
      setError(logErrorText(t, e));
    } finally {
      busy.current = false;
    }
  }

  return (
    <ScreenFrame title={t('food.title')} onBack={onBack} onClose={onClose}>
      <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '600' }}>{t('food.mealLabel')}</Text>
      {MEALS.map((m) => <ChoiceButton key={m} label={t(`food.meals.${m}`)} selected={meal === m} onPress={() => setMeal(m)} />)}
      <ChoiceButton label={t('food.late')} a11yLabel={t('food.lateLabel', { meal: t(`food.meals.${meal}`) })} selected={late} onPress={() => setLate((v) => !v)} />
      <PresetChips presets={presets} onUse={(p) => void save(p.text)} onRemove={(p) => void removeSavedPreset(userId, p.id).then(loadPresets)} />
      <TextField label={t('food.textLabel')} value={text} onChangeText={(v) => { setText(v); setError(null); }} max={LIMITS.food} placeholder={t('food.placeholder')} multiline />
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{error}</Text> : null}
      <SaveButton label={t('food.save')} onPress={() => void save(text)} />
    </ScreenFrame>
  );
}
