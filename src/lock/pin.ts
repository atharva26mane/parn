import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

// The PIN is never stored. Only a salted hash is kept, in the phone's secure storage.
const key = (userId: string) => `parn_pin_${userId.replace(/[^A-Za-z0-9_.-]/g, '_')}`;
export const PIN_LENGTH = 4;
export const isValidPin = (pin: string) => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);

async function hash(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

export async function setPin(userId: string, pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error('invalid pin');
  const salt = Crypto.randomUUID();
  await SecureStore.setItemAsync(key(userId), `${salt}|${await hash(pin, salt)}`);
}
export async function clearPin(userId: string): Promise<void> {
  await SecureStore.deleteItemAsync(key(userId));
}
export async function hasPin(userId: string): Promise<boolean> {
  return !!(await SecureStore.getItemAsync(key(userId)));
}
export async function checkPin(userId: string, pin: string): Promise<boolean> {
  const raw = await SecureStore.getItemAsync(key(userId));
  if (!raw) return true;
  const [salt, want] = raw.split('|');
  return (await hash(pin, salt)) === want;
}
