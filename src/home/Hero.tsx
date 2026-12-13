// The top of Home, from Daily Log Next (HomeNext hx-hero and Header's bell): a landscape for the theme and the
// time of day, the proverb of the day, the greeting and the date, and the bell that opens Updates.
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, CountDot, Divider, EmptyState, IconButton, Icons, KitText, Tappable } from '../components/kit';
import { useTheme } from '../theme';
import { C } from '../dln/design/jsPalette';
import { formatTime } from '../lib/water';
import { nowDayMinutes } from '../logic/checkinSlots';
import { heroDate, heroGreetingKey, heroPart, heroScene, proverbIndex, type HeroTheme } from './hero';
import { minutesToDate, untilParts } from './model';
import { UPDATES_MAX, type DueSoon } from './updates';

/** The colour under the scene while it draws (old .hx-hero background per theme). */
const HERO_BG: Record<HeroTheme, string> = { forest: C.c_16241f, volcano: C.c_1c1114, himalaya: C.c_1b2a3d };

export function Hero({ now, count, onBell, right }: { now: Date; count: number; onBell: () => void; right?: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const th = theme.name;
  const pt = heroPart(now);
  const xml = useMemo(() => heroScene(th, pt), [th, pt]);
  const list = t('home.proverbs', { returnObjects: true }) as unknown;
  const proverbs = Array.isArray(list) ? list.map(String) : [];
  const proverb = proverbs.length ? proverbs[proverbIndex(now.getTime(), proverbs.length)] : '';
  const greeting = t(`home.hero.greet.${heroGreetingKey(now)}`);
  const date = heroDate(now, i18n.language);
  // 20 px in Daily Log Next, a step above subhead, following the text size setting.
  const proverbSize = Math.round((theme.font('subhead') * 10) / 9);
  return (
    <View style={[styles.hero, { backgroundColor: HERO_BG[th], borderRadius: theme.radius.xl }, theme.shadow(2)]} testID="home-hero">
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <SvgXml xml={xml} width="100%" height="100%" />
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="heroShade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={C.c_000000} stopOpacity={0.34} />
              <Stop offset="0.46" stopColor={C.c_000000} stopOpacity={0} />
              <Stop offset="1" stopColor={C.c_000000} stopOpacity={0.5} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroShade)" />
        </Svg>
      </View>
      <View style={styles.top}>
        <View style={styles.prov} accessible accessibilityLabel={`${t('home.hero.proverbLabel')}. ${proverb}`}>
          <KitText size="badge" role="display" style={[styles.quote, { color: C.c_ffffff }]}>{'“'}</KitText>
          <KitText size="caption" role="bodySemi" style={{ color: C.c_ffffff, opacity: 0.82 }}>{t('home.hero.proverbLabel')}</KitText>
          <KitText size="subhead" role="bodyBold" style={[styles.proverb, { color: C.c_ffffff, fontSize: proverbSize, lineHeight: Math.round(proverbSize * 1.35) }]}>{proverb}</KitText>
        </View>
        <View style={styles.bell}>
          <IconButton
            variant="raised"
            icon={Icons.Bell}
            label={count ? t('home.bellCount', { count }) : t('home.bell')}
            badge={count ? <CountDot count={count} label="" /> : null}
            onPress={onBell}
            testID="home-bell"
          />
        </View>
      </View>
      <View style={styles.foot}>
        <KitText size="heading" role="display" header style={[styles.hi, { color: C.c_ffffff }]}>{greeting}</KitText>
        <View style={styles.dateRow}>
          {right}
          <KitText size="caption" role="bodyBold" style={{ color: C.c_ffffff, opacity: 0.88 }}>{date}</KitText>
        </View>
      </View>
    </View>
  );
}

/** Updates: the reminders still to come today (Snippets are for a later version). */
export function UpdatesSheet({ visible, onClose, due, now, onOpenReminders }: { visible: boolean; onClose: () => void; due: DueSoon[]; now: Date; onOpenReminders: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const nowMin = nowDayMinutes(now);
  const rows = due.slice(0, UPDATES_MAX);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('home.updates.title')} testID="home-updates">
      {rows.length ? (
        <View>
          <KitText size="label" role="bodyBold" tone="text2" header>{t('home.updates.reminders')}</KitText>
          {rows.map((r, i) => {
            const u = untilParts(r.at, nowMin);
            return (
              <View key={r.id}>
                {i ? <Divider /> : null}
                <Tappable style={styles.row} label={`${r.title}, ${formatTime(minutesToDate(r.at, now))}, ${t(`home.until.${u.key}`, { h: u.h, m: u.m })}`} pressedStyle={{ backgroundColor: colors.surface2 }} onPress={() => { onClose(); onOpenReminders(); }} testID={`home-update-${r.id}`}>
                  <View style={[styles.badge, { backgroundColor: colors.surface2 }]}><Icons.Bell color={colors.text2} /></View>
                  <View style={styles.grow}>
                    <KitText role="bodySemi">{r.title}</KitText>
                    <KitText size="caption" tone="text2" tabular>{t('home.updates.when', { time: formatTime(minutesToDate(r.at, now)), until: t(`home.until.${u.key}`, { h: u.h, m: u.m }) })}</KitText>
                  </View>
                </Tappable>
              </View>
            );
          })}
        </View>
      ) : (
        <EmptyState icon={Icons.CheckCircle} title={t('home.updates.empty')} body={t('home.updates.emptyText')} />
      )}
      <View style={styles.done}>
        <Button variant="secondary" label={t('home.updates.done')} onPress={onClose} testID="home-updates-done" />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hero: { minHeight: 236, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'flex-start' },
  prov: { flex: 1, paddingTop: 18, paddingLeft: 20, paddingRight: 12, gap: 2 },
  quote: { position: 'absolute', left: 12, top: 4, fontSize: 64, lineHeight: 64, opacity: 0.16 },
  proverb: { fontStyle: 'italic' },
  bell: { paddingTop: 12, paddingRight: 12 },
  foot: { marginTop: 'auto', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16 },
  hi: { flexShrink: 1 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  done: { marginTop: 16 },
});
