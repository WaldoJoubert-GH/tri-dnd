// One throw of the dice: they tumble in an open box the size of the window, and what lands up is the
// roll. Every die starts at an even random turn, which is what makes it fair.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { hullOf, shapeOf } from "./shapes";
import type { Kind } from "./style";

export const startPhysics = () => RAPIER.init();

export const STEP = 1 / 120;
const GRAVITY = 75;
/** Between dice as they're let go. */
const GAP = 2.95;
/** After this many steps it's read as it lies. Only a die that can't come to rest gets there. */
const MOST_STEPS = 1400;
const MOST_RETRIES = 8;

/** The floor on screen: `x` either way from the middle, and z from `far` to `near`. */
export interface Bounds { x: number; near: number; far: number }

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const between = (a: number, b: number) => a + random() * (b - a);

/** An even random turn (Shoemake). */
function anyTurn() {
  const a = random();
  const b = random() * 2 * Math.PI;
  const c = random() * 2 * Math.PI;
  const p = Math.sqrt(1 - a);
  const q = Math.sqrt(a);
  return { x: p * Math.sin(b), y: p * Math.cos(b), z: q * Math.sin(c), w: q * Math.cos(c) };
}
const anySpin = () => ({ x: between(-22, 22), y: between(-14, 14), z: between(-22, 22) });

/** The value of the face that's up, and how flat the die lies: 1 is flat. */
function read(kind: Kind, body: RAPIER.RigidBody) {
  const r = body.rotation();
  const turn = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  let value = 0;
  let flat = -2;
  for (const f of shapeOf(kind).faces) {
    const y = f.normal.clone().applyQuaternion(turn).y * (kind === "d4" ? -1 : 1);
    if (y > flat) [flat, value] = [y, f.value];
  }
  return { value, flat };
}

export interface Thrown { kind: Kind; round: number }

/** Throws them in from the left. Free it when its dice are off the table. */
export function startThrow(dice: Thrown[], bounds: Bounds, onKnock?: (force: number, kind: Kind) => void) {
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP;
  const wall = (hx: number, hy: number, hz: number, x: number, y: number, z: number, friction: number, bounce: number) =>
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(friction).setRestitution(bounce));
  const { x, near, far } = bounds;
  wall(200, 5, 200, 0, -5, 0, 0.55, 0.32);
  for (const side of [1, -1]) wall(5, 100, 200, side * (x + 5), 95, 0, 0.1, 0.6);
  wall(200, 100, 5, 0, 95, near + 5, 0.1, 0.6);
  wall(200, 100, 5, 0, 95, far - 5, 0.1, 0.6);

  const rows = Math.max(1, Math.min(Math.floor((near - far - 1) / GAP), Math.ceil(Math.sqrt(dice.length) * 1.3)));
  const half = ((rows - 1) / 2) * GAP;
  const middle = Math.min(near - half - 1.6, Math.max(far + half + 1.6, near - 3 - half - random() * 3));
  const speed = Math.min(34, Math.max(9, x / 0.62));
  const bodies = dice.map(({ kind, round }, i) => {
    const column = Math.floor(i / rows);
    const inColumn = Math.min(rows, dice.length - column * rows);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(-x + 1.7, 2.6 + column * GAP, middle + ((i % rows) - (inColumn - 1) / 2) * GAP)
        .setLinvel(between(0.8, 1.15) * speed, between(-3, 4), -between(0.05, 0.5) * speed)
        .setRotation(anyTurn()).setAngvel(anySpin()).setAngularDamping(0.25).setCcdEnabled(true),
    );
    const { points, radius } = hullOf(kind, round);
    const hull = RAPIER.ColliderDesc.roundConvexHull(points, radius) ?? RAPIER.ColliderDesc.ball(radius);
    world.createCollider(hull.setDensity(1).setFriction(0.35).setRestitution(0.38), body);
    return body;
  });

  const before = dice.map(() => ({ x: 0, y: 0, z: 0 }));
  let done = false;
  let calm = 0;
  let steps = 0;
  let retries = 0;
  /** Against something, or on top of another die. */
  const leaning = (i: number) => read(dice[i].kind, bodies[i]).flat < 0.985 || bodies[i].translation().y > shapeOf(dice[i].kind).faces[0].distance + 0.15;

  return {
    bodies,
    get done() { return done; },
    step() {
      if (done) return;
      world.step();
      steps++;
      let still = true;
      bodies.forEach((b, i) => {
        const v = b.linvel();
        const w = b.angvel();
        const knock = Math.hypot(v.x - before[i].x, v.y - before[i].y + GRAVITY * STEP, v.z - before[i].z);
        if (knock > 3.2 && steps > 1) onKnock?.(knock, dice[i].kind);
        before[i] = v;
        if (Math.hypot(v.x, v.y, v.z) > 0.12 || Math.hypot(w.x, w.y, w.z) > 0.18) still = false;
      });
      calm = still ? calm + 1 : 0;
      if (calm <= 10 && steps < MOST_STEPS) return;
      const again = bodies.filter((_, i) => leaning(i));
      if (!again.length || retries++ >= MOST_RETRIES) return void (done = true);
      // As at a table, a die that doesn't lie flat is thrown again.
      again.forEach((b, i) => {
        const p = b.translation();
        b.setTranslation({ x: p.x * 0.7, y: 5 + 3 * i, z: p.z * 0.7 }, true);
        b.setRotation(anyTurn(), true);
        b.setLinvel({ x: between(-10, 10), y: 0, z: between(-10, 10) }, true);
        b.setAngvel(anySpin(), true);
      });
      calm = steps = 0;
    },
    values: () => dice.map((d, i) => read(d.kind, bodies[i]).value),
    leaning: () => bodies.some((_, i) => leaning(i)),
    free: () => world.free(),
  };
}
export type Throw = ReturnType<typeof startThrow>;
