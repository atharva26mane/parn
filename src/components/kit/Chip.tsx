import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/core';
import { Check, type Icon } from './icons';
import { KitText } from './KitText';
import { Tappable } from './Tappable';

/** A small choice. A picked chip shows a check mark as well as a colour. */
export function Chip({ label, selected = false, onPress, icon: IconC, testID }: { label: string; selected?: boolean; onPress?: () => void; icon?: Icon; testID?: string }) {
  const { colors, radius } = useTheme();
  const tone = selected ? 'onAccent' : 'text';
  return (
    <Tappable testID={testID} label={label} role={onPress ? 'button' : 'text'} state={{ selected }} onPress={onPress} hapticKind={onPress ? 'tick' : 'none'} style={[styles.chip, { borderRadius: radius.pill, backgroundColor: selected ? colors.accent : colors.surfaceAlt }]}>
      <View style={styles.row}>
        {selected ? <Check size={16} weight="bold" color={colors.onAccent} /> : IconC ? <IconC size={16} color={colors.text} /> : null}
        <KitText size="label" role="bodyMedium" tone={tone}>{label}</KitText>
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
