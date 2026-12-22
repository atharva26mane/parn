// Daily Log Next's caffeine row (features/track/QuickTrack CafRow): the + sheet's Caffeine tile opens chai, coffee, tea
// and cola right under the tiles. A tap logs a normal food line ("Chai") now, and past the cutoff (4 PM unless changed)
// the note says it may make sleep a little harder. Parn keeps the cutoff chips under the drinks (DLN has them in Settings).
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, Glyph, KitText, Tappable } from '../components/kit';
import { getDb } from '../db';
import { haptic } from '../lib/haptics';
import { mealFor, type SaveOp } from '../home/cardSave';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { clock as clock12 } from './text';
import { CAF_DRINKS, CUTOFF_CHOICES, getCafCutoff, pastCutoff, setCafCutoff } from './trackLogic';

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
/** DLN .tk-caf-btn: 64 tall. */
const DRINK_MIN = 64;

type Props = { userId: string; onSave: (op: SaveOp, note?: string) => void };

export function CafRow({ userId, onSave }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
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

  return (
    <View style={styles.wrap} testID="caf-panel">
      <KitText size="label" role="bodyBold" tone="text2" header>{t('track.caf.title')}</KitText>
      <View style={styles.drinks}>
        {CAF_DRINKS.map((d) => {
          const name = t(`track.caf.drink.${d.id}`);
          return (
            <Tappable key={d.id} label={t('add.caf.log', { name })} hapticKind="success" onPress={() => log(d.label)} testID={`tile-caf-${d.id}`} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.drink, { backgroundColor: colors.surface, borderRadius: radius.tile }, theme.shadow(1)]}>
              <Glyph name={d.id === 'cola' ? 'drop' : 'coffee'} size={size.iconMd} color={colors.catFood} />
              <KitText size="label" role="bodySemi" align="center">{name}</KitText>
            </Tappable>
          );
        })}
      </View>
      <View style={styles.field}>
        <KitText size="caption" role="bodySemi" tone="text2">{t('track.caf.cutoff')}</KitText>
        <View style={styles.chips}>
          {CUTOFF_CHOICES.map((c) => <Chip key={c} label={clock12(c)} selected={cutoff === c} onPress={() => void pick(c)} testID={`caf-cut-${c}`} />)}
        </View>
        <KitText size="caption" tone="text2">{t('track.caf.cutoffNote', { time: clock12(cutoff) })}</KitText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  drinks: { flexDirection: 'row', gap: 8 },
  drink: { flex: 1, minHeight: DRINK_MIN, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 8 },
  field: { gap: 8, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
