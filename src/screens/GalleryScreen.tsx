import { useMemo, useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  AIInputBar, Alert, BottomSheet, Button, Card, Chip, CountDot, Divider, EmptyState, Fab, Glyph, HeroCard, IconButton, Icons, KitText, PageHeader,
  MoodPicker, RowCard, SearchField, SegmentedControl, SettingsGroup, SettingsRow, Slider, Stepper, SwipeRow, Switch, TabBar, TextField, Tick, TileGrid, ToastProvider, useToast,
  WeekStrip, type IconName, type TabKey,
} from '../components/kit';
import { ICONS } from '../components/kit/iconData';
import { weekStrip } from '../logic/weekStrip';
import { buildTheme, ThemeProvider, useTheme, type ThemeName } from '../theme/core';
import { THEME_NAMES } from '../theme/palettes';

/**
 * A hidden screen that shows every kit part in each theme, light and dark, in the same order as Daily Log's design/gallery.html. Opened from Settings, About, by tapping the version 5 times. */
export function GalleryScreen({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const outer = useTheme();
  const { i18n } = useTranslation();
  const [name, setName] = useState<ThemeName>(outer.name);
  const [dark, setDark] = useState(outer.dark);
  // Follow the app's theme when it changes (saved settings load a moment after start).
  const [seen, setSeen] = useState({ name: outer.name, dark: outer.dark });
  if (seen.name !== outer.name || seen.dark !== outer.dark) {
    setSeen({ name: outer.name, dark: outer.dark });
    setName(outer.name);
    setDark(outer.dark);
  }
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
      <KitText size="title" role="bodyBold" header>{title}</KitText>
      {children}
    </View>
  );
}

function GalleryBody({ name, dark, onName, onDark, onClose }: { name: ThemeName; dark: boolean; onName: (n: ThemeName) => void; onDark: (d: boolean) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [chip, setChip] = useState('morning');
  const [text, setText] = useState('');
  const [on, setOn] = useState(true);
  const [glasses, setGlasses] = useState(4);
  const [size, setSize] = useState(250);
  const [mood, setMood] = useState(3);
  const [sheet, setSheet] = useState(false);
  const [day, setDay] = useState('2026-12-10');
  const [alerts, setAlerts] = useState(['water', 'good', 'warn', 'bad']);
  const [amount, setAmount] = useState(1250);
  const [tab, setTab] = useState<TabKey>('Home');
  const [query, setQuery] = useState('');
  const [done, setDone] = useState(false);
  const days = useMemo(() => weekStrip('2026-12-10', { '2026-12-07': 2500, '2026-12-08': 1800, '2026-12-09': 900, '2026-12-10': 1250 }, 2500), []);
  const tile = (key: string, icon: Icons.Icon, color: 'catWater' | 'catFood' | 'catSleep' | 'catMood' | 'catMeds' | 'accent') => ({ key, label: t(`gallery.${key}`), icon, color, onPress: () => toast({ message: t(`gallery.${key}`) }) });
  const dismiss = (k: string) => setAlerts((a) => a.filter((x) => x !== k));
  const alertClose = (k: string) => () => dismiss(k);
  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 48 }]}>
        <PageHeader title={t('gallery.title')} eyebrow={t('gallery.subtitle')} right={<IconButton icon={Icons.X} label={t('gallery.close')} onPress={onClose} />} />
        <SegmentedControl label={t('gallery.theme')} value={name} onChange={onName} options={THEME_NAMES.map((n) => ({ value: n, label: t(`settings.paletteValues.${n}`) }))} />
        <SegmentedControl label={t('gallery.mode')} value={dark ? 'dark' : 'light'} onChange={(v) => onDark(v === 'dark')} options={[{ value: 'light', label: t('gallery.light') }, { value: 'dark', label: t('gallery.dark') }]} />

        <Section title={t('gallery.icons')}>
          <View style={styles.wrap}>
            {(Object.keys(ICONS) as IconName[]).map((n) => <Glyph key={n} name={n} color={colors.text} />)}
          </View>
          <View style={styles.wrap}>
            {(['drop', 'food', 'pill', 'moon', 'mood', 'walk', 'heart'] as IconName[]).map((n) => <Glyph key={n} name={n} weight="fill" color={colors.accent} />)}
          </View>
        </Section>

        <Section title={t('gallery.buttons')}>
          <Button label={t('gallery.save')} icon={Icons.Check} onPress={() => toast({ message: t('gallery.save'), kind: 'success' })} full />
          <View style={styles.row}>
            <Button variant="secondary" label={t('gallery.cancel')} onPress={() => undefined} />
            <Button variant="outline" label={t('gallery.outline')} onPress={() => undefined} />
            <Button variant="ghost" label={t('gallery.later')} onPress={() => undefined} />
          </View>
          <View style={styles.row}>
            <Button variant="danger" label={t('gallery.remove')} icon={Icons.Trash} onPress={() => undefined} />
            <Button variant="secondary" label={t('gallery.save')} loading onPress={() => undefined} />
            <Button variant="secondary" label={t('gallery.save')} disabled onPress={() => undefined} />
          </View>
          <View style={styles.row}>
            <IconButton icon={Icons.Bell} label={t('gallery.switchLabel')} onPress={() => undefined} badge={<CountDot count={3} />} />
            <IconButton icon={Icons.PencilSimple} label={t('kit.edit')} variant="plain" onPress={() => undefined} />
            <IconButton icon={Icons.Plus} label={t('add.open')} variant="accent" onPress={() => undefined} />
            <Fab testID="gallery-fab" label={t('gallery.fab')} expanded={sheet} onPress={() => setSheet(true)} />
          </View>
        </Section>

        <Section title={t('gallery.cards')}>
          <HeroCard label={t('gallery.hero')} value={amount.toLocaleString('en-IN')} unit="ml" caption={t('gallery.heroCaption')} pct={amount / 2500} ringColor="water" ringText={`${Math.round((amount / 2500) * 100)}%`} ringLabel={t('gallery.heroRing')}>
            {[150, 250, 500].map((ml) => <Chip key={ml} variant="amount" label={`+${ml}`} onPress={() => setAmount((a) => Math.min(5000, a + ml))} />)}
          </HeroCard>
          <Card>
            <KitText size="label" role="bodySemi" tone="text2">{t('gallery.steps')}</KitText>
            <KitText size="hero" role="display" tabular>6,420</KitText>
            <KitText size="label" tone="text2">{t('gallery.stepsLeft')}</KitText>
          </Card>
          <Card title={t('gallery.cardTitle')} right={<IconButton icon={Icons.PencilSimple} label={t('kit.edit')} variant="plain" onPress={() => undefined} />}>
            <KitText tone="text2">{t('gallery.cardBody')}</KitText>
            <Divider />
            <KitText tone="text2">{t('gallery.cardBody')}</KitText>
          </Card>
        </Section>

        <Section title={t('gallery.alerts')}>
          {alerts.includes('water') ? <Alert tone="water" title={t('gallery.alertWaterTitle')} text={t('gallery.alertWaterText')} onClose={alertClose('water')} actions={<Button small variant="secondary" label={t('gallery.alertLog')} onPress={() => setAmount((a) => a + 250)} />} /> : null}
          {alerts.includes('good') ? <Alert tone="good" title={t('gallery.alertGoodTitle')} text={t('gallery.alertGoodText')} onClose={alertClose('good')} /> : null}
          {alerts.includes('warn') ? <Alert tone="warn" title={t('gallery.alertWarnTitle')} text={t('gallery.alertWarnText')} onClose={alertClose('warn')} /> : null}
          {alerts.includes('bad') ? <Alert tone="bad" title={t('gallery.alertBadTitle')} text={t('gallery.alertBadText')} onClose={alertClose('bad')} /> : null}
        </Section>

        <Section title={t('gallery.rowCards')}>
          <RowCard title={t('gallery.rowWater')} subtitle={t('gallery.rowWaterSub')} icon={Icons.Drop} iconColor="catWater" onPress={() => undefined} />
          <RowCard title={t('gallery.rowMeds')} subtitle={t('gallery.rowMedsSub')} icon={Icons.Leaf} iconColor="catMeds" right={<Switch label={t('gallery.rowMeds')} value={on} onChange={setOn} />} />
        </Section>

        <Section title={t('gallery.chips')}>
          <View style={styles.wrap}>
            {['morning', 'afternoon', 'evening'].map((k) => <Chip key={k} label={t(`gallery.${k}`)} selected={chip === k} onPress={() => setChip(k)} />)}
          </View>
          <View style={styles.wrap}>
            <Chip label={t('gallery.water')} dot="catWater" onPress={() => undefined} />
            <Chip label={t('gallery.food')} dot="catFood" onPress={() => undefined} />
            <Chip label={t('gallery.meds')} dot="catMeds" onPress={() => undefined} />
            <Chip variant="suggest" icon={Icons.Sparkle} label={t('gallery.suggest')} onPress={() => undefined} />
          </View>
        </Section>

        <Section title={t('gallery.fields')}>
          <AIInputBar onSend={(v) => toast({ message: v })} />
          <SearchField testID="gallery-search" label={t('gallery.search')} placeholder={t('gallery.searchPlaceholder')} clearLabel={t('gallery.clear')} value={query} onChange={setQuery} />
          <TextField label={t('gallery.fieldLabel')} value={text} onChangeText={setText} help={t('gallery.fieldHelp')} maxLength={120} />
          <TextField label={t('gallery.fieldLabel')} value="" onChangeText={() => undefined} error={t('gallery.fieldError')} />
        </Section>

        <Section title={t('gallery.controls')}>
          <View style={styles.row}><Switch label={t('gallery.switchLabel')} value={on} onChange={setOn} /><Switch label={t('gallery.switchLabel')} value={!on} onChange={(v) => setOn(!v)} /></View>
          <Stepper label={t('gallery.stepperLabel')} value={glasses} min={0} max={12} onChange={setGlasses} />
          <Slider label={t('gallery.sliderLabel')} value={size} min={100} max={1000} step={50} onChange={setSize} format={(v) => `${v} ml`} />
        </Section>

        <Section title={t('gallery.mood')}>
          <MoodPicker value={mood} onChange={setMood} labels={t('mood.labels', { returnObjects: true }) as string[]} label={t('mood.sleepAsk')} />
        </Section>

        <Section title={t('gallery.tiles')}>
          <TileGrid tiles={[tile('water', Icons.Drop, 'catWater'), tile('food', Icons.ForkKnife, 'catFood'), tile('sleep', Icons.Moon, 'catSleep'), tile('signal', Icons.Heartbeat, 'catMood'), tile('meds', Icons.Leaf, 'catMeds'), tile('todos', Icons.ListChecks, 'accent')]} />
        </Section>

        <Section title={t('gallery.rows')}>
          <SettingsGroup title={t('gallery.groupTitle')}>
            <SettingsRow title={t('gallery.rowLanguage')} value={t('gallery.rowLanguageValue')} icon={Icons.Leaf} onPress={() => undefined} />
            <SettingsRow kind="switch" title={t('gallery.switchLabel')} description={t('settings.hapticsHelp')} icon={Icons.Bell} iconColor="catSleep" checked={on} onChange={setOn} />
            <SettingsRow danger title={t('gallery.remove')} icon={Icons.Trash} onPress={() => undefined} />
          </SettingsGroup>
          <KitText size="caption" role="bodyMedium" tone="text3">{t('gallery.swipeHint')}</KitText>
          <View style={[styles.swipeList, { backgroundColor: colors.surface, borderRadius: radius.card }]}>
          <SwipeRow label={t('gallery.swipeItem')} onEdit={() => toast({ message: t('kit.edit') })} onDelete={() => toast({ message: t('kit.delete'), actionLabel: t('gallery.undo'), onAction: () => undefined, kind: 'warning' })}>
            <View style={styles.swipe}><KitText>{t('gallery.swipeItem')}</KitText></View>
          </SwipeRow>
          <Divider />
          <View style={[styles.swipe, styles.todo]}>
            <Tick testID="gallery-tick" label={t('gallery.tickDone', { title: t('gallery.todoRow') })} checked={done} onChange={setDone} />
            <KitText tone={done ? 'text3' : 'text'} style={[styles.grow, done ? styles.struck : null]}>{t('gallery.todoRow')}</KitText>
          </View>
          </View>
        </Section>

        <Section title={t('gallery.empty')}>
          <EmptyState icon={Icons.ListChecks} title={t('gallery.emptyTitle')} body={t('gallery.emptyBody')} actionLabel={t('gallery.emptyAction')} onAction={() => undefined} />
        </Section>

        <Section title={t('gallery.sheet')}>
          <View style={styles.row}>
            <Button variant="secondary" label={t('gallery.sheet')} onPress={() => setSheet(true)} />
            <Button variant="secondary" label={t('gallery.toast')} onPress={() => toast({ message: t('gallery.toastText'), actionLabel: t('gallery.undo'), onAction: () => undefined })} />
          </View>
          <View style={styles.row}><KitText>{t('gallery.count')}</KitText><CountDot count={3} /><CountDot count={12} /><CountDot count={1} dotOnly /></View>
        </Section>

        <Section title={t('gallery.week')}>
          <WeekStrip days={days} selected={day} onPick={setDay} />
        </Section>

        <Section title={t('gallery.tabs')}>
          {/* The bar floats at the bottom of whatever holds it, so it gets a box of its own here instead of covering the week. */}
          <View style={styles.tabBox}>
          <TabBar current={tab} onTab={setTab} plusOpen={sheet} onPlus={() => setSheet(true)} plusLabel={t('add.open')} badges={{ History: 2 }} tabs={[{ key: 'Home', label: t('tabs.home') }, { key: 'Water', label: t('tabs.water') }, { key: 'History', label: t('tabs.history') }, { key: 'Settings', label: t('tabs.settings') }]} />
          </View>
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
  swipe: { paddingHorizontal: 16 },
  swipeList: { overflow: 'hidden' },
  todo: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  grow: { flex: 1 },
  tabBox: { height: 160, marginHorizontal: -20, overflow: 'hidden' },
  struck: { textDecorationLine: 'line-through' },
});
