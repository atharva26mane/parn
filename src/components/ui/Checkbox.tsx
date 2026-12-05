import { View } from 'react-native';
import { Icon } from '../../icons';
import { useTheme } from '../../theme';

/** Rounded square checkbox: empty outline, or filled with a tick. Decorative; the row holds the label and state. */
export function Checkbox({ checked }: { checked: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: checked ? colors.primary : colors.muted, backgroundColor: checked ? colors.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {checked ? <Icon name="check" size={16} color={colors.onPrimary} /> : null}
    </View>
  );
}
