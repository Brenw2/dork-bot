// Long-press a message (phone): a menu with Copy and Select Text. Select Text opens app/select-text.tsx, the message
// as plain text in a read-only TextInput, which gives the phone's own partial selection (handles, Copy, Look Up,
// Share, Translate). selectable <Text> on iOS can only copy the whole block, and it also swallows the long press.
// Desktop and web: no Pressable around the text. The text stays selectable with the mouse (drag, Ctrl/Cmd+C), so a
// wrapper must never capture the drag or turn user-select off. Chat basics (#112): a 1:1 chat passes `actions`, which
// adds Share, Read aloud, Edit and resend and Regenerate to the menu; on the desktop (and the Frame) the same menu
// opens from a ⋯ button that shows while the pointer is over the message, and from a right click.
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon } from '@/components/AppIcons';
import { Menu, type MenuItem } from '@/components/alert';
import { makeStyles, useTheme } from '@/components/theme';
import { ACTION_LABEL, type MessageAction } from '@/lib/messageActions';
import { plainText } from '@/lib/plainText';

/** Phone only: Text elements are `selectable` on the web build (drag-select), and not on the phone (long-press menu instead). */
export const WEB_SELECT = Platform.OS === 'web';

/** What a chat lets you do with one message: which actions, and what to do for each (Copy is done here). */
export interface MessageActions {
  list: MessageAction[];
  onAction: (action: Exclude<MessageAction, 'copy'>) => void;
}

const ICON: Record<MessageAction, NonNullable<MenuItem['icon']>> = { copy: 'copy', share: 'arrow-up', speak: 'speaker', edit: 'pencil', regenerate: 'refresh' };

export function MessageMenu({ text, bot, raw = false, children, style, actions }: { text: string; bot?: string; /** Not markdown (what you typed): select and copy the exact characters. */ raw?: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; actions?: MessageActions }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [hover, setHover] = useState(false);
  const items = (): MenuItem[] => {
    const list = actions?.list ?? ['copy'];
    const out = list.map<MenuItem>((a) => ({
      text: ACTION_LABEL[a],
      icon: ICON[a],
      onPress: () => (a === 'copy' ? void Clipboard.setStringAsync(raw ? text : plainText(text)) : actions?.onAction(a)),
    }));
    if (!WEB_SELECT) out.push({ text: 'Select Text', icon: 'search', onPress: () => router.push({ pathname: '/select-text', params: { text, ...(bot ? { bot } : null), ...(raw ? { raw: '1' } : null) } }) });
    out.push({ text: 'Cancel', style: 'cancel' });
    return out;
  };
  const open = (anchor?: { x: number; y: number }) => Menu.show('Message', items(), anchor);

  if (WEB_SELECT) {
    // Only a chat that has actions gets the button and the right click; the group chat stays as it was.
    if (!actions) return <View style={style}>{children}</View>;
    const hoverProps = {
      onMouseEnter: () => setHover(true),
      onMouseLeave: () => setHover(false),
      onContextMenu: (e: { preventDefault: () => void; pageX: number; pageY: number }) => {
        e.preventDefault();
        open({ x: e.pageX, y: e.pageY });
      },
    } as object;
    return (
      <View style={style} {...hoverProps}>
        {children}
        {hover ? (
          <Pressable
            onPress={(e) => open({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
            accessibilityRole="button"
            accessibilityLabel="Message actions"
            hitSlop={6}
            style={({ pressed }) => [styles.more, { backgroundColor: pressed ? colors.raised : colors.card, borderColor: colors.border }]}
          >
            <Icon name="ellipsis" size={14} color={colors.dim} />
          </Pressable>
        ) : null}
      </View>
    );
  }
  // accessible={false}: the message's own links and Copy buttons stay reachable by VoiceOver.
  return (
    <Pressable onLongPress={() => open()} delayLongPress={350} accessible={false} style={style}>
      {children}
    </Pressable>
  );
}

const useStyles = makeStyles(() =>
  StyleSheet.create({
    more: { position: 'absolute', top: -10, right: -6, width: 24, height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  }),
);
