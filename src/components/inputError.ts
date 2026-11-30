import type { TFunction } from 'i18next';
import type { InputError } from '../lib/water';

export function inputErrorText(t: TFunction, error: InputError): string {
  return t(`water.errors.${error}`);
}
