// What the dice are made of: the numbers, drawn on one sheet per kind of die, and a material whose
// pattern runs through the solid, so it meets at the edges and shows depth.

import * as THREE from "three";
import { CELL, sheetCells, shapeOf } from "./shapes";
import { type DieStyle, FINISHES, type Kind, PATTERNS } from "./style";

const FONT: Record<DieStyle["font"], string> = {
  classic: '600 1em "Palatino Linotype", Palatino, Georgia, serif',
  clean: '600 1em "Inter Variable", "Segoe UI", system-ui, sans-serif',
  heavy: '400 1em Impact, "Arial Black", sans-serif',
  typewriter: '700 1em "Courier New", monospace',
  handwritten: '700 1em "Segoe Print", "Comic Sans MS", cursive',
};
// \uFE0E asks for the plain symbol instead of the emoji.
const SYMBOL: Record<DieStyle["symbol"], string> = { none: "", star: "★", crown: "♛", swords: "⚔\uFE0E", skull: "☠\uFE0E", sun: "☀\uFE0E", heart: "♥\uFE0E" };
/** A number's height, in radii of the circle within its face. */
const HEIGHT: Record<Kind, number> = { d4: 0.72, d6: 1.25, d8: 1.15, d10: 1.1, d12: 1.05, d20: 1.02, d100: 0.86 };
/** Where a d6's pips can be, by the numbers that have them. */
const PIPS: [x: number, y: number, on: number[]][] = [
  [0, 0, [1, 3, 5]], [-1, -1, [2, 3, 4, 5, 6]], [1, 1, [2, 3, 4, 5, 6]], [1, -1, [4, 5, 6]], [-1, 1, [4, 5, 6]], [-1, 0, [6]], [1, 0, [6]],
];

/** The sheets last used. Dragging the size makes many. */
const sheets = new Map<string, THREE.CanvasTexture>();
const MOST_SHEETS = 24;

/** White numbers on black, a face in each cell. */
function numbers(kind: Kind, s: DieStyle): THREE.CanvasTexture {
  const pips = kind === "d6" && s.pips;
  const key = [kind, s.font, s.size, s.symbol, pips].join();
  const known = sheets.get(key);
  if (known) {
    sheets.delete(key);
    sheets.set(key, known);
    return known;
  }
  const { faces, corners } = shapeOf(kind);
  const grid = sheetCells(kind);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const cell = canvas.width / grid;
  const x = canvas.getContext("2d")!;
  x.fillRect(0, 0, canvas.width, canvas.height);
  x.fillStyle = "#fff";
  const top = Math.max(...faces.map((f) => f.value));

  const write = (value: number, height: number) => {
    const symbol = value === top && kind !== "d4" && kind !== "d100" ? SYMBOL[s.symbol] : "";
    const text = symbol || (kind === "d100" ? String(value).padStart(2, "0") : String(value));
    const px = height * (s.size / 100);
    x.font = symbol ? `${px}px "Segoe UI Symbol", "Apple Symbols", "Noto Sans Symbols 2", sans-serif` : FONT[s.font].replace("1em", `${px}px`);
    x.textAlign = "center";
    const m = x.measureText(text);
    const y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    x.fillText(text, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y);
    // A line under what could be read upside down.
    if (!symbol && /^[69]$/.test(text) && faces.length > 8) x.fillRect(-px * 0.24, y + px * 0.1, px * 0.48, px * 0.075);
  };

  faces.forEach((f, i) => {
    const unit = cell / f.outer / CELL / 2;
    const inner = f.inner * unit;
    x.save();
    x.translate((((i + 1) % grid) + 0.5) * cell, (Math.floor((i + 1) / grid) + 0.5) * cell);
    if (kind === "d4") {
      // One at each corner; the corner that points up is the roll.
      for (const v of f.corners) {
        const p = corners[v].clone().sub(f.center);
        x.save();
        x.rotate(Math.atan2(p.dot(f.right), p.dot(f.up)));
        x.translate(0, -f.outer * unit * 0.44);
        write(v + 1, inner * HEIGHT.d4);
        x.restore();
      }
    } else if (pips) {
      for (const [a, b, on] of PIPS) {
        if (!on.includes(f.value)) continue;
        x.beginPath();
        x.arc(a * inner * 0.52, b * inner * 0.52, inner * 0.17 * (s.size / 100), 0, 7);
        x.fill();
      }
    } else write(f.value, inner * HEIGHT[kind]);
    x.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  sheets.set(key, texture);
  if (sheets.size > MOST_SHEETS) {
    const [oldest, unused] = sheets.entries().next().value!;
    // three uploads it again should a die still wear it.
    unused.dispose();
    sheets.delete(oldest);
  }
  return texture;
}

/** Random values the patterns are made from, smoothed between by the texture. Working them out in the
 *  shader instead takes Direct3D seconds to compile, and the window freezes for it. */
const NOISE = (() => {
  const t = new THREE.Data3DTexture(crypto.getRandomValues(new Uint8Array(32 ** 3)), 32, 32, 32);
  t.format = THREE.RedFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
})();

/** Object space throughout: vO is the point, vON its normal, vOV towards the camera, vOU up. */
const PATTERN = `
varying vec3 vO,vON,vOV,vOU;uniform highp sampler3D uNoise;uniform vec3 uA,uB,uInk;uniform int uPat;uniform float uScale,uDepth,uGlit,uGem,uInkMetal,uDim,uGlow,uSeed;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/32.,0.).r;}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s/.94;}
float pat(vec3 p){vec3 q=p*uScale+uSeed;
 if(uPat==1){float v=abs(sin(q.x*1.6+q.y*1.1+fbm(q*1.5)*8.));return pow(1.-v,2.5);}
 if(uPat==2){vec3 w=vec3(fbm(q*.9),fbm(q*.9+5.2),fbm(q*.9+9.7))*2.6;return smoothstep(.36,.62,fbm(q*.8+w));}
 if(uPat==3){return smoothstep(.66,.72,vn(q*6.))+.6*smoothstep(.7,.76,vn(q*11.+3.));}
 if(uPat==4){float n=fbm(q*1.3+fbm(q*1.1)*1.8);return pow(smoothstep(.38,.8,n),1.4)*1.3;}
 if(uPat==5){return smoothstep(-.06,.06,p.x*.5+p.y*.8+p.z*.3+(fbm(q*1.6)-.5)*.7);}
 return 0.;}
`;

const SURFACE = `
 float ink=smoothstep(.35,.65,texture2D(bumpMap,vBumpMapUv).r);
 vec3 oN=normalize(vON),oV=normalize(vOV),in_=refract(-oV,oN,.66);
 float soft=texture2D(bumpMap,vBumpMapUv,3.).r;
 float t=pat(vO);
 if(uDepth>0.){float s=0.,w=0.,a=1.;for(int i=0;i<7;i++){s+=a*pat(vO+in_*float(i)*.17);w+=a;a*=.5+.42*uDepth;}t=mix(t,s/w*1.15,min(1.,uDepth*2.));}
 vec3 body=mix(uA,uB,clamp(t,0.,1.));
 vec3 glowIn=vec3(0.);
 if(uGem>0.){float th=max(0.,-2.*dot(vO,in_));vec3 e=normalize(vO+in_*th);float l=pow(max(0.,dot(e,-normalize(vOU))*.5+.5),3.);float fac=vn(e*4.+uSeed);glowIn=body*(l*.75+fac*.25)*.8;body*=.45+.3*fac;}
 float glit=0.;
 if(uGlit>0.){for(int k=0;k<3;k++){vec3 g=(vO+in_*float(k)*.22)*17.+float(k)*9.;vec3 id=floor(g);float a=h31(id);float r=length(fract(g)-.5);if(a>1.-uGlit*.3){vec3 rn=normalize(vec3(h31(id+1.3),h31(id+4.7),h31(id+8.1))-.5);glit+=smoothstep(.45,.1,r)*(.12+2.2*pow(abs(dot(rn,oV)),14.))/(1.+float(k));}}}
 diffuseColor.rgb=mix(body*(1.-.55*soft),uInk*(.62+.38*smoothstep(.3,.85,soft)),ink);
 diffuseColor.rgb*=1.-uDim*.72;`;

/** How each finish takes the light. A clearcoat of 0 would be another shader to compile. */
const SURFACES: Record<keyof typeof FINISHES, [roughness: number, metalness: number, clearcoat: number]> = {
  glossy: [0.3, 0, 0.6], matte: [0.72, 0, 0.001], metal: [0.27, 1, 0.001], gem: [0.08, 0, 0.8], pearl: [0.3, 0, 0.7],
};

export class DieMaterial extends THREE.MeshPhysicalMaterial {
  readonly u = {
    uNoise: { value: NOISE },
    uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uInk: { value: new THREE.Color() },
    uPat: { value: 0 }, uScale: { value: 1 }, uDepth: { value: 0 }, uGlit: { value: 0 }, uGem: { value: 0 }, uInkMetal: { value: 0 },
    /** Darkened, for a die that doesn't count. */
    uDim: { value: 0 },
    uGlow: { value: 0 },
    /** Where in the pattern this die was cut from. */
    uSeed: { value: 0 },
  };

  constructor() {
    super();
    this.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.u);
      shader.vertexShader = shader.vertexShader.replace("void main() {", `varying vec3 vO,vON,vOV,vOU;
void main() {
 mat4 inv=inverse(modelMatrix);vO=position;vON=normal;vOV=(inv*vec4(cameraPosition,1.)).xyz-position;vOU=(inv*vec4(0.,1.,0.,0.)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", `${PATTERN}void main() {`)
        .replace("#include <map_fragment>", SURFACE)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,mix(.5,.25,uInkMetal),ink);")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,uInkMetal*.55,ink);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance+=((glowIn+mix(uB,vec3(1.),.5)*glit)*(1.-ink)+uInk*ink*(uGlow*2.2+uInkMetal*.3)+mix(uA,uB,.5)*uGlow*.25)*(1.-uDim*.8);");
    };
  }

  dress(kind: Kind, s: DieStyle) {
    const u = this.u;
    u.uA.value.set(s.body);
    u.uB.value.set(s.second);
    u.uInk.value.set(s.ink);
    u.uPat.value = Object.keys(PATTERNS).indexOf(s.pattern);
    u.uScale.value = 100 / s.zoom;
    u.uDepth.value = s.finish === "metal" || s.finish === "matte" ? 0 : s.depth / 100;
    u.uGlit.value = s.glitter / 100;
    u.uGem.value = s.finish === "gem" ? 1 : 0;
    u.uInkMetal.value = s.metalInk ? 1 : 0;
    // Only carries the sheet to the shader, which shades the engraving itself.
    this.bumpMap = numbers(kind, s);
    this.bumpScale = 0;
    [this.roughness, this.metalness, this.clearcoat] = SURFACES[s.finish];
    this.clearcoatRoughness = 0.06;
    this.iridescence = s.finish === "pearl" ? 1 : 0;
    this.iridescenceIOR = 1.7;
    this.iridescenceThicknessMinimum = 150;
    this.iridescenceThicknessMaximum = 420;
    this.envMapIntensity = s.finish === "metal" ? 2 : 0.75;
  }
}
