import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Source scans for card 32 (select part of a message). The behaviour itself is in the layout suite (desktop drag and
// copy, the sheet's boxes) and on a device (iOS selection handles); these keep the wiring from drifting.
const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('Select Text wiring', () => {
  it('is a read-only, non-scrolling multiline TextInput under the shared sheet header, in the chat\'s type', () => {
    const src = read('app/select-text.tsx');
    expect(src).toContain('<Sheet title="Select Text"');
    expect(src).toContain('editable={false}');
    expect(src).toContain('scrollEnabled={false}');
    expect(src).toContain('multiline');
    expect(src).toContain('Copy All');
    expect(src).toMatch(/fontFamily: CODE_FONT/); // code stays monospaced, the chat's code font
    expect(src).toMatch(/fontSize: BODY_SIZE, lineHeight: TEXT_LINE/); // the chat's body 17 / 24
    expect(src).toMatch(/fontSize: 13, lineHeight: CODE_LINE/); // code 13 / 20
    expect(src).toContain('gap: 12');
    expect(src).not.toContain('maxFontSizeMultiplier'); // grows with Dynamic Type
  });

  it('Arcade pins the code box corner to 12 inline, as the chat does (the skin would remap a styled 12 to 18)', () => {
    const src = read('app/select-text.tsx');
    expect(src).toContain('code && theme.pixel ? { borderRadius: 12 } : null');
    expect(src.match(/const boxStyle = useBoxStyle\(code\)/g)).toHaveLength(2); // native and web box
    expect(src.match(/style=\{boxStyle\}/g)).toHaveLength(2);
    expect(read('components/Markdown.tsx')).toContain('arc && { borderRadius: 12 }');
  });

  it('on the phone the input has no numberOfLines, no height and no size callback (card 34: iOS showed one line)', () => {
    const src = read('app/select-text.tsx');
    const native = src.slice(src.indexOf('function ReadOnlyBox'), src.indexOf('// Web: the textarea'));
    expect(native).toContain('<TextInput');
    expect(native).not.toMatch(/numberOfLines|height|onContentSizeChange|onLayout|style=\{\[/);
    // the measured height, rows=1 and the callback exist only in the web box
    const web = src.slice(src.indexOf('function WebBox'), src.indexOf('const useStyles'));
    expect(web).toContain('numberOfLines={1}');
    expect(web).toContain('onContentSizeChange');
    expect(web).toContain('contentSize.height / lineHeight');
    // the layout suite renders a long message in every theme and checks every line is shown
    const layout = read('scripts/test-layout.mjs');
    expect(layout).toMatch(/name: 'select-text-long'.*anyTheme: true/);
    expect(layout).toContain('checkSelectLong');
  });

  it('is a registered sheet route', () => {
    const layout = read('app/_layout.tsx');
    expect(layout).toContain("'select-text'");
    expect(layout).toContain('<Stack.Screen name="select-text"');
  });

  it('every place that shows a message offers the menu: chat, group, work session (via Reply/Mine), routine cards and results', () => {
    for (const f of ['components/ChatView.tsx', 'components/RoomChat.tsx', 'components/RoutineCard.tsx', 'app/routine-results/[bot].tsx', 'app/routines/[bot].tsx']) {
      expect(read(f), f).toContain("from '@/components/MessageMenu'");
    }
    const work = read('app/work-session/[bot].tsx');
    expect(work).toContain('<Mine');
    expect(work).toContain('<Reply');
  });

  it('the menu has Copy, Select Text and Cancel, and on the web adds no Pressable around the text that could capture a drag', () => {
    const src = read('components/MessageMenu.tsx');
    expect(read('lib/messageActions.ts')).toContain("copy: 'Copy'");
    expect(src).toContain("text: 'Select Text'");
    expect(src).toContain("style: 'cancel'");
    // No actions (the group chat, routine screens): the web gets the bare View it always had.
    expect(src).toMatch(/if \(!actions\) return <View style=\{style\}>\{children\}<\/View>;/);
    // With actions the wrapper is still a View (hover + right click); the only Pressable is the small ⋯ button, shown on hover.
    expect(src).toMatch(/<View style=\{style\} \{\.\.\.hoverProps\}>/);
  });

  it('message text is mouse-selectable on the web and never switches selection off', () => {
    const md = read('components/Markdown.tsx');
    expect(md).toContain("const SELECTABLE = Platform.OS === 'web'");
    expect(md).not.toMatch(/<Text[^>]*\sselectable(\s|>)/); // always selectable={SELECTABLE}
    for (const f of ['components/Markdown.tsx', 'components/ChatView.tsx', 'components/RoomChat.tsx', 'components/RoutineCard.tsx', 'components/MessageMenu.tsx', 'app/select-text.tsx']) {
      expect(read(f), f).not.toMatch(/userSelect\s*:\s*['"]none['"]|user-select:\s*none/);
    }
  });
});
