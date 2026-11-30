import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb, getWaterUnits } from '../db';
import { useTheme } from '../theme';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { DEFAULT_UNITS, formatTime, parseCustomAmount, resolveTodayTime, singleFlight, type InputError, type UnitName, type WaterUnits } from '../lib/water';
import { inputErrorText } from './inputError';

type Props = {
  visible: boolean;
  userId: string;
  onClose: () => void;
  onLogged: (result: LoggedResult) => void;
};

const QUICK: UnitName[] = ['glass', 'cup', 'katori'];

export function AddSheet({ visible, userId, onClose, onLogged }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [custom, setCustom] = useState('');
  const [customError, setCustomError] = useState<InputError | null>(null);
  const [timeOpen, setTimeOpen] = useState(false);
  const [timeText, setTimeText] = useState('');
  const [chosenTime, setChosenTime] = useState<Date | null>(null);
  const [timeError, setTimeError] = useState<InputError | null>(null);
  const [saveError, setSaveError] = useState(false);

  // Each time the sheet opens: clear old input and load the saved sizes.
  function resetOnOpen() {
    setCustom('');
    setCustomError(null);
    setTimeOpen(false);
    setTimeText('');
    setChosenTime(null);
    setTimeError(null);
    setSaveError(false);
    void getDb().then((db) => getWaterUnits(db, userId)).then(setUnits);
  }

  const submit = useMemo(
    () =>
      singleFlight(async (ml: number, when: Date | null) => {
        try {
          const result = await logWater(userId, ml, when ?? undefined);
          onLogged(result);
          onClose();
        } catch {
          setSaveError(true);
        }
      }),
    [userId, onLogged, onClose],
  );

  /** Applies a typed time. Returns undefined if the time is not allowed (error shown), otherwise the time or null for now. */
  function pickWhen(): Date | null | undefined {
    if (!timeOpen) return chosenTime;
    const result = resolveTodayTime(timeText, new Date());
    if (!result.ok) {
      setTimeError(result.error);
      return undefined;
    }
    setTimeError(null);
    setChosenTime(result.value);
    setTimeOpen(false);
    return result.value;
  }

  function quick(ml: number) {
    const when = pickWhen();
    if (when === undefined) return;
    void submit(ml, when);
  }

  function addCustom() {
    const parsed = parseCustomAmount(custom);
    if (!parsed.ok) {
      setCustomError(parsed.error);
      return;
    }
    setCustomError(null);
    const when = pickWhen();
    if (when === undefined) return;
    void submit(parsed.value, when);
  }

  const timeLabel = chosenTime === null ? t('water.timeNow') : formatTime(chosenTime);

  return (
    <Modal transparent visible={visible} animationType="slide" onShow={resetOnOpen} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('water.cancel')} />
      <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radius.md, borderTopRightRadius: theme.radius.md, paddingBottom: insets.bottom + 16 }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>
            {t('water.addTitle')}
          </Text>

          <View style={styles.quickRow}>
            {QUICK.map((name) => (
              <Pressable
                key={name}
                onPress={() => quick(units[name])}
                accessibilityRole="button"
                accessibilityLabel={t('water.quickLabel', { name: t(`water.units.${name}`), ml: units[name] })}
                style={[styles.quick, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.md }]}
              >
                <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t(`water.units.${name}`)}</Text>
                <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('caption') }}>{t('water.quickMl', { ml: units[name] })}</Text>
                <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('caption') }}>{t('water.approx')}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.block}>
            <Text style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '600' }}>{t('water.customTitle')}</Text>
            <TextInput
              value={custom}
              onChangeText={(text) => {
                setCustom(text);
                setCustomError(null);
              }}
              keyboardType="number-pad"
              accessibilityLabel={t('water.customLabel')}
              placeholder={t('water.customPlaceholder')}
              placeholderTextColor={theme.colors.muted}
              style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, fontSize: theme.font('body'), borderRadius: theme.radius.sm }]}
            />
            <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('water.customHelp')}</Text>
            {customError ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('caption') }}>{inputErrorText(t, customError)}</Text> : null}
            <Pressable onPress={addCustom} accessibilityRole="button" style={[styles.button, { borderColor: theme.colors.primary }]}>
              <Text style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '600' }}>{t('water.customAdd')}</Text>
            </Pressable>
          </View>

          <View style={styles.block}>
            <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.timeRow', { time: timeLabel })}</Text>
            {timeOpen ? (
              <>
                <TextInput
                  value={timeText}
                  onChangeText={(text) => {
                    setTimeText(text);
                    setTimeError(null);
                  }}
                  keyboardType="numbers-and-punctuation"
                  accessibilityLabel={t('water.timeEntry')}
                  placeholder="08:30"
                  placeholderTextColor={theme.colors.muted}
                  style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, fontSize: theme.font('body'), borderRadius: theme.radius.sm }]}
                />
                {timeError ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('caption') }}>{inputErrorText(t, timeError)}</Text> : null}
                <Pressable onPress={() => { pickWhen(); }} accessibilityRole="button" style={[styles.button, { borderColor: theme.colors.primary }]}>
                  <Text style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '600' }}>{t('water.timeSet')}</Text>
                </Pressable>
              </>
            ) : null}
            <Pressable
              onPress={() => {
                if (timeOpen) {
                  setTimeOpen(false);
                  setChosenTime(null);
                  setTimeError(null);
                } else {
                  setTimeOpen(true);
                }
              }}
              accessibilityRole="button"
              style={styles.linkButton}
            >
              <Text style={{ color: theme.colors.primary, fontSize: theme.font('body'), fontWeight: '600' }}>
                {timeOpen ? t('water.timeUseNow') : t('water.timeChange')}
              </Text>
            </Pressable>
          </View>

          {saveError ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{t('water.saveFailed')}</Text> : null}

          <Pressable onPress={onClose} accessibilityRole="button" style={[styles.button, { borderColor: theme.colors.border }]}>
            <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t('water.cancel')}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#00000066' },
  sheet: { maxHeight: '90%', borderTopWidth: 0 },
  content: { gap: 16, padding: 24 },
  quickRow: { flexDirection: 'row', gap: 8 },
  quick: { flex: 1, minHeight: 88, alignItems: 'center', justifyContent: 'center', padding: 8, gap: 2 },
  block: { gap: 8 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 12 },
  button: { minHeight: 48, borderWidth: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  linkButton: { minHeight: 44, justifyContent: 'center' },
});
