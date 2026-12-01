import { useRef, useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LIMITS } from '../db/dailyLogs';
import { SaveButton } from '../components/SaveButton';
import { ScreenFrame } from '../components/ScreenFrame';
import { TextField } from '../components/TextField';
import { logErrorText } from '../components/logError';
import { logNote, type LoggedItem } from '../lib/dailyActions';
import { useTheme } from '../theme';

type Props = { userId: string; onBack: () => void; onClose: () => void; onSaved: (item: LoggedItem) => void };

export function NoteScreen({ userId, onBack, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  async function save() {
    if (busy.current) return;
    busy.current = true;
    try {
      onSaved(await logNote(userId, text));
      onClose();
    } catch (e) {
      setError(logErrorText(t, e));
    } finally {
      busy.current = false;
    }
  }

  return (
    <ScreenFrame title={t('note.title')} onBack={onBack} onClose={onClose}>
      <TextField label={t('note.label')} value={text} onChangeText={(v) => { setText(v); setError(null); }} max={LIMITS.note} placeholder={t('note.placeholder')} multiline />
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{error}</Text> : null}
      <SaveButton label={t('note.save')} onPress={() => void save()} />
    </ScreenFrame>
  );
}
