import { useEffect, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Icon } from '../icons';
import { formatTime } from '../lib/water';
import { useTheme } from '../theme';

type Item = { id: string; title: string; body: string; at: number };

/** Parn notifications still in the phone's tray, newest first. Clear all removes them from the tray too. */
export function InboxScreen({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void Notifications.getPresentedNotificationsAsync().then((list) => {
      if (!active) return;
      setItems(list.map((n) => ({ id: n.request.identifier, title: n.request.content.title ?? '', body: n.request.content.body ?? '', at: n.date })).sort((a, b) => b.at - a.at));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [visible]);

  if (!visible) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', flex: 1 }}>{t('inbox.title')}</Text>
          <Button variant="text" label={t('inbox.close')} onPress={onClose} />
        </View>
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}><Icon name="reminder" size={40} color={colors.primary} /></View>
              <Text style={{ color: colors.text, fontSize: font('title'), fontWeight: '700' }}>{t('inbox.empty')}</Text>
              <Text style={{ color: colors.muted, fontSize: font('body'), textAlign: 'center' }}>{t('inbox.emptyHelp')}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <Text style={{ color: colors.muted, fontSize: font('caption') }}>{formatTime(new Date(item.at))}</Text>
              <Text style={{ color: colors.text, fontSize: font('body') }}>{item.body || item.title}</Text>
            </Card>
          )}
        />
        {items.length > 0 ? <Button variant="secondary" label={t('inbox.clear')} onPress={() => void Notifications.dismissAllNotificationsAsync().then(() => setItems([]))} /> : null}
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({ root: { flex: 1, paddingHorizontal: 16, gap: 8 }, header: { flexDirection: 'row', alignItems: 'center' }, list: { gap: 8, paddingVertical: 8, flexGrow: 1 }, card: { gap: 4 }, empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 24 }, badge: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' } });
