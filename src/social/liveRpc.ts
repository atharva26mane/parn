// The lb_* calls through Parn's Supabase client, loaded on first use so screens that only show the card do not
// start the client (and tests need no native storage).
import type { RpcClient } from '../dln/social/rpc';

export const liveRpc: RpcClient = {
  rpc: (fn, args) =>
    import('../lib/supabase').then(({ supabase }) => {
      const r = args === undefined ? supabase.rpc(fn) : supabase.rpc(fn, args);
      return Promise.resolve(r).then((x) => ({ data: x.data as unknown, error: x.error ? { message: x.error.message, code: x.error.code } : null }));
    }),
};
