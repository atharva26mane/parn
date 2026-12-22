// Settings → AI, from Daily Log Next's AiSettingsSheet: whether AI help is on, the personality, starter ideas,
// the check-in cards, and "Check my AI access". Read aloud and "Save water right away" are left out
// (docs/decisions.md: Parn's AI never saves without a tap, and read aloud needs a speech package).
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Icons, KitText, SettingsGroup, SettingsRow, SettingsText } from '../components/kit';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { getDb } from '../db';
import { haptic } from '../lib/haptics';
import { callAi, type Invoke } from '../ai/client';
import { getAiStarters, getAiTone, setAiStarters, setAiTone } from '../ai/aiPrefs';
import { TONES, type ToneId } from '../dln/ai/tone';
import { deleteMemory, listMemory, type MemoryNote } from '../db/aiMemory';

export type CheckInSwitch = { key: string; title: string; sub: string; on: boolean; onChange: (on: boolean) => void };
type Line = { ok: boolean; text: string };
const TEST_TIMEOUT_MS = 12000;

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  email: string;
  aiOn: boolean;
  onToggleAi: (on: boolean) => void;
  /** The check-in switches, kept by Settings (the main switch first, then one per check-in while it is on). */
  checkIns: CheckInSwitch[];
  invoke?: Invoke;
};

export function AiSheet({ visible, onClose, userId, email, aiOn, onToggleAi, checkIns, invoke }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [tone, setToneState] = useState<ToneId>('calm');
  const [starters, setStartersState] = useState(true);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<MemoryNote[]>([]);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    void getDb().then(async (db) => {
      const [tn, st, mem] = await Promise.all([getAiTone(db, userId), getAiStarters(db, userId), listMemory(db, userId).catch(() => [])]);
      if (live) { setToneState(tn); setStartersState(st); setNotes(mem); setLines(null); }
    }).catch(() => undefined);
    return () => { live = false; };
  }, [visible, userId]);

  const pickTone = async (next: ToneId) => {
    haptic.tick();
    setToneState(next);
    await setAiTone(await getDb(), userId, next);
  };
  const flipStarters = async (on: boolean) => {
    setStartersState(on);
    await setAiStarters(await getDb(), userId, on);
  };

  /** What the AI remembers: each note can be removed (Daily Log Next's memory page). */
  const forget = async (id: string) => {
    haptic.warn();
    const db = await getDb();
    await deleteMemory(db, userId, id);
    setNotes(await listMemory(db, userId));
  };

  // Daily Log Next's "Check my AI access": who is signed in, whether AI is on, then one tiny real call.
  const check = async () => {
    setBusy(true);
    const out: Line[] = [
      email ? { ok: true, text: t('aiSettings.diag.signedIn', { email }) } : { ok: false, text: t('aiSettings.diag.signedOut') },
      { ok: aiOn, text: t(aiOn ? 'aiSettings.diag.on' : 'aiSettings.diag.off') },
    ];
    setLines([...out, { ok: true, text: t('aiSettings.diag.testing') }]);
    if (email && aiOn && invoke) {
      const started = Date.now();
      const answer = await callAi(invoke, { contents: [{ role: 'user', parts: [{ text: 'Reply with the single word ok.' }] }] }, TEST_TIMEOUT_MS);
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      out.push('why' in answer ? { ok: false, text: t('aiSettings.diag.failed', { why: t(`ai.errors.${answer.why}`) }) } : { ok: true, text: t('aiSettings.diag.worked', { secs }) });
    }
    setLines(out);
    setBusy(false);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('aiSettings.title')} testID="ai-sheet">
      <View style={s.body}>
        <KitText size="label" tone="text2">{t('aiSettings.intro')}</KitText>
        <SettingsGroup testID="ai-group-main" style={s.flush}>
          <SettingsRow kind="switch" title={t('ai.settingRow')} description={t(aiOn ? 'aiSettings.statusOn' : 'aiSettings.statusOff')} icon={Icons.Sparkle} checked={aiOn} onChange={onToggleAi} testID="ai-on" />
        </SettingsGroup>
        {/* Daily Log Next: the Personality heading, the note under it, then the choices. */}
        <View style={s.block}>
          <KitText size="label" role="bodyBold" tone="text2" header style={s.h3}>{t('aiSettings.personality')}</KitText>
          <KitText size="label" tone="text2">{t('aiSettings.personalityNote')}</KitText>
          <SettingsGroup testID="ai-tones" style={s.flush}>
            {TONES.map((k) => (
              <SettingsRow
                key={k}
                kind="custom"
                title={t(`aiSettings.tone.${k}.name`)}
                description={t(`aiSettings.tone.${k}.desc`)}
                hint={k === tone ? t('aiSettings.picked') : t(`aiSettings.tone.${k}.desc`)}
                onPress={() => void pickTone(k)}
                right={<View style={s.pick}>{k === tone ? <Icons.CheckCircle size={size.iconMd} color={colors.accent} weight="fill" /> : null}</View>}
                testID={`ai-tone-${k}`}
              />
            ))}
          </SettingsGroup>
        </View>
        <SettingsGroup title={t('aiSettings.chat')} testID="ai-group-chat" style={s.flush}>
          <SettingsRow kind="switch" title={t('aiSettings.starters')} description={t('aiSettings.startersSub')} checked={starters} onChange={(on) => void flipStarters(on)} testID="ai-starters" />
        </SettingsGroup>
        <View style={s.block}>
          <SettingsGroup title={t('aiSettings.memory.title')} testID="ai-group-memory" style={s.flush}>
            {notes.length ? notes.map((n) => (
              <SettingsText key={n.id}>
                <View style={s.note}>
                  <KitText style={s.grow}>{n.text}</KitText>
                  <Button small variant="ghost" label={t('aiSettings.memory.remove')} hint={t('aiSettings.memory.removeHint', { text: n.text })} onPress={() => void forget(n.id)} testID={`ai-memory-remove-${n.id}`} />
                </View>
              </SettingsText>
            )) : <SettingsText text={t('aiSettings.memory.empty')} testID="ai-memory-empty" />}
          </SettingsGroup>
          <KitText size="label" tone="text3">{t('aiSettings.memory.note')}</KitText>
        </View>
        <SettingsGroup title={t('aiSettings.checkins')} testID="ai-group-checkins" style={s.flush}>
          {checkIns.map((c) => <SettingsRow key={c.key} kind="switch" title={c.title} description={c.sub} checked={c.on} onChange={c.onChange} testID={`ai-${c.key}`} />)}
        </SettingsGroup>
        {lines ? (
          <View style={s.diag} testID="ai-diag">
            {lines.map((l, i) => (
              <KitText key={i} size="label" tone={l.ok ? 'good' : 'bad'}>{t(l.ok ? 'aiSettings.diag.ok' : 'aiSettings.diag.problem', { text: l.text })}</KitText>
            ))}
          </View>
        ) : null}
        <Button variant="secondary" full icon={Icons.Info} label={t('aiSettings.check')} onPress={() => void check()} disabled={busy} testID="ai-check" />
      </View>
    </BottomSheet>
  );
}

const s = StyleSheet.create({
  body: { gap: 16, paddingBottom: 8 },
  block: { gap: 8 },
  h3: { marginHorizontal: 16 },
  flush: { marginBottom: 0 },
  pick: { width: size.iconMd, alignItems: 'center' },
  diag: { gap: 4 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
});
