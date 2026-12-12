import { useMemo, useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  AIInputBar, BottomSheet, Button, Card, Chip, CountDot, EmptyState, HeroCard, Icons, KitText, PageHeader, SegmentedControl,
  SettingsRow, Slider, Stepper, SwipeRow, Switch, TabBar, TextField, TileGrid, ToastProvider, useToast, WeekStrip, type TabKey,
} from '../components/kit';
import { weekStrip } from '../logic/weekStrip';
import { buildTheme, ThemeProvider, useTheme, type ThemeName } from '../theme/core';
import { THEME_NAMES } from '../theme/palettes';

/** A hidden screen that shows every kit part in each theme, light and dark. Opened from Settings, About, by tapping the version 5 times. */
export function GalleryScreen({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const outer = useTheme();
  const { i18n } = useTranslation();
  const [name, setName] = useState<ThemeName>(outer.name);
  const [dark, setDark] = useState(outer.dark);
  const theme = useMemo(() => {
    const base = buildTheme({ name, dark, language: i18n.language, fontsLoaded: outer.text('body').fontFamily !== undefined });
    // Keep the user's text size: scale the gallery's sizes the same way.
    return { ...base, font: outer.font, text: (size: Parameters<typeof outer.text>[0], role?: Parameters<typeof outer.text>[1]) => outer.text(size, role) };
  }, [dark, i18n.language, name, outer]);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <ThemeProvider theme={theme}>
          <ToastProvider bottomOffset={24}>
            <GalleryBody name={name} dark={dark} onName={setName} onDark={setDark} onClose={onClose} />
          </ToastProvider>
        </ThemeProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <KitText size="label" role="bodyBold" tone="muted" header>{title}</KitText>
      {children}
    </View>
  );
}

function GalleryBody({ name, dark, onName, onDark, onClose }: { name: ThemeName; dark: boolean; onName: (n: ThemeName) => void; onDark: (d: boolean) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [chip, setChip] = useState('morning');
  const [text, setText] = useState('');
  const [on, setOn] = useState(true);
  const [glasses, setGlasses] = useState(4);
  const [size, setSize] = useState(250);
  const [sheet, setSheet] = useState(false);
  const [tab, setTab] = useState<TabKey>('Home');
  const days = useMemo(() => weekStrip('2026-12-10', { '2026-12-07': 2500, '2026-12-08': 1800, '2026-12-09': 900, '2026-12-10': 1250 }, 2500), []);
  const tile = (key: string, icon: Icons.Icon) => ({ key, label: t(`gallery.${key}`), icon, onPress: () => toast({ message: t(`gallery.${key}`) }) });
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 48 }]}>
        <PageHeader title={t('gallery.title')} eyebrow={t('gallery.subtitle')} right={<Button variant="ghost" label={t('gallery.close')} onPress={onClose} />} />
        <SegmentedControl label={t('gallery.theme')} value={name} onChange={onName} options={THEME_NAMES.map((n) => ({ value: n, label: t(`settings.paletteValues.${n}`) }))} />
        <SegmentedControl label={t('gallery.mode')} value={dark ? 'dark' : 'light'} onChange={(v) => onDark(v === 'dark')} options={[{ value: 'light', label: t('gallery.light') }, { value: 'dark', label: t('gallery.dark') }]} />

        <Section title={t('gallery.hero')}>
          <HeroCard label={t('gallery.hero')} value="1,250" unit="ml" caption={t('gallery.heroCaption')} pct={0.5} ringLabel={t('gallery.heroRing')} />
          <WeekStrip days={days} onPick={() => undefined} />
        </Section>

        <Section title={t('gallery.buttons')}>
          <Button label={t('gallery.save')} icon={Icons.Check} onPress={() => toast({ message: t('gallery.save'), kind: 'success' })} full />
          <View style={styles.row}>
            <Button variant="secondary" label={t('gallery.cancel')} onPress={() => undefined} />
            <Button variant="ghost" label={t('gallery.later')} onPress={() => undefined} />
          </View>
          <View style={styles.row}>
            <Button variant="danger" label={t('gallery.remove')} icon={Icons.Trash} onPress={() => undefined} />
            <Button label={t('gallery.save')} loading onPress={() => undefined} />
          </View>
        </Section>

        <Section title={t('gallery.cards')}>
          <Card title={t('gallery.cardTitle')}><KitText tone="muted">{t('gallery.cardBody')}</KitText></Card>
          <Card tone="soft" title={t('gallery.cardTitle')} onPress={() => undefined}><KitText>{t('gallery.cardBody')}</KitText></Card>
        </Section>

        <Section title={t('gallery.chips')}>
          <View style={styles.wrap}>
            {['morning', 'afternoon', 'evening'].map((k) => <Chip key={k} label={t(`gallery.${k}`)} selected={chip === k} onPress={() => setChip(k)} />)}
          </View>
        </Section>

        <Section title={t('gallery.fields')}>
          <AIInputBar onSend={(v) => toast({ message: v })} />
          <TextField label={t('gallery.fieldLabel')} value={text} onChangeText={setText} help={t('gallery.fieldHelp')} maxLength={120} />
          <TextField label={t('gallery.fieldLabel')} value="" onChangeText={() => undefined} error={t('gallery.fieldError')} />
        </Section>

        <Section title={t('gallery.controls')}>
          <SettingsRow kind="custom" title={t('gallery.switchLabel')} right={<Switch label={t('gallery.switchLabel')} value={on} onChange={setOn} />} />
          <Stepper label={t('gallery.stepperLabel')} value={glasses} min={0} max={12} onChange={setGlasses} />
          <Slider label={t('gallery.sliderLabel')} value={size} min={100} max={1000} step={50} onChange={setSize} format={(v) => `${v} ml`} />
        </Section>

        <Section title={t('gallery.tiles')}>
          <TileGrid tiles={[tile('water', Icons.Drop), tile('food', Icons.ForkKnife), tile('sleep', Icons.Moon), tile('signal', Icons.Heartbeat), tile('todos', Icons.ListChecks)]} />
        </Section>

        <Section title={t('gallery.rows')}>
          <Card>
            <SettingsRow title={t('gallery.rowLanguage')} value={t('gallery.rowLanguageValue')} icon={Icons.Leaf} onPress={() => undefined} />
            <SettingsRow kind="switch" title={t('gallery.switchLabel')} description={t('settings.hapticsHelp')} icon={Icons.Bell} checked={on} onChange={setOn} />
          </Card>
          <KitText size="caption" tone="muted">{t('gallery.swipeHint')}</KitText>
          <SwipeRow label={t('gallery.swipeItem')} onEdit={() => toast({ message: t('kit.edit') })} onDelete={() => toast({ message: t('kit.delete'), actionLabel: t('gallery.undo'), onAction: () => undefined, kind: 'warning' })}>
            <View style={styles.swipe}><KitText>{t('gallery.swipeItem')}</KitText></View>
          </SwipeRow>
        </Section>

        <Section title={t('gallery.empty')}>
          <EmptyState icon={Icons.ListChecks} title={t('gallery.emptyTitle')} body={t('gallery.emptyBody')} actionLabel={t('gallery.emptyAction')} onAction={() => undefined} />
        </Section>

        <Section title={t('gallery.sheet')}>
          <View style={styles.row}>
            <Button variant="secondary" label={t('gallery.sheet')} onPress={() => setSheet(true)} />
            <Button variant="secondary" label={t('gallery.toast')} onPress={() => toast({ message: t('gallery.toastText'), actionLabel: t('gallery.undo'), onAction: () => undefined })} />
          </View>
          <View style={styles.row}><KitText>{t('gallery.count')}</KitText><CountDot count={3} /><CountDot count={12} /></View>
        </Section>

        <Section title={t('gallery.tabs')}>
          <TabBar current={tab} onTab={setTab} onPlus={() => setSheet(true)} plusLabel={t('add.open')} badges={{ History: 2 }} tabs={[{ key: 'Home', label: t('tabs.home') }, { key: 'History', label: t('tabs.history') }, { key: 'Settings', label: t('tabs.settings') }]} />
        </Section>
      </ScrollView>
      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title={t('gallery.sheetTitle')}>
        <KitText>{t('gallery.sheetBody')}</KitText>
        <Button label={t('gallery.close')} onPress={() => setSheet(false)} full />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 24 },
  section: { gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swipe: { padding: 16 },
});
