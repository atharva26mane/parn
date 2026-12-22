// The Friends card on Home (Daily Log Next lib/home/friendsCard.ts and its Home block): your points this week,
// your place on the global board and the top three, from what the phone kept. A tap opens the friends board.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getDb } from '../db';
import { Button, Card, KitText } from '../components/kit';
import { friendsCard } from '../dln/home/friendsCard';
import { useTheme } from '../theme';
import { avatarLook } from './avatar';
import { cachedBoards, cachedMe, myWeekScore, type LbMe, type LbRow } from './lb';
import type { LbCache } from '../dln/social/leaderboard';

export function FriendsCard({ userId, today, signal = 0, onOpen }: { userId: string; today: string; signal?: number; onOpen: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [state, setState] = useState<{ me: LbMe; cache: LbCache; points: number } | null>(null);

  useEffect(() => {
    let live = true;
    void getDb()
      .then(async (db) => {
        const [me, cache, w] = await Promise.all([cachedMe(db, userId), cachedBoards(db, userId), myWeekScore(db, userId, today).catch(() => null)]);
        if (live) setState({ me, cache, points: w?.points ?? 0 });
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [userId, today, signal]);

  if (!state) return null;
  const c = friendsCard(state.me, state.cache, state.points, today);
  const member = !!state.me.member;
  const rows: LbRow[] = c.people.length ? (state.cache.global?.rows ?? []).slice(0, 3) : [];
  const mine = rows.length ? (state.cache.global?.rows ?? []).find((r) => r.is_me) : undefined;
  const big = !member || !c.people.length ? String(state.points) : mine ? t('friends.card.rank', { rank: mine.rank }) : t('friends.card.none');
  const small = !member ? t('friends.card.smallWeek') : !c.people.length ? t('friends.card.smallSoFar') : t('friends.pts', { n: mine ? mine.points : state.points });
  const go = !member ? t('friends.card.goJoin') : !c.people.length ? t('friends.card.goOpen') : t('friends.card.goAll');
  const empty = !member ? t('friends.card.emptyJoin') : !c.people.length ? t('friends.card.emptyOpen') : null;

  return (
    <Card testID="home-friends">
      <View style={styles.top}>
        <KitText size="label" role="bodySemi" tone="text2" style={styles.grow}>{t(member ? 'friends.card.labelWeek' : 'friends.card.label')}</KitText>
        <Button small variant="secondary" label={go} hint={t('friends.card.hint')} onPress={onOpen} testID="home-friends-open" />
      </View>
      <View style={styles.big}>
        <KitText size="title" role="displayBold" tabular>{big}</KitText>
        <KitText size="caption" tone="text2">{small}</KitText>
      </View>
      {empty ? <KitText tone="text2">{empty}</KitText> : null}
      {rows.map((r) => {
        const a = avatarLook(r, colors);
        const name = r.is_me ? t('friends.you') : r.anon ? t('friends.anonymous') : r.name;
        return (
          <View key={`${r.rank}-${r.name}`} style={styles.person}>
            <View style={[styles.avatar, { backgroundColor: a.bg }]}>
              <KitText size="label" role="displayBold" tone="onAccent">{a.letter}</KitText>
            </View>
            <KitText role="bodySemi" numberOfLines={1} style={styles.grow}>{name}</KitText>
            <KitText size="label" tone="text2" tabular>{`${t('friends.rank', { rank: r.rank })} · ${t('friends.pts', { n: r.points })}`}</KitText>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  big: { marginTop: 8, marginBottom: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
