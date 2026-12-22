// Drawing colours of the water effects, copied from Daily Log Next (features/water/palette.svg.tsx WC and the
// legacy .fx-drop / .ff styles). Like DLN's palette file, the one place these raw values live; the
// components take the names from here. They are the same in every theme there too, except Volcano's warm drops.
export const FX = {
  /** Live water: the thin bright line on the surface, the foam and the bubbles (WC.simLine, simWhite, simBubble). */
  simLine: 'rgba(255,255,255,0.45)',
  simWhite: (a: number) => `rgba(255,255,255,${a.toFixed(2)})`,
  simBubble: 'rgba(255,255,255,0.35)',
  /** Splash drops (.fx-drop): a light blue drop with a dark edge; every third goal drop is warm. */
  drop: '#8fd0f2',
  dropEdge: '#4a2f4f',
  dropWarm: '#ffb59e',
  /** Volcano's drops (body.theme-volcano .fx-drop). */
  dropVolcano: '#ffb347',
  dropEdgeVolcano: '#5a2312',
  /** Fireflies (.ff): a warm dot with a soft glow. */
  firefly: '#fff6c2',
  fireflyGlow: 'rgba(255,230,120,0.75)',
  /** The crab's sleepy "z" and its round mouth (WC.crabZ, crabMouth). */
  crabZ: '#526247',
  crabMouth: '#5b2f22',
} as const;
