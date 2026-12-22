// The shore on Home (Daily Log Next features/today/ShoreScene, PR 42), for the Forest theme: the sea rises with
// today's water, seven shells stand for the last seven days, and a crab plays out a 15 s story (see timeline.ts).
// Daily Log Next draws it in 3D with WebGL; Parn draws it as a picture (see tasks/PARITY.md).
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

/** Daily Log Next `tide()`: today's water as 0..100 of the goal. */
export const tide = (total: number, target: number) => (target > 0 ? Math.round(Math.min(100, Math.max(0, (total / target) * 100))) : 0);

/** The strip's height in px (DLN ShoreScene HEIGHT): it runs the full width of the screen. */
export const SHORE_HEIGHT = 250;

const animKey = (userId: string) => `shore.anim:${userId}`;

/** "Move the shore" (Daily Log Next shoreAnim): on unless turned off. */
export async function getShoreAnim(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, animKey(userId))) !== 'off';
}

export async function setShoreAnim(db: Db, userId: string, on: boolean): Promise<void> {
  await setSetting(db, animKey(userId), on ? 'on' : 'off');
}

type Listener = (on: boolean) => void;
const listeners = new Set<Listener>();
export function onShoreAnim(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export const emitShoreAnim = (on: boolean) => listeners.forEach((fn) => fn(on));

/** The scene keeps Daily Log Next's own shore colours (shore3d/scene.ts), like the water walk keeps its sky. */
export const SHORE_C = {
  /**
   * Sand: DLN's shader mixes 0.95,0.88,0.76 and 0.87,0.77,0.60, but its sand also takes a grain texture (grey 110 to
   * 200) that darkens it to about 0.75. Measured on DLN's own Home picture (22 Dec): about 190,164,130 in the middle and
   * 187,150,112 near the sea, so these are those colours, not the brighter shader ones.
   */
  sandTop: '#c8ab86',
  sandBottom: '#bb9872',
  ripple: '#a88a63',
  speck: '#8c6f4c',
  light: '#dcc8a6',
  /** Wet sand: DLN darkens by 0.8, 0.75, 0.7 at 75%. */
  wet: '#a2845f',
  dig: '#6e5330',
  /** Sea: DLN `shal` and `deep`. */
  shallow: '#94d1c2',
  /** DLN's mix of the two 2.2 units into the sea (smoothstep(0, 4, 2.2) = 0.575). */
  mid: '#56a2ad',
  deep: '#29809e',
  foam: '#ffffff',
  /** Shell: DLN `cl`, `cp`, `cd`, `ch` and the ears. */
  shell: '#f0dcc0',
  shellRim: '#edcbb0',
  shellStripe: '#b9764f',
  shellHinge: '#8d6445',
  shellEar: '#c9976f',
  shadow: '#5a3c19',
  /** Crab: DLN body, legs, joints and eyes. */
  crabDark: '#a84a29',
  crab: '#c4603a',
  crabEdge: '#db7c52',
  crabBelly: '#f0b48d',
  crabLeg: '#d2714a',
  crabShin: '#c9633d',
  eye: '#151515',
  shine: '#ffffff',
  /** Day labels and the "!": DLN #fefae0 with a dark green edge. */
  label: '#fefae0',
  labelEdge: '#40513b',
} as const;

/** True while any of the shore is inside the visible part of Home (box from its layout, view from the scroll). */
export function onScreen(box: { y: number; h: number } | null, view: { y: number; h: number }): boolean {
  if (!box || view.h <= 0) return true;
  return box.y + box.h > view.y && box.y < view.y + view.h;
}
