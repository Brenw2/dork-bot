// Frame only (UI-KIT K14, docs/FRAME.md): raises text to 14 px and every control to a 40 x 40 box. Does nothing on
// the phone, in a plain browser or on the mouse-only desktop build (its floors are 12 / 32).
import { createContext, useContext } from 'react';
import { StyleSheet, Text } from 'react-native';
import { desktop } from '@/components/desktop';
import { frameTargetCss, isFrameBridge, raiseTextStyle } from '@/lib/frame';

export const isFrame = isFrameBridge(desktop);

/** Off inside a picture (a theme miniature): its text is drawn at true size, as on the desktop. */
export const FrameFloorContext = createContext(true);

if (isFrame && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.id = 'dork-frame-targets';
  style.textContent = frameTargetCss();
  document.head.appendChild(style);

  // Every Text goes through this one render, so the floor holds for screens nobody remembered to check.
  const render = (Text as unknown as { render?: (props: { style?: unknown }, ref: unknown) => unknown }).render;
  if (render) {
    (Text as unknown as { render: typeof render }).render = (props, ref) => {
      const on = useContext(FrameFloorContext); // eslint-disable-line react-hooks/rules-of-hooks -- a render function is a component
      const flat = StyleSheet.flatten(props.style as never) as { fontSize?: unknown; lineHeight?: unknown } | undefined;
      return render.call(Text, on && flat ? { ...props, style: raiseTextStyle(flat) } : props, ref);
    };
  }
}
