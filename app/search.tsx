import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useColumnStyle } from '@/components/Column';
import { openChat } from '@/components/currentChat';
import { isDesktop } from '@/components/desktop';
import { SearchField } from '@/components/Fields';
import { Group } from '@/components/Grouped';
import { loadManager } from '@/components/manager';
import { Sheet } from '@/components/Sheet';
import { EmptyState, ErrorBanner, Loading } from '@/components/States';
import { makeStyles, useTheme } from '@/components/theme';
import { useLayoutClass } from '@/components/useLayoutClass';
import { listBots, type SavedBot } from '@/lib/bots';
import { rowTime } from '@/lib/botList';
import { DESKTOP_TWO_PANE } from '@/lib/layoutClass';
import { nameOf } from '@/lib/names';
import { MIN_QUERY, searchAll, searchRoute, type SearchHit, type SearchResult } from '@/lib/search';

// Search across all chats and bots (#112). Hermes finds the text (titles and messages) in each bot; a tapped result
// opens that chat scrolled to the first message with the words. Plain list on purpose: Design's feel pass restyles it.
const WAIT_MS = 350;

export default function SearchScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const column = useColumnStyle();
  const cls = useLayoutClass();
  const { width } = useWindowDimensions();
  const twoPane = isDesktop ? width >= DESKTOP_TWO_PANE : cls === 'expanded-wide';
  const [query, setQuery] = useState('');
  const [bots, setBots] = useState<SavedBot[]>([]);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    void listBots().then(setBots);
  }, []);

  // Look a moment after the last key; an older answer never replaces a newer one.
  useEffect(() => {
    const q = query.trim();
    const mine = ++seq.current;
    if (q.length < MIN_QUERY || !bots.length) {
      setResult(null);
      setError(null);
      setBusy(false);
      return;
    }
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const manager = await loadManager();
        if (!manager) throw new Error('Sign in to Hermes first (Add a bot).');
        const found = await searchAll((path, method, body) => manager.api(path, method, body), bots.map((b) => b.bot), q);
        if (mine !== seq.current) return;
        setResult(found);
        setError(null);
      } catch (e) {
        if (mine === seq.current) setError((e as Error).message);
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, WAIT_MS);
    return () => clearTimeout(t);
  }, [query, bots]);

  const nameFor = (bot: string) => nameOf(bot, bots.find((b) => b.bot === bot)?.displayName);
  const pick = (hit: SearchHit) => {
    openChat(hit.bot, hit.chat); // before the chat screen shows, so it scrolls in the right chat
    const route = searchRoute(hit, query, twoPane, String(Date.now()));
    if (route.pathname === '/') router.dismissTo(route);
    else router.replace(route);
  };

  const q = query.trim();
  return (
    <View style={styles.screen}>
      <Sheet title="Search" />
      <ScrollView contentContainerStyle={[styles.body, column]} keyboardShouldPersistTaps="handled">
        <SearchField value={query} onChangeText={setQuery} placeholder="Search all chats" autoFocus />
        {error ? <ErrorBanner card text={error} /> : null}
        {result?.failed.length ? <Text style={styles.note}>Couldn't search {result.failed.map((f) => nameFor(f.bot)).join(', ')}.</Text> : null}
        {busy && !result ? <Loading /> : null}
        {q.length < MIN_QUERY && !error ? <EmptyState body="Search every chat with every bot, by title or by what was said." /> : null}
        {result && result.hits.length === 0 && !busy ? <EmptyState body={`Nothing matches "${q}".`} /> : null}
        {result?.hits.length ? (
          <Group>
            {result.hits.map((hit) => (
              <Pressable
                key={`${hit.bot}/${hit.chat}`}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.raised }]}
                onPress={() => pick(hit)}
                accessibilityRole="button"
                accessibilityLabel={`${nameFor(hit.bot)}, ${hit.title}${hit.snippet.length ? `: ${hit.snippet.map((p) => p.text).join('')}` : ''}`}
              >
                <View style={styles.line1}>
                  <Text style={styles.name} numberOfLines={1}>{hit.title}</Text>
                  <Text style={styles.when}>{rowTime(hit.lastActive)}</Text>
                </View>
                <Text style={styles.bot} numberOfLines={1}>{nameFor(hit.bot)}{hit.role ? ` · ${hit.role === 'user' ? 'you' : 'bot'}` : ''}</Text>
                {hit.snippet.length ? (
                  <Text style={styles.snippet} numberOfLines={2}>
                    {hit.snippet.map((p, i) => (
                      <Text key={i} style={p.hit ? styles.hit : undefined}>{p.text}</Text>
                    ))}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </Group>
        ) : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { padding: 16, gap: 16, paddingBottom: 32 },
    note: { color: colors.dim, fontSize: 13, lineHeight: 18 },
    row: { paddingHorizontal: 16, paddingVertical: 10, gap: 2 },
    line1: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    name: { flex: 1, color: colors.text, fontSize: 17, lineHeight: 22, fontWeight: '600' },
    when: { color: colors.dim, fontSize: 15, lineHeight: 20 },
    bot: { color: colors.dim, fontSize: 13, lineHeight: 18 },
    snippet: { color: colors.dim, fontSize: 15, lineHeight: 20 },
    hit: { color: colors.text, fontWeight: '700' },
  }),
);
