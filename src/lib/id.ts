import * as Crypto from 'expo-crypto';

/** New random UUID, made on the phone so logs can be created offline. */
export function newId(): string {
  return Crypto.randomUUID();
}
