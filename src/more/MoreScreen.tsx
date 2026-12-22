// The More tab (Daily Log Next features/more, PR 30): one page with the places that are not logging, then Settings
// at the bottom, with Share today above it. Invite a friend opens Friends on its groups.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDailyGoal, getDb } from '../db';
import { Icons, PageHeader, SettingsGroup, SettingsRow, TileGrid, type Tile } from '../components/kit';
import { InsightsSheet } from '../history/InsightsSheet';
import { ShareSheet } from '../share/ShareSheet';
import { FriendsSheet } from '../social/FriendsSheet';
import { ForestSheet } from '../forest/ForestSheet';
import { DEFAULT_GOAL_ML } from '../lib/water';
import { useTodayKey } from '../lib/useTodayKey';
import { useTheme } from '../theme';

type Props = {
  userId: string;
  onOpenPlans: () => void;
  onOpenReminders: () => void;
  onOpenTrack: (which: 'meds' | 'habits') => void;
  onOpenWeight: () => void;
  onOpenDay: (key: string) => void;
  onOpenSettings: () => void;
};

export function MoreScreen({ userId, onOpenPlans, onOpenReminders, onOpenTrack, onOpenWeight, onOpenDay, onOpenSettings }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const today = useTodayKey();
  const [insights, setInsights] = useState(false);
  const [share, setShare] = useState(false);
  const [friends, setFriends] = useState<false | 'global' | 'groups'>(false);
  const [forest, setForest] = useState(false);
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
    { key: 'reminders', label: t('remSheet.title'), icon: Icons.Bell, color: 'catFood', onPress: onOpenReminders },
    { key: 'meds', label: t('track.meds.title'), icon: Icons.Pill, color: 'catMeds', onPress: () => onOpenTrack('meds') },
    { key: 'habits', label: t('track.habits.title'), icon: Icons.Star, color: 'accent', onPress: () => onOpenTrack('habits') },
    { key: 'weight', label: t('track.weight.title'), icon: Icons.Scales, color: 'catBody', onPress: onOpenWeight },
    { key: 'forest', label: t('forest.title'), icon: Icons.Tree, color: 'good', onPress: () => setForest(true) },
    { key: 'friends', label: t('friends.title'), icon: Icons.Star, color: 'catWater', onPress: () => setFriends('global') },
  ];

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.body, { paddingTop: insets.top + 16 }]} testID="more-page">
      <PageHeader title={t('more.title')} />
      <TileGrid tiles={places} columns={3} />
      <SettingsGroup>
        <SettingsRow title={t('friends.inviteRow')} description={t('friends.inviteRowSub')} icon={Icons.User} iconColor="catWater" chevron={false} onPress={() => setFriends('groups')} testID="more-invite" />
        <SettingsRow title={t('share.row')} description={t('share.rowSub')} icon={Icons.ShareIcon} iconColor="catMove" chevron={false} onPress={() => setShare(true)} testID="more-share" />
      </SettingsGroup>
      <SettingsGroup>
        <SettingsRow title={t('tabs.settings')} description={t('more.settingsSub')} icon={Icons.GearSix} iconColor="catSleep" onPress={onOpenSettings} testID="more-settings" />
      </SettingsGroup>
      <ForestSheet visible={forest} onClose={() => setForest(false)} userId={userId} today={today} />
      <FriendsSheet key={friends || 'shut'} visible={!!friends} onClose={() => setFriends(false)} userId={userId} today={today} startTab={friends || 'global'} />
      <ShareSheet visible={share} onClose={() => setShare(false)} userId={userId} />
      <InsightsSheet visible={insights} onClose={() => setInsights(false)} userId={userId} goal={goal} today={today} onOpenDay={(key) => { setInsights(false); onOpenDay(key); }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 120, gap: 16 },
});
