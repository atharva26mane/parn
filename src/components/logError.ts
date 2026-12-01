import type { TFunction } from 'i18next';
import { LogError } from '../db/logs';

/** A plain message for the person. Never the raw error. */
export function logErrorText(t: TFunction, e: unknown): string {
  if (e instanceof LogError && (e.code === 'empty' || e.code === 'tooLong')) return t(`log.errors.${e.code}`);
  return t('log.errors.saveFailed');
}
