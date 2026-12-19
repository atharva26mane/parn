// Writes the picture to the app's cache and opens Android's share sheet. False when sharing can't open.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type Svg from 'react-native-svg';
import { TODAY_H, TODAY_W } from './todayCard';

/** The picture as a 1080 x 1350 PNG, in base64. */
export function svgPng(svg: Svg): Promise<string> {
  return new Promise((ok) => svg.toDataURL(ok, { width: TODAY_W, height: TODAY_H }));
}

export async function sharePng(name: string, base64: string): Promise<boolean> {
  if (!base64 || !(await Sharing.isAvailableAsync())) return false;
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(base64, { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: name, UTI: 'public.png' });
  return true;
}
