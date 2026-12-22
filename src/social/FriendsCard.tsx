// The Friends line on Home (Daily Log Next PR 34, features/today/HomeCards FriendsCard): one slim tappable card with a
// star, "451 points this week · 3rd" and a chevron. The whole card opens the friends board. Points come from this
// week's logs; the place comes from the global board the phone kept (lib/home/friendsCard).
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { getDb } from '../db';
import { Card, Icons, KitText } from '../components/kit';
import { friendsCard } from '../dln/home/friendsCard';
import { ord, type LbCache } from '../dln/social/leaderboard';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { cachedBoards, cachedMe, myWeekScore, type LbMe } from './lb';

/** The place on the board in the reader's language: "3rd" in English, the number in Hindi and Marathi's own words. */
export function placeText(t: TFunction, rank: number, lang: string): string {
  return t('friends.card.place', { rank, ord: lang.startsWith('en') ? `${rank}${ord(rank)}` : String(rank) });
}

const MARK = '\u0001';

export function FriendsCard({ userId, today, signal = 0, onOpen }: { userId: string; today: string; signal?: number; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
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
  const mine = c.people.length ? (state.cache.global?.rows ?? []).find((r) => r.is_me) : undefined;
  const place = mine?.rank ? placeText(t, mine.rank, i18n.language) : '';
  // The points are bold inside the sentence, wherever the language puts them.
  const [before, after] = t('friends.card.line', { points: MARK }).split(MARK);
  const label = t(place ? 'friends.card.labelRank' : 'friends.card.labelPts', { points: state.points, place });

  return (
    <Card onPress={onOpen} label={label} style={styles.card} testID="home-friends">
      <View style={styles.row}>
        <Icons.Star size={size.iconMd} color={colors.accent} />
        <KitText size="body" tone="text2" style={styles.grow}>
          {before}
          <KitText size="body" role="bodyBold" tabular>{String(state.points)}</KitText>
          {after}
          {place ? ` · ${place}` : ''}
        </KitText>
        <Icons.CaretRight size={size.iconSm} color={colors.text3} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 12, minHeight: size.tap, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
});
