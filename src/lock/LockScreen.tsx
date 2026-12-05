import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/ui/Button';
import { checkPin, PIN_LENGTH, setPin } from './pin';
import { PinPad as PinPadLazy } from './PinPad';
import { useTheme } from '../theme';

type Props =
  | { mode: 'unlock'; visible: boolean; userId: string; onDone: () => void; onForgot: () => void }
  | { mode: 'set'; visible: boolean; userId: string; onDone: () => void; onCancel: () => void };

/** Unlock with the PIN, or choose a new PIN (enter twice). */
export function LockScreen(props: Props) {
  const { t } = useTranslation();
  const { colors, font } = useTheme();
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState('');
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (value.length < PIN_LENGTH) return;
    const pin = value;
    void (async () => {
      if (props.mode === 'unlock') {
        if (await checkPin(props.userId, pin)) { setValue(''); setError(null); props.onDone(); } else { setValue(''); setError(t('lock.wrong')); }
        return;
      }
      if (first === null) { setFirst(pin); setValue(''); setError(null); return; }
      if (first === pin) { await setPin(props.userId, pin); setFirst(null); setValue(''); props.onDone(); } else { setFirst(null); setValue(''); setError(t('lock.mismatch')); }
    })();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!props.visible) return null;
  const title = props.mode === 'unlock' ? t('lock.title') : first === null ? t('lock.setTitle') : t('lock.confirmTitle');
  return (
    <Modal visible animationType="fade" onRequestClose={props.mode === 'set' ? props.onCancel : () => undefined}>
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}>
        <Text accessibilityRole="header" style={{ color: colors.text, fontSize: font('title'), fontWeight: '700', textAlign: 'center' }}>{title}</Text>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.error, fontSize: font('body'), minHeight: 24, textAlign: 'center' }}>{error ?? ''}</Text>
        <PinPadLazy value={value} onChange={(v) => { setValue(v); if (v) setError(null); }} />
        {props.mode === 'unlock' ? <Button variant="text" label={t('lock.forgot')} onPress={props.onForgot} /> : <Button variant="text" label={t('lock.cancel')} onPress={() => { setFirst(null); setValue(''); props.onCancel(); }} />}
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', gap: 16 } });
