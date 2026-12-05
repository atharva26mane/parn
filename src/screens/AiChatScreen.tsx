import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { getDb, getSetting, setSetting } from '../db';
import { mockAiService, type AiProposal, type AiService } from '../ai/service';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { useTheme } from '../theme';

type Msg = { id: string; from: 'ai' | 'me'; text: string; proposal?: AiProposal; proposalState?: 'open' | 'yes' | 'no' };
type Props = { visible: boolean; userId: string; language: string; onClose: () => void; service?: AiService; onApplyProposal?: (p: AiProposal) => void };

const CONSENT_KEY = (userId: string) => `ai.consent:${userId}`;
const SUGGESTIONS = ['water', 'plan', 'tip'] as const;

/** Full-screen AI chat. The AI may suggest; a change only happens after the person taps "Yes, do it". */
export function AiChatScreen({ visible, userId, language, onClose, service = mockAiService, onApplyProposal }: Props) {
  const { t } = useTranslation();
  const { colors, radius, font } = useTheme();
  const insets = useSafeAreaInsets();
  const [consent, setConsent] = useState<boolean | null>(null);
  const [online, setOnline] = useState(true);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const counter = useRef(0);
  const nextId = () => `m${++counter.current}`;

  useEffect(() => {
    if (!visible) return;
    void getDb().then((db) => getSetting(db, CONSENT_KEY(userId))).then((v) => setConsent(v === 'yes'));
  }, [visible, userId]);
  useEffect(() => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false)), []);

  async function agree() {
    const db = await getDb();
    await setSetting(db, CONSENT_KEY(userId), 'yes');
    setConsent(true);
  }

  async function send(message: string) {
    const clean = message.trim().slice(0, 500);
    if (!clean || busy || !online || consent !== true) return;
    setText('');
    setBusy(true);
    setMsgs((m) => [...m, { id: nextId(), from: 'me', text: clean }]);
    try {
      const reply = await service.send(clean, language);
      const body = reply.text.startsWith('mock.') ? t(`ai.${reply.text}`) : reply.text;
      setMsgs((m) => [...m, { id: nextId(), from: 'ai', text: body, proposal: reply.proposal, proposalState: reply.proposal ? 'open' : undefined }]);
    } catch {
      setMsgs((m) => [...m, { id: nextId(), from: 'ai', text: t('ai.error') }]);
    } finally {
      setBusy(false);
    }
  }

  function decide(id: string, yes: boolean) {
    setMsgs((all) => all.map((m) => (m.id === id ? { ...m, proposalState: yes ? 'yes' : 'no' } : m)));
    const proposal = msgs.find((m) => m.id === id)?.proposal;
    if (yes && proposal) onApplyProposal?.(proposal);
  }

  if (!visible) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', flex: 1 }}>{t('ai.title')}</Text>
          <Button variant="text" label={t('ai.close')} onPress={onClose} />
        </View>

        {consent === false ? (
          <Card style={styles.consent}>
            <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('body'), fontWeight: '700' }}>{t('ai.consentTitle')}</Text>
            <Text style={{ color: colors.text, fontSize: font('body') }}>{t('ai.consentBody')}</Text>
            <Button label={t('ai.consentYes')} onPress={() => void agree()} />
            <Button variant="text" label={t('ai.consentNo')} onPress={onClose} />
          </Card>
        ) : null}

        <FlatList
          data={[{ id: 'hello', from: 'ai' as const, text: t('ai.hello') }, ...msgs]}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={{ alignItems: item.from === 'me' ? 'flex-end' : 'flex-start', gap: 8 }}>
              <View style={{ maxWidth: '86%', backgroundColor: item.from === 'me' ? colors.primary : colors.surface, borderColor: colors.border, borderWidth: item.from === 'me' ? 0 : 1, borderRadius: radius.lg, padding: 12 }}>
                <Text style={{ color: item.from === 'me' ? colors.onPrimary : colors.text, fontSize: font('body') }}>{item.text}</Text>
                <Text style={{ color: item.from === 'me' ? colors.onPrimary : colors.muted, fontSize: font('caption'), marginTop: 6 }}>{item.from === 'me' ? t('ai.you') : t('ai.assistant')}</Text>
              </View>
              {item.proposal ? (
                <Card style={styles.proposal}>
                  <Text style={{ color: colors.text, fontSize: font('body') }}>{t(item.proposal.summaryKey, item.proposal.params ?? {})}</Text>
                  {item.proposalState === 'open' ? (
                    <View style={styles.row}>
                      <Button label={t('ai.yes')} onPress={() => decide(item.id, true)} style={styles.flex} />
                      <Button variant="secondary" label={t('ai.no')} onPress={() => decide(item.id, false)} style={styles.flex} />
                    </View>
                  ) : <Text accessibilityLiveRegion="polite" style={{ color: colors.muted, fontSize: font('caption') }}>{item.proposalState === 'yes' ? t('ai.done') : t('ai.skipped')}</Text>}
                </Card>
              ) : null}
            </View>
          )}
          ListFooterComponent={consent === true && msgs.length === 0 ? (
            <View style={styles.chips}>{SUGGESTIONS.map((s) => <Chip key={s} label={t(`ai.suggest.${s}`)} onPress={() => void send(t(`ai.suggest.${s}`))} />)}</View>
          ) : undefined}
        />

        <Text style={{ color: colors.muted, fontSize: font('caption'), paddingHorizontal: 4 }}>{online ? t('ai.note') : t('ai.offline')}</Text>
        <View style={styles.inputRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            editable={consent === true && online}
            maxLength={500}
            accessibilityLabel={t('ai.inputLabel')}
            placeholder={t('ai.inputPlaceholder')}
            placeholderTextColor={colors.muted}
            onSubmitEditing={() => void send(text)}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface, fontSize: font('body') }]}
          />
          <Button label={t('ai.send')} onPress={() => void send(text)} disabled={!text.trim() || busy || !online || consent !== true} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16, gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center' },
  consent: { gap: 10 },
  list: { gap: 12, paddingVertical: 8 },
  proposal: { gap: 10, alignSelf: 'stretch' },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 4 },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, minHeight: 52, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16 },
});
