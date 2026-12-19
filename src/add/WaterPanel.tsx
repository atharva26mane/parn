import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getDb, getWaterUnits } from '../db';
import { Alert, Button, Chip, Icons, KitText, TextField } from '../components/kit';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { DEFAULT_UNITS, parseCustomAmount, singleFlight, type UnitName, type WaterUnits } from '../lib/water';
import { inputErrorText } from '../components/inputError';
import { useTimeRow } from './TimeRow';

const QUICK: UnitName[] = ['glass', 'cup', 'katori'];

/** The old water sheet, on the kit: quick sizes, a custom amount and a time. Undo comes from the app's water toast. */
export function WaterPanel({ userId, onLogged, onDone }: { userId: string; onLogged: (r: LoggedResult) => void; onDone: () => void }) {
  const { t } = useTranslation();
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [custom, setCustom] = useState('');
  const [customError, setCustomError] = useState<string | undefined>();
  const [saveError, setSaveError] = useState(false);
  const time = useTimeRow();

  useEffect(() => {
    let live = true;
    void getDb().then((db) => getWaterUnits(db, userId)).then((u) => { if (live) setUnits(u); });
    return () => { live = false; };
  }, [userId]);

  const submit = useMemo(() => singleFlight(async (ml: number, when: Date | null) => {
    try {
      onLogged(await logWater(userId, ml, when ?? undefined, { quick: true }));
      onDone();
    } catch {
      setSaveError(true);
    }
  }), [onDone, onLogged, userId]);

  const add = (ml: number) => {
    const when = time.read();
    if (when !== undefined) void submit(ml, when);
  };
  const addCustom = () => {
    const parsed = parseCustomAmount(custom);
    if (!parsed.ok) { setCustomError(inputErrorText(t, parsed.error)); return; }
    add(parsed.value);
  };

  return (
    <View style={styles.wrap}>
      <KitText size="subhead" role="bodySemi">{t('add.water.quick')}</KitText>
      <View style={styles.chips}>
        {QUICK.map((name) => (
          <Chip key={name} variant="amount" icon={Icons.Drop} testID={`water-quick-${name}`} label={t('add.water.quickChip', { name: t(`water.units.${name}`), ml: units[name] })} onPress={() => add(units[name])} />
        ))}
      </View>
      <TextField label={t('water.customLabel')} value={custom} onChangeText={(v) => { setCustom(v); setCustomError(undefined); }} placeholder={t('water.customPlaceholder')} help={t('water.customHelp')} error={customError} keyboardType="number-pad" testID="water-custom" />
      {time.node}
      {saveError ? <Alert tone="warn" title={t('water.saveFailed')} /> : null}
      <Button full label={t('water.customAdd')} icon={Icons.Plus} onPress={addCustom} testID="water-custom-add" />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 16 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
