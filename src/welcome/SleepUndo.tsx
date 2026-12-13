import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/kit';
import { getDb, reopenCheckIn } from '../db';
import { undoSaved, type Saved } from '../home/saveCards';
import { emitDayChanged } from '../lib/dayEvents';
import { emitWaterChanged } from '../lib/waterEvents';

/** Once the welcome's Saved screen has closed: "Sleep saved" with the usual 5-second undo. Draws nothing itself. */
export function SleepUndo({ userId, dayKey, saved }: { userId: string; dayKey: string; saved: Saved[] }) {
  const { t } = useTranslation();
  const toast = useToast();
  useEffect(() => {
    toast({
      message: t('welcome.sleepSaved'),
      kind: 'success',
      actionLabel: t('home.undo'),
      // Undo takes the sleep away and opens today's welcome again, so Home offers "Log last night's sleep".
      onAction: () => void (async () => {
        await undoSaved(userId, saved);
        await reopenCheckIn(await getDb(), userId, dayKey);
        emitWaterChanged();
        emitDayChanged();
      })(),
    });
    // once per save (the parent gives each save a new key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
