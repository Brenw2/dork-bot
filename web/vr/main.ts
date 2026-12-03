// Dork Bot VR office: feasibility spike. One desk, the real "assistant" bot as a pixel sprite, a monitor
// with its Work status, push-to-talk through Hermes (whisper in, piper out). Read docs/VR-SPIKE.md.
// Reuses the app's client code: HermesManager (sign-in, bot key), HermesClient (chat), WorkList, sprites.
import * as THREE from 'three';
import { HermesClient, chatSessionId, type FetchLike } from '@/lib/hermes';
import { HermesManager } from '@/lib/manager';
import { BOT_COLORS, CANVAS, FRAME_MS, characterFor, frameSpec, renderFrame, type Look, type Mood } from '@/lib/sprites';
import { WorkList, type WorkItem } from '@/lib/work';
import { BUBBLE_MS, bubbleText, monitorState, parseHash } from './session';

const BOT = 'assistant';
const STORE = 'dorkbot.vr';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $('status');
const enterBtn = $<HTMLButtonElement>('enter');
const talkBtn = $<HTMLButtonElement>('talk');
const say = (s: string, bad = false) => {
  statusEl.textContent = s;
  statusEl.style.color = bad ? '#F25F5C' : '';
};

// ---- sign-in: the app's own tokens, from the link's #fragment (never sent to a server), kept on this device only
const fetchLike: FetchLike = (url, init) => fetch(url, init);
function loadLink() {
  const fromHash = parseHash(location.hash);
  if (fromHash) {
    localStorage.setItem(STORE, JSON.stringify(fromHash));
    history.replaceState(null, '', location.pathname + location.search);
    return fromHash;
  }
  try {
    return parseHash(`#${new URLSearchParams(JSON.parse(localStorage.getItem(STORE) ?? 'null') ?? {}).toString()}`);
  } catch {
    return null;
  }
}

// ---- state shared by the scene and the talk flow
const st = { work: null as WorkItem[] | null, thinking: false, talking: false, error: null as string | null, heard: '', bubble: '', bubbleUntil: 0 };
let look: Look = { character: characterFor(BOT), variant: 0, color: BOT_COLORS[5] };
let botName = BOT;
let manager: HermesManager | null = null;
let client: HermesClient | null = null;

// ---- scene (metres; the desk is where Design's office puts a front-row desk, 0.74 m high)
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#2b2b30');
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 50);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);
camera.position.y = 1.6;
const basic = (c: string | number) => new THREE.MeshBasicMaterial({ color: c });
const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic(c));
  m.position.set(x, y, z);
  scene.add(m);
  return m;
};
const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), basic('#CFC7B4'));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
box(16, 3, 0.1, '#6a6a72', 0, 1.5, -6); // back wall
const DESK = { x: 0, z: -3 };
box(1.8, 0.05, 0.8, '#8a6a4a', DESK.x, 0.715, DESK.z); // desk top
box(0.06, 0.69, 0.7, '#6d5239', DESK.x - 0.85, 0.345, DESK.z);
box(0.06, 0.69, 0.7, '#6d5239', DESK.x + 0.85, 0.345, DESK.z);
box(0.45, 0.02, 0.15, '#333', DESK.x - 0.35, 0.75, DESK.z + 0.25); // keyboard
box(0.08, 0.08, 0.08, '#d8d8d8', DESK.x + 0.6, 0.78, DESK.z + 0.2); // mug

function canvasTex(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx: canvas.getContext('2d')!, tex };
}
const plane = (w: number, h: number, tex: THREE.Texture, transparent = false) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent }));

// monitor: 0.8 x 0.5 m, text 2.0 degrees (48 px = 6 cm) at the pad (1.69 m)
const mon = canvasTex(640, 400);
const monitor = plane(0.8, 0.5, mon.tex);
monitor.position.set(DESK.x - 0.35, 1.04, DESK.z - 0.05);
scene.add(monitor);
box(0.06, 0.28, 0.06, '#222', DESK.x - 0.35, 0.88, DESK.z - 0.1);

// the bot: a real sprite (its saved look), 1.0 m tall, behind the desk, turned to you
const spr = canvasTex(CANVAS, CANVAS);
spr.tex.magFilter = THREE.NearestFilter;
spr.tex.minFilter = THREE.NearestFilter;
spr.tex.generateMipmaps = false;
const sprite = plane(1, 1, spr.tex, true);
sprite.position.set(DESK.x + 0.45, 1.05, DESK.z - 0.6);
scene.add(sprite);

// speech bubble over the sprite: 2.0 degree text from the pad
const bub = canvasTex(640, 256);
const bubble = plane(0.9, 0.36, bub.tex, true);
bubble.position.set(DESK.x + 0.45, 1.85, DESK.z - 0.55);
bubble.visible = false;
scene.add(bubble);

// teleport pads: one at the entrance, one 1.4 m in front of the desk's front edge (Design, section 3)
const pads: THREE.Mesh[] = [];
const pad = (x: number, z: number) => {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.38, 32), new THREE.MeshBasicMaterial({ color: '#8B7CF6', side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.02, z);
  const hit = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  m.add(hit);
  scene.add(m);
  pads.push(hit);
  return m;
};
const deskPad = pad(DESK.x - 0.35, DESK.z + 0.4 + 1.4);
const doorPad = pad(0, 3);
rig.position.set(0, 0, 3.4); // you start at the entrance

function drawMonitor() {
  const { ctx } = mon;
  const m = monitorState(st.work, { thinking: st.thinking, talking: st.talking, error: st.error });
  ctx.fillStyle = '#0F1012';
  ctx.fillRect(0, 0, 640, 400);
  ctx.textBaseline = 'top';
  ctx.fillStyle = look.color;
  ctx.font = '600 38px system-ui, sans-serif';
  ctx.fillText(`${botName}  ·  ${m.pill}`, 24, 20);
  ctx.fillStyle = '#E8E8EC';
  ctx.font = '600 48px system-ui, sans-serif';
  let y = 80;
  for (const line of wrap(ctx, m.title, 592, 3)) {
    ctx.fillText(line, 24, y);
    y += 56;
  }
  ctx.fillStyle = '#9A9AA6';
  ctx.font = '38px system-ui, sans-serif';
  const tail = st.heard ? `You: ${st.heard}` : m.detail;
  wrap(ctx, tail, 592, 2).forEach((line, i) => ctx.fillText(line, 24, Math.max(y + 8, 290) + i * 44));
  mon.tex.needsUpdate = true;
}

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

function drawBubble() {
  const { ctx } = bub;
  ctx.clearRect(0, 0, 640, 256);
  ctx.fillStyle = '#F4F1E8';
  ctx.strokeStyle = look.color;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(5, 5, 630, 246, 28);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#16161a';
  ctx.textBaseline = 'top';
  ctx.font = '600 40px system-ui, sans-serif';
  let y = 24;
  for (const line of wrap(ctx, st.bubble, 580, 5)) {
    ctx.fillText(line, 28, y);
    y += 46;
  }
  bub.tex.needsUpdate = true;
}

let lastFrame = -1;
function drawSprite(now: number) {
  const mood: Mood = monitorState(st.work, { thinking: st.thinking, talking: st.talking, error: st.error }).mood;
  const t = Math.floor(now / FRAME_MS);
  if (t === lastFrame) return;
  lastFrame = t;
  const { ctx } = spr;
  ctx.clearRect(0, 0, CANVAS, CANVAS);
  for (const [color, px] of renderFrame(look.character, look.color, frameSpec(mood, t, 3), look.variant)) {
    ctx.fillStyle = color;
    for (const [x, y] of px) ctx.fillRect(x, y, 1, 1);
  }
  spr.tex.needsUpdate = true;
}

let monitorKey = '';
function tick(now: number) {
  drawSprite(now);
  const key = JSON.stringify([st.work?.map((w) => [w.id, w.status]), st.thinking, st.talking, st.error, st.heard]);
  if (key !== monitorKey) {
    monitorKey = key;
    drawMonitor();
  }
  const up = bubble.visible;
  bubble.visible = !!st.bubble && now < st.bubbleUntil;
  if (bubble.visible && !up) drawBubble();
  const cam = new THREE.Vector3();
  camera.getWorldPosition(cam);
  for (const o of [sprite, bubble]) o.lookAt(cam.x, o.position.y, cam.z); // turns to you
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
function teleportTo(p: THREE.Mesh) {
  rig.position.set(p.position.x, 0, p.position.z + (p === doorPad ? 0.4 : 0));
  rig.rotation.set(0, 0, 0);
  say(p === deskPad ? 'At the assistant’s desk. Hold the trigger to talk.' : 'At the entrance.');
}
const ray = new THREE.Raycaster();
function padHit(): THREE.Mesh | null {
  const h = ray.intersectObjects(pads, false)[0];
  return (h?.object.parent as THREE.Mesh | undefined) ?? null;
}
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (renderer.xr.isPresenting) return;
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  const p = padHit();
  if (p) teleportTo(p);
});
let talkingController: THREE.Object3D | null = null;
for (const i of [0, 1]) {
  const c = renderer.xr.getController(i);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -3)]), new THREE.LineBasicMaterial({ color: '#ffffff' }));
  c.add(line);
  rig.add(c);
  c.addEventListener('selectstart', () => {
    const m = new THREE.Matrix4().extractRotation(c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(c.matrixWorld);
    ray.ray.direction.set(0, 0, -1).applyMatrix4(m);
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

// ---- talking: mic -> /api/audio/transcribe -> chat -> /api/audio/speak -> bubble for ~8 s
let stream: MediaStream | null = null;
let rec: MediaRecorder | null = null;
let chunks: Blob[] = [];
let recording = false;
let busy = false;
let voice: HTMLAudioElement | null = null;
let hideTimer = 0;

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

async function startTalk() {
  if (recording || busy || !client) return;
  try {
    const s = await ensureMic();
    window.clearTimeout(hideTimer);
    voice?.pause();
    st.talking = false;
    st.bubble = '';
    st.heard = '';
    chunks = [];
    rec = new MediaRecorder(s, MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? { mimeType: 'audio/webm;codecs=opus' } : undefined);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.start();
    recording = true;
    talkBtn.classList.add('on');
    say('Listening… release to send.');
  } catch (e) {
    say(`Mic: ${e instanceof Error ? e.message : e}`, true);
  }
}

async function stopTalk() {
  if (!recording || !rec) return;
  recording = false;
  talkBtn.classList.remove('on');
  const r = rec;
  const done = new Promise<void>((ok) => (r.onstop = () => ok()));
  r.stop();
  await done;
  busy = true;
  try {
    const mime = (r.mimeType || 'audio/webm').split(';')[0];
    const blob = new Blob(chunks, { type: mime });
    if (blob.size < 2000) return say('Too short. Hold the trigger while you talk.');
    say('Hearing you…');
    const heard = await apiJson(`/api/audio/transcribe?profile=${BOT}`, { data_url: await toDataUrl(blob), mime_type: mime });
    const text = typeof heard.transcript === 'string' ? heard.transcript.trim() : '';
    if (!text) return say('Heard nothing. Try again.');
    st.heard = text;
    st.thinking = true;
    say(`You: ${text}`);
    let streamed = '';
    let final = '';
    await client!.chat(chatSessionId(BOT), text, (ev) => {
      if (ev.type === 'delta') streamed += ev.text;
      else if (ev.type === 'completed') final = ev.content;
      else if (ev.type === 'error') throw new Error(ev.message);
    });
    st.thinking = false;
    const reply = (final || streamed).trim();
    if (!reply) return say('No reply.');
    await speakAndShow(reply);
  } catch (e) {
    st.thinking = false;
    st.talking = false;
    say(e instanceof Error ? e.message : String(e), true);
  } finally {
    busy = false;
  }
}

function showBubble(text: string, ms: number) {
  st.bubble = bubbleText(text);
  st.bubbleUntil = performance.now() + ms;
}

async function speakAndShow(reply: string) {
  const spoken = reply.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ').slice(0, 600);
  showBubble(reply, 60_000); // held while the voice plays, then ~8 s
  try {
    const sp = await apiJson(`/api/audio/speak?profile=${BOT}`, { text: spoken });
    const url = typeof sp.data_url === 'string' && sp.data_url.startsWith('data:audio/') ? sp.data_url : null;
    if (!url) throw new Error('Hermes sent no audio.');
    voice = new Audio(url);
    st.talking = true;
    await new Promise<void>((ok, no) => {
      voice!.onended = () => ok();
      voice!.onerror = () => no(new Error('That audio could not be played.'));
      voice!.play().catch(no);
    });
  } catch (e) {
    say(`Voice: ${e instanceof Error ? e.message : e}`, true); // the text still shows
  }
  st.talking = false;
  showBubble(reply, BUBBLE_MS);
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
      say('In VR. Point at a purple ring and pull the trigger to go there.');
    } catch (e) {
      say(`VR: ${e instanceof Error ? e.message : e}`, true);
    }
  };
}

// ---- go
async function boot() {
  drawMonitor();
  void setupVr();
  const link = loadLink();
  if (!link) return say('Not signed in. Open the link from scripts/vr-link.sh (see docs/VR-SPIKE.md).', true);
  try {
    say('Signing in…');
    manager = new HermesManager({ adminUrl: link.admin, chatUrl: link.chat, refreshToken: link.rt }, fetchLike, (rt) =>
      localStorage.setItem(STORE, JSON.stringify({ ...link, rt })),
    );
    const conn = await manager.connectExisting(BOT, () => {
      throw new Error(`${BOT} has no key on Hermes.`); // read-only: never create a key from here
    });
    client = new HermesClient(conn, fetchLike);
    await client.ensureSession(chatSessionId(BOT));
    const meta = await manager.getMeta(BOT).catch(() => ({}) as { look?: Look; name?: string });
    if (meta.look) look = meta.look;
    if (meta.name) botName = meta.name;
    const list = new WorkList(BOT, { sessions: () => client!.sessionRows(), messages: (id) => client!.rawMessages(id), now: () => Date.now() });
    const poll = async () => {
      try {
        st.work = await list.load();
        st.error = null;
      } catch (e) {
        st.error = e instanceof Error ? e.message.slice(0, 80) : 'Work failed';
      }
    };
    await poll();
    setInterval(poll, 5000);
    talkBtn.disabled = false;
    say('Ready. Enter VR, or look around here: click a purple ring to move.');
  } catch (e) {
    st.error = 'Can’t sign in';
    say(e instanceof Error ? e.message : String(e), true);
  }
}
void boot();
(window as unknown as { __vr: unknown }).__vr = { st, teleportTo: (d: boolean) => teleportTo(d ? deskPad : doorPad), speak: (t: string) => speakAndShow(t) };
