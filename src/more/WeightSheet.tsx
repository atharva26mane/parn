// Daily Log Next's Weight sheet (features/track WeightBody), opened from More: this week's average, the change against
// last month, and the weight and waist boxes. Saving adds a normal "weight" line, so History and Insights read it.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomSheet, useToast } from '../components/kit';
import { saveOps } from '../home/saveCards';
import type { SaveOp } from '../home/cardSave';
import { emitDayChanged } from '../lib/dayEvents';
import { haptic } from '../lib/haptics';
import { WeightForm } from '../track/WeightForm';

type Props = { visible: boolean; onClose: () => void; userId: string };

export function WeightSheet({ visible, onClose, userId }: Props) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('track.weight.title')} testID="weight-sheet" toasts>
      {visible ? <Body userId={userId} /> : null}
    </BottomSheet>
  );
}

function Body({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // A new key after each save makes the form load the days again, so the two numbers include the new weight.
  const [round, setRound] = useState(0);
  const save = async (op: SaveOp) => {
    if (busy) return;
    setBusy(true);
    try {
      await saveOps(userId, [op]);
      haptic.success();
      toast({ message: t('track.weight.saved'), kind: 'success' });
      emitDayChanged();
      setRound((n) => n + 1);
    } catch {
      haptic.warn();
      toast({ message: t('water.saveFailed'), kind: 'warning' });
    } finally {
      setBusy(false);
    }
  };
  return <WeightForm key={round} userId={userId} busy={busy} onSave={(op) => void save(op)} />;
}
