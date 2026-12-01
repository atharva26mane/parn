import { useCallback, useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getDb } from '../db/expoDb';
import { LIMITS } from '../db/dailyLogs';
import { listPresets } from '../db/presets';
import type { Preset } from '../db/types';
import { PresetChips } from '../components/PresetChips';
import { SaveButton } from '../components/SaveButton';
import { ScreenFrame } from '../components/ScreenFrame';
import { TextField } from '../components/TextField';
import { logErrorText } from '../components/logError';
import { logSupplement, removeSavedPreset, type LoggedItem } from '../lib/dailyActions';
import { useTheme } from '../theme';

type Props = { userId: string; onBack: () => void; onClose: () => void; onSaved: (item: LoggedItem) => void };

export function SupplementScreen({ userId, onBack, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const loadPresets = useCallback(async () => setPresets(await listPresets(await getDb(), userId, 'supplement')), [userId]);
  useEffect(() => { void Promise.resolve().then(loadPresets).catch(() => setPresets([])); }, [loadPresets]);

  async function save(n: string, d: string) {
    if (busy.current) return;
    busy.current = true;
    try {
      const item = await logSupplement(userId, { name: n, dose: d });
      onSaved(item);
      onClose();
    } catch (e) {
      setError(logErrorText(t, e));
    } finally {
      busy.current = false;
    }
  }

  return (
    <ScreenFrame title={t('supplement.title')} onBack={onBack} onClose={onClose}>
      <PresetChips presets={presets} onUse={(p) => void save(p.text, p.dose ?? '')} onRemove={(p) => void removeSavedPreset(userId, p.id).then(loadPresets)} />
      <TextField label={t('supplement.nameLabel')} value={name} onChangeText={(v) => { setName(v); setError(null); }} max={LIMITS.supplementName} placeholder={t('supplement.namePlaceholder')} />
      <TextField label={t('supplement.doseLabel')} value={dose} onChangeText={(v) => { setDose(v); setError(null); }} max={LIMITS.dose} placeholder={t('supplement.dosePlaceholder')} />
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{error}</Text> : null}
      <SaveButton label={t('supplement.save')} onPress={() => void save(name, dose)} />
    </ScreenFrame>
  );
}
