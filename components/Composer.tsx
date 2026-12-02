import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Image, PixelRatio, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/AppIcons';
import { Chip } from '@/components/Chips';
import { FormError } from '@/components/States';
import { Menu } from '@/components/alert';
import { useDesk } from '@/components/ChatStatus';
import { clipboardHasImage, PICK_SOURCES, pasteClipboardImage, pickImages, useImageDrop, type PickSource } from '@/components/pickImages';
import { MAX_IMAGES, type Attachment } from '@/lib/attachments';
import { isSendEnter } from '@/lib/enterKey';
import { phaseLabel } from '@/lib/voice';
import type { VoiceControls } from '@/components/useVoice';
import { runPaste, showPasteChip } from '@/lib/pasteChip';
import { onColor } from '@/lib/theme';
import { PROMPT } from '@/lib/themeSkin';
import { makeStyles, useTheme } from '@/components/theme';
import { maxScale, scaled } from '@/lib/type';

const WEB = Platform.OS === 'web';
const INPUT_PANE_SHARE = 0.4; // desktop: the message box grows to this share of the chat pane's height

type KeyEvent = { nativeEvent: { key: string; shiftKey?: boolean; isComposing?: boolean }; preventDefault?: () => void };

export interface ComposerProps {
  value: string;
  onChangeText: (t: string) => void;
  onSend: () => void;
  canSend: boolean;
  placeholder: string;
  label: string;
  /** Send circle color (the bot's color in a 1:1 chat, the accent in a room). */
  color: string;
  /** Stop circle: shown when there is nothing to send. Omit for no Stop. */
  stop?: { onPress: () => void; disabled?: boolean; label?: string };
  /** False while there's no connection: the field is dimmed and read-only, and Add a picture is off. */
  enabled?: boolean;
  dimmed?: boolean;
  /** Pictures. Leave `onImages` out and the plus button is not drawn. */
  images?: Attachment[];
  onImages?: (more: Attachment[]) => void;
  onRemoveImage?: (index: number) => void;
  attachError?: string | null;
  onAttachError?: (message: string) => void;
  /** Height of the chat pane, so the box can grow to 40% of it on the desktop. */
  paneHeight?: number;
  /** Chat column (maxWidth, centered). */
  column?: object | null;
  /** Screen-specific key handling (a room's @-mention picker). Return true to skip the shared Enter-to-send. */
  onKey?: (e: KeyEvent) => boolean | void;
  onSelectionChange?: (end: number) => void;
  /** Drawn above the field, inside the composer's frame (the @-mention popover). */
  above?: ReactNode;
  /** Voice chat (components/useVoice.ts): the speaker and hands-free buttons, and the hold-to-talk mic in the field. Chat only. */
  voice?: VoiceControls;
}

/**
 * The message box shared by the bot chat and the group chat (card 28): the plus, the pill field that grows with
 * its text, the round Send/Stop inside the field, Enter/Shift+Enter on the desktop, the picture row.
 * Keyboard avoidance stays with the screen (KeyboardAvoidingView), since it depends on the header above.
 */
export function Composer(p: ComposerProps) {
  const { colors, theme, skin, depth } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const desk = useDesk();
  // Arcade: 44 tall everywhere (the kit's field and + button), radius 14 / 12 instead of a pill.
  const arc = !!theme.pixel;
  const fieldMin = desk || arc ? 44 : 36;
  const fieldRadius = theme.pixel ? theme.pixel.radii.field : fieldMin / 2;
  const term = theme.shape.brackets;
  const enabled = p.enabled ?? true;
  const voice = p.voice;
  const listening = voice?.state.phase === 'listening';
  const images = p.images ?? [];
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [inputHeight, setInputHeight] = useState<number | undefined>(undefined);
  const inputCap = p.paneHeight ? Math.round(p.paneHeight * INPUT_PANE_SHARE) : undefined;
  // Desktop (web): the box starts at one line and grows with its text up to 40% of the chat pane, then scrolls.
  // The field is 44 tall on the desktop, 36 on the phone (design fix 3); the textarea has no border or padding of its
  // own beyond the text's, so its height is the field's height.
  useLayoutEffect(() => {
    if (!WEB) return;
    const el = inputRef.current as unknown as HTMLTextAreaElement | null;
    if (!el || !el.style) return;
    const was = el.style.height; // React's own value; put it back so an unchanged height stays applied
    el.style.height = '0px'; // measure the content on its own, so the box can shrink too
    const border = el.offsetHeight - el.clientHeight; // scrollHeight leaves the border out
    const h = el.scrollHeight < fieldMin + 10 ? fieldMin : el.scrollHeight + border;
    el.style.height = was;
    const next = Math.max(fieldMin, inputCap ? Math.min(h, inputCap) : h);
    // No scrollbar until the text reaches the cap (a box under it never needs one).
    el.style.overflowY = inputCap && h >= inputCap ? 'auto' : 'hidden';
    setInputHeight(next);
  }, [p.value, inputCap, fieldMin]);

  const onImages = p.onImages;
  useImageDrop((more) => onImages?.(more), enabled && !!onImages);
  // iOS "Paste photo" chip: look at the clipboard once, when the box gets focus.
  const [clipHasImage, setClipHasImage] = useState(false);
  const focusedRef = useRef(false);
  const onFocus = () => {
    focusedRef.current = true;
    setFocused(true);
    if (onImages && enabled) void clipboardHasImage().then((has) => focusedRef.current && setClipHasImage(has));
  };
  const onBlur = () => {
    focusedRef.current = false;
    setFocused(false);
    setClipHasImage(false);
  };
  const pasteChip = showPasteChip({ accepts: !!onImages, enabled, focused, clipboardHasImage: clipHasImage, attached: images.length });
  const pastePhoto = () => {
    setClipHasImage(false); // the picture is attached; the chip comes back on the next focus
    if (onImages) void runPaste(pasteClipboardImage, images.length, onImages, (m) => p.onAttachError?.(m));
  };
  const attach = (source: PickSource) => void pickImages(source, images.length).then((m) => onImages?.(m)).catch((e: Error) => p.onAttachError?.(e.message));
  const openAttach = (anchor?: { x: number; y: number }) =>
    PICK_SOURCES.length === 1
      ? attach(PICK_SOURCES[0].source)
      : Menu.show('Add a picture', [...PICK_SOURCES.map((s) => ({ text: s.label, icon: 'plus' as const, onPress: () => attach(s.source) })), { text: 'Cancel', style: 'cancel' as const }], anchor);

  // Send/Stop: a 30 circle 3 in from the field's corner (desktop 32, 6 in); the field's own line is a hairline.
  const roundSize = arc
    ? { width: 32, height: 32, borderRadius: 10, right: 6, bottom: 6 }
    : skin(
        desk
          ? { width: 32, height: 32, borderRadius: 16, right: 6 - StyleSheet.hairlineWidth, bottom: 6 - StyleSheet.hairlineWidth }
          : { width: 30, height: 30, borderRadius: 15, right: 3 - StyleSheet.hairlineWidth, bottom: 3 - StyleSheet.hairlineWidth },
      );
  // Send takes the theme (Classic: the bot's color as before; Terminal: the accent; Arcade: its pink, a hex in `send`).
  const sendColor = colors.send === 'accent' ? colors.accent : colors.send === 'bot' ? p.color : colors.send;
  // Arcade: Send and Stop are the same pink square with the darker pink edge (2 pt).
  const sendEdge = theme.pixel ? depth(theme.pixel.sendDepth) && { ...depth(theme.pixel.sendDepth), shadowOffset: { width: 0, height: 2 } } : null;

  // The speaker and hands-free buttons are the plus button's twins (same size, shape and skin).
  const toolShape = [skin({ width: fieldMin, height: fieldMin, borderRadius: fieldMin / 2 }), term && { borderWidth: 1, borderColor: colors.border }, arc && { borderRadius: 12 }, depth()];

  const keyProps = WEB
    ? {
        // Desktop: Enter sends, Shift+Enter is a new line. The screen's own handler (a mention pick) goes first.
        onKeyPress: (e: KeyEvent) => {
          if (p.onKey?.(e)) return;
          if (isSendEnter(e)) {
            e.preventDefault?.();
            p.onSend();
          }
        },
        // The web build (layout tests, previews) draws a multiline box two rows tall; iOS starts at one.
        numberOfLines: 1,
      }
    : { onKeyPress: p.onKey ? (e: unknown) => void p.onKey?.(e as KeyEvent) : undefined };

  return (
    <>
      {images.length ? (
        <ScrollView horizontal style={[styles.attachRow, p.column]} contentContainerStyle={styles.attachRowBody} keyboardShouldPersistTaps="handled">
          {images.map((im, i) => (
            <View key={i} style={styles.thumbWrap}>
              <Image source={{ uri: im.dataUrl }} style={styles.thumb} accessibilityLabel={`Picture ${i + 1}`} />
              <Pressable style={styles.thumbRemove} onPress={() => p.onRemoveImage?.(i)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Remove picture ${i + 1}`}>
                <Icon name="close" size={11} color={colors.text} stroke={4} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {p.attachError ? <FormError text={p.attachError} style={[{ paddingHorizontal: 16, paddingBottom: 6 }, p.column as never]} /> : null}
      <View style={[{ paddingTop: 8, paddingHorizontal: 12, paddingBottom: Math.max(insets.bottom, 8) }, p.column]}>
        {pasteChip ? (
          <Chip testID="composer-paste-chip" label="Paste photo" onPress={pastePhoto} style={{ marginBottom: 8 }} />
        ) : null}
        {p.above}
        <View style={styles.composer}>
          {onImages ? (
            <Pressable
              style={({ pressed }) => [styles.attach, skin({ width: fieldMin, height: fieldMin, borderRadius: fieldMin / 2 }), term && { borderWidth: 1, borderColor: colors.border }, arc && { borderRadius: 12 }, depth(), pressed && { opacity: 0.6 }]}
              onPress={(e) => openAttach({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
              disabled={!enabled || images.length >= MAX_IMAGES}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Add a picture"
            >
              <Icon name="plus" size={18} color={colors.dim} stroke={2.67} />
            </Pressable>
          ) : null}
          {voice ? (
            <>
              <Pressable
                testID="composer-speaker"
                style={({ pressed }) => [styles.attach, toolShape, voice.state.speaker && { borderWidth: 1.5, borderColor: p.color }, pressed && { opacity: 0.6 }]}
                onPress={voice.speakerPress}
                disabled={!enabled}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityState={{ selected: voice.state.speaker }}
                accessibilityLabel={voice.state.phase === 'speaking' ? 'Stop talking' : voice.state.speaker ? 'Spoken replies on' : 'Spoken replies off'}
              >
                <Icon name={voice.state.phase === 'speaking' ? 'stop' : voice.state.speaker ? 'speaker' : 'speaker-off'} size={voice.state.phase === 'speaking' ? 12 : 18} color={voice.state.speaker ? p.color : colors.dim} stroke={2} />
              </Pressable>
              <Pressable
                testID="composer-handsfree"
                style={({ pressed }) => [styles.attach, toolShape, voice.state.handsFree && { borderWidth: 1.5, borderColor: p.color }, pressed && { opacity: 0.6 }]}
                onPress={voice.handsFreePress}
                disabled={!enabled}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityState={{ selected: voice.state.handsFree }}
                accessibilityLabel={voice.state.handsFree ? 'Hands-free on' : 'Hands-free off'}
              >
                <Icon name="waves" size={18} color={voice.state.handsFree ? p.color : colors.dim} stroke={2} />
              </Pressable>
            </>
          ) : null}
          <View testID="composer-field" style={[styles.field, skin({ minHeight: fieldMin, borderRadius: fieldRadius }), p.dimmed && { opacity: 0.5 }]}>
            {term ? (
              <Text style={[styles.prompt, desk && { top: 10, fontSize: 16, lineHeight: 24 }]} accessibilityElementsHidden importantForAccessibility="no" pointerEvents="none" maxFontSizeMultiplier={maxScale.mono}>
                {PROMPT}
              </Text>
            ) : null}
            <TextInput
              ref={inputRef}
              style={[
                styles.input,
                term && styles.inputTerm,
                skin(desk ? { fontSize: 16, lineHeight: 24, paddingVertical: 10, paddingRight: 44 } : { fontSize: 17, lineHeight: 22, paddingVertical: 7, paddingRight: 36, maxHeight: scaled(6 * 22, PixelRatio.getFontScale()) + 14 }),
                arc && { paddingRight: 44 },
                WEB && inputHeight !== undefined && { height: inputHeight, maxHeight: inputCap ?? 140 },
                WEB && ({ outlineStyle: 'none' } as object),
              ]}
              onFocus={onFocus}
              onBlur={onBlur}
              value={p.value}
              onChangeText={p.onChangeText}
              onSelectionChange={p.onSelectionChange ? (e) => p.onSelectionChange?.(e.nativeEvent.selection.end) : undefined}
              placeholder={p.placeholder}
              placeholderTextColor={colors.faint}
              accessibilityLabel={p.label}
              multiline
              editable={enabled}
              keyboardAppearance={theme.statusBar === 'dark' ? 'light' : undefined}
              {...keyProps}
            />
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.fieldLine, skin({ borderRadius: fieldMin / 2 }), arc && { borderRadius: fieldRadius, borderWidth: 2 }]} />
            {p.canSend ? (
              <Pressable testID="composer-send" style={[styles.roundButton, roundSize, { backgroundColor: sendColor }, sendEdge]} onPress={p.onSend} accessibilityRole="button" accessibilityLabel="Send" hitSlop={6}>
                <Icon name="arrow-up" size={16} color={onColor(sendColor)} stroke={3.9} />
              </Pressable>
            ) : p.stop ? (
              <Pressable testID="composer-stop" style={[styles.roundButton, roundSize, { backgroundColor: arc ? sendColor : colors.text }, sendEdge]} onPress={p.stop.onPress} disabled={p.stop.disabled} accessibilityRole="button" accessibilityLabel={p.stop.label ?? 'Stop'} hitSlop={6}>
                <Icon name="stop" size={10} color={arc ? colors.code : colors.bg} />
              </Pressable>
            ) : voice && enabled && !voice.state.handsFree ? (
              <Pressable
                testID="composer-mic"
                style={[styles.roundButton, roundSize, listening ? { backgroundColor: sendColor } : { backgroundColor: 'transparent' }, listening && sendEdge]}
                onPressIn={voice.holdStart}
                onPressOut={voice.holdEnd}
                accessibilityRole="button"
                accessibilityLabel="Hold to talk"
                accessibilityHint="Hold, speak, then let go to send what you said"
                accessibilityState={{ busy: voice.state.phase === 'transcribing' }}
                hitSlop={6}
              >
                {listening ? <View pointerEvents="none" style={[styles.meter, { borderRadius: roundSize.borderRadius, borderColor: sendColor, transform: [{ scale: 1 + voice.level * 0.5 }] }]} /> : null}
                <Icon name="mic" size={desk ? 18 : 17} color={listening ? onColor(sendColor) : colors.dim} stroke={2} />
              </Pressable>
            ) : null}
          </View>
        </View>
        {voice && (voice.hint || voice.state.error || phaseLabel(voice.state)) ? (
          <Text style={[styles.hintLine, voice.state.error ? { color: colors.bad } : null]} onPress={voice.state.error ? () => voice.dismiss() : undefined} accessibilityLiveRegion="polite" accessibilityRole={voice.state.error ? 'alert' : undefined} testID="composer-voice-status">
            {voice.state.error ?? voice.hint ?? phaseLabel(voice.state)}
          </Text>
        ) : desk && !focused && voice?.enabled ? (
          <Text style={styles.hintLine} accessibilityElementsHidden importantForAccessibility="no">
            Hold Space to talk
          </Text>
        ) : null}
        {desk && focused ? (
          <Text style={styles.hintLine} accessibilityElementsHidden importantForAccessibility="no">
            Enter to send · Shift+Enter for a new line
          </Text>
        ) : null}
      </View>
    </>
  );
}


const useStyles = makeStyles(({ colors }) => StyleSheet.create({
  attachRow: { flexGrow: 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  attachRowBody: { gap: 8, paddingHorizontal: 12, paddingTop: 10 },
  thumbWrap: { width: 64, height: 64 },
  thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: colors.card },
  thumbRemove: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.code, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  attach: { backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end', // the plus stays level with the bottom line as the field grows
    gap: 8,
  },
  // The field holds its Send/Stop circle (design fix 3), so they never change its width.
  field: { flex: 1, backgroundColor: colors.card, justifyContent: 'center' },
  fieldLine: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  input: { color: colors.text, paddingLeft: 14 },
  // Terminal: the prompt mark sits at the field's left, so the text starts after it.
  inputTerm: { paddingLeft: 28 },
  prompt: { position: 'absolute', left: 12, top: 7, color: colors.accent, fontSize: 17, lineHeight: 22, fontWeight: '700' },
  roundButton: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  meter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 2, opacity: 0.45 },
  hintLine: { color: colors.faint, fontSize: 12, lineHeight: 16, marginTop: 6, marginLeft: 52 },
}));
