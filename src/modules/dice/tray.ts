// The dice on screen: a see-through canvas the size of the window, where only the dice and their
// shadows are drawn. Nothing runs while there are no dice.

import * as THREE from "three";
import { knock } from "./knock";
import { DieMaterial } from "./material";
import { type Bounds, STEP, type Throw, startPhysics, startThrow } from "./physics";
import { type Group, keptIndex, readTable, tableDice } from "./pool";
import { geometryOf } from "./shapes";
import { type DiceLook, KINDS, type Kind, SETS, styleOf } from "./style";

/** Materials that keep the shaders compiled. */
const kept: DieMaterial[] = [];
const FADE_MS = 350;
/** A unit of the table on screen, for dice at their normal size. */
const UNIT_PX = 44;
/** The camera leans back this far, to show some of the sides. */
const TILT = 0.24;

interface Die { kind: Kind; group: number; index: number; mesh: THREE.Mesh<THREE.BufferGeometry, DieMaterial>; glow: boolean }
export interface ThrowOptions { look: DiceLook; size: number; sound: boolean; /** Lands at once. */ land: boolean }

export async function createTray() {
  await startPhysics();
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  gl.setClearColor(0, 0);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 300);
  scene.environment = lamps(gl);
  scene.environmentIntensity = 0.75;
  // From the viewer's side, so it doesn't mirror in the faces that point up.
  const sun = new THREE.DirectionalLight("#fff0dc", 2.6);
  sun.position.set(-12, 27, 15).setLength(40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.34 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Compiled while nobody's waiting, on a die that's then taken away, so the first roll doesn't stutter.
  for (const style of [SETS.Ember, { ...SETS.Ember, finish: "pearl" } as const]) {
    const material = new DieMaterial();
    material.envMap = scene.environment;
    material.dress("d6", style);
    const die = new THREE.Mesh(geometryOf("d6", style.round), material);
    die.castShadow = die.receiveShadow = true;
    scene.add(die);
    camera.position.set(0, 20, 5);
    camera.lookAt(0, 0, 0);
    await gl.compileAsync(scene, camera);
    gl.render(scene, camera);
    scene.remove(die);
    // Not disposed: the compiled shader goes with the last material that uses it.
    kept.push(material);
  }

  let dice: Die[] = [];
  let thrown: Throw | null = null;
  let landed: (() => void) | null = null;
  let began = 0;
  let land = false;
  let size = 100;
  let fading: number | undefined;
  let frame = 0;
  let last = 0;
  let owed = 0;

  /** Fits the camera to the window. Dice keep their size on screen, and shrink only when there isn't room for them all. */
  function fit(count: number): Bounds {
    const width = innerWidth;
    const height = innerHeight;
    camera.aspect = width / height;
    const fitted = Math.max(height / ((UNIT_PX * size) / 100), 4.6 * Math.sqrt(count / camera.aspect), 9 / camera.aspect);
    gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    gl.setSize(width, height, false);
    for (let zoom = 1; ; zoom *= 1.06) {
      const view = fitted * zoom;
      const away = view / 2 / Math.tan((camera.fov * Math.PI) / 360);
      camera.position.set(0, away * Math.cos(TILT), away * Math.sin(TILT));
      camera.far = away * 3;
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const onFloor = (x: number, y: number) => {
        const ray = new THREE.Vector3(x, y, 0.5).unproject(camera).sub(camera.position);
        return camera.position.clone().addScaledVector(ray, -camera.position.y / ray.y);
      };
      const near = onFloor(1, -1);
      const bounds = { x: near.x - 0.8, near: near.z - 0.8, far: onFloor(1, 1).z + 1.6 };
      // After the window got smaller, or the dice bigger, some of them may lie outside it.
      const out = dice.some(({ mesh: { position: p } }) => Math.abs(p.x) > bounds.x || p.z > bounds.near || p.z < bounds.far);
      if (out && zoom < 4) continue;
      const reach = Math.hypot(view, view * camera.aspect) / 2 + 2;
      const c = sun.shadow.camera;
      Object.assign(c, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: 90 });
      c.updateProjectionMatrix();
      return bounds;
    }
  }

  function place(now: number) {
    // They grow as they leave the hand, so they don't pop up out of nothing.
    const scale = land ? 1 : Math.min(1, 0.35 + (now - began) / 160);
    dice.forEach(({ mesh }, i) => {
      const body = thrown!.bodies[i];
      mesh.position.copy(body.translation());
      mesh.quaternion.copy(body.rotation());
      mesh.scale.setScalar(scale);
    });
  }

  function draw(now: number) {
    frame = 0;
    if (!thrown) return gl.render(scene, camera);
    owed += Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    for (; owed >= STEP && !thrown.done; owed -= STEP) thrown.step();
    if (thrown.done) owed = 0;
    place(now);
    for (const d of dice) d.mesh.material.u.uGlow.value = d.glow ? 0.55 + 0.45 * Math.sin(now / 260) : 0;
    gl.render(scene, camera);
    // Once they lie still, only a glowing die still moves.
    if (!thrown.done || now - began < 200 || dice.some((d) => d.glow)) wake();
    if (thrown.done) landed?.();
  }
  const wake = () => { frame ||= requestAnimationFrame(draw); };

  /** Lands the dice that are still in the air, now. */
  function finish() {
    if (!thrown || thrown.done) return;
    land = true;
    while (!thrown.done) thrown.step();
    place(performance.now());
    wake();
    landed?.();
  }

  function clear() {
    finish();
    clearTimeout(fading);
    for (const { mesh } of dice) {
      scene.remove(mesh);
      mesh.material.dispose();
    }
    dice = [];
    thrown?.free();
    thrown = null;
    wake();
  }

  addEventListener("resize", () => {
    if (!thrown) return;
    finish();
    fit(dice.length);
    wake();
  });

  return {
    canvas,
    finish,
    clear,
    /** Clears them away softly. */
    fade() {
      if (!thrown?.done) return;
      clearTimeout(fading);
      canvas.style.transition = `opacity ${FADE_MS}ms`;
      canvas.style.opacity = "0";
      fading = window.setTimeout(clear, FADE_MS);
    },

    /** Throws a pool over the window and resolves with each die's value once they lie still. Null when these can't be thrown. */
    async throwDice(groups: Group[], o: ThrowOptions): Promise<number[][] | null> {
      const table = tableDice(groups);
      if (!table) return null;
      clear();
      canvas.style.transition = "";
      canvas.style.opacity = "1";
      size = o.size;
      const order = table.map((d) => [Math.random(), d] as const).sort((a, b) => a[0] - b[0]).map(([, d]) => d);
      const bounds = fit(order.length);
      thrown = startThrow(order.map(({ kind }) => ({ kind, round: styleOf(o.look, kind).round })), bounds, (force, kind) => o.sound && !land && knock(force, kind));
      dice = order.map((d) => {
        const style = styleOf(o.look, d.kind);
        const material = new DieMaterial();
        material.envMap = scene.environment;
        material.dress(d.kind, style);
        material.u.uSeed.value = Math.random() * 40;
        const mesh = new THREE.Mesh(geometryOf(d.kind, style.round), material);
        mesh.castShadow = mesh.receiveShadow = true;
        scene.add(mesh);
        return { ...d, mesh, glow: false };
      });
      land = false;
      owed = 0;
      began = last = performance.now();
      const still = new Promise<void>((done) => { landed = () => { landed = null; done(); }; });
      // Before the promise is awaited, as it may be cleared or finished by then.
      const mine = thrown;
      let values: number[][] = [];
      const read = still.then(() => values);
      const settle = landed!;
      landed = () => {
        values = readTable(groups, order, mine.values());
        for (const d of dice) {
          const g = groups[d.group];
          const counts = !g.keep || keptIndex(g.keep, values[d.group]) === d.index;
          d.mesh.material.u.uDim.value = counts ? 0 : 1;
          d.glow = counts && g.sides === 20 && values[d.group][d.index] === 20;
        }
        wake();
        settle();
      };
      if (o.land) finish();
      wake();
      return read;
    },

    /** Draws a look's numbers and shapes ahead of the first roll, a die at a time. */
    async prepare(look: DiceLook) {
      for (const kind of KINDS) {
        const style = styleOf(look, kind);
        geometryOf(kind, style.round);
        kept[0].dress(kind, style);
        gl.initTexture(kept[0].bumpMap!);
        await new Promise((next) => setTimeout(next, 30));
      }
    },

    /** Shows a changed look on the dice that are out. */
    restyle(look: DiceLook, newSize: number) {
      if (!thrown?.done) return;
      for (const { mesh, kind } of dice) {
        const style = styleOf(look, kind);
        mesh.material.dress(kind, style);
        mesh.geometry = geometryOf(kind, style.round);
      }
      if (newSize !== size) {
        size = newSize;
        fit(dice.length);
      }
      wake();
    },
  };
}
export type Tray = Awaited<ReturnType<typeof createTray>>;

/** Lamps low around the table and a dim ceiling: faces that point up stay readable, and edges still catch light. */
function lamps(gl: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  const glow = (color: string, strength: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide });
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), glow("#8d93a3", 0.55)));
  for (const [angle, strength, width, color] of [[0.6, 9, 6, "#fff1dd"], [2.5, 6, 5, "#dbe6ff"], [4.1, 10, 7, "#fff6ea"], [5.4, 5, 4, "#ffe3c4"]] as const) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(width, 5), glow(color, strength));
    lamp.position.set(Math.cos(angle) * 12, 5.5, Math.sin(angle) * 12);
    lamp.lookAt(0, 0, 0);
    room.add(lamp);
  }
  return new THREE.PMREMGenerator(gl).fromScene(room, 0.03).texture;
}
