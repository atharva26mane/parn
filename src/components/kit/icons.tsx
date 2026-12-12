import type { ComponentType } from 'react';
import Svg, { Path } from 'react-native-svg';
import { ICONS, type IconName, type IconWeight } from './iconData';

export type IconProps = { size?: number; color?: string; weight?: IconWeight };
export type Icon = ComponentType<IconProps>;

/** Draws one of Parn's icons. Duotone shows a soft back layer at 20%. Icons are decoration: the button around them has the label. */
function make(name: IconName): Icon {
  function IconView({ size = 24, color, weight = 'regular' }: IconProps) {
    return (
      <Svg width={size} height={size} viewBox="0 0 256 256" fill={color} accessible={false} importantForAccessibility="no-hide-descendants">
        {ICONS[name][weight].map((p: { d: string; back?: boolean }, i: number) => <Path key={i} d={p.d} opacity={p.back ? 0.2 : 1} />)}
      </Svg>
    );
  }
  IconView.displayName = `Icon${name}`;
  return IconView;
}

export const Plus = make('Plus');
export const Minus = make('Minus');
export const Sparkle = make('Sparkle');
export const PaperPlaneRight = make('PaperPlaneRight');
export const CaretRight = make('CaretRight');
export const House = make('House');
export const ClockCounterClockwise = make('ClockCounterClockwise');
export const GearSix = make('GearSix');
export const X = make('X');
export const Drop = make('Drop');
export const PencilSimple = make('PencilSimple');
export const Trash = make('Trash');
export const Check = make('Check');
export const Heartbeat = make('Heartbeat');
export const ForkKnife = make('ForkKnife');
export const Moon = make('Moon');
export const ListChecks = make('ListChecks');
export const Bell = make('Bell');
export const Leaf = make('Leaf');
