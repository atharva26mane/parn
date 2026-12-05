import type { ComponentType } from 'react';
import { View } from 'react-native';
import { Bell, CalendarBlank, Camera, CaretLeft, Check, CheckCircle, ClockCounterClockwise, Drop, Flame, ForkKnife, Heartbeat, House, Info, Lightning, ListChecks, Microphone, Moon, PaperPlaneTilt, PencilSimple, Plus, SlidersHorizontal, Smiley, SmileyMeh, SmileySad, SmileyWink, SmileyXEyes, Sparkle, Sun, Trash, User, X, type IconProps } from 'phosphor-react-native';

// One icon set (Phosphor). Screens use these names so the set can change in one place.
export const icons = {
  home: House, plan: ListChecks, history: ClockCounterClockwise, you: User, plus: Plus,
  water: Drop, food: ForkKnife, body: Heartbeat, activity: Lightning, todo: CheckCircle,
  reminder: Bell, ai: Sparkle, mic: Microphone, camera: Camera, close: X, back: CaretLeft,
  settings: SlidersHorizontal, calendar: CalendarBlank, moon: Moon, sun: Sun, send: PaperPlaneTilt,
  edit: PencilSimple, trash: Trash, check: Check, info: Info, streak: Flame,
  faceBad: SmileyXEyes, faceLow: SmileySad, faceOk: SmileyMeh, faceGood: Smiley, faceGreat: SmileyWink,
} as const;
export type IconName = keyof typeof icons;

type Props = { name: IconName; size?: number; color: string; filled?: boolean };
/** Decorative by default: put the label on the control that holds the icon. */
export function Icon({ name, size = 24, color, filled = false }: Props) {
  const Glyph = icons[name] as ComponentType<IconProps>;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Glyph size={size} color={color} weight={filled ? 'fill' : 'regular'} /></View>;
}
