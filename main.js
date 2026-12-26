import * as THREE from 'three';
import { smooth, roundRect, profile, keycap, canvasTex, noiseTex, blurRects, rng } from './kit.js';

const params = new URLSearchParams(location.search);
const still = params.has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const hero = document.querySelector('.hero');
const canvas = document.getElementById('machine');
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- renderer, studio, light
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const ANISO = renderer.capabilities.getMaxAnisotropy();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(20, 1, 1, 120);

{ // the studio the enamel reflects: soft boxes that fall off toward their edges, in a dark green room
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0.055, 0.075, 0.066);
  const fall = canvasTex(128, 128, (g) => {
    const im = g.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) {
      const x = Math.abs((i % 128) / 63.5 - 1), y = Math.abs(((i / 128) | 0) / 63.5 - 1);
      const v = 255 * (1 - x ** 3.2) * (1 - y ** 3.2);
      im.data.set([v, v, v, 255], i * 4);
    }
    g.putImageData(im, 0, 0);
  });
  const box = (x, y, z, w, h, r, gg = r, b = r) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: fall, color: new THREE.Color(r, gg, b), side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
  };
  box(-10, 6.5, -1, 7, 6, 8.5, 8.3, 7.9);     // key box, upper left
  box(1, 9, -8, 13, 4.5, 4.2, 4.5, 4.4);  // long box behind and above: the sheen on the deck
  box(9, 3.2, -1.5, 3, 9, 6, 6.2, 6.1);   // strip, right: the rim
  box(-1, 8.5, 7.5, 9, 4, 2.8, 2.8, 2.7);  // above the camera: the tear bar and the key edges
  box(3, 1.5, 11, 10, 3, 0.7, 0.75, 0.72);// low fill in front
  box(0, -8, 0, 16, 16, 0.05, 0.16, 0.11);// the green table
  const gen = new THREE.PMREMGenerator(renderer);
  scene.environment = gen.fromScene(studio, 0.02).texture;
  scene.environmentIntensity = 0.62;
}
// one big key light, sampled at eight points so its shadow is tight at the feet and soft further out
const SUNS = 8;
for (let i = 0; i < SUNS; i++) {
  const l = new THREE.DirectionalLight(0xfffaf3, 3.15 / SUNS), a = i * 2.39996, r = 1.25 * Math.sqrt((i + 0.35) / SUNS);
  l.position.set(-8.6 + r * Math.cos(a), 10 + r * Math.sin(a) * 0.6, 6.4 + r * Math.sin(a));
  l.castShadow = true;
  l.shadow.mapSize.set(1536, 1536);
  l.shadow.radius = 9; l.shadow.bias = -0.0012; l.shadow.normalBias = 0.05;
  Object.assign(l.shadow.camera, { left: -7, right: 8, top: 7, bottom: -6, near: 2, far: 32 });
  scene.add(l);
}
const rim = new THREE.DirectionalLight(0xe9fff5, 1.1);
rim.position.set(8, 5, -7);
scene.add(rim);
const fill = new THREE.DirectionalLight(0xdff5ea, 0.5); // keeps the shaded side readable
fill.position.set(9, 3.5, 5);
scene.add(fill);

// ---------------------------------------------------------------- materials
const grain = noiseTex(256, 1, 7), cloud = noiseTex(256, 14, 3);
grain.repeat.set(1.5, 1.5); cloud.repeat.set(0.22, 0.22);
const enamel = (hex, o = {}) => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.62, roughnessMap: cloud, bumpMap: grain, bumpScale: 0.22, clearcoat: 0.42, clearcoatRoughness: 0.26, specularIntensity: 0.55, ...o });
const M = {
  body: enamel(0x0b4a31),
  frame: enamel(0x083a26),
  dark: enamel(0x07130e, { clearcoat: 0.1, roughness: 0.8 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x0a0d0b, roughness: 0.85 }),
  steel: new THREE.MeshPhysicalMaterial({ color: 0x99a29d, metalness: 0.9, roughness: 0.34, bumpMap: grain, bumpScale: 0.03 }),
  hole: new THREE.MeshStandardMaterial({ color: 0x020504, roughness: 0.9, envMapIntensity: 0.15 }),
};

// ---------------------------------------------------------------- the machine (x right, y up, z toward the viewer)
const rig = new THREE.Group();
scene.add(rig);
const add = (geo, mat, parent = rig, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  parent.add(m); return m;
};
const W = 4.5, SLOT = V(0, 1.925, -1.3), TAPE = 3.4;

// shell: one side profile pulled across the width, every corner rounded
add(profile([[2.55, 0.36, 0.1], [2.62, 0.68, 0.16], [-0.42, 1.2, 0.16], [-0.8, 1.94, 0.18], [-1.86, 1.94, 0.22], [-2.02, 1.02, 0.12], [-3.02, 0.94, 0.16], [-3.0, 0.36, 0.1]], W, 0.13), M.body);
// chassis under it, set in, with a shadow gap between the two
add(profile([[2.46, 0.12, 0.08], [2.5, 0.37, 0.04], [-2.94, 0.37, 0.04], [-2.9, 0.12, 0.08]], W - 0.1, 0.05), M.dark);
for (const x of [-1.8, 1.8]) for (const z of [2.0, -2.5]) add(new THREE.CylinderGeometry(0.24, 0.2, 0.14, 40), M.rubber, rig, x, 0.07, z);

// deck: a raised frame around the key well
const deck = new THREE.Group();
deck.rotation.x = Math.atan2(1.2 - 0.68, 3.04);
deck.position.set(0, 0.94, 1.1);
rig.add(deck);
const plate = (w, d, r, hole, h, bevel, mat, parent, y = 0) => {
  const s = roundRect(w, d, r);
  if (hole) s.holes.push(roundRect(...hole));
  const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 14 });
  g.rotateX(-Math.PI / 2);
  return add(smooth(g), mat, parent, 0, y, 0);
};
const PX = 0.77, PZ = 0.655, COLS = 5, ROWS = 4;
plate(4.18, 2.93, 0.2, [3.98, 2.73, 0.13], 0.13, 0.035, M.frame, deck, -0.02);

const PALE = '#e3e9df', SAGE = '#8fae9e', ORANGE = '#e25a1a';
const KEYS = [ // column, row, columns wide, rows deep, legend, colour
  [0, 0, 1, 1, 'C', SAGE], [1, 0, 1, 1, '7'], [2, 0, 1, 1, '8'], [3, 0, 1, 1, '9'], [4, 0, 1, 1, '−', SAGE],
  [0, 1, 1, 1, '%', SAGE], [1, 1, 1, 1, '4'], [2, 1, 1, 1, '5'], [3, 1, 1, 1, '6'], [4, 1, 1, 1, '+', SAGE],
  [0, 2, 1, 1, '÷', SAGE], [1, 2, 1, 1, '1'], [2, 2, 1, 1, '2'], [3, 2, 1, 1, '3'], [4, 2, 1, 2, 'Print', ORANGE],
  [0, 3, 1, 1, '×', SAGE], [1, 3, 2, 1, '0'], [3, 3, 1, 1, '.'],
];
const inWell = (c, r, w, d) => [(c + w / 2 - COLS / 2) * PX, (r + d / 2 - ROWS / 2) * PZ];

// floor of the well, with the keys' contact shade painted in
{
  const shade = canvasTex(1024, 704, (g) => {
    g.fillStyle = '#0b2c1e'; g.fillRect(0, 0, 1024, 704);
    blurRects(g, 18, 'rgba(0,4,2,.95)', KEYS.map(([c, r, w, d]) => {
      const [x, z] = inWell(c, r, w, d);
      return [(x / 3.98 + 0.5) * 1024 - w * PX * 128, (z / 2.73 + 0.5) * 704 - d * PZ * 129, w * PX * 256, d * PZ * 258];
    }));
  });
  const m = add(new THREE.PlaneGeometry(3.98, 2.73), new THREE.MeshStandardMaterial({ map: shade, roughness: 0.75, envMapIntensity: 0.6 }), deck, 0, 0.012, 0);
  m.rotation.x = -Math.PI / 2; m.castShadow = false;
}

// ---------------------------------------------------------------- paper roll, arms, platen knob
const ROLL = V(0, 1.72, -2.52), RR = 0.68;
{
  const side = canvasTex(512, 512, (g) => {
    g.fillStyle = '#e9e6da'; g.fillRect(0, 0, 512, 512);
    const r = rng(5);
    for (let i = 60; i < 256; i += 2.4) { g.strokeStyle = `rgba(90,84,66,${0.1 + r() * 0.24})`; g.lineWidth = 1; g.beginPath(); g.arc(256, 256, i, 0, 7); g.stroke(); }
    g.fillStyle = '#8b7355'; g.beginPath(); g.arc(256, 256, 66, 0, 7); g.fill();
    g.fillStyle = '#120f0a'; g.beginPath(); g.arc(256, 256, 54, 0, 7); g.fill();
  });
  const wrap = new THREE.MeshStandardMaterial({ color: 0xf1eee4, roughness: 0.9 }), end = new THREE.MeshStandardMaterial({ map: side, roughness: 0.95 });
  const g = new THREE.CylinderGeometry(RR, RR, TAPE, 120); g.rotateZ(Math.PI / 2);
  add(g, [wrap, end, end], rig, ROLL.x, ROLL.y, ROLL.z);
  for (const s of [-1, 1]) {
    const arm = new THREE.Shape();
    arm.moveTo(-0.34, -0.85); arm.lineTo(0.34, -0.85); arm.lineTo(0.2, 0.02); arm.absarc(0, 0.02, 0.2, 0, Math.PI, false); arm.closePath();
    const a = new THREE.ExtrudeGeometry(arm, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 4, curveSegments: 24 });
    a.rotateY(Math.PI / 2);
    add(smooth(a), M.body, rig, s * (TAPE / 2 + 0.13) - 0.03, ROLL.y, ROLL.z);
    const cap = new THREE.CylinderGeometry(0.1, 0.1, 0.08, 40); cap.rotateZ(Math.PI / 2);
    add(cap, M.steel, rig, s * (TAPE / 2 + 0.2), ROLL.y + 0.02, ROLL.z);
  }
  // knurled knob on the right end of the platen
  const prof = [[0, 0.36], [0.17, 0.36], [0.19, 0.345], [0.2, 0.33], [0.27, 0.33], [0.3, 0.32], [0.315, 0.295], [0.315, 0.09], [0.3, 0.065], [0.24, 0.05], [0.12, 0.05], [0.12, -0.05]].map(([x, y]) => new THREE.Vector2(x, y));
  const k = new THREE.LatheGeometry(prof.reverse(), 288), p = k.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r > 0.308) { const q = 1 - 0.05 * (0.5 + 0.5 * Math.cos(Math.atan2(z, x) * 36)); p.setX(i, x * q); p.setZ(i, z * q); }
  }
  k.computeVertexNormals(); k.rotateZ(-Math.PI / 2);
  add(k, M.dark, rig, W / 2, 1.42, -1.4);
  const c = new THREE.CylinderGeometry(0.165, 0.165, 0.02, 64); c.rotateZ(Math.PI / 2);
  add(c, M.steel, rig, W / 2 + 0.36, 1.42, -1.4);
}
// paper exit: a dark slot and a serrated steel tear bar in front of it
{
  const s = roundRect(TAPE + 0.34, 0.4, 0.1);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 12 });
  g.rotateX(-Math.PI / 2);
  add(smooth(g), M.hole, rig, 0, SLOT.y + 0.012, SLOT.z);
  const w = TAPE + 0.2, n = 84, b = new THREE.Shape();
  b.moveTo(-w / 2, 0); b.lineTo(w / 2, 0); b.lineTo(w / 2, 0.15);
  for (let i = n; i > 0; i--) { b.lineTo(-w / 2 + (i - 0.5) / n * w, 0.185); b.lineTo(-w / 2 + (i - 1) / n * w, 0.15); }
  const t = add(new THREE.ExtrudeGeometry(b, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 }), M.steel, rig, 0, SLOT.y + 0.01, SLOT.z + 0.1);
  t.rotation.x = -0.5;
}
// cooling slots, low on the right side
for (let i = 0; i < 8; i++) {
  const g = new THREE.ExtrudeGeometry(roundRect(0.055, 0.36, 0.027), { depth: 0.006, bevelEnabled: false, curveSegments: 10 });
  g.rotateZ(-0.22); g.rotateY(Math.PI / 2);
  add(g, M.hole, rig, W / 2 - 0.002, 0.7, -2.5 + i * 0.15).castShadow = false;
}

// ground: contact shade plus the real shadow
const ground = new THREE.ShadowMaterial({ color: 0x010403, opacity: 0.64 });
ground.onBeforeCompile = (s) => { // average the samples of the key light (three multiplies them)
  s.fragmentShader = s.fragmentShader.replace('#include <shadowmask_pars_fragment>', THREE.ShaderChunk.shadowmask_pars_fragment
    .replace('float shadow = 1.0', 'float shadow = 0.0').replaceAll('shadow *=', 'shadow +=').replace('return shadow;', `return shadow / ${SUNS}.0;`));
};
{
  const f = add(new THREE.PlaneGeometry(60, 60), ground); f.rotation.x = -Math.PI / 2; f.castShadow = false; f.renderOrder = -1;
  const t = canvasTex(512, 512, (g) => blurRects(g, 26, 'rgba(1,4,3,1)', [[130, 108, 252, 296]]));
  const c = add(new THREE.PlaneGeometry(9.2, 9.2), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }), rig, 0, 0.004, -0.2);
  c.rotation.x = -Math.PI / 2; c.castShadow = c.receiveShadow = false; c.renderOrder = -2;
}

// ---------------------------------------------------------------- everything with type on it waits for the font
const F = '"Schibsted Grotesk"';
const caps = {}; // keycaps by label, so they can be pressed
let draw7, tape;

function buildKeys() {
  const S = 300, w0 = S * COLS, h0 = Math.round(S * ROWS * PZ / PX), ch = h0 / ROWS;
  const atlas = canvasTex(w0, h0, (g) => {
    for (const [c, r, w, d, label, col = PALE] of KEYS) {
      g.fillStyle = col; g.fillRect(c * S, r * ch, w * S, d * ch);
      g.fillStyle = col === PALE ? '#10271c' : col === SAGE ? '#071c13' : '#1d0a02';
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const word = label.length > 1, sign = '−+÷×'.includes(label);
      g.font = `${word ? 700 : 650} ${word ? 62 : sign ? 128 : label === '.' ? 150 : 112}px ${F}`;
      const m = g.measureText(label), cy = (r + d / 2) * ch;
      g.fillText(label, (c + w / 2) * S, cy + (label === '.' ? 14 : (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2));
    }
  }, ANISO);
  const mat = new THREE.MeshPhysicalMaterial({ map: atlas, roughness: 0.5, vertexColors: true, clearcoat: 0.12, clearcoatRoughness: 0.45, bumpMap: grain, bumpScale: 0.12 });
  for (const [c, r, w, d, label] of KEYS) {
    const [x, z] = inWell(c, r, w, d);
    const k = add(keycap(w * PX - 0.1, d * PZ - 0.1, 0.36, [c / COLS, 1 - (r + d) / ROWS, w / COLS, d / ROWS]), mat, deck, x, 0.03, z);
    caps[label] = k;
  }
}

function buildDisplay() {
  const face = new THREE.Group();
  face.rotation.x = Math.atan2(0.74, 0.38); face.position.set(0, 1.57, -0.61);
  rig.add(face);
  plate(3.5, 0.66, 0.13, [3.26, 0.44, 0.06], 0.075, 0.025, M.frame, face, -0.01);
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  const cv = canvasTex(1304, 176, () => {}, ANISO), g = cv.image.getContext('2d');
  const digit = (x, on, ink) => {
    const w = 58, h = 112, t = 17, s = (a, b, c, d) => { // one bar with pointed ends
      const L = Math.hypot(c - a, d - b), ux = (c - a) / L, uy = (d - b) / L, k = t / 2;
      const p = [[a + ux * 2, b + uy * 2], [a + ux * (k + 2) - uy * k, b + uy * (k + 2) + ux * k], [c - ux * (k + 2) - uy * k, d - uy * (k + 2) + ux * k], [c - ux * 2, d - uy * 2], [c - ux * (k + 2) + uy * k, d - uy * (k + 2) - ux * k], [a + ux * (k + 2) + uy * k, b + uy * (k + 2) - ux * k]];
      g.beginPath(); p.forEach(([X, Y], i) => g[i ? 'lineTo' : 'moveTo'](x + X + (h - Y) * 0.1, 32 + Y)); g.closePath(); g.fill();
    };
    const B = { a: [0, 0, w, 0], b: [w, 0, w, h / 2], c: [w, h / 2, w, h], d: [0, h, w, h], e: [0, h / 2, 0, h], f: [0, 0, 0, h / 2], g: [0, h / 2, w, h / 2] };
    g.fillStyle = ink; for (const k of on) s(...B[k]);
  };
  draw7 = (txt) => {
    const bg = g.createLinearGradient(0, 0, 0, 176); bg.addColorStop(0, '#8d9f8c'); bg.addColorStop(1, '#a9b9a4');
    g.fillStyle = bg; g.fillRect(0, 0, 1304, 176);
    let x = 1304 - 112, dot = false, i = txt.length - 1;
    for (let n = 0; n < 11; n++, x -= 110) {
      digit(x, 'abcdefg', 'rgba(20,40,28,.05)');
      if (txt[i] === '.' || txt[i] === ',') { dot = txt[i--]; }
      if (dot) { g.fillStyle = '#0f1f16'; g.beginPath(); g.arc(x + 85, 146, 8, 0, 7); g.fill(); if (dot === ',') g.fillRect(x + 79, 148, 7, 18); dot = false; }
      if (i >= 0) digit(x, SEG[txt[i--]] ?? '', '#0f1f16');
    }
    cv.needsUpdate = true;
  };
  const lcd = add(new THREE.PlaneGeometry(3.26, 0.44), new THREE.MeshPhysicalMaterial({ map: cv, roughness: 0.6, clearcoat: 0.6, clearcoatRoughness: 0.06, envMapIntensity: 0.7 }), face, 0, 0.012, 0);
  lcd.rotation.x = -Math.PI / 2; lcd.castShadow = false;
}

// the tape: print it once as a picture, then slide the paper out of the slot
const LEAD = 0.62, ROW = 0.43, HEAD = LEAD + 0.86, LEN = 5.0;
const LINES = [['Credits earned', '51'], ['Active members served', '160+'], ['Contacts', '3,800+'], ['Dean’s List', 'every semester']];
const STOPS = [HEAD + 0.34, ...LINES.map((_, i) => HEAD + 0.34 + ROW * (i + 1)), LEN - 0.42, LEN];
function buildTape() {
  const U = 420, w = Math.round(TAPE * U), h = Math.round(LEN * U), m = 0.19 * U, r = rng(11);
  const ink = '#14211a';
  const map = canvasTex(w, h, (g) => {
    g.fillStyle = '#fffefb'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) { // fibres
      g.strokeStyle = r() < 0.5 ? 'rgba(120,108,80,.07)' : 'rgba(255,255,255,.35)'; g.lineWidth = 1;
      const x = r() * w, y = r() * h, a = r() * 7, l = 5 + r() * 12; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    const line = (s, x, y, size, weight, col = ink) => { g.font = `${weight} ${size * U}px ${F}`; g.fillStyle = col; g.fillText(s, x, y * U); return g.measureText(s).width; };
    // figures: every digit in its own column, struck a hair off the line like a real print wheel
    const figs = (s, y, size, weight, col = ink) => {
      g.font = `${weight} ${size * U}px ${F}`;
      const cell = g.measureText('0').width * 1.02; let x = w - m;
      for (const c of [...s].reverse()) { const own = g.measureText(c).width, cw = /\d/.test(c) ? cell : own; x -= cw; g.fillStyle = col; g.globalAlpha = 0.93 + r() * 0.07; g.fillText(c, x + (cw - own) / 2, y * U + (r() - 0.5) * 0.008 * U); }
      g.globalAlpha = 1;
    };
    g.textBaseline = 'alphabetic';
    line('Jaeden Pierre', m, LEAD + 0.36, 0.34, 800);
    line('St. Petersburg, FL', m, LEAD + 0.68, 0.215, 500);
    const y0 = HEAD + 0.34;
    LINES.forEach(([a, b], i) => {
      const y = y0 + ROW * i + 0.1;
      line(a, m, y, 0.195, 550);
      if (/\d/.test(b)) figs(b, y, 0.262, 700); else { g.textAlign = 'right'; line(b, w - m, y, 0.195, 700); g.textAlign = 'left'; }
    });
    // a dashed divider, not a sum line: the GPA is its own figure, not a total of the lines above
    const yr = y0 + ROW * 4 - 0.12, o = '#e2571a';
    g.strokeStyle = 'rgba(20,33,26,.55)'; g.lineWidth = 0.014 * U; g.setLineDash([0.07 * U, 0.05 * U]); g.beginPath(); g.moveTo(m, (yr + 0.02) * U); g.lineTo(w - m, (yr + 0.02) * U); g.stroke(); g.setLineDash([]);
    line('GPA', m, yr + 0.62, 0.34, 800, o);
    figs('3.94', yr + 0.62, 0.72, 800, o);
  }, ANISO);

  const NX = 96, NY = 130, count = (NX + 1) * (NY + 1), T = 0.012;
  const pos = new Float32Array(count * 6), uv = new Float32Array(count * 4), col = new Float32Array(count * 6), idx = [];
  const at = (i, j, k) => k * count + j * (NX + 1) + i;
  const quad = (a, b, c, d) => idx.push(a, b, c, b, d, c);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) quad(at(i, j, 0), at(i + 1, j, 0), at(i, j + 1, 0), at(i + 1, j + 1, 0));
  const frontEnd = idx.length;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) quad(at(i + 1, j, 1), at(i, j, 1), at(i + 1, j + 1, 1), at(i, j + 1, 1));
  for (let j = 0; j < NY; j++) { quad(at(0, j, 1), at(0, j, 0), at(0, j + 1, 1), at(0, j + 1, 0)); quad(at(NX, j, 0), at(NX, j, 1), at(NX, j + 1, 0), at(NX, j + 1, 1)); }
  for (let i = 0; i < NX; i++) quad(at(i, NY, 0), at(i + 1, NY, 0), at(i, NY, 1), at(i + 1, NY, 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.addGroup(0, frontEnd, 0); g.addGroup(frontEnd, idx.length - frontEnd, 1);
  const paper = { roughness: 0.92, vertexColors: true, bumpMap: grain, bumpScale: 0.05, envMapIntensity: 1.3 };
  const mesh = add(g, [new THREE.MeshStandardMaterial({ ...paper, map }), new THREE.MeshStandardMaterial({ ...paper, color: 0xefece1 })]);
  mesh.frustumCulled = false;
  // lean (from upright, + is toward the viewer) along the paper: leans back off the slot, then the end curls forward
  const lean = (s, L) => { const e = Math.max(0, s - (L - 1.15)) / 1.15; return -0.42 + 0.055 * s + 0.0035 * s ** 3 + 0.75 * e * e * Math.min(1, L / 3); };
  tape = (L) => {
    const B = 0.12; // a little paper below the slot
    let y = SLOT.y - B * 0.9, z = SLOT.z + B * 0.4, ds = (L + B) / NY;
    for (let j = 0; j <= NY; j++) {
      const s = j * ds - B, a = lean(s, L), sy = Math.cos(a), sz = Math.sin(a);
      const shade = 1 - 0.55 * Math.exp(-Math.max(0, s - 0.1) / 0.16);
      for (let i = 0; i <= NX; i++) {
        const x = (i / NX - 0.5) * TAPE, tooth = j === NY ? (i % 2) * 0.035 : 0, bow = 0.03 * (2 * i / NX - 1) ** 2 * Math.min(1, Math.max(0, s));
        for (let k = 0; k < 2; k++) {
          const q = at(i, j, k), o = bow - k * T;
          pos.set([x, y - sy * tooth - sz * o, z - sz * tooth + sy * o], q * 3);
          uv.set([i / NX, 1 - (L - s) / LEN], q * 2); col.set([shade, shade, shade], q * 3);
        }
      }
      const b = lean(s + ds / 2, L); y += Math.cos(b) * ds; z += Math.sin(b) * ds;
    }
    for (const n of ['position', 'uv', 'color']) g.attributes[n].needsUpdate = true;
    g.computeVertexNormals();
    renderer.shadowMap.needsUpdate = true;
    return V(0, y, z);
  };
}

// ---------------------------------------------------------------- framing: fit the object into the space the text leaves
const view = { az: 0, el: 0, mx: 0, my: 0, d: 20 }, look = V(0, 0, 0);
let outline = [], ready = false;
function place(mx, my) {
  const a = mx * 0.075, e = view.el + my * 0.045;
  camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(view.d).add(look);
  camera.lookAt(look);
}
function fit() {
  if (!ready) return;
  const w = canvas.clientWidth, h = canvas.clientHeight, phone = innerWidth <= 900;
  renderer.setPixelRatio(phone ? Math.min(Math.max(devicePixelRatio, 1.5), 2.5) : 2);
  renderer.setSize(w, h, false);
  rig.rotation.y = phone ? -0.2 : -0.36; view.el = phone ? 0.6 : 0.565;
  rig.updateMatrixWorld(true);
  renderer.shadowMap.needsUpdate = true;
  const box = canvas.getBoundingClientRect();
  let L = 14, R = w - 14, T = 16, B = h - 30, mid = w / 2, near = 0;
  if (!phone) {
    // the name and the resume button lead: the machine stands nearly the full height of the screen and may step over the panel's edge, never the text
    const field = document.querySelector('.field').getBoundingClientRect(), pad = field.width * 0.03, tall = Math.min(h * 0.93, 1000);
    let text = 0; const r = document.createRange(); r.selectNodeContents(document.querySelector('h1'));
    for (const el of [r, document.querySelector('.line'), document.querySelector('.facts')]) text = Math.max(text, el.getBoundingClientRect().right);
    L = text - box.left + 32; R = w - pad; mid = (field.left - box.left + w) / 2; near = text - box.left; T = (h - tall) / 2; B = T + tall;
  }
  camera.aspect = w / h; camera.clearViewOffset();
  const pts = outline.map((p) => p.clone().applyMatrix4(rig.matrixWorld)), q = V(0, 0, 0);
  look.set(0, 2.2, 0);
  const span = (d) => {
    view.d = d; place(0, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) { q.copy(p).project(camera); const x = (q.x * 0.5 + 0.5) * w, y = (0.5 - q.y * 0.5) * h; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return [x0, x1, y0, y1];
  };
  let lo = 8, hi = 90, s;
  for (let i = 0; i < 24; i++) { const d = (lo + hi) / 2; s = span(d); if (s[1] - s[0] > R - L || s[3] - s[2] > B - T) lo = d; else hi = d; }
  s = span(hi);
  const half = (s[1] - s[0]) / 2;
  // stand between the text and the right edge, a little nearer the text, so no hole opens in the middle (?apart = centred on the panel)
  if (near && !location.search.includes('apart')) mid = near + Math.max(0, w - near - 2 * half) * 0.45 + half;
  const cx = Math.min(mid, R - half);
  camera.setViewOffset(w, h, (s[0] + s[1]) / 2 - cx, (s[2] + s[3]) / 2 - (T + B) / 2, w, h);
  wake();
}

// ---------------------------------------------------------------- time
const goal = { x: 0, y: 0 }, vel = { x: 0, y: 0 };
if (!still) {
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    goal.x = (e.clientX / innerWidth) * 2 - 1; goal.y = (e.clientY / innerHeight) * 2 - 1; wake();
  });
  hero.addEventListener('pointerleave', () => { goal.x = goal.y = 0; wake(); });
}
// each figure is typed digit by digit: the key goes down, the digit shows, then the line is struck and the paper steps up. Seconds from first frame.
const KEY = 0.25, DOWN = 0.07, HOLD = 0.06, UP = 0.12, TRAVEL = 0.17;
const TYPED = [['51', 0.6], ['160', 1.6], ['3800', 2.8], ['3.94', 4.75]];
const BEATS = [1.2, 2.45, 3.9, 4.35, 6.05, 6.45], STEP = 0.35, END = 6.85;
const PRESSES = [...TYPED.flatMap(([n, at]) => [...n].map((c, i) => [c, at + i * KEY])), ['Print', 5.88]];
const out = (t) => 1 - (1 - t) ** 3, clamp = (t) => Math.min(1, Math.max(0, t));
let clock = 0, last = 0, running = false, visible = true, done = false, shown = null, fed = -1, seen = still; // seen: enough of the machine is on screen to start typing
function print(t) {
  let len = STOPS[0], txt = '';
  BEATS.forEach((b, i) => { len += (STOPS[i + 1] - STOPS[i]) * out(clamp((t - b) / STEP)); });
  if (len !== fed) tape(fed = len);
  for (const [n, at] of TYPED) if (t >= at + DOWN) txt = n.slice(0, 1 + Math.floor((t - at - DOWN) / KEY));
  if (t >= BEATS[3] && t < TYPED[3][1] + DOWN) txt = ''; // Dean's List has no figure
  if (txt !== shown) draw7(shown = txt);
  const dips = {};
  for (const [k, at] of PRESSES) dips[k] = Math.max(dips[k] || 0, clamp((t - at) / DOWN) - clamp((t - at - DOWN - HOLD) / UP));
  for (const k in dips) {
    const y = 0.03 - TRAVEL * dips[k];
    if (caps[k].position.y !== y) { caps[k].position.y = y; renderer.shadowMap.needsUpdate = true; }
  }
  done = t >= END;
}
function frame(now) {
  running = false;
  if (!visible || document.hidden || !ready) { last = 0; return; }
  const dt = Math.min(0.04, last ? (now - last) / 1000 : 0.016); last = now;
  if (!done && seen) { clock = still ? 9 : clock + dt; print(clock); }
  let moving = !done && seen;
  for (const [k, m] of [['x', 'mx'], ['y', 'my']]) {
    vel[k] += ((goal[k] - view[m]) * 42 - vel[k] * 11.5) * dt; view[m] += vel[k] * dt;
    if (Math.abs(goal[k] - view[m]) + Math.abs(vel[k]) > 0.002) moving = true;
  }
  place(view.mx, view.my);
  renderer.render(scene, camera);
  if (moving) wake(); else last = 0;
}
function wake() { if (!running) { running = true; requestAnimationFrame(frame); } }

await Promise.all([500, 650, 700, 800].map((w) => document.fonts.load(`${w} 40px ${F}`, 'Jaeden 3.94')));
buildKeys(); buildDisplay(); buildTape();
const tip = tape(LEN);
outline = [V(tip.x - TAPE / 2, tip.y, tip.z), V(TAPE / 2, tip.y, tip.z), V(TAPE / 2 , tip.y, tip.z - 0.5), V(-TAPE / 2, tip.y, tip.z - 0.5)];
for (const x of [-W / 2, W / 2]) for (const [y, z] of [[0, 2.55], [0.7, 2.62], [0, -3], [1, -3]]) outline.push(V(x, y, z));
outline.push(V(W / 2 + 0.38, 1.4, -1.4));
if (!still) { draw7(''); tape(STOPS[0]); }
ready = true; canvas.classList.add('ready');
new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(canvas);
const start = new IntersectionObserver(([e]) => { if (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= innerHeight * 0.75) { seen = true; start.disconnect(); wake(); } }, { threshold: [0.3, 0.4, 0.5] }); // the second test: a phone held sideways never shows half of it
start.observe(canvas);
// a click on the machine, or Escape, jumps to the finished tape
const finish = () => { if (!done) { clock = END; seen = true; wake(); } };
canvas.addEventListener('click', finish);
addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(); });
document.addEventListener('visibilitychange', wake);
new ResizeObserver(fit).observe(canvas);
fit();
