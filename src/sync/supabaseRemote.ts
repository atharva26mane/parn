import { supabase } from '../lib/supabase';
import type { Remote, RemoteRow } from './engine';

const PAGE = 500;

export const supabaseRemote: Remote = {
  async upsert(table, row) {
    const { error } = await supabase.from(table).upsert(row, { onConflict: table === 'profiles' ? 'user_id' : 'id' });
    if (error) throw new Error(error.message);
  },

  async fetchSince(table, userId, since) {
    const out: RemoteRow[] = [];
    for (let from = 0; ; from += PAGE) {
      let q = supabase.from(table).select('*').eq('user_id', userId);
      if (since) q = q.gte('updated_at', since); // gte: rows sharing the cursor time are re-read, which is harmless
      const { data, error } = await q.order('updated_at', { ascending: true }).order(table === 'profiles' ? 'user_id' : 'id').range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      out.push(...(data as RemoteRow[]));
      if (!data || data.length < PAGE) return out;
    }
  },
};
