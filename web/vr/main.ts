// Dork Bot VR office (issue #91, builds on the spike, #85/#90). The paper-company branch office from Design's
// LOCKED comps: open plan, glass manager office, glass conference room, break room, warehouse; all seven
// real bots seated at their desks as their own pixel sprites, each monitor showing the bot's live Work line.
// Talk to a bot: stand at its desk (or face it), hold the trigger (or Space), speak, let go.
// Served and relayed by web/vr/relay.mjs (docs/VR-SPIKE.md): same origin as the page, no browser flags.
// Reuses the app's client code: HermesManager, HermesClient, WorkList, sprites.
import * as THREE from 'three';
import { HermesClient, chatSessionId, type FetchLike } from '@/lib/hermes';
import { HermesManager } from '@/lib/manager';
import { BOT_COLORS, characterFor, looksOf, type Look } from '@/lib/sprites';
import { WorkList, type WorkItem } from '@/lib/work';
import { BUBBLE_MS, bubbleText, monitorState, parseHash } from './session';
import { DESKS, PADS, START, routeByName, seated, targetAt, unseated, world, yawToward, type Pad } from './layout';
import { PANEL, PANEL_BUTTONS, PANEL_METRES, PANEL_STORE, TAB, TAB_METRES, createAmbient, panelHit, parsePanelOpen, stepVolume, type PanelButton } from './ambient';
import { KeyedChain, SpeechQueue, failureLine, isRateLimit, sendWithRepair, usableSession, type PlayCtl } from './talk';
import { buildOffice, canvasTex, drawSign, plane, type CanvasTex, type DeskParts } from './office';
import { applyPose, buildBot3D, poseFor, type Bot3D } from './bot';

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
  /** The bot's 3D character, seated at its desk (bot.ts): one baked skinned mesh, rebuilt when its saved look changes. */
  body: Bot3D;
  bubble: THREE.Mesh;
  bubbleTex: CanvasTex;
  client: HermesClient | null;
  /** The chat this office talks in: the app's own, or the office's when Hermes deleted the app's (web/vr/talk.ts). */
  session: { id: string; base: string };
  /** Settles when this bot's connection attempt (with its waits) is over, so a talk can wait for it instead of failing. */
  ready: Promise<void>;
  markReady: () => void;
  /** Sends waiting on, or running for, this bot: its own "working" state, independent of every other bot. */
  sends: number;
  work: WorkItem[] | null;
  thinking: boolean;
  talking: boolean;
  error: string | null;
  heard: string;
  bubbleText: string;
  bubbleUntil: number;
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
const soundPanel = plane(PANEL_METRES.w, PANEL_METRES.h, panelTex.tex, true); // 0.9 m wide: controls 0.2 m tall, about 10 degrees at 1.1 m
scene.add(soundPanel);
const tabTex = canvasTex(TAB.w, TAB.h);
const soundTab = plane(TAB_METRES.w, TAB_METRES.h, tabTex.tex, true); // what is left when the panel is closed: a small "Sound" tab that reopens it
scene.add(soundTab);
const panelBtn = $<HTMLButtonElement>('panel');
let panelOpen = parsePanelOpen(localStorage.getItem(PANEL_STORE));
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
  ctx.textAlign = 'left';
  ctx.fillStyle = '#16161a';
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.fillText('Office sound', 28, 54);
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
  btn('close', '', '#d6d2c6', '#16161a');
  // the close mark: a cross, drawn as lines (the font may not have the glyph)
  const c = PANEL_BUTTONS.close;
  ctx.strokeStyle = '#16161a';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c.x + c.w / 2 - 20, c.y + c.h / 2 - 20);
  ctx.lineTo(c.x + c.w / 2 + 20, c.y + c.h / 2 + 20);
  ctx.moveTo(c.x + c.w / 2 + 20, c.y + c.h / 2 - 20);
  ctx.lineTo(c.x + c.w / 2 - 20, c.y + c.h / 2 + 20);
  ctx.stroke();
  ctx.fillStyle = '#16161a';
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.fillText(`${Math.round(p.volume * 100)}%`, 534, 200);
  panelTex.tex.needsUpdate = true;
}
function drawTab() {
  const { ctx } = tabTex;
  ctx.clearRect(0, 0, TAB.w, TAB.h);
  ctx.fillStyle = '#F4F1E8';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(4, 4, TAB.w - 8, TAB.h - 8, 28);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#16161a';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.fillText('Sound', TAB.w / 2, TAB.h / 2 + 3);
  tabTex.tex.needsUpdate = true;
}
function showPanel(open: boolean) {
  panelOpen = open;
  localStorage.setItem(PANEL_STORE, open ? 'open' : 'closed');
  soundPanel.visible = open;
  soundTab.visible = !open;
  panelBtn.textContent = open ? 'Close sound panel' : 'Sound panel';
  panelBtn.setAttribute('aria-pressed', String(open));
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
drawTab();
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
  for (const o of [soundPanel, soundTab]) {
    o.position.set(head.x + dir.x * 1.1 + right.x * 0.55, head.y - 0.7, head.z + dir.z * 1.1 + right.z * 0.55);
    o.lookAt(head.x, head.y, head.z); // tilted back toward your eyes
  }
}
placePanel();
showPanel(panelOpen);
function pressPanel(k: PanelButton | 'open') {
  ambient.start();
  if (k === 'close') return showPanel(false);
  if (k === 'open') return showPanel(true);
  const p = ambient.prefs();
  if (k === 'toggle') ambient.setOn(!p.on);
  else ambient.setVolume(stepVolume(p.volume, k === 'up' ? 1 : -1));
}
/** A ray (already set on `ray`) against the panel (or the reopen tab when it is closed); returns what is under it. A hidden mesh is skipped by hand: the raycaster does not look at `visible`. */
function panelUnderRay(): PanelButton | 'open' | null {
  if (!panelOpen) return ray.intersectObject(soundTab, false)[0] ? 'open' : null;
  const h = ray.intersectObject(soundPanel, false)[0];
  if (!h?.uv) return null;
  return panelHit(h.uv.x * PANEL.w, (1 - h.uv.y) * PANEL.h);
}
soundBtn.addEventListener('click', () => pressPanel('toggle'));
panelBtn.addEventListener('click', () => showPanel(!panelOpen));
addEventListener('keydown', (e) => e.code === 'KeyP' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && showPanel(!panelOpen));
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

/** Put a (new) 3D character at the bot's seat. Called at load and again when the bot's saved look changes. */
function seatBody(b: { look: Look; desk: DeskParts; body?: Bot3D }): Bot3D {
  b.body?.root.removeFromParent();
  b.body?.dispose();
  const body = buildBot3D(b.look);
  const s = b.desk.seat;
  body.root.position.set(s.x, 0, s.z);
  body.root.rotation.y = s.yaw;
  applyPose(body, 'resting', 0);
  scene.add(body.root);
  return body;
}

const tmpBot = new THREE.Vector3();
/** One frame of every bot's pose (SPEC section 3 clips). Reduce Motion holds frame 0 of the state's clip and never swivels. */
function poseBots(now: number, dt: number) {
  const blend = reduceMotion ? 1 : 1 - Math.exp(-12 * dt);
  camera.getWorldPosition(camPos);
  for (const b of bots.values()) {
    const mood = stateOf(b).mood;
    const name = poseFor(mood);
    const t = reduceMotion ? 0 : now / 1000 + b.body.root.position.x * 0.37; // out of step with each other
    let toward: number | undefined;
    if (name === 'talking' && !reduceMotion) {
      // the viewer's bearing in the bot's own frame: + is the bot's left (rotation about +y turns +z toward +x)
      tmpBot.copy(camPos);
      b.body.root.worldToLocal(tmpBot);
      toward = Math.atan2(tmpBot.x, tmpBot.z);
    }
    applyPose(b.body, name, t, { blend, toward });
  }
}

function addBot(id: string, desk: DeskParts) {
  const bubbleTex = canvasTex(640, 256);
  const bubble = plane(0.9, 0.36, bubbleTex.tex, true);
  bubble.position.set(desk.seat.x, 1.85, desk.seat.z);
  bubble.visible = false;
  scene.add(bubble);
  let markReady = () => {};
  const ready = new Promise<void>((ok) => (markReady = ok));
  const look = lookFor(id);
  const b: Bot = { id, name: id, look, desk, body: seatBody({ look, desk }), bubble, bubbleTex, client: null, session: { id: chatSessionId(id), base: chatSessionId(id) }, ready, markReady, sends: 0, work: null, thinking: false, talking: false, error: null, heard: '', bubbleText: '', bubbleUntil: 0, signKey: '' };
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
    const to = tmpBot.copy(b.body.root.position).setY(0.9).sub(camPos);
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
let lastFrame = 0;
function tick(now: number) {
  const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 0.016;
  lastFrame = now;
  poseBots(now, dt);
  // the bot you look at for 250 ms becomes the target candidate (Design section 4)
  const f = facingBot();
  if (f !== aimed) {
    if (now - aimedSince > 250) {
      aimed = f;
      aimedSince = now;
    }
  } else aimedSince = now;
  const nowTarget = currentTarget();
  for (const b of bots.values()) {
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
    b.bubble.lookAt(camPos.x, b.bubble.position.y, camPos.z); // the speech bubble turns to you; the bot itself is a real 3D body and does not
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
// No global "busy": every bot has its own state (Bot.sends / thinking / talking), a reply goes through its own
// per-bot chain (`sends`), and the voice has one queue (`speech`). A bot working on a reply never blocks the
// trigger or another bot (issue #105).
const sends = new KeyedChain();
const speech = new SpeechQueue();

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
  if (held || recording || !manager || bots.size === 0) return;
  held = true;
  target = currentTarget();
  try {
    const s = await ensureMic();
    if (!held) return; // let go before the mic was ready
    speech.hold(true); // a voice playing is cut off and nothing new starts while you talk (the mic would hear it)
    const mine: Blob[] = [];
    chunks = mine;
    rec = new MediaRecorder(s, MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? { mimeType: 'audio/webm;codecs=opus' } : undefined);
    rec.ondataavailable = (e: BlobEvent) => e.data.size && mine.push(e.data);
    rec.start();
    recording = true;
    ambient.duck('talk', true);
    talkBtn.classList.add('on');
    say(target ? `Listening to ${bots.get(target)?.name}… release to send.` : 'Listening… say a bot’s name first, or face a bot.');
  } catch (e) {
    held = false;
    recording = false;
    speech.hold(false);
    ambient.duck('talk', false);
    talkBtn.classList.remove('on');
    say(`Mic: ${e instanceof Error ? e.message : e}`, true);
  }
}

async function stopTalk() {
  const wasHeld = held;
  held = false;
  if (!recording || !rec) {
    if (wasHeld) say('Too short. Hold the trigger while you talk.');
    return;
  }
  recording = false;
  speech.hold(false);
  ambient.duck('talk', false);
  talkBtn.classList.remove('on');
  const r = rec;
  const mine = chunks; // this recording's own chunks: the next press starts a new array
  const at = target; // and its own target
  const done = new Promise<void>((ok) => (r.onstop = () => ok()));
  r.stop();
  await done;
  // From here the utterance runs on its own, so the next press can start right away (even for another bot).
  const mime = (r.mimeType || 'audio/webm').split(';')[0];
  void handleUtterance(new Blob(mine, { type: mime }), mime, at);
}

/** Hears one recording, picks the bot (a name you said, else the one you face) and sends it. Nothing here is shared with other utterances. */
async function handleUtterance(blob: Blob, mime: string, at: string | null) {
  try {
    if (blob.size < 2000) return say('Too short. Hold the trigger while you talk.');
    say('Hearing you…');
    const profile = at ?? [...bots.keys()][0];
    const heard = await apiJson(`/api/audio/transcribe?profile=${encodeURIComponent(profile)}`, { data_url: await toDataUrl(blob), mime_type: mime });
    const text = typeof heard.transcript === 'string' ? heard.transcript.trim() : '';
    if (!text) return say('Heard nothing. Try again.');
    const names: Record<string, string> = {};
    for (const b of bots.values()) names[b.name] = b.id;
    const named = routeByName(text, names);
    const id = named ?? at;
    const who = id ? (bots.get(id) ?? null) : null;
    if (!who) return say('Face a bot, or say a name.');
    who.heard = text;
    say(named && named !== at ? `Sent to ${who.name}: ${text}` : `You: ${text}`);
    await sendTo(who, text);
  } catch (e) {
    say(e instanceof Error ? e.message : String(e), true);
  }
}

/** One message to one bot: waits only for that bot's own earlier sends. Any failure is shown on the bot and in the status line, never silent. */
function sendTo(b: Bot, text: string): Promise<void> {
  b.sends++;
  b.thinking = true;
  showBubble(b, b.client ? 'Working on it…' : 'Connecting…', 120_000); // the visible "working" mark on this bot
  return sends
    .run(b.id, async () => {
      try {
        if (!b.client) {
          await b.ready; // the first connection, with its waits for Hermes's rate limit
          if (!b.client && manager) await connectBot(b, manager); // it failed: try again now, once
        }
        const client = b.client;
        if (!client) throw new Error(b.error ?? 'not connected');
        let streamed = '';
        let final = '';
        await sendWithRepair(client, b.session, (sid) => {
          streamed = '';
          final = '';
          return client.chat(sid, text, (ev) => {
            if (ev.type === 'delta') streamed += ev.text;
            else if (ev.type === 'completed') final = ev.content;
            else if (ev.type === 'error') throw new Error(ev.message);
          });
        });
        const reply = (final || streamed).trim();
        if (!reply) {
          showBubble(b, 'No reply.', BUBBLE_MS);
          return;
        }
        void speakAndShow(b, reply); // speaking has its own queue; this bot is free for its next send meanwhile
      } catch (e) {
        const why = failureLine(b.name, e);
        showBubble(b, `Couldn't send: ${why}`, 15_000);
        say(why, true);
      } finally {
        b.sends--;
        b.thinking = b.sends > 0;
      }
    })
    .catch(() => undefined);
}

function showBubble(b: Bot, text: string, ms: number) {
  b.bubbleText = bubbleText(text);
  b.bubbleUntil = performance.now() + ms;
  b.bubble.visible = false; // redraw on the next frame
}

/** Shows the reply at once (it keeps its bubble while it waits), then speaks it when it is its turn: one voice at a time. */
async function speakAndShow(b: Bot, reply: string) {
  const spoken = reply.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ').slice(0, 600);
  showBubble(b, reply, 120_000); // held while it waits and while the voice plays, then ~8 s
  try {
    const sp = await apiJson(`/api/audio/speak?profile=${encodeURIComponent(b.id)}`, { text: spoken }); // made while an earlier voice plays
    const url = typeof sp.data_url === 'string' && sp.data_url.startsWith('data:audio/') ? sp.data_url : null;
    if (!url) throw new Error('Hermes sent no audio.');
    await speech.enqueue((ctl) => playVoice(b, url, ctl));
  } catch (e) {
    say(`Voice: ${e instanceof Error ? e.message : e}`, true); // the text still shows
  }
  showBubble(b, reply, BUBBLE_MS);
}

function playVoice(b: Bot, url: string, ctl: PlayCtl): Promise<void> {
  const audio = new Audio(url);
  b.talking = true;
  ambient.duck('voice', true);
  return new Promise<void>((ok, no) => {
    ctl.onStop(() => {
      audio.pause();
      ok();
    });
    audio.onended = () => ok();
    audio.onerror = () => no(new Error('That audio could not be played.'));
    if (ctl.stopped) return ok();
    audio.play().catch(no);
  }).finally(() => {
    b.talking = false;
    ambient.duck('voice', false);
  });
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
  // Hermes limits how fast a bot's key can be read (HTTP 429 "Too many reveal requests"): go one bot at a time and wait it out.
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return await connectBotOnce(b, m);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (attempt < 8 && isRateLimit(e)) {
          b.error = 'Waiting for Hermes to let me in…';
          await new Promise((ok) => setTimeout(ok, 10_000));
          continue;
        }
        b.error = msg.slice(0, 80);
        return;
      }
    }
  } finally {
    b.markReady();
  }
}

async function connectBotOnce(b: Bot, m: HermesManager) {
  {
    const conn = await m.connectExisting(b.id, () => {
      throw new Error(`${b.id} has no key on Hermes.`); // read-only: never create a key from here
    });
    const client = new HermesClient(conn, fetchLike);
    // The app's chat, unless Hermes deleted it (then it can never be made again and every send 404s): then the office's own.
    b.session.id = await usableSession(client, b.session.base);
    b.client = client;
    const meta = await m.getMeta(b.id).catch(() => ({}) as { look?: Look; name?: string });
    const look = lookFor(b.id, meta.look);
    if (JSON.stringify(look) !== JSON.stringify(b.look)) {
      b.look = look;
      b.body = seatBody(b); // the saved character, look or colour is not the default one: rebuild the 3D body
    }
    if (meta.name) b.name = meta.name;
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
  /** Check scripts only (scripts/vr-bots-check.mjs): seat a bot at every desk with no sign-in, so the 3D bodies can be measured. */
  demo: () => {
    for (const d of DESKS) if (!bots.has(d.bot) && office.desks.has(d.bot)) addBot(d.bot, office.desks.get(d.bot)!);
    return [...bots.keys()];
  },
  ambient,
  /** Check scripts only: milliseconds the per-frame pose work (all bots) takes, averaged over n calls. */
  poseCostMs: (n = 300) => {
    const t0 = performance.now();
    for (let i = 0; i < n; i++) poseBots(t0 + i * 16, 0.016);
    return (performance.now() - t0) / n;
  },
  desks: DESKS,
  pads: PADS,
  office: { stats: office.stats },
  renderInfo: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures }),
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
