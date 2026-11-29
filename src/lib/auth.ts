import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';

import { env } from '../config/env';
import { supabase } from './supabase';

export type SignInErrorKey = 'cancelled' | 'denied' | 'offline' | 'failed' | 'notConfigured';

export type SignInResult = { ok: true } | { ok: false; error: SignInErrorKey };

export function isAuthConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey && env.googleWebClientId);
}

export function configureGoogle(): void {
  GoogleSignin.configure({ webClientId: env.googleWebClientId });
}

function isNetworkError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message.toLowerCase() : '';
  return msg.includes('network') || msg.includes('fetch');
}

export async function signInWithGoogle(): Promise<SignInResult> {
  if (!isAuthConfigured()) return { ok: false, error: 'notConfigured' };
  try {
    await GoogleSignin.hasPlayServices();
    const res = await GoogleSignin.signIn();
    if (res.type === 'cancelled') return { ok: false, error: 'cancelled' };
    const idToken = res.data.idToken;
    if (!idToken) return { ok: false, error: 'failed' };
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
    if (error) return { ok: false, error: isNetworkError(error) ? 'offline' : 'failed' };
    return { ok: true };
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED) return { ok: false, error: 'cancelled' };
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return { ok: false, error: 'denied' };
    }
    return { ok: false, error: isNetworkError(e) ? 'offline' : 'failed' };
  }
}

export async function signOut(): Promise<void> {
  try {
    await GoogleSignin.signOut();
  } catch {
    // Google sign-out failing must not block local sign-out.
  }
  await supabase.auth.signOut({ scope: 'local' });
}
