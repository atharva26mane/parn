// The More tab (Daily Log Next features/more, PR 30): one page with the places that are not logging, in Daily Log
// Next's order (places.ts, Snippets left out), then Share today and Invite a friend, and Settings at the bottom.
// Medicines, Habits and Weight open their sheets over More, as in Daily Log Next. Invite a friend opens Friends on its
// groups. The page fades in and rises 8 px each time it is shown (usePageEnter).
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDailyGoal, getDb } from '../db';
import { Icons, PageHeader, SettingsGroup, SettingsRow, TileGrid, useTabBarSpace, type Tile } from '../components/kit';
import { InsightsSheet } from '../history/InsightsSheet';
import { ShareSheet } from '../share/ShareSheet';
import { FriendsSheet } from '../social/FriendsSheet';
import { ForestSheet } from '../forest/ForestSheet';
import { HabitsSheet } from '../track/HabitsSheet';
import { MedsSheet } from '../track/MedsSheet';
import { DEFAULT_GOAL_ML } from '../lib/water';
import { useTodayKey } from '../lib/useTodayKey';
import { useTheme } from '../theme';
import { usePageEnter } from './usePageEnter';
import { WeightSheet } from './WeightSheet';

type Props = {
  userId: string;
  onOpenPlans: () => void;
  onOpenReminders: () => void;
  onOpenDay: (key: string) => void;
  onOpenSettings: () => void;
};

export function MoreScreen({ userId, onOpenPlans, onOpenReminders, onOpenDay, onOpenSettings }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useTodayKey();
  const [insights, setInsights] = useState(false);
  const [share, setShare] = useState(false);
  const [friends, setFriends] = useState<false | 'global' | 'groups'>(false);
  const [forest, setForest] = useState(false);
  const [track, setTrack] = useState<null | 'meds' | 'habits' | 'weight'>(null);
  const enter = usePageEnter();
  const barSpace = useTabBarSpace();
  const [goal, setGoal] = useState(DEFAULT_GOAL_ML);

  useEffect(() => {
    if (!insights) return;
    let live = true;
    void getDb().then((db) => getDailyGoal(db, userId)).then((g) => { if (live) setGoal(g); }).catch(() => undefined);
    return () => { live = false; };
  }, [insights, userId]);

  const places: Tile[] = [
    { key: 'insights', label: t('insights.title'), icon: Icons.ChartBar, color: 'catMood', onPress: () => setInsights(true) },
    { key: 'plans', label: t('plans.title'), icon: Icons.CalendarIcon, color: 'accent', onPress: onOpenPlans },
    { key: 'forest', label: t('forest.title'), icon: Icons.Tree, color: 'catMove', onPress: () => setForest(true) },
    { key: 'friends', label: t('friends.title'), icon: Icons.User, color: 'catMove', onPress: () => setFriends('global') },
    { key: 'reminders', label: t('remSheet.title'), icon: Icons.Bell, color: 'catFood', onPress: onOpenReminders },
    { key: 'meds', label: t('track.meds.title'), icon: Icons.Pill, color: 'catMeds', onPress: () => setTrack('meds') },
    { key: 'habits', label: t('track.habits.title'), icon: Icons.Star, color: 'accent', onPress: () => setTrack('habits') },
    { key: 'weight', label: t('track.weight.title'), icon: Icons.Scales, color: 'catBody', onPress: () => setTrack('weight') },
  ];

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.body, { paddingTop: insets.top + 8, paddingBottom: barSpace + 24 }]} testID="more-page">
      <Animated.View style={[styles.stack, enter]}>
        <PageHeader title={t('more.title')} style={styles.title} />
        <View style={styles.tiles}>
          <TileGrid tiles={places} columns={3} />
        </View>
        <SettingsGroup>
          <SettingsRow title={t('share.row')} description={t('share.rowSub')} icon={Icons.ShareIcon} iconColor="catMove" chevron={false} onPress={() => setShare(true)} testID="more-share" />
          <SettingsRow title={t('friends.inviteRow')} description={t('friends.inviteRowSub')} icon={Icons.Heartbeat} iconColor="catMood" chevron={false} onPress={() => setFriends('groups')} testID="more-invite" />
        </SettingsGroup>
        <SettingsGroup>
          <SettingsRow title={t('tabs.settings')} description={t('more.settingsSub')} icon={Icons.GearSix} iconColor="catSleep" onPress={onOpenSettings} testID="more-settings" />
        </SettingsGroup>
      </Animated.View>
      <ForestSheet visible={forest} onClose={() => setForest(false)} userId={userId} today={today} />
      <FriendsSheet key={friends || 'shut'} visible={!!friends} onClose={() => setFriends(false)} userId={userId} today={today} startTab={friends || 'global'} />
      <ShareSheet visible={share} onClose={() => setShare(false)} userId={userId} />
      <InsightsSheet visible={insights} onClose={() => setInsights(false)} userId={userId} goal={goal} today={today} onOpenDay={(key) => { setInsights(false); onOpenDay(key); }} />
      <MedsSheet visible={track === 'meds'} onClose={() => setTrack(null)} userId={userId} today={today} />
      <HabitsSheet visible={track === 'habits'} onClose={() => setTrack(null)} userId={userId} today={today} />
      <WeightSheet visible={track === 'weight'} onClose={() => setTrack(null)} userId={userId} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16 },
  // DLN .mo-title / .mo-tiles / .mo-group: 8 above the title, 24 under the tiles and under each group (the group
  // card brings its own 24), so no extra gap here.
  stack: {},
  title: { paddingTop: 8 },
  tiles: { marginBottom: 24 },
});
