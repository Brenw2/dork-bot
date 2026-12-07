// The Steam Frame floors (docs/design/UI-KIT.md K14). The Frame is the desktop build on arm64 Linux in a floating VR
// panel, read at a distance and pointed at with a shaky ray, so it has higher floors than the mouse-only desktop
// (12 px text, 32 px targets, which stay the absolute minimums): 14 px text, 40 x 40 targets (44 for primary).

export const FRAME_MIN_TEXT = 14;
export const FRAME_MIN_TARGET = 40;

/** Is this the Frame? The desktop bridge on arm64 Linux (the build docs/FRAME.md installs). */
export const isFrameBridge = (b: { platform?: string; arch?: string } | null | undefined): boolean =>
  !!b && b.platform === 'linux' && (b.arch === 'arm64' || b.arch === 'aarch64');

/** A text style raised to the Frame floor: font size at least 14, and a line height that still fits the glyphs. */
export function raiseTextStyle<T extends { fontSize?: unknown; lineHeight?: unknown }>(style: T): T {
  const size = style.fontSize;
  if (typeof size !== 'number' || size >= FRAME_MIN_TEXT) return style;
  const next: Record<string, unknown> = { ...style, fontSize: FRAME_MIN_TEXT };
  const lh = style.lineHeight;
  if (typeof lh === 'number' && lh < Math.ceil(FRAME_MIN_TEXT * 1.3)) next.lineHeight = Math.ceil(FRAME_MIN_TEXT * 1.3);
  return next as T;
}

/** CSS that gives every button and field a 40 x 40 box on the Frame (RN-web draws a Pressable as role=button; inline style wins unless !important). Links in prose flow with the words and are exempt. */
export const frameTargetCss = (min: number = FRAME_MIN_TARGET): string => `
[role=button], button, input:not([type=hidden]), textarea { min-width: ${min}px !important; min-height: ${min}px !important; }
`;
