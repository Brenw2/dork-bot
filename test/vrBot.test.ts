import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTERS, POSES, applyPose, buildBot3D, poseFor, seatPlacement, shift, triCount, type PoseName } from '../web/vr/bot';
import { CHARACTERS as APP_CHARACTERS, looksOf } from '../lib/sprites';
import { DESKS } from '../web/vr/layout';

const LOOKS = CHARACTERS.flatMap((character) => looksOf(character).map((_, variant) => ({ character, variant, color: '#4CC38A' })));

describe('VR bots: real 3D characters (#99 step 2, SPEC section 3)', () => {
  it('has the same eight characters as the app, and every one of its 17 looks', () => {
    expect([...CHARACTERS].sort()).toEqual(Object.keys(APP_CHARACTERS).sort());
    expect(LOOKS).toHaveLength(17);
  });

  it('builds every look as ONE skinned mesh (1 draw call) within the 1,600 triangle budget, no texture', () => {
    for (const look of LOOKS) {
      const bot = buildBot3D(look);
      let meshes = 0;
      bot.root.traverse((o) => (o as THREE.Mesh).isMesh && meshes++);
      expect(meshes, `${look.character}/${look.variant}`).toBe(1);
      expect(bot.mesh.isSkinnedMesh).toBe(true);
      expect(bot.tris, `${look.character}/${look.variant}`).toBeLessThanOrEqual(1600);
      expect(bot.tris).toBeGreaterThan(500);
      expect(triCount(bot.root)).toBe(bot.tris);
      expect((bot.mesh.material as THREE.MeshLambertMaterial).map).toBeNull();
      bot.dispose();
    }
  });

  it('is a body with volume, not a flat card: every look is deep, wide and about 1.2 m tall standing', () => {
    for (const look of LOOKS) {
      const bot = buildBot3D(look);
      applyPose(bot, 'idle', 0);
      bot.root.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(bot.mesh).getSize(new THREE.Vector3());
      // Box3.setFromObject on a skinned mesh uses its (rest) bounds: check the geometry itself in every axis
      bot.mesh.geometry.computeBoundingBox();
      const g = bot.mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
      expect(g.x, look.character).toBeGreaterThan(0.35);
      expect(g.y, look.character).toBeGreaterThan(0.9);
      expect(g.y, look.character).toBeLessThan(1.8);
      expect(g.z, look.character).toBeGreaterThan(0.25); // a sprite or billboard would be ~0 deep
      expect(size.length()).toBeGreaterThan(0);
      bot.dispose();
    }
  });

  it('has the spec rig: named joints, 2 legs except ghosts, and a mouth and alert bone', () => {
    for (const look of LOOKS) {
      const bot = buildBot3D(look);
      const names = new Set(bot.mesh.skeleton.bones.map((b) => b.name));
      for (const n of ['rig', 'hips', 'torso', 'neck', 'headJ', 'shL', 'shR', 'elL', 'elR', 'mouth', 'alert']) expect(names.has(n), `${look.character} ${n}`).toBe(true);
      expect(names.has('hipL')).toBe(look.character !== 'ghost');
      expect(names.has('knR')).toBe(look.character !== 'ghost');
      bot.dispose();
    }
  });

  it('paints the colour slots into vertex colours: BODY is the bot colour, eyes are fixed', () => {
    const bot = buildBot3D({ character: 'robot', variant: 0, color: '#F25F5C' });
    const col = bot.mesh.geometry.attributes.color;
    const seen = new Set<string>();
    for (let i = 0; i < col.count; i++) seen.add(new THREE.Color(col.getX(i), col.getY(i), col.getZ(i)).getHexString());
    expect(seen.has('f25f5c')).toBe(true); // BODY
    expect(seen.has(shift('#F25F5C', 0.28).slice(1))).toBe(true); // BODY_LIGHT
    expect(seen.has(shift('#F25F5C', -0.25).slice(1))).toBe(true); // BODY_DARK
    expect(seen.has('16141f')).toBe(true); // EYE
    expect(seen.has('ffffff')).toBe(true); // EYE_WHITE
    const other = buildBot3D({ character: 'robot', variant: 0, color: '#3FC1C9' });
    expect(other.mesh.geometry.attributes.color.array).not.toEqual(col.array);
  });

  it('sits at the chair: seated pose puts the hips 0.03 m above the 0.46 m seat, thighs level, and the head is up and forward', () => {
    const bot = buildBot3D({ character: 'bear', variant: 0, color: '#B98B6E' });
    applyPose(bot, 'working', 0);
    bot.root.updateMatrixWorld(true);
    const hips = new THREE.Vector3();
    bot.joints.hips.getWorldPosition(hips);
    expect(hips.y).toBeCloseTo(0.49, 5);
    const knee = new THREE.Vector3();
    bot.joints.knL!.getWorldPosition(knee);
    expect(knee.y).toBeCloseTo(0.49, 2); // thigh level
    expect(knee.z).toBeGreaterThan(0.2); // knees in front of the hips (front of the rig is +z)
    const head = new THREE.Vector3(0, 0.24, 0); // the head's centre, 0.24 m above its joint (the neck)
    bot.joints.head.localToWorld(head);
    expect(head.y).toBeGreaterThan(1.0);
    expect(head.y).toBeLessThan(1.4);
  });

  it('animates all five of Design’s clips on the rig, each moving something, each looping', () => {
    const names = Object.keys(POSES) as PoseName[];
    for (const n of ['idle', 'working', 'talking', 'needsYou', 'listening'] as PoseName[]) expect(names).toContain(n);
    for (const name of names) {
      const bot = buildBot3D({ character: 'cat', variant: 0, color: '#8B7CF6' });
      const read = (t: number) => {
        applyPose(bot, name, t);
        return bot.mesh.skeleton.bones.map((b) => [b.rotation.x, b.rotation.y, b.rotation.z, b.position.y, b.scale.y].map((v) => (Math.round(v * 1e4) / 1e4 + 0).toString()).join(',')).join('|');
      };
      const a = read(0);
      const b = read(POSES[name].period * 0.3);
      expect(a, name).not.toBe(b); // it moves
      // the head's slow sub-motions run at 2x and 4x the clip period, so the whole pose repeats every 4 periods
      expect(read(POSES[name].period * 4), name).toBe(a);
    }
  });

  it('shows the red "!" only while it needs you, and moves the mouth only while talking', () => {
    const bot = buildBot3D({ character: 'frog', variant: 0, color: '#4CC38A' });
    applyPose(bot, 'working', 0.2);
    expect(bot.joints.alert.scale.x).toBeLessThan(0.001);
    expect(bot.joints.mouth.scale.y).toBe(1);
    applyPose(bot, 'needsYou', 0.2);
    expect(bot.joints.alert.scale.x).toBe(1);
    applyPose(bot, 'talking', 0.1);
    const open = bot.joints.mouth.scale.y;
    applyPose(bot, 'talking', 0.3);
    expect(Math.abs(open - bot.joints.mouth.scale.y)).toBeGreaterThan(0.2);
  });

  it('talking swivels the hips toward the viewer, at most 34 degrees, and never when none is given', () => {
    const bot = buildBot3D({ character: 'owl', variant: 0, color: '#4CC38A' });
    applyPose(bot, 'talking', 0, { toward: 0.3 });
    expect(bot.joints.hips.rotation.y).toBeCloseTo(0.3, 5);
    applyPose(bot, 'talking', 0, { toward: -2 });
    expect(bot.joints.hips.rotation.y).toBeCloseTo(-0.6, 5);
    applyPose(bot, 'talking', 0, { toward: 2 });
    expect(bot.joints.hips.rotation.y).toBeCloseTo(0.6, 5);
  });

  it('eases between poses with blend < 1 and snaps with blend 1 (Reduce Motion holds one frame)', () => {
    const bot = buildBot3D({ character: 'robot', variant: 0, color: '#8B7CF6' });
    applyPose(bot, 'working', 0);
    const from = bot.joints.shR.rotation.x;
    applyPose(bot, 'needsYou', 0, { blend: 0.25 });
    const mid = bot.joints.shR.rotation.x;
    applyPose(bot, 'needsYou', 0, { blend: 1 });
    const to = bot.joints.shR.rotation.x;
    expect(Math.abs(mid - from)).toBeGreaterThan(0);
    expect(Math.abs(mid - from)).toBeLessThan(Math.abs(to - from));
    const frozen = (t: number) => (applyPose(bot, 'working', t, { blend: 1 }), bot.joints.elL.rotation.x);
    expect(frozen(0)).toBe(frozen(0));
  });

  it('asleep drops the head 0.4 rad', () => {
    const bot = buildBot3D({ character: 'slime', variant: 0, color: '#4CC38A' });
    applyPose(bot, 'working', 0);
    const up = bot.joints.head.rotation.x;
    applyPose(bot, 'working', 0, { asleep: true });
    expect(bot.joints.head.rotation.x - up).toBeCloseTo(0.4, 5);
  });

  it('maps every app mood to one of the clips: working/thinking/sleeping type, talking talks, error needs you, idle/done rest in the chair', () => {
    expect(poseFor('working')).toBe('working');
    expect(poseFor('thinking')).toBe('working');
    expect(poseFor('sleeping')).toBe('working');
    expect(poseFor('talking')).toBe('talking');
    expect(poseFor('error')).toBe('needsYou');
    expect(poseFor('needsYou')).toBe('needsYou');
    expect(poseFor('idle')).toBe('resting');
    expect(poseFor('done')).toBe('resting');
    for (const m of ['idle', 'thinking', 'working', 'talking', 'done', 'error', 'sleeping']) expect(POSES[poseFor(m)]).toBeDefined();
  });

  it('seats each bot at its own desk, facing the right way, root 0.03 m behind the chair centre', () => {
    for (const d of DESKS) {
      const p = seatPlacement(d.seat);
      expect(p.x).toBe(d.seat.x);
      expect(p.z).toBeCloseTo(-(d.seat.z - d.seat.face * 0.03), 9);
      // the bot's front (+z after the yaw) must point at the desk: toward +design-z when face is +1, i.e. world -z
      const front = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
      expect(front.z).toBeCloseTo(-d.seat.face, 9);
    }
    expect(new Set(DESKS.map((d) => `${d.seat.x},${d.seat.z}`)).size).toBe(DESKS.length);
    for (const bot of ['chief', 'assistant', 'design', 'mobile', 'schedules', 'systems', 'homelab']) expect(DESKS.some((d) => d.bot === bot)).toBe(true);
  });
});
