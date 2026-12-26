// small geometry and texture helpers, written for this page
import * as THREE from 'three';

export function rng(seed) { let s = seed * 7919 + 1; return () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; }

// normals averaged across soft edges only, weighted by face area: flats stay flat, bevels roll
export function smooth(geo, deg = 38) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, faces = [], at = new Map(), limit = Math.cos(deg * Math.PI / 180);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const key = (i) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const f = b.clone().sub(a).cross(c.clone().sub(a)); f.unit = f.clone().normalize(); faces.push(f);
    for (let k = 0; k < 3; k++) { const s = key(i + k); if (!at.has(s)) at.set(s, []); at.get(s).push(f); }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const f = faces[(i / 3) | 0]; a.set(0, 0, 0);
    for (const o of at.get(key(i))) if (o.unit.dot(f.unit) > limit) a.add(o);
    a.normalize().toArray(out, i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

export function roundRect(w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

// a side view given as [z, y, corner radius] points, pulled across the width
export function profile(pts, width, bevel) {
  const s = new THREE.Shape(), n = pts.length, v = pts.map(([z, y]) => new THREE.Vector2(-z, y));
  pts.forEach(([, , r], i) => {
    const p = v[i], a = v[(i + n - 1) % n].clone().sub(p), b = v[(i + 1) % n].clone().sub(p);
    const t = Math.min(r / Math.tan(a.angleTo(b) / 2), a.length() * 0.48, b.length() * 0.48);
    const p1 = p.clone().addScaledVector(a.normalize(), t), p2 = p.clone().addScaledVector(b.normalize(), t);
    if (i) s.lineTo(p1.x, p1.y); else s.moveTo(p1.x, p1.y);
    s.quadraticCurveTo(p.x, p.y, p2.x, p2.y);
  });
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 10, curveSegments: 14 });
  g.translate(0, 0, -width / 2 + bevel); g.rotateY(Math.PI / 2);
  return smooth(g);
}

// a moulded key: tapered sides, rolled edge, dished top. uv = its rectangle in the legend sheet
export function keycap(w, d, h, [u0, v0, uw, vh]) {
  const rings = [[0, 0, 1]];
  for (let i = 1; i <= 5; i++) rings.push([0.075 * (i / 5) ** 1.4, (h - 0.06) * i / 5, 1]);
  for (let i = 1; i <= 7; i++) { const a = i / 7 * Math.PI / 2; rings.push([0.075 + 0.06 * (1 - Math.cos(a)), h - 0.06 + 0.06 * Math.sin(a), 1]); }
  for (const q of [0.94, 0.86, 0.75, 0.6, 0.42, 0.22, 0.001]) rings.push([0.135, h - 0.035 * (1 - q * q), q]);
  const pos = [], uv = [], col = [], idx = [], C = 9, E = 6, per = 4 * (C + E);
  for (const [inset, y, q] of rings) {
    const hw = w / 2 - inset, hd = d / 2 - inset, r = Math.max(0.03, 0.13 - inset * 0.45);
    const cs = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]], ring = [];
    cs.forEach(([sx, sz, k]) => { for (let i = 0; i < C; i++) { const a = (k + i / (C - 1)) * Math.PI / 2; ring.push([sx * (hw - r) + r * Math.cos(a), sz * (hd - r) + r * Math.sin(a)]); }
      const [nx, nz, nk] = cs[(k + 1) % 4], a = nk * Math.PI / 2, e = [nx * (hw - r) + r * Math.cos(a), nz * (hd - r) + r * Math.sin(a)], s = ring[ring.length - 1];
      for (let i = 1; i <= E; i++) ring.push([s[0] + (e[0] - s[0]) * i / (E + 1), s[1] + (e[1] - s[1]) * i / (E + 1)]); });
    for (const [x, z] of ring) {
      pos.push(x * q, y, z * q); uv.push(u0 + uw * (0.5 + x * q / (w + 0.1)), v0 + vh * (0.5 - z * q / (d + 0.1)));
      const s = 0.42 + 0.58 * Math.min(1, y / (h * 0.8)); col.push(s, s, s);
    }
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < per; i++) {
    const a = j * per + i, b = j * per + (i + 1) % per, c = a + per, e = b + per; idx.push(a, c, b, b, c, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function canvasTex(w, h, paint, aniso = 8) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  return t;
}

// seamless grey noise; cell = size of a grain in pixels
export function noiseTex(size, cell, seed) {
  const r = rng(seed), n = Math.ceil(size / cell), v = Float32Array.from({ length: n * n }, r), s = (t) => t * t * (3 - 2 * t);
  const t = canvasTex(size, size, (g) => {
    const im = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * n, fy = y / size * n, i = fx | 0, j = fy | 0, a = s(fx - i), b = s(fy - j), at = (p, q) => v[(q % n) * n + p % n];
      const k = (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
      const c = cell > 4 ? 170 + 85 * k : 255 * k; im.data.set([c, c, c, 255], (y * size + x) * 4);
    }
    g.putImageData(im, 0, 0);
  });
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function blurRects(g, blur, fill, rects) {
  g.save(); g.filter = `blur(${blur}px)`; g.fillStyle = fill; for (const r of rects) g.fillRect(...r); g.restore();
}
