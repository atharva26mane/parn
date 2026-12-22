// The rows of the Medicines and Habits sheets, as Daily Log Next's .tk-list: a flat list on the sheet (no card), a
// thin line between rows, a 32 px rounded icon box in the soft accent, the name over a small grey line, then the
// row's own end (a streak, Edit).
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { KitText } from '../components/kit';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';

/** The list: rows with a line between them. */
export function TrackList({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View testID={testID}>
      {rows.map((row, i) => (
        <Fragment key={row.key ?? i}>
          {i ? <View style={[styles.line, { backgroundColor: colors.line }]} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

/** Daily Log Next's .tk-ic: the icon in a 32 px box with the soft accent behind it. */
export function TrackIcon({ children }: { children: ReactNode }) {
  const { colors, radius } = useTheme();
  return <View style={[styles.icon, { backgroundColor: colors.accentSoft, borderRadius: radius.sm }]}>{children}</View>;
}

/** One row: what comes first (the icon or a tick), the name and its line, then the end. */
export function TrackRow({ lead, title, sub, done, end, testID }: { lead: ReactNode; title: string; sub: string; done?: boolean; end?: ReactNode; testID?: string }) {
  return (
    <View style={styles.row} testID={testID}>
      {lead}
      <View style={styles.main}>
        <KitText role="bodySemi" tone={done ? 'text2' : 'text'}>{title}</KitText>
        <KitText size="label" role="bodyMedium" tone="text2">{sub}</KitText>
      </View>
      {end}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { height: size.line },
  row: { minHeight: size.tap, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  icon: { width: size.setIcon, height: size.setIcon, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1 },
});
