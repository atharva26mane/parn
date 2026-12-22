// Daily Log Next's "To-do" widget (WidgetUtil.todo), 3x2: "To-do 2/5" and the next three open to-dos.
// A tap opens the to-do list. Drawn from the saved snapshot only, light and dark in the app's theme, never blank.
import type { TFunction } from 'i18next';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { radius, textSizes as T } from '../theme/tokens';
import { LINK_OPEN_TODO } from './link';
import type { WidgetSnapshot } from './snapshot';
import { canDraw, fallbackWidget, widgetColors, type Representation } from './WaterWidget';

export const TODO_WIDGET = 'ParnTodo';

type Colors = ReturnType<typeof widgetColors>['light'];

export type TodoModel = { head: string; rows: string[]; label: string };

export function todoModel(snap: WidgetSnapshot, t: TFunction): TodoModel {
  const [done, total] = snap.td ?? [0, 0];
  const rows = (snap.tt ?? []).filter((x) => x.length > 0).slice(0, 3);
  const empty = total > 0 && done >= total ? t('widget.todo.allDone') : t('widget.todo.nothing');
  const head = total > 0 ? t('widget.todo.head', { done, total }) : t('widget.todo.title');
  const label = total > 0 ? t('widget.todo.a11y', { done, total }) : t('widget.todo.a11yNone');
  return { head, rows: rows.length ? rows : [empty], label };
}

function Content({ model, c }: { model: TodoModel; c: Colors }) {
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN_TODO }} accessibilityLabel={model.label} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.surface, borderRadius: radius.card, padding: 14, flexDirection: 'column' }}>
      {[
        <TextWidget key="head" text={model.head} style={{ fontSize: T.label, fontWeight: '700', color: c.text }} maxLines={1} />,
        ...model.rows.map((row, i) => <TextWidget key={`r${i}`} text={row} style={{ fontSize: T.label, color: c.text, marginTop: i === 0 ? 8 : 6 }} maxLines={1} truncate="END" />),
      ]}
    </FlexWidget>
  );
}

export function todoWidget(snap: WidgetSnapshot | null, t: TFunction): Representation {
  if (!snap) return fallbackWidget(t('widget.start'), t);
  try {
    const c = widgetColors(snap.th);
    const model = todoModel(snap, t);
    const rep = { light: <Content model={model} c={c.light} />, dark: <Content model={model} c={c.dark} /> };
    if (canDraw(rep)) return rep;
  } catch {
    // fall through to the plain line
  }
  return fallbackWidget(t('widget.stale'), t);
}
