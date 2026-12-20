// Which actions a message offers (issue #112): Copy and Share for every message, Read aloud on a bot's reply,
// Edit on your own text message, Regenerate on the bot's newest reply. Plain TypeScript, unit-tested; the
// buttons themselves are in components/MessageMenu.tsx.
export type MessageAction = 'copy' | 'share' | 'speak' | 'edit' | 'regenerate';

export interface ActionContext {
  /** Your message (a bubble) rather than the bot's reply. */
  mine: boolean;
  /** The bot's newest reply, with nothing of yours after it. */
  newestReply: boolean;
  /** A reply is being written, or you are editing: no change of history until it's done. */
  busy: boolean;
  /** Your message carried pictures (they can't be edited yet). */
  hasImages: boolean;
  /** Not a stored message yet (a queued one, a streaming reply): nothing to change in the history. */
  stored: boolean;
  /** The reply has text worth reading (not only code). */
  speakable: boolean;
}

export function messageActions(c: ActionContext): MessageAction[] {
  const out: MessageAction[] = ['copy', 'share'];
  if (!c.mine && c.speakable) out.push('speak');
  if (c.stored && !c.busy) {
    if (c.mine && !c.hasImages) out.push('edit');
    if (!c.mine && c.newestReply) out.push('regenerate');
  }
  return out;
}

export const ACTION_LABEL: Record<MessageAction, string> = {
  copy: 'Copy',
  share: 'Share',
  speak: 'Read aloud',
  edit: 'Edit and resend',
  regenerate: 'Regenerate',
};

/** The id of the bot's newest reply when nothing of yours comes after it, else null. */
export function newestReplyId(shown: { id: string; role: string; routine?: unknown }[]): string | null {
  for (let i = shown.length - 1; i >= 0; i--) {
    const m = shown[i];
    if (m.role === 'tool') continue;
    if (m.routine) return null;
    return m.role === 'assistant' ? m.id : null;
  }
  return null;
}
