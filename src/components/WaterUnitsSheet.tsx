import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getDb, getWaterUnits, saveWaterUnits } from '../db';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { emitWaterChanged } from '../lib/waterEvents';
import { parseUnits, type UnitName, type WaterUnits } from '../lib/water';
import { BottomSheet, Button, Glyph, Icons, KitText, SettingsGroup, SettingsRow } from './kit';
import type { Icon, IconProps } from './kit/icons';
import { inputErrorText } from './inputError';

const NAMES: UnitName[] = ['glass', 'cup', 'katori'];

function CoffeeIcon(p: IconProps) {
  return <Glyph name="coffee" {...p} />;
}

/** Daily Log Next's Water sizes rows: glass with a drop, cup with a coffee cup, katori with a bowl, all in the water colour. */
const ICONS: Record<UnitName, Icon> = { glass: Icons.Drop, cup: CoffeeIcon, katori: Icons.Bowl };

/**
 * Daily Log Next's Water sizes sheet (.r5-sheet): a short note, one settings card with a row per size and a small
 * number box on the right of each row (.r4-input), then one Save button. Close with the sheet's own close button.
 */
export function WaterUnitsSheet({ visible, userId, onClose, onSaved }: { visible: boolean; userId: string; onClose: () => void; onSaved: (units: WaterUnits) => void }) {
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<UnitName, string>>({ glass: '', cup: '', katori: '' });
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    void getDb()
      .then((db) => getWaterUnits(db, userId))
      .then((u) => {
        if (!live) return;
        setValues({ glass: String(u.glass), cup: String(u.cup), katori: String(u.katori) });
        setError(false);
      });
    return () => {
      live = false;
    };
  }, [visible, userId]);

  async function save() {
    const parsed = parseUnits(values);
    if (!parsed.ok) {
      setError(true);
      AccessibilityInfo.announceForAccessibility(inputErrorText(t, 'units'));
      return;
    }
    const db = await getDb();
    await saveWaterUnits(db, userId, parsed.value);
    emitWaterChanged();
    onSaved(parsed.value);
    onClose();
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('water.unitsTitle')} testID="water-units-sheet">
      <KitText size="label" tone="text2">{t('water.unitsHelp')}</KitText>
      <SettingsGroup style={styles.flush}>
        {NAMES.map((name) => {
          const unit = t(`water.units.${name}`);
          return (
            <SettingsRow
              key={name}
              kind="custom"
              title={`${unit} (${t('water.approx')})`}
              icon={ICONS[name]}
              iconColor="water"
              right={
                <UnitInput
                  label={t('water.unitMlLabel', { name: unit })}
                  value={values[name]}
                  invalid={error}
                  testID={`water-units-${name}`}
                  onChangeText={(v) => {
                    setValues((prev) => ({ ...prev, [name]: v }));
                    setError(false);
                  }}
                />
              }
            />
          );
        })}
      </SettingsGroup>
      {error ? (
        <View accessibilityLiveRegion="polite">
          <KitText size="label" role="bodySemi" tone="bad">{inputErrorText(t, 'units')}</KitText>
        </View>
      ) : null}
      <Button label={t('water.save')} variant="primary" full onPress={() => void save()} testID="water-units-save" />
    </BottomSheet>
  );
}

/**
 * The kit's InlineField look (.r4-input) with a number pad, since InlineField takes no keyboard type.
 * A wrong value is also said in words under the card, not only by the red edge.
 */
function UnitInput({ label, value, invalid, onChangeText, testID }: { label: string; value: string; invalid: boolean; onChangeText: (v: string) => void; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const [focused, setFocused] = useState(false);
  const borderColor = invalid ? colors.bad : focused ? colors.accent : 'transparent';
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      keyboardType="number-pad"
      returnKeyType="done"
      maxLength={4}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[theme.text('body'), styles.box, { color: colors.text, backgroundColor: focused ? colors.surface : colors.surface2, borderColor, borderRadius: radius.input, minHeight: size.control }]}
    />
  );
}

const styles = StyleSheet.create({
  flush: { marginBottom: 0 },
  // InlineField's width (45% of the row), as Daily Log Next's .r4-input in this sheet.
  box: { width: '45%', borderWidth: 1, paddingHorizontal: 16, paddingVertical: 8, textAlign: 'right' },
});
