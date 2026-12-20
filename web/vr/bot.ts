// The 3D bot characters (issue #99 step 2, Design's spec docs/design/vr-office-set/SPEC.md section 3 and
// docs/design/vr-office-set/src/bot.mjs). Real characters with volume (head, torso, arms, legs, hands, lanyard badge,
// each character's ears, tail, beak, antenna...), lit like the rest of the room. No sprites, no billboards.
//
// One rig, eight characters, 17 looks (the app's `lib/sprites.ts` characters one to one), in the bot's saved colour.
// Design's reference builds each bot from 18 to 42 loose meshes (about 40 draw calls a bot). SPEC section 3 says to bake
// them if the Frame can't take that, so every bot here is baked once, at build time, into ONE skinned mesh: vertex
// colours carry the colour slots (BODY, BODY_LIGHT, BODY_DARK and the fixed ones), 18 bones carry the pose. One draw
// call and 848 to 1,548 triangles a bot, and no texture. The mouth bar and the red "!" are bones too.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const CHARACTERS = ['robot', 'cat', 'ghost', 'frog', 'slime', 'owl', 'alien', 'bear'] as const;
export type Character = (typeof CHARACTERS)[number];

/** Rig proportions, metres. Standing height about 1.2 m. */
export const DIM = { thigh: 0.22, shin: 0.28, hipY: 0.5, torso: 0.3, head: 0.21, upperArm: 0.15, foreArm: 0.16, seat: 0.46 };

const FIXED = { eyeWhite: '#FFFFFF', eye: '#16141F', cheek: '#FF8FB1', beak: '#FFD447', gray: '#8A8FA3', cream: '#FFF1D6', alert: '#FF5A5A' };

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. Same numbers as `shift()` in lib/sprites.ts. */
export function shift(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt)));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}

type Slot = 'BODY' | 'BODY_LIGHT' | 'BODY_DARK' | 'EYE_WHITE' | 'EYE' | 'CHEEK' | 'BEAK' | 'GRAY' | 'CREAM' | 'ALERT';
type Mats = Record<Slot, THREE.Color>;

/** The colour slots as THREE colours (the glTF material names). */
export function slotColors(color: string): Mats {
  const c = (h: string) => new THREE.Color(h);
  return {
    BODY: c(color),
    BODY_LIGHT: c(shift(color, 0.28)),
    BODY_DARK: c(shift(color, -0.25)),
    EYE_WHITE: c(FIXED.eyeWhite),
    EYE: c(FIXED.eye),
    CHEEK: c(FIXED.cheek),
    BEAK: c(FIXED.beak),
    GRAY: c(FIXED.gray),
    CREAM: c(FIXED.cream),
    ALERT: c(FIXED.alert),
  };
}

// ---- building blocks. A part is a plain mesh carrying its slot in userData until the bake folds it into the skin.
type Part = THREE.Mesh & { userData: { slot: Slot } };
const part = (g: THREE.BufferGeometry, slot: Slot, name?: string): Part => {
  const m = new THREE.Mesh(g) as Part;
  m.userData = { slot };
  if (name) m.name = name;
  return m;
};
const sph = (r: number, slot: Slot, sx = 1, sy = 1, sz = 1, w = 10, h = 8, name?: string) => {
  const m = part(new THREE.SphereGeometry(r, w, h), slot, name);
  m.scale.set(sx, sy, sz);
  return m;
};
const cyl = (r0: number, r1: number, h: number, slot: Slot, seg = 8, name?: string) => part(new THREE.CylinderGeometry(r0, r1, h, seg), slot, name);
const box = (w: number, h: number, d: number, slot: Slot, name?: string) => part(new THREE.BoxGeometry(w, h, d), slot, name);
const cone = (r: number, h: number, slot: Slot, seg = 8, name?: string) => part(new THREE.ConeGeometry(r, h, seg), slot, name);
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => (o.position.set(x, y, z), o);
const grp = (name: string) => {
  const g = new THREE.Group();
  g.name = name;
  return g;
};
const bone = (name: string) => {
  const b = new THREE.Bone();
  b.name = name;
  return b;
};

function eyes(head: THREE.Object3D, o: { sep?: number; y?: number; z?: number; r?: number; cyclops?: boolean; big?: boolean } = {}) {
  const { sep = 0.085, y = 0.02, z = 0.185, r = 0.05, cyclops = false, big = false } = o;
  const R = big ? r * 1.35 : r;
  (cyclops ? [0] : [-sep, sep]).forEach((x, i) => {
    head.add(at(sph(cyclops ? R * 1.6 : R, 'EYE_WHITE', 1, 1, 0.55, 8, 6, `eyeW${i}`), x, y, z), at(sph(R * 0.55, 'EYE', 1, 1, 0.5, 6, 5, `eyeP${i}`), x, y, z + R * 0.35));
  });
}

/** The mouth: a flat dark bar that scales open for talking. It is a bone, so the bake keeps it moving. */
function mouth(head: THREE.Object3D, y = -0.085, z = 0.195, w = 0.09): THREE.Bone {
  const b = at(bone('mouth'), 0, y, z);
  b.add(box(w, 0.016, 0.02, 'EYE', 'mouthBar'));
  head.add(b);
  return b;
}

function buildHead(character: Character, variant: number): { head: THREE.Group; mouth: THREE.Bone } {
  const head = grp('head');
  let mouthBone!: THREE.Bone;
  const H = DIM.head;
  switch (character) {
    case 'robot': {
      const round = variant === 1;
      const tall = variant === 2;
      const shell = round ? sph(H, 'BODY', 1.12, 0.95, 1, 12, 9, 'skull') : box(0.4, tall ? 0.48 : 0.36, 0.34, 'BODY', 'skull');
      at(shell, 0, round ? 0 : tall ? 0.03 : 0, 0);
      head.add(shell, at(box(0.3, 0.07, 0.01, 'BODY_DARK', 'visor'), 0, 0.02, 0.172));
      head.add(at(cyl(0.012, 0.012, 0.09, 'GRAY', 6, 'antenna'), 0, H + (tall ? 0.1 : 0.04), 0), at(sph(0.03, 'BEAK', 1, 1, 1, 6, 5, 'antennaTip'), 0, H + (tall ? 0.16 : 0.1), 0));
      const boltL = at(cyl(0.035, 0.035, 0.05, 'GRAY', 6, 'boltL'), -0.215, 0, 0);
      const boltR = at(cyl(0.035, 0.035, 0.05, 'GRAY', 6, 'boltR'), 0.215, 0, 0);
      boltL.rotation.z = boltR.rotation.z = Math.PI / 2;
      head.add(boltL, boltR);
      eyes(head, { z: 0.176, r: 0.045 });
      mouthBone = mouth(head, -0.1, 0.176, 0.12);
      break;
    }
    case 'cat': {
      head.add(sph(H, 'BODY', 1.12, 0.92, 1, 12, 9, 'skull'));
      for (const s of [-1, 1]) {
        const ear = at(cone(0.07, 0.15, 'BODY', 4, s < 0 ? 'earL' : 'earR'), s * 0.13, 0.19, 0);
        ear.rotation.z = -s * 0.25;
        const inner = at(cone(0.04, 0.09, 'CHEEK', 4, 'earIn'), s * 0.13, 0.185, 0.03);
        inner.rotation.z = -s * 0.25;
        head.add(ear, inner);
        for (const k of [-1, 0, 1]) {
          const wh = at(box(0.1, 0.004, 0.004, 'CREAM', 'whisker'), s * 0.19, -0.075 + k * 0.025, 0.14);
          wh.rotation.z = s * k * 0.18;
          head.add(wh);
        }
      }
      head.add(at(sph(0.022, 'CHEEK', 1, 0.8, 0.8, 6, 5, 'nose'), 0, -0.04, 0.2));
      if (variant === 1) for (const x of [-0.05, 0, 0.05]) head.add(at(box(0.016, 0.07, 0.01, 'BODY_DARK', 'stripe'), x, 0.15, 0.15));
      eyes(head, { y: 0.03, z: 0.178 });
      mouthBone = mouth(head, -0.1, 0.195, 0.05);
      break;
    }
    case 'ghost': {
      head.add(sph(H, 'BODY_LIGHT', 1.1, 1, 1, 12, 9, 'skull'));
      if (variant === 1) head.add(at(cone(0.05, 0.14, 'BODY_LIGHT', 6, 'spike'), 0, 0.26, 0));
      eyes(head, { y: 0.02, z: 0.185, big: true });
      mouthBone = mouth(head, -0.09, 0.195, 0.06);
      break;
    }
    case 'frog': {
      head.add(sph(H, 'BODY', 1.25, 0.85, 1, 12, 9, 'skull'));
      for (const s of [-1, 1]) {
        head.add(at(sph(0.075, 'BODY', 1, 1, 1, 8, 6, 'eyeBump'), s * 0.11, 0.15, 0.06));
        head.add(at(sph(0.05, 'EYE_WHITE', 1, 1, 0.6, 8, 6, 'eyeW'), s * 0.11, 0.155, 0.12));
        head.add(at(sph(0.028, 'EYE', 1, 1, 0.6, 6, 5, 'eyeP'), s * 0.11, 0.155, 0.145));
        head.add(at(sph(0.03, 'CHEEK', 1, 0.6, 0.4, 6, 5, 'cheek'), s * 0.16, -0.03, 0.17));
      }
      if (variant === 1) {
        const crown = grp('crown');
        crown.add(at(cyl(0.1, 0.11, 0.05, 'BEAK', 8), 0, 0, 0));
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          crown.add(at(cone(0.02, 0.05, 'BEAK', 4), Math.cos(a) * 0.085, 0.045, Math.sin(a) * 0.085));
        }
        at(crown, 0, 0.19, -0.01);
        head.add(crown);
      }
      mouthBone = mouth(head, -0.07, 0.2, 0.17);
      break;
    }
    case 'slime': {
      head.add(sph(H, 'BODY', 1.2, 1.0, 1.05, 12, 9, 'skull'));
      head.add(at(sph(0.05, 'BODY_LIGHT', 1, 0.6, 0.6, 6, 5, 'shine'), -0.1, 0.12, 0.17));
      if (variant === 1) {
        for (const s of [-1, 1]) {
          const leaf = at(sph(0.06, 'BODY_DARK', 1.8, 0.5, 0.8, 6, 5, 'leaf'), s * 0.06, 0.25, 0);
          leaf.rotation.z = s * 0.5;
          head.add(leaf);
        }
        head.add(at(cyl(0.01, 0.01, 0.06, 'BODY_DARK', 5, 'stem'), 0, 0.2, 0));
      }
      eyes(head, { y: 0.0, z: 0.19 });
      mouthBone = mouth(head, -0.08, 0.2, 0.07);
      break;
    }
    case 'owl': {
      head.add(sph(H, 'BODY', 1.18, 1.0, 1, 12, 9, 'skull'));
      head.add(at(sph(0.15, 'BODY_LIGHT', 1, 0.8, 0.5, 10, 7, 'face'), 0, -0.02, 0.12));
      if (variant === 0) {
        for (const s of [-1, 1]) {
          const tuft = at(cone(0.05, 0.12, 'BODY_DARK', 4, 'tuft'), s * 0.14, 0.2, 0);
          tuft.rotation.z = -s * 0.35;
          head.add(tuft);
        }
      }
      for (const s of [-1, 1]) {
        const ring = at(cyl(0.075, 0.075, 0.02, 'BODY_DARK', 10, 'eyeRing'), s * 0.085, 0.03, 0.172);
        ring.rotation.x = Math.PI / 2;
        head.add(ring);
      }
      eyes(head, { y: 0.03, z: 0.18, r: 0.055 });
      const beak = at(cone(0.035, 0.07, 'BEAK', 4, 'beak'), 0, -0.05, 0.21);
      beak.rotation.x = Math.PI / 2;
      head.add(beak);
      // the owl talks with its beak: the mouth bone is there but carries no bar
      mouthBone = at(bone('mouth'), 0, -0.1, 0.2);
      head.add(mouthBone);
      break;
    }
    case 'alien': {
      head.add(sph(H, 'BODY', 1.0, 1.18, 0.95, 12, 9, 'skull'));
      for (const s of [-1, 1]) {
        const stalk = at(cyl(0.008, 0.008, 0.13, 'GRAY', 5, 'stalk'), s * 0.09, 0.3, 0);
        stalk.rotation.z = -s * 0.3;
        head.add(stalk, at(sph(0.028, 'BEAK', 1, 1, 1, 6, 5, 'ball'), s * 0.115, 0.365, 0));
      }
      if (variant === 1) {
        head.add(at(sph(0.09, 'EYE_WHITE', 1, 1, 0.55, 10, 7, 'eyeW0'), 0, 0.02, 0.18), at(sph(0.05, 'EYE', 1, 1, 0.5, 8, 6, 'eyeP0'), 0, 0.02, 0.2));
      } else {
        for (const s of [-1, 1]) {
          const e = at(sph(0.06, 'EYE', 1, 1.35, 0.5, 8, 6, 'eyeP'), s * 0.085, 0.01, 0.18);
          e.rotation.z = -s * 0.35;
          head.add(e, at(sph(0.014, 'EYE_WHITE', 1, 1, 0.5, 5, 4, 'glint'), s * 0.075, 0.035, 0.205));
        }
      }
      mouthBone = mouth(head, -0.12, 0.17, 0.05);
      break;
    }
    case 'bear': {
      head.add(sph(H, 'BODY', 1.1, 0.98, 1, 12, 9, 'skull'));
      const long = variant === 1;
      for (const s of [-1, 1]) {
        if (long) {
          const e = at(sph(0.05, 'BODY', 1, 3.0, 0.8, 8, 6, 'earL'), s * 0.11, 0.32, -0.02);
          e.rotation.z = -s * 0.12;
          head.add(e, at(sph(0.028, 'CHEEK', 1, 2.6, 0.5, 6, 5, 'earIn'), s * 0.11, 0.32, 0.01));
        } else {
          head.add(at(sph(0.07, 'BODY', 1, 1, 0.7, 8, 6, 'ear'), s * 0.16, 0.17, 0), at(sph(0.04, 'CREAM', 1, 1, 0.5, 6, 5, 'earIn'), s * 0.16, 0.17, 0.03));
        }
      }
      head.add(at(sph(0.085, 'CREAM', 1.1, 0.85, 0.8, 10, 7, 'muzzle'), 0, -0.06, 0.15), at(sph(0.025, 'EYE', 1.2, 0.8, 0.8, 6, 5, 'nose'), 0, -0.035, 0.225));
      eyes(head, { y: 0.045, z: 0.18, r: 0.04, sep: 0.09 });
      mouthBone = mouth(head, -0.098, 0.225, 0.04);
      break;
    }
  }
  return { head, mouth: mouthBone };
}

export interface BotJoints {
  rig: THREE.Bone;
  hips: THREE.Bone;
  torso: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  mouth: THREE.Bone;
  alert: THREE.Bone;
  shL: THREE.Bone;
  shR: THREE.Bone;
  elL: THREE.Bone;
  elR: THREE.Bone;
  hipL?: THREE.Bone;
  hipR?: THREE.Bone;
  knL?: THREE.Bone;
  knR?: THREE.Bone;
}

export interface BotLook {
  character: Character;
  variant: number;
  color: string;
}

export interface Bot3D {
  /** Put this where the bot's hip point is (the rig's root is 0.03 m behind the chair centre) and turn it with rotation.y. */
  root: THREE.Group;
  mesh: THREE.SkinnedMesh;
  joints: BotJoints;
  look: BotLook;
  /** Triangles in the baked mesh. */
  tris: number;
  dispose(): void;
}

/**
 * Build one bot from its saved look. The loose-part hierarchy is built at rest, then baked: every part is moved into the
 * rest pose, welded to the bone that owns it (weight 1, rigid parts) and merged into one skinned mesh with vertex colours.
 */
export function buildBot3D(look: BotLook): Bot3D {
  const { character, variant, color } = look;
  const slots = slotColors(color);
  const root = grp('Bot');
  const rig = bone('rig');
  root.add(rig);
  const hips = at(bone('hips'), 0, DIM.hipY, 0);
  rig.add(hips);
  const ghost = character === 'ghost';
  const slime = character === 'slime';

  const torso = bone('torso');
  hips.add(torso);
  const trunk = ghost ? part(new THREE.CylinderGeometry(0.15, 0.23, 0.46, 10), 'BODY_LIGHT', 'body') : slime ? sph(0.2, 'BODY', 1.08, 1.15, 1, 12, 9, 'body') : sph(0.17, 'BODY', 1, 1.12, 0.85, 10, 8, 'body');
  at(trunk, 0, ghost ? 0.1 : slime ? 0.11 : 0.15, 0);
  torso.add(trunk);
  if (!ghost && !slime) torso.add(at(sph(0.11, 'BODY_LIGHT', 1, 1.15, 0.6, 8, 6, 'belly'), 0, 0.13, 0.1));
  // lanyard badge: gray strap and a cream card
  torso.add(at(box(0.03, 0.2, 0.005, 'GRAY', 'strap'), 0, 0.2, 0.15), at(box(0.07, 0.09, 0.008, 'CREAM', 'badge'), 0, 0.09, 0.158));

  const neck = at(bone('neck'), 0, DIM.torso, 0);
  torso.add(neck);
  const { head, mouth: mouthBone } = buildHead(character, variant);
  at(head, 0, DIM.head + 0.03, 0);
  const headJ = bone('headJ');
  headJ.add(head);
  neck.add(headJ);
  // "needs you" marker: a bone scaled to nothing except in that pose
  const alert = at(bone('alert'), 0, 0.5, 0);
  alert.add(at(box(0.05, 0.12, 0.05, 'ALERT', 'bang'), 0, 0.1, 0), at(sph(0.035, 'ALERT', 1, 1, 1, 6, 5, 'dot'), 0, 0, 0));
  alert.scale.setScalar(ALERT_OFF);
  neck.add(alert);

  const joints = { rig, hips, torso, neck, head: headJ, mouth: mouthBone, alert } as BotJoints;
  for (const s of ['L', 'R'] as const) {
    const x = s === 'L' ? -1 : 1;
    const sh = at(bone('sh' + s), x * 0.2, DIM.torso - 0.04, 0);
    const el = at(bone('el' + s), 0, -DIM.upperArm, 0);
    const hand = at(sph(0.04, 'BODY_LIGHT', 1, 1, 1, 7, 5, 'hand' + s), 0, -DIM.foreArm - 0.01, 0);
    el.add(at(cyl(0.036, 0.032, DIM.foreArm, 'BODY', 7, 'foreArm' + s), 0, -DIM.foreArm / 2, 0), hand);
    sh.add(at(cyl(0.04, 0.036, DIM.upperArm, 'BODY', 7, 'upperArm' + s), 0, -DIM.upperArm / 2, 0), el);
    torso.add(sh);
    joints[('sh' + s) as 'shL'] = sh;
    joints[('el' + s) as 'elL'] = el;
    if (character === 'owl') hand.scale.set(1.5, 1.3, 0.6); // wings are the arms
    if (!ghost) {
      const hp = at(bone('hip' + s), x * 0.085, 0, 0);
      const kn = at(bone('kn' + s), 0, -DIM.thigh, 0);
      kn.add(at(cyl(0.043, 0.038, DIM.shin, 'BODY_DARK', 7, 'shin' + s), 0, -DIM.shin / 2, 0), at(box(0.085, 0.045, 0.14, 'GRAY', 'foot' + s), 0, -DIM.shin + 0.01, 0.025));
      hp.add(at(cyl(0.05, 0.043, DIM.thigh, 'BODY_DARK', 7, 'thigh' + s), 0, -DIM.thigh / 2, 0), kn);
      hips.add(hp);
      joints[('hip' + s) as 'hipL'] = hp;
      joints[('kn' + s) as 'knL'] = kn;
    }
  }
  if (character === 'cat') {
    const tail = grp('tail');
    for (let i = 0; i < 4; i++) tail.add(at(sph(0.04 - i * 0.003, 'BODY', 1, 1, 1, 6, 5, 'tail' + i), 0, 0.05 * i, -0.04 * i * 0.5));
    at(tail, 0, 0.06, -0.14);
    tail.rotation.x = -0.9;
    torso.add(tail);
  }
  if (ghost) torso.add(at(cyl(0.23, 0.26, 0.1, 'BODY_LIGHT', 10, 'hem'), 0, -0.03, 0));

  // ---- bake
  root.updateMatrixWorld(true);
  const bones: THREE.Bone[] = [];
  root.traverse((o) => o instanceof THREE.Bone && bones.push(o));
  const index = new Map(bones.map((b, i) => [b, i]));
  const geos: THREE.BufferGeometry[] = [];
  const parts: Part[] = [];
  root.traverse((o) => (o as Part).userData?.slot && o instanceof THREE.Mesh && parts.push(o as Part));
  for (const p of parts) {
    let owner: THREE.Object3D | null = p.parent;
    while (owner && !(owner instanceof THREE.Bone)) owner = owner.parent;
    const g = p.geometry.clone();
    g.applyMatrix4(p.matrixWorld);
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    const c = slots[p.userData.slot];
    const col = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      col.set([c.r, c.g, c.b], i * 3);
      si[i * 4] = index.get(owner as THREE.Bone) ?? 0;
      sw[i * 4] = 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geos.push(g);
    p.parent?.remove(p);
  }
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.SkinnedMesh(merged, material);
  mesh.name = 'botMesh';
  mesh.frustumCulled = false; // posed outside its rest bounds; one bot is a handful of triangles to skip, not worth a wrong cull
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(bones));
  const tris = (merged.index ? merged.index.count : merged.attributes.position.count) / 3;
  root.userData = { joints, look };
  return {
    root,
    mesh,
    joints,
    look,
    tris,
    dispose() {
      merged.dispose();
      material.dispose();
      mesh.skeleton.dispose();
    },
  };
}

const ALERT_OFF = 0.0001;

// ---- poses: functions of time (seconds). Angles in radians, rootY in metres (seated sits the rig down onto the chair).
type V3 = [number, number, number];
interface PoseValues {
  rootY?: number;
  hips?: V3;
  torso?: V3;
  head?: V3;
  shL?: V3;
  shR?: V3;
  elL?: V3;
  elR?: V3;
  hipL?: number;
  hipR?: number;
  knL?: number;
  knR?: number;
  mouthOpen?: number;
  alert?: number;
}
const SEATED = { rootY: DIM.seat + 0.03 - DIM.hipY, hipL: -Math.PI / 2, hipR: -Math.PI / 2, knL: Math.PI / 2, knR: Math.PI / 2 };
const sin = (t: number, period: number, amp: number, phase = 0) => Math.sin(((t + phase) / period) * Math.PI * 2) * amp;

export type PoseName = 'idle' | 'working' | 'talking' | 'needsYou' | 'listening' | 'resting';

export const POSES: Record<PoseName, { period: number; at: (t: number) => PoseValues }> = {
  // seated at the conference table, listening: hands resting forward, head turned to the speaker
  listening: {
    period: 3.4,
    at: (t) => ({ ...SEATED, torso: [0.04, 0, 0], head: [sin(t, 3.4, 0.03), 0.2 + sin(t, 6.8, 0.05), 0], shL: [-0.75, 0, 0.15], shR: [-0.75, 0, -0.15], elL: [-1.2, 0, 0], elR: [-1.2, 0, 0] }),
  },
  // standing, arms relaxed (the break-room wanderer of step 4)
  idle: {
    period: 3.2,
    at: (t) => ({ rootY: 0, torso: [sin(t, 3.2, 0.015), 0, 0], head: [sin(t, 3.2, 0.03, 0.4), sin(t, 6.4, 0.15), 0], shL: [sin(t, 3.2, 0.04), 0, 0.12], shR: [-sin(t, 3.2, 0.04), 0, -0.12], elL: [-0.12, 0, 0], elR: [-0.12, 0, 0] }),
  },
  // seated, hands on the keyboard, looking at the monitor
  working: {
    period: 1.1,
    at: (t) => ({ ...SEATED, torso: [0.1, 0, 0], head: [0.14 + sin(t, 2.2, 0.03), sin(t, 4.4, 0.06), 0], shL: [-1.2, 0, 0.12], shR: [-1.2, 0, -0.12], elL: [-0.8 + sin(t, 1.1, 0.12), 0, 0], elR: [-0.8 + sin(t, 1.1, 0.12, 0.5), 0, 0] }),
  },
  // seated, swivelled toward you, mouth moving, one hand gesturing (hips and head yaw are set toward the viewer by applyPose)
  talking: {
    period: 1.6,
    at: (t) => ({ ...SEATED, hips: [0, 0.6, 0], torso: [0.02, 0, 0], head: [sin(t, 0.8, 0.05), -0.25 + sin(t, 3.2, 0.08), 0], mouthOpen: 1.8 + sin(t, 0.4, 1.5), shL: [-0.5, 0, 0.1], elL: [-1.0, 0, 0], shR: [-0.9 + sin(t, 1.6, 0.18), 0, -0.2], elR: [-0.9 + sin(t, 0.8, 0.25), 0, 0] }),
  },
  // seated upright, right arm up and out to the side (in the frontal plane, so it reads from the front) waving, red "!" above the head
  needsYou: {
    period: 1.4,
    at: (t) => ({ ...SEATED, torso: [-0.03, 0, 0], head: [-0.06, -0.15, 0], alert: 1, shL: [-0.9, 0, 0.1], elL: [-1.1, 0, 0], shR: [-0.15, 0, 2.5], elR: [0, 0, sin(t, 1.4, 0.55)] }),
  },
  // NOT in Design's four: an Idle bot that is still in its chair (until step 4 walks idle bots away). Seated, hands
  // resting on the keyboard without typing, slow breathing, the odd glance. Flagged in the PR for Design.
  resting: {
    period: 6.4,
    at: (t) => ({ ...SEATED, torso: [0.06 + sin(t, 3.2, 0.012), 0, 0], head: [0.06 + sin(t, 3.2, 0.02, 0.4), sin(t, 6.4, 0.22), 0], shL: [-1.15, 0, 0.12], shR: [-1.15, 0, -0.12], elL: [-0.85, 0, 0], elR: [-0.85, 0, 0] }),
  },
};

/** The app's moods (lib/sprites.ts Mood, plus the Needs-you state) to Design's clips (SPEC section 3 table). */
export function poseFor(mood: string): PoseName {
  switch (mood) {
    case 'working':
    case 'thinking':
    case 'sleeping':
      return 'working';
    case 'talking':
    case 'speaking':
      return 'talking';
    case 'error':
    case 'needsYou':
      return 'needsYou';
    case 'listening':
      return 'listening';
    default:
      return 'resting'; // idle, done: standing is for step 4 (walking); in the chair they rest
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface PoseOpts {
  /** 0..1 how far to move toward the pose this frame (1 snaps; the page uses 1 - exp(-12 dt) so a change of state eases). */
  blend?: number;
  /** Talking only: the viewer's bearing in the bot's own frame (radians, 0 = straight ahead, + = the bot's left). The hips swivel toward it (up to 34 degrees) and the head takes the rest. */
  toward?: number;
  /** Asleep: the head drops 0.4 rad (SPEC section 3). */
  asleep?: boolean;
}

/** Put the rig in a pose at time t (seconds). Reduce Motion callers pass t = 0 and blend = 1. */
export function applyPose(bot: Bot3D, name: PoseName, t = 0, o: PoseOpts = {}): Bot3D {
  const k = o.blend ?? 1;
  const p = POSES[name].at(t);
  const J = bot.joints;
  if (name === 'talking' && o.toward !== undefined) {
    const hipsYaw = clamp(o.toward, -0.6, 0.6);
    p.hips = [0, hipsYaw, 0];
    p.head = [p.head![0], clamp(o.toward - hipsYaw, -0.5, 0.5) + (p.head![1] + 0.25), 0];
  }
  if (o.asleep && p.head) p.head = [p.head[0] + 0.4, p.head[1], p.head[2]];
  const ease = (cur: number, to: number) => cur + (to - cur) * k;
  const rot = (j: THREE.Bone | undefined, v: V3) => {
    if (!j) return;
    j.rotation.set(ease(j.rotation.x, v[0]), ease(j.rotation.y, v[1]), ease(j.rotation.z, v[2]));
  };
  J.rig.position.y = ease(J.rig.position.y, p.rootY ?? 0);
  rot(J.hips, p.hips ?? [0, 0, 0]);
  rot(J.torso, p.torso ?? [0, 0, 0]);
  rot(J.head, p.head ?? [0, 0, 0]);
  rot(J.shL, p.shL ?? [0, 0, 0.1]);
  rot(J.shR, p.shR ?? [0, 0, -0.1]);
  rot(J.elL, p.elL ?? [0, 0, 0]);
  rot(J.elR, p.elR ?? [0, 0, 0]);
  rot(J.hipL, [p.hipL ?? 0, 0, 0.03]);
  rot(J.hipR, [p.hipR ?? 0, 0, -0.03]);
  rot(J.knL, [p.knL ?? 0, 0, 0]);
  rot(J.knR, [p.knR ?? 0, 0, 0]);
  J.mouth.scale.y = ease(J.mouth.scale.y, p.mouthOpen ?? 1);
  J.alert.scale.setScalar(ease(J.alert.scale.x, p.alert ? 1 : ALERT_OFF));
  J.alert.position.y = 0.5 + (p.alert ? sin(t, 0.7, 0.015) : 0); // bobs twice a clip, so the clip loops
  return bot;
}

/** Triangles in a whole scene or object (indexed or not), for the budget check. */
export function triCount(obj: THREE.Object3D): number {
  let n = 0;
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.visible) n += ((m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
  });
  return Math.round(n);
}

/** Where a seated bot's root goes and which way it faces (SPEC section 2): the hip point, the root 0.03 m behind the chair centre. Design plane in, three.js world out. */
export function seatPlacement(seat: { x: number; z: number; face: 1 | -1 }): { x: number; z: number; yaw: number } {
  return { x: seat.x, z: -(seat.z - seat.face * 0.03), yaw: Math.atan2(0, -seat.face) };
}
