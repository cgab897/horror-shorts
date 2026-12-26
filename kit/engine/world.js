// world.js — places and things, all built in code (boxes, cylinders, canvas textures). Our own designs.
// buildPlace(kind, opts) -> { group, sky, night, kind, indoor, labels }   The cast stands around (0,0,0) facing +Z.
// makeThing(name, opts) -> THREE.Group (about 1-2 studs, sitting on y=0) with userData.h (height)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat } from './char.js';
import { put, hasModel, model } from './models.js';

const rb = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
function box(g, w, h, d, c, x, y, z, o = {}) { const m = new THREE.Mesh(o.round === false ? new THREE.BoxGeometry(w, h, d) : rb(w, h, d, o.r ?? 0.08), typeof c === 'string' || typeof c === 'number' ? mat(c, o) : c); m.position.set(x, y, z); m.castShadow = o.shadow !== false; m.receiveShadow = true; g.add(m); return m; }
function cyl(g, r1, r2, h, c, x, y, z, seg = 20, o = {}) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), typeof c === 'string' ? mat(c, o) : c); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; }
function sph(g, r, c, x, y, z, o = {}) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), typeof c === 'string' ? mat(c, o) : c); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function canvasTex(w, h, draw, repeat) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t; }
const noiseFill = (g, w, h, base, spread, n = 900, R = rng(3)) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const c = new THREE.Color(base).offsetHSL(0, 0, (R() - 0.5) * spread); g.fillStyle = '#' + c.getHexString(); g.fillRect(R() * w, R() * h, 3 + R() * 6, 3 + R() * 6); } };
const TEX = {};
function tex(name) {
  if (TEX[name]) return TEX[name];
  const T = {
    grass: () => canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#4caf3a', 0.1, 2600); g.strokeStyle = 'rgba(30,90,20,0.35)'; g.lineWidth = 2; const R2 = rng(8); for (let i = 0; i < 500; i++) { const x = R2() * w, y = R2() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R2() - 0.5) * 4, y - 6 - R2() * 6); g.stroke(); } }, [60, 60]),
    road: () => canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#55575e', 0.05, 900); g.fillStyle = '#f2f2f2'; for (let x = 0; x < w; x += 128) g.fillRect(x + 16, h / 2 - 5, 70, 10); }, [12, 1]),
    side: () => canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#c9c6bf', 0.04, 400); g.strokeStyle = '#a9a59d'; g.lineWidth = 4; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } }, [24, 1]),
    cobble: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#9b958a'; g.fillRect(0, 0, w, h); const R = rng(9); for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 * 16; x < w; x += 32) { const c = new THREE.Color('#cfc6b4').offsetHSL(0, 0, (R() - 0.5) * 0.12); g.fillStyle = '#' + c.getHexString(); g.beginPath(); g.roundRect(x + 2, y + 2, 28, 28, 8); g.fill(); } }, [24, 24]),
    wood: () => canvasTex(256, 256, (g, w, h) => { const R = rng(5); for (let y = 0; y < h; y += 32) { const c = new THREE.Color('#c9945c').offsetHSL(0, 0, (R() - 0.5) * 0.1); g.fillStyle = '#' + c.getHexString(); g.fillRect(0, y, w, 32); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y, w, 2); g.fillRect(R() * w, y, 2, 32); } }, [6, 6]),
    tile: () => canvasTex(256, 256, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#e9edf2' : '#bcc8d8'; g.fillRect(x * 64, y * 64, 64, 64); } }, [8, 8]),
    carpet: () => canvasTex(256, 256, (g, w, h) => noiseFill(g, w, h, '#7c8fb8', 0.05, 2000), [4, 4]),
    brick: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#c9bfb2'; g.fillRect(0, 0, w, h); const R = rng(2); for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 * -32; x < w; x += 64) { const c = new THREE.Color('#b8553f').offsetHSL(0, 0, (R() - 0.5) * 0.08); g.fillStyle = '#' + c.getHexString(); g.fillRect(x + 3, y + 3, 58, 26); } }, [2, 2]),
  }[name]; TEX[name] = T(); return TEX[name];
}
function plane(g, w, d, m, x = 0, y = 0, z = 0) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; g.add(p); return p; }

// ---------- text on things ----------
export function textCanvas(text, o = {}) {
  const W = o.w || 1024, H = o.h || 512;
  return canvasTex(W, H, (g) => {
    g.fillStyle = o.bg || '#fff'; if (o.round !== false) { g.beginPath(); g.roundRect(0, 0, W, H, o.radius ?? 40); g.fill(); } else g.fillRect(0, 0, W, H);
    if (o.border) { g.lineWidth = 28; g.strokeStyle = o.border; g.beginPath(); g.roundRect(14, 14, W - 28, H - 28, (o.radius ?? 40) - 10); g.stroke(); }
    const lines = String(text).toUpperCase().split('\n'); let fs = o.size || 200; g.font = `${fs}px "Lilita One"`;
    const widest = () => Math.max(...lines.map((l) => g.measureText(l).width));
    while ((widest() > W * 0.86 || fs * lines.length * 1.05 > H * 0.82) && fs > 20) { fs -= 6; g.font = `${fs}px "Lilita One"`; }
    g.fillStyle = o.color || '#d4202c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * fs * 1.05 + fs * 0.06));
  });
}
function textPanel(g, text, w, h, o, x, y, z) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: textCanvas(text, { w: 1024, h: Math.round(1024 * h / w), ...o }), roughness: 0.8, transparent: true })); m.position.set(x, y, z); g.add(m); return m; }

// ---------- scenery pieces ----------
function tree(g, x, z, s = 1, R = Math.random) { const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s); g.add(t); cyl(t, 0.35, 0.45, 3, '#7a5233', 0, 1.5, 0, 10); const c = ['#3f9a3a', '#4fae43', '#358a34'][Math.floor(R() * 3)]; sph(t, 2.1, c, 0, 4.2, 0); sph(t, 1.5, c, 1.2, 3.6, 0.4); sph(t, 1.5, c, -1.1, 3.8, -0.3); return t; }
function foreground(g, R) { // plants near the camera so the lower frame is never an empty lawn
  for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1, x = side * (3.5 + R() * 9), z = 2 + R() * 12; if (R() < 0.5) bush(g, x, z, 0.5 + R() * 0.5); else for (let k = 0; k < 5; k++) { cyl(g, 0.03, 0.03, 0.6, '#3f8a34', x + k * 0.3, 0.3, z + (k % 2) * 0.3, 5); sph(g, 0.16, ['#ff6b8a', '#ffd34d', '#ffffff', '#c35aff', '#ff8a3d'][(i + k) % 5], x + k * 0.3, 0.65, z + (k % 2) * 0.3); } }
}
function bush(g, x, z, s = 1) { sph(g, 0.9 * s, '#3f9a3a', x, 0.6 * s, z); sph(g, 0.7 * s, '#4fae43', x + 0.7 * s, 0.5 * s, z + 0.2); }
function lamp(g, x, z) { cyl(g, 0.12, 0.16, 5, '#2b2f38', x, 2.5, z, 10); box(g, 0.6, 0.5, 0.6, mat('#fff6c8', { emissive: '#ffe9a0', emissiveIntensity: 0.6 }), x, 5.1, z); }
function fence(g, x0, x1, z) { for (let x = x0; x <= x1; x += 1) box(g, 0.25, 1.3, 0.2, '#f4f1ea', x, 0.65, z, { r: 0.05 }); box(g, x1 - x0 + 0.3, 0.2, 0.15, '#f4f1ea', (x0 + x1) / 2, 0.95, z, { r: 0.04 }); box(g, x1 - x0 + 0.3, 0.2, 0.15, '#f4f1ea', (x0 + x1) / 2, 0.45, z, { r: 0.04 }); }
function windowPane(g, w, h, x, y, z, night, frame = '#fff') { box(g, w + 0.3, h + 0.3, 0.2, frame, x, y, z); const m = mat(night ? '#ffd77a' : '#9fd3f5', { emissive: night ? '#ffc65a' : '#000', emissiveIntensity: night ? 0.9 : 0, roughness: 0.2 }); box(g, w, h, 0.22, m, x, y, z + 0.02, { r: 0.02 }); box(g, 0.12, h, 0.24, frame, x, y, z + 0.03, { r: 0.02 }); box(g, w, 0.12, 0.24, frame, x, y, z + 0.03, { r: 0.02 }); }
// textures for houses: clapboard siding and roof shingles, one per colour (cached)
const SIDING = {}, SHINGLE = {};
function sidingMat(hex) { if (!SIDING[hex]) { const c = new THREE.Color(hex); SIDING[hex] = mat('#ffffff', { map: canvasTex(128, 128, (g, w, h) => { g.fillStyle = hex; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { g.fillStyle = '#' + c.clone().multiplyScalar(0.82).getHexString(); g.fillRect(0, y + 13, w, 3); g.fillStyle = '#' + c.clone().multiplyScalar(1.06).getHexString(); g.fillRect(0, y, w, 3); } }, [3, 3]), rough: 0.85 }); } return SIDING[hex]; }
function shingleMat(hex) { if (!SHINGLE[hex]) { const c = new THREE.Color(hex), R = rng(hex.length * 7); SHINGLE[hex] = mat('#ffffff', { map: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#' + c.clone().multiplyScalar(0.7).getHexString(); g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = ((y / 16) % 2) * -16; x < w; x += 32) { g.fillStyle = '#' + c.clone().multiplyScalar(0.92 + R() * 0.16).getHexString(); g.fillRect(x + 1, y + 1, 30, 13); } }, [4, 3]), rough: 0.9 }); } return SHINGLE[hex]; }
function detailWindow(h, x, y, z, ww, wh, night, shutter) {
  box(h, ww + 0.36, wh + 0.36, 0.22, '#ffffff', x, y, z, { r: 0.04 });                                  // frame
  const glass = mat(night ? '#ffd77a' : '#8ec9ee', { emissive: night ? '#ffc65a' : '#1d3a55', emissiveIntensity: night ? 0.9 : 0.15, roughness: 0.15 });
  box(h, ww, wh, 0.24, glass, x, y, z + 0.01, { r: 0.02 });
  box(h, 0.1, wh, 0.26, '#ffffff', x, y, z + 0.02, { r: 0.02 }); box(h, ww, 0.1, 0.26, '#ffffff', x, y, z + 0.02, { r: 0.02 }); // cross bars
  box(h, ww + 0.6, 0.16, 0.42, '#ffffff', x, y - wh / 2 - 0.2, z + 0.1, { r: 0.03 });                    // sill
  if (shutter) for (const sx of [-1, 1]) { box(h, 0.5, wh + 0.2, 0.12, shutter, x + sx * (ww / 2 + 0.48), y, z + 0.02, { r: 0.03 }); for (let k = -2; k <= 2; k++) box(h, 0.42, 0.05, 0.14, '#' + new THREE.Color(shutter).multiplyScalar(0.8).getHexString(), x + sx * (ww / 2 + 0.48), y + k * wh * 0.17, z + 0.04, { r: 0.01, shadow: false }); }
}
// a suburban house with a gable roof that sits on its walls, siding, trim, shutters, porch and chimney
export function house(g, x, z, o = {}) {
  const R = o.R || Math.random, h = new THREE.Group(); h.position.set(x, 0, z); h.rotation.y = o.rot || 0; g.add(h);
  const W = o.w || 9, H = o.h || 6, D = 7, F = 0.5, OV = 0.55;
  const wallC = o.wall || ['#f2e3c6', '#cfe3f3', '#f6d1c5', '#dfe8c9', '#f3f0e8', '#e6d5f0', '#ffe9a8', '#c9d8e8'][Math.floor(R() * 8)];
  const roofC = o.roof || ['#c4473a', '#5a6378', '#3d6aa8', '#7b4a32', '#4f6a3a'][Math.floor(R() * 5)];
  const trim = '#ffffff', shutter = ['#2f5aa8', '#2f6a3a', '#8b2f2f', '#3a3f55', null][Math.floor(R() * 5)];
  box(h, W + 0.3, F, D + 0.3, '#9a958c', 0, F / 2, 0, { r: 0.03 });                                     // foundation
  const wm = sidingMat(wallC); box(h, W, H, D, wm, 0, F + H / 2, 0, { r: 0.02 });                         // walls
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(h, 0.3, H, 0.3, trim, sx * W / 2, F + H / 2, sz * D / 2, { r: 0.03 }); // corner boards
  // gable roof: the slope starts exactly at the wall top; gable triangles fill the ends
  const top = F + H, rh = W * 0.36, half = W / 2 + OV, len = Math.hypot(half, rh * (half / (W / 2))), ang = Math.atan2(rh, W / 2);
  const tri = new THREE.Shape(); tri.moveTo(-W / 2, 0); tri.lineTo(W / 2, 0); tri.lineTo(0, rh); tri.closePath();
  for (const sz of [-1, 1]) { const gm = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }), wm); gm.position.set(0, top, sz * D / 2 - (sz > 0 ? 0.12 : 0)); gm.castShadow = true; h.add(gm); }
  const rm = shingleMat(roofC);
  for (const sx of [-1, 1]) { const slab = new THREE.Mesh(rb(len, 0.28, D + OV * 2, 0.05), rm); slab.position.set(sx * (half / 2 - OV / 2) * 1.0 + sx * 0.0, top + rh / 2 - 0.08 + 0.14, 0); slab.position.x = sx * (W / 4 + OV / 2 - 0.02); slab.position.y = top + rh / 2 - (OV * Math.tan(ang)) / 2 + 0.14; slab.rotation.z = -sx * ang; slab.castShadow = true; h.add(slab); }
  box(h, 0.35, 0.35, D + OV * 2 + 0.05, '#' + new THREE.Color(roofC).multiplyScalar(0.6).getHexString(), 0, top + rh + 0.12, 0, { r: 0.08 }); // ridge cap
  for (const sz of [-1, 1]) box(h, W + 0.4, 0.22, 0.2, trim, 0, top + 0.05, sz * (D / 2 + 0.08), { r: 0.03 }); // eave trim
  if (R() < 0.7) { const cx = (R() < 0.5 ? -1 : 1) * W * 0.25; box(h, 0.9, rh + 1.2, 0.9, mat('#fff', { map: tex('brick') }), cx, top + rh * 0.55 + 0.4, -D * 0.15, { r: 0.03 }); box(h, 1.1, 0.2, 1.1, '#5a5550', cx, top + rh + 1.0, -D * 0.15, { r: 0.03 }); }
  // front: door with frame, porch roof on posts, steps; windows with shutters
  const fz = D / 2 + 0.06, doorC = o.door || ['#8b5a3c', '#c8202f', '#2e5aa8', '#2f8a4a', '#f0c22a'][Math.floor(R() * 5)];
  box(h, 1.9, 3.2, 0.2, trim, 0, F + 1.6, fz, { r: 0.03 }); box(h, 1.5, 2.9, 0.24, doorC, 0, F + 1.45, fz + 0.02, { r: 0.04 });
  box(h, 1.1, 1.0, 0.26, '#' + new THREE.Color(doorC).multiplyScalar(0.82).getHexString(), 0, F + 2.2, fz + 0.03, { r: 0.03 }); sph(h, 0.1, '#ffcc22', 0.5, F + 1.4, fz + 0.18);
  const porch = R() < 0.6; if (porch) { box(h, 3.6, 0.2, 2.0, trim, 0, F + 3.55, fz + 1.0, { r: 0.04 }); for (const sx of [-1, 1]) cyl(h, 0.1, 0.1, 3.5, trim, sx * 1.6, F + 1.75, fz + 1.85, 10); }
  for (let k = 0; k < 2; k++) box(h, 2.2 - k * 0.3, 0.25, 0.8 - k * 0.3, '#b9b2a5', 0, 0.12 + k * 0.25, fz + 0.5 + (porch ? 0 : 0) - k * 0.15, { r: 0.03 });
  for (const sx of [-1, 1]) detailWindow(h, sx * W * 0.3, F + 2.3, fz, 1.6, 1.5, o.night, shutter);
  if (H > 5) for (const sx of [-1, 1, 0]) if (sx || !porch) detailWindow(h, sx * W * 0.3, F + H - 1.4, fz, 1.4, 1.2, o.night, shutter);
  if (o.sign) textPanel(h, o.sign, Math.min(W - 1, 7), 1.5, { bg: o.signBg || '#fff', color: o.signColor || '#c8202f', border: o.signBorder }, 0, top + rh * 0.4, fz + 0.15);
  // yard: hedge or flowers under the windows
  for (const sx of [-1, 1]) { if (R() < 0.6) box(h, 2.4, 0.9, 0.9, '#3f9a3a', sx * W * 0.3, 0.45, fz + 0.9, { r: 0.35 }); else for (let k = 0; k < 4; k++) sph(h, 0.22, ['#ff6b8a', '#ffd34d', '#ffffff', '#c35aff'][k], sx * W * 0.3 - 0.9 + k * 0.6, 0.35, fz + 0.7); }
  return h;
}
function shop(g, x, z, name, color, night) {
  const h = new THREE.Group(); h.position.set(x, 0, z); g.add(h); const fz = 3.05, brick = name.length % 3 === 0;
  box(h, 9, 7.4, 6, brick ? mat('#fff', { map: tex('brick') }) : sidingMat(color), 0, 3.7, 0, { r: 0.02 });
  box(h, 9.5, 0.5, 6.5, '#f4f1ea', 0, 7.5, 0, { r: 0.04 }); box(h, 9.7, 0.25, 6.7, '#d8d2c6', 0, 7.85, 0, { r: 0.03 });   // cornice
  for (const sx of [-1, 1]) box(h, 0.5, 7.4, 0.4, '#f4f1ea', sx * 4.5, 3.7, fz - 0.1, { r: 0.04 });                         // pilasters
  box(h, 9, 0.6, 0.4, '#3a3f4a', 0, 0.3, fz - 0.05, { r: 0.03 });                                                           // base
  // shop window with frame and display goods, door with glass and handle
  box(h, 5.4, 3.2, 0.2, '#2b2f38', -1.3, 2.2, fz, { r: 0.04 }); box(h, 5.0, 2.8, 0.22, mat(night ? '#ffd77a' : '#9fd3f5', { emissive: night ? '#ffc65a' : '#1d3a55', emissiveIntensity: night ? 0.9 : 0.2, roughness: 0.1 }), -1.3, 2.2, fz + 0.01, { r: 0.02 });
  box(h, 0.12, 2.8, 0.24, '#2b2f38', -1.3, 2.2, fz + 0.02, { r: 0.02 });
  for (let k = 0; k < 5; k++) box(h, 0.6, 0.6 + (k % 2) * 0.4, 0.5, ['#e14b4b', '#f0c22a', '#2f86de', '#2fae62', '#ff7fb0'][(k + name.length) % 5], -3.2 + k * 0.95, 1.1 + (k % 2) * 0.2, fz - 0.5, { r: 0.08 });
  box(h, 1.8, 3.4, 0.2, '#2b2f38', 3.1, 1.7, fz, { r: 0.03 }); box(h, 1.2, 2.0, 0.22, mat('#9fd3f5', { roughness: 0.1 }), 3.1, 2.1, fz + 0.01, { r: 0.02 }); box(h, 0.12, 0.5, 0.3, '#d9d9d9', 2.5, 1.6, fz + 0.12, { r: 0.04 });
  // striped awning
  const stripes = canvasTex(128, 32, (c, w, hh) => { const col = ['#e14b4b', '#2f86de', '#2fae62', '#f0a32a'][name.length % 4]; for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffffff' : col; c.fillRect(i * 16, 0, 16, hh); } });
  const aw = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.15, 2.4), mat('#fff', { map: stripes })); aw.position.set(0, 4.35, fz + 1.05); aw.rotation.x = 0.32; aw.castShadow = true; h.add(aw);
  for (let i = 0; i < 9; i++) { const v = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.45, 3), mat(i % 2 ? '#ffffff' : ['#e14b4b', '#2f86de', '#2fae62', '#f0a32a'][name.length % 4])); v.rotation.x = Math.PI; v.rotation.y = Math.PI / 6; v.position.set(-4.1 + i * 1.02, 3.75, fz + 2.15); h.add(v); }
  // sign board with border + upstairs windows
  box(h, 7.4, 1.7, 0.2, '#2b2f38', 0, 5.6, fz + 0.04, { r: 0.06 }); textPanel(h, name, 7, 1.4, { bg: '#fffaf0', color: '#222', radius: 18 }, 0, 5.6, fz + 0.16);
}

// ---------- skies ----------
function skyDome(kind) {
  const top = { day: '#2f86ef', dusk: '#6b4fa8', night: '#0b1430', fog: '#a9b2bd', red: '#3a0b0b', storm: '#4a5361' }[kind] || '#4f9df2';
  const hor = { day: '#b9defd', dusk: '#ffb07a', night: '#25386b', fog: '#d8dde3', red: '#a3341c', storm: '#8d96a2' }[kind] || '#cfe9ff';
  const t = canvasTex(16, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(0.62, hor); gr.addColorStop(1, hor); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -1;
  return m;
}
function clouds(g, R, n = 9, y = 45) { const m = mat('#ffffff', { rough: 1, emissive: '#ffffff', emissiveIntensity: 0.35 }); for (let i = 0; i < n; i++) { const c = new THREE.Group(); c.position.set((R() - 0.5) * 260, y + R() * 25, -90 - R() * 140); for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(rb(10 + R() * 10, 5 + R() * 3, 7, 2.4), m); b.position.set(k * 7 - 10, R() * 2, R() * 3); c.add(b); } g.add(c); } }
function stars(g) { const p = []; const R = rng(11); for (let i = 0; i < 500; i++) { const a = R() * Math.PI * 2, e = 0.15 + R() * 1.2; p.push(Math.cos(a) * Math.cos(e) * 800, Math.sin(e) * 800, Math.sin(a) * Math.cos(e) * 800); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#fff', size: 2.2, sizeAttenuation: false, fog: false }))); const moon = new THREE.Mesh(new THREE.SphereGeometry(28, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff7d6', fog: false })); moon.position.set(-180, 260, -700); g.add(moon); }

// ---------- rooms ----------
function room(g, o) {
  const W = o.w || 20, D = 12, H = 11, wallC = o.wall || '#e9dcc4';
  plane(g, W, D + 10, mat('#fff', { map: tex(o.floor || 'wood'), rough: 0.7 }), 0, 0, -1);
  const wm = mat(wallC, { rough: 0.9 });
  box(g, W, H, 0.4, wm, 0, H / 2, -6, { round: false, shadow: false });
  box(g, 0.4, H, D + 6, wm, -W / 2, H / 2, -1, { round: false, shadow: false }); box(g, 0.4, H, D + 6, wm, W / 2, H / 2, -1, { round: false, shadow: false });
  box(g, W, 0.5, 0.5, o.trim || '#ffffff', 0, 0.25, -5.75, { round: false });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D + 6), new THREE.MeshBasicMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#eeebe4'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#b9b4aa'; x.lineWidth = 5; for (let k = 0; k <= 256; k += 64) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 256); x.stroke(); x.beginPath(); x.moveTo(0, k); x.lineTo(256, k); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 4, (D + 6) / 4); t.colorSpace = THREE.SRGBColorSpace; return t; })() })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -1); g.add(ceil); // flat: no light hotspot
  box(g, W, 0.35, 0.3, new THREE.MeshBasicMaterial({ color: '#d2cdc3' }), 0, H - 0.17, -5.85, { round: false, shadow: false }); // crown moulding
  for (const x of [-5, 5]) box(g, 3.4, 0.12, 1.4, new THREE.MeshBasicMaterial({ color: '#fffbea' }), x, H - 0.06, -2, { round: false, shadow: false }); // ceiling light panels
  if (o.windows !== false) for (const x of o.windowsAt || [-6, 6]) { windowPane(g, 3.2, 2.8, x, 4.6, -5.75, o.night); }
  return { W, D, H };
}
function sofa(g, x, z, c = '#4a74c9') { box(g, 5, 1.2, 2, c, x, 0.9, z); box(g, 5, 1.8, 0.6, c, x, 1.6, z - 0.8); box(g, 0.6, 1.5, 2, c, x - 2.5, 1.2, z); box(g, 0.6, 1.5, 2, c, x + 2.5, 1.2, z); }
function table(g, x, z, w = 4, d = 2.4, c = '#a8703e', h = 2.2) { box(g, w, 0.25, d, c, x, h, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.25, h, 0.25, c, x + sx * (w / 2 - 0.3), h / 2, z + sz * (d / 2 - 0.3)); }
function plant(g, x, z) { cyl(g, 0.55, 0.45, 1, '#c96b3c', x, 0.5, z); sph(g, 0.9, '#3f9a3a', x, 1.6, z); sph(g, 0.6, '#4fae43', x + 0.5, 2.1, z); }
function tv(g, x, y, z) { box(g, 4.2, 2.5, 0.25, '#15171c', x, y, z); box(g, 3.9, 2.2, 0.27, mat('#2a3a55', { emissive: '#4b6aa0', emissiveIntensity: 0.25 }), x, y, z + 0.02, { r: 0.02 }); }
function picture(g, x, y, z, c) { box(g, 2.2, 1.6, 0.12, '#6b4a2f', x, y, z); box(g, 1.9, 1.3, 0.14, c || '#7fb7e6', x, y, z + 0.01, { r: 0.02 }); }


// a KayKit picture frame with a little painting in it (the pack's frames are empty)
const PAINT = [['#8fd0ff', '#7bc66a', '#ffd34d'], ['#ffb37a', '#c45a8a', '#ffe08a'], ['#bfe3ff', '#5a8ad6', '#ffffff'], ['#f6d6a8', '#e0603c', '#2f86de']];
function framed(g, name, x, z, y, seed = 0) { const m = put(g, name, x, z, 0, 1, y); if (!m) return; const b = new THREE.Box3().setFromObject(m), w = (b.max.x - b.min.x) * 0.72, h = (b.max.y - b.min.y) * 0.7, c = PAINT[seed % PAINT.length];
  const t = canvasTex(128, 128, (cx, W, H) => { const gr = cx.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, c[0]); gr.addColorStop(1, '#ffffff'); cx.fillStyle = gr; cx.fillRect(0, 0, W, H); cx.fillStyle = c[2]; cx.beginPath(); cx.arc(W * 0.72, H * 0.3, W * 0.12, 0, 7); cx.fill(); cx.fillStyle = c[1]; cx.beginPath(); cx.moveTo(0, H); cx.lineTo(0, H * 0.62); cx.quadraticCurveTo(W * 0.3, H * 0.4, W * 0.55, H * 0.62); cx.quadraticCurveTo(W * 0.8, H * 0.8, W, H * 0.55); cx.lineTo(W, H); cx.fill(); }, [1, 1]);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); pl.position.set(x, (b.min.y + b.max.y) / 2, b.max.z - 0.02); g.add(pl); }
const ROOMS = {
  living(g, o) { room(g, { ...o, wall: o.wall || '#cfe0c4' });
    if (hasModel('couch')) { put(g, 'rug_rectangle_stripes_A', 0, -2.6, 0, 1.35); put(g, 'couch_pillows', 0, -4.3); put(g, 'armchair_pillows', -6.4, -3.4, 0.55); put(g, 'table_low', 0, -1.4); put(g, 'cactus_small_A', 0.6, -1.4, 0, 1, 1.0); put(g, 'book_set', -0.7, -1.4, 0.3, 1, 1.0);
      put(g, 'lamp_standing', -3.6, -4.6); put(g, 'cabinet_medium_decorated', 7.2, -5.0); put(g, 'cactus_medium_A', 9, -4.6); put(g, 'shelf_B_large_decorated', -6.2, -5.65, 0, 1, 4.6); framed(g, 'pictureframe_large_A', 3.4, -5.75, 5.4, 0); tv(g, 6.9, 4.4, -5.6); }
    else { sofa(g, 0, -4.2); tv(g, -6.5, 3.6, -5.6); plant(g, 8, -4.5); plant(g, -8.5, -4.5); picture(g, -6.8, 5.6, -5.7, '#f2b76b'); plane(g, 8, 5, mat('#c7604a'), 0, 0.02, -1.5); } },
  kitchen(g, o) { room(g, { ...o, wall: o.wall || '#f3e2c4', floor: 'tile', windowsAt: [0] }); for (let x = -8; x <= 8; x += 2.2) { box(g, 2.1, 2.4, 2, '#f7f7f7', x, 1.2, -4.8); box(g, 2.1, 0.2, 2.1, '#8d6e58', x, 2.5, -4.8); } box(g, 2.4, 5, 2, '#dfe6ee', -8.2, 2.5, -4.6); box(g, 2.6, 2.4, 2, '#30333a', 4, 1.21, -4.79); for (const x of [3.4, 4.6]) cyl(g, 0.35, 0.35, 0.06, '#111', x, 2.64, -4.6); if (hasModel('table_medium')) { put(g, 'table_medium', 6.5, -1.8); put(g, 'chair_A_wood', 5.2, -1.8, Math.PI / 2); put(g, 'chair_A_wood', 7.8, -1.8, -Math.PI / 2); put(g, 'cactus_small_B', 6.5, -1.8, 0, 1, 2.4); } else table(g, 0, 0.8 - 4, 4, 2.4, '#b07b48', 2.0); },
  classroom(g, o) { room(g, { ...o, wall: o.wall || '#f0e3c0', floor: 'tile', windowsAt: [-7.5] }); box(g, 9, 3.4, 0.2, '#2f5a3e', 1, 4.6, -5.7); box(g, 9.4, 3.8, 0.15, '#8b5a3c', 1, 4.6, -5.78); textPanel(g, o.board || 'A+B=C', 8, 3, { bg: 'rgba(0,0,0,0)', color: '#f2f2f2', round: false }, 1, 4.6, -5.55); for (let x = -6; x <= 6; x += 4) { if (hasModel('table_small')) { put(g, 'table_small', x, -2.8); put(g, 'chair_B_wood', x, -1.6, Math.PI); } else table(g, x, -2.5, 2.4, 1.6, '#c99b62', 1.6); } box(g, 1.2, 1.2, 0.1, '#fff', 7.5, 6.6, -5.7); },
  bedroom(g, o) { room(g, { ...o, wall: o.wall || '#d9d3f2', floor: 'carpet' });
    if (hasModel('bed_double_A')) { put(g, 'bed_single_A', -6.2, -3.6); put(g, 'cabinet_small', -2.9, -5.1); put(g, 'lamp_table', -2.9, -5.1, 0, 1, 1.7); put(g, 'rug_oval_A', 0, -1.5, 0, 1.2); put(g, 'table_small', 6, -4.6); put(g, 'chair_A', 6, -3.2, Math.PI); put(g, 'shelf_A_big', 6, -5.65, 0, 1, 4.2); framed(g, 'pictureframe_medium', 0, -5.75, 5.2, 3); put(g, 'cactus_small_B', 7.6, -4.6, 0, 1, 1.8); }
    else { box(g, 4, 1.2, 6, '#7a5a8a', -6.5, 0.6, -3); box(g, 4, 0.5, 6, '#f4f4f4', -6.5, 1.4, -3); table(g, 6, -4.5, 3.5, 1.8, '#a8703e', 2.2); picture(g, 4.5, 6, -5.7, '#ff8db1'); } },
  hallway(g, o) { room(g, { ...o, wall: o.wall || '#e7e1d2', floor: 'tile', windows: false }); for (let x = -9; x <= 9; x += 1.5) { box(g, 1.4, 5.5, 1, o.lockers || '#2f62c7', x, 2.75, -5.4, { r: 0.04 }); for (let k = 0; k < 3; k++) box(g, 0.8, 0.08, 0.05, '#1c3f88', x, 4.6 + k * 0.2, -4.88, { r: 0.01 }); } if (o.banner) textPanel(g, o.banner, 9, 1.4, { bg: '#ffd34d', color: '#1f3e8a' }, 0, 7.2, -5.7); },
  hospital(g, o) { room(g, { ...o, wall: o.wall || '#dff0ee', floor: 'tile' }); for (const x of [-8.5, 0.5, 9]) box(g, 0.15, 5.5, 2.6, '#9fd3e6', x, 4.2, -4.2, { r: 0.04 }); textPanel(g, 'HOSPITAL', 5, 1.0, { bg: '#ffffff', color: '#d4202c', border: '#d4202c' }, -5.2, 8.4, -5.7); plant(g, -2.5, -5); box(g, 1.2, 0.9, 0.3, '#21252c', 7.5, 5.5, -5.6); box(g, 1.0, 0.7, 0.32, mat('#1f8f5a', { emissive: '#1fcf7a', emissiveIntensity: 0.5 }), 7.5, 5.5, -5.58); if (hasModel('bed_single_B')) { for (const x of [-6, 5]) { put(g, 'bed_single_A', x, -3.4); put(g, 'cabinet_small', x + 2.6, -5.1); } put(g, 'chair_C', 8.6, -2.6, -0.8); put(g, 'cactus_small_A', 7.6, -5.1, 0, 1, 1.7); } else for (const x of [-6, 5]) { box(g, 3, 1.4, 6, '#d0d6dc', x, 0.7, -3); box(g, 3, 0.4, 6, '#ffffff', x, 1.6, -3); box(g, 3, 0.4, 1.3, '#8fd0e8', x, 1.8, -5.3); } cyl(g, 0.08, 0.08, 5, '#b0b6be', -1.5, 2.5, -4.5, 8); box(g, 1.2, 0.8, 0.3, '#21252c', -1.5, 4.8, -4.4); },
  shop(g, o) { room(g, { ...o, wall: o.wall || '#f7ecd2', floor: 'tile', windowsAt: [-7] }); for (let x = 1; x <= 9; x += 4) for (let y = 1; y <= 5; y += 2) { box(g, 3.6, 0.2, 1.4, '#a8703e', x, y, -5.2); for (let k = 0; k < 5; k++) box(g, 0.5, 0.8, 0.5, ['#e14b4b', '#2f86de', '#f0c22a', '#2fae62'][(k + y) % 4], x - 1.4 + k * 0.7, y + 0.5, -5.2, { r: 0.06 }); } box(g, 6, 2.2, 1.8, '#8b5a3c', -4, 1.1, -3.4); },
  office(g, o) { room(g, { ...o, wall: o.wall || '#e3e7ee', floor: 'carpet' });
    if (hasModel('table_medium_long')) { put(g, 'table_medium_long', 0, -4.2, 0, 1.15); put(g, 'chair_B', 0, -5.3); box(g, 2.4, 1.5, 0.15, '#15171c', 0, 3.4, -4.4); put(g, 'shelf_B_large_decorated', -6, -5.65, 0, 1, 4.4); put(g, 'shelf_B_small_decorated', -6, -5.65, 0, 1, 2.6); put(g, 'cabinet_medium', 6.5, -5.0); put(g, 'cactus_medium_B', 6.5, -5.0, 0, 1, 2.3); framed(g, 'pictureframe_large_B', 4, -5.75, 5.6, 1); put(g, 'lamp_standing', -9, -4.8); put(g, 'rug_rectangle_B', 0, -2, 0, 1.4); }
    else { table(g, 0, -4, 6, 2.4, '#5b4632', 2.2); box(g, 2.4, 1.5, 0.15, '#15171c', 0, 3.2, -4.4); picture(g, -6, 5, -5.7); plant(g, 8, -4.5); } },
  cafeteria(g, o) { room(g, { ...o, wall: o.wall || '#f6e7b9', floor: 'tile' }); if (hasModel('table_medium_long')) for (const x of [-6, 0, 6]) { put(g, 'table_medium_long', x, -3.4); put(g, 'chair_stool', x - 1.4, -2.2); put(g, 'chair_stool', x + 1.4, -2.2); } else for (const x of [-6, 0, 6]) table(g, x, -3.4, 4.5, 2.2, '#4f88d6', 1.8); box(g, 20, 1.8, 1.5, '#c7ccd3', 0, 0.9, -5.3); },
  hall(g, o) { room(g, { ...o, wall: o.wall || '#ece2cf', floor: 'wood', windowsAt: [-7, 7] }); box(g, 10, 1, 4, '#8b5a3c', 0, 0.5, -4); for (const x of [-3, 3]) { box(g, 1.2, 0.3, 1.2, '#2b2b2b', x, 1.15, -4); } if (o.banner) textPanel(g, o.banner, 9, 1.4, { bg: '#c8202f', color: '#fff' }, 0, 7.2, -5.7); },
  dark(g, o) { room(g, { ...o, wall: o.wall || '#2a2733', floor: 'wood', windows: false }); },
};

// ---------- outdoor places ----------
function outdoorBase(g, o, R) {
  plane(g, 1200, 1200, mat('#fff', { map: tex(o.ground || 'grass'), rough: 0.95 }), 0, -0.01, 0);
}
const OUT = {
  suburb(g, o, R) { outdoorBase(g, o, R); plane(g, 300, 8, mat('#fff', { map: tex('road') }), 0, 0.01, -9); plane(g, 300, 3, mat('#fff', { map: tex('side') }), 0, 0.02, -4); plane(g, 300, 3, mat('#fff', { map: tex('side') }), 0, 0.02, -14.5);
    for (let i = -4; i <= 4; i++) { house(g, i * 13 + (R() - 0.5) * 2, -22, { R, night: o.night, h: 5 + Math.floor(R() * 2) * 2, sign: o.signs?.[i + 4] }); if (i % 2 === 0) tree(g, i * 13 + 6.5, -18, 0.9, R); lamp(g, i * 13 + 3, -16.5); }
    fence(g, -40, -6, -1.5); fence(g, 6, 40, -1.5);
    for (let i = -3; i <= 3; i++) { if (!i) continue; const cm = model(['car_sedan', 'car_hatchback', 'car_stationwagon', 'car_taxi'][(i + 3) % 4]); if (cm) { cm.position.set(i * 11 + 3, 0, -11.2); cm.rotation.y = Math.PI / 2 * (i % 2 ? 1 : -1); g.add(cm); } else { const c = makeThing('car', { color: ['#e14b4b', '#2f86de', '#f0c22a', '#2fae62', '#ffffff', '#7d5bd6'][(i + 3) % 6] }); c.position.set(i * 11 + 3, 0, -11.2); c.rotation.y = Math.PI / 2 * (i % 2 ? 1 : -1); c.scale.setScalar(0.9); g.add(c); } }
    if (hasModel('streetlight')) { g.userData.clutter = g.userData.clutter || []; for (const x of [-7.5, 8.5, -24, 22, -38, 36]) g.userData.clutter.push(put(g, 'streetlight', x, -3.0, Math.PI)); for (const o2 of [put(g, 'bench', 11.5, -3.4, 0), put(g, 'bench', -12, -3.4, 0), put(g, 'trash_A', -9.6, -3.2), put(g, 'trash_B', 13.8, -3.2), put(g, 'firehydrant', 5.6, -3.0)]) g.userData.clutter.push(o2); put(g, 'firehydrant', -18, -3.0);
      [[-16, 'car_hatchback'], [17, 'car_sedan'], [30, 'car_taxi'], [-30, 'car_stationwagon']].forEach(([x, n], k) => put(g, n, x, -6.8, k % 2 ? Math.PI / 2 : -Math.PI / 2)); for (const x of [-9, 10, -20, 20]) put(g, 'bush', x, -1.2, 0, 1.2); }
    if (hasModel('firehydrant')) for (let i = -4; i <= 4; i++) { put(g, 'firehydrant', i * 13 + 7, -14.6); if (i % 2) put(g, 'trash_A', i * 13 - 1.5, -14.6); if (i % 3 === 0) put(g, 'bench', i * 13 + 1, -15.4); }
    for (let i = -4; i <= 4; i++) { const m = makeThing('mailbox', { color: ['#2f62c7', '#c8202f', '#2fae62'][(i + 4) % 3] }); m.position.set(i * 13 + 4.2, 0, -16); m.scale.setScalar(0.7); g.add(m); for (let k = 0; k < 4; k++) sph(g, 0.35, ['#ff6b8a', '#ffd34d', '#ffffff', '#c35aff'][(k + i + 8) % 4], i * 13 - 3 + k * 0.7, 0.35, -17.8); bush(g, i * 13 - 5.5, -17.6, 0.8); }
    for (let i = -3; i <= 3; i++) if (i) { tree(g, i * 9, 9 + R() * 3, 0.8, R); }
    for (const [z, n] of [[-40, 6], [-58, 7], [-76, 8], [-94, 9]]) { plane(g, 300, 6, mat('#fff', { map: tex('road') }), 0, 0.012, z + 7.5); for (let i = -n; i <= n; i++) { house(g, i * 12 + (R() - 0.5) * 3, z, { R, night: o.night, h: 5 + Math.floor(R() * 2) * 2 }); if (R() < 0.5) tree(g, i * 12 + 6, z + 4, 0.8, R); } }
    for (let i = 0; i < 24; i++) tree(g, (R() - 0.5) * 300, -110 - R() * 60, 1.4 + R(), R);
    foreground(g, R);
  },
  street(g, o, R) { outdoorBase(g, o, R); foreground(g, R); plane(g, 300, 10, mat('#fff', { map: tex('road') }), 0, 0.01, -10); plane(g, 300, 4, mat('#fff', { map: tex('side') }), 0, 0.02, -3.5); plane(g, 300, 4, mat('#fff', { map: tex('side') }), 0, 0.02, -17);
    const names = o.shops || ['BAKERY', 'TOYS', 'PIZZA', 'BANK', 'CAFE', 'BOOKS', 'BURGERS', 'SHOES'];
    for (let i = -4; i <= 3; i++) { shop(g, i * 10 + 5, -23, names[(i + 4) % names.length], ['#f2d7a8', '#cfe3f3', '#f6c6bd', '#d9ecc8', '#efe0f5'][(i + 9) % 5], o.night); lamp(g, i * 10, -15.5); }
    for (let i = -3; i <= 3; i++) if (i) tree(g, i * 11, 8, 0.8, R);
    plane(g, 300, 24, mat('#fff', { map: (() => { const t = tex('side').clone(); t.needsUpdate = true; t.repeat.set(30, 3); return t; })() }), 0, 0.015, 9);
    if (hasModel('building_D')) { const B = ['building_A', 'building_B', 'building_C', 'building_D', 'building_E', 'building_F', 'building_G', 'building_H']; for (let i = -6; i <= 6; i++) put(g, B[(i + 12) % 8], i * 11, -38 - (i % 2) * 4, 0, 1.15); for (let i = -6; i <= 6; i++) put(g, B[(i + 15) % 8], i * 12 + 5, -58, 0, 1.3);
      for (let i = -4; i <= 4; i++) { put(g, 'firehydrant', i * 10 + 8, -15.6); if (i % 2) put(g, 'bench', i * 10 + 2.5, -16.2); put(g, ['car_sedan', 'car_taxi', 'car_hatchback', 'car_police', 'car_stationwagon'][(i + 4) % 5], i * 13 + 4, -12.4, Math.PI / 2 * (i % 2 ? 1 : -1)); } }
    else for (let i = 0; i < 16; i++) { const bw = 8 + R() * 8, bh = 14 + R() * 24, c = ['#c9cfd8', '#b5bfcc', '#d9d2c6', '#c7b9a6'][i % 4]; const wt = canvasTex(64, 128, (cx, w, hh) => { cx.fillStyle = c; cx.fillRect(0, 0, w, hh); for (let y = 6; y < hh; y += 14) for (let x = 6; x < w; x += 14) { cx.fillStyle = R() < 0.25 ? '#ffe6a0' : '#5f7d9a'; cx.fillRect(x, y, 8, 9); } }, [1, 1]);
      box(g, bw, bh, 8, mat('#fff', { map: wt }), (R() - 0.5) * 200, bh / 2, -70 - R() * 40, { r: 0.05 }); }
  },
  square(g, o, R) { outdoorBase(g, { ...o, ground: 'cobble' }, R);
    cyl(g, 4, 4.4, 1.2, '#cfc6b4', 0, 0.6, -12, 32); cyl(g, 3.4, 3.4, 0.2, mat('#6fb6e8', { roughness: 0.2 }), 0, 1.15, -12, 32); cyl(g, 0.6, 0.8, 3, '#cfc6b4', 0, 2, -12, 16); cyl(g, 1.6, 1.2, 0.4, '#cfc6b4', 0, 3.6, -12, 24);
    for (let i = -3; i <= 3; i++) house(g, i * 11, -26, { R, night: o.night, w: 10, h: 7, sign: o.signs?.[i + 3] });
    const tw = new THREE.Group(); tw.position.set(26, 0, -24); g.add(tw); box(tw, 5, 16, 5, '#d8c9a8', 0, 8, 0); const cf = new THREE.Mesh(new THREE.CircleGeometry(1.8, 32), mat('#fff')); cf.position.set(0, 13, 2.6); tw.add(cf); box(tw, 0.15, 1.4, 0.1, '#111', 0, 13.5, 2.65); box(tw, 1, 0.15, 0.1, '#111', 0.4, 13, 2.66);
    for (let i = -2; i <= 2; i++) if (i) lamp(g, i * 8, -5);
    for (let i = 0; i < 12; i++) tree(g, (R() - 0.5) * 200, -55 - R() * 60, 1.2 + R(), R);
  },
  park(g, o, R) { outdoorBase(g, o, R); foreground(g, R); const pond = new THREE.Mesh(new THREE.CircleGeometry(7, 40), mat('#5ab0e8', { roughness: 0.15 })); pond.rotation.x = -Math.PI / 2; pond.position.set(-10, 0.03, -14); g.add(pond);
    box(g, 4, 0.3, 1.2, '#a8703e', 6, 1.0, -6); box(g, 4, 1, 0.25, '#a8703e', 6, 1.6, -6.6); box(g, 0.3, 1, 1, '#333', 4.3, 0.5, -6); box(g, 0.3, 1, 1, '#333', 7.7, 0.5, -6);
    for (let i = 0; i < 26; i++) tree(g, (R() - 0.5) * 90, -12 - R() * 50, 0.8 + R() * 0.6, R); for (let i = 0; i < 10; i++) bush(g, (R() - 0.5) * 40, -6 - R() * 8, 0.8 + R() * 0.4);
    if (hasModel('bench')) { for (const [x, z, r] of [[9, -5.5, 0], [-8, -6, 0], [16, -9, -0.6], [-17, -9, 0.6], [0.5, -6.5, 0]]) put(g, 'bench', x, z, r); put(g, 'streetlight', 7.4, -5.6, Math.PI); put(g, 'streetlight', -7.2, -5.8, Math.PI); put(g, 'trash_A', 2.6, -6.2); for (const x of [-12, 12.5, 24, -25]) put(g, 'streetlight', x, -5.2, Math.PI); put(g, 'trash_A', 11.4, -5.2); put(g, 'trash_B', -10.4, -5.6); for (let i = 0; i < 8; i++) put(g, 'bush', (i % 2 ? 1 : -1) * (6 + i * 2.5), -4 - (i % 3) * 1.5, 0, 1.3); }
  },
  hill(g, o, R) { outdoorBase(g, o, R); const h = new THREE.Mesh(new THREE.SphereGeometry(60, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat('#4fae43')); h.scale.set(1, 0.45, 1); h.position.set(0, -3, -110); h.receiveShadow = true; g.add(h);
    for (let i = 0; i < 30; i++) tree(g, (R() - 0.5) * 160, -40 - R() * 40, 1 + R(), R); for (let i = -3; i <= 3; i++) house(g, i * 12, -22, { R, night: o.night }); },
  forest(g, o, R) { outdoorBase(g, o, R); for (let i = 0; i < 70; i++) { const x = (R() - 0.5) * 80, z = -6 - R() * 60; if (Math.abs(x) < 4 && z > -12) continue; tree(g, x, z, 1 + R() * 0.7, R); } for (let i = 0; i < 8; i++) tree(g, (R() - 0.5) * 40, 10 + R() * 10, 1, R); },
  school(g, o, R) { outdoorBase(g, o, R); foreground(g, R); plane(g, 60, 12, mat('#fff', { map: tex('side') }), 0, 0.02, -8);
    const s = new THREE.Group(); s.position.set(0, 0, -22); g.add(s); box(s, 34, 11, 10, mat('#fff', { map: tex('brick') }), 0, 5.5, 0, { r: 0.05 }); box(s, 35, 0.8, 10.6, '#e9e2d6', 0, 11.2, 0);
    for (let x = -14; x <= 14; x += 4) if (Math.abs(x) > 2) { windowPane(s, 2.4, 2.2, x, 3, 5.05, o.night); windowPane(s, 2.4, 2.2, x, 8, 5.05, o.night); }
    box(s, 4, 4.5, 0.3, '#2f5aa8', 0, 2.25, 5.1); textPanel(s, o.name || 'SCHOOL', 12, 2, { bg: '#fff', color: '#1f3e8a' }, 0, 6.7, 5.25);
    cyl(g, 0.12, 0.12, 14, '#cfd4da', -10, 7, -14, 10); { const fl = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2), mat('#2f62c7', { side: THREE.DoubleSide })); fl.position.set(-8.4, 12.6, -14); g.add(fl); const st2 = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1), mat('#ffd34d', { side: THREE.DoubleSide })); st2.position.set(-9.4, 13.1, -13.98); g.add(st2); }
    for (let k = 0; k < 6; k++) { const x = 6 + k * 1.1; const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.07, 8, 20, Math.PI), mat('#8c939c')); ring.position.set(x, 0, -14.5); g.add(ring); } box(g, 7, 0.1, 0.1, '#8c939c', 8.75, 0.7, -14.5);
    put(g, 'bench', -5.5, -15.5); put(g, 'streetlight', 13, -12.5, Math.PI); put(g, 'trash_A', -3.6, -15.2); put(g, 'bush', -13, -16.5, 0, 1.3); put(g, 'bush', 15, -16.5, 0, 1.3);
    cyl(g, 0.12, 0.12, 12, '#ccc', 14, 6, -10, 8); box(g, 3, 2, 0.08, '#c8202f', 15.6, 11, -10, { r: 0.02 });
    for (let i = 0; i < 12; i++) tree(g, (R() - 0.5) * 140, -45 - R() * 40, 1.1 + R(), R);
  },
  beach(g, o, R) { plane(g, 1200, 1200, mat('#ead7a0'), 0, -0.01, 0); const sea = new THREE.Mesh(new THREE.PlaneGeometry(1200, 600), mat('#3fa6e0', { roughness: 0.15 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.02, -320); g.add(sea);
    for (let i = 0; i < 6; i++) { const x = (R() - 0.5) * 50; cyl(g, 0.3, 0.4, 7, '#9c6b3f', x, 3.5, -8 - R() * 8, 8); for (let k = 0; k < 5; k++) { const l = box(g, 3.6, 0.15, 1, '#3f9a3a', x + Math.cos(k * 1.25) * 1.6, 7, -12 + Math.sin(k * 1.25) * 1.6); l.rotation.y = k * 1.25; l.rotation.z = -0.3; } } },
  sky(g, o, R) { const m = mat('#ffffff', { rough: 1, emissive: '#ffffff', emissiveIntensity: 0.28 }), puff = new THREE.SphereGeometry(1, 16, 12);
    const cloud = (x, y, z, sc) => { const c = new THREE.Group(); c.position.set(x, y, z); for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(puff, m); b.position.set((k - 2.5) * 1.5 * sc, (R() - 0.3) * 1.1 * sc, (R() - 0.5) * 1.2 * sc); b.scale.setScalar(sc * (1.2 + R() * 0.9)); c.add(b); } g.add(c); };
    for (let i = 0; i < 14; i++) { const x = (R() - 0.5) * 70, z = -14 - R() * 40; if (Math.abs(x) < 9 && z > -22) continue; cloud(x, -10 + R() * 26, z, 1.2 + R() * 1.2); }  // mid clouds, none right behind the cast
    for (let i = 0; i < 22; i++) cloud((R() - 0.5) * 400, -40 + R() * 70, -90 - R() * 160, 4 + R() * 4);  // far clouds
    for (let i = 0; i < 10; i++) cloud((R() - 0.5) * 30, -16 - R() * 10, 6 + R() * 14, 1 + R());  // below and near: you are high up
     },
  space(g, o, R) { plane(g, 1200, 1200, mat('#a3a3ae'), 0, -0.01, 0); { const e = makeThing('earth'); e.scale.setScalar(2.9); e.position.set(-11, 13 - 3 * 2.9, -70); g.add(e); }
    for (let i = 0; i < 30; i++) { const r = 1 + R() * 3, x = (R() - 0.5) * 80, z = -5 - R() * 60; const c = new THREE.Mesh(new THREE.CircleGeometry(r, 24), mat('#7d7d88')); c.rotation.x = -Math.PI / 2; c.position.set(x, 0.02, z); g.add(c); const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.25 + r * 0.08, 8, 28), mat('#b4b4be')); rim.rotation.x = -Math.PI / 2; rim.scale.z = 0.6; rim.position.set(x, 0.05, z); g.add(rim); }
    for (let i = 0; i < 40; i++) { const x = (R() - 0.5) * 70, z = -2 - R() * 50; if (Math.abs(x) < 3 && z > -6) continue; const rk = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 + R() * 0.9, 0), mat('#8e8e99', { flatShading: true })); rk.position.set(x, 0.2, z); rk.rotation.set(R() * 3, R() * 3, 0); g.add(rk); }
    
    { const d = new THREE.Mesh(new THREE.SphereGeometry(2.6, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e9edf2')); d.position.set(5.5, 0, -7); g.add(d); box(g, 1.4, 2, 0.4, '#3a6fd0', 5.5, 1, -4.5); textPanel(g, 'HOME', 2.4, 0.6, { bg: '#ffffff', color: '#1f3e8a' }, 5.5, 3.0, -4.6); } },
};

export function buildPlace(spec = {}, index = 0) {
  const kind = spec.kind || 'suburb', g = new THREE.Group(), R = rng(spec.seed ?? (index * 97 + 13));
  const indoor = !!ROOMS[kind];
  const time = spec.time || (indoor ? 'day' : 'day');
  const night = time === 'night';
  if (indoor) ROOMS[kind](g, { ...spec, night }); else (OUT[kind] || OUT.suburb)(g, { ...spec, night }, R);
  const skyKind = kind === 'space' ? 'night' : { night: 'night', dusk: 'dusk', fog: 'fog', red: 'red', storm: 'storm' }[time] || 'day';
  if (!indoor) { g.add(skyDome(skyKind)); if ((skyKind === 'day' || skyKind === 'dusk') && kind !== 'sky') clouds(g, R); if (night || kind === 'space') stars(g); }
  else { const s = skyDome(night ? 'night' : 'day'); g.add(s); }
  return { group: g, kind, indoor, time, night };
}

// ---------- things (props) ----------
export const THINGS = ['card', 'sign', 'note', 'phone', 'cake', 'balloon', 'money', 'moneypile', 'coin', 'burger', 'pizza', 'book', 'key', 'gift', 'box',
  'clock', 'trophy', 'glove', 'crown', 'bag', 'tissues', 'ball', 'flower', 'heart', 'star', 'umbrella', 'bucket', 'cup', 'machine', 'door', 'car',
  'letter', 'bell', 'hammer', 'apple', 'icecream', 'egg', 'potion', 'sword', 'shield', 'map', 'ticket', 'mirror', 'bottle', 'candle', 'skull', 'ghost',
  'tv', 'computer', 'camera', 'rocket', 'bed', 'chair', 'dog', 'cat', 'bird', 'fish', 'tree', 'house', 'bus', 'monster', 'hand', 'eye', 'water', 'fire', 'food'];
export function makeThing(name, o = {}) { const g = _makeThing(name, o); const skip = g.children.filter((c) => c.userData.nobox); skip.forEach((c) => g.remove(c)); const b = new THREE.Box3().setFromObject(g); skip.forEach((c) => g.add(c)); const sz = b.getSize(new THREE.Vector3()); g.userData.w = Math.max(sz.x, sz.z * 0.6); g.userData.h = Math.max(g.userData.h || 0, b.max.y); g.userData.cy = (b.min.y + b.max.y) / 2; return g; }
function _makeThing(name, o = {}) {
  const g = new THREE.Group(), n = String(name || 'box').toLowerCase(); g.userData.h = 1;
  const C = o.color, T = o.text;
  const set = (h) => { g.userData.h = h; return g; };
  switch (n) {
    case 'card': { const m = new THREE.Mesh(rb(1.6, 2.3, 0.06, 0.08), [mat('#fff'), mat('#fff'), mat('#fff'), mat('#fff'), mat('#fff', { map: textCanvas(T || '?', { w: 512, h: 740, bg: '#fff', color: o.ink || '#d4202c', border: o.ink || '#d4202c', radius: 40 }) }), mat(C || '#1c2a6b')]); m.position.y = 1.2; m.castShadow = true; g.add(m); return set(2.4); }
    case 'sign': { cyl(g, 0.1, 0.1, 3, '#7a5233', 0, 1.5, 0, 8); const w = o.w || 4.5, h = o.h || 2.4; box(g, w + 0.2, h + 0.2, 0.15, '#7a5233', 0, 3 + h / 2, -0.05); textPanel(g, T || 'SIGN', w, h, { bg: o.bg || '#fff', color: o.ink || '#d4202c', radius: 30 }, 0, 3 + h / 2, 0.04); return set(3 + h); }
    case 'note': case 'letter': case 'map': case 'ticket': { const m = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.3, 0.03), mat('#fff', { map: textCanvas(T || (n === 'ticket' ? 'TICKET' : '...'), { w: 700, h: 500, bg: n === 'ticket' ? '#ffd34d' : '#fff8dc', color: o.ink || '#2a2a2a', radius: 10, size: 120 }) })); m.position.y = 0.7; g.add(m); return set(1.4); }
    case 'phone': { box(g, 0.9, 1.7, 0.12, '#15171c', 0, 0.85, 0, { r: 0.12 }); const s = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.5), new THREE.MeshBasicMaterial({ map: textCanvas(T || '', { w: 400, h: 770, bg: o.bg || '#2f86de', color: '#fff', size: 120, radius: 20 }) })); s.position.set(0, 0.85, 0.065); g.add(s); return set(1.7); }
    case 'cake': { cyl(g, 1.3, 1.3, 0.9, C || '#ffd1dc', 0, 0.45, 0, 32); cyl(g, 1.35, 1.35, 0.15, '#fff', 0, 0.95, 0, 32); cyl(g, 0.9, 0.9, 0.7, C || '#ffd1dc', 0, 1.35, 0, 32); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cyl(g, 0.05, 0.05, 0.5, ['#4fa3ff', '#ffd34d', '#ff6b8a'][i % 3], Math.cos(a) * 0.5, 1.95, Math.sin(a) * 0.5, 6); { const f = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 10), mat('#ffd34d', { emissive: '#ff9a1f', emissiveIntensity: 2 })); f.position.set(Math.cos(a) * 0.5, 2.38, Math.sin(a) * 0.5); g.add(f); } } if (T) textPanel(g, T, 1.5, 0.75, { bg: '#ffffff', color: '#e0457a', border: '#e0457a', radius: 60 }, 0, 0.5, 1.33); return set(2.4); }
    case 'balloon': { const b = sph(g, 0.8, mat(C || '#ff3b5c', { roughness: 0.25 }), 0, 3, 0); b.scale.y = 1.2; const s = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 2.1, 4), mat('#eee')); s.position.y = 1.0; g.add(s); return set(4); }
    case 'money': { for (let k = 0; k < 6; k++) box(g, 1.6, 0.12, 0.8, '#3fae5a', 0, 0.06 + k * 0.13, 0, { r: 0.02 }); box(g, 0.3, 0.8, 0.84, '#f2e8c9', 0, 0.4, 0, { r: 0.02 }); return set(0.8); }
    case 'moneypile': { const R = rng(4); for (let k = 0; k < 40; k++) { const b = box(g, 1.6, 0.12, 0.8, '#3fae5a', (R() - 0.5) * 3, 0.1 + R() * 1.6 * (1 - Math.hypot(0, 0) / 3), (R() - 0.5) * 2, { r: 0.02 }); b.rotation.y = R() * 3; } return set(1.8); }
    case 'coin': { const c = cyl(g, 0.6, 0.6, 0.12, mat('#ffcc22', { metalness: 0.6, roughness: 0.3 }), 0, 0.7, 0, 32); c.rotation.x = Math.PI / 2; return set(1.3); }
    case 'burger': case 'food': { cyl(g, 0.8, 0.9, 0.4, '#d99a4e', 0, 0.2, 0, 24); cyl(g, 0.9, 0.9, 0.3, '#6b3a1f', 0, 0.55, 0, 24); cyl(g, 0.95, 0.95, 0.08, '#ffcc22', 0, 0.74, 0, 24); cyl(g, 0.92, 0.92, 0.1, '#4fae43', 0, 0.82, 0, 24); const t = sph(g, 0.85, '#e0a35a', 0, 0.9, 0); t.scale.y = 0.6; return set(1.5); }
    case 'pizza': { // crust ring + cheese + pepperoni; userData.flat: inserts tilt it toward the camera
      const crust = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.12, 10, 40), mat(o.color || '#c98a4b')); crust.rotation.x = Math.PI / 2; crust.position.y = 0.12; g.add(crust);
      cyl(g, 1.15, 1.15, 0.12, o.color ? '#4a3420' : '#f0c060', 0, 0.08, 0, 40); for (let k = 0; k < 7; k++) cyl(g, 0.18, 0.18, 0.05, o.color ? '#1a120c' : '#c8202f', Math.cos(k * 0.9) * 0.65, 0.16, Math.sin(k * 1.7) * 0.6, 14); g.userData.flat = true; return set(0.3); }
    case 'book': { box(g, 1.4, 1.8, 0.35, C || '#c8202f', 0, 0.9, 0, { r: 0.04 }); box(g, 1.3, 1.7, 0.3, '#fff8e6', 0.06, 0.9, 0, { r: 0.02 }); if (T) textPanel(g, T, 1.2, 0.5, { bg: 'rgba(0,0,0,0)', color: '#fff' }, 0, 1.2, 0.19); return set(1.8); }
    case 'key': { const r = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.1, 10, 24), mat('#ffcc22', { metalness: 0.6, roughness: 0.3 })); r.position.y = 1.4; g.add(r); box(g, 0.16, 1.1, 0.12, mat('#ffcc22', { metalness: 0.6, roughness: 0.3 }), 0, 0.6, 0); box(g, 0.35, 0.14, 0.12, '#ffcc22', 0.2, 0.2, 0); return set(1.8); }
    case 'gift': case 'box': { box(g, 1.6, 1.4, 1.6, C || (n === 'gift' ? '#c8202f' : '#c9955c'), 0, 0.7, 0, { r: 0.05 }); if (n === 'gift') { box(g, 0.3, 1.45, 1.65, '#ffd34d', 0, 0.7, 0, { r: 0.02 }); box(g, 1.65, 1.45, 0.3, '#ffd34d', 0, 0.7, 0, { r: 0.02 }); } if (T) textPanel(g, T, 1.4, 0.7, { bg: 'rgba(255,255,255,0.9)', color: '#222' }, 0, 0.8, 0.82); return set(1.4); }
    case 'clock': { const c = cyl(g, 1, 1, 0.25, '#fff', 0, 1.2, 0, 40); c.rotation.x = Math.PI / 2; const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 10, 40), mat('#222')); r.position.y = 1.2; g.add(r); const hh = box(g, 0.1, 0.55, 0.05, '#111', 0, 1.45, 0.15, { r: 0.02 }); const mm = box(g, 0.08, 0.8, 0.05, '#111', 0.25, 1.4, 0.16, { r: 0.02 }); mm.rotation.z = -0.8; mm.position.set(0.28, 1.48, 0.16); return set(2.2); }
    case 'trophy': { const m = mat('#ffcc22', { metalness: 0.6, roughness: 0.25 }); cyl(g, 0.5, 0.6, 0.3, '#5b4632', 0, 0.15, 0); cyl(g, 0.1, 0.1, 0.6, m, 0, 0.6, 0); cyl(g, 0.6, 0.25, 0.9, m, 0, 1.35, 0); return set(1.8); }
    case 'glove': { box(g, 1, 1.1, 0.4, C || '#fff', 0, 0.8, 0, { r: 0.15 }); for (let k = 0; k < 4; k++) box(g, 0.2, 0.6, 0.3, C || '#fff', -0.36 + k * 0.24, 1.6, 0, { r: 0.09 }); box(g, 0.25, 0.5, 0.3, C || '#fff', -0.62, 1.0, 0, { r: 0.1 }).rotation.z = 0.6; return set(1.9); }
    case 'crown': { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.6, 8, 1, true), mat('#ffcc22', { metalness: 0.5, roughness: 0.25, side: THREE.DoubleSide })); c.position.y = 0.3; g.add(c); return set(0.6); }
    case 'bag': { box(g, 1.4, 1.5, 0.9, C || '#c9955c', 0, 0.75, 0, { r: 0.2 }); const h = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.07, 8, 20, Math.PI), mat('#7a5233')); h.position.y = 1.5; g.add(h); return set(1.9); }
    case 'tissues': { box(g, 1.5, 0.8, 0.9, '#7fc4ef', 0, 0.4, 0, { r: 0.06 }); box(g, 0.5, 0.5, 0.05, '#fff', 0, 1.0, 0, { r: 0.02 }); return set(1.2); }
    case 'ball': sph(g, 0.6, C || '#e8462f', 0, 0.6, 0, { roughness: 0.4 }); return set(1.2);
    case 'flower': { cyl(g, 0.05, 0.05, 1.2, '#3f9a3a', 0, 0.6, 0, 6); for (let k = 0; k < 6; k++) sph(g, 0.22, C || '#ff6b8a', Math.cos(k) * 0.28, 1.3, Math.sin(k) * 0.28); sph(g, 0.18, '#ffd34d', 0, 1.3, 0.05); return set(1.6); }
    case 'heart': case 'star': { const s = new THREE.Shape(); if (n === 'heart') { s.moveTo(0, -0.6); s.bezierCurveTo(-1.2, 0.2, -0.6, 1.0, 0, 0.45); s.bezierCurveTo(0.6, 1.0, 1.2, 0.2, 0, -0.6); } else { for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.4 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } } const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08 }), mat(C || (n === 'heart' ? '#ff3b6b' : '#ffcc22'), { emissive: C || (n === 'heart' ? '#ff3b6b' : '#ffcc22'), emissiveIntensity: 0.25 })); m.position.y = 1.1; g.add(m); return set(2.1); }
    case 'umbrella': { // striped 8-panel canopy, tip, shaft and a J-hook handle
      for (let k = 0; k < 8; k++) { const pnl = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.75, 6, 1, true, k * Math.PI / 4, Math.PI / 4), mat(k % 2 ? '#ffffff' : (C || '#c8202f'), { side: THREE.DoubleSide, rough: 0.55 })); pnl.position.y = 2.75; pnl.castShadow = true; g.add(pnl); }
      sph(g, 0.09, '#222', 0, 3.17, 0); cyl(g, 0.045, 0.045, 2.7, '#2b2b2b', 0, 1.4, 0, 8);
      { const hk = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16, Math.PI), mat('#5a3418')); hk.position.set(0.22, 0.08, 0); hk.rotation.z = Math.PI; g.add(hk); } return set(3.2); }
    case 'bucket': cyl(g, 0.7, 0.55, 1.1, C || '#9aa3ad', 0, 0.55, 0, 24); return set(1.1);
    case 'cup': cyl(g, 0.4, 0.32, 0.8, C || '#fff', 0, 0.4, 0, 20); return set(0.8);
    case 'bottle': case 'potion': { cyl(g, 0.4, 0.4, 1.1, mat(C || (n === 'potion' ? '#a855f7' : '#57c26b'), { roughness: 0.15, transparent: true, opacity: 0.85, emissive: n === 'potion' ? '#a855f7' : '#000', emissiveIntensity: 0.3 }), 0, 0.55, 0); cyl(g, 0.15, 0.2, 0.5, '#ccc', 0, 1.3, 0, 10); return set(1.6); }
    case 'machine': { box(g, 3, 4, 2.4, C || '#cfd6de', 0, 2, 0, { r: 0.12 }); box(g, 1.8, 1.6, 0.2, '#1c2430', 0, 2.4, 1.2, { r: 0.08 }); for (let k = 0; k < 4; k++) sph(g, 0.16, ['#ff3b3b', '#ffd34d', '#3fd16a', '#3f9bff'][k], -0.9 + k * 0.6, 3.6, 1.25, { emissive: ['#ff3b3b', '#ffd34d', '#3fd16a', '#3f9bff'][k], emissiveIntensity: 0.7 }); textPanel(g, T || 'MACHINE', 2.6, 0.7, { bg: '#2b2f38', color: '#fff' }, 0, 1.0, 1.22); return set(4); }
    case 'door': { box(g, 2, 3.6, 0.3, C || '#8b5a3c', 0, 1.8, 0, { r: 0.05 }); sph(g, 0.12, '#ffcc22', 0.7, 1.7, 0.2); return set(3.6); }
    case 'car': { box(g, 4.4, 1.2, 2.2, C || '#2f86de', 0, 0.95, 0, { r: 0.3 }); box(g, 2.6, 1.0, 2.0, C || '#2f86de', -0.2, 2.0, 0, { r: 0.3 }); box(g, 2.3, 0.8, 2.05, mat('#9fd3f5', { roughness: 0.1 }), -0.2, 2.0, 0, { r: 0.2 }); for (const x of [-1.4, 1.4]) for (const z of [-1.05, 1.05]) { const w = cyl(g, 0.5, 0.5, 0.35, '#1b1b1b', x, 0.5, z, 18); w.rotation.x = Math.PI / 2; } return set(2.5); }
    case 'bus': { box(g, 9, 3, 2.6, C || '#f2b51d', 0, 2.0, 0, { r: 0.2 }); for (let x = -3.5; x <= 3; x += 1.6) box(g, 1.3, 0.9, 2.65, mat('#9fd3f5', { roughness: 0.1 }), x, 2.7, 0, { r: 0.08 }); for (const x of [-3, 3]) for (const z of [-1.3, 1.3]) { const w = cyl(g, 0.6, 0.6, 0.35, '#1b1b1b', x, 0.6, z, 18); w.rotation.x = Math.PI / 2; } return set(3.5); }
    case 'bell': { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.9, 1.2, 24, 1, true), mat('#ffcc22', { metalness: 0.5, roughness: 0.3, side: THREE.DoubleSide })); b.position.y = 1.2; g.add(b); return set(1.8); }
    case 'hammer': { box(g, 0.18, 1.6, 0.18, '#8b5a3c', 0, 0.8, 0); box(g, 0.9, 0.4, 0.4, '#8c939c', 0, 1.6, 0, { r: 0.05 }); return set(1.8); }
    case 'apple': sph(g, 0.55, C || '#d92f2f', 0, 0.55, 0); cyl(g, 0.04, 0.04, 0.3, '#5b3a1f', 0, 1.15, 0, 6); return set(1.2);
    case 'icecream': { const c = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 16), mat('#d9a35a')); c.rotation.x = Math.PI; c.position.y = 0.6; g.add(c); sph(g, 0.45, C || '#ffb0c8', 0, 1.35, 0); return set(1.8); }
    case 'egg': { const e = sph(g, 0.55, C || '#fff6e6', 0, 0.7, 0); e.scale.y = 1.3; return set(1.4); }
    case 'sword': { box(g, 0.25, 2.4, 0.08, '#cfd6de', 0, 1.9, 0, { r: 0.03, metalness: 0.7, roughness: 0.2 }); box(g, 0.9, 0.18, 0.2, '#8b5a3c', 0, 0.7, 0); box(g, 0.18, 0.6, 0.18, '#5b3a1f', 0, 0.35, 0); return set(3.1); }
    case 'shield': { const s = cyl(g, 1, 1, 0.2, C || '#2f62c7', 0, 1.2, 0, 32); s.rotation.x = Math.PI / 2; return set(2.2); }
    case 'mirror': { box(g, 1.8, 2.6, 0.15, '#c9955c', 0, 1.6, 0, { r: 0.1 }); box(g, 1.5, 2.3, 0.17, mat('#dfeeff', { metalness: 0.9, roughness: 0.05 }), 0, 1.6, 0, { r: 0.08 }); return set(2.9); }
    case 'candle': { cyl(g, 0.2, 0.2, 0.9, '#f4f1ea', 0, 0.45, 0, 12); sph(g, 0.12, mat('#ffcf4a', { emissive: '#ffa500', emissiveIntensity: 1.5 }), 0, 1.0, 0); return set(1.1); }
    case 'skull': { sph(g, 0.6, '#f2eee4', 0, 0.8, 0); box(g, 0.6, 0.4, 0.5, '#f2eee4', 0, 0.3, 0.1); for (const s of [-1, 1]) sph(g, 0.15, '#111', s * 0.22, 0.85, 0.5); return set(1.4); }
    case 'ghost': { const b = sph(g, 1, mat('#ffffff', { transparent: true, opacity: 0.85, emissive: '#dde', emissiveIntensity: 0.4 }), 0, 2, 0); b.scale.y = 1.5; for (const s of [-1, 1]) sph(g, 0.15, '#111', s * 0.32, 2.4, 0.9); return set(3.4); }
    case 'tv': tv(g, 0, 1.4, 0); return set(2.7);
    case 'computer': box(g, 2.2, 1.4, 0.12, '#15171c', 0, 1.4, 0, { r: 0.05 }); box(g, 2, 1.2, 0.14, mat('#2f86de', { emissive: '#2f86de', emissiveIntensity: 0.5 }), 0, 1.4, 0.01, { r: 0.02 }); box(g, 0.2, 0.7, 0.2, '#333', 0, 0.35, -0.05); return set(2.1);
    case 'camera': box(g, 1.4, 0.9, 0.6, '#222', 0, 0.45, 0, { r: 0.1 }); { const l = cyl(g, 0.3, 0.3, 0.4, '#555', 0.2, 0.45, 0.4, 16); l.rotation.x = Math.PI / 2; } return set(0.9);
    case 'rocket': { cyl(g, 0.6, 0.6, 3, '#e9edf2', 0, 1.8, 0, 20); const n2 = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 20), mat('#c8202f')); n2.position.y = 3.9; g.add(n2); return set(4.5); }
    case 'bed': box(g, 3, 1, 5, '#7a5a8a', 0, 0.5, 0); box(g, 3, 0.4, 5, '#fff', 0, 1.2, 0); return set(1.4);
    case 'chair': box(g, 1.6, 0.2, 1.6, C || '#a8703e', 0, 1.4, 0); box(g, 1.6, 1.6, 0.2, C || '#a8703e', 0, 2.2, -0.7); for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) box(g, 0.18, 1.4, 0.18, C || '#a8703e', x, 0.7, z); return set(3);
    case 'dog': case 'cat': { const c = C || (n === 'dog' ? '#c98a4b' : '#8c8c96'); box(g, 1.8, 0.9, 0.9, c, 0, 1.0, 0, { r: 0.2 }); box(g, 0.9, 0.9, 0.9, c, 1.1, 1.6, 0, { r: 0.25 }); for (const x of [-0.6, 0.6]) for (const z of [-0.3, 0.3]) box(g, 0.25, 0.6, 0.25, c, x, 0.3, z, { r: 0.08 }); for (const z of [-0.3, 0.3]) box(g, 0.2, 0.35, 0.15, n === 'dog' ? '#7a5233' : c, 1.1, 2.15, z, { r: 0.05 }); for (const z of [-0.2, 0.2]) sph(g, 0.08, '#111', 1.56, 1.7, z); g.rotation.y = -Math.PI / 2; return set(2.3); }
    case 'bird': { const b = sph(g, 0.5, C || '#5bc25b', 0, 1, 0); b.scale.set(1, 1, 1.2); sph(g, 0.35, C || '#5bc25b', 0, 1.6, 0.2); const bk = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 8), mat('#f0a32a')); bk.rotation.x = Math.PI / 2; bk.position.set(0, 1.6, 0.6); g.add(bk); for (const s of [-1, 1]) sph(g, 0.06, '#111', s * 0.14, 1.7, 0.5); return set(2); }
    case 'fish': { const b = sph(g, 0.6, C || '#ff8a3d', 0, 1, 0); b.scale.set(1.5, 1, 0.6); const t = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.7, 4), mat(C || '#ff8a3d')); t.rotation.z = Math.PI / 2; t.position.set(-1.1, 1, 0); g.add(t); return set(1.6); }
    case 'tree': tree(g, 0, 0, 0.8); return set(5);
    case 'house': house(g, 0, 0, { sign: T }); return set(9);
    case 'monster': { const c = C || '#2b2238'; box(g, 3, 6, 2, c, 0, 3, 0, { r: 0.4 }); for (const s of [-1, 1]) { sph(g, 0.4, mat('#fff', { emissive: '#ff2020', emissiveIntensity: 1.5 }), s * 0.7, 5.2, 1.0); box(g, 0.8, 4.5, 0.8, c, s * 2, 3, 0, { r: 0.3 }); } return set(6.5); }
    case 'hand': { const c = C || '#f2eee4'; box(g, 2, 2.4, 0.7, c, 0, 1.2, 0, { r: 0.3 }); for (let k = 0; k < 4; k++) box(g, 0.42, 1.8, 0.6, c, -0.72 + k * 0.48, 3.2, 0, { r: 0.2 }); return set(4.2); }
    case 'eye': { sph(g, 1, '#fff', 0, 1.2, 0); sph(g, 0.45, C || '#3a6df0', 0, 1.2, 0.7); sph(g, 0.22, '#111', 0, 1.2, 0.95); return set(2.4); }
    case 'water': { const w = cyl(g, 1.4, 1.4, 0.1, mat('#5ab0e8', { roughness: 0.1, transparent: true, opacity: 0.8 }), 0, 0.05, 0, 32); return set(0.2); }
    case 'fire': { for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.6 - k * 0.15, 1.6 - k * 0.3, 10), mat(['#ff5a1f', '#ff9a1f', '#ffd34d'][k], { emissive: ['#ff5a1f', '#ff9a1f', '#ffd34d'][k], emissiveIntensity: 1.2 })); f.position.y = 0.8 - k * 0.1; g.add(f); } return set(1.6); }
    case 'phones': { for (let k = -1; k <= 1; k++) { const p = new THREE.Group(); box(p, 0.9, 1.7, 0.12, '#15171c', 0, 0.85, 0, { r: 0.12 }); const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.5), new THREE.MeshBasicMaterial({ map: textCanvas(T || 'NEW!', { w: 400, h: 770, bg: ['#2f86de', '#e14b4b', '#2fae62'][k + 1], color: '#fff', size: 120, radius: 20 }) })); sc.position.set(0, 0.85, 0.065); p.add(sc); p.position.set(k * 0.6, 0, k === 0 ? 0.08 : 0); p.rotation.z = -k * 0.35; g.add(p); } return set(1.9); }
    case 'doorway': { const wm = sidingMat(C || '#f2e3c6'); box(g, 9, 6.5, 0.4, wm, 0, 3.25, 0, { r: 0.02 }); box(g, 2.4, 4.0, 0.3, '#ffffff', 0, 2.0, 0.2, { r: 0.04 }); box(g, 1.9, 3.7, 0.3, o.door || '#c8202f', 0.0, 1.85, 0.28, { r: 0.04 }); sph(g, 0.12, '#ffcc22', 0.65, 1.85, 0.48); box(g, 0.5, 0.5, 0.3, mat('#fff6c8', { emissive: '#ffe9a0', emissiveIntensity: 0.6 }), 1.8, 3.6, 0.3); box(g, 3.2, 0.3, 1.2, '#b9b2a5', 0, 0.15, 0.6, { r: 0.04 }); detailWindow(g, -3.2, 3.0, 0.22, 1.6, 1.5, false, '#2f5aa8'); detailWindow(g, 3.4, 3.0, 0.22, 1.6, 1.5, false, '#2f5aa8'); textPanel(g, T || '42', 0.9, 0.5, { bg: '#fff', color: '#222' }, 0, 4.25, 0.37); return set(6.5); }
    case 'rope': { for (let k = 0; k < 4; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.08, 8, 32), mat(k % 2 ? '#c9a36a' : '#b58d52')); r.position.set((k - 1.5) * 0.09, 0.75, (k - 1.5) * 0.05); r.rotation.z = k * 0.4; g.add(r); } const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 6), mat('#c9a36a')); tail.position.set(0.5, 0.15, 0); tail.rotation.z = 0.5; g.add(tail); return set(1.4); }
    case 'watertower': { for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.6]) box(g, 0.3, 9, 0.3, '#8c939c', x, 4.5, z); const t2 = cyl(g, 3, 3, 4, C || '#d6dde5', 0, 11, 0, 28); cyl(g, 0.25, 3.3, 1.2, '#9aa3ad', 0, 13.6, 0, 28); textPanel(g, T || 'TOWN', 4, 1.2, { bg: 'rgba(0,0,0,0)', color: '#2f62c7' }, 0, 11, 3.02); for (const x of [-0.45, 0.45]) box(g, 0.12, 9.9, 0.12, '#6f767e', x, 4.95, 4.35); for (let y = 0.5; y < 9.9; y += 0.55) box(g, 0.9, 0.08, 0.1, '#6f767e', 0, y, 4.35); box(g, 8.2, 0.18, 8.2, '#8c939c', 0, 9.05, 0); box(g, 8.2, 0.9, 0.1, '#6f767e', 0, 9.6, -4); for (const x of [-4, 4]) box(g, 0.1, 0.9, 8.2, '#6f767e', x, 9.6, 0); return set(14.6); }
    case 'mailbox': { // the classic US mailbox: square wooden post, flat-sided box with a rounded roof, front door, red flag arm
      box(g, 0.24, 2.5, 0.24, '#7a5233', 0, 1.25, 0, { r: 0.03 }); box(g, 0.6, 0.12, 1.2, '#6b4426', 0, 2.5, 0, { r: 0.03 });
      { const bc = C || '#2f62c7'; box(g, 0.78, 0.42, 1.5, bc, 0, 2.77, 0, { r: 0.04 }); const rf = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 1.5, 24, 1, false, -Math.PI / 2, Math.PI), mat(bc, { rough: 0.45 })); rf.rotation.x = Math.PI / 2; rf.position.set(0, 2.98, 0); rf.castShadow = true; g.add(rf);
        const door = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 24, 1, false, -Math.PI / 2, Math.PI), mat('#d9dde3', { metalness: 0.3, rough: 0.4 })); door.rotation.x = Math.PI / 2; door.position.set(0, 2.98, 0.76); g.add(door); box(g, 0.8, 0.42, 0.05, '#d9dde3', 0, 2.77, 0.76, { r: 0.02 }); box(g, 0.2, 0.06, 0.06, '#333', 0, 3.05, 0.8, { r: 0.02 });
        box(g, 0.05, 0.75, 0.08, '#c8202f', 0.43, 3.15, -0.2, { r: 0.02 }); box(g, 0.05, 0.28, 0.36, '#c8202f', 0.43, 3.42, -0.05, { r: 0.02 }); } if (o.rope) { cyl(g, 0.07, 0.07, 14, '#c9a36a', 0, 3.1 + 7, 0, 6).userData.nobox = true; const k = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 16), mat('#b58d52')); k.position.set(0, 3.2, 0); k.rotation.x = Math.PI / 2; g.add(k); } return set(3.1); }
    case 'cookies': case 'plate': { cyl(g, 1.1, 1, 0.12, '#f4f4f4', 0, 0.06, 0, 32); if (n === 'cookies') for (let k = 0; k < 6; k++) { const c = cyl(g, 0.38, 0.38, 0.12, '#c98a4b', Math.cos(k) * 0.5, 0.2 + (k % 2) * 0.12, Math.sin(k * 1.3) * 0.45, 18); for (let j = 0; j < 3; j++) sph(g, 0.06, '#4a2a16', c.position.x + (j - 1) * 0.14, c.position.y + 0.07, c.position.z + 0.05 * j); } return set(0.5); }
    case 'earth': { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const x = cv.getContext('2d'); x.fillStyle = '#2f74d0'; x.fillRect(0, 0, 1024, 512);
      let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (const [cx, cy, r] of [[180, 170, 90], [250, 330, 70], [520, 160, 80], [560, 300, 95], [760, 190, 110], [850, 360, 60]]) { x.fillStyle = '#4caf50'; for (let k = 0; k < 26; k++) { x.beginPath(); x.arc(cx + (rnd() - 0.5) * r * 1.6, cy + (rnd() - 0.5) * r * 1.2, r * (0.25 + rnd() * 0.35), 0, 7); x.fill(); } x.fillStyle = '#c9b46a'; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(cx + (rnd() - 0.5) * r, cy + (rnd() - 0.5) * r * 0.6, r * 0.18, 0, 7); x.fill(); } }
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1024, 26); x.fillRect(0, 486, 1024, 26); x.globalAlpha = 0.75; for (let k = 0; k < 40; k++) { x.beginPath(); x.ellipse(rnd() * 1024, 40 + rnd() * 430, 30 + rnd() * 50, 8 + rnd() * 8, 0, 0, 7); x.fill(); }
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.SphereGeometry(3, 64, 48), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.55, emissive: '#ffffff', emissiveMap: tx, emissiveIntensity: 0.45 })); m.position.y = 3; m.rotation.set(0.35, -0.6, 0); g.add(m);
      const atm = new THREE.Mesh(new THREE.SphereGeometry(3.18, 48, 32), new THREE.MeshBasicMaterial({ color: '#8fc4ff', transparent: true, opacity: 0.18 })); atm.position.y = 3; g.add(atm); return set(6); }
    default: { // unknown thing: a labelled crate so the word is still on screen
      box(g, 1.8, 1.6, 1.6, C || '#c9955c', 0, 0.8, 0, { r: 0.06 }); textPanel(g, T || n, 1.6, 0.8, { bg: '#fff', color: '#222' }, 0, 0.9, 0.82); return set(1.6);
    }
  }
}
