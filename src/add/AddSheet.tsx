import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AIInputBar, Alert, BottomSheet, Button, Card, Chip, Divider, Icons, KitText, TileGrid, useToast, type Tile } from '../components/kit';
import type { Icon } from '../components/kit/icons';
import { getDb, getWaterUnits, type Meal } from '../db';
import { haptic } from '../lib/haptics';
import { useTheme } from '../theme';
import { useTodayKey } from '../lib/useTodayKey';
import type { LoggedResult } from '../lib/waterActions';
import { DEFAULT_UNITS, type WaterUnits } from '../lib/water';
import { localParse } from '../logic/localParse';
import { waterUnits } from '../logic/waterParse';
import { saveOp, type SaveOp } from '../home/cardSave';
import { saveOps, undoSaved } from '../home/saveCards';
import { describeOp, notSureText } from './describe';
import { WaterPanel } from './WaterPanel';
import { ActivityPanel, FoodPanel, MedicinePanel, NotePanel, SleepPanel, TodoPanel } from './FormPanels';
import { SignalPanel } from './SignalPanel';
import { MealLinkEdit } from '../reminders/MealLinkEdit';

export type AddPanel = 'water' | 'food' | 'meds' | 'activity' | 'sleep' | 'signal' | 'note' | 'todo';
export type AddTarget = { panel: AddPanel; meal?: Meal };

type Props = {
  visible: boolean;
  userId: string;
  onClose: () => void;
  onLogged: (result: LoggedResult) => void;
  /** Opens the chat, with the words the reader could not read when there are some. */
  onOpenChat?: (text?: string) => void;
  /** Open straight on one panel, for example Food for lunch from a check-in card. */
  target?: AddTarget | null;
};

const ICON: Record<SaveOp['table'], { icon: Icon; color: 'catWater' | 'catFood' | 'catMeds' | 'catMove' | 'catMood' | 'catSleep' | 'accent' }> = {
  water: { icon: Icons.Drop, color: 'catWater' },
  food: { icon: Icons.ForkKnife, color: 'catFood' },
  supplement: { icon: Icons.Pill, color: 'catMeds' },
  activity: { icon: Icons.Walk, color: 'catMove' },
  note: { icon: Icons.NoteIcon, color: 'catMood' },
  sleep: { icon: Icons.Moon, color: 'catSleep' },
  feel: { icon: Icons.Heartbeat, color: 'catMood' },
  todo: { icon: Icons.ListChecks, color: 'accent' },
  reminder: { icon: Icons.Bell, color: 'accent' },
};

const SUGGEST = ['glass', 'lunch', 'walk', 'remind'] as const;
// The reader understands English and Hinglish words, so the examples it reads stay in English; the chip label is translated.
const SUGGEST_TEXT: Record<(typeof SUGGEST)[number], string> = { glass: '2 glasses of water', lunch: 'Dal rice for lunch', walk: 'Walked 20 min', remind: 'Remind me at 9 pm to take my vitamins' };

/**
 * Daily Log's "Add to today" sheet: an Ask bar on top (read by simple rules now, no AI call), ready-made examples,
 * then a tile for each kind of log. Whatever it saves gets a 5-second undo.
 */
export function AddSheet({ visible, userId, onClose, onLogged, onOpenChat, target }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const { colors } = useTheme();
  const today = useTodayKey();
  const [panel, setPanel] = useState<AddPanel | null>(null);
  const [meal, setMeal] = useState<Meal | undefined>();
  const [ops, setOps] = useState<SaveOp[] | null>(null);
  const [notSure, setNotSure] = useState<string | null>(null);
  const [asked, setAsked] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [units, setUnits] = useState<WaterUnits>({ ...DEFAULT_UNITS });

  // Each time the sheet opens: start clean (or on the asked-for panel) and load the saved cup sizes for the reader.
  const [prevVisible, setPrevVisible] = useState(false);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setPanel(target?.panel ?? null);
      setMeal(target?.meal);
      setOps(null);
      setNotSure(null);
      setFailed(false);
    }
  }
  useEffect(() => {
    if (!visible) return;
    let live = true;
    void getDb().then((db) => getWaterUnits(db, userId)).then((u) => { if (live) setUnits(u); }).catch(() => undefined);
    return () => { live = false; };
  }, [userId, visible]);

  const ask = (text: string) => {
    setAsked(text);
    const r = localParse(text, { today, units: waterUnits(units), now: new Date() });
    setFailed(false);
    if (r.sure) {
      setNotSure(null);
      setOps(r.items.map((c) => saveOp(c, new Date())));
      haptic.tick();
    } else {
      setOps(null);
      setNotSure(notSureText(t, r.why));
      haptic.warn();
    }
  };

  const save = async (list: SaveOp[]) => {
    if (busy || !list.length) return;
    setBusy(true);
    try {
      const saved = await saveOps(userId, list);
      haptic.success();
      onClose();
      toast({
        message: list.length === 1 ? t('add.saved.one', { what: describeOp(t, list[0]).title }) : t('add.saved.many', { count: list.length }),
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

  const open = (p: AddPanel) => () => { setPanel(p); setOps(null); setNotSure(null); };
  const tiles: Tile[] = [
    { key: 'water', label: t('add.tiles.water'), icon: Icons.Drop, color: 'catWater', onPress: open('water') },
    { key: 'food', label: t('add.tiles.food'), icon: Icons.ForkKnife, color: 'catFood', onPress: open('food') },
    { key: 'meds', label: t('add.tiles.meds'), icon: Icons.Pill, color: 'catMeds', onPress: open('meds') },
    { key: 'activity', label: t('add.tiles.activity'), icon: Icons.Walk, color: 'catMove', onPress: open('activity') },
    { key: 'sleep', label: t('add.tiles.sleep'), icon: Icons.Moon, color: 'catMood', onPress: open('sleep') },
    { key: 'signal', label: t('add.tiles.signal'), icon: Icons.Heartbeat, color: 'catMood', onPress: open('signal') },
    { key: 'note', label: t('add.tiles.note'), icon: Icons.NoteIcon, color: 'accent', onPress: open('note') },
    { key: 'todo', label: t('add.tiles.todo'), icon: Icons.ListChecks, color: 'accent', onPress: open('todo') },
  ];

  const body = () => {
    switch (panel) {
      case 'water': return <WaterPanel userId={userId} onLogged={onLogged} onDone={onClose} />;
      case 'food': return <FoodPanel meal={meal} onSave={(l) => void save(l)} />;
      case 'meds': return <MedicinePanel onSave={(l) => void save(l)} />;
      case 'activity': return <ActivityPanel onSave={(l) => void save(l)} />;
      case 'sleep': return <SleepPanel onSave={(l) => void save(l)} />;
      case 'signal': return <SignalPanel onSave={(l) => void save(l)} />;
      case 'note': return <NotePanel onSave={(l) => void save(l)} />;
      case 'todo': return <TodoPanel onSave={(l) => void save(l)} />;
      default: return null;
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={panel ? t(`add.tiles.${panel}`) : t('add.title')} testID="add-sheet">
      <View style={styles.wrap}>
        {panel ? (
          <>
            <View style={styles.back}><Button small variant="ghost" label={t('add.back')} onPress={() => setPanel(null)} testID="add-back" /></View>
            {body()}
          </>
        ) : (
          <>
            <AIInputBar onSend={ask} busy={busy} placeholder={t('add.askPlaceholder')} testID="add-ask" />
            {notSure ? <Alert tone="accent" title={notSure} text={t('add.notSureHint')} onClose={() => setNotSure(null)} actions={onOpenChat ? <Button small variant="secondary" label={t('ai.open')} onPress={() => { onClose(); onOpenChat(asked); }} testID="add-ask-chat" /> : undefined} testID="add-not-sure" /> : null}
            {ops ? (
              <Card title={t('add.confirm.title')} testID="add-confirm">
                {ops.map((op, i) => {
                  const d = describeOp(t, op);
                  const look = ICON[op.table];
                  return (
                    <View key={i}>
                      {i ? <Divider /> : null}
                      <View style={styles.op}>
                        <look.icon size={24} color={colors[look.color]} />
                        <View style={styles.opText}>
                          <KitText size="subhead" role="bodySemi">{d.title}</KitText>
                          {d.sub ? <KitText size="caption" tone="text2">{d.sub}</KitText> : null}
                        </View>
                      </View>
                      {op.table === 'reminder' && op.link ? (
                        <MealLinkEdit link={op.link} onChange={(link) => setOps(ops.map((o, j) => (j === i && o.table === 'reminder' ? { ...o, link } : o)))} testID={`add-meal-link-${i}`} />
                      ) : null}
                    </View>
                  );
                })}
                <View style={styles.actions}>
                  <Button label={ops.length === 1 ? t('add.confirm.addOne') : t('add.confirm.addAll', { count: ops.length })} onPress={() => void save(ops)} loading={busy} testID="add-confirm-yes" />
                  <Button variant="ghost" label={t('add.confirm.cancel')} onPress={() => setOps(null)} />
                </View>
              </Card>
            ) : null}
            {failed ? <Alert tone="warn" title={t('water.saveFailed')} /> : null}
            {!ops ? (
              <View style={styles.chips}>
                {onOpenChat ? <Chip variant="suggest" icon={Icons.Sparkle} label={t('ai.open')} onPress={() => { onClose(); onOpenChat(); }} testID="add-open-chat" /> : null}
                {SUGGEST.map((s) => <Chip key={s} variant="suggest" icon={Icons.Sparkle} label={t(`add.suggest.${s}`)} onPress={() => ask(SUGGEST_TEXT[s])} testID={`add-suggest-${s}`} />)}
              </View>
            ) : null}
            <KitText size="subhead" role="bodySemi" header>{t('add.byCategory')}</KitText>
            <TileGrid tiles={tiles} />
          </>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, paddingBottom: 8 },
  back: { alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  op: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  opText: { flex: 1, gap: 4 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
});
