// ml is the only stored unit. Everything else is display only and approximate.
export type VolumeUnit = 'ml' | 'glass' | 'cup' | 'katori';

export type UnitSizes = Record<Exclude<VolumeUnit, 'ml'>, number>;

export const DEFAULT_UNIT_SIZES: UnitSizes = { glass: 250, cup: 200, katori: 150 };

export const VOLUME_UNITS: readonly VolumeUnit[] = ['ml', 'glass', 'cup', 'katori'];

function sizeOf(unit: VolumeUnit, sizes: UnitSizes): number {
  return unit === 'ml' ? 1 : sizes[unit];
}

function assertSizes(sizes: UnitSizes): void {
  for (const key of Object.keys(sizes) as (keyof UnitSizes)[]) {
    if (!Number.isFinite(sizes[key]) || sizes[key] <= 0) {
      throw new RangeError(`Unit size for ${key} must be a positive number`);
    }
  }
}

/** Convert an amount in `unit` to whole ml (what gets stored). */
export function toMl(amount: number, unit: VolumeUnit, sizes: UnitSizes = DEFAULT_UNIT_SIZES): number {
  assertSizes(sizes);
  return Math.round(amount * sizeOf(unit, sizes));
}

/** Convert stored ml to a display amount in `unit`, rounded to 1 decimal (ml: whole). */
export function fromMl(ml: number, unit: VolumeUnit, sizes: UnitSizes = DEFAULT_UNIT_SIZES): number {
  assertSizes(sizes);
  if (unit === 'ml') return Math.round(ml);
  return Math.round((ml / sizeOf(unit, sizes)) * 10) / 10;
}

/** Convert directly between two units. */
export function convert(
  amount: number,
  from: VolumeUnit,
  to: VolumeUnit,
  sizes: UnitSizes = DEFAULT_UNIT_SIZES,
): number {
  return fromMl(toMl(amount, from, sizes), to, sizes);
}
