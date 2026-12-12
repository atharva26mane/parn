// Things Parn's tables cannot hold yet are refused before a card is shown. Pure, so the chat logic stays testable.
import type { Planned, Refusal } from '../logic/ai/actions';
import type { ChatState } from './state';

/** Things Parn's tables cannot hold yet. Returns a reason, or null when the change is fine. */
export function parnCheck(p: Planned, s: ChatState): Refusal | null {
  const after = p.after;
  switch (p.action) {
    case 'log_edit': {
      const log = s.logs.find((l) => l.id === p.args.id);
      if (!log || log.table === 'sleep_logs' || log.table === 'feel_logs') return { err: 'editKind' };
      if ('cat' in after) return { err: 'moveCategory' };
      if ('text' in after && !['water_logs', 'food_logs', 'notes'].includes(log.table)) return { err: 'editKind' };
      return null;
    }
    case 'todo_edit':
      if (after.time) return { err: 'todoTime' };
      if ('when' in after && !['today', 'tomorrow', 'week'].includes(String(after.when))) return { err: 'when' };
      return null;
    case 'reminder_edit':
      if ('on' in after) return { err: 'reminderOff' };
      if ('days' in after && (after.days as number[]).length) return { err: 'repeatDays' };
      return null;
    case 'set_times':
      return Object.keys(after).some((k) => k !== 'wake' && k !== 'bed') ? { err: 'mealTimes' } : null;
    case 'water_plan':
      return { err: 'waterPlanAlwaysOn' };
    case 'signal_save':
      return { err: 'useHowIFeel' };
    case 'category_rename':
    case 'category_hide':
    case 'category_add':
      return { err: 'categories' };
    case 'setting_set':
      return 'water_sound' in after ? { err: 'notInParn' } : null;
    default:
      return null;
  }
}
