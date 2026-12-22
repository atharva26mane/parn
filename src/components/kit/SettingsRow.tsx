import { Children, createContext, Fragment, isValidElement, useContext, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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
/** Daily Log Next's shorter Settings page (#settings-modal .r4-group): rows 48 tall instead of 56. */
const Dense = createContext(false);

export function SettingsRow(props: Props) {
  const { colors, radius } = useTheme();
  const dense = useContext(Dense);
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
      <View testID={testID} style={[styles.row, dense ? styles.dense : null]}>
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
  if (!onPress) return <View testID={testID} style={[styles.row, dense ? styles.dense : null]}>{left}{right}</View>;
  return (
    <Tappable testID={testID} label={value ? `${title}, ${value}` : title} hint={hint ?? description} onPress={onPress} hapticKind={danger ? 'warn' : 'tap'} pressScale={1} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.row, dense ? styles.dense : null]}>
      {left}
      {right}
    </Tappable>
  );
}

/** Where the thin line above a row starts: under the text when the row has no round icon, else after the icon. */
function lineInset(row: ReactElement, fallback: 'icon' | 'text' | 'full'): number {
  if (row.type === SettingsRow) return (row.props as { icon?: unknown }).icon ? ICON_INSET : TEXT_INSET;
  if (row.type === SettingsText) return TEXT_INSET;
  return fallback === 'full' ? 0 : fallback === 'text' ? TEXT_INSET : ICON_INSET;
}

/** Plain KitText put straight in a card with no style of its own (one with a style is taken as already padded). */
function bareText(row: ReactElement): boolean {
  return row.type === KitText && !(row.props as { style?: unknown }).style;
}

/**
 * Daily Log's .ds-group: a small title over one card holding rows, with a thin line between rows (not under the icon).
 * Children should be SettingsRow, SettingsNote or SettingsText. Plain KitText put straight in the card is wrapped in
 * SettingsText's padding (unless it brings its own style), so it never touches or is clipped by the card's round edge.
 * `dense` is Daily Log Next's shorter Settings page (groups 12 apart, title 4 above the card, rows 48 tall).
 * `lineInset` sets where lines start above your own (non-kit) rows: after an icon (default), under the text, or
 * across the whole card ('full', for a block such as Daily Log Next's open fold).
 * `style` changes the outer box, for example `{ marginBottom: 0 }` inside a sheet that spaces its parts with a gap.
 */
export function SettingsGroup({ title, children, testID, dense, lineInset: fallback = 'icon', style }: { title?: string; children: ReactNode; testID?: string; dense?: boolean; lineInset?: 'icon' | 'text' | 'full'; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View testID={testID} style={[styles.group, dense ? styles.groupDense : null, style]}>
      {title ? <KitText size="label" role="bodyBold" tone="text2" header style={[styles.groupTitle, dense ? styles.groupTitleDense : null]}>{title}</KitText> : null}
      <View style={[styles.groupBody, { backgroundColor: colors.surface, borderRadius: radius.card }, theme.shadow(1)]}>
        <Dense.Provider value={!!dense}>
          {rows.map((row, i) => (
            <Fragment key={row.key ?? i}>
              {i > 0 && row.type !== SettingsNote ? <View style={[styles.line, { backgroundColor: colors.line, marginLeft: lineInset(row, fallback) }]} /> : null}
              {bareText(row) ? <SettingsText>{row}</SettingsText> : row}
            </Fragment>
          ))}
        </Dense.Provider>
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

/**
 * Words or any small block inside a settings card, with a row's padding (16 at the sides, 12 above and below) and
 * at least a row's height, for example the empty line of a list ("Nothing yet...") or a label over a choice.
 * Pass `text` for a plain grey line, or children for your own parts.
 */
export function SettingsText({ text, children, testID }: { text?: string; children?: ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={styles.text_}>
      {text !== undefined ? <KitText size="label" tone="text2">{text}</KitText> : children}
    </View>
  );
}

const ICON_INSET = 16 + size.setIcon + 12;
const TEXT_INSET = 16;

const styles = StyleSheet.create({
  note: { paddingHorizontal: 16, paddingBottom: 12, marginTop: -4 },
  row: { minHeight: size.rowMin, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16 },
  dense: { minHeight: 48 },
  text_: { minHeight: 48, justifyContent: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  icon: { width: size.setIcon, height: size.setIcon, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 0 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '45%' },
  group: { marginBottom: 24 },
  groupDense: { marginBottom: 12 },
  groupTitle: { marginHorizontal: 16, marginBottom: 8 },
  groupTitleDense: { marginBottom: 4 },
  groupBody: { overflow: 'hidden' },
  line: { height: size.line },
});
