import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Chip, KitText, TextField, type AlertTone } from '../components/kit';
import { BODY_ROWS, MIND_ROWS, MOODS, NOTE_MAX, URINE_SHADES, answerCount, signalTips, type BodyRow, type MindRow, type SignalAnswers, type TipTone } from '../logic/trackSignal';
import type { SaveOp } from '../home/cardSave';
import { levelWord } from './describe';

const TONE: Record<TipTone, AlertTone> = { water: 'water', warn: 'warn', calm: 'accent', food: 'good', fine: 'good' };

/**
 * Daily Log's Track signal: how the body and mind feel, urine shade and mood, with quick tips from simple rules.
 * Saved as a How I feel record (data, not a note); the water plan reads the water signals from it.
 */
export function SignalPanel({ onSave }: { onSave: (ops: SaveOp[]) => void }) {
  const { t } = useTranslation();
  const [a, setA] = useState<SignalAnswers>({});
  const set = (k: keyof SignalAnswers, v: number | string | undefined) => setA((p) => ({ ...p, [k]: v }));
  const rows = (group: Record<string, number>) =>
    (Object.entries(group) as [BodyRow | MindRow, number][]).map(([row, steps]) => (
      <View key={row} style={styles.row}>
        <KitText size="caption" role="bodySemi" tone="text2">{t(`add.signal.rows.${row}`)}</KitText>
        <View style={styles.chips}>
          {Array.from({ length: steps }, (_, i) => (
            <Chip key={i} label={levelWord(t, steps, i)} selected={a[row] === i} onPress={() => set(row, a[row] === i ? undefined : i)} testID={`signal-${row}-${i}`} />
          ))}
        </View>
      </View>
    ));
  const count = answerCount(a);
  return (
    <View style={styles.wrap}>
      <KitText size="subhead" role="bodySemi" header>{t('add.signal.body')}</KitText>
      {rows(BODY_ROWS)}
      <KitText size="subhead" role="bodySemi" header>{t('add.signal.mind')}</KitText>
      {rows(MIND_ROWS)}
      <KitText size="subhead" role="bodySemi" header>{t('add.signal.urine')}</KitText>
      <KitText size="caption" tone="text2">{t('add.signal.urineHelp')}</KitText>
      <View style={styles.chips}>
        {Array.from({ length: URINE_SHADES }, (_, i) => (
          <Chip key={i} label={String(i + 1)} selected={a.urine === i} onPress={() => set('urine', a.urine === i ? undefined : i)} testID={`signal-urine-${i + 1}`} />
        ))}
      </View>
      <KitText size="subhead" role="bodySemi" header>{t('add.signal.mood')}</KitText>
      <View style={styles.chips}>
        {MOODS.map((m, i) => <Chip key={m} label={t(`home.mood.${m}`)} selected={a.mood === i} onPress={() => set('mood', a.mood === i ? undefined : i)} />)}
      </View>
      <TextField label={t('add.signal.note')} value={a.note ?? ''} onChangeText={(v) => set('note', v)} maxLength={NOTE_MAX} multiline />
      {count ? (
        <View style={styles.tips} accessibilityLiveRegion="polite">
          <KitText size="subhead" role="bodySemi">{t('add.signal.tipsTitle')}</KitText>
          {signalTips(a).map((tip) => <Alert key={tip.code} tone={TONE[tip.tone]} title={t(`add.signal.tips.${tip.code}`)} />)}
          <KitText size="caption" tone="text3">{t('add.signal.notMedical')}</KitText>
        </View>
      ) : null}
      <Button full label={t('add.signal.save')} disabled={!count} onPress={() => onSave([{ table: 'feel', answers: a, at: null }])} testID="signal-save" />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 16 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, tips: { gap: 8 }, row: { gap: 8 } });
