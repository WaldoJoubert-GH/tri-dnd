// One die on its own, for the dice menu and the panel that changes the dice.

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { DieMaterial } from "./material";
import { geometryOf, shapeOf } from "./shapes";
import { type DieStyle, type Kind, SETS } from "./style";

type Studio = { gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; die: THREE.Mesh<THREE.BufferGeometry, DieMaterial> };
let studio: Studio;
/** Once, before any portrait. Throws when this computer can't draw them. */
export async function openStudio() {
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.62;
  const key = new THREE.DirectionalLight("#fff0dc", 2.4);
  key.position.set(-3, 5, 5);
  const die = new THREE.Mesh(geometryOf("d20", 0), new DieMaterial());
  scene.add(key, die);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
  die.material.dress("d20", SETS.Ember);
  await gl.compileAsync(scene, camera);
  studio = { gl, scene, camera, die };
}

const TIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, -0.34, 0.06));
/** Its highest number to the viewer, tipped to show some sides. */
export function pose(kind: Kind) {
  const { faces } = shapeOf(kind);
  const f = kind === "d4" ? faces[0] : faces.reduce((a, b) => (b.value > a.value ? b : a));
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.right, f.up, f.normal)).invert().premultiply(TIP);
}
/** Turns it as seen by the viewer, in radians. */
export const turn = (q: THREE.Quaternion, x: number, y: number) => q.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, 0))).normalize();

/** Draws it at the canvas's own size. */
export function portrait(canvas: HTMLCanvasElement, kind: Kind, style: DieStyle, q = pose(kind)) {
  const { gl, scene, camera, die } = studio;
  die.material.dress(kind, style);
  die.geometry = geometryOf(kind, style.round);
  die.quaternion.copy(q);
  gl.setSize(canvas.width, canvas.height, false);
  camera.aspect = canvas.width / canvas.height;
  camera.position.z = 7.1;
  camera.updateProjectionMatrix();
  gl.render(scene, camera);
  const x = canvas.getContext("2d")!;
  x.clearRect(0, 0, canvas.width, canvas.height);
  x.drawImage(gl.domElement, 0, 0);
}
