// The seven dice as solids. Each is only its corners: the faces are found from them, numbered as on
// real dice, and its edges rounded.

import * as THREE from "three";
import type { Kind } from "./style";

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface Face {
  normal: THREE.Vector3;
  /** From the die's middle; the same for every face of a die. */
  distance: number;
  center: THREE.Vector3;
  /** Its corners in order, counterclockwise from outside. */
  corners: number[];
  /** Which way its number stands, and its right. */
  up: THREE.Vector3;
  right: THREE.Vector3;
  /** Of the circles around it and within it. */
  outer: number;
  inner: number;
  /** What it counts for: on a d4 when it's the face below, otherwise when it's on top. */
  value: number;
}
export interface Shape {
  corners: THREE.Vector3[];
  faces: Face[];
}

/** From the middle to a corner. */
const SIZE: Record<Kind, number> = { d4: 1.38, d6: 1.3, d8: 1.25, d10: 1.28, d12: 1.3, d20: 1.42, d100: 1.28 };

function cornersOf(kind: Kind): THREE.Vector3[] {
  const p = (1 + Math.sqrt(5)) / 2;
  const q = 1 / p;
  const s = [1, -1];
  const cube = () => s.flatMap((x) => s.flatMap((y) => s.map((z) => V3(x, y, z))));
  switch (kind) {
    case "d4": return [V3(1, 1, 1), V3(1, -1, -1), V3(-1, 1, -1), V3(-1, -1, 1)];
    case "d6": return cube();
    case "d8": return s.flatMap((a) => [V3(a, 0, 0), V3(0, a, 0), V3(0, 0, a)]);
    case "d12": return [...cube(), ...s.flatMap((a) => s.flatMap((b) => [V3(0, a * q, b * p), V3(a * q, b * p, 0), V3(b * p, 0, a * q)]))];
    case "d20": return s.flatMap((a) => s.flatMap((b) => [V3(0, a, b * p), V3(a, b * p, 0), V3(b * p, 0, a)]));
    default: {
      // Two points and a zigzag of ten between them, at the height that makes the kites flat.
      const c = Math.cos(Math.PI / 5);
      const top = 1.08;
      const y = (top * (1 - c)) / (1 + c);
      return [V3(0, top, 0), V3(0, -top, 0), ...Array.from({ length: 10 }, (_, i) => V3(Math.cos((i * Math.PI) / 5), i % 2 ? y : -y, Math.sin((i * Math.PI) / 5)))];
    }
  }
}

/** In order around `axis`, counterclockwise from outside. */
function around<T>(list: T[], axis: THREE.Vector3, at: (x: T) => THREE.Vector3): T[] {
  const u = V3(axis.y, axis.z, -axis.x).cross(axis).normalize();
  const v = axis.clone().cross(u);
  const angle = (x: T) => Math.atan2(at(x).dot(v), at(x).dot(u));
  return [...list].sort((a, b) => angle(a) - angle(b));
}

const shapes = new Map<Kind, Shape>();
export function shapeOf(kind: Kind): Shape {
  const known = shapes.get(kind);
  if (known) return known;
  const corners = cornersOf(kind);
  const reach = Math.max(...corners.map((v) => v.length()));
  for (const v of corners) v.multiplyScalar(SIZE[kind] / reach);

  // Any three corners with all the others on one side lie on a face.
  const faces: Face[] = [];
  for (let i = 0; i < corners.length; i++) for (let j = i + 1; j < corners.length; j++) for (let k = j + 1; k < corners.length; k++) {
    const normal = corners[j].clone().sub(corners[i]).cross(corners[k].clone().sub(corners[i]));
    if (normal.length() < 1e-4) continue;
    normal.normalize();
    if (normal.dot(corners[i]) < 0) normal.negate();
    const distance = normal.dot(corners[i]);
    if (corners.some((v) => v.dot(normal) > distance + 1e-4) || faces.some((f) => f.normal.dot(normal) > 0.999)) continue;
    const on = corners.map((_, x) => x).filter((x) => corners[x].dot(normal) > distance - 1e-4);
    const center = on.reduce((a, x) => a.add(corners[x]), V3(0, 0, 0)).divideScalar(on.length);
    const ring = around(on, normal, (x) => corners[x].clone().sub(center));
    // Numbers stand towards a corner, except on a d6 (an edge) and the d10s (the point).
    const up = corners[ring[0]].clone();
    if (kind === "d6") up.add(corners[ring[1]]).divideScalar(2);
    if (kind === "d10" || kind === "d100") up.set(0, Math.sign(normal.y) * 9, 0);
    up.sub(center).projectOnPlane(normal).normalize();
    const edge = (x: number, n: number) => new THREE.Line3(corners[x], corners[ring[(n + 1) % ring.length]]).closestPointToPoint(center, true, V3(0, 0, 0)).distanceTo(center);
    faces.push({
      normal, distance, center, corners: ring, up, right: up.clone().cross(normal),
      outer: Math.max(...ring.map((x) => corners[x].distanceTo(center))), inner: Math.min(...ring.map(edge)), value: 0,
    });
  }
  number(kind, faces, corners);
  const shape = { corners, faces };
  shapes.set(kind, shape);
  return shape;
}

/** Opposite faces add up as on real dice, and high numbers are spread out evenly. */
function number(kind: Kind, faces: Face[], corners: THREE.Vector3[]) {
  if (kind === "d4") {
    // The corner that points up, which is the one this face hasn't got.
    for (const f of faces) f.value = 1 + corners.findIndex((_, i) => !f.corners.includes(i));
    return;
  }
  const pairs = faces.flatMap((f, i) => {
    const j = faces.findIndex((g) => g.normal.dot(f.normal) < -0.999);
    return i < j ? [[i, j]] : [];
  });
  const ten = kind === "d10" || kind === "d100";
  const low = ten ? 0 : 1;
  const sum = ten ? 9 : faces.length + 1;
  // The best of many shuffles; seeded, so a die is always numbered the same.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const touching = corners.map((_, v) => faces.flatMap((f, i) => (f.corners.includes(v) ? [i] : [])));
  let best: number[] = [];
  let least = Infinity;
  for (let t = 0; t < 600; t++) {
    const order = pairs.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const value: number[] = [];
    order.forEach((p, k) => {
      const [a, b] = random() < 0.5 ? pairs[p] : [pairs[p][1], pairs[p][0]];
      value[a] = low + k;
      value[b] = sum - low - k;
    });
    const uneven = touching.reduce((n, at) => n + (at.reduce((a, i) => a + value[i], 0) / at.length - sum / 2) ** 2, 0);
    if (uneven < least) [least, best] = [uneven, value];
  }
  faces.forEach((f, i) => (f.value = kind === "d100" ? best[i] * 10 : best[i]));
}

/** The numbers are on a square sheet of this many cells across; the first cell is empty, for the edges. */
export const sheetCells = (kind: Kind) => Math.ceil(Math.sqrt(shapeOf(kind).faces.length + 1));
/** A cell's half width, in radii of its face. */
export const CELL = 1.05;

/** How far the edges are rounded, from a style's percentage. */
const radius = (kind: Kind, round: number) => shapeOf(kind).faces[0].distance * (0.03 + 0.0031 * round);
/** The die's corners drawn in, to be padded with a ball of this radius: what the physics rolls. */
export function hullOf(kind: Kind, round: number) {
  const { corners, faces } = shapeOf(kind);
  const r = radius(kind, round);
  return { points: new Float32Array(corners.flatMap((v) => v.clone().multiplyScalar(1 - r / faces[0].distance).toArray())), radius: r };
}

const slerp = (a: THREE.Vector3, b: THREE.Vector3, t: number) => {
  const w = a.angleTo(b);
  return w < 1e-5 ? a.clone() : a.clone().multiplyScalar(Math.sin((1 - t) * w) / Math.sin(w)).addScaledVector(b, Math.sin(t * w) / Math.sin(w));
};
const STEPS = 5;
const geometries = new Map<string, THREE.BufferGeometry>();

/** The same solid to draw: flat faces, edges that are strips of a cylinder, corners that are pieces of a ball. */
export function geometryOf(kind: Kind, round: number): THREE.BufferGeometry {
  const key = `${kind} ${round}`;
  const known = geometries.get(key);
  if (known) return known;
  const { corners, faces } = shapeOf(kind);
  const r = radius(kind, round);
  const inner = corners.map((v) => v.clone().multiplyScalar(1 - r / faces[0].distance));
  const grid = sheetCells(kind);
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  type Point = [from: THREE.Vector3, normal: THREE.Vector3, uv?: [number, number]];
  const empty: [number, number] = [0.5 / grid, 1 - 0.5 / grid];
  const triangle = (...points: [Point, Point, Point]) => {
    const at = points.map(([o, n]) => o.clone().addScaledVector(n, r));
    const facing = at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0]));
    if (facing.lengthSq() < 1e-14) return;
    for (const i of facing.dot(points[0][1]) > 0 ? [0, 1, 2] : [0, 2, 1]) {
      position.push(...at[i].toArray());
      normal.push(...points[i][1].toArray());
      uv.push(...(points[i][2] ?? empty));
    }
  };
  faces.forEach((f, fi) => {
    const x = ((fi + 1) % grid) + 0.5;
    const y = Math.floor((fi + 1) / grid) + 0.5;
    const at = (i: number): Point => {
      const p = inner[i].clone().sub(f.center);
      return [inner[i], f.normal, [(x + p.dot(f.right) / f.outer / CELL / 2) / grid, 1 - (y - p.dot(f.up) / f.outer / CELL / 2) / grid]];
    };
    for (let i = 1; i < f.corners.length - 1; i++) triangle(at(f.corners[0]), at(f.corners[i]), at(f.corners[i + 1]));
    f.corners.forEach((a, i) => {
      const b = f.corners[(i + 1) % f.corners.length];
      const g = faces.findIndex((x) => x !== f && x.corners.includes(a) && x.corners.includes(b));
      if (g < fi) return;
      for (let k = 0; k < STEPS; k++) {
        const m = slerp(f.normal, faces[g].normal, k / STEPS);
        const n = slerp(f.normal, faces[g].normal, (k + 1) / STEPS);
        triangle([inner[a], m], [inner[b], m], [inner[b], n]);
        triangle([inner[a], m], [inner[b], n], [inner[a], n]);
      }
    });
  });
  corners.forEach((v, vi) => {
    const axis = v.clone().normalize();
    const ring = around(faces.filter((f) => f.corners.includes(vi)).map((f) => f.normal), axis, (n) => n);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const at = (j: number, k: number): Point => [inner[vi], axis.clone().lerp(slerp(a, b, k / STEPS), j / STEPS).normalize()];
      for (let j = 0; j < STEPS; j++) for (let k = 0; k < STEPS; k++) {
        triangle(at(j, k), at(j + 1, k), at(j + 1, k + 1));
        triangle(at(j, k), at(j + 1, k + 1), at(j, k + 1));
      }
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometries.set(key, g);
  return g;
}
