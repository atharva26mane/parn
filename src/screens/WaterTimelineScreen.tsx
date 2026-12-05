import { FlatList, Modal, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/ui/Button';
import { HeroRing } from '../components/ui/HeroRing';
import { buildTimeline, type TimelineRow } from '../lib/timeline';
import type { WaterLog } from '../db/types';
import type { Plan, ReasonCode } from '../plan';
import { useTheme } from '../theme';

type Props = { visible: boolean; onClose: () => void; logs: WaterLog[]; plan: Plan; reason: ReasonCode; totalMl: number; goalMl: number };

/** Opened by tapping the ring. Done, next and later sips in one list, with a one-line reason when the plan moved. */
export function WaterTimelineScreen({ visible, onClose, logs, plan, reason, totalMl, goalMl }: Props) {
  const { t } = useTranslation();
  const { colors, radius, font } = useTheme();
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  const rows = buildTimeline(logs, plan);
  const mark = (s: TimelineRow['status']) => (s === 'done' ? '✓' : s === 'next' ? '●' : '○');

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', flex: 1 }}>{t('water.timeline.title')}</Text>
          <Button variant="text" label={t('water.timeline.close')} onPress={onClose} />
        </View>
        <View style={styles.ring}>
          <HeroRing size={140} stroke={12} progress={goalMl > 0 ? totalMl / goalMl : 0} accessibilityLabel={t('home.ringLabel', { done: totalMl, goal: goalMl })}>
            <Text style={{ color: colors.text, fontSize: font('body'), fontWeight: '700', textAlign: 'center' }}>{t('water.timeline.summary', { done: totalMl, goal: goalMl })}</Text>
          </HeroRing>
          <Text style={{ color: colors.muted, fontSize: font('caption'), textAlign: 'center' }}>{t(`plan.reason.${reason}`)}</Text>
        </View>
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={{ color: colors.muted, fontSize: font('body') }}>{t('water.timeline.empty')}</Text>}
          renderItem={({ item }) => (
            <View accessible accessibilityLabel={`${t(`water.timeline.${item.status === 'done' ? 'done' : item.status}`)}, ${t('water.timeline.row', { ml: item.ml, time: item.time })}`} style={[styles.row, { backgroundColor: item.status === 'next' ? colors.primarySoft : colors.surface, borderColor: item.status === 'next' ? colors.primary : colors.border, borderRadius: radius.md }]}>
              <Text style={{ color: item.status === 'done' ? colors.success : item.status === 'next' ? colors.primary : colors.muted, fontSize: font('title') }}>{mark(item.status)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: item.status === 'next' ? font('title') : font('body'), fontWeight: item.status === 'next' ? '700' : '500' }}>{t('water.timeline.row', { ml: item.ml, time: item.time })}</Text>
                <Text style={{ color: colors.muted, fontSize: font('caption') }}>{t(`water.timeline.${item.status}`)}</Text>
              </View>
            </View>
          )}
        />
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({ root: { flex: 1, paddingHorizontal: 16, gap: 12 }, header: { flexDirection: 'row', alignItems: 'center' }, ring: { alignItems: 'center', gap: 8 }, list: { gap: 8, paddingVertical: 8 }, row: { minHeight: 56, borderWidth: 1, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 } });
