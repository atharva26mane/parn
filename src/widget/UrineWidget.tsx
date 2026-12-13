import type { TFunction } from 'i18next';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { formatTime } from '../lib/water';
import { URINE_LEVELS, type UrineLevel } from '../logic/urine';
import { URINE_SWATCHES, type ThemeName } from '../theme/palettes';
import { radius, size, textSizes as T } from '../theme/tokens';
import { canDraw, fallbackWidget, widgetColors, type Representation } from './WaterWidget';

export const URINE_WIDGET = 'ParnUrine';
export const URINE_LOG = 'URINE_LOG';
export const URINE_UNDO = 'URINE_UNDO';
/** How long the widget offers Undo after a tap, same as the app. A second's grace covers a slow tap. */
export const URINE_UNDO_MS = 5_000;
export const URINE_UNDO_GRACE_MS = 1_000;

/** What the widget says under the colours: a hint, the visit just logged (with Undo for 5 seconds), or that it was removed. */
export type UrineNote = { kind: 'hint' } | { kind: 'logged'; id: string; level: UrineLevel; at: number; undo: boolean } | { kind: 'removed' } | { kind: 'failed' };

type Colors = ReturnType<typeof widgetColors>['light'];
const SWATCH = size.tap - 16;
/** A colour and its name: taller than the 44 dp tap minimum. */
const STEP_H = 64;

function Content({ note, t, c }: { note: UrineNote; t: TFunction; c: Colors }) {
  const picked = note.kind === 'logged' ? note.level : null;
  const steps = URINE_LEVELS.map((level) => {
    const name = t(`waterScreen.urine.level.${level}`);
    return (
      <FlexWidget
        key={`u${level}`}
        clickAction={URINE_LOG}
        clickActionData={{ level }}
        accessibilityLabel={t('waterScreen.urine.logLevel', { level: name })}
        style={{ flex: 1, height: 'match_parent', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
      >
        {[
          <FlexWidget key="dot" style={{ width: SWATCH, height: SWATCH, borderRadius: SWATCH / 2, backgroundColor: URINE_SWATCHES[level], borderWidth: picked === level ? 3 : 1, borderColor: picked === level ? c.accent : c.line }} />,
          <TextWidget key="name" text={name} style={{ fontSize: T.caption, color: c.text2, marginTop: 4, textAlign: 'center' }} maxLines={2} />,
        ]}
      </FlexWidget>
    );
  });
  const line =
    note.kind === 'logged'
      ? t('widget.urine.logged', { level: t(`waterScreen.urine.level.${note.level}`).toLocaleLowerCase(), time: formatTime(new Date(note.at)) })
      : note.kind === 'removed'
        ? t('waterScreen.urine.removed')
        : note.kind === 'failed'
          ? t('widget.urine.failed')
          : t('widget.urine.hint');
  const foot = [
    <FlexWidget key="line" style={{ flex: 1 }}>
      <TextWidget text={line} style={{ fontSize: T.label, color: note.kind === 'logged' ? c.text : c.text2, fontWeight: note.kind === 'logged' ? '600' : '400' }} maxLines={2} />
    </FlexWidget>,
  ];
  if (note.kind === 'logged' && note.undo) {
    foot.push(
      <FlexWidget key="undo" clickAction={URINE_UNDO} clickActionData={{ id: note.id, at: note.at }} accessibilityLabel={t('water.undo')} style={{ height: size.tap, paddingHorizontal: 16, borderRadius: size.tap / 2, backgroundColor: c.surface2, justifyContent: 'center', alignItems: 'center', marginLeft: 8 }}>
        <TextWidget text={t('water.undo')} style={{ fontSize: T.label, fontWeight: '700', color: c.accent }} maxLines={1} />
      </FlexWidget>,
    );
  }
  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.surface, borderRadius: radius.card, padding: 12, flexDirection: 'column', justifyContent: 'space-between' }}>
      {[
        <TextWidget key="title" text={t('waterScreen.urine.title')} style={{ fontSize: T.caption, fontWeight: '600', color: c.text2 }} maxLines={1} />,
        <FlexWidget key="steps" style={{ width: 'match_parent', height: STEP_H, flexDirection: 'row', marginTop: 4 }}>{steps}</FlexWidget>,
        <FlexWidget key="foot" style={{ width: 'match_parent', height: size.tap, flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>{foot}</FlexWidget>,
      ]}
    </FlexWidget>
  );
}

/** The urine widget in the app's theme, light and dark. Signed out, it asks to open Parn, like the water widget. */
export function urineWidget(signedIn: boolean, note: UrineNote, t: TFunction, theme?: ThemeName): Representation {
  if (!signedIn) return fallbackWidget(t('widget.start'), t);
  try {
    const c = widgetColors(theme);
    const rep = { light: <Content note={note} t={t} c={c.light} />, dark: <Content note={note} t={t} c={c.dark} /> };
    if (canDraw(rep)) return rep;
  } catch {
    // fall through
  }
  return fallbackWidget(t('widget.stale'), t);
}
