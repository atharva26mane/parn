// A sheet with one or two rows of choices (Language). Theme has its own sheet (ThemeSheet) and text size changes on
// a tap of its row, as in Daily Log Next. Each choice applies at once; the sheet stays open so the change can be seen.
import { StyleSheet, View } from 'react-native';
import { BottomSheet, KitText, SegmentedControl } from '../components/kit';

export type ChoiceGroup = { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; testID?: string };

export function ChoiceSheet({ visible, title, groups, note, onClose, testID }: { visible: boolean; title: string; groups: ChoiceGroup[]; note?: string; onClose: () => void; testID?: string }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} testID={testID}>
      <View style={styles.body}>
        {groups.map((g) => (
          <View key={g.label} style={styles.group}>
            {groups.length > 1 ? <KitText size="label" role="bodyBold" tone="text2">{g.label}</KitText> : null}
            <SegmentedControl label={g.label} options={g.options} value={g.value} onChange={g.onChange} testID={g.testID} />
          </View>
        ))}
        {note ? <KitText size="label" tone="text2">{note}</KitText> : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ body: { gap: 16, paddingBottom: 8 }, group: { gap: 8 } });
