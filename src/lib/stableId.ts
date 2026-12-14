/**
 * The same UUID-shaped id for the same text, on every phone. Used where two phones must land on one row instead of two:
 * one tick per habit a day, one log per medicine dose. Four FNV-1a hashes with different starting values make the 128
 * bits; the version and variant bits are set so the server's uuid column takes it. Not for secrets.
 */
export function stableId(text: string): string {
  const seeds = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  let hex = '';
  for (const seed of seeds) {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    // One more mix so close texts spread out.
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d) >>> 0;
    h ^= h >>> 12;
    hex += (h >>> 0).toString(16).padStart(8, '0');
  }
  const v = '8' + hex.slice(13, 16);
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16) + hex.slice(17, 20);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${v}-${variant}-${hex.slice(20, 32)}`;
}
