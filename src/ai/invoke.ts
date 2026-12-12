// The real AI call: Parn's own Supabase function "ai". The AI keys stay on the server.
import { supabase } from '../lib/supabase';
import type { Invoke } from './client';

export const supabaseInvoke: Invoke = (name, options) => supabase.functions.invoke(name, { body: options.body as Record<string, unknown>, timeout: options.timeout });
