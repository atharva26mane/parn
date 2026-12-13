import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Chip, KitText, TextField } from '../components/kit';
import { dayBoundsUtc } from '../lib/day';
import { formatTime } from '../lib/water';
import { BOTTLE_MAX_ML, BOTTLE_MIN_ML, bottleState, validSize } from '../logic/bottle';
import { BOTTLE_SIZES, type BottleData } from './bottleStore';
import { checkFinish, DRANK_PARTS, type DrankPart } from './bottleFinish';

export type BottleSheetMode = 'size' | 'sizeThenStart' | 'finish';

type Props = {
  mode: BottleSheetMode | null;
  bottle: BottleData;
  day: string;
  onClose: () => void;
  onSaveSize: (size: number, thenStart: boolean) => void;
  onLog: (input: { ml: number; startMs: number; endMs: number }) => void;
  onChangeSize: () => void;
  onDrop: () => void;
};

/** The bottle's small sheet, from Daily Log: set the size, or finish the bottle with start and finish times and how much was drunk. */
export function BottleSheet({ mode, bottle, day, onClose, onSaveSize, onLog, onChangeSize, onDrop }: Props) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={mode != null} onClose={onClose} title={mode === 'finish' ? t('waterScreen.bottle.finishTitle') : t('waterScreen.bottle.sizeTitle')} testID="bottle-sheet">
      {mode === 'finish' ? (
        <FinishForm key="finish" bottle={bottle} day={day} onLog={onLog} onChangeSize={onChangeSize} onDrop={onDrop} />
      ) : mode ? (
        <SizeForm key={mode} size={bottle.size} thenStart={mode === 'sizeThenStart' && !bottle.open} onSave={onSaveSize} />
      ) : null}
    </BottomSheet>
  );
}

function SizeForm({ size, thenStart, onSave }: { size: number; thenStart: boolean; onSave: (size: number, thenStart: boolean) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(size ? String(size) : '');
  const [error, setError] = useState<string | undefined>();
  const save = () => {
    const v = validSize(Math.round(Number(text)));
    if (!v) { setError(t('waterScreen.bottle.sizeError', { min: BOTTLE_MIN_ML, max: BOTTLE_MAX_ML })); return; }
    onSave(v, thenStart);
  };
  return (
    <View style={styles.form}>
      <KitText tone="text2">{t('waterScreen.bottle.sizeAsk')}</KitText>
      <View style={styles.chips}>
        {BOTTLE_SIZES.map((n) => (
          <Chip key={n} selected={String(n) === text} label={t('waterScreen.mlValue', { ml: n })} onPress={() => { setText(String(n)); setError(undefined); }} testID={`bottle-size-${n}`} />
        ))}
      </View>
      <TextField label={t('waterScreen.bottle.sizeType')} value={text} onChangeText={(v) => { setText(v); setError(undefined); }} placeholder={t('waterScreen.bottle.sizePlaceholder')} error={error} keyboardType="number-pad" testID="bottle-size-input" />
      <Button full label={thenStart ? t('waterScreen.bottle.saveStart') : t('water.save')} onPress={save} testID="bottle-size-save" />
    </View>
  );
}

function FinishForm({ bottle, day, onLog, onChangeSize, onDrop }: { bottle: BottleData; day: string; onLog: Props['onLog']; onChangeSize: () => void; onDrop: () => void }) {
  const { t, i18n } = useTranslation();
  const [now] = useState(() => new Date());
  const [from, setFrom] = useState(() => formatTime(new Date(bottle.open ? bottle.open.start : now.getTime() - 90 * 60_000)));
  const [to, setTo] = useState(() => formatTime(now));
  const [part, setPart] = useState<DrankPart>(1);
  const [sure, setSure] = useState(false);
  const size = bottle.open?.size || bottle.size;
  const drunkMl = bottle.open ? bottleState(bottle.open, now.getTime(), bottle.loggedMl).drunkMl : 0;
  const check = checkFinish({ size, part, from, to, now: new Date(), dayStartMs: new Date(dayBoundsUtc(day).start).getTime(), drunkMl });
  const fmt = (n: number) => n.toLocaleString(i18n.language);
  const preview = !check.ok
    ? t(`waterScreen.bottle.error.${check.error}`)
    : check.parts.length === 0
      ? t('waterScreen.bottle.previewNone')
      : check.parts.length === 1
      ? t('waterScreen.bottle.previewOne', { ml: fmt(check.ml), time: formatTime(new Date(check.parts[0].at)) })
      : t('waterScreen.bottle.previewMany', { count: check.parts.length, ml: fmt(check.parts[0].ml), from: formatTime(new Date(check.parts[0].at)), to: formatTime(new Date(check.parts[check.parts.length - 1].at)) });
  return (
    <View style={styles.form}>
      <View style={styles.times}>
        <View style={styles.grow}><TextField label={t('waterScreen.bottle.started')} value={from} onChangeText={setFrom} keyboardType="numbers-and-punctuation" testID="bottle-from" /></View>
        <View style={styles.grow}><TextField label={t('waterScreen.bottle.finished')} value={to} onChangeText={setTo} keyboardType="numbers-and-punctuation" testID="bottle-to" /></View>
      </View>
      <KitText size="label" role="bodySemi" tone="text2">{t('waterScreen.bottle.howMuch')}</KitText>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {DRANK_PARTS.map((p) => (
          <Chip key={p} selected={p === part} label={t(`waterScreen.bottle.part.${String(p * 100)}`)} onPress={() => setPart(p)} testID={`bottle-part-${p * 100}`} />
        ))}
      </View>
      <View accessibilityLiveRegion="polite"><KitText tone={check.ok ? 'text2' : 'warn'}>{preview}</KitText></View>
      <Button full disabled={!check.ok || (check.ml > 0 && check.ml < 5)} label={!check.ok ? t('waterScreen.bottle.log') : check.ml === 0 ? t('waterScreen.bottle.close') : t('waterScreen.bottle.logMl', { ml: fmt(check.ml) })} onPress={() => { if (check.ok) onLog(check); }} testID="bottle-log" />
      <View style={styles.chips}>
        <Button variant="ghost" small label={t('waterScreen.bottle.changeSize')} onPress={onChangeSize} />
        {bottle.open ? <Button variant="ghost" small label={sure ? t('waterScreen.bottle.dropSure') : t('waterScreen.bottle.drop')} onPress={() => { if (sure) onDrop(); else setSure(true); }} testID="bottle-drop" /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  times: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
});
