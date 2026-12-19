// Daily Log Next's caffeine tiles: chai, coffee, tea and cola. A tap logs a normal food line ("Chai") now, and past the
// cutoff (4 PM unless changed) the note says it may make sleep a little harder. The cutoff chips change it.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, Icons, KitText, TileGrid, type Tile } from '../components/kit';
import { getDb } from '../db';
import { haptic } from '../lib/haptics';
import { mealFor, type SaveOp } from '../home/cardSave';
import { clock as clock12 } from './text';
import { CAF_DRINKS, CUTOFF_CHOICES, getCafCutoff, pastCutoff, setCafCutoff } from './trackLogic';

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

type Props = { userId: string; onSave: (op: SaveOp, note?: string) => void };

export function CafPanel({ userId, onSave }: Props) {
  const { t } = useTranslation();
  const [cutoff, setCutoff] = useState('16:00');

  useEffect(() => {
    let live = true;
    void getDb().then((db) => getCafCutoff(db, userId)).then((c) => { if (live) setCutoff(c); }).catch(() => undefined);
    return () => { live = false; };
  }, [userId]);

  const log = (label: string) => {
    const now = new Date();
    const late = pastCutoff(hhmm(now), cutoff);
    onSave({ table: 'food', meal: mealFor(label, now), text: label, at: null }, late ? t('track.caf.late', { time: clock12(cutoff) }) : undefined);
  };
  const pick = async (v: string) => {
    haptic.tick();
    setCutoff(v);
    await setCafCutoff(await getDb(), userId, v);
  };

  const tiles: Tile[] = CAF_DRINKS.map((d) => ({ key: `caf-${d.id}`, label: t(`track.caf.drink.${d.id}`), icon: Icons.Flame, color: 'catFood', onPress: () => log(d.label) }));
  return (
    <View style={styles.wrap} testID="caf-panel">
      <TileGrid tiles={tiles} />
      <View style={styles.field}>
        <KitText size="label" role="bodySemi" tone="text2">{t('track.caf.cutoff')}</KitText>
        <View style={styles.chips}>
          {CUTOFF_CHOICES.map((c) => <Chip key={c} label={clock12(c)} selected={cutoff === c} onPress={() => void pick(c)} testID={`caf-cut-${c}`} />)}
        </View>
        <KitText size="caption" tone="text3">{t('track.caf.cutoffNote', { time: clock12(cutoff) })}</KitText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  field: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
