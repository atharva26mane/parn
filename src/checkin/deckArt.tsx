// The check-in cards' own pictures, as in Daily Log Next (src/features/checkins/icons.tsx): five coloured faces
// (great to bad) and the urine colour drops. They keep their own paint, like illustrations.
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { C } from '../dln/design/jsPalette';
import { FACE_COLS } from './deck';

const CURVE = [7, 4, 0, -4, -7];

/**
 * Face 0 (great) to 4 (bad). `line` is the outline round the face and the eyes: DLN's svg rule strokes them in the text
 * colour (1.8 wide), so the faces have a dark ring in light mode and a light ring in dark mode.
 */
export function Face({ m, size, line }: { m: number; size: number; line: string }) {
  const ink = C.c_1d1d1f;
  const mouth = `M8.2 15.2 Q12 ${(15.2 + CURVE[m] * 0.55).toFixed(1)} 15.8 15.2`;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={11} fill={C[FACE_COLS[m]]} stroke={line} strokeWidth={1.8} />
      <Circle cx={8.6} cy={10} r={1.25} fill={ink} stroke={line} strokeWidth={1.8} />
      <Circle cx={15.4} cy={10} r={1.25} fill={ink} stroke={line} strokeWidth={1.8} />
      <Path d={mouth} stroke={ink} strokeWidth={1.7} fill="none" strokeLinecap="round" />
      {m === 0 ? <Path d="M5.5 7.6l1.4-.8M18.5 7.6l-1.4-.8" stroke={ink} strokeWidth={1.3} strokeLinecap="round" /> : null}
    </Svg>
  );
}

/** One urine colour swatch. */
export function Drop({ color, width }: { color: string; width: number }) {
  return (
    <Svg width={width} height={(width * 4) / 3} viewBox="0 0 30 40">
      <Path d="M15 2C20 10 27 17 27 25.5A12 12 0 0 1 3 25.5C3 17 10 10 15 2z" fill={color} stroke={C.c_rgba_0_0_0_014} strokeWidth={1} />
      <Ellipse cx={10.5} cy={25} rx={2.6} ry={4.6} fill={C.c_rgba_255_255_255_055} />
    </Svg>
  );
}
