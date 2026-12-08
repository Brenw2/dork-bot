// Stylised 3D bot (issue #100): one rig, eight characters (docs: SPEC.md section 3). Original geometry, no ripped assets.
// Built from primitives so the same code makes the renders and the exported glTF set. Front of the rig is +z (three.js default).
import * as THREE from 'three';

export const CHARACTERS = ['robot', 'cat', 'ghost', 'frog', 'slime', 'owl', 'alien', 'bear'];
// Looks per character, from lib/sprites.ts (index 0 = the base look).
export const LOOKS = {
  robot: ['Square', 'Round', 'Tall'],
  cat: ['Classic', 'Tabby'],
  ghost: ['Classic', 'Pointy'],
  frog: ['Classic', 'Prince'],
  slime: ['Classic', 'Sprout'],
  owl: ['Tufted', 'Round'],
  alien: ['Classic', 'Cyclops'],
  bear: ['Bear', 'Bunny'],
};

// Rig proportions, metres. Standing height about 1.2 m.
export const DIM = { thigh: 0.22, shin: 0.28, hipY: 0.5, torso: 0.3, head: 0.21, upperArm: 0.15, foreArm: 0.16, seat: 0.46 };

export const FIXED = { eyeWhite: '#FFFFFF', eye: '#16141F', cheek: '#FF8FB1', beak: '#FFD447', gray: '#8A8FA3', cream: '#FFF1D6', alert: '#FF5A5A' };

function shift(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt)));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** The colour slots. Names are the glTF material names; Mobile re-tints BODY, BODY_LIGHT, BODY_DARK with the bot's saved colour. */
export function makeMats(color, std = true) {
  const mk = (name, c, rough = 0.62, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0, ...extra });
    m.name = name;
    return m;
  };
  return {
    BODY: mk('BODY', color),
    BODY_LIGHT: mk('BODY_LIGHT', shift(color, 0.28)),
    BODY_DARK: mk('BODY_DARK', shift(color, -0.25)),
    EYE_WHITE: mk('EYE_WHITE', FIXED.eyeWhite, 0.4),
    EYE: mk('EYE', FIXED.eye, 0.3),
    CHEEK: mk('CHEEK', FIXED.cheek),
    BEAK: mk('BEAK', FIXED.beak),
    GRAY: mk('GRAY', FIXED.gray, 0.45, { metalness: 0.3 }),
    CREAM: mk('CREAM', FIXED.cream),
    ALERT: mk('ALERT', FIXED.alert, 0.5, { emissive: new THREE.Color(FIXED.alert), emissiveIntensity: 0.35 }),
  };
}

const S = (g, m, name) => {
  const mesh = new THREE.Mesh(g, m);
  if (name) mesh.name = name;
  return mesh;
};
const sph = (r, m, sx = 1, sy = 1, sz = 1, w = 10, h = 8, name) => {
  const mesh = S(new THREE.SphereGeometry(r, w, h), m, name);
  mesh.scale.set(sx, sy, sz);
  return mesh;
};
const cyl = (r0, r1, h, m, seg = 8, name) => S(new THREE.CylinderGeometry(r0, r1, h, seg), m, name);
const box = (w, h, d, m, name) => S(new THREE.BoxGeometry(w, h, d), m, name);
const cone = (r, h, m, seg = 8, name) => S(new THREE.ConeGeometry(r, h, seg), m, name);
const at = (o, x, y, z) => (o.position.set(x, y, z), o);
const grp = (name) => {
  const g = new THREE.Group();
  g.name = name;
  return g;
};

function eyes(head, M, { sep = 0.085, y = 0.02, z = 0.185, r = 0.05, cyclops = false, big = false } = {}) {
  const R = big ? r * 1.35 : r;
  const xs = cyclops ? [0] : [-sep, sep];
  xs.forEach((x, i) => {
    const w = at(sph(cyclops ? R * 1.6 : R, M.EYE_WHITE, 1, 1, 0.55, 8, 6, `eyeW${i}`), x, y, z);
    const p = at(sph(R * 0.55, M.EYE, 1, 1, 0.5, 6, 5, `eyeP${i}`), x, y, z + R * 0.35);
    head.add(w, p);
  });
}

/** Mouth: a flat dark bar that scales open for talking. */
function mouth(head, M, y = -0.085, z = 0.195, w = 0.09) {
  const m = at(box(w, 0.016, 0.02, M.EYE, 'mouth'), 0, y, z);
  head.add(m);
  return m;
}

function buildHead(character, variant, M) {
  const head = grp('head');
  let mouthMesh;
  const H = DIM.head;
  switch (character) {
    case 'robot': {
      const round = variant === 1;
      const tall = variant === 2;
      const shell = round ? sph(H, M.BODY, 1.12, 0.95, 1, 12, 9, 'skull') : box(0.4, tall ? 0.48 : 0.36, 0.34, M.BODY, 'skull');
      at(shell, 0, round ? 0 : tall ? 0.03 : 0, 0);
      head.add(shell, at(box(0.3, 0.07, 0.01, M.BODY_DARK, 'visor'), 0, 0.02, 0.172));
      head.add(at(cyl(0.012, 0.012, 0.09, M.GRAY, 6, 'antenna'), 0, H + (tall ? 0.1 : 0.04), 0), at(sph(0.03, M.BEAK, 1, 1, 1, 6, 5, 'antennaTip'), 0, H + (tall ? 0.16 : 0.1), 0));
      head.add(at(cyl(0.035, 0.035, 0.05, M.GRAY, 6, 'boltL'), -0.215, 0, 0), at(cyl(0.035, 0.035, 0.05, M.GRAY, 6, 'boltR'), 0.215, 0, 0));
      head.children[head.children.length - 1].rotation.z = head.children[head.children.length - 2].rotation.z = Math.PI / 2;
      eyes(head, M, { z: 0.176, r: 0.045 });
      mouthMesh = mouth(head, M, -0.1, 0.176, 0.12);
      break;
    }
    case 'cat': {
      head.add(sph(H, M.BODY, 1.12, 0.92, 1, 12, 9, 'skull'));
      for (const s of [-1, 1]) {
        const ear = at(cone(0.07, 0.15, M.BODY, 4, s < 0 ? 'earL' : 'earR'), s * 0.13, 0.19, 0);
        ear.rotation.z = -s * 0.25;
        const inner = at(cone(0.04, 0.09, M.CHEEK, 4, 'earIn'), s * 0.13, 0.185, 0.03);
        inner.rotation.z = -s * 0.25;
        head.add(ear, inner);
        for (const k of [-1, 0, 1]) {
          const wh = at(box(0.1, 0.004, 0.004, M.CREAM, 'whisker'), s * 0.19, -0.075 + k * 0.025, 0.14);
          wh.rotation.z = s * k * 0.18;
          head.add(wh);
        }
      }
      head.add(at(sph(0.022, M.CHEEK, 1, 0.8, 0.8, 6, 5, 'nose'), 0, -0.04, 0.2));
      if (variant === 1) for (const x of [-0.05, 0, 0.05]) head.add(at(box(0.016, 0.07, 0.01, M.BODY_DARK, 'stripe'), x, 0.15, 0.15));
      eyes(head, M, { y: 0.03, z: 0.178 });
      mouthMesh = mouth(head, M, -0.1, 0.195, 0.05);
      break;
    }
    case 'ghost': {
      head.add(sph(H, M.BODY_LIGHT, 1.1, 1, 1, 12, 9, 'skull'));
      if (variant === 1) head.add(at(cone(0.05, 0.14, M.BODY_LIGHT, 6, 'spike'), 0, 0.26, 0));
      eyes(head, M, { y: 0.02, z: 0.185, big: true });
      mouthMesh = mouth(head, M, -0.09, 0.195, 0.06);
      break;
    }
    case 'frog': {
      head.add(sph(H, M.BODY, 1.25, 0.85, 1, 12, 9, 'skull'));
      for (const s of [-1, 1]) {
        head.add(at(sph(0.075, M.BODY, 1, 1, 1, 8, 6, 'eyeBump'), s * 0.11, 0.15, 0.06));
        head.add(at(sph(0.05, M.EYE_WHITE, 1, 1, 0.6, 8, 6, 'eyeW' + (s > 0)), s * 0.11, 0.155, 0.12));
        head.add(at(sph(0.028, M.EYE, 1, 1, 0.6, 6, 5, 'eyeP' + (s > 0)), s * 0.11, 0.155, 0.145));
        head.add(at(sph(0.03, M.CHEEK, 1, 0.6, 0.4, 6, 5, 'cheek'), s * 0.16, -0.03, 0.17));
      }
      if (variant === 1) {
        const crown = grp('crown');
        crown.add(at(cyl(0.1, 0.11, 0.05, M.BEAK, 8), 0, 0, 0));
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          crown.add(at(cone(0.02, 0.05, M.BEAK, 4), Math.cos(a) * 0.085, 0.045, Math.sin(a) * 0.085));
        }
        at(crown, 0, 0.19, -0.01);
        head.add(crown);
      }
      mouthMesh = mouth(head, M, -0.07, 0.2, 0.17);
      break;
    }
    case 'slime': {
      head.add(sph(H, M.BODY, 1.2, 1.0, 1.05, 12, 9, 'skull'));
      head.add(at(sph(0.05, M.BODY_LIGHT, 1, 0.6, 0.6, 6, 5, 'shine'), -0.1, 0.12, 0.17));
      if (variant === 1) {
        for (const s of [-1, 1]) {
          const leaf = at(sph(0.06, M.BODY_DARK, 1.8, 0.5, 0.8, 6, 5, 'leaf'), s * 0.06, 0.25, 0);
          leaf.rotation.z = s * 0.5;
          head.add(leaf);
        }
        head.add(at(cyl(0.01, 0.01, 0.06, M.BODY_DARK, 5, 'stem'), 0, 0.2, 0));
      }
      eyes(head, M, { y: 0.0, z: 0.19 });
      mouthMesh = mouth(head, M, -0.08, 0.2, 0.07);
      break;
    }
    case 'owl': {
      head.add(sph(H, M.BODY, 1.18, 1.0, 1, 12, 9, 'skull'));
      head.add(at(sph(0.15, M.BODY_LIGHT, 1, 0.8, 0.5, 10, 7, 'face'), 0, -0.02, 0.12));
      if (variant === 0) for (const s of [-1, 1]) {
        const tuft = at(cone(0.05, 0.12, M.BODY_DARK, 4, 'tuft'), s * 0.14, 0.2, 0);
        tuft.rotation.z = -s * 0.35;
        head.add(tuft);
      }
      for (const s of [-1, 1]) head.add(at(cyl(0.075, 0.075, 0.02, M.BODY_DARK, 10, 'eyeRing'), s * 0.085, 0.03, 0.172));
      head.children[head.children.length - 1].rotation.x = head.children[head.children.length - 2].rotation.x = Math.PI / 2;
      eyes(head, M, { y: 0.03, z: 0.18, r: 0.055 });
      const beak = at(cone(0.035, 0.07, M.BEAK, 4, 'beak'), 0, -0.05, 0.21);
      beak.rotation.x = Math.PI / 2;
      head.add(beak);
      mouthMesh = at(box(0.001, 0.001, 0.001, M.EYE, 'mouth'), 0, -0.1, 0.2); // the owl talks with its beak, mouth bar stays hidden
      head.add(mouthMesh);
      break;
    }
    case 'alien': {
      head.add(sph(H, M.BODY, 1.0, 1.18, 0.95, 12, 9, 'skull'));
      for (const s of [-1, 1]) {
        const stalk = at(cyl(0.008, 0.008, 0.13, M.GRAY, 5, 'stalk'), s * 0.09, 0.3, 0);
        stalk.rotation.z = -s * 0.3;
        head.add(stalk, at(sph(0.028, M.BEAK, 1, 1, 1, 6, 5, 'ball'), s * 0.115, 0.365, 0));
      }
      if (variant === 1) {
        head.add(at(sph(0.09, M.EYE_WHITE, 1, 1, 0.55, 10, 7, 'eyeW0'), 0, 0.02, 0.18), at(sph(0.05, M.EYE, 1, 1, 0.5, 8, 6, 'eyeP0'), 0, 0.02, 0.2));
      } else {
        for (const s of [-1, 1]) {
          const e = at(sph(0.06, M.EYE, 1, 1.35, 0.5, 8, 6, 'eyeP' + (s > 0)), s * 0.085, 0.01, 0.18);
          e.rotation.z = -s * 0.35;
          head.add(e, at(sph(0.014, M.EYE_WHITE, 1, 1, 0.5, 5, 4, 'glint'), s * 0.075, 0.035, 0.205));
        }
      }
      mouthMesh = mouth(head, M, -0.12, 0.17, 0.05);
      break;
    }
    case 'bear': {
      head.add(sph(H, M.BODY, 1.1, 0.98, 1, 12, 9, 'skull'));
      const long = variant === 1;
      for (const s of [-1, 1]) {
        if (long) {
          const e = at(sph(0.05, M.BODY, 1, 3.0, 0.8, 8, 6, 'earL'), s * 0.11, 0.32, -0.02);
          e.rotation.z = -s * 0.12;
          head.add(e, at(sph(0.028, M.CHEEK, 1, 2.6, 0.5, 6, 5, 'earIn'), s * 0.11, 0.32, 0.01));
        } else {
          head.add(at(sph(0.07, M.BODY, 1, 1, 0.7, 8, 6, 'ear'), s * 0.16, 0.17, 0), at(sph(0.04, M.CREAM, 1, 1, 0.5, 6, 5, 'earIn'), s * 0.16, 0.17, 0.03));
        }
      }
      head.add(at(sph(0.085, M.CREAM, 1.1, 0.85, 0.8, 10, 7, 'muzzle'), 0, -0.06, 0.15), at(sph(0.025, M.EYE, 1.2, 0.8, 0.8, 6, 5, 'nose'), 0, -0.035, 0.225));
      eyes(head, M, { y: 0.045, z: 0.18, r: 0.04, sep: 0.09 });
      mouthMesh = mouth(head, M, -0.098, 0.225, 0.04);
      break;
    }
  }
  return { head, mouth: mouthMesh };
}

/** Build one bot. `character` and `variant` are the saved look, `color` the saved colour. */
export function buildBot({ character = 'robot', variant = 0, color = '#8B7CF6', name = 'bot' } = {}) {
  const M = makeMats(color);
  const root = grp('Bot');
  const rig = grp('rig');
  root.add(rig);
  const hips = at(grp('hips'), 0, DIM.hipY, 0);
  rig.add(hips);
  const ghost = character === 'ghost';
  const slime = character === 'slime';

  // pelvis + torso
  const torso = grp('torso');
  hips.add(torso);
  const trunk = ghost ? S(new THREE.CylinderGeometry(0.15, 0.23, 0.46, 10), M.BODY_LIGHT, 'body') : slime ? sph(0.2, M.BODY, 1.08, 1.15, 1, 12, 9, 'body') : sph(0.17, M.BODY, 1, 1.12, 0.85, 10, 8, 'body');
  at(trunk, 0, ghost ? 0.1 : slime ? 0.11 : 0.15, 0);
  torso.add(trunk);
  if (!ghost && !slime) torso.add(at(sph(0.11, M.BODY_LIGHT, 1, 1.15, 0.6, 8, 6, 'belly'), 0, 0.13, 0.1));
  // lanyard badge (the bot's name plate), gray strap and a cream card
  torso.add(at(box(0.03, 0.2, 0.005, M.GRAY, 'strap'), 0, 0.2, 0.15), at(box(0.07, 0.09, 0.008, M.CREAM, 'badge'), 0, 0.09, 0.158));

  const neck = at(grp('neck'), 0, DIM.torso, 0);
  torso.add(neck);
  const { head, mouth: mouthMesh } = buildHead(character, variant, M);
  at(head, 0, DIM.head + 0.03, 0);
  const headJoint = grp('headJ');
  headJoint.add(head);
  neck.add(headJoint);
  // "needs you" marker (hidden until that pose)
  const alert = grp('alert');
  alert.add(at(box(0.05, 0.12, 0.05, M.ALERT, 'bang'), 0, 0.1, 0), at(sph(0.035, M.ALERT, 1, 1, 1, 6, 5, 'dot'), 0, 0.0, 0));
  at(alert, 0, 0.5, 0);
  alert.visible = false;
  neck.add(alert);

  const joints = { rig, hips, torso, neck, head: headJoint, mouth: mouthMesh, alert };
  for (const s of ['L', 'R']) {
    const x = s === 'L' ? -1 : 1;
    // arm: shoulder > upper arm > elbow > fore arm > hand
    const sh = at(grp('sh' + s), x * 0.2, DIM.torso - 0.04, 0);
    const upper = at(cyl(0.04, 0.036, DIM.upperArm, ghost || slime ? M.BODY : M.BODY, 7, 'upperArm' + s), 0, -DIM.upperArm / 2, 0);
    const el = at(grp('el' + s), 0, -DIM.upperArm, 0);
    const fore = at(cyl(0.036, 0.032, DIM.foreArm, M.BODY, 7, 'foreArm' + s), 0, -DIM.foreArm / 2, 0);
    const hand = at(sph(0.04, M.BODY_LIGHT, 1, 1, 1, 7, 5, 'hand' + s), 0, -DIM.foreArm - 0.01, 0);
    el.add(fore, hand);
    sh.add(upper, el);
    torso.add(sh);
    joints['sh' + s] = sh;
    joints['el' + s] = el;
    // leg: hip > thigh > knee > shin > foot
    if (!ghost) {
      const hp = at(grp('hip' + s), x * 0.085, 0, 0);
      const thigh = at(cyl(0.05, 0.043, DIM.thigh, slime ? M.BODY_DARK : M.BODY_DARK, 7, 'thigh' + s), 0, -DIM.thigh / 2, 0);
      const kn = at(grp('kn' + s), 0, -DIM.thigh, 0);
      const shin = at(cyl(0.043, 0.038, DIM.shin, M.BODY_DARK, 7, 'shin' + s), 0, -DIM.shin / 2, 0);
      const foot = at(box(0.085, 0.045, 0.14, M.GRAY, 'foot' + s), 0, -DIM.shin + 0.01, 0.025);
      kn.add(shin, foot);
      hp.add(thigh, kn);
      hips.add(hp);
      joints['hip' + s] = hp;
      joints['kn' + s] = kn;
    }
  }
  if (character === 'cat') {
    const tail = grp('tail');
    for (let i = 0; i < 4; i++) tail.add(at(sph(0.04 - i * 0.003, M.BODY, 1, 1, 1, 6, 5, 'tail' + i), 0, 0.05 * i, -0.04 * i * 0.5));
    at(tail, 0, 0.06, -0.14);
    tail.rotation.x = -0.9;
    torso.add(tail);
  }
  if (ghost) {
    // a wavy sheet hem where the legs would be
    const hem = cyl(0.23, 0.26, 0.1, M.BODY_LIGHT, 10, 'hem');
    at(hem, 0, -0.03, 0);
    torso.add(hem);
  }
  if (character === 'owl') {
    // wings are the arms: widen the hands
    for (const s of ['L', 'R']) joints['el' + s].children[1].scale.set(1.5, 1.3, 0.6);
  }

  root.userData = { joints, M, character, variant, color, name };
  return root;
}

// ---- poses: functions of time (seconds). Angles in radians, rootY in metres (seated sits the rig down onto the chair seat).
const SEATED = { rootY: DIM.seat + 0.03 - DIM.hipY, hipL: -Math.PI / 2, hipR: -Math.PI / 2, knL: Math.PI / 2, knR: Math.PI / 2 };
const sin = (t, period, amp, phase = 0) => Math.sin(((t + phase) / period) * Math.PI * 2) * amp;

export const POSES = {
  // seated at the conference table, listening: hands resting forward, head turned to the speaker
  listening: {
    period: 3.4,
    at: (t) => ({ ...SEATED, torso: [0.04, 0, 0], head: [sin(t, 3.4, 0.03), 0.2 + sin(t, 6.8, 0.05), 0], shL: [-0.75, 0, 0.15], shR: [-0.75, 0, -0.15], elL: [-1.2, 0, 0], elR: [-1.2, 0, 0] }),
  },
  // standing, arms relaxed (also the Warehouse / Break room wanderer)
  idle: {
    period: 3.2,
    at: (t) => ({ rootY: 0, torso: [sin(t, 3.2, 0.015), 0, 0], head: [sin(t, 3.2, 0.03, 0.4), sin(t, 6.4, 0.15), 0], shL: [sin(t, 3.2, 0.04), 0, 0.12], shR: [-sin(t, 3.2, 0.04), 0, -0.12], elL: [-0.12, 0, 0], elR: [-0.12, 0, 0] }),
  },
  // seated, hands on the keyboard, looking at the monitor
  working: {
    period: 1.1,
    at: (t) => ({ ...SEATED, torso: [0.1, 0, 0], head: [0.14 + sin(t, 2.2, 0.03), sin(t, 4.4, 0.06), 0], shL: [-1.2, 0, 0.12], shR: [-1.2, 0, -0.12], elL: [-0.8 + sin(t, 1.1, 0.12), 0, 0], elR: [-0.8 + sin(t, 1.1, 0.12, 0.5), 0, 0] }),
  },
  // seated, swivelled toward you, mouth moving, one hand gesturing
  talking: {
    period: 1.6,
    at: (t) => ({ ...SEATED, hips: [0, 0.6, 0], torso: [0.02, 0, 0], head: [sin(t, 0.8, 0.05), -0.25 + sin(t, 3.2, 0.08), 0], mouthOpen: 1.8 + sin(t, 0.4, 1.5), shL: [-0.5, 0, 0.1], elL: [-1.0, 0, 0], shR: [-0.9 + sin(t, 1.6, 0.18), 0, -0.2], elR: [-0.9 + sin(t, 0.8, 0.25), 0, 0] }),
  },
  // seated upright, one arm up and waving, red "!" above the head
  needsYou: {
    period: 1.4,
    at: (t) => ({ ...SEATED, torso: [-0.03, 0, 0], head: [-0.06, -0.15, 0], alert: 1, shL: [-0.9, 0, 0.1], elL: [-1.1, 0, 0], shR: [-2.75, 0, -0.35], elR: [0, 0, sin(t, 1.4, 0.55)] }),
  },
};
export const POSE_ALIAS = { thinking: 'working', done: 'idle', sleeping: 'working', error: 'needsYou', speaking: 'talking' };

/** Put the rig in a pose at time t. Returns the bot. */
export function applyPose(bot, name, t = 0) {
  const key = POSE_ALIAS[name] || name;
  const p = POSES[key].at(t);
  const J = bot.userData.joints;
  J.rig.position.y = p.rootY ?? 0;
  const set = (j, v) => j && v && j.rotation.set(v[0], v[1], v[2]);
  set(J.hips, p.hips || [0, 0, 0]);
  set(J.torso, p.torso || [0, 0, 0]);
  set(J.head, p.head || [0, 0, 0]);
  set(J.shL, p.shL || [0, 0, 0.1]);
  set(J.shR, p.shR || [0, 0, -0.1]);
  set(J.elL, p.elL || [0, 0, 0]);
  set(J.elR, p.elR || [0, 0, 0]);
  set(J.hipL, [p.hipL || 0, 0, 0.03]);
  set(J.hipR, [p.hipR || 0, 0, -0.03]);
  set(J.knL, [p.knL || 0, 0, 0]);
  set(J.knR, [p.knR || 0, 0, 0]);
  J.mouth.scale.y = p.mouthOpen ?? 1;
  J.alert.visible = !!p.alert;
  if (p.alert) J.alert.position.y = 0.5 + Math.sin(t * 5) * 0.015;
  return bot;
}

/** glTF animation clips for the four poses: 12 keys a loop, quaternion tracks on the named joints. */
export function makeClips(bot) {
  const J = bot.userData.joints;
  const clips = [];
  const names = {
    hips: J.hips, torso: J.torso, headJ: J.head, shL: J.shL, shR: J.shR, elL: J.elL, elR: J.elR, hipL: J.hipL, hipR: J.hipR, knL: J.knL, knR: J.knR,
  };
  for (const [pose, def] of Object.entries(POSES)) {
    const keys = 12;
    const times = Array.from({ length: keys + 1 }, (_, i) => (i / keys) * def.period);
    const tracks = [];
    for (const [nm, node] of Object.entries(names)) {
      if (!node) continue;
      const vals = [];
      for (const t of times) {
        applyPose(bot, pose, t);
        vals.push(...new THREE.Quaternion().setFromEuler(node.rotation).toArray());
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, vals));
    }
    const ry = times.map((t) => POSES[pose].at(t).rootY ?? 0);
    tracks.push(new THREE.VectorKeyframeTrack('rig.position', times, ry.flatMap((y) => [0, y, 0])));
    tracks.push(new THREE.VectorKeyframeTrack(`${J.mouth.name}.scale`, times, times.flatMap((t) => [1, POSES[pose].at(t).mouthOpen ?? 1, 1])));
    // the red "!" is a node that is scaled to nothing except in needsYou (exporters drop invisible nodes)
    const a = POSES[pose].at(0).alert ? 1 : 0.0001;
    tracks.push(new THREE.VectorKeyframeTrack('alert.scale', times, times.flatMap(() => [a, a, a])));
    clips.push(new THREE.AnimationClip(pose, def.period, tracks));
  }
  applyPose(bot, 'idle', 0);
  return clips;
}

export function triCount(obj) {
  let n = 0;
  obj.traverse((o) => {
    if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return Math.round(n);
}
