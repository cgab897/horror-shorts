// char.js — blocky avatar (R6 proportions) built from rounded boxes; our own design.
// Units ("studs"): legs 2 tall, torso 2x2x1, arms 1x2x1, head ~1.3. Feet at y=0, facing +Z (towards the camera).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { drawFace } from './face.js';

const geoCache = new Map();
function rbox(w, h, d, r = 0.12) { const k = [w, h, d, r].join(); if (!geoCache.has(k)) geoCache.set(k, new RoundedBoxGeometry(w, h, d, 3, r)); return geoCache.get(k); }
const MAT_KEYS = new Set(['map', 'emissive', 'emissiveIntensity', 'metalness', 'roughness', 'transparent', 'opacity', 'side', 'flatShading']);
export const mat = (c, o = {}) => { const p = { color: c, roughness: o.rough ?? 0.62, metalness: 0 }; for (const k in o) if (MAT_KEYS.has(k)) p[k] = o[k]; return new THREE.MeshStandardMaterial(p); };
const shadeHex = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString(); };

export const SKINS = { light: '#f5cfa8', fair: '#ffd9b8', tan: '#d9a272', brown: '#a8693f', dark: '#6e4227', yellow: '#f6d33a', noob: '#f6d33a' };

function shirtTexture(spec) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const col = spec.shirt || '#3d7be0'; g.fillStyle = col; g.fillRect(0, 0, 256, 256);
  const dark = shadeHex(col, 0.72), light = shadeHex(col, 1.25);
  switch (spec.top) {
    case 'hoodie': g.fillStyle = dark; g.beginPath(); g.roundRect(56, 150, 144, 64, 18); g.fill(); g.strokeStyle = '#eee'; g.lineWidth = 7; g.beginPath(); g.moveTo(108, 18); g.lineTo(104, 92); g.moveTo(148, 18); g.lineTo(152, 92); g.stroke(); break;
    case 'stripes': g.fillStyle = spec.stripe || '#fff'; for (let y = 20; y < 256; y += 52) g.fillRect(0, y, 256, 24); break;
    case 'suit': g.fillStyle = '#fff'; g.beginPath(); g.moveTo(96, 0); g.lineTo(128, 90); g.lineTo(160, 0); g.fill(); g.fillStyle = spec.tie || '#c8202f'; g.beginPath(); g.moveTo(120, 14); g.lineTo(136, 14); g.lineTo(142, 120); g.lineTo(128, 140); g.lineTo(114, 120); g.fill(); break;
    case 'jacket': g.fillStyle = spec.inner || '#fff'; g.fillRect(104, 0, 48, 256); g.fillStyle = dark; g.fillRect(126, 0, 4, 256); break;
    case 'dress': g.fillStyle = light; for (let x = 16; x < 256; x += 48) for (let y = 16; y < 256; y += 48) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); } break;
    case 'overalls': g.fillStyle = spec.bib || '#3f63a8'; g.fillRect(64, 96, 128, 160); g.fillRect(64, 0, 22, 100); g.fillRect(170, 0, 22, 100); g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(75, 104, 8, 0, 7); g.arc(181, 104, 8, 0, 7); g.fill(); break;
    case 'uniform': g.fillStyle = dark; g.fillRect(0, 0, 256, 30); g.fillStyle = '#ffd34d'; g.beginPath(); g.moveTo(70, 70); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 20; g.lineTo(70 + r * Math.cos(a), 80 + r * Math.sin(a)); } g.fill(); break;
    case 'apron': g.fillStyle = '#f4f4f4'; g.beginPath(); g.roundRect(60, 60, 136, 196, 14); g.fill(); break;
    case 'jersey': g.fillStyle = '#fff'; g.font = 'bold 120px sans-serif'; g.textAlign = 'center'; g.fillText(spec.number || '7', 128, 190); break;
  }
  if (spec.print) drawPrint(g, spec.print, spec.printColor || light, 256);
  if (spec.logo) { g.fillStyle = spec.logoColor || '#fff'; g.font = 'bold 64px Lilita One, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(spec.logo, 128, 120); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function drawPrint(g, kind, col, N = 256) { // all-over prints: clouds, butterflies, hearts, stars, checker, flannel, camo, dots, lightning, flowers
  const R = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })(); g.save();
  const at = (fn, n, step) => { for (let y = step / 2; y < N + step; y += step) for (let x = ((y / step) % 2) * step / 2; x < N + step; x += step) fn(x + (R() - 0.5) * step * 0.3, y + (R() - 0.5) * step * 0.3); };
  g.fillStyle = col; g.strokeStyle = col;
  switch (kind) {
    case 'clouds': at((x, y) => { for (const [dx, dy, r] of [[-10, 0, 9], [0, -6, 11], [11, 0, 9], [0, 4, 9]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } }, 0, 64); break;
    case 'butterflies': at((x, y) => { for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(x + sd * 8, y - 4, 8, 10, sd * 0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + sd * 6, y + 8, 5, 6, sd * 0.3, 0, 7); g.fill(); } }, 0, 58); break;
    case 'hearts': at((x, y) => { g.beginPath(); g.moveTo(x, y + 8); g.bezierCurveTo(x - 14, y - 4, x - 6, y - 14, x, y - 5); g.bezierCurveTo(x + 6, y - 14, x + 14, y - 4, x, y + 8); g.fill(); }, 0, 48); break;
    case 'stars': at((x, y) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4 : 10; g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } g.fill(); }, 0, 46); break;
    case 'dots': at((x, y) => { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }, 0, 34); break;
    case 'flowers': at((x, y) => { for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 5, 0, 7); g.fill(); } g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = col; }, 0, 52); break;
    case 'lightning': at((x, y) => { g.beginPath(); g.moveTo(x + 4, y - 14); g.lineTo(x - 6, y + 2); g.lineTo(x + 1, y + 2); g.lineTo(x - 4, y + 14); g.lineTo(x + 8, y - 3); g.lineTo(x + 1, y - 3); g.closePath(); g.fill(); }, 0, 50); break;
    case 'checker': for (let y = 0; y < N; y += 32) for (let x = (y / 32) % 2 * 32; x < N; x += 64) g.fillRect(x, y, 32, 32); break;
    case 'flannel': g.globalAlpha = 0.45; for (let k = 0; k < N; k += 40) { g.fillRect(k, 0, 14, N); g.fillRect(0, k, N, 14); } g.globalAlpha = 0.25; for (let k = 20; k < N; k += 40) { g.fillRect(k, 0, 4, N); g.fillRect(0, k, N, 4); } break;
    case 'camo': for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(R() * N, R() * N, 10 + R() * 18, 6 + R() * 10, R() * 3, 0, 7); g.fill(); } break;
    case 'ribbed': g.globalAlpha = 0.3; for (let x = 0; x < N; x += 10) g.fillRect(x, 0, 4, N); break;
  }
  g.restore();
}
function pantsTexture(spec) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = spec.pants || '#2b3550'; g.fillRect(0, 0, 128, 128);
  if (spec.pantsPrint) drawPrint(g, spec.pantsPrint, spec.pantsPrintColor || shadeHex(spec.pants || '#2b3550', 1.6), 128);
  if (spec.jeans) { g.strokeStyle = shadeHex(spec.pants || '#3a5a9a', 1.35); g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(10, 0); g.lineTo(10, 128); g.moveTo(118, 0); g.lineTo(118, 128); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function stripeTexture(base, stripe) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 64, 64); g.fillStyle = stripe; g.fillRect(8, 0, 9, 64); g.fillRect(24, 0, 9, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const strandCache = {};
function strandTex(col) { if (strandCache[col]) return strandCache[col]; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 128, 128);
  let a = 3; const R = () => (a = (a * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 90; i++) { const x = R() * 128; g.strokeStyle = R() < 0.5 ? shadeHex(col, 0.78) : shadeHex(col, 1.22); g.globalAlpha = 0.35 + R() * 0.3; g.lineWidth = 1 + R() * 1.5; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (R() - 0.5) * 12, 40, x + (R() - 0.5) * 12, 90, x + (R() - 0.5) * 8, 128); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); return (strandCache[col] = t); }
function capMesh(m, r = 0.7, cut = 0.55, sx = 1, sy = 0.62, sz = 1.04) { const c = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI * cut), m); c.scale.set(sx, sy, sz); c.castShadow = true; return c; }
function tuft(m, len, rad) { const c = new THREE.Mesh(new THREE.ConeGeometry(rad, len, 10), m); c.castShadow = true; return c; }
function hair(spec, hairMat) {
  const g = new THREE.Group(), st = spec.hair || 'short', add = (w, h, d, x, y, z, r = 0.14, m = hairMat) => { const b = new THREE.Mesh(rbox(w, h, d, r), m); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
  // head is 1.3 wide, top at y=+0.65 (head-local)
  switch (st) {
    case 'bald': break;
    case 'short': { const c = capMesh(hairMat, 0.82, 0.5, 1, 0.86, 0.98); c.position.y = 0.17; g.add(c); const back = capMesh(hairMat, 0.72, 0.5, 1, 0.95, 0.92); back.rotation.x = -1.2; back.position.set(0, 0.2, -0.1); g.add(back);
      const sw = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 14), hairMat); sw.scale.set(1.15, 0.36, 0.5); sw.position.set(-0.12, 0.52, 0.56); sw.rotation.set(0.25, 0, 0.28); sw.castShadow = true; g.add(sw); break; }
    case 'spiky': { const c = capMesh(hairMat, 0.82, 0.5, 1, 0.86, 0.98); c.position.y = 0.17; g.add(c); const back = capMesh(hairMat, 0.72, 0.5, 1, 0.95, 0.92); back.rotation.x = -1.2; back.position.set(0, 0.2, -0.1); g.add(back);
      const blob = (x, y, z, sx, sy, sz, rx, rz) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), hairMat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; g.add(m); };
      blob(-0.3, 0.86, 0.18, 0.55, 0.85, 0.5, -0.5, 0.45); blob(0.05, 0.92, 0.12, 0.55, 0.95, 0.5, -0.55, 0.05); blob(0.36, 0.86, 0.12, 0.55, 0.85, 0.5, -0.5, -0.45);
      blob(-0.2, 0.84, -0.3, 0.6, 0.8, 0.55, -1.0, 0.3); blob(0.22, 0.84, -0.3, 0.6, 0.8, 0.55, -1.0, -0.3);
      blob(0.15, 0.6, 0.52, 0.7, 0.32, 0.4, 0.3, -0.35); break; }
    case 'long': { const c = capMesh(hairMat, 0.84, 0.5, 1.02, 0.86, 0.98); c.position.y = 0.17; g.add(c); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.9, 2.0, 32, 1, true, Math.PI * 0.36, Math.PI * 1.28), hairMat); sh.material.side = THREE.DoubleSide; sh.position.y = -0.45; g.add(sh);
      const fr = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.0, 6, 12), hairMat); fr.rotation.z = Math.PI / 2 + 0.1; fr.position.set(0, 0.58, 0.62); g.add(fr); break; }
    case 'bob': { const c = capMesh(hairMat, 0.84, 0.5, 1.02, 0.86, 0.98); c.position.y = 0.17; g.add(c); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.84, 1.0, 32, 1, true, Math.PI * 0.36, Math.PI * 1.28), hairMat); sh.material.side = THREE.DoubleSide; sh.position.y = 0.05; g.add(sh);
      const fr = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.0, 6, 12), hairMat); fr.rotation.z = Math.PI / 2; fr.position.set(0, 0.58, 0.62); g.add(fr); break; }
    case 'bun': add(1.44, 0.36, 1.44, 0, 0.6, 0); add(1.44, 0.8, 0.3, 0, 0.3, -0.58); const b = new THREE.Mesh(new THREE.SphereGeometry(0.46, 18, 14), hairMat); b.position.set(0, 1.12, -0.08); g.add(b); break;
    case 'pigtails': add(1.44, 0.36, 1.44, 0, 0.6, 0); add(1.44, 0.8, 0.3, 0, 0.3, -0.58); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), hairMat); p.scale.set(1, 1.5, 1); p.position.set(s * 0.95, 0.05, -0.15); g.add(p); } add(1.2, 0.28, 0.26, 0, 0.55, 0.64, 0.1); break;
    case 'curly': for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, p = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), hairMat); p.position.set(Math.cos(a) * 0.62, 0.62 + (i % 3) * 0.08, Math.sin(a) * 0.62 - 0.1); g.add(p); } const t = new THREE.Mesh(new THREE.SphereGeometry(0.6, 18, 12), hairMat); t.position.set(0, 0.78, -0.1); g.add(t); break;
    // layered styles (fringe strands, side locks, optional second-colour streak via spec.hairColor2)
    case 'fringe': case 'swoop': case 'layered': case 'anime': case 'ponytail': case 'wavy': {
      const m2 = spec.hairColor2 ? mat(spec.hairColor2, { rough: 0.7 }) : hairMat;
      const c = capMesh(hairMat, 0.84, 0.5, 1.02, 0.9, 1.0); c.position.y = 0.17; g.add(c); const back = capMesh(hairMat, 0.74, 0.5, 1, 0.98, 0.95); back.rotation.x = -1.2; back.position.set(0, 0.2, -0.1); g.add(back);
      const strand = (x, y, z, len, rad, rx, rz, m = hairMat) => { const k = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len, 4, 10), m); k.position.set(x, y, z); k.rotation.set(rx, 0, rz); k.castShadow = true; g.add(k); return k; };
      const spike = (x, y, z, len, rad, rx, rz, m = hairMat) => { const k = tuft(m, len, rad); k.position.set(x, y, z); k.rotation.set(rx, 0, rz); g.add(k); return k; };
      if (st === 'fringe' || st === 'layered' || st === 'wavy') { for (let i = 0; i < 6; i++) { const x = -0.5 + i * 0.2; strand(x, 0.5 - (i % 2) * 0.06, 0.62, 0.22 + (i % 3) * 0.06, 0.11, 0.25, (x) * -0.4, i === 1 ? m2 : hairMat); }
        for (const sd of [-1, 1]) { strand(sd * 0.76, 0.05, 0.06, 0.7, 0.14, 0.05, sd * 0.06); strand(sd * 0.74, -0.05, -0.2, 0.7, 0.15, 0, sd * 0.05); } }
      if (st === 'swoop') { const sw = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 14), hairMat); sw.scale.set(1.35, 0.42, 0.55); sw.position.set(-0.18, 0.5, 0.58); sw.rotation.set(0.3, 0, 0.32); g.add(sw); strand(0.32, 0.36, 0.66, 0.35, 0.1, 0.2, -0.5, m2); for (const sd of [-1, 1]) strand(sd * 0.7, 0.1, 0.25, 0.5, 0.14, 0, sd * 0.05); }
      if (st === 'layered' || st === 'wavy') { for (let i = 0; i < 9; i++) { const a = Math.PI * (0.08 + i * 0.105), x = Math.cos(a) * 0.74, z = -Math.abs(Math.sin(a)) * 0.72 + 0.02; strand(x * 1.04, -0.75, z, 1.5 + (i % 2) * 0.25, 0.2, z < 0 ? 0.12 : -0.05, x * 0.12, i === 7 ? m2 : hairMat); }
        for (const sd of [-1, 1]) strand(sd * 0.8, -0.95, 0.0, 1.2, 0.15, -0.1, sd * 0.1, sd > 0 && spec.hairColor2 ? m2 : hairMat); }
      if (st === 'wavy') for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), hairMat); b.position.set(Math.cos(a) * 0.8, -1.55, Math.sin(a) * 0.55 - 0.05); g.add(b); }
      if (st === 'anime') { for (let i = 0; i < 8; i++) { const a = -0.9 + i * 0.26; spike(Math.sin(a) * 0.55, 0.85 + Math.cos(a * 2) * 0.05, -0.1 - Math.abs(a) * 0.1, 0.9 + (i % 2) * 0.25, 0.24, -0.6 - (i % 3) * 0.15, -a * 1.1, i === 3 ? m2 : hairMat); }
        for (let i = 0; i < 5; i++) { const x = -0.42 + i * 0.21; spike(x, 0.38, 0.66, 0.55 + (i % 2) * 0.15, 0.15, Math.PI - 0.3, x * 0.6, hairMat); } for (const sd of [-1, 1]) spike(sd * 0.72, 0.0, 0.25, 0.8, 0.17, Math.PI, sd * -0.1); }
      if (st === 'ponytail') { for (let i = 0; i < 5; i++) strand(-0.42 + i * 0.21, 0.52, 0.6, 0.18, 0.11, 0.25, 0); const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 8, 16), mat(spec.hairColor2 || '#e14b4b')); band.position.set(0, 0.62, -0.68); g.add(band); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.26 - i * 0.03, 14, 10), hairMat); b.position.set(0, 0.45 - i * 0.32, -0.85 - i * 0.04); b.scale.set(1, 1.3, 1); g.add(b); } }
      break; }
    case 'mohawk': for (let i = 0; i < 5; i++) add(0.28, 0.7, 0.32, 0, 0.85, 0.45 - i * 0.28, 0.08); break;
    case 'grandma': add(1.44, 0.38, 1.44, 0, 0.6, 0); add(1.44, 0.6, 0.3, 0, 0.35, -0.58); { const p = new THREE.Mesh(new THREE.SphereGeometry(0.46, 18, 14), hairMat); p.position.set(0, 1.0, -0.1); g.add(p); } break;
  }
  return g;
}
function hat(kind, color) {
  const g = new THREE.Group(), m = mat(color || '#222'), add = (geo, x, y, z) => { const b = new THREE.Mesh(geo, m); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
  switch (kind) {
    case 'cap': add(rbox(1.5, 0.42, 1.5, 0.18), 0, 0.82, 0); add(rbox(1.2, 0.1, 0.7, 0.05), 0, 0.66, 0.85); break;
    case 'tophat': add(new THREE.CylinderGeometry(1.0, 1.0, 0.1, 28), 0, 0.72, 0); add(new THREE.CylinderGeometry(0.62, 0.62, 1.1, 28), 0, 1.3, 0); { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.635, 0.635, 0.18, 28), mat('#c8202f')); band.position.y = 0.88; g.add(band); } break;
    case 'police': add(new THREE.CylinderGeometry(0.78, 0.7, 0.4, 24), 0, 0.85, 0); add(rbox(1.1, 0.08, 0.5, 0.04), 0, 0.68, 0.7); { const b = new THREE.Mesh(new THREE.CircleGeometry(0.14, 5), mat('#ffd34d')); b.position.set(0, 0.88, 0.79); g.add(b); } break;
    case 'chef': add(new THREE.CylinderGeometry(0.66, 0.66, 0.5, 24), 0, 0.9, 0).material = mat('#fff'); { const p = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 14), mat('#fff')); p.scale.y = 0.7; p.position.y = 1.35; g.add(p); } break;
    case 'crown': { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.45, 8, 1, true), mat('#ffcc22', { metalness: 0.4, roughness: 0.3, side: THREE.DoubleSide })); c.position.y = 0.92; g.add(c); } break;
    case 'beanie': add(rbox(1.48, 0.6, 1.48, 0.25), 0, 0.72, 0); break;
    case 'bunny': for (const s of [-1, 1]) { const e = add(rbox(0.3, 1.1, 0.16, 0.08), s * 0.32, 1.25, 0); e.rotation.z = s * -0.15; } break;
    case 'bow': for (const s of [-1, 1]) { const e = add(new THREE.ConeGeometry(0.2, 0.36, 4), s * 0.2 + 0.4, 0.75, 0.2); e.rotation.z = s * Math.PI / 2; } break;
  }
  return g;
}

// spec: { skin, shirt, top, pants, shoes, hair, hairColor, hat, hatColor, faceStyle, eyeColor, kind:'kid'|'adult'|'baby'|'tall', glasses, logo }
export function makeChar(spec = {}) {
  const skin = spec.animal && !spec.skin ? { lion: '#e8a94a', cat: '#b4b4bc', dog: '#d9a86a', bear: '#9a6a40' }[spec.animal] || '#e8a94a' : (SKINS[spec.skin] || spec.skin || SKINS.light);
  const skinMat = mat(skin, { rough: 0.55 }), pantsMat = mat(spec.pants || '#2b3550'), shoesMat = mat(spec.shoes || '#20222b');
  const shirtMat = mat('#fff', { map: shirtTexture(spec) }), sleeveMat = mat(spec.sleeve || spec.shirt || '#3d7be0');
  const plain = mat(spec.shirt || '#3d7be0');
  const sleeveMat2 = spec.cardigan ? mat(spec.cardigan) : spec.jacket ? mat('#fff', { map: spec.sleeveStripe ? stripeTexture(spec.jacket, spec.sleeveStripe) : stripeTexture(spec.jacket, spec.jacket) }) : spec.sleeveStripe ? mat('#fff', { map: stripeTexture(spec.sleeve || spec.shirt || '#3d7be0', spec.sleeveStripe) }) : sleeveMat;
  const pantsMat2 = spec.pantsPrint || spec.jeans ? mat('#fff', { map: pantsTexture(spec) }) : null;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const scaleK = { baby: 0.55, kid: 0.82, adult: 1, tall: 1.12, giant: 1.0 }[spec.kind || 'adult'] ?? 1;
  const P = {};
  // hips
  const hips = new THREE.Group(); hips.position.y = 2; body.add(hips);
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * 0.5, 0, 0); hips.add(leg);
    const dress = spec.top === 'dress';
    const lm = new THREE.Mesh(rbox(0.98, 1.6, 0.98, 0.1), dress ? skinMat : (pantsMat2 || pantsMat)); lm.position.y = -0.82; lm.castShadow = true; leg.add(lm);
    const sh = new THREE.Mesh(rbox(1.0, 0.42, 1.04, 0.1), shoesMat); sh.position.set(0, -1.79, 0.02); sh.castShadow = true; leg.add(sh); sh.userData.side = s; (P.shoes ||= []).push(sh);
    P[s < 0 ? 'legL' : 'legR'] = leg;
  }
  if (spec.top === 'dress') { const sk = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 1.1, 24), plain); sk.position.y = -0.5; sk.castShadow = true; hips.add(sk); P.skirt = sk; }
  // torso
  const torso = new THREE.Group(); torso.position.y = 2; body.add(torso); P.torso = torso;
  const tm = new THREE.Mesh(rbox(2, 2, 1, 0.12), [plain, plain, plain, plain, shirtMat, plain]); tm.position.y = 1; tm.castShadow = true; torso.add(tm); P.torsoMesh = tm;
  // arms (pivot at the shoulder)
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 1.5, 1.8, 0); torso.add(arm);
    const sl = new THREE.Mesh(rbox(0.98, 1.05, 0.98, 0.1), spec.sleeveless ? skinMat : sleeveMat2); sl.position.y = -0.38; sl.castShadow = true; arm.add(sl);
    const fa = new THREE.Mesh(rbox(0.96, 1.0, 0.96, 0.12), skinMat); fa.position.y = -1.3; fa.castShadow = true; arm.add(fa);
    const hand = new THREE.Group(); hand.position.set(0, -1.85, 0.05); arm.add(hand); arm.userData.hand = hand;
    P[s < 0 ? 'armL' : 'armR'] = arm;
  }
  // neck + head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 1, 18), skinMat); neck.castShadow = true; torso.add(neck); P.neck = neck;
  const headG = new THREE.Group(); torso.add(headG); P.head = headG;
  // Roblox-style head: a rounded cylinder (lathe profile), ~60% of the torso width, sitting on the shoulders
  const HR = 0.62, HH = 1.24, ER = 0.26, prof = [];
  prof.push(new THREE.Vector2(0, -HH / 2)); for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI / 2; prof.push(new THREE.Vector2(HR - ER + Math.cos(a) * ER, -HH / 2 + ER + Math.sin(a) * ER)); }
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; prof.push(new THREE.Vector2(HR - ER + Math.cos(a) * ER, HH / 2 - ER + Math.sin(a) * ER)); } prof.push(new THREE.Vector2(0, HH / 2));
  const hm = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), skinMat); hm.castShadow = true; headG.add(hm);
  const fc = document.createElement('canvas'); fc.width = fc.height = 256; const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 4;
  // the face is wrapped on the front of the cylinder (a curved decal, 100 degrees wide)
  const FA = 1.75, fgeo = new THREE.CylinderGeometry(HR + 0.006, HR + 0.006, HH - 2 * ER + 0.42, 40, 1, true, -FA / 2, FA);
  const face = new THREE.Mesh(fgeo, new THREE.MeshStandardMaterial({ map: ft, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
  headG.add(face);
  const hairMat = spec.hairStrands ? mat('#ffffff', { rough: 0.95, map: strandTex(spec.hairColor || '#3b2416') }) : mat(spec.hairColor || '#3b2416', { rough: 0.7 }); // smooth by default (Erik preferred it); strands only if asked
  { const hg = hair(spec, hairMat); hg.scale.set(0.9, 0.95, 0.9); hg.position.y = -0.02; headG.add(hg); if (spec.hat) { const h = hat(spec.hat, spec.hatColor); h.scale.setScalar(0.9); headG.add(h); } }
  if (spec.animal) { // animal head: mane / ears around the cylinder head; the muzzle is drawn on the face
    const A = { lion: ['#d9862a', '#a85a18', true], cat: ['#8c8c96', '#5a5a64', false], dog: ['#c98a4b', '#7a5233', false], bear: ['#7a5233', '#4a3020', false] }[spec.animal] || ['#d9862a', '#a85a18', true];
    const am = mat(A[0], { rough: 0.8 }), am2 = mat(A[1], { rough: 0.8 });
    if (A[2]) for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), i % 2 ? am : am2); b.position.set(Math.cos(a) * 0.78, Math.sin(a) * 0.74 + 0.05, -0.12); b.scale.set(1, 1, 0.8); headG.add(b); }
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(spec.animal === 'cat' ? 0.2 : 0.22, 14, 10), am); e.position.set(sx * 0.42, 0.72, 0); if (spec.animal === 'cat') e.scale.set(1, 1.5, 0.6); headG.add(e); } }
  // accessories (spec.acc: list) — the one thing that breaks each silhouette
  const accs = [].concat(spec.acc || []), am = (c) => mat(c || spec.accColor || '#e14b4b', { rough: 0.5 });
  for (const a of accs) {
    if (a === 'headphones') { const band = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.07, 8, 30, Math.PI), am('#222')); band.position.y = 0.3; headG.add(band); for (const sd of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 20), am(spec.accColor || '#e14b4b')); cup.rotation.z = Math.PI / 2; cup.position.set(sd * 0.72, 0.05, 0); headG.add(cup); } }
    if (a === 'moustache') { const mc = am(spec.moustacheColor || '#6b4426'); const mid = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 4, 10), mc); mid.rotation.z = Math.PI / 2; mid.position.set(0, -0.06, 0.645); headG.add(mid); for (const sd of [-1, 1]) { const tip = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.16, 4, 8), mc); tip.rotation.z = Math.PI / 2 + sd * 0.45; tip.position.set(sd * 0.27, -0.04, 0.63); headG.add(tip); } }
    if (a === 'earrings') for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 14), am('#ffcc22')); e.position.set(sd * 0.64, -0.25, 0.05); headG.add(e); }
    if (a === 'scarf') { const sc = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.2, 10, 24), am(spec.accColor || '#e14b4b')); sc.rotation.x = Math.PI / 2; sc.position.set(0, 2.05, 0.05); torso.add(sc); const tail = new THREE.Mesh(rbox(0.36, 0.9, 0.14, 0.06), am(spec.accColor || '#e14b4b')); tail.position.set(0.35, 1.55, 0.55); torso.add(tail); }
    if (a === 'bowtie') for (const sd of [-1, 1]) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4), am(spec.accColor || '#c8202f')); b.rotation.z = sd * Math.PI / 2; b.position.set(sd * 0.14, 1.92, 0.52); torso.add(b); }
    if (a === 'badge') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20), am(spec.accColor || '#ffcc22')); b.rotation.x = Math.PI / 2; b.position.set(-0.55, 1.5, 0.52); torso.add(b); }
    if (a === 'backpack') { const bp = new THREE.Mesh(rbox(1.5, 1.7, 0.7, 0.2), am(spec.accColor || '#2f86de')); bp.position.set(0, 1.05, -0.82); torso.add(bp); const pk = new THREE.Mesh(rbox(1.0, 0.6, 0.25, 0.1), am(shadeHex(spec.accColor || '#2f86de', 0.75))); pk.position.set(0, 0.75, -1.2); torso.add(pk); for (const sd of [-1, 1]) { const st2 = new THREE.Mesh(rbox(0.2, 1.8, 0.06, 0.03), am('#222')); st2.position.set(sd * 0.55, 1.05, 0.52); torso.add(st2); } }
    if (a === 'bag') { const strap = new THREE.Mesh(rbox(0.16, 2.5, 0.06, 0.03), am('#5a3a22')); strap.rotation.z = 0.75; strap.position.set(0, 1.05, 0.53); torso.add(strap); const bg = new THREE.Mesh(rbox(0.8, 0.6, 0.3, 0.08), am(spec.accColor || '#8b5a3c')); bg.position.set(1.05, 0.15, 0.25); torso.add(bg); }
    if (a === 'watch') { const w = new THREE.Mesh(rbox(1.0, 0.12, 1.0, 0.04), mat('#c9ccd3', { metalness: 0.5, rough: 0.35 })); w.position.y = -1.05; P.armL.add(w); const f = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 16), mat('#1f3e8a')); f.rotation.z = Math.PI / 2; f.position.set(-0.51, -1.05, 0); P.armL.add(f); }
    if (a === 'suspenders') for (const sd of [-1, 1]) { const su = new THREE.Mesh(rbox(0.18, 2.02, 0.05, 0.02), am(spec.accColor || '#c8202f')); su.position.set(sd * 0.5, 1, 0.52); torso.add(su); }
    if (a === 'belt') { const b = new THREE.Mesh(rbox(2.04, 0.22, 1.04, 0.05), am('#3a2618')); b.position.y = 0.1; torso.add(b); const bk = new THREE.Mesh(rbox(0.3, 0.24, 0.06, 0.03), am('#ffcc22')); bk.position.set(0, 0.1, 0.53); torso.add(bk); }
    if (a === 'necklace') { const n = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.018, 6, 24, Math.PI), am('#ffcc22')); n.rotation.z = Math.PI; n.position.set(0, 2.0, 0.52); torso.add(n); const pd = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), am(spec.pendant || '#e14b4b')); pd.position.set(0, 1.64, 0.54); torso.add(pd); }
  }
  if (spec.hood) { const hm2 = mat(spec.hoodColor || spec.shirt || '#3d7be0'); const hd = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.26, 10, 24, Math.PI * 1.25), hm2); hd.rotation.set(Math.PI / 2 - 0.25, 0, Math.PI * 0.875 - Math.PI); hd.position.set(0, 2.05, -0.15); hd.scale.set(1.05, 1, 0.8); torso.add(hd); for (const sd of [-1, 1]) { const dr = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6), mat('#eeeeee')); dr.position.set(sd * 0.22, 1.55, 0.54); torso.add(dr); } }
  if (spec.cardigan) { const cm = mat(spec.cardigan); for (const sd of [-1, 1]) { const pnl = new THREE.Mesh(rbox(0.7, 2.05, 1.07, 0.08), cm); pnl.position.set(sd * 0.68, 0.98, 0); torso.add(pnl); for (let k = 0; k < 3; k++) { const bt = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('#ffffff')); bt.position.set(sd * 0.4, 1.6 - k * 0.45, 0.55); if (sd < 0) torso.add(bt); } } }
  if (spec.jacket) { const jm = mat(spec.jacket); for (const sd of [-1, 1]) { const pnl = new THREE.Mesh(rbox(0.62, 2.0, 1.06, 0.08), jm); pnl.position.set(sd * 0.72, 1, 0); torso.add(pnl); const col = new THREE.Mesh(rbox(0.3, 0.5, 0.1, 0.04), jm); col.position.set(sd * 0.4, 1.85, 0.53); col.rotation.z = sd * 0.5; torso.add(col); } }
  if (spec.glasses) { const gm = mat('#111'); for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 20), gm); r.position.set(s * 0.2, 0.08, 0.63); headG.add(r); } }
  // spec.beard is drawn on the face texture (see face.js), like a Roblox face, so it never covers the mouth

  const hb = new THREE.Box3().setFromObject(headG); const hairTop = hb.max.y; // head-local top incl. hair/hat/ears
  const st = { neck: 0, head: 1, belly: 1, size: 1, shoes: 1 };
  function layout() { // apply traits to the rig
    const n = 0.04 + st.neck; neck.scale.set(1, n, 1); neck.position.y = 2 + n / 2; neck.visible = st.neck > 0.05;
    headG.position.y = 2 + n + 0.62 * st.head; headG.scale.setScalar(st.head);
    tm.scale.z = st.belly; root.scale.setScalar(scaleK * st.size);
    { const f = Math.max(0.5, st.shoes), sx = 1 + (f - 1) * 0.35, sy = 1 + (f - 1) * 0.25; for (const sh of P.shoes) { sh.scale.set(sx, sy, f); sh.position.set(sh.userData.side * 0.5 * (sx - 1), -2 + 0.21 * sy, 0.02 + 0.52 * (f - 1) * 0.75); } } // shoes: clown-shoe length, heel stays put
  }
  layout();
  let faceKey = '';
  const C = {
    root, P, spec, scaleK, st,
    height() { return (4 + 0.04 + st.neck + 1.24 * st.head) * scaleK * st.size; },
    topY() { return (2 + 2 + 0.04 + st.neck + 0.62 * st.head + hairTop * st.head) * scaleK * st.size; },
    headY() { return (2 + 2 + 0.04 + st.neck + 0.62 * st.head) * scaleK * st.size; },
    setTraits(o) { Object.assign(st, o); layout(); },
    setFace(o) { const k = JSON.stringify(o); if (k === faceKey) return; faceKey = k; drawFace(fc.getContext('2d'), 256, { style: spec.faceStyle, eyeColor: spec.eyeColor, animal: spec.animal, persona: spec.persona, freckles: spec.freckles, beard: spec.beard, ...o }); ft.needsUpdate = true; },
    tint(hex, k) { for (const m of [skinMat]) m.emissive.set(hex).multiplyScalar(k); },
  };
  C.setFace({ expr: 'neutral' });
  return C;
}

// pose: degrees. armL/armR: [forward, out]; legL/legR: [forward]; head: [down, turn, tilt]; torso: [lean, turn, tilt]; lift: y offset
const R = Math.PI / 180;
export function applyPose(C, p) {
  const P = C.P;
  for (const k of ['armL', 'armR']) { const a = p[k] || [0, 0], s = k === 'armL' ? -1 : 1; P[k].rotation.set(-a[0] * R, 0, s * a[1] * R); }
  // A dress hides the hips: walking/stomping legs would swing out through the skirt, so small swings stay under it
  // (the excess turns into a little bounce), and the skirt flares a touch with the step. Sitting (big angles) is left alone.
  let bounce = 0;
  for (const k of ['legL', 'legR']) {
    const a = p[k] || [0]; let x = a[0];
    if (P.skirt && Math.abs(x) < 60) { const c = Math.max(-14, Math.min(14, x)); bounce += Math.abs(x - c) * 0.004; x = c; }
    P[k].rotation.set(-x * R, 0, (k === 'legL' ? -1 : 1) * (a[1] || 0) * R);
  }
  if (P.skirt) { const sw = ((p.legL || [0])[0] + (p.legR || [0])[0]) * 0.5; P.skirt.rotation.x = Math.abs(sw) < 60 ? -Math.max(-8, Math.min(8, sw)) * 0.5 * R : 0; }
  const h = p.head || [0, 0, 0]; P.head.rotation.set(h[0] * R, h[1] * R, h[2] * R);
  const t = p.torso || [0, 0, 0]; P.torso.rotation.set(t[0] * R, t[1] * R, t[2] * R);
  C.root.children[0].position.y = (p.lift || 0) + bounce;
}
