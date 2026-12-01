import { useRef, useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LIMITS } from '../db/dailyLogs';
import { TODO_DUES } from '../db/todos';
import type { TodoDue } from '../db/types';
import { ChoiceButton } from '../components/ChoiceButton';
import { SaveButton } from '../components/SaveButton';
import { ScreenFrame } from '../components/ScreenFrame';
import { TextField } from '../components/TextField';
import { logErrorText } from '../components/logError';
import { logTodo, type LoggedItem } from '../lib/dailyActions';
import { useTheme } from '../theme';

type Props = { userId: string; onBack: () => void; onClose: () => void; onSaved: (item: LoggedItem) => void };

export function TodoScreen({ userId, onBack, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState<TodoDue>('today');
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  async function save() {
    if (busy.current) return;
    busy.current = true;
    try {
      onSaved(await logTodo(userId, { title, due }));
      onClose();
    } catch (e) {
      setError(logErrorText(t, e));
    } finally {
      busy.current = false;
    }
  }

  return (
    <ScreenFrame title={t('todo.title')} onBack={onBack} onClose={onClose}>
      <TextField label={t('todo.titleLabel')} value={title} onChangeText={(v) => { setTitle(v); setError(null); }} max={LIMITS.todo} placeholder={t('todo.placeholder')} />
      <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: theme.font('body'), fontWeight: '600' }}>{t('todo.whenLabel')}</Text>
      {TODO_DUES.map((d) => <ChoiceButton key={d} label={t(`todo.due.${d}`)} selected={due === d} onPress={() => setDue(d)} />)}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.warning, fontSize: theme.font('body') }}>{error}</Text> : null}
      <SaveButton label={t('todo.save')} onPress={() => void save()} />
    </ScreenFrame>
  );
}
