// The bot list, like Messages (docs/design/REVIEW.md, fix 1): full-bleed rows with an avatar, the newest
// message, when it was, and what the bot is doing or what's wrong. Recent activity first; a bot that
// needs your OK goes to the top. Phone and folded Duo: a large title. Desktop and the open Duo in
// landscape (`compact`): the sidebar, with its own header.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert, Menu } from '@/components/alert';
import { BotAvatar } from '@/components/BotSprite';
import { openBotSheet } from '@/components/ChatHeader';
import { useBusyWatch } from '@/components/busyWatch';
import { isDesktop } from '@/components/desktop';
import { Icon } from '@/components/AppIcons';
import { Badge } from '@/components/Chips';
import { EmptyState } from '@/components/States';
import { liveRuns } from '@/components/liveRuns';
import { fetch } from '@/components/net';
import { syncNow } from '@/components/sync';
import { useBotMood } from '@/components/useBotMood';
import { useGaugeSnapshot } from '@/components/useUsage';
import { UsageGauge } from '@/components/UsageParts';
import { getConnection, listBots, onBotsChanged, type SavedBot } from '@/lib/bots';
import { connectError, doingLine, errorLine, latestPreview, rowTime, sortRows, type BotPreview, type ConnectState } from '@/lib/botList';
import { HermesClient, type FetchLike } from '@/lib/hermes';
import { nameOf } from '@/lib/names';
import { maxScale } from '@/lib/type';
import type { UsageSnapshot } from '@/lib/usage';
const REFRESH_MS = 15_000;
// The last thing seen for each bot survives leaving and coming back to the list, so rows don't flash empty.
const previewCache = new Map<string, BotPreview>();

/** Re-renders when any bot starts or stops waiting for an OK. */
function useApprovalTick(): number {
  const [n, setN] = useState(0);
  useEffect(() => liveRuns.onApprovals(() => setN((v) => v + 1)), []);
  return n;
}
import { RoomListRow } from '@/components/RoomRow';
import { useRoomRows } from '@/components/roomsClient';
import { makeStyles, useTheme } from '@/components/theme';
import { onColor } from '@/lib/theme';
import { PICKER_THEMES } from '@/lib/themes';

/**
 * The saved bots. onSelect opens a chat (pushes a screen on phones, fills the chat pane in two panes).
 * compact: the sidebar next to a chat (desktop and the open Duo in landscape).
 */
export function BotList({ onSelect, selected, compact = false, onSelectRoom, selectedRoom }: { onSelect: (bot: string) => void; selected?: string | null; compact?: boolean; onSelectRoom?: (room: string) => void; selectedRoom?: string | null }) {
  const { colors, label, theme } = useTheme();
  const card = !!theme.shape.listCard;
  const styles = useStyles();
  const [bots, setBots] = useState<SavedBot[] | null>(null);
  const [status, setStatus] = useState<Record<string, ConnectState>>({});
  const [previews, setPreviews] = useState<Record<string, BotPreview>>(() => Object.fromEntries(previewCache));
  useBusyWatch();
  const approvals = useApprovalTick();
  const insets = useSafeAreaInsets();
  const usage = useGaugeSnapshot();
  // Group rooms on Hermes (card 8): a row each, above the bots. None when Hermes has no rooms or isn't reachable.
  const { rows: rooms, supported: roomsSupported } = useRoomRows();

  const load = useCallback(() => {
    let live = true;
    const check = async (list: SavedBot[]) => {
      await Promise.all(
        list.map(async (b) => {
          const conn = await getConnection(b.bot);
          if (!conn) return;
          const client = new HermesClient(conn, fetch as unknown as FetchLike);
          try {
            await client.check();
            if (live) setStatus((s) => ({ ...s, [b.bot]: 'ok' }));
          } catch (e) {
            if (live) setStatus((s) => ({ ...s, [b.bot]: connectError((e as { status?: number }).status, (e as Error).message) }));
            return; // keep the last preview
          }
          try {
            const p = await latestPreview(client);
            previewCache.set(b.bot, p);
            if (live) setPreviews((cur) => ({ ...cur, [b.bot]: p }));
          } catch {
            // keep the last preview
          }
        }),
      );
    };
    const show = () =>
      listBots().then(async (list) => {
        if (!live) return;
        setBots(list);
        setStatus((s) => Object.fromEntries(list.map((b) => [b.bot, s[b.bot] ?? 'checking'])));
        await check(list);
      });
    // Show what's on this device right away, then again if Hermes says the list changed
    // (a bot made, deleted or hidden on another device). Sync saves through lib/bots, which fires onBotsChanged.
    const off = onBotsChanged(() => void show());
    show().then(() => syncNow());
    const id = setInterval(() => void listBots().then((list) => (live ? check(list) : undefined)), REFRESH_MS);
    return () => {
      live = false;
      off();
      clearInterval(id);
    };
  }, []);
  useFocusEffect(load);

  // `approvals` is a dependency so the order follows a bot starting or stopping needing an OK.
  const rows = useMemo(
    () => sortRows((bots ?? []).map((saved) => ({ bot: saved.bot, saved, needsYou: !!liveRuns.needsYou(saved.bot), at: previews[saved.bot]?.at ?? null }))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bots, previews, approvals],
  );

  const appMenu = (anchor?: { x: number; y: number }) =>
    Menu.show(
      'Dork Bot',
      [
        { text: 'Search all chats…', icon: 'search', onPress: () => router.push('/search') },
        { text: 'Usage…', icon: 'clock', onPress: () => router.push('/usage') },
        { text: 'Notifications…', icon: 'chats', onPress: () => router.push('/notifications') },
        // Only once there is a choice (Classic alone has nothing to pick).
        ...(PICKER_THEMES.length > 1 ? [{ text: 'Appearance…', icon: 'palette' as const, onPress: () => router.push('/appearance') }] : []),
        { text: 'Add with a code…', icon: 'plus', onPress: () => router.push('/add') },
        { text: 'Show hidden bots', icon: 'info', onPress: () => router.push('/new') },
        { text: 'Cancel', style: 'cancel' },
      ],
      anchor,
    );

  // Compose: New bot, or a menu with New group chat when this Hermes runs rooms and there are 2+ bots.
  const compose = (anchor?: { x: number; y: number }) =>
    roomsSupported && (bots?.length ?? 0) >= 2
      ? Menu.show('New', [{ text: 'New bot', icon: 'plus', onPress: () => router.push('/new') }, { text: 'New group chat', icon: 'chats', onPress: () => router.push('/room-new') }, { text: 'Cancel', style: 'cancel' }], anchor)
      : router.push('/new');

  const header = <ListHeader compact={compact} top={insets.top} usage={usage} onMenu={appMenu} onCompose={compose} />;
  if (bots === null) return <View style={styles.screen}>{header}</View>;

  const open = (b: SavedBot) => {
    const s = status[b.bot];
    if (typeof s === 'object' && s.error === 'key') return router.push('/add');
    if (typeof s === 'object' && s.error === 'other') return Alert.alert("Can't connect", s.detail);
    onSelect(b.bot);
  };

  return (
    <View style={styles.screen}>
      {header}
      <FlatList
        data={rows}
        keyExtractor={(r) => r.bot}
        ListHeaderComponent={
          rooms.length ? (
            <View>
              {rooms.map((r) => (
                <RoomListRow
                  key={r.id}
                  row={r}
                  label={(id) => nameOf(id, bots?.find((b) => b.bot === id)?.displayName)}
                  selected={r.id === selectedRoom}
                  compact={compact}
                  onPress={() => (onSelectRoom ? onSelectRoom(r.id) : router.push({ pathname: '/room/[id]', params: { id: r.id } }))}
                />
              ))}
            </View>
          ) : undefined
        }
        contentContainerStyle={rows.length ? (compact ? styles.listCompact : theme.pixel ? styles.listCards : card ? styles.listCard : styles.list) : styles.emptyWrap}
        ListEmptyComponent={
          <EmptyState
            style={{ marginTop: 0 }}
            icon={<Icon name="compose" size={26} color={colors.accent} />}
            title={label('No bots yet')}
            body={label("Tap New bot to make one, or to add a bot that's already on Hermes.")}
          />
        }
        renderItem={({ item, index }) => (
          <BotRow saved={item.saved} compact={compact} selected={item.bot === selected} state={status[item.bot]} preview={previews[item.bot]} onOpen={() => open(item.saved)} last={card && index === rows.length - 1} />
        )}
      />
    </View>
  );
}

function ListHeader({ compact, top, usage, onMenu, onCompose }: { compact: boolean; top: number; usage: UsageSnapshot | null; onMenu: (anchor?: { x: number; y: number }) => void; onCompose: (anchor?: { x: number; y: number }) => void }) {
  const { colors, theme, px, depth } = useTheme();
  const styles = useStyles();
  const hit = isDesktop ? 32 : 44;
  const icon = isDesktop ? 19 : 24;
  const term = theme.shape.brackets;
  // Paper: the large title is Instrument Serif at 46 (b1 comp); only the phone's large title, not the sidebar's.
  const serif = theme.pixel ? undefined : theme.fonts?.display;
  const circles = !!theme.shape.circleButtons;
  const arc = !!theme.pixel;
  const mono = term || arc; // wide faces (Terminal's mono, Arcade's Silkscreen) are capped at maxScale.mono
  // Arcade (c1): two square-ish buttons with the pressable edge, ... on the card color and + on the accent. The box is
  // 36 (desktop 32) inside the same 44 (32) target, so the touch size is unchanged.
  const boxButton = (name: 'ellipsis' | 'compose', a11y: string, fill: string, fg: string, onPress: (e: { nativeEvent: { pageX: number; pageY: number } }) => void) => (
    <Pressable
      onPress={(e) => onPress(e)}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }: { pressed: boolean }) => [styles.headerButton, { width: hit, height: hit }, pressed && !isDesktop && { opacity: 0.6 }]}
    >
      <View style={[styles.arcBox, { width: hit - 8, height: hit - 8, borderRadius: 12, backgroundColor: fill }, depth()]}>
        <Icon name={name} size={isDesktop ? 17 : 22} color={fg} />
      </View>
    </Pressable>
  );
  // Terminal: each header action is text (see textButton), so there is no icon box to size.
  const buttonStyle = ({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
    styles.headerButton,
    { width: hit, height: hit },
    (hovered || pressed) && isDesktop && { backgroundColor: colors.raised },
    pressed && !isDesktop && { opacity: 0.6 },
  ];
  // Terminal (a1): the two actions are text, "[ ... ]" and "[ + new ]", in the accent; same labels and 44 pt (desktop 32) targets.
  const textButton = (shown: string, a11y: string, onPress: (e: { nativeEvent: { pageX: number; pageY: number } }) => void) => (
    <Pressable
      onPress={(e) => onPress(e)}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.textAction, { minHeight: hit }, (hovered || pressed) && isDesktop && { backgroundColor: colors.raised }, pressed && !isDesktop && { opacity: 0.6 }]}
    >
      <Text style={styles.textActionText} maxFontSizeMultiplier={maxScale.mono} numberOfLines={1}>
        {shown}
      </Text>
    </Pressable>
  );
  const buttons = term ? (
    <View style={styles.headerButtons}>
      {textButton('[ ... ]', 'More', (e) => onMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }))}
      {textButton('[ + new ]', 'New bot', (e) => onCompose({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }))}
    </View>
  ) : arc ? (
    <View style={styles.headerButtons}>
      {boxButton('ellipsis', 'More', colors.card, colors.text, (e) => onMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }))}
      {boxButton('compose', 'New bot', colors.accent, onColor(colors.accent), (e) => onCompose({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }))}
    </View>
  ) : (
    <View style={styles.headerButtons}>
      <Pressable onPress={(e) => onMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })} accessibilityRole="button" accessibilityLabel="More" style={buttonStyle}>
        {circles ? (
          <View style={[styles.circle, { width: hit - 4, height: hit - 4, borderRadius: (hit - 4) / 2, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
            <Icon name="ellipsis" size={icon - 6} color={colors.text} />
          </View>
        ) : (
          <Icon name="ellipsis" size={icon} color={colors.accent} />
        )}
      </Pressable>
      <Pressable onPress={(e) => onCompose({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })} accessibilityRole="button" accessibilityLabel="New bot" style={buttonStyle}>
        {circles ? (
          <View style={[styles.circle, { width: hit - 4, height: hit - 4, borderRadius: (hit - 4) / 2, backgroundColor: colors.accent }]}>
            <Icon name="plus" size={icon - 4} color={onColor(colors.accent)} stroke={2.4} />
          </View>
        ) : (
          <Icon name="compose" size={icon} color={colors.accent} />
        )}
      </Pressable>
    </View>
  );
  const gauge = <UsageGauge snapshot={usage} onPress={() => router.push('/usage')} />;
  if (compact) {
    return (
      <View style={[styles.sidebarHeader, { paddingTop: top, minHeight: 56 + top }]}>
        <Text style={[styles.sidebarTitle, arc && px('display')]} accessibilityRole="header" accessibilityLabel="Dork Bot" maxFontSizeMultiplier={arc ? maxScale.mono : maxScale.chrome}>
          {term ? 'dork-bot' : 'Dork Bot'}
          {term ? <Text style={{ color: colors.accent }}>█</Text> : null}
        </Text>
        <View style={styles.sidebarRight}>
          {gauge}
          {buttons}
        </View>
      </View>
    );
  }
  return (
    <View style={{ paddingTop: top }}>
      <View style={styles.largeButtons}>
        <View style={styles.gaugeSlot}>{gauge}</View>
        {buttons}
      </View>
      <Text style={[styles.largeTitle, term && styles.largeTitleTerm, serif && { fontFamily: serif, fontSize: 46, lineHeight: 50 }, arc && styles.largeTitleArc, arc && px('display')]} accessibilityRole="header" accessibilityLabel="Dork Bot" maxFontSizeMultiplier={mono ? maxScale.mono : maxScale.chrome}>
        {term ? 'dork-bot' : 'Dork Bot'}
        {term ? <Text style={{ color: colors.accent }}>█</Text> : null}
      </Text>
    </View>
  );
}

function BotRow({ saved, compact, selected, state, preview, onOpen, last = false }: { saved: SavedBot; compact: boolean; selected: boolean; state: ConnectState | undefined; preview: BotPreview | undefined; onOpen: () => void; last?: boolean }) {
  const { colors, theme, caps, depth } = useTheme();
  const styles = useStyles();
  const term = theme.shape.brackets;
  const arc = !!theme.pixel;
  const card = !!theme.shape.listCard;
  const bot = saved.bot;
  const name = nameOf(bot, saved.displayName);
  const mood = useBotMood(bot);
  useApprovalTick();
  const needs = liveRuns.needsYou(bot);
  const broken = typeof state === 'object' ? state : null;
  const doing = !broken && !needs ? doingLine(mood) : null;
  const time = rowTime(preview?.at);

  let line: string;
  let lineStyle: object | null = null;
  if (broken) {
    line = errorLine(broken);
    lineStyle = { color: colors.bad };
  } else if (needs) line = `Wants to run a command: ${needs.command || needs.description}`;
  else if (doing) {
    line = doing;
    lineStyle = { color: term || arc ? colors.accent : colors.text, ...(card ? { fontStyle: 'italic' as const } : null) };
  } else line = preview ? (preview.text ?? 'No messages yet') : '';
  const label = `${name}, ${needs ? 'needs you, ' : ''}${line}${time ? `, ${time}` : ''}`;
  // Terminal marks a problem line like a console does.
  if (term && broken) line = `! ${line}`;

  const big = !isDesktop; // phone, and the Duo's sidebar on iOS: larger text and 44 pt targets
  const [hovered, setHovered] = useState(false);

  const badge = needs ? <Badge label="Needs you" /> : null;

  if (compact) {
    return (
      <Pressable
        onPress={onOpen}
        onLongPress={() => openBotSheet(bot)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens the chat. Long-press for the bot's settings."
        style={({ pressed }) => [styles.sideRow, hovered && !selected && { backgroundColor: colors.hover }, (selected || pressed) && { backgroundColor: colors.raised }]}
      >
        <BotAvatar bot={bot} size={40} mood={broken ? 'sleeping' : undefined} />
        <View style={styles.sideText}>
          <View style={styles.line1}>
            <Text style={[styles.sideName, { fontSize: big ? 16 : 15, lineHeight: 20 }, caps]} numberOfLines={1}>
              {name}
            </Text>
            {isDesktop && hovered ? (
              <Pressable onPress={() => openBotSheet(bot)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`More for ${name}`} style={styles.rowMore}>
                <Icon name="ellipsis" size={19} color={colors.dim} />
              </Pressable>
            ) : (
              <Text style={styles.sideTime}>
                {time}
              </Text>
            )}
          </View>
          <View style={styles.line2}>
            <Text style={[styles.sidePreview, { fontSize: big ? 14 : 13, lineHeight: 18 }, lineStyle]} numberOfLines={1}>
              {line}
            </Text>
            {badge}
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onOpen}
      onLongPress={() => openBotSheet(bot)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the chat. Long-press for the bot's settings."
      style={({ pressed }) => [styles.row, arc && styles.rowCard, arc && depth(), pressed && { backgroundColor: colors.raised }]}
    >
      <View style={[styles.rowAvatar, arc && styles.rowAvatarCard]}>
        <BotAvatar bot={bot} size={52} mood={broken ? 'sleeping' : undefined} />
      </View>
      <View style={[styles.rowBody, arc && styles.rowBodyCard, last && { borderBottomWidth: 0 }]}>
        <View style={[styles.rowInner, arc && styles.rowInnerCard]}>
          <View style={styles.line1}>
            <Text style={[styles.name, arc && styles.nameArc, caps]} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.time}>
              {time}
            </Text>
            {arc || card ? null : <Icon name="chevron" size={14} color={colors.chevron} stroke={2.4} />}
          </View>
          <View style={styles.line2}>
            <Text style={[styles.preview, lineStyle]} numberOfLines={2}>
              {line}
            </Text>
            {badge}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors, mix, theme: { shape: { dashed }, pixel } }) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { paddingBottom: 24 },
  // Paper: the whole list is one white card (radius 22) inset 12 from the edges.
  listCard: { marginHorizontal: 12, marginBottom: 24, backgroundColor: colors.card, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, overflow: 'hidden' },
  // Arcade (c1): each bot is its own card, 8 apart.
  listCards: { paddingTop: 4, paddingBottom: 24 },
  rowCard: { alignItems: 'center', minHeight: 0, marginHorizontal: 12, marginBottom: 8, paddingVertical: 9, paddingLeft: 9, paddingRight: 12, backgroundColor: colors.card, borderRadius: pixel?.radii.row ?? 12 },
  rowAvatarCard: { width: 64, paddingLeft: 0, paddingTop: 0 },
  rowBodyCard: { borderBottomWidth: 0 },
  rowInnerCard: { paddingTop: 0, paddingBottom: 0, paddingRight: 0 },
  nameArc: { fontWeight: '700', fontSize: 16, lineHeight: 22, letterSpacing: 0.3 },
  arcBox: { alignItems: 'center', justifyContent: 'center' },
  largeTitleArc: { fontSize: 26, lineHeight: 34, paddingBottom: 12, textShadowColor: pixel?.titleShadow ?? 'transparent', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 },
  listCompact: { paddingHorizontal: 8, paddingBottom: 12, gap: 2 },
  emptyWrap: { flexGrow: 1, justifyContent: 'center', padding: 32 },
  // Header
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: isDesktop ? 4 : 0 },
  headerButton: { alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  circle: { alignItems: 'center', justifyContent: 'center' },
  // Terminal text actions: [ ... ] [ + new ]
  textAction: { minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  textActionText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  largeButtons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingLeft: 16, paddingRight: 8 },
  gaugeSlot: { flexDirection: 'row', alignItems: 'center' },
  sidebarRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  largeTitle: { color: colors.text, fontSize: 34, lineHeight: 41, fontWeight: '700', paddingHorizontal: 16, paddingBottom: 8 },
  // Terminal: a 26 mono title (dork-bot and the block cursor), per the a1 comp.
  largeTitleTerm: { fontSize: 26, lineHeight: 32 },
  sidebarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 18, paddingRight: isDesktop ? 12 : 4 },
  sidebarTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  // Phone rows: full-bleed, 76 tall at least, hairline from x 80
  row: { flexDirection: 'row', minHeight: 76 },
  rowAvatar: { width: 80, paddingLeft: 16, paddingTop: 12 },
  rowBody: { flex: 1, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, ...(dashed ? { borderStyle: 'dashed' as const } : null) },
  rowInner: { paddingTop: 10, paddingBottom: 10, paddingRight: 16, gap: 1 },
  line1: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  line2: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, color: colors.text, fontSize: 17, lineHeight: 22, fontWeight: '600' },
  time: { color: colors.dim, fontSize: 15, lineHeight: 20 },
  chevron: { color: colors.chevron, fontSize: 15, lineHeight: 20 },
  preview: { flex: 1, color: colors.dim, fontSize: 15, lineHeight: 20 },
  // Sidebar rows: 64 tall, inset 8, radius 10, avatar 40
  sideRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  sideText: { flex: 1, gap: 1 },
  sideName: { flex: 1, color: colors.text, fontWeight: '600' },
  sideTime: { color: colors.dim, fontSize: 12, lineHeight: 16 },
  sidePreview: { flex: 1, color: colors.dim },
  rowMore: { width: 24, height: 20, alignItems: 'center', justifyContent: 'center' },
}));
