import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { QuickTiles } from './QuickTiles';
import type { PlusTileId } from './tiles';
import { useTranslation } from 'react-i18next';
import { AIInputBar, Alert, BottomSheet, Button, Chip, Glyph, Icons, KitText, RowCard, Tappable, useToast, type Tile } from '../components/kit';
import { useTheme } from '../theme/core';
import { size as kitSize } from '../theme/tokens';
import type { IconProps } from '../components/kit/icons';
import type { Invoke } from '../ai/client';
import { AiMark } from '../components/AiMark';
import { getDb, getWaterUnits, type Meal, favUsed, listFavs, type FavMeal } from '../db';
import { haptic } from '../lib/haptics';
import { loadPlan } from '../lib/planData';
import { logWater, type LoggedResult } from '../lib/waterActions';
import { DEFAULT_UNITS, waterUnits, type WaterUnits } from '../logic/waterParse';
import { categoryColor, visibleCategories } from '../logic/categories';
import { useCategories } from '../settings/categories';
import type { SaveOp } from '../home/cardSave';
import { saveOps, undoSaved } from '../home/saveCards';
import { describeOp } from './describe';
import { WaterPanel } from './WaterPanel';
import { SignalPanel } from './SignalPanel';
import { EntryPanel, catName } from './EntryPanel';
import { WeightForm } from '../track/WeightForm';
import { CafRow } from '../track/CafPanel';
import { mealFor } from '../home/cardSave';

export type AddPanel = 'entry' | 'signal' | 'water' | 'weight';
/** Open straight on one part: Add entry (a category picked first), Food for a meal (a check-in card), Track signal, Water. */
export type AddTarget = { panel: 'entry'; pick?: string } | { panel: 'food'; meal?: Meal } | { panel: 'signal' } | { panel: 'water' } | { panel: 'weight' };

type Props = {
  visible: boolean;
  userId: string;
  onClose: () => void;
  onLogged: (result: LoggedResult) => void;
  /** Opens the chat, with the words typed or the suggestion tapped when there are some. */
  onOpenChat?: (text?: string) => void;
  /** The mic in the Ask bar: opens the chat already listening (DLN ui.open('ai', { mic: true })). */
  onOpenVoice?: () => void;
  onOpenTodos?: () => void;
  /** Reminders; 'add' opens them at the add form (the Reminder tile, as in DLN). */
  onOpenReminders?: (at?: 'add') => void;
  onOpenCheckIn?: () => void;
  onOpenPlans?: () => void;
  /** Opens Medicines or Habits on Home. */
  onOpenTrack?: (which: 'meds' | 'habits') => void;
  target?: AddTarget | null;
  /** The AI call for Add entry's category pick (AI help on only); the app's own AI function when left out. */
  invoke?: Invoke;
};

/** Daily Log Next's suggestions under the Ask bar; each one goes to the chat as written. */
const SUGG = ['water', 'todo', 'vitamins', 'sleep', 'day'] as const;
/** Daily Log Next's nextSip when the plan has none. */
const SIP_FALLBACK = 250;

/** DLN's coffee cup for the Caffeine tile. */
const Coffee = (p: IconProps) => <Glyph name="coffee" {...p} />;

type Open = { panel: AddPanel | null; pick?: string; forced?: boolean; meal?: Meal };
const fromTarget = (target?: AddTarget | null): Open => {
  if (!target) return { panel: null };
  // A category asked for from outside the sheet (a card's +) is forced, as DLN's { cat }.
  if (target.panel === 'food') return { panel: 'entry', pick: 'food', forced: true, meal: target.meal };
  if (target.panel === 'entry') return { panel: 'entry', pick: target.pick, forced: !!target.pick };
  if (target.panel === 'weight') return { panel: 'weight' };
  return { panel: target.panel };
};

/**
 * Daily Log Next's + sheet: Ask AI with suggestions, the Track signal card, Quick tiles and Log by category.
 * Add entry and Track signal open inside the sheet. Whatever it saves gets a 5-second undo.
 */
export function AddSheet({ visible, userId, onClose, onLogged, onOpenChat, onOpenVoice, onOpenTodos, onOpenReminders, onOpenCheckIn, onOpenPlans, onOpenTrack, target, invoke }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [open, setOpen] = useState<Open>({ panel: null });
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });
  const [sip, setSip] = useState(SIP_FALLBACK);
  const [favs, setFavs] = useState<FavMeal[]>([]);
  const [cafOpen, setCafOpen] = useState(false);
  // Your categories (Settings > Categories): renamed, hidden and your own show in the chips and in Add entry.
  const st = useCategories(userId).state;

  // Each time the sheet opens: start clean (or on the asked-for part).
  const [prevVisible, setPrevVisible] = useState(false);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setOpen(fromTarget(target));
      setFailed(false);
      setCafOpen(false);
    }
  }
  useEffect(() => {
    if (!visible) return;
    let live = true;
    haptic.tick();
    void getDb()
      .then(async (db) => {
        const u = await getWaterUnits(db, userId);
        if (live) setUnits(waterUnits(u));
        const f = await listFavs(db, userId).catch(() => []);
        if (live) setFavs(f);
        const { plan } = await loadPlan(db, userId, new Date());
        if (live) setSip(plan.nextSip && plan.nextSip.ml > 0 ? Math.round(plan.nextSip.ml) : SIP_FALLBACK);
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [userId, visible]);

  const save = async (list: SaveOp[], note?: string) => {
    if (busy || !list.length) return;
    setBusy(true);
    try {
      const saved = await saveOps(userId, list);
      haptic.success();
      onClose();
      toast({
        message: note ?? (list.length === 1 ? t('add.saved.one', { what: describeOp(t, list[0]).title }) : t('add.saved.many', { count: list.length })),
        kind: 'success',
        actionLabel: t('home.undo'),
        onAction: () => void undoSaved(userId, saved),
      });
    } catch {
      setFailed(true);
      haptic.warn();
    } finally {
      setBusy(false);
    }
  };

  /** A favourite meal: logged now as food, with the usual undo, and counted as one more use. */
  const logFav = async (f: FavMeal) => {
    await save([{ table: 'food', meal: mealFor(f.text, new Date()), text: f.text, at: null }]);
    void getDb().then((db) => favUsed(db, userId, f.id)).catch(() => undefined);
  };

  /** Close the sheet, then go on (another sheet, a tab or the chat). */
  const then = (go: () => void) => () => { onClose(); go(); };

  const logSip = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await logWater(userId, sip, undefined, { quick: true });
      haptic.success();
      onClose();
      onLogged(result);
    } catch {
      setFailed(true);
      haptic.warn();
    } finally {
      setBusy(false);
    }
  };

  const tiles: Partial<Record<PlusTileId, Tile>> = {
    water: { key: 'water', label: t('add.quickTiles.water'), sub: t('add.quickTiles.ml', { ml: sip }), icon: Icons.Drop, color: 'catWater', onPress: () => void logSip() },
    entry: { key: 'entry', label: t('add.quickTiles.entry'), icon: Icons.PencilSimple, color: 'accent', onPress: () => setOpen({ panel: 'entry' }) },
    weight: { key: 'weight', label: t('add.quickTiles.weight'), icon: Icons.Scales, color: 'catBody', onPress: () => setOpen({ panel: 'weight' }) },
    caffeine: { key: 'caffeine', label: t('add.quickTiles.caffeine'), icon: Coffee, color: 'catFood', hint: t('add.caf.hint'), onPress: () => { haptic.tick(); setCafOpen((o) => !o); } },
  };
  if (onOpenPlans) tiles.plans = { key: 'plans', label: t('add.quickTiles.plans'), icon: Icons.Target, color: 'accent', onPress: then(onOpenPlans) };
  if (onOpenTodos) tiles.todo = { key: 'todo', label: t('add.quickTiles.todo'), icon: Icons.ListChecks, color: 'catMove', onPress: then(onOpenTodos) };
  if (onOpenReminders) tiles.reminder = { key: 'reminder', label: t('add.quickTiles.reminder'), icon: Icons.Bell, color: 'catFood', onPress: then(() => onOpenReminders('add')) };
  if (onOpenCheckIn) tiles.checkin = { key: 'checkin', label: t('add.quickTiles.checkin'), icon: Icons.Check, color: 'catMood', onPress: then(onOpenCheckIn) };
  if (onOpenTrack) {
    tiles.meds = { key: 'meds', label: t('add.quickTiles.meds'), icon: Icons.Pill, color: 'catMeds', onPress: then(() => onOpenTrack('meds')) };
    tiles.habits = { key: 'habits', label: t('add.quickTiles.habits'), icon: Icons.Star, color: 'accent', onPress: then(() => onOpenTrack('habits')) };
  }

  const TITLES: Record<AddPanel, string> = { entry: 'add.entry.title', signal: 'add.track.title', water: 'add.quickTiles.water', weight: 'track.weight.title' };
  const title = open.panel ? t(TITLES[open.panel]) : undefined;

  const body = () => {
    switch (open.panel) {
      case 'entry':
        return <EntryPanel userId={userId} units={units} st={st} pick={open.pick} forced={open.forced} meal={open.meal} busy={busy} favs={favs} invoke={invoke} onSave={(l: SaveOp[], note?: string) => void save(l, note)} onCancel={onClose} />;
      case 'signal':
        return <SignalPanel userId={userId} onAsk={onOpenChat ? (m) => { onClose(); onOpenChat(m); } : undefined} onDone={onClose} />;
      case 'water':
        return <WaterPanel userId={userId} onLogged={onLogged} onDone={onClose} />;
      case 'weight':
        return <WeightForm userId={userId} busy={busy} onSave={(op) => void save([op])} />;
      default:
        return null;
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} testID="add-sheet" toasts>
      <View style={styles.wrap}>
        {failed ? <Alert tone="warn" title={t('water.saveFailed')} /> : null}
        {open.panel ? (
          <>
            {open.panel !== 'entry' ? <View style={styles.back}><Button small variant="ghost" label={t('add.back')} onPress={() => setOpen({ panel: null })} testID="add-back" /></View> : null}
            {body()}
          </>
        ) : (
          <>
            {onOpenChat ? (
              <View style={styles.ask}>
                <View style={styles.askTop}>
                  <AiMark />
                  <View style={styles.askText}>
                    <KitText size="subhead" role="bodyBold" header>{t('add.ask.title')}</KitText>
                    <KitText size="label" tone="text2">{t('add.ask.text')}</KitText>
                  </View>
                </View>
                <AIInputBar onSend={(v) => { onClose(); onOpenChat(v); }} onEmptySend={then(() => onOpenChat())} onMic={then(() => (onOpenVoice ? onOpenVoice() : onOpenChat()))} placeholder={t('add.ask.placeholder')} testID="add-ask" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sugg} testID="add-sugg">
                  {SUGG.map((s) => <Chip key={s} variant="suggest" label={t(`add.sugg.${s}`)} onPress={then(() => onOpenChat(t(`add.sugg.${s}`)))} testID={`add-sugg-${s}`} />)}
                </ScrollView>
              </View>
            ) : null}
            <RowCard title={t('add.track.title')} subtitle={t('add.track.sub')} icon={Icons.Thermometer} iconColor="catBody" onPress={() => setOpen({ panel: 'signal' })} testID="add-track" />
            <QuickTiles userId={userId} tiles={tiles} after={cafOpen ? <CafRow userId={userId} onSave={(op, note) => void save([op], note)} /> : null} />
            {favs.length ? (
              <>
                <KitText size="label" role="bodyBold" tone="text2" header>{t('track.fav.title')}</KitText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sugg} testID="add-favs">
                  {favs.map((f) => <Chip key={f.id} label={f.text} onPress={() => void logFav(f)} testID={`add-fav-${f.id}`} />)}
                </ScrollView>
              </>
            ) : null}
            <KitText size="label" role="bodyBold" tone="text2" header>{t('add.byCategory')}</KitText>
            <View style={styles.chips}>
              {visibleCategories(st).map((c) => (
                <CatChip key={c.id} label={catName(t, c)} color={categoryColor(st, c.id)} onPress={() => setOpen({ panel: 'entry', pick: c.id, forced: false })} testID={`add-cat-${c.id}`} />
              ))}
            </View>
          </>
        )}
      </View>
    </BottomSheet>
  );
}

/** DLN .qa-cat: a pill on the surface colour (not the grey chip), 44 tall, with the category's colour dot. */
function CatChip({ label, color, onPress, testID }: { label: string; color: string; onPress: () => void; testID: string }) {
  const { colors, radius } = useTheme();
  return (
    <Tappable label={label} onPress={onPress} hapticKind="tick" pressedStyle={{ backgroundColor: colors.surfacePress }} style={[styles.cat, { backgroundColor: colors.surface, borderRadius: radius.chip }]} testID={testID}>
      <View style={[styles.catDot, { backgroundColor: color, borderRadius: radius.pill }]} />
      <KitText size="label" role="bodySemi">{label}</KitText>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, paddingBottom: 8 },
  back: { alignItems: 'flex-start' },
  ask: { gap: 12 },
  askTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  askText: { flex: 1, gap: 4 },
  sugg: { gap: 8, paddingRight: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: kitSize.tap, paddingHorizontal: 16, paddingVertical: 8 },
  catDot: { width: kitSize.dot, height: kitSize.dot },
});
