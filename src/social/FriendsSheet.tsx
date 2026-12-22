// The friends leaderboard sheet (Daily Log Next features/friends/FriendsSheet.tsx): join with a nickname, the
// global board and group boards (your rank and points, the gap to the next person, top three, everyone else),
// groups with an 8-letter invite code, and "How points work". Admin approval and Snippets are left out of Parn.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { getDb } from '../db';
import { getProfile } from '../db/profile';
import { BottomSheet, Button, Card, Chip, Icons, KitText, SegmentedControl, Switch, Tappable, TextField, useToast } from '../components/kit';
import { checkGroupCode, checkGroupName, checkNick, defaultNick, heroGap, listRows, podium, weekBars, weekDayIndex } from '../dln/social/leaderboard';
import { mondayOf } from '../dln/time/day';
import { haptic } from '../lib/haptics';
import { useTheme } from '../theme';
import { size } from '../theme/tokens';
import {
  cachedBoards,
  cachedMe,
  createGroup,
  join,
  joinGroup,
  leave,
  leaveGroup,
  loadBoard,
  loadGroups,
  loadMe,
  myWeekScore,
  peekGroup,
  setGlobal,
  type LbGroup,
  type LbMe,
  type LbPeek,
  type LbRow,
  type RpcClient,
} from './lb';
import { avatarLook } from './avatar';
import { liveRpc } from './liveRpc';
import { inviteLink } from './inviteLink';
import { BoardSkeleton, PodRise, RowIn, useCountUp } from './boardMotion';

type Tab = 'global' | 'groups';
type Form = '' | 'new' | 'join';

export function FriendsSheet({ visible, onClose, userId, today, client = liveRpc, startTab, startGroup, joinCode }: { visible: boolean; onClose: () => void; userId: string; today: string; client?: RpcClient; startTab?: Tab; startGroup?: string | null; joinCode?: string | null }) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('friends.sheetTitle')} testID="friends-sheet" toasts>
      {visible ? <FriendsBody userId={userId} today={today} client={client} startTab={startTab} startGroup={startGroup} joinCode={joinCode ?? null} /> : null}
    </BottomSheet>
  );
}

function FriendsBody({ userId, today, client, startTab, startGroup, joinCode }: { userId: string; today: string; client: RpcClient; startTab?: Tab; startGroup?: string | null; joinCode: string | null }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [me, setMe] = useState<LbMe | null>(null);
  const [groups, setGroups] = useState<LbGroup[]>([]);
  const [tab, setTab] = useState<Tab>(startTab ?? 'global');
  const [gid, setGid] = useState<string | null>(startGroup ?? null);
  const [rows, setRows] = useState<LbRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState('');
  const [form, setForm] = useState<Form>('');
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState('');
  const [sure, setSure] = useState('');
  const [myDaily, setMyDaily] = useState<number[]>([]);
  const [name, setName] = useState('');
  const [invite, setInvite] = useState<{ code: string; peek: LbPeek | null; failed: boolean } | null>(null);

  const say = useCallback((message: string, kind: 'success' | 'warning' = 'success') => toast({ message, kind }), [toast]);
  const failText = useCallback((r: { missing: boolean }) => t(r.missing ? 'friends.notSetUp' : 'friends.failed'), [t]);

  const refreshBoard = useCallback(async (m: LbMe, nextTab: Tab, nextGid: string | null) => {
    setNote('');
    if (!m.member || (nextTab === 'groups' && !nextGid)) {
      setRows(null);
      return;
    }
    const db = await getDb();
    const cache = await cachedBoards(db, userId);
    const key = nextTab === 'global' ? 'global' : `g:${nextGid}`;
    const old = cache[key];
    const week = mondayOf(today);
    setRows(old && old.week === week ? old.rows : null);
    setLoading(!(old && old.week === week));
    const r = await loadBoard(client, db, userId, today, m, nextTab, nextGid);
    setLoading(false);
    setRows(r.rows);
    if (r.error !== null) setNote(r.missing ? t('friends.notSetUp') : r.rows ? t('friends.offline') : t('friends.loadFailed'));
    if (r.movedUpTo) {
      say(t('friends.toastUp', { rank: r.movedUpTo }));
      haptic.success();
    }
    void myWeekScore(db, userId, today).then((w) => setMyDaily(w.daily)).catch(() => undefined);
  }, [client, say, t, today, userId]);

  // First open: what the phone knows, then the server.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const db = await getDb();
      const [old, profile] = await Promise.all([cachedMe(db, userId), getProfile(db, userId).catch(() => null)]);
      setName(profile?.name ?? '');
      setMe(old);
      const m = await loadMe(client, db, userId);
      setMe(m);
      if (joinCode) {
        const p = await peekGroup(client, joinCode);
        setInvite({ code: joinCode, peek: p.ok ? p.data : null, failed: !p.ok });
      }
      if (!m.member) return;
      const g = await loadGroups(client);
      setGroups(g);
      const pick = startGroup && g.some((x) => x.id === startGroup) ? startGroup : g[0]?.id ?? null;
      setGid(pick);
      await refreshBoard(m, startTab ?? 'global', pick);
    })().catch(() => setNote(t('friends.loadFailed')));
  }, [client, joinCode, refreshBoard, startGroup, startTab, t, userId]);

  // A button that needs a second tap: the first tap arms it for 3 seconds.
  const armed = (id: string) => {
    if (sure === id) return true;
    setSure(id);
    setTimeout(() => setSure((s) => (s === id ? '' : s)), 3000);
    return false;
  };

  const pickTab = (next: Tab) => {
    setTab(next);
    setForm('');
    if (me) void refreshBoard(me, next, gid);
  };

  const save = async (nick: string, anon: boolean, global: boolean) => {
    const bad = checkNick(nick);
    if (bad) return say(t('friends.checkNick'), 'warning');
    setBusy('save');
    const db = await getDb();
    const r = await join(client, db, userId, nick, anon, global);
    setBusy('');
    if (!r.ok) return say(failText(r), 'warning');
    setMe(r.data);
    setEdit(false);
    say(t('friends.toastJoined'));
    haptic.success();
    const g = await loadGroups(client);
    setGroups(g);
    const pick = gid && g.some((x) => x.id === gid) ? gid : g[0]?.id ?? null;
    setGid(pick);
    await refreshBoard(r.data, tab, pick);
  };

  const doLeave = async () => {
    if (!armed('leave')) return;
    const db = await getDb();
    const r = await leave(client, db, userId);
    if (!r.ok) return say(failText(r), 'warning');
    setMe({ member: false });
    setGroups([]);
    setGid(null);
    setRows(null);
    setEdit(false);
    say(t('friends.toastLeft'));
  };

  const toggleGlobal = async () => {
    if (!me?.member) return;
    const on = !me.in_global;
    if (!on && !armed('global')) return;
    const db = await getDb();
    const r = await setGlobal(client, db, userId, me, on);
    if (!r.ok) return say(failText(r), 'warning');
    setMe(r.data);
    say(t(on ? 'friends.toastOnGlobal' : 'friends.toastLeftGlobal'));
    if (tab === 'global') await refreshBoard(r.data, 'global', gid);
  };

  const makeGroup = async (groupName: string) => {
    if (checkGroupName(groupName)) return say(t('friends.checkGroup'), 'warning');
    setBusy('create');
    const r = await createGroup(client, groupName);
    setBusy('');
    if (!r.ok) return say(r.missing ? t('friends.notSetUp') : r.error || t('friends.failed'), 'warning');
    setGroups(await loadGroups(client));
    setGid(r.data.id);
    setForm('');
    say(t('friends.toastCreated'));
    if (me) await refreshBoard(me, 'groups', r.data.id);
  };

  const enterCode = async (code: string) => {
    if (checkGroupCode(code.replace(/[^A-Za-z0-9]/g, ''))) return say(t('friends.checkCode'), 'warning');
    setBusy('join');
    const r = await joinGroup(client, code);
    setBusy('');
    if (!r.ok) return say(r.missing ? t('friends.notSetUp') : r.error || t('friends.failed'), 'warning');
    setGroups(await loadGroups(client));
    setGid(r.data.id);
    setForm('');
    say(t('friends.toastJoinedGroup'));
    if (me) await refreshBoard(me, 'groups', r.data.id);
  };

  const quitGroup = async () => {
    if (!gid || !armed('leaveGroup')) return;
    const r = await leaveGroup(client, gid);
    if (!r.ok) return say(failText(r), 'warning');
    const g = await loadGroups(client);
    setGroups(g);
    const next = g[0]?.id ?? null;
    setGid(next);
    say(t('friends.toastLeftGroup'));
    if (me) await refreshBoard(me, 'groups', next);
  };

  const shareGroup = (g: LbGroup) => {
    void Share.share({ message: t('friends.shareText', { name: g.name, code: g.code, link: inviteLink(g.code) }) }).catch(() => undefined);
  };

  // Joining from an invite: someone new joins with a nickname, only for this group (not the global board).
  const acceptInvite = async (nick: string, anon: boolean) => {
    if (!invite?.peek || !me) return;
    let m = me;
    if (!m.member) {
      if (checkNick(nick)) return say(t('friends.checkNick'), 'warning');
      setBusy('invite');
      const db = await getDb();
      const r = await join(client, db, userId, nick, anon, false);
      if (!r.ok) {
        setBusy('');
        return say(failText(r), 'warning');
      }
      m = r.data;
      setMe(m);
    }
    setBusy('invite');
    const g = await joinGroup(client, invite.code);
    setBusy('');
    if (!g.ok) return say(g.missing ? t('friends.notSetUp') : g.error || t('friends.failed'), 'warning');
    setInvite(null);
    setGroups(await loadGroups(client));
    setGid(g.data.id);
    setTab('groups');
    setForm('');
    say(t('friends.toastJoinedGroup'));
    haptic.success();
    await refreshBoard(m, 'groups', g.data.id);
  };

  if (!me) return note ? <KitText tone="text2">{note}</KitText> : <BoardSkeleton testID="friends-loading" />;

  if (invite)
    return (
      <View style={styles.body}>
        <InviteCard invite={invite} me={me} name={name} busy={busy === 'invite'} onJoin={(n, a) => void acceptInvite(n, a)} onSkip={() => setInvite(null)} />
      </View>
    );

  if (!me.member || edit)
    return (
      <View style={styles.body}>
        <KitText size="caption" tone="text2">{weekText(t, today)}</KitText>
        <JoinForm editing={edit && me.member} me={me} name={name} busy={busy === 'save'} sure={sure === 'leave'} onSave={(n, a, g) => void save(n, a, g)} onCancel={() => setEdit(false)} onLeave={() => void doLeave()} />
        {note ? <KitText tone="warn">{note}</KitText> : null}
        <How />
      </View>
    );

  const group = groups.find((g) => g.id === gid) ?? null;
  const shown = me.anonymous ? t('friends.anonymous') : me.nickname;

  return (
    <View style={styles.body}>
      <KitText size="caption" tone="text2">{weekText(t, today)}</KitText>
      <SegmentedControl label={t('friends.tabs')} options={[{ value: 'global', label: t('friends.tabGlobal') }, { value: 'groups', label: t('friends.tabGroups') }]} value={tab} onChange={pickTab} testID="friends-tab" />
      {tab === 'groups' ? (
        <View style={styles.stack}>
          <View style={styles.chips}>
            {groups.map((g) => (
              <Chip key={g.id} label={g.name} selected={g.id === gid && !form} onPress={() => { setGid(g.id); setForm(''); void refreshBoard(me, 'groups', g.id); }} testID={`friends-group-${g.id}`} />
            ))}
            <Chip label={t('friends.newGroup')} selected={form === 'new'} onPress={() => setForm(form === 'new' ? '' : 'new')} testID="friends-new" />
            <Chip label={t('friends.joinCode')} selected={form === 'join'} onPress={() => setForm(form === 'join' ? '' : 'join')} testID="friends-join-code" />
          </View>
          {form === 'new' ? <OneField label={t('friends.groupName')} max={24} button={t('friends.createGroup')} busy={busy === 'create'} onSubmit={(v) => void makeGroup(v)} testID="friends-group-name" /> : null}
          {form === 'join' ? <OneField label={t('friends.code')} help={t('friends.codeHint')} max={9} caps button={t('friends.joinGroup')} busy={busy === 'join'} onSubmit={(v) => void enterCode(v)} testID="friends-code" /> : null}
          {!form && group ? (
            <View style={styles.groupRow}>
              <KitText size="label" tone="text2" style={styles.grow}>{t('friends.groupLine', { count: group.members, code: group.code })}</KitText>
              <Button small variant="secondary" label={t('friends.invite')} onPress={() => shareGroup(group)} testID="friends-invite" />
            </View>
          ) : null}
          {!form && !groups.length ? <NoGroups onPick={setForm} /> : null}
        </View>
      ) : null}
      {note ? <KitText tone="warn" >{note}</KitText> : null}
      {!form && (tab === 'global' ? me.in_global : !!group) ? (
        <Board rows={rows} loading={loading} myDaily={myDaily} empty={t(tab === 'global' ? 'friends.emptyGlobal' : 'friends.emptyGroup')} />
      ) : null}
      {tab === 'groups' && !form && group ? (
        <Button full variant="danger" label={sure === 'leaveGroup' ? t('friends.tapAgain') : t('friends.leaveGroup')} onPress={() => void quitGroup()} testID="friends-leave-group" />
      ) : null}
      {tab === 'global' ? (
        <View style={styles.stack}>
          <View style={styles.pair}>
            <View style={styles.grow}><Button variant="outline" label={t('friends.edit')} onPress={() => setEdit(true)} testID="friends-edit" /></View>
            <View style={styles.grow}>
              <Button variant={me.in_global ? 'outline' : 'primary'} label={me.in_global ? (sure === 'global' ? t('friends.tapAgain') : t('friends.leaveGlobal')) : t('friends.joinGlobal')} onPress={() => void toggleGlobal()} testID="friends-global" />
            </View>
          </View>
          <KitText size="caption" tone="text2">{t(me.in_global ? 'friends.shownOn' : 'friends.shownOff', { name: shown })}</KitText>
        </View>
      ) : null}
      <How />
    </View>
  );
}

function weekText(t: TFunction, today: string): string {
  const left = 6 - weekDayIndex(today);
  return left === 0 ? t('friends.weekLast') : t('friends.weekLeft', { count: left });
}

/** Groups tab with no groups yet: Daily Log Next's "Your own league" card. */
function NoGroups({ onPick }: { onPick: (f: Form) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <Card testID="friends-no-groups">
      <View style={[styles.lbIcon, { backgroundColor: colors.accentSoft, borderRadius: radius.pill }]}>
        <Icons.Star size={size.iconLg} color={colors.accent} weight="fill" />
      </View>
      <KitText size="subhead" role="bodyBold" header>{t('friends.leagueTitle')}</KitText>
      <KitText tone="text2">{t('friends.noGroups')}</KitText>
      <Button full label={t('friends.createAGroup')} onPress={() => onPick('new')} testID="friends-no-groups-new" />
      <Button full variant="outline" label={t('friends.haveCode')} onPress={() => onPick('join')} testID="friends-no-groups-code" />
    </Card>
  );
}

function JoinForm({ editing, me, name, busy, sure, onSave, onCancel, onLeave }: { editing: boolean; me: LbMe; name: string; busy: boolean; sure: boolean; onSave: (nick: string, anon: boolean, global: boolean) => void; onCancel: () => void; onLeave: () => void }) {
  const { t } = useTranslation();
  const [nick, setNick] = useState(editing && me.member ? me.nickname : defaultNick(name));
  const [anon, setAnon] = useState(!!(editing && me.member && me.anonymous));
  const [global, setGlobalOn] = useState(!editing || !!(me.member && me.in_global));
  const [lastName, setLastName] = useState(name);
  if (name !== lastName) {
    setLastName(name);
    if (!editing && !nick) setNick(defaultNick(name));
  }
  return (
    <Card testID="friends-join">
      <View style={styles.stack}>
        {editing ? null : (
          <>
            <KitText size="subhead" role="bodySemi" header>{t('friends.introTitle')}</KitText>
            <KitText tone="text2">{t('friends.introText')}</KitText>
          </>
        )}
        <TextField label={t('friends.nick')} value={nick} onChangeText={setNick} placeholder={t('friends.nickHint')} maxLength={20} testID="friends-nick" />
        <Switch label={t('friends.anon')} value={anon} onChange={setAnon} testID="friends-anon" />
        <KitText size="caption" tone="text2">{t('friends.anonHelp')}</KitText>
        <Switch label={t('friends.global')} value={global} onChange={setGlobalOn} testID="friends-global-on" />
        <KitText size="caption" tone="text2">{t('friends.globalHelp')}</KitText>
        <Button full label={editing ? t('friends.save') : t('friends.join')} loading={busy} onPress={() => onSave(nick, anon, global)} testID="friends-save" />
        {editing ? (
          <>
            <View style={styles.pair}>
              <View style={styles.grow}><Button variant="outline" label={t('friends.cancel')} onPress={onCancel} testID="friends-cancel" /></View>
              <View style={styles.grow}><Button variant="danger" label={sure ? t('friends.tapAgain') : t('friends.deleteProfile')} onPress={onLeave} testID="friends-delete" /></View>
            </View>
            <KitText size="caption" tone="text2">{t('friends.deleteNote')}</KitText>
          </>
        ) : null}
      </View>
    </Card>
  );
}

function InviteCard({ invite, me, name, busy, onJoin, onSkip }: { invite: { code: string; peek: LbPeek | null; failed: boolean }; me: LbMe; name: string; busy: boolean; onJoin: (nick: string, anon: boolean) => void; onSkip: () => void }) {
  const { t } = useTranslation();
  const [nick, setNick] = useState(defaultNick(name));
  const [anon, setAnon] = useState(false);
  const p = invite.peek;
  const line = invite.failed ? t('friends.loadFailed') : !p ? t('friends.inviteBad', { code: invite.code }) : p.joined ? t('friends.inviteAlready', { name: p.name }) : p.is_full ? t('friends.inviteFull', { name: p.name }) : null;
  const canJoin = !!p && !p.joined && !p.is_full;
  return (
    <Card testID="friends-invite-card">
      <View style={styles.stack}>
        {p ? <KitText size="subhead" role="bodySemi" header>{p.inviter ? t('friends.inviteTitle', { inviter: p.inviter, name: p.name }) : t('friends.inviteTitleAnon', { name: p.name })}</KitText> : null}
        {p ? <KitText size="caption" tone="text2">{t('friends.inviteMeta', { count: p.members })}</KitText> : null}
        {line ? <KitText tone="text2">{line}</KitText> : null}
        {canJoin && me.member ? <KitText tone="text2">{t('friends.inviteAs', { name: me.anonymous ? t('friends.anonymous') : me.nickname })}</KitText> : null}
        {canJoin && !me.member ? (
          <>
            <TextField label={t('friends.nick')} value={nick} onChangeText={setNick} placeholder={t('friends.nickHint')} maxLength={20} testID="friends-invite-nick" />
            <Switch label={t('friends.anon')} value={anon} onChange={setAnon} testID="friends-invite-anon" />
            <KitText size="caption" tone="text2">{t('friends.inviteOnly')}</KitText>
          </>
        ) : null}
        {canJoin ? <Button full label={t('friends.inviteJoin')} loading={busy} onPress={() => onJoin(nick, anon)} testID="friends-invite-join" /> : null}
        <Button full variant="outline" label={t('friends.inviteNotNow')} onPress={onSkip} testID="friends-invite-skip" />
      </View>
    </Card>
  );
}

function OneField({ label, help, max, caps, button, busy, onSubmit, testID }: { label: string; help?: string; max: number; caps?: boolean; button: string; busy: boolean; onSubmit: (v: string) => void; testID: string }) {
  const [v, setV] = useState('');
  return (
    <Card>
      <View style={styles.stack}>
        <TextField label={label} help={help} value={v} onChangeText={(x) => setV(caps ? x.toUpperCase() : x)} maxLength={max} testID={testID} onSubmitEditing={() => onSubmit(v)} />
        <Button full label={button} loading={busy} onPress={() => onSubmit(v)} testID={`${testID}-go`} />
      </View>
    </Card>
  );
}

function Board({ rows, loading, myDaily, empty }: { rows: LbRow[] | null; loading: boolean; myDaily: number[]; empty: string }) {
  const { t } = useTranslation();
  if (loading && !rows) return <BoardSkeleton testID="friends-loading" />;
  if (!rows || !rows.length)
    return (
      <Card testID="friends-empty">
        <KitText tone="text2">{empty}</KitText>
      </Card>
    );
  const me = rows.find((r) => r.is_me);
  const gap = me ? gapText(t, rows) : null;
  const top = podium(rows);
  return (
    <View style={styles.stack} testID="friends-board">
      {me ? (
        <Card testID="friends-hero">
          <View style={styles.heroTop}>
            <KitText size="heading" role="display" tabular>{t('friends.rank', { rank: me.rank })}</KitText>
            <View style={styles.heroPts}>
              <CountUp n={me.points} />
              <KitText size="caption" tone="text2">{t('friends.pointsWeek')}</KitText>
            </View>
          </View>
          {gap ? <KitText tone="text2">{gap}</KitText> : null}
          <Bars daily={myDaily} tall />
        </Card>
      ) : null}
      {top ? (
        <View style={styles.podium} testID="friends-podium">
          {top.map(({ row, place, height }) => (
            <View key={place} style={styles.pod}>
              <Avatar row={row} />
              <KitText size="caption" role="bodySemi" align="center">{row.is_me ? t('friends.podiumYou', { name: row.name }) : row.name}</KitText>
              <KitText size="caption" tone="text2" align="center">{t('friends.pts', { n: row.points })}</KitText>
              <PodBar place={place} height={height} />
            </View>
          ))}
        </View>
      ) : null}
      {listRows(rows).map((r, i) => (
        <ListRow key={`${r.rank}-${i}`} row={r} index={i} />
      ))}
    </View>
  );
}

function gapText(t: TFunction, rows: LbRow[]): string | null {
  const g = heroGap(rows);
  if (!g) return null;
  const me = rows.find((r) => r.is_me) as LbRow;
  const i = rows.indexOf(me);
  if (me.rank === 1 && rows.length > 1) return t('friends.gapLead', { n: Math.max(0, me.points - (rows[i + 1]?.points ?? 0)) });
  if (me.rank === 1) return t('friends.gapFirst');
  const above = rows[i - 1];
  return above ? t('friends.gapPass', { n: Math.max(1, above.points - me.points + 1), name: above.name }) : null;
}

function CountUp({ n }: { n: number }) {
  const shown = useCountUp(n);
  return <KitText size="title" role="displayBold" tabular>{String(shown)}</KitText>;
}

function PodBar({ place, height }: { place: 1 | 2 | 3; height: number }) {
  const { colors, radius } = useTheme();
  return (
    <PodRise place={place} height={height} style={[styles.podBar, { backgroundColor: place === 1 ? colors.accent : colors.surface2, borderTopLeftRadius: radius.chip, borderTopRightRadius: radius.chip }]}>
      <KitText size="subhead" role="displayBold" tone={place === 1 ? 'onAccent' : 'text'}>{String(place)}</KitText>
    </PodRise>
  );
}

function ListRow({ row, index }: { row: LbRow; index: number }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <RowIn index={index} style={[styles.row, { backgroundColor: row.is_me ? colors.accentSoft : colors.surface, borderRadius: radius.card }]} testID={row.is_me ? 'friends-row-me' : undefined}>
      <KitText size="label" role="bodySemi" tone="text2" tabular style={styles.rank}>{String(row.rank)}</KitText>
      <Avatar row={row} small />
      <View style={[styles.grow, styles.nameRow]}>
        <KitText role="bodySemi" style={styles.shrink}>{row.name}</KitText>
        {row.is_me ? (
          <View style={[styles.youTag, { backgroundColor: colors.accent, borderRadius: radius.pill }]}>
            <KitText size="caption" role="bodyBold" tone="onAccent">{t('friends.you')}</KitText>
          </View>
        ) : null}
      </View>
      <Bars daily={row.daily} />
      <KitText role="bodyBold" tabular>{String(row.points)}</KitText>
    </RowIn>
  );
}

function Avatar({ row, small }: { row: Pick<LbRow, 'anon' | 'name'>; small?: boolean }) {
  const { colors } = useTheme();
  const a = avatarLook(row, colors);
  const s = small ? 32 : 44;
  return (
    <View style={[styles.avatar, { width: s, height: s, borderRadius: s / 2, backgroundColor: a.bg }]}>
      <KitText size={small ? 'label' : 'subhead'} role="displayBold" tone="onAccent">{a.letter}</KitText>
    </View>
  );
}

function Bars({ daily, tall }: { daily: readonly (number | undefined)[] | null; tall?: boolean }) {
  const { colors } = useTheme();
  const h = tall ? 40 : 20;
  return (
    <View style={[styles.bars, { height: h, width: tall ? undefined : 56 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {weekBars(daily).map((b, i) => (
        <View key={i} style={[styles.bar, { height: (h * b.height) / 100, backgroundColor: b.off ? colors.line : colors.accent }]} />
      ))}
    </View>
  );
}

function How() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rows: [string, number][] = [['howWater', 30], ['howTodos', 25], ['howFood', 15], ['howSleep', 15], ['howMeds', 15]];
  return (
    <View style={styles.stack}>
      <Tappable label={t(open ? 'friends.howHide' : 'friends.howShow')} onPress={() => setOpen(!open)} testID="friends-how">
        <KitText role="bodySemi" tone="accent">{t('friends.howTitle')}</KitText>
      </Tappable>
      {open ? (
        <Card>
          <View style={styles.stack}>
            <KitText tone="text2">{t('friends.howText')}</KitText>
            {rows.map(([k, v]) => (
              <View key={k} style={styles.howRow}>
                <KitText style={styles.grow}>{t(`friends.${k}`)}</KitText>
                <KitText role="bodySemi" tabular>{String(v)}</KitText>
              </View>
            ))}
            <KitText size="caption" tone="text2">{t('friends.howFoot')}</KitText>
          </View>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
  stack: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pair: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  heroPts: { alignItems: 'flex-end' },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  pod: { flex: 1, alignItems: 'center', gap: 4 },
  podBar: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  rank: { width: 24 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  bar: { flex: 1, borderRadius: 2 },
  howRow: { flexDirection: 'row', gap: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  shrink: { flexShrink: 1 },
  youTag: { paddingHorizontal: 8, paddingVertical: 2 },
  lbIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
