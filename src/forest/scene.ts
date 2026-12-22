// The forest picture as one SVG string (Daily Log Next features/forest/scene.svg.tsx): two hills and a plant for
// every day, the picked day ringed. Colours are the drawing's own, like the hero landscape.
import { plantSvg, type ForestCell } from '../dln/forest/forest';

export const FOREST_C = { hillBack: '#c9dcb3', hillFront: '#b6d0a0', ring: '#b4532a' } as const;

export function sceneXml(cells: readonly ForestCell[], selKey: string): string {
  const plants = cells
    .map((c) => {
      const ring = c.key === selKey ? `<ellipse cx="0" cy="2" rx="17" ry="5" fill="none" stroke="${FOREST_C.ring}" stroke-width="2"/>` : '';
      return `<g transform="translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${c.scale.toFixed(3)})">${ring}${plantSvg(c.kind.k, c.seed, c.kind.p || 0)}</g>`;
    })
    .join('');
  return (
    '<svg viewBox="0 0 360 310" xmlns="http://www.w3.org/2000/svg">' +
    `<path d="M0 74 C70 52 150 60 200 56 C260 52 320 60 360 70 V310 H0Z" fill="${FOREST_C.hillBack}"/>` +
    `<path d="M0 190 C90 176 250 182 360 192 V310 H0Z" fill="${FOREST_C.hillFront}"/>` +
    plants +
    '</svg>'
  );
}
