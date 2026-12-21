// The shore on Home (Daily Log Next features/today/ShoreScene, PR 42), for the Forest theme: the sea rises with
// today's water, seven shells stand for the last seven days, and a crab digs up and dances once the goal is met.
// Daily Log Next draws it in 3D with WebGL; Parn draws it as a picture (see tasks/PARITY.md).
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

export const SHORE_W = 360;
export const SHORE_H = 200;
/** Where the sand starts and where the sea is at low and high tide (y, top down). */
export const SAND_Y = 150;
export const SEA_LOW = 140;
export const SEA_HIGH = 70;

/** Daily Log Next `tide()`: today's water as 0..100 of the goal. */
export const tide = (total: number, target: number) => (target > 0 ? Math.round(Math.min(100, Math.max(0, (total / target) * 100))) : 0);

/** The sea line's y for a tide of 0..100. */
export const seaY = (tidePct: number) => SEA_LOW - ((SEA_LOW - SEA_HIGH) * Math.min(100, Math.max(0, tidePct))) / 100;

/** The crab's mood: hidden in the sand before any water, walking while the day goes on, dancing at the goal. */
export type CrabMood = 'dig' | 'walk' | 'dance';
export const crabMood = (tidePct: number): CrabMood => (tidePct <= 0 ? 'dig' : tidePct >= 100 ? 'dance' : 'walk');

/** x of shell i of 7 across the sand. */
export const shellX = (i: number) => 30 + i * ((SHORE_W - 60) / 6);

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
  sand: '#e0cba2',
  sandNight: '#8a6a3a',
  shell: '#f0dcc0',
  shellMet: '#e9b9a0',
  shellEdge: '#b9764f',
  crab: '#c4603a',
  eye: '#ffffff',
  pupil: '#151515',
  foam: '#ffffff',
} as const;

/** True while any of the shore is inside the visible part of Home (box from its layout, view from the scroll). */
export function onScreen(box: { y: number; h: number } | null, view: { y: number; h: number }): boolean {
  if (!box || view.h <= 0) return true;
  return box.y + box.h > view.y && box.y < view.y + view.h;
}
