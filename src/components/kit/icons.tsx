import type { ComponentType } from 'react';
import Svg, { Path } from 'react-native-svg';
import { size as sizes } from '../../theme/tokens';
import { ICONS, type IconName, type IconWeight } from './iconData';

export type { IconName, IconWeight };
export type IconProps = { size?: number; color?: string; weight?: IconWeight };
export type Icon = ComponentType<IconProps>;

/**
 * Draws one icon from Daily Log's set by its Daily Log name, for example <Glyph name="drop" />.
 * weight="fill" is the selected look (an active tab, a chosen chip). Icons are decoration: the button around them has the label.
 */
export function Glyph({ name, size = sizes.iconMd, color, weight = 'regular' }: IconProps & { name: IconName }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256" fill={color} accessible={false} importantForAccessibility="no-hide-descendants">
      {ICONS[name][weight].map((d, i) => (
        <Path key={i} d={d} />
      ))}
    </Svg>
  );
}

function make(name: IconName): Icon {
  function IconView(props: IconProps) {
    return <Glyph name={name} {...props} />;
  }
  IconView.displayName = `Icon-${name}`;
  return IconView;
}

// Named shortcuts. The Daily Log name is in quotes.
export const Plus = make('plus');
export const Minus = make('minus');
export const Sparkle = make('sparkle');
export const PaperPlaneRight = make('send');
export const Microphone = make('mic');
export const CaretRight = make('caret-right');
export const CaretLeft = make('caret-left');
export const CaretDown = make('caret-down');
export const CopyIcon = make('copy');
export const ChartBar = make('chart');
export const MagnifyingGlass = make('search');
export const ShareIcon = make('share');
export const Flame = make('flame');
export const Star = make('star');
export const House = make('home');
export const ClockCounterClockwise = make('history');
export const GearSix = make('settings');
export const X = make('x');
export const Drop = make('drop');
export const PencilSimple = make('edit');
export const Trash = make('trash');
export const Check = make('check');
export const Heartbeat = make('heart');
export const ForkKnife = make('food');
export const Moon = make('moon');
export const ListChecks = make('list');
export const Bell = make('bell');
export const Leaf = make('leaf');
export const Info = make('info');
export const Warning = make('warning');
export const CheckCircle = make('check-circle');
export const Undo = make('undo');
export const ArrowUp = make('arrow-up');
export const DotsThree = make('more');
export const Tree = make('tree');
export const ArrowDown = make('arrow-down');
export const Download = make('download');
export const Pill = make('pill');
export const Walk = make('walk');
export const Smiley = make('mood');
export const Scales = make('scale');
export const NoteIcon = make('note');
export const Sun = make('sun');
export const CalendarIcon = make('calendar');
export const ClockIcon = make('clock');
export const Thermometer = make('thermometer');
export const Lock = make('lock');
export const User = make('user');
export const Globe = make('globe');
export const PaletteIcon = make('palette');
export const Vibrate = make('vibrate');
export const Timer = make('timer');
export const Target = make('target');
export const Bowl = make('bowl');
export const Book = make('book');
export const Snowflake = make('snowflake');
export const Barbell = make('barbell');
