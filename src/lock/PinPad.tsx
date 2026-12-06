import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PIN_LENGTH } from './pin';
import { useTheme } from '../theme';

type Props = { value: string; onChange: (next: string) => void };
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

/** 4 dots and a big number pad. Each key is at least 64dp. */
export function PinPad({ value, onChange }: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  return (
    <View style={styles.wrap}>
      <View accessible accessibilityLabel={t('lock.dots', { n: value.length })} accessibilityLiveRegion="polite" style={styles.dots}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => <View key={i} style={[styles.dot, { borderColor: colors.text, backgroundColor: i < value.length ? colors.text : 'transparent' }]} />)}
      </View>
      <View style={styles.pad}>
        {KEYS.map((k, i) => k === '' ? <View key={`spacer-${i}`} style={styles.key} /> : (
          <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === 'del' ? t('lock.delete') : t('lock.digit', { n: k })} onPress={() => onChange(k === 'del' ? value.slice(0, -1) : (value + k).slice(0, PIN_LENGTH))} style={({ pressed }) => [styles.key, { backgroundColor: pressed ? colors.primarySoft : colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontSize: font('title'), fontWeight: '600' }}>{k === 'del' ? '⌫' : k}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({ wrap: { alignItems: 'center', gap: 28 }, dots: { flexDirection: 'row', gap: 18 }, dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 }, pad: { width: 264, flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }, key: { width: 72, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1 } });
