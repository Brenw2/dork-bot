// The doing part of the message actions (issue #112): share, read aloud, and going back to an earlier message
// (edit and resend, regenerate). The rules are in lib/messageActions.ts, lib/chatBranch.ts and lib/speech.ts.
import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';
import { Alert } from '@/components/alert';
import { loadManager } from '@/components/manager';
import { playAudio } from '@/components/voiceAudio';
import type { Playback } from '@/components/voiceAudio.types';
import { branchChat, hideChat } from '@/lib/chatBranch';
import { HermesError } from '@/lib/hermes';
import { plainText } from '@/lib/plainText';
import { speakableText } from '@/lib/speech';
import { voiceProblem } from '@/lib/voice';
import { VoiceApi } from '@/lib/voiceApi';

/** The system share sheet (phone); where there is none (a desktop without Web Share), the text is copied instead. */
export async function shareMessage(text: string, raw: boolean): Promise<void> {
  const message = raw ? text : plainText(text);
  try {
    await Share.share({ message });
  } catch {
    await Clipboard.setStringAsync(message);
    Alert.alert('Copied', "Sharing isn't available here, so the message is on the clipboard.");
  }
}

let playing: { playback: Playback; text: string } | null = null;
let making = 0; // bumped to drop speech that is still being made

/** Stops whatever is being read aloud. */
export function stopReading(): void {
  making++;
  playing?.playback.stop();
  playing = null;
}

/** Reads a reply aloud in the bot's own (local) voice. The same reply again stops it. */
export async function readAloud(bot: string, markdown: string): Promise<void> {
  const clean = speakableText(markdown);
  if (!clean) return Alert.alert('Nothing to read', 'This reply has only code or links.');
  if (playing?.text === clean) return stopReading();
  stopReading();
  const mine = making;
  try {
    const manager = await loadManager();
    if (!manager) throw new HermesError('Sign in to Hermes first (Add a bot).');
    const voice = new VoiceApi((path, method, body) => manager.api(path, method, body));
    const problem = voiceProblem(await voice.config(bot));
    if (problem) throw new HermesError(problem);
    const speech = await voice.speak(bot, clean);
    if (mine !== making) return; // stopped, or another message was picked, while it was being made
    const playback = playAudio(speech.dataUrl, (error) => {
      if (playing?.playback === playback) playing = null;
      if (error) Alert.alert("Couldn't play it", error);
    });
    playing = { playback, text: clean };
  } catch (e) {
    Alert.alert("Couldn't read it aloud", (e as Error).message);
  }
}

/** A message waiting to be sent when a chat opens (the branch made by an edit or a regenerate). */
const outbox = new Map<string, string>();
export const takeOutbox = (chat: string): string | null => {
  const text = outbox.get(chat) ?? null;
  outbox.delete(chat);
  return text;
};

/**
 * Goes back to your message number `ordinal`: a new chat holds everything before it, the old chat is hidden
 * (not deleted), and `edit` (or the same text again) is sent there. Returns the new chat's id; the caller opens it.
 */
export async function goBackTo(bot: string, chat: string, ordinal: number, shownText: string, edit?: string): Promise<string> {
  const manager = await loadManager();
  if (!manager) throw new HermesError('Sign in to Hermes first (Add a bot).');
  const branch = await branchChat((path, method, body) => manager.api(path, method, body), bot, chat, ordinal, shownText, edit);
  outbox.set(branch.chat, branch.text);
  // The new chat replaces the old one in the list. Hidden, not deleted: it can be brought back from Hermes.
  const res = await hideChat((path, method, body) => manager.api(path, method, body), bot, chat).then(() => true, () => false);
  if (!res) Alert.alert('Old version kept', 'The new chat is ready. The earlier one is still in your chat list.');
  return branch.chat;
}
