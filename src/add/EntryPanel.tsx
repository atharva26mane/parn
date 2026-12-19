import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Chip, Icons, KitText, TextField } from '../components/kit';
import { addFav, findFav, getDb, LIMITS, recentLines, removeFav, type Meal } from '../db';
import { haptic } from '../lib/haptics';
import { dayKey } from '../lib/day';
import { resolveTodayTime, shiftKey } from '../lib/water';
import { inputErrorText } from '../components/inputError';
import { DEFAULT_STATE, detectCategory, visibleCategories, type Category } from '../logic/categories';
import type { WaterUnits } from '../logic/waterParse';
import type { SaveOp } from '../home/cardSave';
import { againList, entryOp, nowHHMM, type AgainItem } from './entry';

/** A category's name: your own name, or the built-in one in your language. */
export function catName(t: (k: string) => string, c: Category): string {
  return c.name ?? t(`categories.${c.id}.name`);
}

type Props = {
  userId: string;
  units: WaterUnits;
  /** The category picked first (Log by category, or Food from a check-in card). */
  pick?: string;
  meal?: Meal;
  busy?: boolean;
  onSave: (ops: SaveOp[]) => void;
  onCancel: () => void;
};

/**
 * Daily Log Next's Add entry: "What happened?", Again chips (your most used lines), the category picked by your
 * words until you pick one, the time, and Cancel / Save.
 */
export function EntryPanel({ userId, units, pick, meal, busy, onSave, onCancel }: Props) {
  const { t } = useTranslation();
  const st = DEFAULT_STATE;
  const cats = visibleCategories(st);
  const [opened] = useState(() => nowHHMM(new Date()));
  const [text, setText] = useState('');
  const [cat, setCat] = useState(pick ?? 'food');
  const [locked, setLocked] = useState(!!pick);
  const [auto, setAuto] = useState(!pick);
  const [time, setTime] = useState(opened);
  const [textError, setTextError] = useState<string | undefined>();
  const [timeError, setTimeError] = useState<string | undefined>();
  const [again, setAgain] = useState<AgainItem[]>([]);
  // Favourite meals (Daily Log Next's star under a food line): the id when the typed meal is saved as one.
  const [fav, setFav] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const today = dayKey(new Date());
    void getDb()
      .then((db) => recentLines(db, userId, shiftKey(today, -59)))
      .then((lines) => { if (live) setAgain(againList(lines)); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [userId]);

  useEffect(() => {
    if (cat !== 'food' || !text.trim()) return;
    let live = true;
    void getDb().then((db) => findFav(db, userId, text)).then((f) => { if (live) setFav(f?.id ?? null); }).catch(() => undefined);
    return () => { live = false; };
  }, [cat, text, userId]);

  const isFood = cat === 'food' && !!text.trim();
  const shownFav = isFood ? fav : null;
  const toggleFav = async () => {
    haptic.tick();
    const db = await getDb();
    if (shownFav) { await removeFav(db, userId, shownFav); setFav(null); }
    else setFav(await addFav(db, userId, text));
  };

  const pickCat = (id: string) => { setCat(id); setLocked(true); setAuto(false); setTextError(undefined); };
  const type = (v: string) => {
    setText(v);
    setTextError(undefined);
    if (!locked) { setCat(detectCategory(v, st)); setAuto(true); }
  };

  const save = () => {
    if (busy) return;
    if (!text.trim()) { setTextError(t('add.form.required')); return; }
    const now = new Date();
    let at: Date | null = null;
    if (time.trim() !== opened) {
      const r = resolveTodayTime(time.trim(), now);
      if (!r.ok) { setTimeError(inputErrorText(t, r.error)); return; }
      at = r.value;
    }
    const r = entryOp(cat, text, at, now, units, cat === 'food' ? meal : undefined);
    if ('error' in r) { setTextError(t('add.entry.waterAmount')); return; }
    onSave([r.op]);
  };

  return (
    <View style={styles.wrap}>
      <TextField label={t('add.entry.what')} value={text} onChangeText={type} placeholder={t('add.entry.placeholder')} maxLength={LIMITS.entry} error={textError} onSubmitEditing={save} testID="entry-text" />
      {again.length ? (
        <View style={styles.field} testID="entry-again">
          <KitText size="label" role="bodySemi" tone="text2">{t('add.entry.again')}</KitText>
          <View style={styles.chips}>
            {again.map((it, i) => (
              <Chip key={`${it.cat}|${it.text}`} label={it.text} onPress={() => { setText(it.text); pickCat(it.cat); }} testID={`entry-again-${i}`} />
            ))}
          </View>
        </View>
      ) : null}
      <View style={styles.field}>
        <KitText size="label" role="bodySemi" tone="text2">
          {t('add.entry.category')}
          {auto ? <KitText size="label" role="bodyBold" tone="text2">{` ${t('add.entry.auto')}`}</KitText> : null}
        </KitText>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {cats.map((c) => (
            <Chip key={c.id} label={catName(t, c)} selected={locked && c.id === cat} onPress={() => pickCat(c.id)} testID={`entry-cat-${c.id}`} />
          ))}
        </View>
      </View>
      {isFood ? (
        <View style={styles.star}>
          <Button small variant={shownFav ? 'secondary' : 'ghost'} icon={Icons.Star} label={t(shownFav ? 'track.fav.saved' : 'track.fav.add')} onPress={() => void toggleFav()} testID="entry-fav" />
        </View>
      ) : null}
      <TextField label={t('add.entry.time')} value={time} onChangeText={(v) => { setTime(v); setTimeError(undefined); }} placeholder="08:30" keyboardType="numbers-and-punctuation" error={timeError} testID="entry-time" />
      <View style={styles.actions}>
        <View style={styles.grow}><Button full variant="outline" label={t('add.entry.cancel')} onPress={onCancel} testID="entry-cancel" /></View>
        <View style={styles.grow}><Button full label={t('add.entry.save')} onPress={save} loading={busy} testID="entry-save" /></View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  field: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  star: { alignItems: 'flex-start' },
});
