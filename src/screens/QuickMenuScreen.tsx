import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getDb } from '../db/expoDb';
import { getWaterUnits } from '../db/water';
import { DEFAULT_UNITS, type UnitName, type WaterUnits } from '../lib/water';
import { logWater, type LoggedResult } from '../lib/waterActions';
import type { LoggedItem } from '../lib/dailyActions';
import { ScreenFrame } from '../components/ScreenFrame';
import { useTheme } from '../theme';
import { FoodScreen } from './FoodScreen';
import { NoteScreen } from './NoteScreen';
import { SupplementScreen } from './SupplementScreen';
import { TodoScreen } from './TodoScreen';

type Step = 'menu' | 'water' | 'food' | 'supplement' | 'note' | 'todo';
type Props = {
  visible: boolean;
  userId: string;
  onClose: () => void;
  onWaterLogged: (result: LoggedResult) => void;
  onSaved: (item: LoggedItem) => void;
  onCustomWater: () => void;
  /** Open straight on one logging screen (used by the Tasks add button and Home's empty cards). */
  start?: Exclude<Step, 'menu' | 'water'> | null;
};

// Plain symbols, written as escapes. Decorative: the text label carries the meaning.
const TILES: { step: Exclude<Step, 'menu'>; icon: string }[] = [
  { step: 'water', icon: '\u{1F4A7}' },
  { step: 'food', icon: '\u{1F37D}' },
  { step: 'supplement', icon: '\u{1F48A}' },
  { step: 'note', icon: '\u{1F4DD}' },
  { step: 'todo', icon: '\u2705' },
];
const UNITS: UnitName[] = ['glass', 'cup', 'katori'];

/** The full-screen menu behind the round + button. Back goes one step back; the X closes it. */
export function QuickMenuScreen({ visible, userId, onClose, onWaterLogged, onSaved, onCustomWater, start = null }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [step, setStep] = useState<Step>('menu');
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [waterError, setWaterError] = useState(false);
  const busy = useRef(false);

  // Each time the menu opens: start at the menu and load the saved water sizes.
  function resetOnOpen() {
    setStep(start ?? 'menu');
    setWaterError(false);
    void getDb().then((db) => getWaterUnits(db, userId)).then(setUnits).catch(() => undefined);
  }

  async function logUnit(name: UnitName) {
    if (busy.current) return;
    busy.current = true;
    try {
      onWaterLogged(await logWater(userId, units[name]));
      onClose();
    } catch {
      setWaterError(true);
    } finally {
      busy.current = false;
    }
  }

  const back = () => (start ? onClose() : setStep('menu'));
  const common = { userId, onBack: back, onClose, onSaved };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onShow={resetOnOpen} onRequestClose={() => (step === 'menu' ? onClose() : back())}>
      {step === 'menu' ? (
        <ScreenFrame title={t('quick.title')} onClose={onClose}>
          {TILES.map(({ step: s, icon }) => (
            <Pressable
              key={s}
              onPress={() => setStep(s)}
              accessibilityRole="button"
              accessibilityLabel={t('quick.tileLabel', { name: t(`quick.tiles.${s}`) })}
              style={[styles.tile, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.md }]}
            >
              <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: theme.font('heading') }}>{icon}</Text>
              <Text style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700', flex: 1 }}>{t(`quick.tiles.${s}`)}</Text>
            </Pressable>
          ))}
        </ScreenFrame>
      ) : null}
      {step === 'water' ? (
        <ScreenFrame title={t('quick.waterTitle')} onBack={back} onClose={onClose}>
          <Text style={{ color: theme.colors.muted, fontSize: theme.font('body') }}>{t('quick.waterHelp')}</Text>
          <View style={styles.units}>
            {UNITS.map((name) => (
              <Pressable
                key={name}
                onPress={() => void logUnit(name)}
                accessibilityRole="button"
                accessibilityLabel={t('water.quickLabel', { name: t(`water.units.${name}`), ml: units[name] })}
                style={[styles.unit, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.md }]}
              >
                <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t(`water.units.${name}`)}</Text>
                <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('caption') }}>{t('water.quickMl', { ml: units[name] })}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            onPress={() => { onClose(); onCustomWater(); }}
            accessibilityRole="button"
            accessibilityLabel={t('quick.custom')}
            style={[styles.custom, { borderColor: theme.colors.primary, borderRadius: theme.radius.pill }]}
          >
            <Text style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('quick.custom')}</Text>
          </Pressable>
          {waterError ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('water.saveFailed')}</Text> : null}
        </ScreenFrame>
      ) : null}
      {step === 'food' ? <FoodScreen {...common} /> : null}
      {step === 'supplement' ? <SupplementScreen {...common} /> : null}
      {step === 'note' ? <NoteScreen {...common} /> : null}
      {step === 'todo' ? <TodoScreen {...common} /> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  tile: { minHeight: 80, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingVertical: 12 },
  units: { flexDirection: 'row', gap: 8 },
  unit: { flex: 1, minHeight: 96, alignItems: 'center', justifyContent: 'center', padding: 8, gap: 2 },
  custom: { minHeight: 64, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});
