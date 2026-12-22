// Lock settings, as in Daily Log: a PIN lock switch, Change PIN (value "Needs the old one" with an arrow), and what the
// lock does and does not cover.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Icons, KitText, SettingsGroup, SettingsRow } from '../components/kit';
import type { LockMode } from '../lock/LockScreen';

type Props = { visible: boolean; on: boolean; onClose: () => void; onPick: (mode: Exclude<LockMode, 'unlock'>) => void };

export function LockSheet({ visible, on, onClose, onPick }: Props) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('lockSettings.title')} testID="lock-sheet">
      <View style={styles.body}>
        <SettingsGroup style={styles.flush}>
          <SettingsRow kind="switch" title={t('lockSettings.switch')} description={t('lockSettings.switchHelp')} icon={Icons.Lock} iconColor="catBody" checked={on} onChange={(next) => onPick(next ? 'set' : 'off')} testID="lock-switch" />
          {on ? <SettingsRow title={t('lockSettings.change')} value={t('settingsPage.lockChangeValue')} hint={t('lockSettings.changeHelp')} icon={Icons.PencilSimple} iconColor="catBody" onPress={() => onPick('change')} testID="lock-change" /> : null}
        </SettingsGroup>
        <KitText size="label" tone="text2">{t('lockSettings.covers')}</KitText>
        <KitText size="label" tone="text2">{t('lockSettings.forgot')}</KitText>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ body: { gap: 12, paddingBottom: 8 }, flush: { marginBottom: 0 } });
