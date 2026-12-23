import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { rng } from "@/engine/rng";

/**
 * The Sleeping City. Everything visible is a function of one number, `dawn` (0..1):
 * sky, light, window colours, and above all the people. Asleep they move in lockstep;
 * as dawn rises, more of them find a pace, a colour and a direction of their own.
 */
export type PlaceId = "registry" | "banners" | "crossing" | "square" | "archive" | "gate";
export type PlaceState = "locked" | "open" | "done";
export type ShotId = "wide" | "street" | "clock" | "crowd" | "arrive" | "hub" | "finale" | "opening" | PlaceId;
type V3 = [number, number, number];
type Shot = { pos: V3; look: V3; drift?: V3 };

const PLACE_POS: Record<PlaceId, V3> = {
  registry: [-29, 0, 8],
  banners: [-18, 0, -17],
  crossing: [0, 0, 23],
  square: [18, 0, -17],
  archive: [29, 0, 8],
  gate: [0, 0, -66],
};
export const ANCHORS: Record<string, V3> = {
  registry: [-29, 10, 8],
  banners: [-18, 13, -17],
  crossing: [0, 7.5, 23],
  square: [18, 15, -17],
  archive: [29, 11, 8],
  gate: [0, 25, -66],
  "f-stopped": [-11, 2.6, 13.5],
  "f-handless": [0, 31, 2],
  "f-window": [-47, 25, -20],
};
const SHOTS: Record<ShotId, Shot> = {
  opening: { pos: [0, 25, 100], look: [0, 12, 0], drift: [0, -0.1, -0.5] },
  wide: { pos: [-26, 92, 118], look: [0, 4, -14], drift: [1.4, -1.6, -2.2] },
  street: { pos: [-15, 1.9, 21], look: [4, 3.2, 6], drift: [0.5, 0, -0.15] },
  clock: { pos: [5, 3, 25], look: [0, 27, 0], drift: [-0.25, 0.3, -0.4] },
  crowd: { pos: [0.5, 30, 19], look: [0, 0, 3], drift: [0.3, 0.7, 0] },
  arrive: { pos: [0, 2.2, 62], look: [0, 10, 0], drift: [0, 0.25, -1.1] },
  hub: { pos: [0, 17, 60], look: [0, 9, 0] },
  registry: { pos: [-21, 3.4, 22], look: [-29, 4.6, 8] },
  banners: { pos: [-12, 4, -1], look: [-18, 6, -17] },
  crossing: { pos: [0, 3.4, 37], look: [0, 4, 23] },
  square: { pos: [13, 5, 0], look: [18, 7, -17] },
  archive: { pos: [21, 4.4, 24], look: [29, 5, 8] },
  gate: { pos: [0, 5, -34], look: [0, 11, -66] },
  finale: { pos: [0, 5, 50], look: [0, 13, 0], drift: [0, 0.45, -0.5] },
};

const NOISE = /* glsl */ `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vnoise(p)*.55+vnoise(p*2.1)*.28+vnoise(p*4.3)*.17; }`;
// Each #include must stand on a line of its own.
const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
const FOG = /* glsl */ `
uniform vec3 uFog; uniform float uFogD; uniform vec3 uSun; uniform float uDawn;
vec3 fogged(vec3 c, vec3 wp){ vec3 d=wp-cameraPosition; float r=length(d);
  float low=exp(-max(wp.y,0.)*.07); float a=1.-exp(-pow(r*uFogD*(.75+low*.8),1.35));
  float s=pow(max(dot(d/r,uSun),0.),6.);
  return mix(c, mix(uFog, vec3(1.,.56,.34), s*uDawn*.55), a); }`;

export type CityOptions = { reducedMotion: boolean; onFrame?: (project: (id: string) => { x: number; y: number; visible: boolean }) => void };

export function createCity(canvas: HTMLCanvasElement, opts: CityOptions) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 700);
  const r = rng(20261);

  const u = {
    uTime: { value: 0 },
    uDawn: { value: 0 },
    uBeat: { value: 0 },
    uFog: { value: new THREE.Color() },
    uFogD: { value: 0.012 },
    uSun: { value: new THREE.Vector3(0.04, 0.05, -1).normalize() },
    uTop: { value: new THREE.Color() },
    uLantern: { value: new THREE.Color("#ffb46b") },
  };

  /* Sky */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(500, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: u,
      vertexShader: `varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `${NOISE} varying vec3 d; uniform float uTime,uDawn; uniform vec3 uFog,uTop,uSun;
      void main(){ vec3 n=normalize(d); float h=max(n.y,0.);
        vec3 c=mix(uFog,uTop,smoothstep(0.,.62,pow(h,.72)));
        float s=max(dot(n,uSun),0.);
        c+=vec3(1.,.42,.2)*pow(s,9.)*.42*uDawn + vec3(1.,.72,.45)*pow(s,70.)*.6*uDawn;
        c+=vec3(1.,.9,.74)*smoothstep(.9982,.9989,s)*smoothstep(.12,.5,uDawn)*2.4;
        float cl=fbm(vec2(n.x/(h+.16),n.z/(h+.16))*1.5+uTime*.006);
        c=mix(c,mix(uFog*1.25,vec3(1.,.62,.47),uDawn*.8),smoothstep(.5,.85,cl)*.42*smoothstep(.02,.2,h));
        vec2 g=vec2(atan(n.x,n.z)*150.,n.y*170.); float st=step(.9975,hash(floor(g)))*smoothstep(.32,.05,length(fract(g)-.5));
        c+=st*(1.-smoothstep(0.,.45,uDawn))*smoothstep(.12,.5,h)*.8;
        gl_FragColor=vec4(c,1.); ${OUT} }`,
    }),
  );
  scene.add(sky);

  /* Ground */
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(420, 64).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 wp; void main(){ wp=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
      fragmentShader: `${NOISE}${FOG} varying vec3 wp; uniform float uTime;
      void main(){ float R=length(wp.xz); float w=fbm(wp.xz*.6);
        vec3 c=mix(vec3(.02,.033,.042),vec3(.085,.06,.06),uDawn)*(.75+w*.6);
        float ring=0.; for(int i=0;i<4;i++){ float q=9.+float(i)*3.; ring+=smoothstep(.16,.0,abs(R-q)-.02); }
        c+=ring*mix(vec3(.05,.085,.1),vec3(.14,.09,.06),uDawn);
        vec3 v=normalize(wp-cameraPosition); vec3 rf=reflect(v,normalize(vec3((w-.5)*.12,1.,(fbm(wp.zx*.9)-.5)*.12)));
        c+=vec3(1.,.5,.28)*pow(max(dot(rf,uSun),0.),14.)*uDawn*.85;
        c+=uFog*.32*pow(1.-max(-v.y,0.),4.);
        gl_FragColor=vec4(fogged(c,wp),1.); ${OUT} }`,
    }),
  );
  scene.add(ground);

  /* Towers */
  const spots: { x: number; z: number; w: number; d: number; h: number; dark: boolean }[] = [];
  spots.push({ x: -47, z: -20, w: 8, d: 8, h: 33, dark: true });
  for (let tries = 0; spots.length < 430 && tries < 9000; tries++) {
    const a = r() * Math.PI * 2;
    const R = 39 + Math.pow(r(), 0.75) * 185;
    const x = Math.round((Math.cos(a) * R) / 2) * 2;
    const z = Math.round((Math.sin(a) * R) / 2) * 2;
    if (z > 0 && Math.abs(x) < 13 + z * 0.38) continue; // the camera's avenue
    if (z < 0 && Math.abs(x) < 9 + -z * 0.17) continue; // the avenue to the gate and the sun
    const w = 5 + r() * 7;
    const d = 5 + r() * 7;
    if (spots.some((s) => Math.abs(s.x - x) < (s.w + w) / 2 + 1 && Math.abs(s.z - z) < (s.d + d) / 2 + 1)) continue;
    const rise = Math.exp(-Math.pow((R - 85) / 60, 2));
    // The skyline steps down towards the avenue, so there is a sky to wake up to.
    const open = z < 0 ? Math.min(1, 0.22 + Math.abs(x) / 95) : 1;
    spots.push({ x, z, w, d, h: 7 + r() * 11 * open + rise * (12 + Math.pow(r(), 3) * 62) * open * open, dark: false });
  }
  const boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  boxGeo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(spots.map((s) => (s.dark ? -1 : Math.floor(r() * 400)))), 1));
  const towers = new THREE.InstancedMesh(
    boxGeo,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `attribute float aSeed; varying vec3 wp; varying vec3 n; varying float sd; varying float top;
        void main(){ vec4 p=instanceMatrix*vec4(position,1.); wp=p.xyz; n=normal; sd=aSeed; top=instanceMatrix[1][1];
        gl_Position=projectionMatrix*viewMatrix*p; }`,
      fragmentShader: `${NOISE}${FOG} varying vec3 wp; varying vec3 n; varying float sd; varying float top; uniform float uTime,uBeat;
      void main(){
        float sid=floor(sd+.5); // interpolation noise would make windows flicker
        vec3 base=mix(vec3(.034,.052,.063),vec3(.105,.085,.1),uDawn);
        float lam=max(dot(n,normalize(uSun+vec3(.35,.5,.25))),0.);
        vec3 c=base*(.45+lam*(.5+uDawn*1.1))*(.8+.3*vnoise(wp.xy*.3+wp.z*.3));
        if(abs(n.y)<.5){
          float uu=abs(n.x)>.5?wp.z:wp.x; vec2 g=vec2(uu/1.5,wp.y/2.1); vec2 id=floor(g); vec2 f=fract(g);
          float m=smoothstep(.2,.26,f.x)*smoothstep(.8,.74,f.x)*smoothstep(.22,.28,f.y)*smoothstep(.78,.72,f.y);
          float h=hash(id+sid*3.); float h2=hash(id*2.+sid+17.);
          // Asleep: whole floors switch together, on the same beat, in the same colour.
          float row=step(.66,hash(vec2(id.y,floor(uBeat/4.)))); float sleep=row*.62;
          // Awake: every window keeps its own hours.
          float own=step(.62,h)*(.65+.35*sin(uTime*.25*(h2+.2)+h*40.));
          float mine=step(h2,uDawn*1.05); float lit=mix(sleep,own,mine);
          vec3 cold=vec3(.42,.62,.7); vec3 warm=mix(vec3(1.,.55,.24),mix(vec3(1.,.82,.55),vec3(.55,.8,.85),step(.8,h2)),fract(h*7.));
          float edge=step(1.2,wp.y)*step(wp.y,top-1.3)*step(0.,sd);
          c=mix(c,c*.35,m*edge); c+=mix(cold*.85,warm*1.15,mine)*m*lit*edge*(1.-uDawn*.72)*mix(1.,.35,smoothstep(60.,190.,length(wp-cameraPosition))*uDawn);
        } else c*=1.15;
        gl_FragColor=vec4(fogged(c,wp),1.); ${OUT} }`,
    }),
    spots.length,
  );
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  spots.forEach((s, i) => towers.setMatrixAt(i, M.compose(new THREE.Vector3(s.x, 0, s.z), Q, new THREE.Vector3(s.w, s.h, s.d))));
  towers.frustumCulled = false;
  scene.add(towers);

  /* Lit objects share a simple material with the same fog */
  const solid = (color: string, glow = 0, side: THREE.Side = THREE.FrontSide) =>
    new THREE.ShaderMaterial({
      side,
      uniforms: { ...u, uCol: { value: new THREE.Color(color) }, uGlow: { value: glow } },
      vertexShader: `varying vec3 wp; varying vec3 n; void main(){ vec4 p=modelMatrix*vec4(position,1.); wp=p.xyz; n=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*p; }`,
      fragmentShader: `${FOG} varying vec3 wp; varying vec3 n; uniform vec3 uCol; uniform float uGlow;
      void main(){ float l=.35+.65*max(dot(normalize(n),normalize(vec3(.3,.75,.6))),0.);
        float s=max(dot(normalize(n),uSun),0.); vec3 c=uCol*(l*mix(.35,.8,uDawn)+uGlow)+vec3(1.,.5,.3)*s*uDawn*.35;
        gl_FragColor=vec4(fogged(c,wp),1.); ${OUT} }`,
    });
  const stone = solid("#3d4a50");
  const add = (g: THREE.BufferGeometry, m: THREE.Material, p: V3, parent: THREE.Object3D = scene) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...p);
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  /* The clock: a face, twelve marks, no hands */
  add(box(4.4, 37, 4.4), stone, [0, 18.5, 0]);
  add(box(6.4, 1, 6.4), stone, [0, 0.5, 0]);
  add(new THREE.ConeGeometry(3.4, 7, 4).rotateY(Math.PI / 4), stone, [0, 40.5, 0]);
  const face = solid("#dceaf0", 1.1);
  add(new THREE.TorusGeometry(3.1, 0.16, 12, 72), face, [0, 30, 2.6]);
  add(new THREE.CircleGeometry(3, 48), solid("#0e171c", 0.1), [0, 30, 2.45]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const mark = add(box(i % 3 ? 0.12 : 0.22, i % 3 ? 0.4 : 0.75, 0.1), face, [Math.sin(a) * 2.45, 30 + Math.cos(a) * 2.45, 2.6]);
    mark.rotation.z = -a;
  }

  /* Places */
  const group = (id: PlaceId) => {
    const g = new THREE.Group();
    g.position.set(...PLACE_POS[id]);
    scene.add(g);
    return g;
  };
  const reg = group("registry");
  for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.45, 0.55, 6.4, 14), stone, [-5 + i * 2, 4, 0], reg);
  add(box(13, 1.3, 4.4), stone, [0, 7.8, 0], reg);
  add(box(13.6, 0.4, 5.4), stone, [0, 0.2, 0], reg);
  add(box(13, 0.4, 4.8), stone, [0, 0.6, 0], reg);
  add(box(10.6, 6, 0.2), solid("#ffcf97", 0.34), [0, 4, -1.9], reg);
  reg.rotation.y = 0.55;

  const ban = group("banners");
  const cloths: THREE.Mesh[] = [];
  ["#a63d40", "#2f6f73", "#c98a3b", "#5d4a7a", "#a63d40"].forEach((c, i) => {
    add(new THREE.CylinderGeometry(0.1, 0.1, 13, 8), stone, [-7 + i * 3.5, 6.5, 0], ban);
    cloths.push(add(new THREE.PlaneGeometry(2.5, 9.5, 8, 16), solid(c, 0.34, THREE.DoubleSide), [-7 + i * 3.5 + 1.35, 7.6, 0], ban));
  });
  ban.rotation.y = 0.35;

  const cro = group("crossing");
  for (const s of [-1, 1]) {
    for (const x of [-1.7, 1.7]) add(box(0.32, 5, 0.32), stone, [s * 4.6 + x, 2.5, 0], cro);
    add(box(3.8, 0.32, 0.4), stone, [s * 4.6, 5.1, 0], cro);
  }
  add(new THREE.SphereGeometry(0.62, 24, 16), solid("#ffc06a", 1.5), [-4.6, 3.9, 0], cro);
  add(new THREE.SphereGeometry(0.62, 24, 16), solid("#b9d6e6", 1.1), [4.6, 3.9, 0], cro);
  add(new THREE.SphereGeometry(0.56, 24, 16), solid("#0d171d"), [4.86, 4.05, 0.34], cro);

  const squ = group("square");
  add(box(17, 13, 1.2), stone, [0, 6.5, 0], squ);
  {
    const lit = solid("#ffd9a0", 0.95);
    const pos: number[] = [];
    const nor: number[] = [];
    for (let y = 0; y < 9; y++)
      for (let x = 0; x < 14; x++)
        if (r() < 0.55) {
          const cx = -7.2 + x * 1.1;
          const cy = 1.7 + y * 1.25;
          for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
            pos.push(cx + a * 0.3, cy + b * 0.4, 0.62);
            nor.push(0, 0, 1);
          }
        }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    add(g, lit, [0, 0, 0], squ);
  }
  squ.rotation.y = -0.35;

  const arc = group("archive");
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(7 - i * 0.7, 7.3 - i * 0.7, 0.45, 48), stone, [0, 0.22 + i * 0.45, 0], arc);
  add(new THREE.CylinderGeometry(4.3, 4.3, 3.6, 40), stone, [0, 3.6, 0], arc);
  add(new THREE.SphereGeometry(4.3, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), solid("#566a70"), [0, 5.4, 0], arc);
  add(new THREE.CylinderGeometry(0.75, 0.75, 0.4, 24), solid("#ffe6c4", 1.2), [0, 9.7, 0], arc);
  add(box(1.9, 3.1, 0.3), solid("#ffcf97", 0.6), [0, 3.2, 4.25], arc);
  arc.rotation.y = -0.5;

  const gat = group("gate");
  add(new THREE.TorusGeometry(8, 0.85, 10, 64, Math.PI), stone, [0, 13, 0], gat);
  for (const s of [-8, 8]) add(box(1.7, 13, 1.7), stone, [s, 6.5, 0], gat);

  /* A column of light marks a place that is open */
  const beams = {} as Record<PlaceId, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>;
  for (const id of Object.keys(PLACE_POS) as PlaceId[]) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uA: { value: 0 }, uC: { value: new THREE.Color("#ffb98a") } },
      vertexShader: `varying vec2 v; varying vec3 nn; varying vec3 vw; void main(){ v=uv; vec4 p=modelViewMatrix*vec4(position,1.); vw=normalize(-p.xyz); nn=normalize(normalMatrix*normal); gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 v; varying vec3 nn; varying vec3 vw; uniform float uA; uniform vec3 uC; void main(){ float e=pow(abs(dot(nn,vw)),1.6); gl_FragColor=vec4(uC*e*pow(1.-v.y,1.5)*smoothstep(0.,.12,v.y)*uA,1.); ${OUT} }`,
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, 34, 32, 1, true).translate(0, 17, 0), m);
    mesh.position.set(...PLACE_POS[id]);
    scene.add(mesh);
    beams[id] = mesh;
  }
  const beamTarget = Object.fromEntries(Object.keys(PLACE_POS).map((k) => [k, 0])) as Record<PlaceId, number>;

  /* People */
  const N = 230;
  const people = Array.from({ length: N }, (_, i) => {
    const lane = i % 4;
    const per = Math.ceil(N / 4);
    return { lane, a: (Math.floor(i / 4) / per) * Math.PI * 2, wake: r(), pace: 0.35 + r() * 1.5, dir: r() < 0.72 ? 1 : -1, wob: r() * 6.28, stops: r() < 0.18, hue: r(), own: 0 };
  });
  people[0].wake = 2; // slot for the player's own lantern
  const bodyGeo = new THREE.CapsuleGeometry(0.3, 1.05, 4, 10).translate(0, 0.85, 0);
  const bodies = new THREE.InstancedMesh(
    bodyGeo,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 wp; varying vec3 n; void main(){ vec4 p=instanceMatrix*vec4(position,1.); wp=p.xyz; n=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*p; }`,
      fragmentShader: `${FOG} varying vec3 wp; varying vec3 n; void main(){ float s=max(dot(n,uSun),0.); vec3 v=normalize(cameraPosition-wp); float rim=pow(1.-max(dot(n,v),0.),2.5);
        vec3 c=mix(vec3(.016,.024,.03),vec3(.07,.05,.05),uDawn)+rim*mix(vec3(.1,.16,.19),vec3(.95,.45,.25),uDawn)*.6+vec3(1.,.5,.3)*s*uDawn*.3; gl_FragColor=vec4(fogged(c,wp),1.); ${OUT} }`,
    }),
    N + 1,
  );
  bodies.frustumCulled = false;
  scene.add(bodies);
  bodies.setMatrixAt(N, M.compose(new THREE.Vector3(-11, 0, 13.5), Q, new THREE.Vector3(1, 1, 1)));

  const lampPos = new Float32Array(N * 3);
  const lampCol = new Float32Array(N * 3);
  const lampSize = new Float32Array(N).fill(1);
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute("position", new THREE.BufferAttribute(lampPos, 3));
  lampGeo.setAttribute("aCol", new THREE.BufferAttribute(lampCol, 3));
  lampGeo.setAttribute("aSize", new THREE.BufferAttribute(lampSize, 1));
  const uPx = { value: 1 };
  const lamps = new THREE.Points(
    lampGeo,
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx },
      vertexShader: `attribute vec3 aCol; attribute float aSize; varying vec3 c; uniform float uPx; void main(){ c=aCol; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=min(uPx*aSize*2.4/-p.z,uPx*.16); gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float g=smoothstep(1.,0.,d); gl_FragColor=vec4(c*(pow(g,3.)*.7+smoothstep(.28,.1,d)*1.2),1.); ${OUT} }`,
    }),
  );
  lamps.frustumCulled = false;
  scene.add(lamps);

  const cold = new THREE.Color("#7fa9b8");
  const tint = new THREE.Color();
  let current = 1;
  function movePeople(t: number, dt: number, dawn: number) {
    const beat = opts.reducedMotion ? 0 : t;
    for (let i = 0; i < N; i++) {
      const p = people[i];
      const me = i === 0;
      const awake = me || p.wake < dawn * 0.95;
      p.own += (Number(awake) - p.own) * Math.min(1, dt * 0.6);
      const stopped = p.stops && awake && Math.sin(t * 0.13 + p.wob) > 0.1;
      const speed = 0.055 * (me ? current : 1 + ((stopped ? 0 : p.pace * p.dir) - 1) * p.own);
      if (!opts.reducedMotion) p.a += speed * dt * (12 / (9 + p.lane * 3));
      const R = 9 + p.lane * 3 + (me ? 0 : Math.sin(t * 0.21 + p.wob) * 1.25 * p.own);
      const x = Math.cos(p.a) * R;
      const z = Math.sin(p.a) * R;
      const y = Math.abs(Math.sin(beat * 3.1 + p.wob * p.own)) * 0.09;
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -p.a);
      bodies.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(1, 1, 1)));
      lampPos.set([x * 1.045, y + 0.95, z * 1.045], i * 3);
      if (me) tint.copy(u.uLantern.value).multiplyScalar(1.9);
      else {
        tint.setHSL(p.hue < 0.7 ? 0.04 + p.hue * 0.12 : 0.48 + p.hue * 0.1, 0.85, 0.58);
        tint.lerpColors(cold, tint, p.own).multiplyScalar(0.62);
      }
      lampCol.set([tint.r, tint.g, tint.b], i * 3);
      lampSize[i] = me ? 1.9 : 1;
    }
    bodies.instanceMatrix.needsUpdate = true;
    lampGeo.attributes.position.needsUpdate = true;
    lampGeo.attributes.aCol.needsUpdate = true;
    lampGeo.attributes.aSize.needsUpdate = true;
  }

  /* Colour of the hour */
  const night = { fog: new THREE.Color("#2b4a57"), top: new THREE.Color("#0a1620") };
  const first = { fog: new THREE.Color("#7d7f8c"), top: new THREE.Color("#1f3a4d") };
  const day = { fog: new THREE.Color("#d98f74"), top: new THREE.Color("#3f7492") };
  let clear = 0;
  function light(d: number) {
    const k = d < 0.5 ? d * 2 : d * 2 - 1;
    const [a, b] = d < 0.5 ? [night, first] : [first, day];
    u.uFog.value.lerpColors(a.fog, b.fog, k);
    u.uTop.value.lerpColors(a.top, b.top, k);
    u.uDawn.value = d;
    u.uSun.value.set(0.03, -0.02 + d * 0.13, -1).normalize();
    u.uFogD.value = (0.0125 - d * 0.0075) * (clear ? 0.62 : 1);
  }

  /* Post-processing, dropped automatically on slow devices */
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  const wantBloom = matchMedia("(min-width: 900px) and (pointer: fine)").matches;
  if (wantBloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.7, 0.8);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  let ratio = Math.min(devicePixelRatio || 1, wantBloom ? 1.75 : 1.6);
  let pull = 1;
  const off = { x: 0, y: 0, tx: 0, ty: 0 };
  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(ratio);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    // Portrait screens step back and open up, so the five places stay in view.
    camera.fov = w < h ? 60 : 42;
    pull = w < h ? 1.12 : 1;
    camera.updateProjectionMatrix();
    uPx.value = h * ratio * 0.5;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  /* Camera */
  let shot: ShotId = "opening";
  let shotAt = 0;
  let blend = 1;
  const blendTime = 2.6;
  const from = { p: new THREE.Vector3(), l: new THREE.Vector3() };
  const now = { p: new THREE.Vector3(...SHOTS.opening.pos), l: new THREE.Vector3(...SHOTS.opening.look) };
  const orbit = { yaw: 0, pitch: 0, ty: 0, tp: 0 };
  const goalP = new THREE.Vector3();
  const goalL = new THREE.Vector3();
  function moveCamera(t: number, dt: number) {
    const s = SHOTS[shot];
    const age = opts.reducedMotion ? 0 : Math.min(t - shotAt, 14);
    goalP.set(...s.pos);
    if (s.drift) goalP.add(new THREE.Vector3(...s.drift).multiplyScalar(age));
    goalL.set(...s.look);
    if (shot === "hub") {
      orbit.yaw += (orbit.ty - orbit.yaw) * Math.min(1, dt * 5);
      orbit.pitch += (orbit.tp - orbit.pitch) * Math.min(1, dt * 5);
      const sway = opts.reducedMotion ? 0 : Math.sin(t * 0.07) * 0.06;
      goalP.multiplyScalar(pull).applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit.yaw + sway);
      goalP.y = 17 * pull + orbit.pitch * 26;
    }
    blend = Math.min(1, blend + dt / blendTime);
    const e = blend < 0.5 ? 4 * blend ** 3 : 1 - (-2 * blend + 2) ** 3 / 2;
    now.p.lerpVectors(from.p, goalP, e);
    now.l.lerpVectors(from.l, goalL, e);
    off.x += (off.tx - off.x) * Math.min(1, dt * 2.2);
    off.y += (off.ty - off.y) * Math.min(1, dt * 2.2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (Math.abs(off.x) + Math.abs(off.y) > 0.001) camera.setViewOffset(w, h, off.x * w, off.y * h, w, h);
    else if (camera.view?.enabled) camera.clearViewOffset();
    camera.position.copy(now.p);
    camera.lookAt(now.l);
  }

  const pv = new THREE.Vector3();
  const project = (id: string) => {
    pv.set(...ANCHORS[id]).project(camera);
    return { x: (pv.x * 0.5 + 0.5) * canvas.clientWidth, y: (-pv.y * 0.5 + 0.5) * canvas.clientHeight, visible: pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05 };
  };

  let target = 0;
  let level = 0;
  let raf = 0;
  let last = performance.now();
  let slow = 0;
  let time = 0;
  const frame = (ms: number) => {
    raf = requestAnimationFrame(frame);
    if (document.hidden) return void (last = ms);
    const real = (ms - last) / 1000;
    const dt = Math.min(real, 0.1);
    last = ms;
    time += dt;
    u.uTime.value = opts.reducedMotion ? 0 : time;
    u.uBeat.value = opts.reducedMotion ? 0 : time;
    level += (target - level) * Math.min(1, dt * 0.55);
    light(level);
    if (bloom) bloom.strength = 0.42 - level * 0.27;
    movePeople(time, dt, level);
    if (!opts.reducedMotion)
      cloths.forEach((c, i) => {
        c.rotation.y = Math.sin(time * 0.7 + i * 0.9 * level) * 0.22;
      });
    for (const id of Object.keys(beams) as PlaceId[]) {
      const a = beams[id].material.uniforms.uA;
      a.value += (beamTarget[id] - a.value) * Math.min(1, dt * 1.5);
      beams[id].visible = a.value > 0.004;
    }
    moveCamera(time, dt);
    if (composer) composer.render();
    else renderer.render(scene, camera);
    opts.onFrame?.(project);
    // Two seconds of slow frames: give up bloom first, then resolution.
    slow = real > 0.045 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 40) {
      slow = 0;
      if (composer) {
        composer.dispose();
        composer = null;
      } else if (ratio > 0.8) ratio = Math.max(0.75, ratio * 0.75);
      resize();
    }
  };
  raf = requestAnimationFrame(frame);

  let drag: { x: number; y: number; ty: number; tp: number } | null = null;
  const down = (e: PointerEvent) => {
    if (shot === "hub") drag = { x: e.clientX, y: e.clientY, ty: orbit.ty, tp: orbit.tp };
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    orbit.ty = Math.max(-0.75, Math.min(0.75, drag.ty - (e.clientX - drag.x) * 0.0032));
    orbit.tp = Math.max(-0.3, Math.min(0.75, drag.tp + (e.clientY - drag.y) * 0.003));
  };
  const up = () => (drag = null);
  canvas.addEventListener("pointerdown", down);
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);

  return {
    /** Raise or lower the dawn; `now` skips the slow change. */
    setDawn(d: number, immediately = false) {
      target = d;
      if (immediately) level = d;
    },
    setPlaces(p: Partial<Record<PlaceId, PlaceState>>) {
      for (const [k, v] of Object.entries(p)) beamTarget[k as PlaceId] = v === "open" ? 0.17 : 0;
    },
    setChoices(c: { lantern: 0 | 1; walk: 0 | 1; weather: 0 | 1 }) {
      u.uLantern.value.set(c.lantern ? "#6fc4ff" : "#ffb055");
      current = c.walk ? -1 : 1;
      clear = c.weather;
    },
    goto(id: ShotId, cut = false) {
      from.p.copy(now.p);
      from.l.copy(now.l);
      shot = id;
      shotAt = time;
      blend = cut || opts.reducedMotion ? 1 : 0;
    },
    /** Slides the picture aside (fractions of the screen) to make room for the text panel. */
    setOffset(x: number, y: number) {
      off.tx = x;
      off.ty = y;
    },
    turn(yaw: number) {
      orbit.ty = Math.max(-0.75, Math.min(0.75, orbit.ty + yaw));
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", down);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        if (m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose();
      });
      composer?.dispose();
      renderer.dispose();
    },
  };
}
export type City = ReturnType<typeof createCity>;
