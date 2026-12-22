import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme, type Palette } from '../../theme/core';
import { size } from '../../theme/tokens';
import { CaretRight, type Icon } from './icons';
import { KitText } from './KitText';
import { Switch } from './Switch';
import { Tappable } from './Tappable';

type Props = { title: string; description?: string; value?: string; icon?: Icon; iconColor?: keyof Palette; danger?: boolean; /** Off for a row that acts in place, like sign out (Daily Log Next shows no arrow there). */ chevron?: boolean; /** Words for screen readers when the small line is hidden. */ hint?: string; testID?: string } & (
  | { kind?: 'link'; onPress: () => void }
  | { kind: 'switch'; checked: boolean; onChange: (v: boolean) => void }
  | { kind: 'custom'; right: ReactNode; onPress?: () => void }
);

/**
 * Daily Log's .ds-set-row: a round coloured icon (32), the title (semibold 16) with an optional small line,
 * and a value with an arrow, a switch, or anything on the right. At least 56 tall.
 * Put rows in a <SettingsGroup>, which draws the card and the thin lines between rows.
 */
export function SettingsRow(props: Props) {
  const { colors, radius } = useTheme();
  const { title, description, value, icon: IconC, iconColor = 'accent', danger, chevron = true, hint, testID } = props;
  const left = (
    <>
      {IconC ? (
        <View style={[styles.icon, { backgroundColor: danger ? colors.bad : colors[iconColor], borderRadius: radius.pill }]}>
          <IconC size={size.iconSm} color={colors.surface} weight="regular" />
        </View>
      ) : null}
      <View style={styles.text}>
        <KitText role="bodySemi" tone={danger ? 'bad' : 'text'}>{title}</KitText>
        {description ? <KitText size="caption" role="bodyMedium" tone="text3">{description}</KitText> : null}
      </View>
    </>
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
      {value ? <KitText size="label" tone={danger ? 'bad' : 'text2'}>{value}</KitText> : null}
      {chevron ? <CaretRight size={size.iconSm} color={colors.text3} /> : null}
    </View>
  );
  const onPress = props.onPress;
  if (!onPress) return <View testID={testID} style={styles.row}>{left}{right}</View>;
  return (
    <Tappable testID={testID} label={value ? `${title}, ${value}` : title} hint={hint ?? description} onPress={onPress} hapticKind={danger ? 'warn' : 'tap'} pressScale={1} pressedStyle={{ backgroundColor: colors.surface2 }} style={styles.row}>
      {left}
      {right}
    </Tappable>
  );
}

/** Daily Log's .ds-group: a small title over one card holding rows, with a thin line between rows (not under the icon). */
export function SettingsGroup({ title, children, testID }: { title?: string; children: ReactNode; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View testID={testID} style={styles.group}>
      {title ? <KitText size="label" role="bodyBold" tone="text2" header style={styles.groupTitle}>{title}</KitText> : null}
      <View style={[styles.groupBody, { backgroundColor: colors.surface, borderRadius: radius.card }, theme.shadow(1)]}>
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 && row.type !== SettingsNote ? <View style={[styles.line, { backgroundColor: colors.line }]} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

/** Daily Log Next's Note: a small grey line under the row it explains, inside the same card, with no line above it. */
export function SettingsNote({ text, testID }: { text: string; testID?: string }) {
  return (
    <View testID={testID} style={styles.note}>
      <KitText size="caption" tone="text3">{text}</KitText>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: 16, paddingBottom: 12, marginTop: -4 },
  row: { minHeight: size.rowMin, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16 },
  icon: { width: size.setIcon, height: size.setIcon, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 0 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '45%' },
  group: { marginBottom: 24 },
  groupTitle: { marginHorizontal: 16, marginBottom: 8 },
  groupBody: { overflow: 'hidden' },
  line: { height: size.line, marginLeft: 16 + size.setIcon + 12 },
});
