// Group invite links (Daily Log Next's `?join=CODE`): parn://join?code=ABCD2345 opens the friends board on that
// group's invite. The code is the only thing read from the link; joining still needs a tap.
import { useEffect } from 'react';
import { Linking } from 'react-native';
import { cleanCode } from './lb';
import { LB_CODE_LENGTH } from '../dln/social/leaderboard';

export const inviteLink = (code: string) => `parn://join?code=${cleanCode(code)}`;

export function joinCodeOf(url: string | null | undefined): string | null {
  const m = /^parn:\/\/join(?:\/([A-Za-z0-9-]+)|\?(?:.*&)?code=([A-Za-z0-9-]+))/.exec(url ?? '');
  const code = cleanCode((m && (m[1] || m[2])) || '');
  return code.length === LB_CODE_LENGTH ? code : null;
}

/** Calls `onCode` for an invite link that started the app or arrived while it runs. */
export function useInviteLink(onCode: (code: string) => void): void {
  useEffect(() => {
    let live = true;
    void Linking.getInitialURL()
      .then((u) => {
        const c = joinCodeOf(u);
        if (live && c) onCode(c);
      })
      .catch(() => undefined);
    const sub = Linking.addEventListener('url', ({ url }) => {
      const c = joinCodeOf(url);
      if (c) onCode(c);
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [onCode]);
}
