import { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../theme/core';
import { TOUCH } from '../../theme/tokens';
import { PaperPlaneRight, Sparkle } from './icons';
import { Tappable } from './Tappable';

/** The "Ask AI" bar: type what you did ("2 glasses at lunch") and send. Works without AI too (the rule-based reader). */
export function AIInputBar({ onSend, busy, placeholder, maxLength = 300, testID }: { onSend: (text: string) => void; busy?: boolean; placeholder?: string; maxLength?: number; testID?: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const [text, setText] = useState('');
  const send = () => { const v = text.trim(); if (!v || busy) return; onSend(v); setText(''); };
  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.pill }]}>
      <Sparkle size={22} color={colors.accent} weight="fill" />
      <TextInput
        testID={testID}
        accessibilityLabel={t('kit.askAi')}
        value={text}
        onChangeText={setText}
        placeholder={placeholder ?? t('kit.askAiPlaceholder')}
        placeholderTextColor={colors.muted}
        maxLength={maxLength}
        returnKeyType="send"
        onSubmitEditing={send}
        style={[theme.text('body'), styles.input, { color: colors.text }]}
      />
      <Tappable label={t('kit.send')} onPress={send} disabled={!text.trim() || busy} hapticKind="press" style={[styles.send, { backgroundColor: colors.primary, borderRadius: radius.pill }]}>
        {busy ? <ActivityIndicator color={colors.onPrimary} /> : <PaperPlaneRight size={20} color={colors.onPrimary} weight="fill" />}
      </Tappable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 4, minHeight: TOUCH + 8, borderWidth: 1 },
  input: { flex: 1, minHeight: TOUCH, paddingVertical: 8 },
  send: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
