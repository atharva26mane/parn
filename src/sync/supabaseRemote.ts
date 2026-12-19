import { supabase } from '../lib/supabase';
import type { Remote, RemoteRow } from './engine';

const PAGE = 500;
const CONFLICT = { profiles: 'user_id', water_logs: 'id', check_ins: 'user_id,day_key', reminders: 'id', body_signals: 'id', activity_logs: 'id', food_logs: 'id', supplement_logs: 'id', notes: 'id', todos: 'id', presets: 'id', sleep_logs: 'id', feel_logs: 'id', entries: 'id', medicines: 'id', habits: 'id', habit_ticks: 'id', ai_memory: 'id', fav_meals: 'id', plans: 'id' } as const;
const ORDER = { profiles: 'user_id', water_logs: 'id', check_ins: 'day_key', reminders: 'id', body_signals: 'id', activity_logs: 'id', food_logs: 'id', supplement_logs: 'id', notes: 'id', todos: 'id', presets: 'id', sleep_logs: 'id', feel_logs: 'id', entries: 'id', medicines: 'id', habits: 'id', habit_ticks: 'id', ai_memory: 'id', fav_meals: 'id', plans: 'id' } as const;

export const supabaseRemote: Remote = {
  async upsert(table, row) {
    const { error } = await supabase.from(table).upsert(row, { onConflict: CONFLICT[table] });
    if (error) throw new Error(error.message);
  },

  async fetchSince(table, userId, since) {
    const out: RemoteRow[] = [];
    for (let from = 0; ; from += PAGE) {
      let q = supabase.from(table).select('*').eq('user_id', userId);
      if (since) q = q.gte('updated_at', since); // gte: rows sharing the cursor time are re-read, which is harmless
      const { data, error } = await q.order('updated_at', { ascending: true }).order(ORDER[table]).range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      out.push(...(data as RemoteRow[]));
      if (!data || data.length < PAGE) return out;
    }
  },
};
