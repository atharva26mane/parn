import { Alert } from 'react-native';
import type { TFunction } from 'i18next';

/** "Delete this?" with Cancel and Delete. The 5-second undo follows after Delete. */
export function confirmDelete(t: TFunction, onConfirm: () => void): void {
  Alert.alert(t('entry.deleteTitle'), t('entry.deleteBody'), [
    { text: t('water.cancel'), style: 'cancel' },
    { text: t('water.delete'), style: 'destructive', onPress: onConfirm },
  ]);
}
