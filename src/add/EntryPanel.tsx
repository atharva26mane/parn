import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { Button, Chip, Icons, KitText, Tappable, TextField } from '../components/kit';
import { addFav, favUsed, findFav, getDb, LIMITS, recentLines, removeFav, type FavMeal, type Meal } from '../db';
import { getAiOn } from '../ai/aiPrefs';
import type { Invoke } from '../ai/client';
import { haptic } from '../lib/haptics';
import { dayKey } from '../lib/day';
import { resolveTodayTime, shiftKey } from '../lib/water';
import { inputErrorText } from '../components/inputError';
import { detectCategory, findCategory, localCat, visibleCategories, type Category, type CategoryState } from '../logic/categories';
import type { WaterUnits } from '../logic/waterParse';
import type { SaveOp } from '../home/cardSave';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { aiSort, appInvoke } from './aiSort';
import { againList, entryOp, nowHHMM, type AgainItem } from './entry';

/** A category's name: your own name, or the built-in one in your language. */
export function catName(t: (k: string) => string, c: Category): string {
  return c.name ?? t(`categories.${c.id}.name`);
}

/** DLN's placeholder for a category forced from a card: "<Name>: <hint>", or "Type a line". */
export function forcedPlaceholder(t: TFunction, c: Category | undefined): string {
  if (!c) return t('add.entry.typeLine');
  const hint = c.hint ?? (c.custom ? '' : t(`categories.${c.id}.hint`, { defaultValue: '' }));
  return hint ? t('add.entry.forcedHint', { name: catName(t, c), hint }) : t('add.entry.typeLine');
}

const toDate = (hhmm: string) => {
  const d = new Date();
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
};

type Props = {
  userId: string;
  units: WaterUnits;
  /** The visible categories, with your names and words. */
  st: CategoryState;
  /** The category picked first (Log by category, or Food from a check-in card). */
  pick?: string;
  /** The category came from outside the sheet (a card's +): Again lists only its lines and the box hints at it. */
  forced?: boolean;
  meal?: Meal;
  busy?: boolean;
  /** Your favourite meals, most used first. */
  favs?: FavMeal[];
  /** The AI call for sorting (AI help on only); the app's own AI function when left out. */
  invoke?: Invoke;
  onSave: (ops: SaveOp[], note?: string) => void;
  onCancel: () => void;
};

/**
 * Daily Log Next's Add entry: "What happened?", the favourite star and favourite meals, Again chips (your most used
 * lines), the category picked by your words until you pick one, the time, and Cancel / Save. With AI help on, Save asks
 * the AI to sort a line the words cannot place; its pick shows as a suggestion, and nothing saves until you tap.
 */
export function EntryPanel({ userId, units, st, pick, forced, meal, busy, favs = [], invoke, onSave, onCancel }: Props) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const cats = visibleCategories(st);
  const [opened] = useState(() => nowHHMM(new Date()));
  const [text, setText] = useState('');
  const [cat, setCat] = useState(pick ?? 'food');
  const [locked, setLocked] = useState(!!pick);
  const [auto, setAuto] = useState(!pick);
  const [time, setTime] = useState(opened);
  const [picker, setPicker] = useState(false);
  const [textError, setTextError] = useState<string | undefined>();
  const [timeError, setTimeError] = useState<string | undefined>();
  const [again, setAgain] = useState<AgainItem[]>([]);
  const [aiOn, setAiOn] = useState(false);
  const [sorting, setSorting] = useState(false);
  // The AI's pick, waiting for a tap (Parn rule 3), or why it could not pick.
  const [suggest, setSuggest] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  // Favourite meals (Daily Log Next's star under a food line): the id when the typed meal is saved as one.
  const [fav, setFav] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const today = dayKey(new Date());
    void getDb()
      .then((db) => recentLines(db, userId, shiftKey(today, -59)))
      .then((lines) => { if (live) setAgain(againList(lines, forced ? pick : null)); })
      .catch(() => undefined);
    void getDb()
      .then((db) => getAiOn(db, userId))
      .then((on) => { if (live) setAiOn(on); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [forced, pick, userId]);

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

  const pickCat = (id: string) => { setCat(id); setLocked(true); setAuto(false); setTextError(undefined); setSuggest(null); setAiNote(null); };
  const type = (v: string) => {
    setText(v);
    setTextError(undefined);
    setSuggest(null);
    if (!locked) { setCat(detectCategory(v, st)); setAuto(true); }
  };
  const fill = (line: string, id: string) => { haptic.tick(); setText(line); pickCat(id); };

  /** Saves with this category (the one shown, or the AI's once tapped). */
  const finish = (c: string, note?: string) => {
    const now = new Date();
    let at: Date | null = null;
    if (time !== opened) {
      const r = resolveTodayTime(time, now);
      if (!r.ok) { setTimeError(inputErrorText(t, r.error)); return; }
      at = r.value;
    }
    const r = entryOp(c, text, at, now, units, c === 'food' ? meal : undefined);
    if ('error' in r) { setTextError(t('add.entry.waterAmount')); return; }
    if (fav && c === 'food') void getDb().then((db) => favUsed(db, userId, fav)).catch(() => undefined);
    onSave([r.op], note);
  };

  const save = async () => {
    if (busy || sorting) return;
    if (!text.trim()) { setTextError(t('add.form.required')); return; }
    if (time !== opened) {
      const r = resolveTodayTime(time, new Date());
      if (!r.ok) { setTimeError(inputErrorText(t, r.error)); return; }
    }
    // DLN sortOnSave: only a new line, not picked by hand, with AI on, that the words alone do not place.
    if (!locked && aiOn && !localCat(text, st)) {
      setSorting(true);
      const a = await aiSort(invoke ?? appInvoke(), text.trim(), st, t).catch(() => ({ why: 'down' as const }));
      setSorting(false);
      if ('cat' in a) {
        setSuggest(a.cat);
        return;
      }
      if (a.why === 'unsure') {
        setLocked(true);
        setAuto(false);
        setAiNote(t('add.entry.aiUnsure'));
        return;
      }
      finish(cat, t('add.entry.aiDown'));
      return;
    }
    finish(cat);
  };

  const tag = locked ? '' : aiOn && !text.trim() ? t('add.entry.aiPick') : auto ? t('add.entry.auto') : '';
  const placeholder = forced && pick ? forcedPlaceholder(t, findCategory(st, pick)) : t('add.entry.placeholder');
  const suggested = suggest ? findCategory(st, suggest) : undefined;
  const current = findCategory(st, cat);

  return (
    <View style={styles.wrap}>
      <TextField label={t('add.entry.what')} value={text} onChangeText={type} placeholder={placeholder} maxLength={LIMITS.entry} error={textError} onSubmitEditing={() => void save()} testID="entry-text" />
      {isFood ? (
        <View style={styles.start}>
          <Button small variant={shownFav ? 'secondary' : 'ghost'} icon={Icons.Star} label={t(shownFav ? 'track.fav.saved' : 'track.fav.add')} onPress={() => void toggleFav()} testID="entry-fav" />
        </View>
      ) : null}
      {cat === 'food' && favs.length ? (
        <View style={styles.field} testID="entry-favs">
          <KitText size="label" role="bodySemi" tone="text2">{t('add.entry.favs')}</KitText>
          <View style={styles.chips}>
            {favs.map((f) => <Chip key={f.id} label={f.text} onPress={() => fill(f.text, 'food')} testID={`entry-fav-${f.id}`} />)}
          </View>
        </View>
      ) : null}
      {again.length ? (
        <View style={styles.field} testID="entry-again">
          <KitText size="label" role="bodySemi" tone="text2">{t('add.entry.again')}</KitText>
          <View style={styles.chips}>
            {again.map((it, i) => (
              <Chip key={`${it.cat}|${it.text}`} label={it.text} onPress={() => fill(it.text, it.cat)} testID={`entry-again-${i}`} />
            ))}
          </View>
        </View>
      ) : null}
      <View style={styles.field}>
        <KitText size="label" role="bodySemi" tone="text2">
          {t('add.entry.category')}
          {tag ? <KitText size="label" role="bodyBold" tone="text2">{` ${tag}`}</KitText> : null}
        </KitText>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {cats.map((c) => (
            <Chip key={c.id} label={catName(t, c)} selected={locked && c.id === cat} onPress={() => pickCat(c.id)} testID={`entry-cat-${c.id}`} />
          ))}
        </View>
        {aiNote ? <View accessibilityLiveRegion="polite"><KitText size="label" tone="text2">{aiNote}</KitText></View> : null}
      </View>
      {suggested ? (
        <View style={[styles.suggest, { backgroundColor: colors.accentSoft, borderRadius: radius.card }]} accessibilityLiveRegion="polite" testID="entry-ai-suggest">
          <KitText role="bodyBold">{t('add.entry.aiSuggest', { name: catName(t, suggested) })}</KitText>
          <KitText size="label" tone="text2">{t('add.entry.aiSuggestSub')}</KitText>
          <View style={styles.suggestBtns}>
            <Button small label={t('add.entry.saveAs', { name: catName(t, suggested) })} onPress={() => { setCat(suggested.id); finish(suggested.id); }} testID="entry-ai-use" />
            {current && current.id !== suggested.id ? <Button small variant="outline" label={t('add.entry.saveAs', { name: catName(t, current) })} onPress={() => finish(current.id)} testID="entry-ai-keep" /> : null}
          </View>
        </View>
      ) : null}
      <View style={styles.field}>
        <KitText size="label" role="bodySemi" tone="text2">{t('add.entry.time')}</KitText>
        <Tappable label={t('add.entry.timeValue', { time })} onPress={() => setPicker(true)} pressedStyle={{ backgroundColor: colors.surfacePress }} style={[styles.time, { backgroundColor: colors.surface2, borderRadius: radius.input }]} testID="entry-time">
          <KitText tabular style={styles.grow}>{time}</KitText>
          <Icons.ClockIcon color={colors.text2} size={size.iconSm} />
        </Tappable>
        {timeError ? <View accessibilityRole="alert" accessibilityLiveRegion="assertive"><KitText size="label" tone="bad">{timeError}</KitText></View> : null}
      </View>
      <View style={styles.actions}>
        <View style={styles.grow}><Button full variant="outline" label={t('add.entry.cancel')} onPress={onCancel} testID="entry-cancel" /></View>
        <View style={styles.grow}><Button full label={sorting ? t('add.entry.sorting') : t('add.entry.save')} disabled={sorting} onPress={() => void save()} loading={busy} testID="entry-save" /></View>
      </View>
      {picker ? (
        <DateTimePicker
          value={toDate(time)}
          mode="time"
          is24Hour
          onChange={(_, date) => {
            setPicker(false);
            if (!date) return;
            setTime(`${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`);
            setTimeError(undefined);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  field: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  start: { alignItems: 'flex-start' },
  time: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: size.control, paddingHorizontal: 16 },
  suggest: { padding: 16, gap: 8 },
  suggestBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
