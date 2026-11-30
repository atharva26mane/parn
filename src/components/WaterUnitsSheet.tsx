import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb, getWaterUnits, saveWaterUnits } from '../db';
import { useTheme } from '../theme';
import { emitWaterChanged } from '../lib/waterEvents';
import { parseUnits, type UnitName, type WaterUnits } from '../lib/water';
import { inputErrorText } from './inputError';

const NAMES: UnitName[] = ['glass', 'cup', 'katori'];

export function WaterUnitsSheet({ visible, userId, onClose, onSaved }: { visible: boolean; userId: string; onClose: () => void; onSaved: (units: WaterUnits) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [values, setValues] = useState<Record<UnitName, string>>({ glass: '', cup: '', katori: '' });
  const [error, setError] = useState(false);

  function loadOnOpen() {
    setError(false);
    void getDb()
      .then((db) => getWaterUnits(db, userId))
      .then((u) => setValues({ glass: String(u.glass), cup: String(u.cup), katori: String(u.katori) }));
  }

  async function save() {
    const parsed = parseUnits(values);
    if (!parsed.ok) return setError(true);
    const db = await getDb();
    await saveWaterUnits(db, userId, parsed.value);
    emitWaterChanged();
    onSaved(parsed.value);
    onClose();
  }

  return (
    <Modal transparent visible={visible} animationType="slide" onShow={loadOnOpen} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('water.cancel')} />
      <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radius.md, borderTopRightRadius: theme.radius.md, paddingBottom: insets.bottom + 16 }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('title'), fontWeight: '700' }}>{t('water.unitsTitle')}</Text>
          <Text style={{ color: theme.colors.muted, fontSize: theme.font('caption') }}>{t('water.unitsHelp')}</Text>
          {NAMES.map((name) => (
            <View key={name} style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.text, fontSize: theme.font('body') }}>{t(`water.units.${name}`)} ({t('water.approx')})</Text>
              <TextInput
                value={values[name]}
                onChangeText={(v) => {
                  setValues((prev) => ({ ...prev, [name]: v }));
                  setError(false);
                }}
                keyboardType="number-pad"
                accessibilityLabel={t('water.unitMlLabel', { name: t(`water.units.${name}`) })}
                style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, fontSize: theme.font('body'), borderRadius: theme.radius.sm }]}
              />
            </View>
          ))}
          {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('caption') }}>{inputErrorText(t, 'units')}</Text> : null}
          <Pressable onPress={save} accessibilityRole="button" style={[styles.button, { backgroundColor: theme.colors.primary }]}>
            <Text style={{ color: theme.colors.onPrimary, fontSize: theme.font('body'), fontWeight: '700' }}>{t('water.save')}</Text>
          </Pressable>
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
  sheet: { maxHeight: '90%' },
  content: { gap: 12, padding: 24 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 12 },
  button: { minHeight: 48, borderWidth: 1, borderColor: 'transparent', borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});
