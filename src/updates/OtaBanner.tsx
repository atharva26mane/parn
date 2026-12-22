// Home's quiet note when an over-the-air update has downloaded: "A new Parn update is ready", a Restart button
// and an X. Nothing shows while there is no update, or with updates off (see useOtaUpdate).
import { useTranslation } from 'react-i18next';
import Animated from 'react-native-reanimated';
import { Alert, Button } from '../components/kit';
import { listEnter, useMotionEnabled } from '../theme/motion';
import { useOtaUpdate } from './useOtaUpdate';

export function OtaBanner() {
  const animate = useMotionEnabled();
  const { show, restart, dismiss } = useOtaUpdate();
  if (!show) return null;
  return (
    <Animated.View entering={listEnter(0, animate)}>
      <OtaBannerView onRestart={restart} onClose={dismiss} />
    </Animated.View>
  );
}

/** The banner itself, kept apart so it can be tested and shown in the gallery. */
export function OtaBannerView({ onRestart, onClose }: { onRestart: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Alert
      tone="accent"
      title={t('ota.ready')}
      text={t('ota.readyText')}
      actions={<Button small label={t('ota.restart')} hint={t('ota.restartLabel')} onPress={onRestart} testID="ota-restart" />}
      onClose={onClose}
      closeLabel={t('ota.close')}
      testID="ota-banner"
    />
  );
}
