// Home's "Your week" card (Daily Log Next ReviewCard): from 6 PM on Sunday until the day ends. Made once a week and
// kept on the phone; "Written from your numbers" shows when the AI did not write it.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, KitText } from '../components/kit';
import { getDb } from '../db';
import type { Invoke } from '../ai/client';
import { makeReview, reviewTime, type WeekReview } from './review';

type Props = { userId: string; now: Date; invoke: Invoke | null };

export function ReviewCard({ userId, now, invoke }: Props) {
  const { t, i18n } = useTranslation();
  const on = reviewTime(now);
  const [review, setReview] = useState<WeekReview | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);

  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    if (!on || asked.current) return;
    asked.current = true;
    // Made once; a new minute on the clock must not drop the answer that is on its way.
    void Promise.resolve().then(async () => {
      if (mounted.current) setBusy(true);
      try {
        const r = await makeReview(await getDb(), userId, now, t, i18n.language, invoke);
        if (mounted.current) setReview(r);
      } catch {
        // No card this time; the next open tries again.
        asked.current = false;
      } finally {
        if (mounted.current) setBusy(false);
      }
    });
  }, [on, now, userId, t, i18n.language, invoke]);

  if (!on || (!review && !busy)) return null;
  return (
    <Card title={t('track.review.title')} style={styles.card} testID="home-review">
      {review ? (
        <View style={styles.list}>
          {(['well', 'slipped', 'next'] as const).map((k) => (
            <View key={k} style={styles.item}>
              <KitText size="label" role="bodyBold" tone="text2">{t(`track.review.${k}Label`)}</KitText>
              <KitText>{review[k]}</KitText>
            </View>
          ))}
          {!review.ai ? <KitText size="caption" tone="text3">{t('track.review.numbers')}</KitText> : null}
        </View>
      ) : (
        <KitText tone="text2">{t('track.review.busy')}</KitText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  list: { gap: 12 },
  item: { gap: 4 },
});
