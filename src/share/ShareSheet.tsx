// "Share today" (Daily Log Next features/share, PR 33): a preview of today's picture in the current theme, and
// Share, which opens Android's share sheet (where it can also be saved to Photos or Files), and the note that it works
// with WhatsApp and Instagram stories. Save to gallery is left out (it needs a new package and permission).
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import type Svg from 'react-native-svg';
import { getDb } from '../db';
import { BottomSheet, Button, Icons, KitText, useToast } from '../components/kit';
import { useTodayKey } from '../lib/useTodayKey';
import { useTheme } from '../theme';
import { TodayPicture } from './TodayPicture';
import { loadTodayCard, TODAY_H, TODAY_W, todayFileName, type TodayCard } from './todayCard';
import { sharePng, svgPng } from './sharePng';

export function ShareSheet({ visible, onClose, userId }: { visible: boolean; onClose: () => void; userId: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const toast = useToast();
  const today = useTodayKey();
  const { width } = useWindowDimensions();
  const ref = useRef<Svg>(null);
  const [card, setCard] = useState<TodayCard | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // Each time the sheet opens, start from a fresh picture (React's "previous value" pattern).
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setCard(null);
      setFailed(false);
    }
  }

  useEffect(() => {
    if (!visible) return;
    let live = true;
    void getDb().then((db) => loadTodayCard(db, userId, today)).then((c) => { if (live) setCard(c); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [visible, userId, today]);

  const share = () => {
    const svg = ref.current;
    if (!svg || !card || busy) return;
    setBusy(true);
    void svgPng(svg)
      .then((base64) => sharePng(todayFileName(card.key), base64))
      .then((ok) => { if (!ok) toast({ message: t('share.failed'), kind: 'warning' }); })
      .catch(() => toast({ message: t('share.failed'), kind: 'warning' }))
      .finally(() => setBusy(false));
  };

  const previewW = Math.min(width - 64, 360);

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('share.title')} testID="share-sheet" toasts>
      <View style={styles.body}>
        <View style={[styles.frame, { minHeight: (previewW * TODAY_H) / TODAY_W }]} testID="share-frame">
          {card ? <TodayPicture ref={ref} card={card} colors={colors} width={previewW} /> : <KitText tone="text2">{t(failed ? 'share.failed' : 'share.making')}</KitText>}
        </View>
        <Button full icon={Icons.ShareIcon} label={t('share.share')} disabled={!card} loading={busy} onPress={share} testID="share-go" />
        <KitText size="label" tone="text2" align="center">{t('share.worksWith')}</KitText>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
  frame: { alignItems: 'center', justifyContent: 'center' },
});
