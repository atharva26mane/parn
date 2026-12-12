import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/core';
import { TOUCH } from '../../theme/tokens';
import { CaretRight, type Icon } from './icons';
import { KitText } from './KitText';
import { Switch } from './Switch';
import { Tappable } from './Tappable';

type Props = { title: string; description?: string; value?: string; icon?: Icon; danger?: boolean; testID?: string } & (
  | { kind?: 'link'; onPress: () => void }
  | { kind: 'switch'; checked: boolean; onChange: (v: boolean) => void }
  | { kind: 'custom'; right: ReactNode; onPress?: () => void }
);

/** One row in Settings: a title, an optional line under it, and a value, a switch or an arrow on the right. */
export function SettingsRow(props: Props) {
  const { colors } = useTheme();
  const { title, description, value, icon: IconC, danger, testID } = props;
  const left = (
    <View style={styles.left}>
      {IconC ? <IconC size={22} color={danger ? colors.danger : colors.muted} /> : null}
      <View style={styles.text}>
        <KitText role="bodyMedium" tone={danger ? 'danger' : 'text'}>{title}</KitText>
        {description ? <KitText size="caption" tone="muted">{description}</KitText> : null}
      </View>
    </View>
  );
  if (props.kind === 'switch') {
    return (
      <View testID={testID} style={styles.row}>
        {left}
        <Switch label={title} value={props.checked} onChange={props.onChange} />
      </View>
    );
  }
  const right = props.kind === 'custom' ? props.right : (
    <View style={styles.right}>
      {value ? <KitText size="label" tone="muted">{value}</KitText> : null}
      <CaretRight size={18} color={colors.muted} />
    </View>
  );
  const onPress = props.kind === 'custom' ? props.onPress : props.onPress;
  if (!onPress) return <View testID={testID} style={styles.row}>{left}{right}</View>;
  return (
    <Tappable testID={testID} label={value ? `${title}, ${value}` : title} hint={description} onPress={onPress} pressScale={0.99} style={styles.row}>
      {left}
      {right}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: TOUCH + 8, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  left: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 4 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '45%' },
});
