// Dork Bot VR office (issue #91, builds on the spike, #85/#90). The paper-company branch office from Design's
// LOCKED comps: open plan, glass manager office, glass conference room, break room, warehouse; all seven
// real bots seated at their desks as their own pixel sprites, each monitor showing the bot's live Work line.
// Talk to a bot: stand at its desk (or face it), hold the trigger (or Space), speak, let go.
// Served and relayed by web/vr/relay.mjs (docs/VR-SPIKE.md): same origin as the page, no browser flags.
// Reuses the app's client code: HermesManager, HermesClient, WorkList, sprites.
import * as THREE from 'three';
import { HermesClient, chatSessionId, type FetchLike } from '@/lib/hermes';
import { HermesManager } from '@/lib/manager';
import { BOT_COLORS, CANVAS, FRAME_MS, characterFor, frameSpec, looksOf, renderFrame, type Look, type Mood } from '@/lib/sprites';
import { WorkList, type WorkItem } from '@/lib/work';
import { BUBBLE_MS, bubbleText, monitorState, parseHash } from './session';
import { DESKS, PADS, START, routeByName, seated, targetAt, unseated, world, yawToward, type Pad } from './layout';
import { PANEL, PANEL_BUTTONS, createAmbient, panelHit, stepVolume, type PanelButton } from './ambient';
import { buildOffice, canvasTex, drawSign, plane, type CanvasTex, type DeskParts } from './office';

const STORE = 'dorkbot.vr';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $('status');
const enterBtn = $<HTMLButtonElement>('enter');
const talkBtn = $<HTMLButtonElement>('talk');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- sign-in: the app's own refresh token from the link's #fragment (never sent to a server), kept on this device only
const fetchLike: FetchLike = (url, init) => fetch(url, init);
async function loadLink() {
  const fromHash = parseHash(location.hash);
  if (fromHash) {
    localStorage.setItem(STORE, JSON.stringify(fromHash));
    history.replaceState(null, '', location.pathname + location.search);
    return fromHash;
  }
  // The launch script hands the token to the relay on stdin; the relay gives it to this page once.
  try {
    const res = await fetch('/r/link', { headers: { 'x-vr': '1' } });
    if (res.ok) {
      const link = parseHash(`#rt=${encodeURIComponent(((await res.json()) as { rt: string }).rt)}`);
      if (link) {
        localStorage.setItem(STORE, JSON.stringify(link));
        return link;
      }
    }
  } catch {
    // no relay
  }
  try {
    return parseHash(`#${new URLSearchParams(JSON.parse(localStorage.getItem(STORE) ?? 'null') ?? {}).toString()}`);
  } catch {
    return null;
  }
}

// ---- one record per bot at a desk
interface Bot {
  id: string;
  name: string;
  look: Look;
  desk: DeskParts;
  sprite: THREE.Mesh;
  spriteTex: CanvasTex;
  bubble: THREE.Mesh;
  bubbleTex: CanvasTex;
  client: HermesClient | null;
  work: WorkItem[] | null;
  thinking: boolean;
  talking: boolean;
  error: string | null;
  heard: string;
  bubbleText: string;
  bubbleUntil: number;
  drawn: string;
  signKey: string;
}
const bots = new Map<string, Bot>();
let manager: HermesManager | null = null;
let target: string | null = null;
let aimed: string | null = null; // the bot you face
const accent = '#8B7CF6';

const hashColor = (name: string) => BOT_COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % BOT_COLORS.length];
function lookFor(name: string, saved?: Look): Look {
  const base: Look = { character: characterFor(name), variant: 0, color: hashColor(name) };
  const l = saved ? { ...base, ...saved } : base;
  return l.variant < looksOf(l.character).length ? l : { ...l, variant: 0 };
}

// ---- scene
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#1d1d21');
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 60);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);
camera.position.y = 1.6;
const office = buildOffice();
scene.add(office.group);
const startAt = world(START.x, START.z);
rig.position.set(startAt.x, 0, startAt.z);

// a short message in the room, world-locked where it appears (never follows the head), for 6 s
const toastTex = canvasTex(768, 224);
const toast = plane(0.9, 0.262, toastTex.tex, true);
toast.visible = false;
scene.add(toast);
let toastUntil = 0;
function say(s: string, bad = false) {
  statusEl.textContent = s;
  statusEl.style.color = bad ? '#F25F5C' : '';
  showToast(s, bad);
}
function showToast(text: string, bad: boolean) {
  if (!text) return;
  const { ctx } = toastTex;
  ctx.clearRect(0, 0, 768, 224);
  ctx.fillStyle = '#F4F1E8';
  ctx.strokeStyle = bad ? '#F25F5C' : accent;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(6, 6, 756, 212, 30);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#16161a';
  ctx.textBaseline = 'top';
  ctx.font = '600 44px system-ui, sans-serif';
  wrap(ctx, text, 700, 3).forEach((line, i) => ctx.fillText(line, 30, 26 + i * 58));
  toastTex.tex.needsUpdate = true;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y = 0;
  dir.normalize();
  const head = new THREE.Vector3();
  camera.getWorldPosition(head);
  toast.position.set(head.x + dir.x * 1.2, head.y - 0.65, head.z + dir.z * 1.2); // low, below the monitors
  toast.lookAt(head.x, toast.position.y, head.z);
  toast.visible = true;
  toastUntil = performance.now() + 6000;
}

// ---- ambient office noise (#95): made in the page, starts at the first gesture, ducks under voice
const ambient = createAmbient();
const soundBtn = $<HTMLButtonElement>('sound');
const volumeEl = $<HTMLInputElement>('volume');
const panelTex = canvasTex(PANEL.w, PANEL.h);
const soundPanel = plane(0.9, 0.3, panelTex.tex, true); // 0.9 m x 0.3 m: buttons 0.17 m tall, about 9 degrees at 1.1 m
scene.add(soundPanel);
function drawPanel() {
  const p = ambient.prefs();
  const { ctx } = panelTex;
  ctx.clearRect(0, 0, PANEL.w, PANEL.h);
  ctx.fillStyle = '#F4F1E8';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(4, 4, PANEL.w - 8, PANEL.h - 8, 28);
  ctx.fill();
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const btn = (k: keyof typeof PANEL_BUTTONS, label: string, fill: string, ink: string) => {
    const b = PANEL_BUTTONS[k];
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 22);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = '700 64px system-ui, sans-serif';
    ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 3);
  };
  btn('toggle', p.on ? 'Sound on' : 'Sound off', p.on ? accent : '#d6d2c6', p.on ? '#000' : '#16161a');
  btn('down', '−', '#d6d2c6', '#16161a');
  btn('up', '+', '#d6d2c6', '#16161a');
  ctx.fillStyle = '#16161a';
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.fillText(`${Math.round(p.volume * 100)}%`, 534, 128);
  panelTex.tex.needsUpdate = true;
}
function syncSound() {
  const p = ambient.prefs();
  soundBtn.textContent = p.on ? 'Sound on' : 'Sound off';
  soundBtn.setAttribute('aria-pressed', String(p.on));
  volumeEl.value = String(Math.round(p.volume * 100));
  drawPanel();
}
ambient.onChange(syncSound);
syncSound();
// the panel stands low and to the right of where you are, facing you; it moves only when you go somewhere new
function placePanel() {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y = 0;
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
  dir.normalize();
  const head = new THREE.Vector3();
  camera.getWorldPosition(head);
  const right = new THREE.Vector3(-dir.z, 0, dir.x);
  soundPanel.position.set(head.x + dir.x * 1.1 + right.x * 0.55, head.y - 0.7, head.z + dir.z * 1.1 + right.z * 0.55);
  soundPanel.lookAt(head.x, head.y, head.z); // tilted back toward your eyes
}
placePanel();
function pressPanel(k: PanelButton) {
  ambient.start();
  const p = ambient.prefs();
  if (k === 'toggle') ambient.setOn(!p.on);
  else ambient.setVolume(stepVolume(p.volume, k === 'up' ? 1 : -1));
}
/** A ray (already set on `ray`) against the panel; returns the button under it. */
function panelUnderRay(): PanelButton | null {
  const h = ray.intersectObject(soundPanel, false)[0];
  if (!h?.uv) return null;
  return panelHit(h.uv.x * PANEL.w, (1 - h.uv.y) * PANEL.h);
}
soundBtn.addEventListener('click', () => pressPanel('toggle'));
volumeEl.addEventListener('input', () => {
  ambient.start();
  ambient.setVolume(Number(volumeEl.value) / 100);
});
// browsers only allow sound after a gesture: the first click, key or trigger starts it
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => ambient.start(), { capture: true });

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(next).width <= width || !cur) cur = next;
    else {
      out.push(cur);
      cur = word;
    }
  }
  if (cur) out.push(cur);
  if (out.length > maxLines) {
    out.length = maxLines;
    out[maxLines - 1] = `${out[maxLines - 1].replace(/\s*\S*$/, '')}…`;
  }
  return out;
}

// ---- drawing per bot
const stateOf = (b: Bot) => monitorState(b.work, { thinking: b.thinking, talking: b.talking, error: b.error });

function drawMonitor(b: Bot) {
  const { ctx } = b.desk.monitorTex;
  const m = stateOf(b);
  ctx.fillStyle = '#0F1012';
  ctx.fillRect(0, 0, 640, 400);
  ctx.textBaseline = 'top';
  ctx.fillStyle = b.look.color;
  ctx.font = '600 38px system-ui, sans-serif';
  ctx.fillText(`${b.name}  ·  ${m.pill}`, 24, 20);
  ctx.fillStyle = '#E8E8EC';
  ctx.font = '600 48px system-ui, sans-serif';
  let y = 80;
  for (const line of wrap(ctx, m.title, 592, 3)) {
    ctx.fillText(line, 24, y);
    y += 56;
  }
  ctx.fillStyle = '#9A9AA6';
  ctx.font = '38px system-ui, sans-serif';
  const tail = b.heard ? `You: ${b.heard}` : m.detail;
  wrap(ctx, tail, 592, 2).forEach((line, i) => ctx.fillText(line, 24, Math.max(y + 8, 290) + i * 44));
  b.desk.monitorTex.tex.needsUpdate = true;
  (b.desk.lamp.material as THREE.MeshBasicMaterial).color.set(m.mood === 'working' || m.mood === 'talking' ? b.look.color : m.mood === 'thinking' ? '#55556a' : m.mood === 'error' ? '#F25F5C' : '#777777');
}

function drawBubble(b: Bot) {
  const { ctx } = b.bubbleTex;
  ctx.clearRect(0, 0, 640, 256);
  ctx.fillStyle = '#F4F1E8';
  ctx.strokeStyle = b.look.color;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(5, 5, 630, 246, 28);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#16161a';
  ctx.textBaseline = 'top';
  ctx.font = '600 40px system-ui, sans-serif';
  let y = 24;
  for (const line of wrap(ctx, b.bubbleText, 580, 5)) {
    ctx.fillText(line, 28, y);
    y += 46;
  }
  b.bubbleTex.tex.needsUpdate = true;
}

function drawSprite(b: Bot, now: number, index: number) {
  const mood: Mood = stateOf(b).mood;
  const t = reduceMotion ? 0 : Math.floor(now / FRAME_MS);
  const key = `${t}:${mood}`;
  if (key === b.drawn) return;
  b.drawn = key;
  const { ctx } = b.spriteTex;
  ctx.clearRect(0, 0, CANVAS, CANVAS);
  for (const [color, px] of renderFrame(b.look.character, b.look.color, frameSpec(mood, t, index + 1), b.look.variant)) {
    ctx.fillStyle = color;
    for (const [x, y] of px) ctx.fillRect(x, y, 1, 1);
  }
  b.spriteTex.tex.needsUpdate = true;
}

function addBot(id: string, desk: DeskParts) {
  const spriteTex = canvasTex(CANVAS, CANVAS);
  spriteTex.tex.magFilter = THREE.NearestFilter;
  spriteTex.tex.minFilter = THREE.NearestFilter;
  spriteTex.tex.generateMipmaps = false;
  const sprite = plane(1, 1, spriteTex.tex, true);
  sprite.position.copy(desk.sprite);
  scene.add(sprite);
  const bubbleTex = canvasTex(640, 256);
  const bubble = plane(0.9, 0.36, bubbleTex.tex, true);
  bubble.position.set(desk.sprite.x, 1.85, desk.sprite.z + 0.05);
  bubble.visible = false;
  scene.add(bubble);
  const b: Bot = { id, name: id, look: lookFor(id), desk, sprite, spriteTex, bubble, bubbleTex, client: null, work: null, thinking: false, talking: false, error: null, heard: '', bubbleText: '', bubbleUntil: 0, drawn: '', signKey: '' };
  bots.set(id, b);
  return b;
}

const keyOf = (b: Bot) => JSON.stringify([b.name, b.work?.map((w) => [w.id, w.status, w.title]), b.thinking, b.talking, b.error, b.heard, b.look.color]);
const monitorKeys = new Map<string, string>();
const camPos = new THREE.Vector3();
const camDir = new THREE.Vector3();

function facingBot(): string | null {
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  let best: { id: string; ang: number } | null = null;
  for (const b of bots.values()) {
    const to = b.sprite.position.clone().sub(camPos);
    if (to.length() > 3) continue;
    const ang = (to.angleTo(camDir) * 180) / Math.PI;
    if (ang <= 20 && (!best || ang < best.ang)) best = { id: b.id, ang };
  }
  return best?.id ?? null;
}

function currentTarget(): string | null {
  camera.getWorldPosition(camPos);
  return targetAt({ x: camPos.x, z: -camPos.z }, [...bots.keys()], aimed);
}

let aimedSince = 0;
function tick(now: number) {
  // the bot you look at for 250 ms becomes the target candidate (Design section 4)
  const f = facingBot();
  if (f !== aimed) {
    if (now - aimedSince > 250) {
      aimed = f;
      aimedSince = now;
    }
  } else aimedSince = now;
  const nowTarget = currentTarget();
  let i = 0;
  for (const b of bots.values()) {
    drawSprite(b, now, i++);
    const k = keyOf(b);
    if (monitorKeys.get(b.id) !== k) {
      monitorKeys.set(b.id, k);
      drawMonitor(b);
    }
    const sk = `${b.name}:${nowTarget === b.id}`;
    if (b.signKey !== sk) {
      b.signKey = sk;
      drawSign(b.desk.signTex, b.name, b.look.color, nowTarget === b.id);
    }
    const was = b.bubble.visible;
    b.bubble.visible = !!b.bubbleText && now < b.bubbleUntil;
    if (b.bubble.visible && !was) drawBubble(b);
    camera.getWorldPosition(camPos);
    for (const o of [b.sprite, b.bubble]) o.lookAt(camPos.x, o.position.y, camPos.z); // turns to you
  }
  if (toast.visible && now > toastUntil) toast.visible = false;
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  ambient.update({ x: camPos.x, z: -camPos.z }, camPos, camDir);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(tick);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---- moving: point at a pad and pull the trigger (or click it on a flat screen)
function teleportTo(pad: Pad) {
  const p = world(pad.x, pad.z);
  rig.position.set(p.x, 0, p.z);
  if (!renderer.xr.isPresenting) {
    yaw = yawToward(pad.face);
    pitch = 0;
    camera.rotation.set(0, 0, 0);
    rig.rotation.set(0, yaw, 0);
  } // in the headset the head keeps its own heading: no forced turns
  placePanel();
  aimed = null; // a new place, a new target: don't carry over what you faced at the last pad
  aimedSince = performance.now();
  const t = currentTarget();
  say(t ? `At ${pad.label}. Hold the trigger to talk to ${bots.get(t)?.name ?? t}.` : `At ${pad.label}.`);
}
const ray = new THREE.Raycaster();
function padHit(): Pad | null {
  const h = ray.intersectObjects(office.padMeshes.map((p) => p.hit), false)[0];
  return office.padMeshes.find((p) => p.hit === h?.object)?.pad ?? null;
}
// flat view: drag to look, click a ring to go there
let drag: { x: number; y: number; moved: boolean } | null = null;
let yaw = 0;
let pitch = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (renderer.xr.isPresenting) return;
  drag = { x: e.clientX, y: e.clientY, moved: false };
});
addEventListener('pointermove', (e) => {
  if (!drag || renderer.xr.isPresenting) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
  drag.x = e.clientX;
  drag.y = e.clientY;
  yaw -= dx * 0.004;
  pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * 0.004));
  camera.rotation.set(pitch, 0, 0);
  rig.rotation.y = yaw;
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (renderer.xr.isPresenting || !drag) return;
  const clicked = !drag.moved;
  drag = null;
  if (!clicked) return;
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  const button = panelUnderRay();
  if (button) return pressPanel(button);
  const p = padHit();
  if (p) teleportTo(p);
});

let talkingController: THREE.Object3D | null = null;
for (const i of [0, 1]) {
  const c = renderer.xr.getController(i);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -4)]), new THREE.LineBasicMaterial({ color: '#ffffff' }));
  c.add(line);
  rig.add(c);
  c.addEventListener('selectstart', () => {
    const m = new THREE.Matrix4().extractRotation(c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(c.matrixWorld);
    ray.ray.direction.set(0, 0, -1).applyMatrix4(m);
    ambient.start(); // the trigger is a gesture
    const button = panelUnderRay();
    if (button) return pressPanel(button);
    const p = padHit();
    if (p) return teleportTo(p);
    talkingController = c;
    void startTalk();
  });
  c.addEventListener('selectend', () => {
    if (talkingController === c) {
      talkingController = null;
      void stopTalk();
    }
  });
}

// ---- talking: mic -> /api/audio/transcribe -> chat with the bot -> /api/audio/speak -> bubble for ~8 s
let stream: MediaStream | null = null;
let rec: MediaRecorder | null = null;
let chunks: Blob[] = [];
let recording = false;
let busy = false;
let voice: HTMLAudioElement | null = null;

async function ensureMic() {
  if (stream?.active) return stream;
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  return stream;
}
const toDataUrl = (blob: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
const apiJson = async (path: string, body: unknown) => {
  const res = await manager!.api(path, 'POST', body);
  const text = await res.text();
  if (!res.ok) throw new Error(`${path.split('?')[0]} HTTP ${res.status}: ${text.slice(0, 160)}`);
  return JSON.parse(text) as Record<string, unknown>;
};

// True from the trigger press until its release. The mic can take a moment to open (first press, or a stream that
// went inactive), and the release may come first: without this, recording started after the release and never
// stopped, so every later press was ignored ("talking does not work").
let held = false;

async function startTalk() {
  if (held || recording || busy || !manager || bots.size === 0) return;
  held = true;
  target = currentTarget();
  try {
    const s = await ensureMic();
    if (!held) return; // let go before the mic was ready
    voice?.pause();
    for (const b of bots.values()) {
      b.talking = false;
      b.heard = '';
    }
    chunks = [];
    rec = new MediaRecorder(s, MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? { mimeType: 'audio/webm;codecs=opus' } : undefined);
    rec.ondataavailable = (e: BlobEvent) => e.data.size && chunks.push(e.data);
    rec.start();
    recording = true;
    ambient.duck('talk', true);
    talkBtn.classList.add('on');
    say(target ? `Listening to ${bots.get(target)?.name}… release to send.` : 'Listening… say a bot’s name first, or face a bot.');
  } catch (e) {
    held = false;
    recording = false;
    ambient.duck('talk', false);
    talkBtn.classList.remove('on');
    say(`Mic: ${e instanceof Error ? e.message : e}`, true);
  }
}

async function stopTalk() {
  const wasHeld = held;
  held = false;
  if (!recording || !rec) {
    if (wasHeld && !busy) say('Too short. Hold the trigger while you talk.');
    return;
  }
  recording = false;
  ambient.duck('talk', false);
  talkBtn.classList.remove('on');
  const r = rec;
  const done = new Promise<void>((ok) => (r.onstop = () => ok()));
  r.stop();
  await done;
  busy = true;
  let who: Bot | null = null;
  try {
    const mime = (r.mimeType || 'audio/webm').split(';')[0];
    const blob = new Blob(chunks, { type: mime });
    if (blob.size < 2000) return say('Too short. Hold the trigger while you talk.');
    say('Hearing you…');
    const profile = target ?? [...bots.keys()][0];
    const heard = await apiJson(`/api/audio/transcribe?profile=${encodeURIComponent(profile)}`, { data_url: await toDataUrl(blob), mime_type: mime });
    const text = typeof heard.transcript === 'string' ? heard.transcript.trim() : '';
    if (!text) return say('Heard nothing. Try again.');
    const names: Record<string, string> = {};
    for (const b of bots.values()) names[b.name] = b.id;
    const named = routeByName(text, names);
    const id = named ?? target;
    who = id ? (bots.get(id) ?? null) : null;
    if (!who || !who.client) return say('Face a bot, or say a name.');
    who.heard = text;
    who.thinking = true;
    say(named && named !== target ? `Sent to ${who.name}: ${text}` : `You: ${text}`);
    let streamed = '';
    let final = '';
    await who.client.chat(chatSessionId(who.id), text, (ev) => {
      if (ev.type === 'delta') streamed += ev.text;
      else if (ev.type === 'completed') final = ev.content;
      else if (ev.type === 'error') throw new Error(ev.message);
    });
    who.thinking = false;
    const reply = (final || streamed).trim();
    if (!reply) return say('No reply.');
    await speakAndShow(who, reply);
  } catch (e) {
    if (who) {
      who.thinking = false;
      who.talking = false;
    }
    say(e instanceof Error ? e.message : String(e), true);
  } finally {
    busy = false;
  }
}

function showBubble(b: Bot, text: string, ms: number) {
  b.bubbleText = bubbleText(text);
  b.bubbleUntil = performance.now() + ms;
  b.bubble.visible = false; // redraw on the next frame
}

async function speakAndShow(b: Bot, reply: string) {
  const spoken = reply.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ').slice(0, 600);
  showBubble(b, reply, 60_000); // held while the voice plays, then ~8 s
  try {
    const sp = await apiJson(`/api/audio/speak?profile=${encodeURIComponent(b.id)}`, { text: spoken });
    const url = typeof sp.data_url === 'string' && sp.data_url.startsWith('data:audio/') ? sp.data_url : null;
    if (!url) throw new Error('Hermes sent no audio.');
    voice = new Audio(url);
    b.talking = true;
    ambient.duck('voice', true);
    await new Promise<void>((ok, no) => {
      voice!.onended = () => ok();
      voice!.onerror = () => no(new Error('That audio could not be played.'));
      voice!.play().catch(no);
    });
  } catch (e) {
    say(`Voice: ${e instanceof Error ? e.message : e}`, true); // the text still shows
  }
  ambient.duck('voice', false);
  b.talking = false;
  showBubble(b, reply, BUBBLE_MS);
}

// flat fallback: hold the button or Space
talkBtn.addEventListener('pointerdown', () => void startTalk());
addEventListener('pointerup', () => void stopTalk());
addEventListener('keydown', (e) => e.code === 'Space' && !e.repeat && (e.preventDefault(), void startTalk()));
addEventListener('keyup', (e) => e.code === 'Space' && void stopTalk());

// ---- Enter VR
async function setupVr() {
  const xr = navigator.xr;
  if (!xr || !(await xr.isSessionSupported('immersive-vr').catch(() => false))) {
    enterBtn.textContent = 'VR not available (flat view)';
    return;
  }
  enterBtn.disabled = false;
  enterBtn.onclick = async () => {
    try {
      await ensureMic().catch(() => undefined); // ask for the mic now: a prompt can't show inside the headset view
      const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      await renderer.xr.setSession(session);
      placePanel();
      say('In VR. Point at a purple ring and pull the trigger to go there.');
    } catch (e) {
      say(`VR: ${e instanceof Error ? e.message : e}`, true);
    }
  };
}

// ---- go
async function endpoints(link: { admin?: string; chat?: string }) {
  // Served by the local relay: it supplies same-origin URLs, so no cross-origin request and no browser flag.
  try {
    const res = await fetch('/r/config.json');
    if (res.ok && (res.headers.get('content-type') ?? '').includes('json')) {
      const c = (await res.json()) as { admin: string; chat: string };
      return { admin: location.origin + c.admin, chat: location.origin + c.chat };
    }
  } catch {
    // not behind the relay
  }
  if (link.admin && link.chat) return { admin: link.admin, chat: link.chat };
  throw new Error('This page needs the local relay (scripts/vr-frame.sh) or a link with admin and chat.');
}

async function connectBot(b: Bot, m: HermesManager) {
  // Hermes limits how fast a bot's key can be read ("Too many reveal requests"): go one bot at a time and wait it out.
  for (let attempt = 0; ; attempt++) {
    try {
      return await connectBotOnce(b, m);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (attempt < 5 && /too many/i.test(msg)) {
        b.error = 'Waiting for Hermes to let me in…';
        await new Promise((ok) => setTimeout(ok, 10_000));
        continue;
      }
      b.error = msg.slice(0, 80);
      return;
    }
  }
}

async function connectBotOnce(b: Bot, m: HermesManager) {
  {
    const conn = await m.connectExisting(b.id, () => {
      throw new Error(`${b.id} has no key on Hermes.`); // read-only: never create a key from here
    });
    b.client = new HermesClient(conn, fetchLike);
    await b.client.ensureSession(chatSessionId(b.id));
    const meta = await m.getMeta(b.id).catch(() => ({}) as { look?: Look; name?: string });
    b.look = lookFor(b.id, meta.look);
    if (meta.name) b.name = meta.name;
    const client = b.client;
    const list = new WorkList(b.id, { sessions: () => client.sessionRows(), messages: (id) => client.rawMessages(id), now: () => Date.now() });
    const poll = async () => {
      try {
        b.work = await list.load();
        b.error = null;
      } catch (e) {
        b.error = e instanceof Error ? e.message.slice(0, 80) : 'Work failed';
      }
    };
    await poll();
    setInterval(poll, 6000 + Math.floor(Math.random() * 1500));
  }
}

async function boot() {
  void setupVr();
  const link = await loadLink();
  if (!link) return say('Not signed in. Open the link from scripts/vr-frame.sh (docs/VR-SPIKE.md).', true);
  try {
    say('Signing in…');
    const ep = await endpoints(link);
    manager = new HermesManager({ adminUrl: ep.admin, chatUrl: ep.chat, refreshToken: link.rt }, fetchLike, (rt) => localStorage.setItem(STORE, JSON.stringify({ ...link, rt })));
    const names = (await manager.listProfiles()).map((p) => p.name);
    for (const d of seated(names)) addBot(d.bot, office.desks.get(d.bot)!);
    const m = manager;
    // one at a time, so the page is usable (and bots appear working) as each one connects
    talkBtn.disabled = false;
    for (const b of bots.values()) {
      say(`Connecting ${b.id}…`);
      await connectBot(b, m);
    }
    talkBtn.disabled = bots.size === 0;
    const extra = unseated(names);
    say(`${bots.size} bots at their desks${extra.length ? ` (no desk yet: ${extra.join(', ')})` : ''}. Enter VR, or drag to look and click a ring to move.`);
  } catch (e) {
    say(e instanceof Error ? e.message : String(e), true);
  }
}
void boot();

(window as unknown as { __vr: unknown }).__vr = {
  bots,
  ambient,
  desks: DESKS,
  pads: PADS,
  rig,
  camera,
  teleportTo: (id: string) => teleportTo(PADS.find((p) => p.id === id)!),
  target: () => currentTarget(),
  speak: (id: string, t: string) => speakAndShow(bots.get(id)!, t),
  look: (yawRad: number, pitchRad = 0) => {
    yaw = yawRad;
    pitch = pitchRad;
    camera.rotation.set(pitch, 0, 0);
    rig.rotation.y = yaw;
  },
};
