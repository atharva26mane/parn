// Group invite sheet (opened from a `?join=CODE` link). Ports `showInvite` and the join click rules of the
// deep-link block (old index.html ~8032-8087). Returns what the sheet shows; the drawing is UI.
import type { LbMe, LbPeek, RpcError } from './rpc';
import { isMissingFn } from './rpc';

export type InviteSheet =
  | { kind: 'signIn'; title: string; text: string }
  | { kind: 'waiting'; title: string; text: string }
  | { kind: 'error'; title: string; text: string }
  | { kind: 'invalid'; title: string; text: string; clearPending: true }
  | { kind: 'joined'; title: string; meta: string; groupId: string; clearPending: true }
  | { kind: 'full'; title: string; text: string; clearPending: true }
  | {
      kind: 'ask';
      title: string;
      meta: string;
      code: string;
      /** Already on the leaderboard: "You will join as X." */
      joinAs: string | null;
      /** Not a member yet: nickname form, prefilled with the settings name. */
      nickPrefill: string | null;
    };

export const INVITE_ANON_LABEL = 'Show me as Anonymous';
export const INVITE_ANON_SUB = 'Group members see a random animal name.';
export const INVITE_ONLY_GROUP = 'Only this group sees you. You are not added to the global board.';
export const INVITE_JOIN = 'Join group';
export const INVITE_NOT_NOW = 'Not now';
export const INVITE_OPEN = 'Open the group';
export const INVITE_JOINED_TOAST = 'You joined the group';
export const INVITE_JOINED_BUZZ = 15;
export const INVITE_NICK_SHORT = 'Nickname needs 2 to 20 letters';
/** Wait up to 20 s for sign-in before showing a pending invite. */
export const INVITE_WAIT_MS = 20000;

/** "3 members · weekly leaderboard". */
export function inviteMeta(members: number): string {
  return members + (members === 1 ? ' member' : ' members') + ' · weekly leaderboard';
}

export interface InviteInput {
  code: string;
  signedIn: boolean;
  approved: boolean;
  /** Result of `lb_group_peek`; null when not called yet. */
  peek: { data: LbPeek[] | null; error: RpcError | null } | null;
  me: LbMe | null;
  /** Settings name. */
  name: string | undefined;
}

export function inviteSheet(i: InviteInput): InviteSheet {
  if (!i.signedIn)
    return {
      kind: 'signIn',
      title: 'Sign in to see this invite',
      text: 'Someone invited you to a Daily Log group. Sign in with Google and get approved, then it opens here.',
    };
  if (!i.approved)
    return {
      kind: 'waiting',
      title: 'Waiting for approval',
      text: 'Once your account is approved, this group invite will open for you.',
    };
  const r = i.peek || { data: null, error: null };
  if (r.error)
    return {
      kind: 'error',
      title: 'Could not open the invite',
      text: isMissingFn(r.error.message || '')
        ? 'The leaderboard SQL has not been updated yet.'
        : r.error.message || 'Try again in a moment.',
    };
  const g = r.data && r.data[0];
  if (!g)
    return {
      kind: 'invalid',
      title: 'This invite is not valid',
      text: 'The group code ' + i.code + ' was not found. Ask your friend for a new link.',
      clearPending: true,
    };
  const meta = inviteMeta(g.members);
  if (g.joined)
    return { kind: 'joined', title: 'You are already in ' + g.name, meta, groupId: g.id, clearPending: true };
  if (g.is_full)
    return { kind: 'full', title: g.name + ' is full', text: 'This group has 50 people already.', clearPending: true };
  const member = !!(i.me && i.me.member);
  const joinAs = i.me && i.me.member ? (i.me.anonymous ? 'Anonymous' : i.me.nickname) : null;
  return {
    kind: 'ask',
    title: g.inviter + ' invited you to ' + g.name,
    meta,
    code: g.code,
    joinAs,
    nickPrefill: member ? null : (i.name || '').trim().slice(0, 20),
  };
}

/** Toast when `lb_join` / `lb_join_group` fails inside the invite sheet. */
export function inviteJoinError(e: RpcError | null | 'offline'): string {
  if (e === 'offline') return 'Could not join. Try again';
  return (e && e.message) || 'Could not join';
}
