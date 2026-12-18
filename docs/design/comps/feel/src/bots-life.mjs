// "Bots with life" prototype (issue #111). Reuses the VR office rig (docs/design/vr-office-set/src/bot.mjs)
// so the app and the VR office are the same characters. This file is the proposed behaviour layer:
//   lively(bot, state, t, opts)  puts a bot in a state at time t (seconds), with idle life layered on top.
// It is preview code for Design's comps, not app code. The app version is a Rive state machine (SPEC section 10).
import * as THREE from 'three';
import { buildBot } from '../../../vr-office-set/src/bot.mjs';

export const STATES = ['idle', 'thinking', 'working', 'talking', 'done', 'needsYou', 'error', 'asleep'];
export const STATE_LABEL = { idle: 'Idle', thinking: 'Thinking', working: 'Working', talking: 'Talking', done: 'Done', needsYou: 'Needs you', error: 'Error', asleep: 'Asleep' };

const TAU = Math.PI * 2;
const sin = (t, period, amp, phase = 0) => Math.sin(((t + phase) / period) * TAU) * amp;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** 0 to 1 to 0 bump over [a, b]. */
const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI) ** 2);

// ---- fx sprites (canvas textures; in the app these are Rive layers) ----
const texCache = {};
function tex(kind) {
  if (texCache[kind]) return texCache[kind];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (kind === 'dot') { g.beginPath(); g.arc(64, 64, 34, 0, TAU); g.fill(); }
  if (kind === 'z') { g.font = '700 110px Inter, system-ui, sans-serif'; g.fillText('z', 64, 70); }
  if (kind === 'star') {
    g.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? 14 : 60, a = (i / 8) * TAU - Math.PI / 2; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
    g.closePath(); g.fill();
  }
  if (kind === 'puff') { const gr = g.createRadialGradient(64, 64, 6, 64, 64, 60); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  if (kind === 'bang') { g.font = '800 120px Inter, system-ui, sans-serif'; g.fillText('!', 64, 68); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache[kind] = t;
  return t;
}
function sprite(kind, color = '#ffffff') {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(kind), color, transparent: true, depthTest: false, depthWrite: false }));
  s.renderOrder = 10;
  s.visible = false;
  return s;
}

/** Build a bot plus its life state (eye refs, fx pool, keyboard). */
export function makeLively({ character, variant = 0, color = '#8B7CF6', seed = 1 }) {
  const bot = buildBot({ character, variant, color });
  const eyes = [];
  bot.userData.joints.head.traverse((o) => { if (/^eye[WP]/.test(o.name)) eyes.push({ o, base: o.position.clone(), isPupil: o.name.startsWith('eyeP') }); });
  const fx = new THREE.Group();
  const pool = { dots: [0, 1, 2].map(() => sprite('dot', '#E8EAED')), z: [0, 1, 2].map(() => sprite('z', '#B9C2FF')), stars: [0, 1, 2, 3, 4, 5, 6].map(() => sprite('star', '#E8EAED')), puff: [0, 1, 2, 3].map(() => sprite('puff', '#9aa0aa')), tool: [0, 1, 2].map(() => sprite('star', '#8B9BFF')), bang: sprite('bang', '#FF5A5A') };
  Object.values(pool).flat().forEach((s) => fx.add(s));
  bot.add(fx);
  // a small console the bot taps on while working (a prop, not part of the glTF)
  const kb = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.025, 0.2), new THREE.MeshStandardMaterial({ color: '#2a2e36', roughness: 0.6 }));
  const keys = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.14), new THREE.MeshStandardMaterial({ color: '#4a505c', roughness: 0.5 }));
  keys.position.y = 0.017;
  kb.add(slab, keys);
  kb.position.set(0, 0.62, 0.26);
  kb.rotation.x = -0.18;
  kb.visible = false;
  bot.add(kb);
  bot.userData.life = { eyes, pool, kb, seed, eyeX: 0, eyeY: 0, yaw: 0, pitch: 0, lookT: -99, lookFromX: 0 };
  return bot;
}

function hideFx(L) { Object.values(L.pool).flat().forEach((s) => (s.visible = false)); L.kb.visible = false; }
function put(s, x, y, z, size, opacity = 1) { s.visible = opacity > 0.01; s.position.set(x, y, z); s.scale.set(size, size, 1); s.material.opacity = opacity; }

/**
 * state: one of STATES. t: seconds. opts: { look: [x, y] in -1..1 (where the newest message is; x right, y up), reduce: true (hold frame 0, no wander) }.
 * Every state keeps the same idle life underneath: breathing, blinking and fidgets.
 */
export function lively(bot, state, t, opts = {}) {
  const L = bot.userData.life;
  const J = bot.userData.joints;
  const seed = L.seed;
  if (opts.reduce) t = 0;
  hideFx(L);
  J.alert.visible = false;

  // ---- base life ----
  const breath = sin(t, 3.4, 1, seed * 0.37);
  let rootY = 0.004 * breath;
  const torso = [0.012 * breath, 0, 0];
  const head = [0.02 * sin(t, 3.4, 1, 0.5 + seed), 0, 0];
  let headZ = 0;
  const shL = [0.03 * breath, 0, 0.14 + 0.02 * breath];
  const shR = [-0.03 * breath, 0, -0.14 - 0.02 * breath];
  const elL = [-0.12, 0, 0];
  const elR = [-0.12, 0, 0];
  let blinkMul = 1;
  let eyeX = 0, eyeY = 0;
  let mouthOpen = 1;
  let eyeScaleY = 1;
  let yaw = 0, pitch = 0;

  // blink: every 2.8 to 4.6 s, sometimes a double blink
  if (!opts.reduce && !opts.noBlink) {
    const per = 2.8 + hash(seed, 1) * 1.8;
    const ph = (t + hash(seed, 2) * per) % per;
    const blinkAt = (x) => (x > 0 && x < 0.15 ? Math.sin((x / 0.15) * Math.PI) : 0);
    blinkMul = 1 - 0.95 * Math.max(blinkAt(ph - 0.2), hash(seed, Math.floor((t + 5) / per)) > 0.7 ? blinkAt(ph - 0.42) : 0);
  }
  // fidgets: one slot every 4.5 s; about 60% of slots do something small
  if (!opts.reduce && state === 'idle') {
    const slot = Math.floor(t / 4.5), local = t - slot * 4.5, r = hash(seed * 3 + slot, 9), kind = Math.floor(hash(seed + slot, 4) * 4);
    if (r < 0.62) {
      const e = bump(local, 1.0, 2.4);
      if (kind === 0) { yaw += (hash(slot, seed) > 0.5 ? 1 : -1) * 0.5 * e; eyeX += 0.9 * (yaw > 0 ? 1 : -1) * e; } // glance aside
      if (kind === 1) { headZ += 0.22 * e; head[0] -= 0.05 * e; } // curious tilt
      if (kind === 2) { shL[0] -= 0.5 * e; shR[0] -= 0.5 * e; rootY += 0.012 * e; head[0] -= 0.06 * e; } // shoulder stretch / shrug up
      if (kind === 3) { shR[0] -= 1.5 * e; elR[0] -= 1.0 * e; headZ -= 0.1 * e; } // little wave to nobody
    }
  }
  // look toward the newest message (it arrives from `look`): eyes lead, head follows 120 ms later
  if (opts.look && state === 'idle') {
    const [lx, ly] = opts.look, lt = opts.lookAt ?? 0;
    const k = smooth((t - lt) / 0.18) * (1 - smooth((t - lt - 1.9) / 0.5));
    eyeX += lx * k; eyeY += ly * k;
    const kh = smooth((t - lt - 0.12) / 0.3) * (1 - smooth((t - lt - 1.9) / 0.5));
    yaw += lx * 0.42 * kh; pitch += -ly * 0.16 * kh;
    rootY += 0.014 * bump(t - lt, 0, 0.4); // a tiny start
  }

  // ---- state layers ----
  switch (state) {
    case 'idle': break;
    case 'thinking': {
      // tilts head, eyes up and to one side, hand on chin, three dots appear in turn
      const e = smooth(t / 0.35 + (opts.reduce ? 1 : 0));
      headZ += 0.2 * e; pitch += -0.08 * e; yaw += (0.2 + sin(t, 2.6, 0.1)) * e;
      eyeX += (0.7 + sin(t, 2.6, 0.5)) * e; eyeY += 0.8 * e;
      shR[0] = -1.55 * e + shR[0] * (1 - e); shR[2] = -0.45 * e + shR[2] * (1 - e); elR[0] = -1.9 * e + elR[0] * (1 - e);
      mouthOpen = 0.6;
      const n = opts.reduce ? 3 : Math.floor(t / 0.4) % 4;
      L.pool.dots.forEach((d, i) => put(d, 0.16 + i * 0.1, 1.38 + 0.012 * Math.sin(t * 5 - i), 0.05, 0.075, i < n ? 1 : 0.2));
      break;
    }
    case 'working': {
      // head down at the console, both hands tapping, eyes dart along a line, little tool sparks orbit
      pitch += 0.26; eyeY += -0.55; eyeX += Math.sin(t * 5.2) * 0.9 * (opts.reduce ? 0 : 1);
      shL[0] = -1.05; shR[0] = -1.05; shL[2] = 0.18; shR[2] = -0.18;
      const tap = (p) => sin(t, 0.42, 0.2, p);
      elL[0] = -0.85 + tap(0); elR[0] = -0.85 + tap(0.21);
      torso[0] += 0.09; rootY += -0.004;
      mouthOpen = 0.5;
      L.kb.visible = true;
      L.pool.tool.forEach((s, i) => { const a = t * 2.4 + (i / 3) * TAU; put(s, Math.cos(a) * 0.34, 1.3 + Math.sin(a) * 0.05, Math.sin(a) * 0.2 + 0.05, 0.07 + 0.015 * Math.sin(t * 9 + i), 0.9); });
      break;
    }
    case 'talking': {
      // faces you, mouth follows a speech-like envelope, nods on stress, one hand gestures
      yaw += 0; eyeX += sin(t, 3.1, 0.15);
      const env = clamp(0.55 + sin(t, 0.9, 0.3) + sin(t, 0.37, 0.25) + sin(t, 0.23, 0.2), 0, 1);
      mouthOpen = 0.5 + 3.4 * env * (0.5 + 0.5 * Math.abs(Math.sin(t * 11)));
      pitch += 0.05 * Math.sin(t * 3.3) - 0.02;
      headZ += sin(t, 2.4, 0.05);
      shR[0] = -0.9 + sin(t, 1.6, 0.35); shR[2] = -0.5; elR[0] = -1.1 + sin(t, 0.8, 0.3);
      shL[0] = -0.25; elL[0] = -0.7;
      rootY += 0.006 * Math.abs(Math.sin(t * 3.3));
      break;
    }
    case 'done': {
      // 2.6 s: small crouch, jump with arms up and a squint-smile, stars pop, land, settle
      const p = (t % 2.6);
      const crouch = bump(p, 0.1, 0.5), air = bump(p, 0.5, 1.3), land = bump(p, 1.3, 1.6), settle = smooth((p - 1.6) / 0.6);
      rootY += -0.035 * crouch + 0.09 * air - 0.02 * land;
      const arms = clamp(smooth((p - 0.45) / 0.2) * (1 - smooth((p - 1.35) / 0.3)));
      shL[0] = -2.75 * arms + shL[0] * (1 - arms); shL[2] = -0.5 * arms + shL[2] * (1 - arms);
      shR[0] = -2.75 * arms + shR[0] * (1 - arms); shR[2] = 0.5 * arms + shR[2] * (1 - arms);
      torso[0] += 0.12 * crouch - 0.08 * air; head[0] += -0.1 * air;
      eyeScaleY = 1 - 0.55 * smooth((p - 0.3) / 0.2) * (1 - smooth((p - 2.1) / 0.3));
      mouthOpen = 1 + 1.7 * air + 0.6 * smooth((p - 1.6) / 0.3) * (1 - settle);
      L.pool.stars.forEach((s, i) => {
        const a = (i / 7) * TAU + 0.4, q = clamp((p - 0.55) / 1.0);
        const r = 0.28 + 0.28 * smooth(q);
        put(s, Math.cos(a) * r, 1.05 + Math.sin(a) * r * 0.7, 0.12, 0.11 * (1 - q * 0.6), q > 0 && q < 1 ? 1 - smooth((q - 0.55) / 0.45) : 0);
      });
      break;
    }
    case 'needsYou': {
      // sits up, looks at you, arm up and waving, red "!" bounces above the head
      yaw += 0; pitch += -0.05; eyeX += sin(t, 1.4, 0.15);
      shR[0] = -2.75; shR[2] = -0.35; elR[2] = sin(t, 1.0, 0.6); elR[0] = 0;
      shL[0] = -0.2;
      rootY += 0.018 * Math.abs(Math.sin(t * 4.4));
      headZ += sin(t, 1.0, 0.1);
      eyeScaleY = 1.12;
      mouthOpen = 1.3;
      const b = 1.34 + 0.04 * Math.abs(Math.sin(t * 4.4));
      put(L.pool.bang, 0.0, b, 0.12, 0.26, 1);
      break;
    }
    case 'error': {
      // slumps, shivers in short bursts, flat mouth, small eyes, grey smoke puffs rise
      const burst = bump(t % 1.8, 0.0, 0.55);
      pitch += 0.32; torso[0] += 0.14; shL[0] = 0.12; shR[0] = 0.12; shL[2] = 0.05; shR[2] = -0.05; elL[0] = -0.05; elR[0] = -0.05;
      yaw += Math.sin(t * 38) * 0.07 * burst; rootY += -0.012;
      eyeScaleY = 0.7; eyeY += -0.4; mouthOpen = 0.35;
      L.pool.puff.forEach((s, i) => { const q = ((t * 0.55 + i / 4) % 1); put(s, 0.1 + 0.05 * Math.sin(t * 2 + i * 2), 1.28 + q * 0.2, 0.05, 0.14 + q * 0.16, 0.7 * (1 - q)); });
      const flash = opts.reduce ? 1 : (Math.sin(t * 7) > -0.2 ? 1 : 0.25);
      put(L.pool.bang, -0.24, 1.32, 0.12, 0.22, flash);
      break;
    }
    case 'asleep': {
      // eyes shut, head down, slow breathing, z drifts up
      pitch += 0.4; torso[0] += 0.08 + 0.012 * breath; shL[0] = 0.1; shR[0] = 0.1; headZ += 0.06;
      blinkMul = 0.04; mouthOpen = 0.4; rootY += -0.01;
      L.pool.z.forEach((s, i) => { const q = ((t * 0.32 + i / 3) % 1); put(s, 0.2 + q * 0.14, 1.25 + q * 0.18, 0.08, 0.09 + 0.08 * q, Math.sin(q * Math.PI)); });
      break;
    }
  }

  // ---- apply ----
  J.rig.position.y = rootY;
  J.torso.rotation.set(torso[0], 0, 0);
  J.head.rotation.set(head[0] + pitch, yaw, headZ);
  J.shL.rotation.set(...shL);
  J.shR.rotation.set(...shR);
  J.elL.rotation.set(...elL);
  J.elR.rotation.set(...elR);
  J.mouth.scale.y = mouthOpen;
  const ex = clamp(eyeX, -1.2, 1.2), ey = clamp(eyeY, -1, 1);
  for (const e of L.eyes) {
    e.o.scale.y = Math.max(0.05, blinkMul * eyeScaleY);
    if (e.isPupil) e.o.position.set(e.base.x + ex * 0.012, e.base.y + ey * 0.01, e.base.z);
  }
  return bot;
}
