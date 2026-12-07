// Issue #84: the voice controls in the message box. The speaker and hands-free buttons sit after the plus (same
// size and shape as it), the hold-to-talk mic takes Send's place inside the field when there is nothing to send, and
// one status line sits under the box. The web build has no microphone to listen to, so the page sets
// __DORK_TEST_VOICE__ to a partial voice state (components/useVoice.ts) and the hardware stays off.
// Imported by test-layout.mjs.

function measureVoice(expect) {
  const problems = [];
  const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
  const q = (id) => document.querySelector(`[data-testid=${id}]`);
  const field = q('composer-field');
  const speaker = q('composer-speaker');
  const hands = q('composer-handsfree');
  const mic = q('composer-mic');
  const status = q('composer-voice-status');
  const plus = [...document.querySelectorAll('[role=button]')].find((e) => e.getAttribute('aria-label') === 'Add a picture');
  if (!field || !speaker || !hands || !plus) return ['voice controls are missing (field, speaker, hands-free, plus)'];
  const f = field.getBoundingClientRect();
  const sp = speaker.getBoundingClientRect();
  const hf = hands.getBoundingClientRect();
  const pl = plus.getBoundingClientRect();
  const fieldH = f.height; // one line: 36 on the phone, 44 on the desktop
  const side = Math.round(pl.width);
  if (!near(sp.width, side) || !near(sp.height, side)) problems.push(`speaker should be the plus button's ${side} circle, got ${sp.width}x${sp.height}`);
  if (!near(hf.width, side) || !near(hf.height, side)) problems.push(`hands-free should be the plus button's ${side} circle, got ${hf.width}x${hf.height}`);
  if (!near(sp.left - pl.right, 8) || !near(hf.left - sp.right, 8) || !near(f.left - hf.right, 8)) problems.push(`controls should be 8 apart, got ${(sp.left - pl.right).toFixed(1)}, ${(hf.left - sp.right).toFixed(1)}, ${(f.left - hf.right).toFixed(1)}`);
  if (!near(sp.bottom, pl.bottom) || !near(hf.bottom, pl.bottom)) problems.push('the buttons should sit level with the plus');
  if (f.width < 120) problems.push(`the message box is squeezed to ${f.width} wide`);
  if (f.right > window.innerWidth + 0.5 || pl.left < -0.5) problems.push('the composer row runs off the screen');
  if (fieldH < 30) problems.push(`field height ${fieldH}`);
  for (const [name, el] of [['speaker', speaker], ['hands-free', hands]]) if (!el.getAttribute('aria-label')) problems.push(`${name} has no accessibility label`);

  if (expect.mic) {
    if (!mic) problems.push('the mic is missing from the message box');
    else {
      const m = mic.getBoundingClientRect();
      if (m.left < f.left || m.right > f.right + 0.5 || m.top < f.top - 0.5 || m.bottom > f.bottom + 0.5) problems.push('the mic is not inside the field');
      if (!near(m.width, m.height) || m.width < 28) problems.push(`mic should be a round button like Send (30 or 32), got ${m.width}x${m.height}`);
      if (!near(f.right - m.right, f.right - (f.right - 3), 4)) problems.push(`mic should sit in Send's place near the field's right edge, got ${(f.right - m.right).toFixed(1)}`);
      const bg = getComputedStyle(mic).backgroundColor;
      if (expect.listening && (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent')) problems.push('the mic should be filled while listening');
      if (!expect.listening && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') problems.push(`the idle mic should have no fill, got ${bg}`);
      if (mic.getAttribute('aria-label') !== 'Hold to talk') problems.push('mic label should be "Hold to talk"');
    }
  } else if (mic) problems.push('the mic should be hidden');

  if (expect.status) {
    if (!status) problems.push(`status line "${expect.status}" is missing`);
    else {
      if (!status.textContent.includes(expect.status)) problems.push(`status should say "${expect.status}", got "${status.textContent}"`);
      const s = status.getBoundingClientRect();
      if (s.top < f.bottom - 0.5) problems.push('the status line should sit under the box');
      if (s.right > window.innerWidth + 0.5) problems.push('the status line runs off the screen');
      if (s.bottom > window.innerHeight + 0.5) problems.push('the status line is below the screen');
    }
  }
  if (expect.speakerLabel && speaker.getAttribute('aria-label') !== expect.speakerLabel) problems.push(`speaker label should be "${expect.speakerLabel}", got "${speaker.getAttribute('aria-label')}"`);
  if (expect.handsOn !== undefined && (parseFloat(getComputedStyle(hands).borderTopWidth) > 0) !== expect.handsOn) problems.push(`hands-free ring should be ${expect.handsOn ? 'on' : 'off'}`);
  const send = q('composer-send');
  if (send) problems.push('Send should not show with an empty box');
  return problems;
}

const screen = (name, state, expect) => ({
  name,
  mock: (page) => page.addInitScript((s) => { globalThis.__DORK_TEST_VOICE__ = s; }, state),
  path: (p) => (p === 'duo-open-landscape' ? '/?bot=assistant' : '/chat/assistant'),
  waitFor: 'Any time.',
  check: (page) => page.evaluate(measureVoice, expect),
});

export const VOICE_SCREENS = [
  screen('chat-voice-idle', {}, { mic: true, speakerLabel: 'Spoken replies off', handsOn: false }),
  screen('chat-voice-listening', { phase: 'listening', speaker: true }, { mic: true, listening: true, status: 'Listening', speakerLabel: 'Spoken replies on' }),
  screen('chat-voice-speaking', { phase: 'speaking', speaker: true }, { mic: true, status: 'Speaking', speakerLabel: 'Stop talking' }),
  screen('chat-voice-handsfree', { phase: 'listening', speaker: true, handsFree: true }, { mic: false, status: 'Listening', handsOn: true }),
  screen('chat-voice-error', { error: "This bot has no local voice set up on b-lab yet (tts.provider piper). Chief installs it." }, { mic: true, status: 'no local voice' }),
];
