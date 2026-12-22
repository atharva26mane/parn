import { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../theme/core';
import { size } from '../../theme/tokens';
import { Microphone, PaperPlaneRight } from './icons';
import { Tappable } from './Tappable';

/**
 * Daily Log's .ds-ai-bar: a pill with the text box, an optional microphone and a round send button.
 * Type what you did ("2 glasses at lunch") and send. Works without AI too (the rule-based reader).
 * onTextChange tells the page what is typed (the AI page hides its suggested replies while you type).
 * fill puts words in the box from outside (voice input); the page reads the box through onTextChange.
 * onEmptySend makes the send button work with nothing typed too (the + sheet opens the chat then, like Daily Log Next).
 */
export function AIInputBar({ onSend, onEmptySend, onMic, onTextChange, listening, busy, placeholder, maxLength = 300, fill, testID }: { onSend: (text: string) => void; onEmptySend?: () => void; onMic?: () => void; onTextChange?: (text: string) => void; listening?: boolean; busy?: boolean; placeholder?: string; maxLength?: number; fill?: { text: string; n: number }; testID?: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  // Words from outside the box (voice input) replace what it shows, each time `fill.n` changes.
  const [lastFill, setLastFill] = useState(fill?.n ?? 0);
  if (fill && fill.n !== lastFill) {
    setLastFill(fill.n);
    setText(fill.text.slice(0, maxLength));
  }
  const send = () => {
    const v = text.trim();
    if (busy) return;
    if (!v) { onEmptySend?.(); return; }
    onSend(v);
    setText('');
    onTextChange?.('');
  };
  const canSend = (!!text.trim() || !!onEmptySend) && !busy;
  // DLN's chat bar (.r2-bar): with a microphone and nothing typed only the microphone shows; the send button comes
  // once there are words. Parn keeps the microphone beside it, so you can still speak after typing. The + sheet
  // (onEmptySend) always shows both.
  const showMic = !!onMic;
  const showSend = !onMic || !!onEmptySend || !!text.trim();
  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: focused ? colors.accent : colors.line, borderRadius: radius.pill }, theme.shadow(1)]}>
      <TextInput
        testID={testID}
        accessibilityLabel={t('kit.askAi')}
        value={text}
        onChangeText={(v) => { setText(v); onTextChange?.(v); }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder ?? t('kit.askAiPlaceholder')}
        placeholderTextColor={colors.text3}
        maxLength={maxLength}
        returnKeyType="send"
        onSubmitEditing={send}
        style={[theme.text('body'), styles.input, { color: colors.text }]}
      />
      {showMic ? (
        <Tappable label={t('kit.speak')} state={{ selected: !!listening }} onPress={onMic} style={[styles.round, { borderRadius: radius.pill, backgroundColor: listening ? colors.badSoft : 'transparent' }]}>
          <Microphone size={size.iconMd} color={listening ? colors.bad : colors.text2} />
        </Tappable>
      ) : null}
      {showSend ? <Tappable label={t('kit.send')} onPress={send} disabled={!canSend} dimWhenDisabled={false} pressedStyle={{ backgroundColor: colors.accentPress }} style={[styles.round, { backgroundColor: canSend ? colors.accent : colors.surface2, borderRadius: radius.pill }]}>
        {busy ? <ActivityIndicator color={colors.text3} /> : <PaperPlaneRight size={size.iconMd} color={canSend ? colors.onAccent : colors.text3} weight="fill" />}
      </Tappable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 16, paddingRight: 4, paddingVertical: 4, borderWidth: 1 },
  input: { flex: 1, minHeight: size.tap, paddingVertical: 8 },
  round: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center' },
});
