#!/usr/bin/env node
// Layout tests: renders every screen of the web build in Chromium at the real
// iPhone / iPhone Duo window sizes and safe areas, with Hermes faked, and
// fails if any text or control is drawn where it can't be seen or used:
//   - outside the safe area left/right (the closed Duo's 84 pt status rail),
//   - on a keep-out region (the fold on the open Duo, the Dynamic Island),
//   - fixed controls (message box, Send, New bot) under the home indicator.
// Screenshots go to artifacts/layout/ for a look by eye.
//
//   npm run test:layout              # builds the web bundle first
//   node scripts/test-layout.mjs --no-build [--only duo-closed]
//
// Sizes: grok-export/design-comps/iphone-duo-2026-10-30 (PLAN.md §1, RESEARCH.md §2; Xcode 27.1 data).
import { FIXED as FIXED_CLOCK, fixClock } from './fixed-clock.mjs';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { NOTE_AT, ROUTINE_SCREENS } from './layout-routine.mjs';
import { ROOM_DATA, ROOM_FIXED, ROOM_SCREENS, ROOM_SEEN, roomsMock } from './layout-rooms.mjs';
import { PASTE_SCREENS } from './layout-paste.mjs';
import { VOICE_SCREENS } from './layout-voice.mjs';
import { USAGE_SCREENS } from './layout-usage.mjs';
import { textScaleInit, typeScreens } from './layout-type.mjs';
import { checkBanner, checkButtons, checkConnectorDetail, checkConnectors, checkErrorCard, checkErrorDetails, checkLook, checkNotSent, checkNotifications } from './layout-fixes-69.mjs';
import { checkAnswered, checkApproval, checkComposer, checkThinking, checkWorking, checkWorkingLong } from './layout-fixes-345.mjs';

const ROOT = resolve(import.meta.dirname, '..');
// LAYOUT_DIST=<folder> exports to and serves from another folder (default dist-web), so a run never has to delete one.
const DIST_NAME = process.env.LAYOUT_DIST || 'dist-web';
const DIST = join(ROOT, DIST_NAME);
// LAYOUT_THEME=terminal runs every screen in that theme (the stored Appearance choice is seeded); its screenshots go to
// artifacts/layout-terminal so Classic's artifacts/layout stays comparable run to run.
const THEME = process.env.LAYOUT_THEME || '';
const OUT = join(ROOT, 'artifacts', THEME ? `layout-${THEME}` : 'layout');
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

// Smallest text (CSS px) the Frame panel may show: UI-KIT K14 (14 is the standard; Brennan's 12 is the absolute minimum).
// LAYOUT_FRAME_MIN_TEXT=0 turns the check off (to list the sizes in use).
export const FRAME_MIN_TEXT = Number(process.env.LAYOUT_FRAME_MIN_TEXT ?? 14);
// Smallest hit box (CSS px, both sides) for a button, row or field on the Frame (K14; 32 is the absolute minimum).
// LAYOUT_FRAME_MIN_TARGET=0 turns the check off.
export const FRAME_MIN_TARGET = Number(process.env.LAYOUT_FRAME_MIN_TARGET ?? 40);
// Phone-flow screens the Frame posture doesn't run (see the main loop).
const FRAME_SKIP = /^(chat-streaming|chat-stream-pill|chat-stream-pill-tap|chat-streamed|select-text|select-text-long|routine-expanded|routine-touch-expanded|routine-touch-collapsed|routine-retap|chat-paste-chip|chat-approval-answered)$/;

export const POSTURES = {
  iphone: { width: 402, height: 874, insets: { top: 62, right: 0, bottom: 34, left: 0 }, keepOut: [] },
  'duo-closed': {
    width: 466,
    height: 678,
    insets: { top: 0, right: 84, bottom: 34, left: 0 },
    keepOut: [{ name: 'status rail', x: 382, y: 0, width: 84, height: 678 }],
  },
  'duo-open-portrait': {
    width: 669,
    height: 951,
    insets: { top: 82, right: 0, bottom: 34, left: 0 },
    keepOut: [{ name: 'Dynamic Island', x: 525, y: 0, width: 144, height: 82 }],
  },
  'duo-open-landscape': {
    width: 951,
    height: 669,
    insets: { top: 0, right: 84, bottom: 34, left: 0 },
    // The fold isn't a keep-out: the two-pane view is a slim bot list plus a wide chat that
    // crosses the fold, the same way every screen crosses it in open portrait.
    keepOut: [{ name: 'status rail', x: 867, y: 0, width: 84, height: 669 }],
  },
  // A wide desktop window (two panes). Only the group chat screens (card 8, comps g1..g6 --desktop), the routine cards (card 24) and the usage screens (card 25) run here.
  desktop: { width: 1280, height: 800, insets: { top: 0, right: 0, bottom: 0, left: 0 }, keepOut: [], roomsOnly: true },
  // The Steam Frame app (docs/FRAME.md): the desktop build in a floating VR panel at 1280x800. Every screen runs here, and the
  // audit also fails any visible text under FRAME_MIN_TEXT px (see docs/design/UI-KIT.md, Frame).
  frame: { width: 1280, height: 800, insets: { top: 0, right: 0, bottom: 0, left: 0 }, keepOut: [], minText: FRAME_MIN_TEXT, minTarget: FRAME_MIN_TARGET, bridge: true },
};

const HERMES = 'https://hermes.test';
const ADMIN = 'https://hermes.test:8443';
const KEY = 'k'.repeat(40);
const BOTS = ['assistant', 'scout', 'a-bot-with-a-really-long-name-for-testing'];

const LONG_REPLY = [
  "Here's what I found. The Mets play the Braves at 7:10 tonight, and the forecast says rain after 9.",
  '',
  'Sources: https://www.mlb.com/mets/schedule/2026/fullseason?a_very_long_query_string_that_never_breaks=1234567890abcdefghijklmnop',
  '',
  'Command I ran:',
  'curl -s "https://api.weather.gov/gridpoints/OKX/33,35/forecast/hourly?units=us" | jq ".properties.periods[0:6]"',
].join('\n');

const MESSAGES = [
  { id: 1, role: 'user', content: 'what time is the mets game tonight and will it rain' },
  { id: 2, role: 'assistant', content: '', tool_name: null },
  { id: 3, role: 'tool', content: '{"ok":true}', tool_name: 'skill_view' },
  { id: 31, role: 'tool', content: 'ls ~/notes', tool_name: 'terminal' },
  { id: 32, role: 'tool', content: '{"results":[]}', tool_name: 'web_search' },
  { id: 33, role: 'tool', content: 'curl -s https://api.weather.gov', tool_name: 'terminal' },
  { id: 4, role: 'assistant', content: LONG_REPLY },
  { id: 5, role: 'user', content: 'thanks' },
  { id: 6, role: 'assistant', content: 'Any time.' },
];

// A reply with everything a bot writes: headings, lists, a table, inline code and long code lines
// that must scroll sideways instead of running off screen. Plus a sent picture (a file on Hermes).
// Card 34: Select Text showed only the first line on iOS. Numbered lines so a missing one is easy to name.
const LONG_CODE_LINES = Array.from({ length: 120 }, (_, i) => `const line${i + 1} = compute(${i + 1}); // code line ${i + 1}`);
const SELECT_LONG_REPLY = [
  'First paragraph of the long reply. It has two sentences so it wraps on a narrow phone.',
  '',
  'Second paragraph, with its own words.',
  '',
  'Third paragraph.',
  'It has a hard line break inside it.',
  '',
  '```typescript',
  ...LONG_CODE_LINES,
  '```',
  '',
  'Last paragraph after the code block.',
].join('\n');

const RICH_REPLY = [
  '## Fix for the flaky test',
  '',
  'The race is in `waitForBot`: it polls **before** the key is set. Two changes:',
  '',
  '1. Set the key first, then poll.',
  '2. Give up after `30_000` ms with a *clear* error.',
  '',
  '```typescript',
  'export async function waitForBot(conn: BotConnection, fetchImpl: FetchLike, opts: WaitOptions = {}): Promise<void> {',
  '  const { timeoutMs = 30_000, intervalMs = 2_000 } = opts; // a deliberately long line to force sideways scrolling in the block',
  '  for (;;) {',
  '    try {',
  "      await new HermesClient(conn, fetchImpl).check();",
  '      return;',
  '    } catch (err) {',
  '      if (Date.now() >= deadline) throw err;',
  '    }',
  '  }',
  '}',
  '```',
  '',
  'Run it:',
  '',
  '```bash',
  'DORK_LIVE=1 npx vitest run test/live-manager.test.ts --silent=false',
  '```',
  '',
  '| Step | Before | After |',
  '| --- | ---: | ---: |',
  '| Create bot | 1.2 s | 1.1 s |',
  '| First chat | flaky | 8.0 s |',
  '',
  '> Tip: keep the template bot on Dork.',
  '',
  '- [x] key set before polling',
  '- [ ] add a live test for the timeout',
].join('\n');
const PICTURE = `data:image/png;base64,${readFileSync(join(ROOT, 'assets', 'icon.png')).toString('base64')}`;
// A reply as it streams in (lib/streamBlocks.ts): a list, then a code fence. STREAM_PARTIAL stops inside the fence.
const STREAM_REPLY = "Here is a quick plan.\n\nThree steps:\n\n1. Check the calendar\n2. Draft the note\n3. Send it\n\nA first version:\n\n```ts\nconst plan = ['check', 'draft', 'send'];\n\nfor (const step of plan) run(step);\n```\n\nThat is all.";
const STREAM_PARTIAL = STREAM_REPLY.slice(0, STREAM_REPLY.indexOf('plan) run'));
const STREAM_HISTORY = [
  { id: 1, role: 'user', content: 'plan my morning' },
  { id: 2, role: 'assistant', content: STREAM_REPLY },
];
const finished = new Set();
// 'scroller': a long chat whose reply starts only when the test lets it (so the reader can scroll up first).
const STREAM_LONG = Array.from({ length: 6 }, (_, i) => [
  { id: 10 * i + 1, role: 'user', content: `plan my morning ${i + 1}` },
  { id: 10 * i + 2, role: 'assistant', content: STREAM_REPLY },
]).flat();
let releaseScroller = () => {};
let scrollerGate = new Promise((r) => (releaseScroller = r));
const deltas = (text) => text.match(/[\s\S]{1,17}/g).map((d) => ['assistant.delta', { delta: d }]);

const RICH_MESSAGES = [
  { id: 1, role: 'user', content: 'why does this test fail?\n\n[Image attached at: /home/b/.hermes/profiles/coder/cache/documents/native-inputs/aa/api_aa.png]\n[screenshot]' },
  { id: 2, role: 'assistant', content: RICH_REPLY },
  { id: 3, role: 'user', content: 'perfect, thanks' },
  { id: 4, role: 'assistant', content: 'Any time. Ping me if `npm test` goes red again.' },
];

// A chat with a "Notify me" routine's result in it (a user-role row starting with the marker, lib/routineNotes.ts).
const NOTE_MESSAGES = [
  { id: 1, role: 'user', content: 'what is in the news today' },
  { id: 2, role: 'assistant', content: 'Here you go.' },
  { id: 3, role: 'user', content: `[Routine · daily_digest · ${NOTE_AT}]\nThree stories today.\n\n- The Mets won 4-2.\n- Rain after 9.\n- Markets are flat.` },
  { id: 4, role: 'user', content: 'thanks' },
  { id: 5, role: 'assistant', content: 'Any time.' },
];

const PROFILES = [
  { name: 'default', is_default: true, model: 'claude', provider: 'anthropic', description: '' },
  {
    name: 'assistant',
    model: 'gemma4:31b',
    provider: 'custom',
    description: 'Personal assistant for Brennan: email, calendar, morning digest, reminders, family.',
  },
  {
    name: 'chief',
    model: 'gemma4:31b',
    provider: 'custom',
    description: 'Chief of staff: manages all of the products and the other agents assigned to them.',
  },
  { name: 'coder', model: 'gemma4:31b', provider: 'custom', description: 'Writes and fixes code.' },
];

// The real model list from b-lab (test/fixtures/model-options.json), as a Dork-pinned bot sees it.
const RAW_MODELS = JSON.parse(readFileSync(join(ROOT, 'test', 'fixtures', 'model-options.json'), 'utf8'));
const MODEL_OPTIONS = {
  ...RAW_MODELS,
  model: 'gemma4:31b',
  provider: 'custom',
  providers: RAW_MODELS.providers.map((p) => ({ ...p, is_current: p.slug === 'custom:dork' })),
};

// A bot's chats (GET /api/sessions?source=api_server), and a routine (GET /api/jobs).
const NOW_S = Date.now() / 1000;
const CHATS = [
  { id: 'dork-bot-assistant--mh3x1abc1', source: 'api_server', title: 'Mets tickets for Saturday, two seats on the first base side if they have them', message_count: 9, last_active: NOW_S - 120, preview: 'what time is the mets game tonight and will it rain' },
  { id: 'dork-bot-assistant', source: 'api_server', title: 'Dork Bot: assistant', message_count: 95, last_active: NOW_S - 86400 * 2, preview: 'What model are you running?' },
  { id: 'dork-bot-assistant--mh2aaaaa1', source: 'api_server', title: null, message_count: 2, last_active: NOW_S - 86400 * 20, preview: 'why does this test fail?\n\n[Image attached at: /x/api_aa.png]\n[screenshot]' },
];
// A bot's Work: its non-app sessions (GET /api/sessions, no source filter): a terminal run that is still
// going, a finished one, another bot's request that failed. The routine run and the app chat in the same
// list must NOT show up in Work.
const WORK_SESSIONS = [
  { id: 'local-3f9a1c', source: 'oneshot', title: 'Fix the flaky Mets score test and open a PR for review by Design', message_count: 7, started_at: NOW_S - 95, last_active: NOW_S - 4, ended_at: null, end_reason: null, preview: 'From Chief. Fix the flaky test' },
  { id: 'local-77be02', source: 'oneshot', title: "Summarize this week's notes", message_count: 5, started_at: NOW_S - 7200, last_active: NOW_S - 3700, ended_at: NOW_S - 3600, end_reason: 'cli_close', preview: "Summarize this week's notes" },
  { id: 'local-12ff90', source: 'api_server', title: null, message_count: 3, started_at: NOW_S - 86400 * 2, last_active: NOW_S - 86400 * 2 + 60, ended_at: NOW_S - 86400 * 2 + 90, end_reason: 'error: provider timeout', preview: 'From chief: pull the latest standings and post them to the team doc' },
  { id: 'cron_e9c3318a1531_20261112_0800', source: 'cron', title: 'daily_digest · Nov 12 08:00', message_count: 2, started_at: NOW_S - 3600 * 5, last_active: NOW_S - 3600 * 5, ended_at: NOW_S - 3600 * 5, end_reason: 'cron_complete', preview: 'Write my morning digest' },
  { id: 'dork-bot-assistant', source: 'api_server', title: 'Dork Bot: assistant', message_count: 95, started_at: NOW_S - 86400 * 9, last_active: NOW_S - 120, ended_at: null, end_reason: null, preview: 'What model are you running?' },
];
const WORK_MESSAGES = {
  'local-3f9a1c': [
    { id: 1, role: 'user', content: 'From Chief. The Mets score test is flaky on CI. Find out why, fix it, and open a PR for Design to review.' },
    { id: 2, role: 'assistant', content: 'Let me look at the test first.', tool_calls: [{}] },
    { id: 3, role: 'tool', content: 'ok', tool_name: 'terminal' },
    { id: 4, role: 'tool', content: 'ok', tool_name: 'read_file' },
    { id: 5, role: 'tool', content: 'ok', tool_name: 'patch' },
    { id: 6, role: 'assistant', content: "The test reads the clock before the fake server is up. I'm moving the wait in and re-running it now." },
  ],
  'local-77be02': [
    { id: 1, role: 'user', content: "Summarize this week's notes" },
    { id: 2, role: 'tool', content: 'ok', tool_name: 'read_file' },
    { id: 3, role: 'assistant', content: '**Done.** Three themes this week: the Duo QA, the busy icon, and the push avatars. Details are in the notes file.' },
  ],
  'local-12ff90': [
    { id: 1, role: 'user', content: 'From chief: pull the latest standings and post them to the team doc' },
    { id: 2, role: 'assistant', content: "I couldn't finish: the model provider timed out." },
  ],
};
const JOBS = [
  {
    id: 'e9c3318a1531', name: 'daily_digest', prompt: 'Write my morning digest for today: calendar, email that needs me, and anything due this week.',
    schedule_display: '0 8 * * *', enabled: true, state: 'scheduled', next_run_at: new Date(Date.now() + 36e5 * 12).toISOString(),
    last_run_at: new Date(Date.now() - 36e5 * 8).toISOString(), last_status: 'ok', last_error: null,
  },
  {
    id: 'f00', name: 'mets_score_with_a_really_long_routine_name_that_has_to_be_cut_off', prompt: 'Check the Mets score.',
    schedule_display: 'every 1h', enabled: false, state: 'paused', next_run_at: null, last_run_at: null, last_status: null, last_error: null,
  },
];

const answered = new Set(); // runs whose approval was answered (what the fake run status says next)
const APPROVAL = { command: 'rm -rf ~/notes/old-drafts', description: 'recursive delete', choices: ['once', 'session', 'always', 'deny'], request_id: 'req-1' };

const SERVERS = [
  { name: 'trello', transport: 'http', url: 'https://mcp.trello.com/v1', auth: 'oauth', enabled: true, source: 'config' },
  { name: 'linear', transport: 'http', url: 'https://mcp.linear.app/mcp', auth: 'oauth', enabled: true, source: 'config' },
];
// A slice of the real catalog from b-lab (GET /api/mcp/catalog).
const CATALOG = [
  ['airtable', 'Bases, tables, and records from your Airtable workspace.', 'oauth'],
  ['asana', 'Tasks, projects, and portfolios in Asana.', 'oauth', ['ASANA_CLIENT_ID', 'ASANA_CLIENT_SECRET']],
  ['deepwiki', 'Ask questions about any public GitHub repository, with a really long description that has to wrap or be cut off.', 'none'],
  ['linear', 'Issues and projects in Linear.', 'oauth'],
  ['notion', 'Pages and databases in your Notion workspace.', 'oauth'],
  ['strava', 'Your activities, routes and segments on Strava.', 'oauth'],
].map(([name, description, auth_type, env = []]) => ({
  name, description, transport: 'http', auth_type, url: `https://mcp.${name}.com/mcp`, needs_install: false, installed: false,
  required_env: env.map((n) => ({ name: n, prompt: n, required: true })),
}));

function seedFor(screen) {
  const store = {};
  if (screen.bots !== false) {
    const bots = [...BOTS, ...(screen.extraBots ?? [])];
    store['dork-bots'] = JSON.stringify(bots.map((bot, i) => ({ bot, url: HERMES, addedAt: i })));
    for (const bot of bots) store[`dork-bot-key.${bot}`] = KEY;
  }
  if (screen.paired) store['dork-hermes-manager'] = JSON.stringify({ adminUrl: ADMIN, chatUrl: HERMES, refreshToken: 'r'.repeat(40) });
  if (THEME) store.appearance = THEME;
  return store;
}

// Each screen: a path per layout (the open Duo in landscape shows the chat in the right pane).
const SCREENS = [
  { name: 'bots', path: () => '/', waitFor: 'assistant' },
  { name: 'bots-empty', bots: false, path: () => '/', waitFor: 'No bots yet' },
  { name: 'chat', path: (p) => (p === 'duo-open-landscape' ? '/?bot=assistant' : '/chat/assistant'), waitFor: 'Any time.' },
  // Appearance (theme plumbing card): the menu entry is hidden while Classic is the only theme, but the sheet is real.
  { name: 'appearance', path: () => '/appearance', waitFor: 'Changes right away' },
  { name: 'new-unpaired', path: () => '/new', waitFor: 'Connect to Hermes first' },
  { name: 'new', paired: true, path: () => '/new', waitFor: 'Already on Hermes', check: (p, po) => checkButtons(p, po, 'new') },
  { name: 'add', path: () => '/add', waitFor: 'Hermes address', check: (p, po) => checkButtons(p, po, 'add') },
  { name: 'connectors', paired: true, path: () => '/connectors/assistant', waitFor: 'Needs you to sign in', check: checkConnectors },
  { name: 'chat-model-problem', extraBots: ['chief'], path: (p) => (p === 'duo-open-landscape' ? '/?bot=chief' : '/chat/chief'), waitFor: 'which doesn' },
  { name: 'model', path: () => '/model/assistant', waitFor: 'claude-opus-5-5' },
  { name: 'connectors-unpaired', path: () => '/connectors/assistant', waitFor: 'Connect to Hermes first' },
  // Two panes with the bot list hidden: the chat takes the whole width.
  { name: 'chat-list-hidden', postures: ['duo-open-landscape'], click: 'Hide the bot list', path: () => '/?bot=assistant', waitFor: 'Any time.' },
  { name: 'chats', path: () => '/chats/assistant', waitFor: 'Mets tickets' },
  { name: 'routines', path: () => '/routines/assistant', waitFor: 'daily_digest' },
  // Card 20: a bot's Work list, and one running work session opened read-only.
  { name: 'work', path: () => '/work/assistant', waitFor: 'Summarize this week' },
  { name: 'work-session', path: () => '/work-session/assistant?id=local-3f9a1c', waitFor: 'The test reads the clock' },
  { name: 'work-session-done', path: () => '/work-session/assistant?id=local-77be02', waitFor: 'Three themes' },
  // Streaming reply polish (card: stream bot replies): mid-fence, finished, and the same reply loaded from history.
  { name: 'chat-streaming', extraBots: ['streamer'], path: chatPath('streamer'), waitFor: 'Any time.', act: (page) => sendIn(page, 'streamer', 'plan my morning', 'for (const step of') },
  // Switching the theme with a reply on screen and a half-typed draft: nothing remounts (the same DOM nodes), the text
  // and the draft stay. Opens the sheet from the sidebar menu and taps the theme that isn't selected.
  { name: 'theme-switch-midstream', postures: ['duo-open-landscape'], extraBots: ['streamer'], path: chatPath('streamer'), waitFor: 'Any time.', act: markThenDraft, check: (page) => switchThemeKeepsChat(page), anyTheme: true },
  // The same, switching to Arcade (from Classic, or from whichever theme the run is in), and checking that Arcade's
  // font files arrive and its look is applied: the page background becomes Arcade's #120F24 with the stream intact.
  { name: 'theme-switch-midstream-arcade', postures: ['duo-open-landscape'], extraBots: ['streamer'], path: chatPath('streamer'), waitFor: 'Any time.', act: markThenDraft, check: (page) => switchThemeKeepsChat(page, /^Arcade/), anyTheme: true },
  // The reader scrolls up, then the reply starts: the 'Jump to latest' pill shows (web: a normal list; the phone's
  // inverted list is not covered here). The second screen taps it: back at the end, pill gone.
  { name: 'chat-stream-pill', extraBots: ['scroller'], path: (p) => (resetScroller(), chatPath('scroller')(p)), waitFor: 'That is all.', act: scrollUpThenStream },
  { name: 'chat-stream-pill-tap', extraBots: ['scroller'], path: (p) => (resetScroller(), chatPath('scroller')(p)), waitFor: 'That is all.', act: async (page) => { await scrollUpThenStream(page); await page.getByRole('button', { name: 'Jump to latest' }).click(); await page.waitForFunction(() => { const el = document.querySelector('[aria-label="Jump to latest"]'); for (let a = el; a; a = a.parentElement) if (getComputedStyle(a).opacity === '0') return true; return !el; }, null, { timeout: 5000 }); await page.waitForTimeout(400); } },
  { name: 'chat-streamed', extraBots: ['finisher'], path: (p) => (finished.delete('finisher'), chatPath('finisher')(p)), waitFor: 'Any time.', act: (page) => sendIn(page, 'finisher', 'plan my morning', 'That is all.') },
  { name: 'chat-streamed-history', extraBots: ['historian'], path: chatPath('historian'), waitFor: 'That is all.' },
  { name: 'chat-rich', paired: true, extraBots: ['coder'], path: (p) => (p === 'duo-open-landscape' ? '/?bot=coder' : '/chat/coder'), waitFor: 'Ping me if' },
  // Card 32: the Select Text sheet (phone): the rich reply as plain text, code in its own monospace box, Copy All.
  { name: 'select-text', extraBots: ['coder'], path: () => `/select-text?bot=coder&text=${encodeURIComponent(RICH_REPLY)}`, waitFor: 'The race is in', check: checkSelectSheet, anyTheme: true },
  // Card 34: a long message (several paragraphs, a 120-line code block, a closing paragraph): every line is shown and the page scrolls.
  { name: 'select-text-long', extraBots: ['coder'], path: () => `/select-text?bot=coder&text=${encodeURIComponent(SELECT_LONG_REPLY)}`, waitFor: 'First paragraph', check: checkSelectLong, anyTheme: true },
  // A routine's result in the chat (card, no bot name above it), and a routine expanded with its Notify me row.
  { name: 'chat-routine-card', paired: true, extraBots: ['newsie'], path: (p) => (p === 'duo-open-landscape' ? '/?bot=newsie' : '/chat/newsie'), waitFor: 'Three stories today.' },
  // Card 24: the routine card collapsed, expanded, and opened from a notification (scripts/layout-routine.mjs).
  ...ROUTINE_SCREENS,
  // Card 19 fix 10: the bot sheet (tap the chat title, long-press a row).
  { name: 'bot-sheet', paired: true, path: () => '/bot/assistant', waitFor: 'Routine results' },
  { name: 'routines-expanded', path: () => '/routines/assistant', click: 'daily_digest,', waitFor: 'daily_digest', then: 'Notify me' },
  // Card 8: group chat (fixtures and the fake rooms socket are in scripts/layout-rooms.mjs).
  ...ROOM_SCREENS,
  // Card 30: the Paste photo chip.
  ...PASTE_SCREENS,
  // Issue #84: the voice controls (scripts/layout-voice.mjs).
  ...VOICE_SCREENS,
  // Fix 3: the message box with text in it (Send inside the field). Fixes 4 and 5: a reply on its way (see fakeHermes).
  { name: 'chat-typing', path: chatPath('assistant'), waitFor: 'Any time.', act: (page) => typeIn(page, 'assistant', 'what time is sunset'), check: checkComposer },
  { name: 'chat-thinking', extraBots: ['thinker'], path: chatPath('thinker'), waitFor: 'Any time.', act: async (page) => (await sendIn(page, 'thinker', 'what time is sunset'), page.getByLabel('Typing').first().waitFor()), check: checkThinking },
  { name: 'chat-working', extraBots: ['worker'], path: chatPath('worker'), waitFor: 'Any time.', act: (page) => sendIn(page, 'worker', 'summarize each card', 'Trello: read card'), check: checkWorking },
  { name: 'chat-working-long', clock: true, extraBots: ['worker'], path: chatPath('worker'), waitFor: 'Any time.', act: async (page) => (await sendIn(page, 'worker', 'summarize each card', 'Trello: read card'), page.clock.fastForward(48_000), page.getByText('Still working', { exact: false }).first().waitFor()), check: checkWorkingLong },
  { name: 'chat-approval', extraBots: ['approver'], path: chatPath('approver'), waitFor: 'Any time.', act: (page) => sendIn(page, 'approver', 'clean up my old drafts folder', 'Run this command?'), check: checkApproval },
  { name: 'chat-approval-answered', extraBots: ['approver'], path: chatPath('approver'), waitFor: 'Any time.', act: async (page) => (await sendIn(page, 'approver', 'clean up my old drafts folder', 'Run this command?'), page.getByLabel('Allow once').first().click(), page.getByText('Allowed once', { exact: false }).first().waitFor()), check: checkAnswered },
  // Fix 6: errors in plain words.
  { name: 'chat-error', extraBots: ['failer'], path: chatPath('failer'), waitFor: 'Any time.', act: (page) => sendIn(page, 'failer', 'what time is sunset', 'hit an error'), check: checkErrorCard },
  { name: 'chat-error-details', extraBots: ['failer'], path: chatPath('failer'), waitFor: 'Any time.', act: async (page) => (await sendIn(page, 'failer', 'what time is sunset', 'hit an error'), page.getByLabel('Details').first().click(), page.getByText('Chat failed: HTTP 500', { exact: false }).first().waitFor()), check: checkErrorDetails },
  { name: 'chat-unreachable', extraBots: ['offliner'], path: chatPath('offliner'), waitFor: "Can't reach b-lab", check: checkBanner },
  { name: 'chat-not-sent', extraBots: ['unsender'], path: chatPath('unsender'), waitFor: 'Any time.', act: (page) => sendIn(page, 'unsender', 'what time is sunset', 'Not sent'), check: checkNotSent },
  // Fix 9: one button set, grouped lists, one accent rule, switches.
  { name: 'connector', paired: true, path: () => '/connector/assistant?name=trello', waitFor: 'Tools · 14', check: checkConnectorDetail },
  { name: 'look', path: () => '/look/assistant', waitFor: 'Style', check: checkLook },
  { name: 'notifications', paired: true, path: () => '/notifications', waitFor: 'Per bot', check: checkNotifications },
  // Card 25: Usage screen, bot detail, header gauge (scripts/layout-usage.mjs).
  ...USAGE_SCREENS,
];

// Card 33: the screens that carry text, again at iOS's xxxL text size (scripts/layout-type.mjs).
SCREENS.push(...typeScreens(SCREENS, ['bots', 'chat', 'chat-rich', 'chat-routine-card', 'room-list', 'room-chat', 'usage', 'usage-bot', 'bot-sheet', 'chats', 'routines', 'model']));

function chatPath(bot) {
  return (p) => (p === 'duo-open-landscape' ? `/?bot=${bot}` : `/chat/${bot}`);
}
const typeIn = async (page, bot, text) => page.getByLabel(`Message ${bot}`).filter({ visible: true }).first().fill(text);
// Send a message (Enter sends on the web) and wait for what the reply should show.
function resetScroller() {
  scrollerGate = new Promise((r) => (releaseScroller = r));
}
async function scrollUpThenStream(page) {
  await typeIn(page, 'scroller', 'plan my morning');
  await page.getByLabel('Message scroller').press('Enter');
  // Scroll the transcript to the top (the web list is a normal list), then let the reply start.
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('*')) {
      const o = getComputedStyle(el).overflowY;
      if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 400) el.scrollTop = 0;
    }
  });
  await page.waitForTimeout(400);
  releaseScroller();
  await page.getByRole('button', { name: 'Jump to latest' }).waitFor({ state: 'visible', timeout: 10_000 });
  await page.waitForTimeout(400); // the 150 ms fade
}

async function sendIn(page, bot, text, wait) {
  await typeIn(page, bot, text);
  await page.getByLabel(`Message ${bot}`).filter({ visible: true }).first().press('Enter');
  // A wide window keeps a hidden copy of the screen in the page (0 x 0), and it can come first in the DOM: wait for the visible match, or this times out on a card that is plainly there.
  if (wait) await page.getByText(wait, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 15_000 });
}

// Theme switch mid-stream: send, let the partial reply show, type a draft, and tag the reply's text node and the message
// box with a property that only survives if React keeps the very same element.
const DRAFT = 'and then run the tests';
async function markThenDraft(page) {
  await sendIn(page, 'streamer', 'plan my morning', 'for (const step of');
  await typeIn(page, 'streamer', DRAFT);
  await page.evaluate(() => {
    const box = document.querySelector('textarea');
    if (box) box.__kept = true;
    const text = [...document.querySelectorAll('div,span')].find((e) => e.children.length === 0 && (e.textContent || '').includes('for (const step of'));
    if (text) text.__kept = true;
  });
}
async function switchThemeKeepsChat(page, to) {
  const problems = [];
  await page.getByLabel('More', { exact: true }).first().click();
  await page.getByRole('menuitem', { name: /appearance/i }).click();
  // `to` (a regexp) picks the row for the Arcade screen; LAYOUT_SWITCH_TO=<name> picks it for the default screen (default: the other of Classic and Terminal), so Classic -> Paper is covered too.
  const other = to ?? (process.env.LAYOUT_SWITCH_TO ? new RegExp(`^${process.env.LAYOUT_SWITCH_TO}`, 'i') : THEME ? /^Classic/ : /^Terminal/);
  await page.getByRole('radio', { name: other }).click();
  await page.waitForTimeout(600);
  const after = await page.evaluate(
    ({ draft }) => {
      const box = document.querySelector('textarea');
      const text = [...document.querySelectorAll('div,span')].find((e) => e.children.length === 0 && (e.textContent || '').includes('for (const step of'));
      return { boxKept: !!box?.__kept, value: box?.value, textKept: !!text?.__kept, text: !!text, bg: (() => { const all = []; for (let e = box; e; e = e.parentElement) all.push(getComputedStyle(e).backgroundColor); return all.join('; '); })(), draft };
    },
    { draft: DRAFT },
  );
  if (!after.boxKept) problems.push('the message box was remounted by the theme switch');
  if (after.value !== DRAFT) problems.push(`the draft changed: ${JSON.stringify(after.value)}`);
  if (!after.text) problems.push('the streaming text is gone after the switch');
  else if (!after.textKept) problems.push('the streaming text was remounted by the theme switch');
  if (to && /Arcade/.test(String(to)) && !after.bg.includes('rgb(18, 15, 36)')) problems.push(`Arcade's background didn't apply: ${after.bg}`);
  await page.getByRole('button', { name: 'Done' }).first().click().catch(() => undefined);
  await page.waitForTimeout(300);
  return problems;
}

async function fakeHermes(route) {
  const req = route.request();
  const url = new URL(req.url());
  const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  const p = url.pathname;
  // Gateway API server, one bot per /p/<bot>/.
  const bot = p.match(/^\/p\/([^/]+)\//)?.[1];
  // A reply on its way (design fixes 4 and 5). thinker: the stream never answers (the typing bubble). worker: a few
  // steps, then the stream drops and Hermes still has the run (the chip and the typing row). approver: the same, and
  // Hermes then waits for an OK. failer: Hermes answers HTTP 500.
  if (/\/chat\/stream$/.test(p)) {
    if (bot === 'unsender') return route.abort('connectionrefused');
    if (bot === 'thinker') return new Promise(() => {});
    if (bot === 'failer') return json(500, { error: 'model runner crashed' });
    answered.delete(`run-${bot}`);
    // streamer: the reply stops mid code fence and the stream drops. finisher: the same reply, to the end.
    if (bot === 'scroller') {
      await scrollerGate;
      const ev = [['run.started', { run_id: 'run-scroller' }], ...deltas(STREAM_PARTIAL)];
      return route.fulfill({ status: 200, contentType: 'text/event-stream', body: ev.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('') });
    }
    if (bot === 'streamer' || bot === 'finisher') {
      const done = bot === 'finisher';
      if (done) finished.add(bot); // Hermes now has the reply in its history
      const ev = [['run.started', { run_id: `run-${bot}` }], ...deltas(done ? STREAM_REPLY : STREAM_PARTIAL), ...(done ? [['assistant.completed', { content: STREAM_REPLY }], ['run.completed', {}]] : [])];
      return route.fulfill({ status: 200, contentType: 'text/event-stream', body: ev.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('') });
    }
    const events = [
      ['run.started', { run_id: `run-${bot}` }],
      ['tool.started', { tool_name: 'terminal', preview: 'ls ~/notes' }],
      ['tool.completed', { tool_name: 'terminal' }],
      ['tool.started', { tool_name: 'web_search', preview: 'trail map' }],
      ['tool.completed', { tool_name: 'web_search' }],
      ['tool.started', { tool_name: 'mcp__trello__trelloReadCard', preview: 'card 7' }],
      ...(bot === 'approver' ? [['approval.request', APPROVAL]] : []),
    ];
    const body = events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
    return route.fulfill({ status: 200, contentType: 'text/event-stream', body });
  }
  const run = p.match(/\/v1\/runs\/([^/]+)(\/approval)?$/);
  // offliner: b-lab can't be reached at all (the chat can't load its history).
  if (bot === 'offliner' && /\/api\/sessions\//.test(p)) return route.abort('connectionrefused');
  if (run && req.method() === 'POST') {
    answered.add(run[1]);
    return json(200, { ok: true });
  }
  if (run) {
    const waiting = bot === 'approver' && !answered.has(run[1]);
    return json(200, waiting ? { status: 'waiting_for_approval', approval: APPROVAL } : { status: 'running' });
  }
  if (bot === 'scout' && p.endsWith('/api/sessions')) return json(401, { error: 'unauthorized' }); // shows a red status
  if (/\/api\/sessions$/.test(p) && req.method() === 'GET')
    return json(200, { data: bot !== 'assistant' ? [] : url.searchParams.get('source') === 'api_server' ? CHATS : url.searchParams.get('source') ? [] : WORK_SESSIONS });
  if (/\/api\/jobs$/.test(p)) return json(200, { jobs: bot === 'assistant' ? JOBS : [] });
  if (/\/api\/sessions$/.test(p) && req.method() === 'POST') return json(409, { error: 'exists' });
  const sid = p.match(/\/api\/sessions\/([^/]+)/)?.[1];
  if (/\/api\/sessions\/[^/]+\/messages$/.test(p)) return json(200, { data: WORK_MESSAGES[sid] ?? (bot === 'scroller' ? STREAM_LONG : bot === 'historian' || finished.has(bot) ? STREAM_HISTORY : bot === 'coder' ? RICH_MESSAGES : bot === 'newsie' ? NOTE_MESSAGES : MESSAGES) });
  if (WORK_MESSAGES[sid] && /\/api\/sessions\/[^/]+$/.test(p)) return json(200, { session: WORK_SESSIONS.find((w) => w.id === sid) });
  if (/\/api\/sessions\/[^/]+$/.test(p)) return json(200, { session: { id: 'dork-bot-assistant', model: 'gemma4:31b' } });
  // chief: moved to Anthropic while its chat still says gemma4:31b (what broke it on 2026-11-03).
  if (p.endsWith('/api/model/options')) return json(200, bot === 'chief' ? RAW_MODELS : MODEL_OPTIONS);
  // hermes serve.
  if (p === '/auth/native/refresh')
    return json(200, { access_token: 'a'.repeat(40), refresh_token: 'r'.repeat(40), expires_at: Date.now() / 1000 + 3600 });
  if (p === '/api/profiles') return json(200, { profiles: PROFILES });
  if (p === '/api/files/read') return json(200, { name: 'api_aa.png', mime_type: 'image/png', data_url: PICTURE });
  if (p === '/api/config') return json(200, {});
  if (p === '/api/mcp/servers') return json(200, { servers: SERVERS });
  if (p === '/api/mcp/catalog') return json(200, { entries: CATALOG });
  const test = p.match(/^\/api\/mcp\/servers\/([^/]+)\/test$/)?.[1];
  if (test === 'trello') return json(200, { ok: true, tools: Array.from({ length: 14 }, (_, i) => ({ name: `t${i}`, description: '' })) });
  if (test) return json(200, { ok: false, error: 'OAuth authentication required — no token found.', tools: [] });
  return json(404, { error: `no fake for ${req.method()} ${p}` });
}

// Runs in the page: every visible glyph box and control, checked against the posture's safe area and keep-outs.
function audit({ insets, keepOut, fixed, seen, themed, minText, minTarget }) {
  const W = innerWidth;
  const H = innerHeight;
  const problems = [];
  const label = (el) =>
    (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 60);
  const hits = (r, k) => r.left < k.x + k.width - 0.5 && r.right > k.x + 0.5 && r.top < k.y + k.height - 0.5 && r.bottom > k.y + 0.5;
  const onScreenY = (r) => r.bottom > 0 && r.top < H;
  const boxes = [];
  const CONTROLS = '[role=button], [role=link], button, textarea, input, a[href]';

  // What's actually painted: the box cut down by every ancestor that clips (an ellipsized line, a pane).
  const visible = (el, r) => {
    let { left, top, right, bottom } = r;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const c = a.getBoundingClientRect();
        if (cs.overflowX !== 'visible') [left, right] = [Math.max(left, c.left), Math.min(right, c.right)];
        if (cs.overflowY !== 'visible') [top, bottom] = [Math.max(top, c.top), Math.min(bottom, c.bottom)];
      }
    }
    return right - left > 0.5 && bottom - top > 0.5 ? { left, top, right, bottom } : null;
  };
  const shown = (el) => {
    for (let a = el; a; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.visibility === 'hidden' || cs.opacity === '0' || cs.display === 'none') return false;
    }
    return true;
  };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim() || !shown(n.parentElement) || n.parentElement.closest('noscript')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const raw of range.getClientRects()) {
      const r = visible(n.parentElement, raw);
      if (r) boxes.push({ kind: 'text', what: n.textContent.trim().slice(0, 60), r, raw, size: parseFloat(getComputedStyle(n.parentElement).fontSize), decorative: !!n.parentElement.closest('[aria-hidden="true"], [data-testid="theme-preview"]') || /^[^a-z0-9]$/i.test(n.textContent.trim()) });
    }
  }
  // Frame posture: text must stay readable in VR. Exempt: the theme preview miniatures in Appearance, and a lone symbol inside an icon badge (the "!" of Not sent).
  if (minText) {
    for (const b of boxes)
      if (b.kind === 'text' && b.size < minText && onScreenY(b.r) && !b.decorative)
        problems.push(`text "${b.what}" is ${b.size}px, under the Frame minimum of ${minText}px`);
  }
  // Theme miniatures are pictures, so they skip the Frame floors and draw at true size. They must still hold: nothing may leave its box.
  for (const box of document.querySelectorAll('[data-testid="theme-preview"]')) {
    const pr = box.getBoundingClientRect();
    for (const el of box.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height && (r.left < pr.left - 1 || r.right > pr.right + 1 || r.top < pr.top - 1 || r.bottom > pr.bottom + 1))
        problems.push(`theme preview "${(el.textContent || el.tagName).trim().slice(0, 30)}" leaves its ${Math.round(pr.width)} x ${Math.round(pr.height)} box`);
      if (minText && el.children.length === 0 && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) >= minText)
        problems.push(`theme preview "${el.textContent.trim().slice(0, 30)}" was raised to the Frame floor; pictures draw at true size`);
    }
  }
  for (const el of document.querySelectorAll(CONTROLS)) {
    const r = shown(el) && visible(el, el.getBoundingClientRect());
    if (r) boxes.push({ kind: 'control', what: label(el), r });
    // Frame posture: a VR ray is shaky, so every control needs a 40 x 40 box. Exempt: links (they flow with the words of a message, so a 40 px box doesn't apply), decorative (aria-hidden) controls, and a box cut short by the screen edge or a scrolling pane.
    if (minTarget && r && onScreenY(r) && !el.closest('[aria-hidden="true"], [data-testid="theme-preview"]') && !(el.getAttribute('role') === 'link' || el.tagName === 'A')) {
      const full = el.getBoundingClientRect();
      const clipped = r.right - r.left < full.width - 0.5 || r.bottom - r.top < full.height - 0.5;
      if (!clipped && (full.width < minTarget - 0.5 || full.height < minTarget - 0.5))
        problems.push(`control "${label(el)}" is ${Math.round(full.width)} x ${Math.round(full.height)}px, under the Frame minimum of ${minTarget} x ${minTarget}px`);
    }
  }

  for (const b of boxes) {
    const { r } = b;
    if (!onScreenY(r)) continue;
    if (r.left < insets.left - 0.5 || r.right > W - insets.right + 0.5) {
      problems.push(
        `${b.kind} "${b.what}" spans x ${r.left.toFixed(1)}–${r.right.toFixed(1)}, outside the safe area (${insets.left}–${W - insets.right})`,
      );
      continue;
    }
    for (const k of keepOut)
      if (hits(r, k))
        problems.push(
          `${b.kind} "${b.what}" is on the ${k.name} (x ${r.left.toFixed(1)}–${r.right.toFixed(1)}, y ${r.top.toFixed(1)}–${r.bottom.toFixed(1)})`,
        );
  }
  // Controls that must stay reachable: fully on screen, above the home indicator, below the top inset.
  for (const sel of fixed) {
    const el = [...document.querySelectorAll(CONTROLS)].find((e) => shown(e) && label(e).includes(sel));
    if (!el) {
      problems.push(`missing control "${sel}"`);
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.top < insets.top - 0.5 || r.bottom > H - insets.bottom + 0.5) {
      problems.push(
        `control "${sel}" at y ${r.top.toFixed(1)}–${r.bottom.toFixed(1)} is outside the safe area (${insets.top}–${H - insets.bottom})`,
      );
    }
  }
  // Text that must be fully in view when the screen opens (the newest chat message).
  for (const want of seen) {
    const box = boxes.find((b) => b.kind === 'text' && (themed ? b.what.toLowerCase().includes(want.toLowerCase()) : b.what.includes(want)));
    const cut = box && (box.r.top > box.raw.top + 0.5 || box.r.bottom < box.raw.bottom - 0.5);
    if (!box || cut || box.raw.bottom > H - insets.bottom) problems.push(`"${want}" isn't fully in view when the screen opens`);
  }
  return [...new Set(problems)];
}

// Design fix 7 (transcript rhythm), measured in the page: body sizes, the bubble's width and padding, no bot
// name over replies, and the space between rows (4 / 16 / 20 / 10). Runs on the chat screens with `thanks`.
function measureTranscript() {
  const problems = [];
  const px = (v) => parseFloat(v);
  const leaf = (text) => [...document.querySelectorAll('div,span')].find((e) => e.children.length === 0 && e.textContent.trim() === text);
  const thanks = leaf('thanks');
  const reply = leaf('Any time.');
  if (!thanks || !reply) return ['transcript: "thanks" / "Any time." not found'];
  const W = innerWidth;
  const desktop = false; // the web build is never the desktop shell
  const body = desktop ? 16 : 17;
  const ts = getComputedStyle(thanks);
  const rs = getComputedStyle(reply);
  if (px(ts.fontSize) !== body || px(ts.lineHeight) !== 22) problems.push(`your bubble text should be ${body}/22, got ${ts.fontSize}/${ts.lineHeight}`);
  if (px(rs.fontSize) !== body || px(rs.lineHeight) !== 24) problems.push(`reply text should be ${body}/24, got ${rs.fontSize}/${rs.lineHeight}`);
  const bubble = thanks.parentElement;
  const br = bubble.getBoundingClientRect();
  const bs = getComputedStyle(bubble);
  if (px(bs.paddingTop) !== 9 || px(bs.paddingLeft) !== 14 || px(bs.borderTopLeftRadius) !== 18) problems.push(`bubble should be padding 9x14, radius 18, got ${bs.paddingTop}/${bs.paddingLeft}/${bs.borderTopLeftRadius}`);
  if (br.width > W * 0.78 + 1) problems.push(`bubble is ${br.width.toFixed(0)} wide, over 78% of ${W}`);
  // Text blocks: climb from a leaf to the block that draws the whole line box (links and code are spans).
  const block = (el) => {
    let p = el;
    while (p.tagName === 'SPAN' && p.parentElement) p = p.parentElement;
    return p.getBoundingClientRect();
  };
  const before = [...document.querySelectorAll('div,span')].find((e) => e.children.length === 0 && e.textContent.includes('api.weather.gov'));
  if (before) {
    const gap = br.top - block(before).bottom;
    if (Math.abs(gap - 20) > 2) problems.push(`bot reply → your bubble should be 20 apart, got ${gap.toFixed(1)}`);
  }
  const gapMe = block(reply).top - br.bottom;
  if (Math.abs(gapMe - 16) > 2) problems.push(`your bubble → bot reply should be 16 apart, got ${gapMe.toFixed(1)}`);
  // No bot name label over a 1:1 reply: "assistant" may be in the header and the bot list, not in the chat column.
  const boxTop = document.querySelector('textarea')?.getBoundingClientRect().top ?? innerHeight;
  const rl = reply.getBoundingClientRect().left;
  const named = [...document.querySelectorAll('div,span')].filter((e) => {
    if (e.children.length || !/^assistant$/i.test(e.textContent.trim())) return false;
    const r = e.getBoundingClientRect();
    return r.left >= rl - 1 && r.top > 110 && r.bottom < boxTop;
  });
  if (named.length) problems.push(`the bot's name repeats in the transcript (${named.length}×)`);
  // A bare link shows without its scheme, cut at 40 characters.
  const link = [...document.querySelectorAll('[role=link]')].find((e) => e.textContent.includes('mlb.com'));
  if (!link) problems.push('the mlb.com link is missing');
  else if (/^https?:/.test(link.textContent) || [...link.textContent].length > 40) problems.push(`bare link should drop the scheme and stay within 40 characters, got "${link.textContent}"`);
  return problems;
}

// Card 20 nit: the Work row's chevron is #5D626A (was the too-faint #4B4F56).
function measureChats() {
  // The Work row's own chevron (a finished step chip in the chat pane has its own).
  const row = [...document.querySelectorAll('[role=button], [role=link]')].find((e) => (e.getAttribute('aria-label') || '').includes("assistant's work"));
  const chev = row && row.querySelector('svg path');
  if (!chev) return ['the Work row chevron is missing'];
  const c = (chev.getAttribute('stroke') || '').toLowerCase();
  return c === '#5d626a' ? [] : [`Work row chevron should be #5D626A, got ${c}`];
}

// Card 32: the Select Text sheet. The message is plain text in read-only boxes (values, not DOM text), each as tall as its text.
// Card 34: every line of a long message is in a box that is tall enough to show it, and the page scrolls to the end.
async function checkSelectLong(page) {
  await page.waitForTimeout(300);
  return page.evaluate(({ codeLines }) => {
    const out = [];
    const boxes = [...document.querySelectorAll('textarea')];
    if (boxes.length < 3) out.push(`expected prose, code and closing prose boxes, found ${boxes.length}`);
    let shownLines = 0;
    for (const t of boxes) {
      const lh = parseFloat(getComputedStyle(t).lineHeight);
      const own = t.value.split('\n').length; // hard lines; wrapping can only add more
      if (t.clientHeight < own * lh - 2) out.push(`a text box shows ${Math.round(t.clientHeight / lh)} lines of ${own} ("${t.value.slice(0, 24)}")`);
      if (t.scrollHeight > t.clientHeight + 1) out.push(`a text box is cut off (${t.scrollHeight} > ${t.clientHeight}) ("${t.value.slice(0, 24)}")`);
      shownLines += Math.round(t.clientHeight / lh);
    }
    const all = boxes.map((t) => t.value).join('\n');
    for (const l of ['First paragraph of the long reply', 'Second paragraph', 'Third paragraph.', 'It has a hard line break inside it.', 'Last paragraph after the code block.', ...codeLines]) if (!all.includes(l)) out.push(`missing from the text: ${l}`);
    if (shownLines < 120 + 6) out.push(`only ${shownLines} lines are shown`);
    const last = boxes[boxes.length - 1];
    const scroller = [...document.querySelectorAll('*')].find((el) => el.contains(last) && el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY));
    if (!scroller) out.push('the page does not scroll, so a long message cannot be read to the end');
    else {
      scroller.scrollTop = scroller.scrollHeight;
      const r = last.getBoundingClientRect(), s = scroller.getBoundingClientRect();
      if (r.bottom > s.bottom + 1) out.push('the last line is still below the page after scrolling to the end');
    }
    return out;
  }, { codeLines: ['const line1 = compute(1);', 'const line60 = compute(60);', 'const line120 = compute(120); // code line 120'] });
}

async function checkSelectSheet(page) {
  await page.waitForTimeout(300); // the boxes measure their text, then set their height
  return page.evaluate(() => {
    const out = [];
    const boxes = [...document.querySelectorAll('textarea')];
    if (boxes.length < 2) out.push(`expected a prose box and a code box, found ${boxes.length}`);
    for (const t of boxes) {
      if (!t.readOnly) out.push('a text box is editable; it must be read-only');
      if (t.scrollHeight > t.clientHeight + 1) out.push(`a text box scrolls inside the page (${t.scrollHeight} > ${t.clientHeight}): its text is cut off`);
      const r = t.getBoundingClientRect();
      if (r.width < 100) out.push(`a text box is only ${r.width} wide`);
      // Each box is exactly its lines: lines x lineHeight, no trailing blank line. Lines are counted in a mirror div
      // at its width (wrapping included).
      const cs = getComputedStyle(t);
      const lh = parseFloat(cs.lineHeight);
      const kept = t.style.height;
      t.style.height = '1px'; // collapse it: scrollHeight is then the text's own height at this width
      const lines = Math.round(t.scrollHeight / lh);
      t.style.height = kept;
      if (Math.abs(t.clientHeight - lines * lh) > 2) out.push(`a text box is ${t.clientHeight} tall, but ${lines} lines x ${lh} is ${lines * lh} ("${t.value.slice(0, 24)}")`);
    }
    const all = boxes.map((t) => t.value).join('\n---\n');
    if (!all.includes('The race is in waitForBot: it polls before the key is set.')) out.push('the message text is missing or still has markdown marks');
    const code = boxes.find((t) => t.value.startsWith('export async function'));
    const prose = boxes.filter((t) => t !== code).map((t) => t.value).join('\n');
    if (/\*\*|`|^#+ /m.test(prose)) out.push('markdown marks (**, `, ##) leaked into the plain text');
    if (!code) out.push('the code block is not in its own box');
    else if (!/mono|Menlo|Consolas|Courier/i.test(getComputedStyle(code).fontFamily)) out.push(`code must be monospaced, got ${getComputedStyle(code).fontFamily}`);
    return out;
  });
}

const FIXED = { chat: ['Message assistant', 'Bot settings', 'Add a picture', "assistant's chats", 'More for this chat'], 'chat-list-hidden': ['Show the bot list', 'Message assistant', "assistant's chats", 'More for this chat'], 'chat-rich': ['Message coder', 'Add a picture'], 'select-text': ['Copy All', 'Done'], 'select-text-long': ['Copy All', 'Done'], 'chat-typing': ['Message assistant', 'Send', 'Add a picture'], 'chat-thinking': ['Message thinker', 'Stop', 'Add a picture'], 'chat-working': ['Message worker', 'Stop'], 'chat-working-long': ['Stop'], 'chat-approval': ['Allow once', 'Deny', 'Allow in this chat', 'Always allow', 'Stop'], 'chat-approval-answered': ['Message approver', 'Stop'], 'chat-error': ['Message failer'], 'chat-not-sent': ['Message unsender'], 'chat-model-problem': ['Message chief', 'Pick model'], bots: ['New bot', 'More'], chats: ['New chat', "assistant's work", 'Search chats'], work: [], 'work-session': [], routines: ['New routine'], 'bots-empty': ['New bot'], new: ['Create bot'], add: ['Add'], connectors: ['Search connectors'], model: ['Search models'], 'bot-sheet': ['Done', 'Chats for assistant', 'Routines for assistant', 'Connectors for assistant', 'Look for assistant', 'Model:'] };
const SEEN = { chat: ['Any time.'], 'chat-list-hidden': ['Any time.'], 'chat-rich': ['Ping me if'], 'chat-approval': ['Run this command?', 'Hermes flagged it'], 'work-session': ['The test reads the clock'], 'work-session-done': ['Three themes'] };

Object.assign(FIXED, ROOM_FIXED);
Object.assign(SEEN, ROOM_SEEN);

function serve(dir) {
  const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.ttf': 'font/ttf',
    '.css': 'text/css',
  };
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = join(dir, path);
    if (!file.startsWith(dir) || !existsSync(file) || path.endsWith('/')) file = join(dir, 'index.html'); // SPA fallback
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  for (const p of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) if (existsSync(p)) return p;
  return undefined; // playwright-core's own download (npx playwright-core install chromium)
}

// Card 32: on the desktop (and web), any part of a reply selects with the mouse and copies with Ctrl+C, across
// paragraphs and inside code blocks. Nothing between the text and the pointer may capture the drag or set user-select: none.
const WORD_RECT = ({ word, within, scroll }) => {
  // The box of the first whole word `word` in one text node (inside the element with `within` text, if given).
  // `scroll`: bring it to the middle of the window first (the chat opens at its newest message).
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const i = n.data.search(new RegExp(`(^|\\W)${word}(\\W|$)`));
    if (i < 0) continue;
    if (within && !(n.parentElement?.closest('div')?.parentElement?.textContent ?? '').includes(within)) continue;
    if (scroll) n.parentElement.scrollIntoView({ block: 'center' });
    const at = n.data.indexOf(word, i);
    const r = document.createRange();
    r.setStart(n, at);
    r.setEnd(n, at + word.length);
    const b = r.getBoundingClientRect();
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
  }
  return null;
};

async function selectTextTest(browser, base) {
  const problems = [];
  const check = (ok, msg) => ok || problems.push(msg);
  const context = await browser.newContext({ viewport: DESKTOP, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.addInitScript(({ store }) => { for (const [k, v] of Object.entries(store)) localStorage.setItem(`dorkbot.${k}`, v); }, { store: seedFor({ extraBots: ['coder'] }) });
  await page.route(`${HERMES}/**`, fakeHermes);
  try {
    await page.goto(`${base}/?bot=coder`);
    await page.getByText('Ping me if', { exact: false }).first().waitFor({ timeout: 15_000 });
    const drag = async (from, to) => {
      await page.mouse.move(from.left + 1, (from.top + from.bottom) / 2);
      await page.mouse.down();
      await page.mouse.move((from.left + to.right) / 2, (to.top + to.bottom) / 2, { steps: 6 });
      await page.mouse.move(to.right - 1, (to.top + to.bottom) / 2, { steps: 6 });
      await page.mouse.up();
    };
    const selected = () => page.evaluate(() => getSelection()?.toString() ?? '');
    const copied = async () => {
      await page.keyboard.press('Control+C');
      return page.evaluate(() => navigator.clipboard.readText());
    };
    const norm = (s) => s.replace(/\s+/g, ' ').trim();

    // 1. Partway through the first paragraph to partway through the first list item: two blocks, only that text.
    const from = await page.evaluate(WORD_RECT, { word: 'polls', scroll: true });
    const to = await page.evaluate(WORD_RECT, { word: 'Set', within: 'Set the key first' });
    check(from && to, `can't find the words to drag between (${JSON.stringify({ from, to })})`);
    if (from && to) {
      await drag(from, to);
      const sel = norm(await selected());
      if (!sel) {
        // Say what is under the pointer, so a blocked drag names its cause.
        const why = await page.evaluate(({ x, y }) => {
          const chain = [];
          for (let el = document.elementFromPoint(x, y); el && chain.length < 12; el = el.parentElement) {
            const cs = getComputedStyle(el);
            chain.push(`${el.tagName.toLowerCase()}[${el.getAttribute('role') ?? ''}] us=${cs.userSelect} pe=${cs.pointerEvents} ta=${cs.touchAction}`);
          }
          return chain.join(' < ');
        }, { x: from.left + 1, y: (from.top + from.bottom) / 2 });
        problems.push(`empty selection; under the pointer: ${why}`);
      }
      check(sel.startsWith('polls before the key is set.'), `the selection must start at "polls", got "${sel.slice(0, 60)}"`);
      check(sel.includes('Two changes:') && sel.endsWith('Set'), `the selection must run to the end of "Set", got "…${sel.slice(-40)}"`);
      check(!sel.includes('The race is in') && !sel.includes('Fix for the flaky') && !sel.includes('the key first'), `the selection took text outside the drag: "${sel}"`);
      const clip = norm(await copied());
      check(clip === sel, `Ctrl+C must copy exactly the selection ("${sel}"), got "${clip}"`);
      await page.screenshot({ path: join(OUT, 'desktop--select-across-paragraphs.png') });
    }

    // 2. Inside a code block: a few words of one line.
    await page.mouse.click(5, 5); // clear
    const c1 = await page.evaluate(WORD_RECT, { word: 'timeoutMs', scroll: true });
    const c2 = await page.evaluate(WORD_RECT, { word: 'intervalMs' });
    check(c1 && c2, `can't find the code words (${JSON.stringify({ c1, c2 })})`);
    if (c1 && c2) {
      await drag(c1, c2);
      const sel = await selected();
      check(sel === 'timeoutMs = 30_000, intervalMs', `a drag inside code must select exactly that text, got "${sel}"`);
      const clip = await copied();
      check(clip === sel, `Ctrl+C in code must copy exactly the selection, got "${clip}"`);
    }

    // 3. From a paragraph, down through the code block, to the text after it.
    await page.mouse.click(5, 5);
    const p1 = await page.evaluate(WORD_RECT, { word: 'waitForBot', scroll: true });
    const p2 = await page.evaluate(WORD_RECT, { word: 'Ping' });
    if (p1 && p2) {
      await drag(p1, p2);
      const sel = await selected();
      check(sel.includes('timeoutMs') && sel.includes('Ping') && !sel.includes('Fix for the flaky'), `a drag across a code block must take the code with it, got ${sel.length} chars`);
    }

    // 4. Nothing may switch selection off on the way (user-select) or capture the pointer.
    const blocked = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('[dir=auto], div, span')) {
        if (!el.textContent?.trim() || el.children.length) continue;
        if (!el.closest('[data-testid], body')) continue;
        const us = getComputedStyle(el).userSelect;
        if (us === 'none' && /waitForBot|timeoutMs|Set the key|Ping me/.test(el.textContent)) out.push(`${el.textContent.slice(0, 30)}: user-select ${us}`);
      }
      return out;
    });
    check(blocked.length === 0, `text has user-select: none: ${blocked.join('; ')}`);
  } catch (e) {
    problems.push(`didn't run: ${e.message.split('\n')[0]}`);
  }
  await context.close();
  return problems;
}

const DESKTOP = { width: 1280, height: 800 };
// Desktop window: the message box starts at one line, grows with its text, stops at 40% of the chat pane
// (then scrolls), keeps Send level with its bottom, keeps the newest message in view, and shrinks after Send.
async function composerTest(browser, base) {
  const problems = [];
  const context = await browser.newContext({ viewport: DESKTOP, deviceScaleFactor: 1, reducedMotion: FIXED_CLOCK ? 'reduce' : 'no-preference' });
  await fixClock(context);
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  await page.addInitScript(
    ({ store }) => {
      for (const [k, v] of Object.entries(store)) localStorage.setItem(`dorkbot.${k}`, v);
    },
    { store: seedFor({}) },
  );
  await page.route(`${HERMES}/**`, fakeHermes);
  await page.goto(`${base}/?bot=assistant`); // wide windows show the chat in the right-hand pane
  await page.getByText('Any time.', { exact: false }).first().waitFor({ timeout: 15_000 });
  const box = page.getByLabel('Message assistant');
  const measure = () =>
    page.evaluate(() => {
      const ta = document.querySelector('textarea');
      const field = document.querySelector('[data-testid=composer-field]');
      const r = field.getBoundingClientRect();
      const send = [...document.querySelectorAll('[role=button]')].find((e) => e.getAttribute('aria-label') === 'Send')?.getBoundingClientRect();
      const last = [...document.querySelectorAll('div,span')].find((e) => e.children.length === 0 && e.textContent.trim() === 'Any time.');
      const lr = last?.getBoundingClientRect();
      const fs = getComputedStyle(field);
      const ts = getComputedStyle(ta);
      return {
        h: r.height, top: r.top, bottom: r.bottom, width: r.width,
        sendBottom: send?.bottom, sendRight: send?.right, sendSize: send ? `${send.width}x${send.height}` : null, fieldRight: r.right,
        scrolls: ta.scrollHeight > ta.clientHeight + 1, overflowY: ts.overflowY, taH: ta.getBoundingClientRect().height,
        radius: fs.borderTopLeftRadius, font: `${ts.fontSize}/${ts.lineHeight}`, bar: getComputedStyle(ta, '::-webkit-scrollbar').width,
        hint: document.body.innerText.includes('Enter to send · Shift+Enter for a new line'),
        lastBottom: lr?.bottom, H: innerHeight,
      };
    });
  const lines = (n) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n');
  // Layout settles a few frames after the text changes (the box grows, then the list below it resizes and
  // scrolls back to the newest message). Measure once two reads in a row agree, not on the first frame: on a
  // busy machine the first read still shows the old scroll position (it read bottom 580 vs box top 496).
  const settled = async () => {
    let prev = await measure();
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(50);
      const cur = await measure();
      if (JSON.stringify(cur) === JSON.stringify(prev)) return cur;
      prev = cur;
    }
    return prev;
  };
  await page.waitForTimeout(300);
  const one = await measure();
  // Issue #84: the voice controls at desktop size: speaker and hands-free are the plus button's 44 twins, the mic is
  // a 32 circle in Send's place, and the "Hold Space to talk" hint shows while the box is not focused.
  const vc = await page.evaluate(() => {
    const q = (id) => document.querySelector(`[data-testid=${id}]`)?.getBoundingClientRect();
    return { mic: q('composer-mic'), sp: q('composer-speaker'), hf: q('composer-handsfree'), field: q('composer-field'), hint: document.body.innerText.includes('Hold Space to talk') };
  });
  if (!vc.mic || !vc.sp || !vc.hf) problems.push('desktop voice controls are missing (mic, speaker, hands-free)');
  else {
    if (Math.round(vc.mic.width) !== 32 || Math.round(vc.mic.height) !== 32) problems.push(`desktop mic should be a 32 circle, got ${vc.mic.width}x${vc.mic.height}`);
    if (Math.round(vc.sp.width) !== 44 || Math.round(vc.hf.width) !== 44) problems.push(`desktop speaker and hands-free should be 44 circles, got ${vc.sp.width} / ${vc.hf.width}`);
    if (Math.abs(vc.field.left - vc.hf.right - 8) > 1) problems.push(`hands-free to field gap should be 8, got ${vc.field.left - vc.hf.right}`);
    if (vc.mic.right > vc.field.right + 0.5 || vc.mic.left < vc.field.left) problems.push('desktop mic is not inside the field');
  }
  if (!vc.hint) problems.push('desktop should hint "Hold Space to talk" while the box is not focused');
  await box.fill(lines(1));
  const m1 = await settled();
  await box.fill(lines(5));
  const m5 = await settled();
  await box.fill(lines(30));
  const m30 = await settled();
  const cap = DESKTOP.height * 0.4;
  const check = (ok, msg) => ok || problems.push(msg);
  check(Math.abs(m1.h - 44) < 1 && Math.abs(one.h - 44) < 1, `1 line should be 44 px tall, got ${one.h} / ${m1.h}`);
  check(m5.h > m1.h + 60 && m5.h < cap && !m5.scrolls, `5 lines should grow past 1 line without scrolling, got ${m5.h} (1 line ${m1.h}, cap ${cap})`);
  check(m30.h <= cap + 1 && m30.h > 0.3 * DESKTOP.height && m30.h > m5.h && m30.scrolls, `30 lines should stop at the cap (under 40% of the pane, so under ${cap}) and scroll, got ${m30.h}, scrolls ${m30.scrolls}`);
  check(Math.abs(m30.sendBottom - (m30.bottom - 6)) < 1.2 && Math.abs(m30.fieldRight - m30.sendRight - 6) < 1.2, `Send should sit 6 in from the box's bottom-right corner (bottom ${m30.bottom - m30.sendBottom}, right ${m30.fieldRight - m30.sendRight})`);
  check(m1.sendSize === '32x32' && m30.sendSize === '32x32', `desktop Send should be a 32 circle, got ${m1.sendSize} / ${m30.sendSize}`);
  check(m1.radius === '22px' && m1.font === '16px/24px', `desktop field should be radius 22 with 16/24 text, got ${m1.radius} ${m1.font}`);
  check(Math.abs(m1.width - m5.width) < 1 && Math.abs(m1.width - m30.width) < 1 && Math.abs(one.width - m1.width) < 1, `the box's width should not change with Send or its text (${one.width} / ${m1.width} / ${m5.width} / ${m30.width})`);
  check(m1.overflowY === 'hidden' && m5.overflowY === 'hidden' && !m1.scrolls && !m5.scrolls, `a box under the cap should show no scrollbar (overflow ${m1.overflowY} / ${m5.overflowY})`);
  check(m30.overflowY === 'auto', `a box at the cap should scroll (overflow ${m30.overflowY})`);
  check(m30.bar === '8px', `scrollbars should be 8 px, got ${m30.bar}`);
  check(!one.hint && m1.hint, `the key hint shows only while the box has focus (before ${one.hint}, focused ${m1.hint})`);
  check(m30.lastBottom !== undefined && m30.lastBottom <= m30.top + 0.5, `newest message overlaps the box or is out of view (bottom ${m30.lastBottom}, box top ${m30.top})`);
  // The cap follows the window.
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.waitForTimeout(300);
  const small = await measure();
  check(small.h <= 640 * 0.4 + 1 && small.h < m30.h, `after shrinking the window the cap should follow, got ${small.h}`);
  await page.setViewportSize(DESKTOP);
  await page.waitForTimeout(300);
  // Enter sends and the box goes back to one line.
  await box.press('Enter');
  await page.waitForTimeout(300);
  const after = await measure();
  check(Math.abs(after.h - 44) < 1, `box should go back to one line after Send, got ${after.h}`);
  await page.screenshot({ path: join(OUT, 'desktop--composer.png') });
  // Issue #84: Space held (box not focused) starts listening. The page has no Hermes sign-in, so after "Listening" the
  // status line says why it can't go on: either way the status line shows, which proves the key is wired.
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.down(' ');
  await page.getByTestId('composer-voice-status').waitFor({ timeout: 5000 }).catch(() => problems.push('holding Space (box not focused) did not start voice chat'));
  await page.keyboard.up(' ');
  const typedSpace = await box.inputValue();
  check(typedSpace.trim() === '', `Space with the box unfocused must not type into it, got ${JSON.stringify(typedSpace)}`);
  await page.screenshot({ path: join(OUT, 'desktop--composer-voice-key.png') });
  await context.close();
  console.log(`${problems.length ? 'FAIL' : 'ok  '} desktop 1280x800 composer (1 line ${m1.h}, 5 lines ${m5.h}, 30 lines ${m30.h}, cap ${cap}, after send ${after.h})`);
  for (const p of problems) console.log(`       - ${p}`);
  return problems;
}

// Card 19 (docs/design/REVIEW.md fixes 1, 2, 8, 10): sizes and spacing the comps lock, measured in the
// browser on the iPhone and on a desktop window with a stub of the desktop app's bridge (so the
// desktop-only chrome, hover states and in-app menus are the real ones).
const PHONE = POSTURES.iphone;
const RED = 'rgb(240, 106, 106)';

// The desktop app's bridge (what desktop/preload.cjs gives the page): requests go through the page's own fetch (Playwright
// answers them), values live in localStorage. Runs in the page, so it can't use anything from this file.
function desktopBridgeInit(arch) {
  let listener = () => {};
  globalThis.dorkDesktop = {
    platform: 'linux',
    arch,
    onFetchEvent: (fn) => (listener = fn),
    fetchAbort: () => {},
    fetchStart: async (id, url, init) => {
      const res = await fetch(url, init);
      const buf = new Uint8Array(await res.arrayBuffer());
      setTimeout(() => {
        listener(id, 'chunk', buf);
        listener(id, 'end');
      }, 0);
      return { status: res.status, ok: res.ok };
    },
    storeGet: async (k) => localStorage.getItem(`dorkbot.${k}`),
    storeSet: async (k, v) => localStorage.setItem(`dorkbot.${k}`, v),
    storeDelete: async (k) => localStorage.removeItem(`dorkbot.${k}`),
    storeBackend: async () => 'test',
    openAuth: async () => {},
    closeAuth: () => {},
    message: async () => ({ response: 0, checked: false }),
  };
}

async function uiPage(browser, base, { desktop, shape = PHONE, viewport, extraBots, paired = true } = {}) {
  const context = await browser.newContext({ viewport: viewport ?? { width: shape.width, height: shape.height }, deviceScaleFactor: 2, reducedMotion: FIXED_CLOCK ? 'reduce' : 'no-preference' });
  await fixClock(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  await page.addInitScript(
    ({ insets, store, desktop }) => {
      if (!desktop) globalThis.__DORK_TEST_INSETS__ = insets;
      for (const [k, v] of Object.entries(store)) localStorage.setItem(`dorkbot.${k}`, v);
    },
    { insets: shape.insets, store: seedFor({ paired, extraBots }), desktop: !!desktop },
  );
  if (desktop) await page.addInitScript(desktopBridgeInit);
  await page.route(`${HERMES}/**`, fakeHermes);
  await page.route(`${ADMIN}/**`, fakeHermes);
  return { context, page, errors };
}

// Boxes of what's on screen, by accessible label (exact start) or visible text.
const rectOf = async (page, label) => {
  const box = await page.getByLabel(label, { exact: false }).first().boundingBox({ timeout: 5000 }).catch(() => null);
  return box;
};
const textRect = async (page, text) => page.getByText(text, { exact: true }).first().boundingBox({ timeout: 5000 }).catch(() => null);
const css = (page, label, prop) => page.getByLabel(label, { exact: false }).first().evaluate((el, p) => getComputedStyle(el)[p], prop);

async function uiPolishTests(browser, base) {
  const report = [];
  const run = async (name, ctx, fn) => {
    const problems = [];
    const check = (ok, msg) => ok || problems.push(msg);
    const near = (a, b, tol = 1) => typeof a === 'number' && Math.abs(a - b) <= tol;
    try {
      await fn({ check, near, ...ctx });
    } catch (e) {
      problems.push(`didn't run: ${e.message.split('\n')[0]}`);
      await ctx.page.screenshot({ path: join(OUT, `ui--${name.replace(/\W+/g, '-')}-failed.png`) }).catch(() => undefined);
    }
    problems.push(...ctx.errors);
    await ctx.context.close();
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ui ${name}`);
    for (const p of problems) console.log(`       - ${p}`);
    report.push({ posture: 'ui', screen: name, problems });
    return problems.length;
  };
  let failed = 0;
  const shot = (page, name) => page.screenshot({ path: join(OUT, `ui--${name}.png`) });

  // ---- iPhone: the bot list like Messages (fix 1) ----
  failed += await run('iphone bot list', await uiPage(browser, base, { paired: false }), async ({ page, check, near }) => {
    await page.goto(`${base}/`);
    await page.getByText('Key rejected. Tap to pair again.').waitFor({ timeout: 15_000 });
    await page.getByText('No messages yet').waitFor({ timeout: 15_000 });
    await page.waitForTimeout(300);
    const body = await page.evaluate(() => document.body.innerText);
    check(!/Connected/.test(body), 'no row may say "Connected"');
    check(!/Checking…/.test(body), 'no row may flash "Checking…"');
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll('[role=button]')]
        .filter((e) => /^(assistant|scout|a-bot-with)/.test(e.getAttribute('aria-label') ?? '') && e.getBoundingClientRect().height > 60)
        .map((e) => ({ label: e.getAttribute('aria-label'), r: e.getBoundingClientRect().toJSON() })),
    );
    check(rows.length === 3, `3 rows expected, got ${rows.length}`);
    for (const { label, r } of rows) {
      check(r.height >= 76 - 0.5, `row "${label}" is ${r.height} tall; at least 76`);
      check(near(r.left, 0) && near(r.width, PHONE.width), `row "${label}" must be full-bleed (x ${r.left}, width ${r.width})`);
    }
    const name = await textRect(page, 'assistant');
    check(near(name?.x, 80), `row text must start at x 80, got ${name?.x}`);
    const avatar = await page.evaluate(() => {
      const d = [...document.querySelectorAll('div')].find((e) => { const r = e.getBoundingClientRect(); return Math.abs(r.width - 52) < 0.5 && Math.abs(r.height - 52) < 0.5 && getComputedStyle(e).borderRadius.startsWith('26'); });
      return d ? d.getBoundingClientRect().toJSON() : null;
    });
    check(avatar && near(avatar.left, 16), `avatar disc must be 52 wide at x 16, got ${JSON.stringify(avatar)}`);
    const title = await page.getByText('Dork Bot', { exact: true }).first().evaluate((el) => ({ size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight, x: el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft) }));
    check(title.size === '34px' && title.weight === '700' && near(title.x, 16), `large title must be 34/700 at x 16, got ${JSON.stringify(title)}`);
    for (const label of ['More', 'New bot']) {
      const r = await rectOf(page, label);
      check(near(r?.width, 44) && near(r?.height, 44), `"${label}" must be a 44 x 44 button, got ${r?.width} x ${r?.height}`);
    }
    check((await css(page, 'scout,', 'display')) !== undefined, 'scout row exists');
    const red = await page.getByText('Key rejected. Tap to pair again.').evaluate((el) => getComputedStyle(el).color);
    check(red === RED, `the 401 line must be #F06A6A, got ${red}`);
    const first = await page.evaluate(() => document.querySelector('[role=button][aria-label^="assistant,"]')?.getBoundingClientRect().top);
    const second = await page.evaluate(() => [...document.querySelectorAll('[role=button]')].find((e) => /^(a-bot|scout)/.test(e.getAttribute('aria-label') ?? ''))?.getBoundingClientRect().top);
    check(first < second, 'the bot with the newest message sorts first');
    await shot(page, 'iphone-bots');
  });

  // ---- iPhone: one-row chat header (fix 2) and the model-problem banner ----
  failed += await run('iphone chat header', await uiPage(browser, base), async ({ page, check, near }) => {
    await page.goto(`${base}/chat/assistant`);
    await page.getByText('Any time.', { exact: false }).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(300);
    const top = PHONE.insets.top;
    for (const label of ["assistant's chats", 'More for this chat', 'Back to the bots']) {
      const r = await rectOf(page, label);
      check(r && r.height >= 44 - 0.5 && r.y >= top - 0.5 && r.y + r.height <= top + 52 + 0.5, `"${label}" must be at least 44 tall inside the 52 pt bar (y ${r?.y}, h ${r?.height})`);
    }
    for (const label of ["assistant's chats", 'More for this chat']) {
      const r = await rectOf(page, label);
      check(near(r?.width, 44), `"${label}" must be 44 wide, got ${r?.width}`);
      check(r && near(r.y + r.height / 2, top + 26, 0.6), `"${label}" must be centered in the 52 pt bar (center ${r && r.y + r.height / 2}, want ${top + 26})`);
    }
    const title = await rectOf(page, 'Bot settings for assistant');
    check(title && title.y >= top && title.y + title.height <= top + 52, `the title block must sit in the 52 pt bar (y ${title?.y}, h ${title?.height})`);
    const bodyText = await page.evaluate(() => document.body.innerText);
    check(!/Change\b/.test(bodyText) && !/Pick model/.test(bodyText), 'no model bar and no banner while the model works');
    // Nothing between the bar and the transcript: the bar is the only chrome above the first message.
    const firstMsg = await textRect(page, 'what time is the mets game tonight and will it rain');
    check(firstMsg && firstMsg.y <= top + 52 + 14 + 30, `the first message starts ${firstMsg ? firstMsg.y - top : '?'} pt under the status bar; at most about 96 (52 bar + 14 padding + bubble)`);
    await shot(page, 'iphone-chat');
  });
  failed += await run('iphone model problem banner', await uiPage(browser, base, { extraBots: ['chief'] }), async ({ page, check, near }) => {
    await page.goto(`${base}/chat/chief`);
    await page.getByText('which doesn', { exact: false }).first().waitFor({ timeout: 15_000 });
    const btn = await rectOf(page, 'Pick model');
    check(near(btn?.height, 30 + 14, 0.6) || near(btn?.height, 30, 0.6), `"Pick model" must be 30 tall, got ${btn?.height}`);
    const bg = await page.evaluate(() => {
      const t = [...document.querySelectorAll('div')].find((e) => /which doesn/.test(e.textContent ?? '') && e.children.length === 3);
      return t ? getComputedStyle(t).backgroundColor : null;
    });
    check(bg === 'rgb(36, 23, 26)', `the banner must be #24171A, got ${bg}`);
    const header = await rectOf(page, 'Bot settings for chief');
    const banner = await page.getByText('which doesn', { exact: false }).first().boundingBox();
    check(header && banner && banner.y > header.y + header.height, 'the banner sits under the header row');
    await shot(page, 'iphone-chat-model-problem');
  });

  // ---- iPhone: sheet header, Chats and the bot sheet (fixes 8 and 10) ----
  failed += await run('iphone chats sheet', await uiPage(browser, base), async ({ page, check, near }) => {
    await page.goto(`${base}/chats/assistant`);
    await page.getByText('Mets tickets', { exact: false }).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(300);
    const body = await page.evaluate(() => document.body.innerText);
    check(!/\+ New chat/.test(body), 'no full-width "+ New chat" slab');
    check(/Press and hold a chat to rename or delete it\./.test(body), 'the footnote is there');
    for (const label of ['New chat', 'Done']) {
      const r = await rectOf(page, label);
      check(r && r.height >= 44 - 0.5 && r.width >= 44 - 0.5, `"${label}" must have a 44 pt hit area, got ${r?.width} x ${r?.height}`);
    }
    const search = await page.getByLabel('Search chats').first().evaluate((el) => el.parentElement.getBoundingClientRect().toJSON());
    check(near(search?.height, 36) || near(search?.height, 36, 0.6), `the search field must be 36 tall, got ${search?.height}`);
    const sheetTitle = await page.getByText('Chats', { exact: true }).first().evaluate((el) => ({ size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight }));
    check(sheetTitle.size === '17px' && sheetTitle.weight === '600', `sheet title must be 17/600, got ${JSON.stringify(sheetTitle)}`);
    const sub = await textRect(page, 'assistant');
    check(sub, 'the bot name is the 12 pt subtitle');
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll('[role=button]')].filter((e) => /^(Mets tickets|Dork Bot: assistant|What model|why does this test)/i.test(e.getAttribute('aria-label') ?? '')).map((e) => e.getBoundingClientRect().toJSON()),
    );
    check(rows.length >= 3, `3 chat rows expected, got ${rows.length}`);
    for (const r of rows) {
      check(r.height >= 52, `a chat row must be at least 52 tall, got ${r.height}`);
      check(near(r.left, 16) && near(r.right, PHONE.width - 16), `rows sit in one container with 16 margins (x ${r.left}-${r.right})`);
    }
    const checks = await page.evaluate(() => [...document.querySelectorAll('[role=button] svg')].filter((s) => s.getBoundingClientRect().width === 22).length);
    check(checks === 1, `exactly one ✓ (the open chat), got ${checks}`);
    await shot(page, 'iphone-chats');
  });
  failed += await run('iphone bot sheet', await uiPage(browser, base), async ({ page, check, near }) => {
    await page.goto(`${base}/bot/assistant`);
    await page.getByText('Routine results', { exact: true }).waitFor({ timeout: 15_000 });
    await page.waitForTimeout(300);
    const tiles = [];
    for (const t of ['Chats', 'Routines', 'Connectors', 'Look']) tiles.push(await rectOf(page, `${t} for assistant`));
    for (const r of tiles) check(near(r?.height, 68), `a tile must be 68 tall, got ${r?.height}`);
    check(new Set(tiles.map((r) => Math.round(r?.y))).size === 1, 'the 4 tiles are in one row');
    const nameFont = await page.getByText('assistant', { exact: true }).last().evaluate((el) => getComputedStyle(el).fontSize);
    check(nameFont === '22px', `the bot's name must be 22, got ${nameFont}`);
    const rows = await page.evaluate(() => ['Model', 'Routine results', 'Rename', 'Hide bot', 'Delete bot…'].map((t) => { const e = [...document.querySelectorAll('[role=button]')].find((b) => (b.getAttribute('aria-label') ?? '').startsWith(t)); return [t, e?.getBoundingClientRect().height]; }));
    for (const [t, h] of rows) check(h >= 52, `"${t}" row must be at least 52 tall, got ${h}`);
    const del = await page.getByText('Delete bot…', { exact: true }).evaluate((el) => getComputedStyle(el).color);
    check(del === RED, `Delete bot… must be #F06A6A, got ${del}`);
    const text = await page.evaluate(() => document.body.innerText);
    check(['Model', 'Routine results', 'Notifications', 'Rename', 'Hide bot'].every((t) => text.includes(t)), 'the bot sheet has Model, Routine results, Notifications, Rename and Hide bot');
    const done = await rectOf(page, 'Done');
    check(done && done.height >= 44 - 0.5, 'Done has a 44 pt hit area');
    await shot(page, 'iphone-bot-sheet');
  });

  // ---- Desktop 1280x800 with the desktop bridge: sidebar, header, menus, popover, panel ----
  failed += await run('desktop sidebar, header and menus', await uiPage(browser, base, { desktop: true, viewport: DESKTOP }), async ({ page, check, near }) => {
    await page.goto(`${base}/?bot=assistant`);
    await page.getByText('Any time.', { exact: false }).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(500);
    // Sidebar: 320 wide, header 56 tall, no title bar, rows 64 tall inset 8.
    const side = await page.evaluate(() => {
      const row = [...document.querySelectorAll('[role=button]')].find((e) => (e.getAttribute('aria-label') ?? '').startsWith('assistant,'));
      const r = row.getBoundingClientRect().toJSON();
      let p = row.parentElement; // up to the sidebar column: the first ancestor spanning the full height
      while (p && p.getBoundingClientRect().height < innerHeight - 1) p = p.parentElement;
      const sb = p.getBoundingClientRect().toJSON();
      const title = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && e.textContent === 'Dork Bot' && e.getBoundingClientRect().width > 0);
      return { r, sb, title: title?.getBoundingClientRect().toJSON(), titleSize: title && getComputedStyle(title).fontSize };
    });
    check(near(side.r.height, 64), `sidebar row must be 64 tall, got ${side.r.height}`);
    check(near(side.r.left, 8) && near(side.r.right, 312), `sidebar row must be inset 8 inside the 320 sidebar (x ${side.r.left}-${side.r.right})`);
    check(near(side.sb.width, 320, 1.5), `sidebar must be 320 wide, got ${side.sb.width}`);
    check(side.title && near(side.title.left, 18) && side.titleSize === '17px', `"Dork Bot" is 17 bold at x 18 in the sidebar header, got ${JSON.stringify(side.title)} ${side.titleSize}`);
    check(side.title && side.title.top >= 0 && side.title.top + side.title.height <= 56, 'the sidebar header is 56 tall and there is no title bar above it');
    for (const label of ['More', 'New bot']) {
      const r = await rectOf(page, label);
      check(near(r?.width, 32) && near(r?.height, 32), `sidebar "${label}" must be a 32 x 32 button, got ${r?.width} x ${r?.height}`);
    }
    check(!/Connected/.test(await page.evaluate(() => document.body.innerText)), 'no row says "Connected"');
    // Chat header: 56 tall with a hairline, sidebar toggle 32, Chats and ⋯ 32.
    const hb = await rectOf(page, 'Hide the bot list');
    check(near(hb?.width, 32) && near(hb?.height, 32), `the sidebar toggle must be 32 x 32, got ${hb?.width} x ${hb?.height}`);
    check(hb && hb.y + hb.height / 2 > 27 && hb.y + hb.height / 2 < 29, `header icons are centered in a 56 tall row (center y ${hb && hb.y + hb.height / 2})`);
    for (const label of ["assistant's chats", 'More for this chat']) {
      const r = await rectOf(page, label);
      check(near(r?.width, 32) && near(r?.height, 32), `"${label}" must be 32 x 32, got ${r?.width} x ${r?.height}`);
    }
    // ⋯ opens the chat menu: 5 items in 3 groups, 32 tall.
    await page.getByLabel('More for this chat', { exact: false }).first().click();
    await page.getByRole('menuitem').first().waitFor({ timeout: 5000 });
    const items = await page.getByRole('menuitem').evaluateAll((els) => els.map((e) => ({ text: e.textContent, h: e.getBoundingClientRect().height })));
    check(items.length === 5, `the chat ⋯ has 5 items, got ${items.length}`);
    check(items.map((i) => i.text.replace('Ctrl+N', '')).join('|') === 'New chat|Rename this chat|Search all chats|Bot settings|Delete this chat', `chat menu items, got ${items.map((i) => i.text).join('|')}`);
    check(items.every((i) => near(i.h, 32)), 'menu items are 32 tall');
    check(items[0].text.includes('Ctrl+N'), 'New chat shows its Ctrl+N shortcut');
    const menuBg = await page.getByRole('menu').evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, r: getComputedStyle(el).borderRadius, w: el.getBoundingClientRect().width }));
    check(menuBg.bg === 'rgb(34, 37, 42)' && menuBg.r === '12px', `menu must be #22252A radius 12, got ${JSON.stringify(menuBg)}`);
    await shot(page, 'desktop-chat-menu');
    // Arrow keys move, Esc closes.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    check((await page.getByRole('menu').count()) === 0, 'Esc closes the menu');
    // Title opens the bot sheet as a 360 wide popover.
    await page.getByLabel('Bot settings for assistant').click();
    await page.getByText('Routine results', { exact: true }).waitFor({ timeout: 5000 });
    const pop = await page.getByRole('dialog').first().boundingBox();
    check(near(pop?.width, 360), `the bot sheet is a 360 wide popover, got ${pop?.width}`);
    await shot(page, 'desktop-bot-popover');
    await page.keyboard.press('Escape');
    // Chats opens a 560 wide panel with the 60 tall header.
    await page.getByLabel("assistant's chats").click();
    await page.getByText('Mets tickets', { exact: false }).first().waitFor({ timeout: 5000 });
    const panel = await page.getByRole('dialog').first().boundingBox();
    check(near(panel?.width, 560), `the panel must be 560 wide, got ${panel?.width}`);
    const newChat = await rectOf(page, 'New chat');
    check(near(newChat?.height, 32), `the panel's New chat button must be 32 tall, got ${newChat?.height}`);
    check(newChat && panel && newChat.y >= panel.y && newChat.y + newChat.height <= panel.y + 60, 'the create action is in the 60 tall panel header');
    const close = await page.getByRole('button', { name: 'Close' }).first().boundingBox();
    check(close && near(close.width, 32), `✕ must be 32 x 32, got ${close?.width}`);
    await shot(page, 'desktop-chats-panel');
    await page.keyboard.press('Escape');
    // Ctrl+\ hides the bot list.
    await page.keyboard.press('Control+\\');
    await page.getByLabel('Show the bot list').waitFor({ timeout: 5000 });
    await shot(page, 'desktop-list-hidden');
  });

  // ---- Room header (UI kit K1, G10 + G12): the same page header as the bot chat, ⋯ circle, hit areas, header crops ----
  const roomPage = async (opts) => {
    const ctx = await uiPage(browser, base, { extraBots: ['chief', 'coder'], ...opts });
    await ctx.page.addInitScript(roomsMock, { data: ROOM_DATA.chat });
    return ctx;
  };
  failed += await run('iphone room header', await roomPage({}), async ({ page, check, near }) => {
    await page.goto(`${base}/room/r-ops`);
    await page.getByText('Holding.', { exact: false }).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(400);
    const top = PHONE.insets.top;
    for (const label of ['More for Ops room', 'Back to the bots']) {
      const r = await rectOf(page, label);
      check(r && r.width >= 44 - 0.5 && r.height >= 44 - 0.5, `"${label}" must be at least 44 x 44, got ${r?.width} x ${r?.height}`);
      check(r && r.y >= top - 0.5 && r.y + r.height <= top + 52 + 0.5, `"${label}" must sit in the 52 pt bar (y ${r?.y}, h ${r?.height})`);
    }
    const more = await rectOf(page, 'More for Ops room');
    check(more && near(more.y + more.height / 2, top + 26, 0.6), `the ⋯ must be centered in the bar (center ${more && more.y + more.height / 2})`);
    await page.screenshot({ path: join(OUT, 'iphone--room-chat-header.png'), clip: { x: 0, y: 0, width: PHONE.width, height: top + 52 } });
    await shot(page, 'iphone-room-chat');
  });
  failed += await run('desktop room header', await roomPage({ desktop: true, viewport: DESKTOP }), async ({ page, check, near }) => {
    await page.goto(`${base}/?room=r-ops`);
    await page.getByText('Holding.', { exact: false }).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(500);
    const more = await rectOf(page, 'More for Ops room');
    check(more && more.width >= 32 - 0.5 && more.height >= 32 - 0.5, `the ⋯ must be at least 32 x 32 on desktop, got ${more?.width} x ${more?.height}`);
    const toggle = await rectOf(page, 'Hide the bot list');
    check(toggle && toggle.width >= 32 - 0.5 && toggle.height >= 32 - 0.5, `the sidebar toggle must be at least 32 x 32, got ${toggle?.width} x ${toggle?.height}`);
    const body = await page.evaluate(() => document.body.innerText);
    check(!/⚙/.test(body), 'no gear glyph in the room header');
    // The pane header is 56 tall with the hairline under it, like the bot chat's.
    const bar = more && { x: 320, y: 0, width: DESKTOP.width - 320, height: 56 };
    if (bar) await page.screenshot({ path: join(OUT, 'desktop--room-chat-header.png'), clip: bar });
    await shot(page, 'desktop-room-chat');
  });
  return { failed, report };
}

async function main() {
  if (!args.includes('--no-build')) {
    execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', DIST_NAME], { cwd: ROOT, stdio: 'inherit' });
  }
  mkdirSync(OUT, { recursive: true });
  const server = await serve(DIST);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: chromiumPath() });
  const report = [];
  let failed = 0;

  for (const [posture, shape] of Object.entries(POSTURES)) {
    if (only && posture !== only) continue;
    for (const screen of SCREENS) {
      if (screen.postures && !screen.postures.includes(posture)) continue;
      if (shape.roomsOnly && !screen.name.startsWith('room-') && !screen.name.startsWith('routine-') && !screen.name.startsWith('usage')) continue;
      // Screens scripted for a phone's touch/selection flow (the iOS selection bar, fills that match both the list and the chat
      // pane of a wide window): the desktop composer and select-text tests below cover those flows on the desktop build.
      if (shape.bridge && FRAME_SKIP.test(screen.name)) continue;
      const context = await browser.newContext({ viewport: { width: shape.width, height: shape.height }, deviceScaleFactor: 2, hasTouch: !!screen.touch, reducedMotion: FIXED_CLOCK || screen.reducedMotion ? 'reduce' : 'no-preference' });
      await fixClock(context);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(
        ({ insets, store, bridge }) => {
          if (!bridge) globalThis.__DORK_TEST_INSETS__ = insets;
          for (const [k, v] of Object.entries(store)) localStorage.setItem(`dorkbot.${k}`, v);
        },
        { insets: shape.insets, store: seedFor(screen), bridge: !!shape.bridge },
      );
      if (shape.bridge) await page.addInitScript(desktopBridgeInit, posture === 'frame' ? 'arm64' : 'x64');
      if (screen.rooms) await page.addInitScript(roomsMock, { data: ROOM_DATA[screen.rooms] });
      if (screen.textScale) await page.addInitScript(textScaleInit, { scale: screen.textScale });
      await page.route(`${HERMES}/**`, fakeHermes);
      await page.route(`${ADMIN}/**`, fakeHermes);
      if (screen.mock) await screen.mock(page); // after the defaults: a later route wins
      if (screen.clock) await page.clock.install(); // a run that has gone on for a while (fast-forwarded below)
      const path = screen.path(posture);
      let problems;
      try {
        await page.goto(base + path);
        // A wide window keeps the screen behind (the bot list, with the same last-message preview) in the page, hidden: wait for the visible match.
        await page.getByText(screen.waitFor, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 15_000 });
        if (screen.click) await page.getByLabel(screen.click).first().click();
        for (const l of screen.clickAll ?? []) await page.getByLabel(l, { exact: true }).first().click();
        if (screen.fill) await page.getByLabel(screen.fill[0]).fill(screen.fill[1]);
        if (screen.then) await page.getByText(screen.then, { exact: false }).first().waitFor({ timeout: 15_000 });
        if (screen.act) await screen.act(page);
        await page.waitForTimeout(screen.settle ?? 400); // let the list scroll to the end and statuses settle
        problems = await page.evaluate(audit, {
          insets: shape.insets,
          keepOut: shape.keepOut,
          fixed: shape.bridge ? [] : FIXED[screen.name] ?? [], // the phone safe-area/home-indicator reach checks don't apply to a desktop window
          seen: SEEN[screen.name] ?? [],
          themed: !!THEME,
          minText: shape.minText ?? 0,
          minTarget: shape.minTarget ?? 0,
        });
        // The per-screen checks measure Classic's locked numbers (radius 12, #1A1C20, 600 weight...). In another theme they
        // would only report that the theme isn't Classic, so a themed run keeps the generic audit (overflow, keep-outs,
        // hit areas, page errors) and the checks marked anyTheme.
        // The Frame posture is the desktop build: Classic's phone-locked numbers (50 tall buttons, 17/22 bubble text) don't apply,
        // so it runs the generic audit (overflow, hit areas, minimum text size) only.
        if (!THEME && !shape.bridge && screen.name === 'chat') problems.push(...(await page.evaluate(measureTranscript)));
        if (!THEME && !shape.bridge && screen.name === 'chats') problems.push(...(await page.evaluate(measureChats)));
        if (screen.check && !shape.bridge && (!THEME || screen.anyTheme)) problems.push(...(await screen.check(page, posture)));
      } catch (e) {
        problems = [`didn't render: ${e.message.split('\n')[0]}`];
      }
      problems.push(...errors.map((m) => `page error: ${m}`));
      const shot = join(OUT, `${posture}--${screen.name}.png`);
      await page.screenshot({ path: shot });
      report.push({ posture, screen: screen.name, path, problems, screenshot: shot });
      failed += problems.length ? 1 : 0;
      console.log(`${problems.length ? 'FAIL' : 'ok  '} ${posture.padEnd(20)} ${screen.name}`);
      for (const p of problems) console.log(`       - ${p}`);
      await context.close();
    }
  }
  // The composer and ui polish tests assert Classic's locked geometry (radius 22, round avatars, 52 wide discs); a themed
  // run covers those screens through the per-screen audit instead.
  if (!THEME && (!only || only === 'composer')) {
    const composer = await composerTest(browser, base);
    failed += composer.length ? 1 : 0;
    report.push({ posture: 'desktop', screen: 'composer', path: "/?bot=assistant", problems: composer });
  }
  if (!only || only === 'select') {
    const select = await selectTextTest(browser, base);
    console.log(`${select.length ? 'FAIL' : 'ok  '} desktop              select-text (drag across paragraphs, code, Ctrl+C)`);
    for (const p of select) console.log(`       - ${p}`);
    failed += select.length ? 1 : 0;
    report.push({ posture: 'desktop', screen: 'select-text', path: '/?bot=coder', problems: select });
  }
  if (!THEME && (!only || only === 'ui')) {
    const ui = await uiPolishTests(browser, base);
    failed += ui.failed;
    report.push(...ui.report);
  }
  await browser.close();
  server.close();
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\n${report.length - failed}/${report.length} screens clean. Screenshots: ${OUT}`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
