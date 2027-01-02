// stick.js: 2D "picture while talking" renderer for long-form (story "style": "stick").
// One still per shot: a painted background (out/bg/<place>.jpg, made by tools/bg.py), round white-headed
// stick-figure characters drawn in code, props, signs and labels. tools/stick.mjs turns the stills into video.
import { drawFace } from './face.js';

const INK = '#17171d';
const SKIN_HAND = '#ffffff';
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };

// ---------------------------------------------------------------- helpers
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function fillStroke(ctx, fill, lw) { if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); } }
function tube(ctx, pts, w, color, ow) { // a limb: dark outline stroke, then the colour stroke on top
  for (const [lw, c] of [[w + ow * 2, INK], [w, color]]) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.lineWidth = lw; ctx.strokeStyle = c; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function circle(ctx, x, y, r, fill, lw) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); fillStroke(ctx, fill, lw); }
function shade(hex, f) { const n = parseInt(hex.slice(1), 16); let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; r = Math.min(255, Math.round(r * f)); g = Math.min(255, Math.round(g * f)); b = Math.min(255, Math.round(b * f)); return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1); }
// two-bone IK: shoulder S, target T, bone lengths a,b; bend = which side the elbow goes (+1 / -1)
function ik(S, T, a, b, bend) {
  let dx = T[0] - S[0], dy = T[1] - S[1], d = Math.hypot(dx, dy); const maxd = (a + b) * 0.999;
  if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
  if (d < 1e-3) return [S, S];
  const ca = (a * a + d * d - b * b) / (2 * a * d), ang = Math.atan2(dy, dx) + bend * Math.acos(Math.max(-1, Math.min(1, ca)));
  const E = [S[0] + Math.cos(ang) * a, S[1] + Math.sin(ang) * a];
  return [E, [S[0] + dx, S[1] + dy]];
}
export function fitText(ctx, text, maxW, maxH, { font = 'Lilita One', max = 400, lh = 1.05 } = {}) {
  const lines = String(text).split('\n'); let size = max;
  for (; size > 10; size -= 4) { ctx.font = `${size}px "${font}"`; const w = Math.max(...lines.map((l) => ctx.measureText(l).width)); if (w <= maxW && lines.length * size * lh <= maxH) break; }
  return { size, lines, lh };
}
function drawText(ctx, text, cx, cy, maxW, maxH, { fill = '#fff', stroke = INK, max = 300, rot = 0, sw = 0.14 } = {}) {
  const { size, lines, lh } = fitText(ctx, text, maxW, maxH, { max });
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.font = `${size}px "Lilita One"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const y0 = -((lines.length - 1) * size * lh) / 2;
  lines.forEach((l, i) => { const y = y0 + i * size * lh; if (stroke) { ctx.lineWidth = size * sw; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.strokeText(l, 0, y); } ctx.fillStyle = fill; ctx.fillText(l, 0, y); });
  ctx.restore();
}

// ---------------------------------------------------------------- poses
// hand targets relative to each shoulder, in character units; x > 0 = away from the body, y > 0 = down
const H = {
  idle: [0.05, 0.29], low: [0.03, 0.29], out: [0.2, 0.06], up: [0.14, -0.24], upV: [0.2, -0.22], point: [0.31, 0.0], pointup: [0.05, -0.31],
  shrug: [0.22, -0.02], face: [-0.11, -0.15], head: [0.06, -0.2], chin: [-0.09, -0.07], eyes: [-0.07, -0.19], chest: [-0.03, -0.04],
  flex: [0.2, -0.11], hips: [0.06, 0.15], cross: [-0.15, 0.08], front: [-0.04, 0.13], give: [0.23, 0.07], throw: [0.16, -0.25],
  mouth: [-0.1, -0.1], lap: [-0.02, 0.19], swingF: [0.08, 0.06], swingB: [0.1, 0.22], talk: [0.17, 0.1], palm: [0.19, 0.11],
};
const POSES = { // [screen-left arm, screen-right arm, legs]
  idle: ['idle', 'idle'], talk: ['idle', 'talk'], wave: ['idle', 'up'], point: ['idle', 'point'], pointup: ['idle', 'pointup'], handsup: ['up', 'up'],
  cheer: ['upV', 'upV'], dance: ['upV', 'out'], fistpump: ['idle', 'upV'], shrug: ['shrug', 'shrug'], facepalm: ['idle', 'face'], headhold: ['head', 'head'],
  think: ['idle', 'chin'], chin: ['idle', 'chin'], cry: ['eyes', 'eyes'], scared: ['chest', 'chest'], shiver: ['chest', 'chest'], wring: ['chest', 'chest'],
  flex: ['flex', 'flex'], hips: ['hips', 'hips'], crossed: ['cross', 'cross'], type: ['front', 'front'], hold: ['front', 'front'], carry: ['front', 'front'],
  give: ['idle', 'give'], throw: ['idle', 'throw'], eat: ['idle', 'mouth'], sit: ['lap', 'lap'], no: ['palm', 'palm'], openarms: ['out', 'out'],
  handsup2: ['up', 'up'], fists: ['chest', 'chest'], droop: ['low', 'low'], nod: ['idle', 'idle'], look: ['idle', 'chin'], bow: ['low', 'low'],
  walk: ['swingB', 'swingF'], run: ['swingF', 'swingB'], jump: ['upV', 'upV'], float: ['out', 'out'], fall: ['up', 'out'], shout: ['idle', 'talk'], scream: ['head', 'head'],
  clap: ['chest', 'chest'], hug: ['out', 'out'], stomp: ['hips', 'hips'], peek: ['chin', 'idle'], knock: ['idle', 'out'], grab: ['idle', 'give'], pull: ['give', 'give'],
  squeeze: ['chest', 'chest'], catch: ['out', 'out'], rub: ['chest', 'chest'], holdside: ['idle', 'hips'], climb: ['up', 'out'],
};
const FACE_POSE = { shock: 'handsup', scared: 'scared', nervous: 'wring', angry: 'point', mad: 'hips', cry: 'cry', proud: 'hips', cool: 'crossed', confused: 'shrug',
  evil: 'crossed', smirk: 'crossed', laugh: 'cheer', happy: 'talk', grin: 'talk', determined: 'fists', worried: 'chin', sad: 'droop', dead: 'droop', love: 'chest', bored: 'droop' };

// ---------------------------------------------------------------- character
const KIND_SCALE = { baby: 0.55, kid: 0.78, adult: 1, tall: 1.1, giant: 1.35 };
function hat(ctx, kind, color, cx, top, R, lw) {
  const c = color || { police: '#22305a', cap: '#d23b3b', crown: '#f3c234', tophat: '#1f1f25', chef: '#ffffff', party: '#ff5fa2', cowboy: '#8a5a2b', beanie: '#3d7be0', grad: '#1f1f25' }[kind] || '#3d7be0';
  ctx.save();
  switch (kind) {
    case 'crown': { ctx.beginPath(); const w = R * 0.9, y = top + R * 0.05, h = R * 0.55; ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx - w / 2, y - h); ctx.lineTo(cx - w / 4, y - h * 0.55); ctx.lineTo(cx, y - h); ctx.lineTo(cx + w / 4, y - h * 0.55); ctx.lineTo(cx + w / 2, y - h); ctx.lineTo(cx + w / 2, y); ctx.closePath(); fillStroke(ctx, c, lw); break; }
    case 'tophat': rr(ctx, cx - R * 0.5, top - R * 0.75, R, R * 0.8, R * 0.06); fillStroke(ctx, c, lw); rr(ctx, cx - R * 0.8, top - R * 0.05, R * 1.6, R * 0.16, R * 0.08); fillStroke(ctx, c, lw); break;
    case 'party': ctx.beginPath(); ctx.moveTo(cx - R * 0.4, top + R * 0.12); ctx.lineTo(cx, top - R * 0.85); ctx.lineTo(cx + R * 0.4, top + R * 0.12); ctx.closePath(); fillStroke(ctx, c, lw); circle(ctx, cx, top - R * 0.88, R * 0.1, '#fff', lw); break;
    case 'chef': rr(ctx, cx - R * 0.55, top - R * 0.55, R * 1.1, R * 0.7, R * 0.3); fillStroke(ctx, '#fff', lw); break;
    default: { // police / cap / beanie / grad: a dome with a brim
      ctx.beginPath(); ctx.ellipse(cx, top + R * 0.28, R * 0.98, R * 0.62, 0, Math.PI, 0); ctx.closePath(); fillStroke(ctx, c, lw);
      if (kind !== 'beanie') { ctx.beginPath(); ctx.ellipse(cx, top + R * 0.3, R * 1.08, R * 0.13, 0, 0, Math.PI * 2); fillStroke(ctx, shade(c, 0.75), lw); }
      if (kind === 'police') { ctx.beginPath(); ctx.arc(cx, top - R * 0.02, R * 0.13, 0, Math.PI * 2); fillStroke(ctx, '#f3c234', lw * 0.7); }
      if (kind === 'grad') { ctx.beginPath(); ctx.moveTo(cx - R, top - R * 0.2); ctx.lineTo(cx, top - R * 0.5); ctx.lineTo(cx + R, top - R * 0.2); ctx.lineTo(cx, top + R * 0.08); ctx.closePath(); fillStroke(ctx, c, lw); }
    }
  }
  ctx.restore();
}
// draws a character with feet centred at (x, y), u = full height in px
export function drawChar(ctx, spec, x, y, u, o = {}) {
  const k = KIND_SCALE[spec.kind || 'adult'] ?? 1; u *= k;
  const lw = Math.max(2, u * 0.012), pose = POSES[o.pose] || POSES.idle, expr = o.face || 'neutral';
  const shirt = spec.shirt || '#3d7be0', pants = spec.top === 'dress' ? '#ffffff' : (spec.pants || '#2b3550'), shoes = spec.shoes || '#23232b';
  ctx.save(); ctx.translate(x, y);
  const lying = ['lie', 'sleep'].includes(o.pose), fall = o.pose === 'fall';
  if (lying) { ctx.translate(0, -u * 0.13); ctx.rotate(-Math.PI / 2); ctx.translate(u * 0.5, 0); }
  if (fall) ctx.rotate(-0.45);
  if (o.pose === 'bow') { ctx.translate(0, 0); }
  const lift = ['jump', 'float'].includes(o.pose) ? u * 0.08 : 0, sit = o.pose === 'sit' ? u * 0.13 : 0;
  ctx.translate(0, -lift + sit);
  const hipY = -u * 0.31, shY = -u * 0.6, sw = u * 0.135, torsoW = u * 0.3;
  const R = u * 0.205, headY = shY - R * 0.92;
  // chair for sitting
  if (sit) { rr(ctx, -u * 0.22, hipY - u * 0.02, u * 0.44, u * 0.06, u * 0.02); fillStroke(ctx, '#8a5a2b', lw); for (const sx of [-1, 1]) tube(ctx, [[sx * u * 0.19, hipY + u * 0.04], [sx * u * 0.19, -sit + u * 0.0]], u * 0.03, '#8a5a2b', lw * 0.6); }
  // legs
  const legW = u * 0.085, leg = u * 0.155;
  const walkLeg = { walk: 0.1, run: 0.16, jump: 0.09, float: 0.08 }[o.pose] || 0.055;
  for (const s of [-1, 1]) {
    const Hp = [s * u * 0.065, hipY], F = sit ? [s * u * 0.09, hipY + u * 0.16] : [s * u * walkLeg, -u * 0.02 - (['jump', 'float'].includes(o.pose) ? u * 0.03 : 0)];
    const bent = sit || ['jump', 'float'].includes(o.pose); const [K, Fe] = bent ? ik(Hp, F, leg, leg, s > 0 ? -1 : 1) : [null, F];
    tube(ctx, bent ? [Hp, K, Fe] : [Hp, Fe], legW, pants, lw);
    ctx.beginPath(); ctx.ellipse(Fe[0] + s * u * 0.02, Fe[1] + u * 0.005, u * 0.062, u * 0.034, 0, 0, Math.PI * 2); fillStroke(ctx, shoes, lw);
  }
  if (spec.top === 'dress') { ctx.beginPath(); ctx.moveTo(-torsoW * 0.42, hipY - u * 0.03); ctx.lineTo(torsoW * 0.42, hipY - u * 0.03); ctx.lineTo(torsoW * 0.62, hipY + u * 0.15); ctx.lineTo(-torsoW * 0.62, hipY + u * 0.15); ctx.closePath(); fillStroke(ctx, shirt, lw); }
  // torso
  ctx.beginPath(); ctx.moveTo(-torsoW / 2, shY + u * 0.02); ctx.quadraticCurveTo(-torsoW / 2, shY - u * 0.03, -torsoW / 2 + u * 0.05, shY - u * 0.03);
  ctx.lineTo(torsoW / 2 - u * 0.05, shY - u * 0.03); ctx.quadraticCurveTo(torsoW / 2, shY - u * 0.03, torsoW / 2, shY + u * 0.02);
  ctx.lineTo(torsoW * 0.44, hipY + u * 0.01); ctx.lineTo(-torsoW * 0.44, hipY + u * 0.01); ctx.closePath(); fillStroke(ctx, shirt, lw);
  ctx.save(); ctx.clip();
  if (spec.top === 'suit') { ctx.beginPath(); ctx.moveTo(-u * 0.055, shY - u * 0.03); ctx.lineTo(0, shY + u * 0.1); ctx.lineTo(u * 0.055, shY - u * 0.03); ctx.closePath(); fillStroke(ctx, '#ffffff', lw * 0.8);
    ctx.beginPath(); ctx.moveTo(-u * 0.016, shY - u * 0.01); ctx.lineTo(u * 0.016, shY - u * 0.01); ctx.lineTo(u * 0.022, shY + u * 0.08); ctx.lineTo(0, shY + u * 0.1); ctx.lineTo(-u * 0.022, shY + u * 0.08); ctx.closePath(); fillStroke(ctx, spec.tie || '#c8392f', lw * 0.6); }
  if (spec.top === 'stripes') for (let i = 0; i < 6; i++) { ctx.fillStyle = spec.stripe || '#ffffff'; ctx.fillRect(-torsoW, shY + i * u * 0.055, torsoW * 2, u * 0.024); }
  if (spec.top === 'hoodie') { rr(ctx, -u * 0.08, hipY - u * 0.09, u * 0.16, u * 0.06, u * 0.02); fillStroke(ctx, shade(shirt, 0.85), lw * 0.7); for (const s of [-1, 1]) tube(ctx, [[s * u * 0.03, shY - u * 0.01], [s * u * 0.035, shY + u * 0.08]], u * 0.008, '#ffffff', lw * 0.3); }
  if (spec.top === 'uniform') { ctx.beginPath(); ctx.arc(-u * 0.07, shY + u * 0.06, u * 0.022, 0, Math.PI * 2); fillStroke(ctx, '#f3c234', lw * 0.6); }
  if (spec.vest) { for (const s of [-1, 1]) { ctx.fillStyle = spec.vest; ctx.fillRect(s > 0 ? u * 0.03 : -torsoW, shY - u * 0.05, torsoW - u * 0.03, u * 0.4); } ctx.fillStyle = '#e8e8e8'; ctx.fillRect(-torsoW, shY + u * 0.15, torsoW * 2, u * 0.025); }
  ctx.restore(); ctx.beginPath(); ctx.moveTo(-torsoW / 2, shY + u * 0.02); ctx.lineTo(-torsoW * 0.44, hipY + u * 0.01); ctx.lineTo(torsoW * 0.44, hipY + u * 0.01); ctx.lineTo(torsoW / 2, shY + u * 0.02); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
  // head (drawn before the arms, so hands on the face sit on top)
  ctx.save();
  const shake = o.pose === 'no' ? 0.08 : o.pose === 'nod' ? 0 : 0, tiltHead = { confused: 0.12, sad: -0.06, cute: 0.1, smirk: 0.06 }[expr] || 0;
  ctx.translate(0, headY); ctx.rotate(tiltHead + shake);
  if (spec.animal) for (const s of [-1, 1]) { ctx.beginPath(); if (spec.animal === 'cat') { ctx.moveTo(s * R * 0.35, -R * 0.75); ctx.lineTo(s * R * 0.85, -R * 1.2); ctx.lineTo(s * R * 0.9, -R * 0.45); } else ctx.ellipse(s * R * 0.75, -R * 0.75, R * 0.3, R * 0.34, 0, 0, Math.PI * 2); ctx.closePath(); fillStroke(ctx, { dog: '#c9955b', bear: '#9a6a40', lion: '#e8a94a' }[spec.animal] || '#ffffff', lw); }
  const g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.05); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f4f4f1'); g.addColorStop(1, '#dcdcd6');
  circle(ctx, 0, 0, R, g, lw * 1.15);
  const fc = document.createElement('canvas'); fc.width = fc.height = 256;
  drawFace(fc.getContext('2d'), 256, { expr, persona: spec.persona, beard: spec.beard, freckles: spec.freckles, animal: spec.animal, faceStyle: spec.faceStyle, sweat: expr === 'nervous' });
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R * 0.985, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(fc, -R * 1.02, -R * 0.98, R * 2.04, R * 2.04); ctx.restore();
  if (spec.glasses) for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * R * 0.31, -R * 0.13, R * 0.2, 0, Math.PI * 2); ctx.lineWidth = lw * 1.1; ctx.strokeStyle = INK; ctx.stroke(); }
  if ((spec.acc || []).includes('moustache')) { ctx.beginPath(); ctx.ellipse(-R * 0.13, R * 0.2, R * 0.16, R * 0.06, 0.2, 0, Math.PI * 2); ctx.ellipse(R * 0.13, R * 0.2, R * 0.16, R * 0.06, -0.2, 0, Math.PI * 2); ctx.fillStyle = spec.moustacheColor || '#5a3a22'; ctx.fill(); }
  if ((spec.acc || []).includes('earrings')) for (const s of [-1, 1]) circle(ctx, s * R * 0.98, R * 0.35, R * 0.07, '#f3c234', lw * 0.6);
  if (spec.top === 'dress' || spec.bow) { ctx.save(); ctx.translate(R * 0.55, -R * 0.78); ctx.rotate(0.4); for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s * R * 0.32, -R * 0.16); ctx.lineTo(s * R * 0.32, R * 0.16); ctx.closePath(); fillStroke(ctx, spec.bowColor || shirt, lw * 0.8); } circle(ctx, 0, 0, R * 0.08, shade(spec.bowColor || shirt, 0.8), lw * 0.8); ctx.restore(); }
  if (spec.hat) hat(ctx, spec.hat, spec.hatColor, 0, -R * 0.88, R, lw);
  if (expr === 'sleep' || o.pose === 'sleep') drawText(ctx, 'Z z', R * 1.1, -R * 1.1, R * 1.2, R * 0.6, { max: R * 0.5, fill: '#ffffff' });
  ctx.restore();
  // arms
  const armW = u * 0.068, seg = u * 0.15, hands = [];
  [pose[0], pose[1]].forEach((name, i) => {
    const s = i === 0 ? -1 : 1, t = H[name] || H.idle, S = [s * sw, shY + u * 0.02], T = [S[0] + s * t[0] * u, S[1] + t[1] * u];
    const [E, Hn] = ik(S, T, seg, seg * 0.98, s > 0 ? 1 : -1);
    tube(ctx, [S, E, Hn], armW, spec.sleeveless ? '#ffffff' : (spec.sleeve || shirt), lw);
    circle(ctx, Hn[0], Hn[1], u * 0.042, SKIN_HAND, lw); hands.push(Hn);
  });
  ctx.restore();
  // world positions of the hands and head, for held things and labels
  const rot = lying ? -Math.PI / 2 : fall ? -0.45 : 0;
  const w2 = (p) => { let [px, py] = p; py += -lift + sit; if (lying) { px += u * 0.5; } const c = Math.cos(rot), sn = Math.sin(rot); let X = px * c - py * sn, Y = px * sn + py * c; if (lying) Y -= u * 0.13; return [x + X, y + Y]; };
  return { hands: hands.map(w2), head: w2([0, headY]), R, u };
}

// ---------------------------------------------------------------- things
export function drawThing(ctx, kind, text, x, y, s, o = {}) { // s = size in px (about the thing's height)
  const lw = Math.max(2, s * 0.03); ctx.save(); ctx.translate(x, y);
  const label = (t, yy, w = s * 0.9, h = s * 0.3, fill = INK, stroke = null) => t && drawText(ctx, t, 0, yy, w, h, { fill, stroke, max: s * 0.22, sw: 0.12 });
  switch (kind) {
    case 'phone': rr(ctx, -s * 0.27, -s * 0.5, s * 0.54, s, s * 0.08); fillStroke(ctx, '#23232b', lw); rr(ctx, -s * 0.23, -s * 0.44, s * 0.46, s * 0.86, s * 0.04); fillStroke(ctx, '#bfe3ff', 0); label(text, 0, s * 0.42, s * 0.6); break;
    case 'note': case 'letter': case 'card': { ctx.rotate(-0.05); rr(ctx, -s * 0.38, -s * 0.5, s * 0.76, s, s * 0.03); fillStroke(ctx, kind === 'card' ? '#ffe08a' : '#ffffff', lw);
      if (!text) for (let i = 0; i < 5; i++) { ctx.fillStyle = '#c9d3e0'; ctx.fillRect(-s * 0.3, -s * 0.32 + i * s * 0.15, s * 0.6, s * 0.02); }
      label(text, 0, s * 0.66, s * 0.8); break; }
    case 'book': rr(ctx, -s * 0.34, -s * 0.45, s * 0.68, s * 0.9, s * 0.04); fillStroke(ctx, '#3d7be0', lw); label(text, 0, s * 0.6, s * 0.5, '#fff', INK); break;
    case 'box': case 'gift': { const c = kind === 'gift' ? '#e14b4b' : '#c8965a'; rr(ctx, -s * 0.5, -s * 0.36, s, s * 0.72, s * 0.03); fillStroke(ctx, c, lw);
      if (kind === 'gift') { ctx.fillStyle = '#f3c234'; ctx.fillRect(-s * 0.06, -s * 0.36, s * 0.12, s * 0.72); ctx.fillRect(-s * 0.5, -s * 0.06, s, s * 0.12); }
      else { ctx.fillStyle = '#e3c08a'; ctx.fillRect(-s * 0.08, -s * 0.36, s * 0.16, s * 0.2); }
      label(text, s * 0.12, s * 0.85, s * 0.34, '#fff', INK); break; }
    case 'food': case 'burger': case 'pizza': case 'cake': case 'cookie': {
      ctx.beginPath(); ctx.ellipse(0, s * 0.18, s * 0.55, s * 0.16, 0, 0, Math.PI * 2); fillStroke(ctx, '#ffffff', lw);
      if (kind === 'burger') { ctx.beginPath(); ctx.ellipse(0, -s * 0.1, s * 0.36, s * 0.24, 0, Math.PI, 0); fillStroke(ctx, '#e0a050', lw); rr(ctx, -s * 0.38, -s * 0.1, s * 0.76, s * 0.08, s * 0.03); fillStroke(ctx, '#5a3420', lw); rr(ctx, -s * 0.36, -s * 0.02, s * 0.72, s * 0.1, s * 0.04); fillStroke(ctx, '#e0a050', lw); }
      else if (kind === 'pizza') { ctx.beginPath(); ctx.moveTo(-s * 0.35, -s * 0.18); ctx.lineTo(s * 0.35, -s * 0.18); ctx.lineTo(0, s * 0.18); ctx.closePath(); fillStroke(ctx, '#f3c234', lw); for (const [px, py] of [[-0.12, -0.08], [0.1, -0.1], [0, 0.03]]) circle(ctx, px * s, py * s, s * 0.05, '#d23b3b', lw * 0.5); }
      else if (kind === 'cake') { rr(ctx, -s * 0.32, -s * 0.2, s * 0.64, s * 0.34, s * 0.04); fillStroke(ctx, '#ff9fc2', lw); ctx.fillStyle = '#fff'; ctx.fillRect(-s * 0.32, -s * 0.2, s * 0.64, s * 0.06); tube(ctx, [[0, -s * 0.2], [0, -s * 0.36]], s * 0.03, '#7fd1c8', lw * 0.5); }
      else for (const [px, py] of [[-0.2, 0.06], [0.18, 0.05], [0, -0.06], [-0.06, 0.12]]) { circle(ctx, px * s, py * s, s * 0.14, '#c98a4b', lw); for (let c = 0; c < 3; c++) circle(ctx, px * s + (hash(px + c) - 0.5) * s * 0.14, py * s + (hash(py + c) - 0.5) * s * 0.12, s * 0.02, '#4a2a16', 0); }
      label(text, s * 0.5, s * 0.9, s * 0.28, '#fff', INK); break; }
    case 'money': case 'moneypile': { const n = kind === 'moneypile' ? 5 : 1; for (let i = 0; i < n; i++) { ctx.save(); ctx.translate((hash('m' + i) - 0.5) * s * 0.2, -i * s * 0.09 + (n > 1 ? s * 0.18 : 0)); ctx.rotate((hash('r' + i) - 0.5) * 0.2); rr(ctx, -s * 0.5, -s * 0.24, s, s * 0.48, s * 0.04); fillStroke(ctx, '#5cb85c', lw); circle(ctx, 0, 0, s * 0.14, '#8fd68f', lw * 0.6); drawText(ctx, '$', 0, 0, s * 0.2, s * 0.2, { fill: '#2f7a2f', stroke: null, max: s * 0.22 }); ctx.restore(); } label(text, s * 0.55, s * 0.9, s * 0.26, '#fff', INK); break; }
    case 'trophy': ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.45); ctx.lineTo(s * 0.3, -s * 0.45); ctx.quadraticCurveTo(s * 0.3, s * 0.05, 0, s * 0.1); ctx.quadraticCurveTo(-s * 0.3, s * 0.05, -s * 0.3, -s * 0.45); fillStroke(ctx, '#f3c234', lw); rr(ctx, -s * 0.06, s * 0.08, s * 0.12, s * 0.2, 0); fillStroke(ctx, '#e0a820', lw); rr(ctx, -s * 0.24, s * 0.26, s * 0.48, s * 0.14, s * 0.02); fillStroke(ctx, '#8a5a2b', lw); label(text, s * 0.55, s * 0.9, s * 0.24, '#fff', INK); break;
    case 'flower': for (let i = 0; i < 3; i++) { const fx = (i - 1) * s * 0.22, fy = -s * 0.2 - (i === 1 ? s * 0.1 : 0); tube(ctx, [[fx, fy], [0, s * 0.4]], s * 0.03, '#3a8f4b', lw * 0.5); for (let p = 0; p < 6; p++) { const a = p / 6 * Math.PI * 2; circle(ctx, fx + Math.cos(a) * s * 0.08, fy + Math.sin(a) * s * 0.08, s * 0.07, ['#ff7fb0', '#f3c234', '#ff5a5a'][i], lw * 0.6); } circle(ctx, fx, fy, s * 0.05, '#fff2a8', lw * 0.6); } label(text, s * 0.6, s * 0.9, s * 0.24, '#fff', INK); break;
    case 'car': rr(ctx, -s * 0.6, -s * 0.1, s * 1.2, s * 0.32, s * 0.1); fillStroke(ctx, o.color || '#e14b4b', lw); ctx.beginPath(); ctx.moveTo(-s * 0.32, -s * 0.1); ctx.lineTo(-s * 0.2, -s * 0.34); ctx.lineTo(s * 0.24, -s * 0.34); ctx.lineTo(s * 0.38, -s * 0.1); ctx.closePath(); fillStroke(ctx, '#bfe3ff', lw); for (const s2 of [-1, 1]) { circle(ctx, s2 * s * 0.34, s * 0.22, s * 0.13, '#23232b', lw); circle(ctx, s2 * s * 0.34, s * 0.22, s * 0.05, '#aaa', lw * 0.5); } label(text, s * 0.55, s * 1.1, s * 0.24, '#fff', INK); break;
    case 'machine': case 'tv': rr(ctx, -s * 0.55, -s * 0.42, s * 1.1, s * 0.84, s * 0.05); fillStroke(ctx, kind === 'tv' ? '#23232b' : '#9aa3ad', lw); rr(ctx, -s * 0.45, -s * 0.34, kind === 'tv' ? s * 0.9 : s * 0.6, s * 0.5, s * 0.03); fillStroke(ctx, '#123', lw);
      if (kind === 'machine') { for (let i = 0; i < 3; i++) circle(ctx, s * 0.32, -s * 0.22 + i * s * 0.18, s * 0.06, ['#e14b4b', '#f3c234', '#3ddc84'][i], lw * 0.6); ctx.beginPath(); ctx.moveTo(-s * 0.42, -s * 0.1); for (let i = 0; i < 12; i++) ctx.lineTo(-s * 0.42 + i * s * 0.05, -s * 0.1 + (i % 2 ? -1 : 1) * s * (0.04 + hash(i) * 0.08)); ctx.lineWidth = lw; ctx.strokeStyle = '#3ddc84'; ctx.stroke(); }
      if (text) drawText(ctx, text, kind === 'tv' ? 0 : -s * 0.15, -s * 0.09, s * 0.55, s * 0.4, { fill: '#7fd1c8', stroke: null, max: s * 0.2 }); break;
    case 'bag': ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.25); ctx.lineTo(s * 0.4, -s * 0.25); ctx.lineTo(s * 0.46, s * 0.4); ctx.lineTo(-s * 0.46, s * 0.4); ctx.closePath(); fillStroke(ctx, '#c8965a', lw); ctx.beginPath(); ctx.arc(0, -s * 0.25, s * 0.2, Math.PI, 0); ctx.lineWidth = lw * 2; ctx.strokeStyle = INK; ctx.stroke(); label(text, s * 0.1, s * 0.7, s * 0.3, '#fff', INK); break;
    case 'clock': circle(ctx, 0, 0, s * 0.45, '#ffffff', lw * 1.5); tube(ctx, [[0, 0], [0, -s * 0.3]], s * 0.03, INK, 0); tube(ctx, [[0, 0], [s * 0.2, s * 0.05]], s * 0.03, INK, 0); label(text, s * 0.62, s * 0.9, s * 0.24, '#fff', INK); break;
    case 'cup': case 'bottle': case 'bucket': rr(ctx, -s * 0.24, -s * 0.4, s * 0.48, s * 0.8, s * 0.06); fillStroke(ctx, kind === 'bottle' ? '#7fd1c8' : kind === 'bucket' ? '#9aa3ad' : '#ffffff', lw); label(text, 0, s * 0.42, s * 0.34, INK); break;
    case 'ball': circle(ctx, 0, 0, s * 0.4, o.color || '#e8462f', lw); break;
    case 'skull': circle(ctx, 0, -s * 0.05, s * 0.36, '#f4f4f1', lw); for (const s2 of [-1, 1]) circle(ctx, s2 * s * 0.13, -s * 0.05, s * 0.09, INK, 0); rr(ctx, -s * 0.16, s * 0.2, s * 0.32, s * 0.16, s * 0.04); fillStroke(ctx, '#f4f4f1', lw); break;
    case 'ghost': ctx.beginPath(); ctx.arc(0, -s * 0.1, s * 0.34, Math.PI, 0); ctx.lineTo(s * 0.34, s * 0.4); for (let i = 0; i < 4; i++) ctx.lineTo(s * 0.34 - (i + 0.5) * s * 0.17, s * (i % 2 ? 0.4 : 0.3)); ctx.lineTo(-s * 0.34, s * 0.4); ctx.closePath(); ctx.globalAlpha = 0.9; fillStroke(ctx, '#f4f4ff', lw); ctx.globalAlpha = 1; for (const s2 of [-1, 1]) circle(ctx, s2 * s * 0.12, -s * 0.1, s * 0.05, INK, 0); break;
    default: rr(ctx, -s * 0.5, -s * 0.34, s, s * 0.68, s * 0.06); fillStroke(ctx, '#ffffff', lw); label(text || kind, 0, s * 0.9, s * 0.5, INK);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- scene
const PLACE_COLORS = { kitchen: ['#f5e6c8', '#d8c09a'], living: ['#f0dfc9', '#c9a983'], office: ['#e3e9ef', '#aab6c2'], hall: ['#d9c2a0', '#8a5a2b'], street: ['#2b3350', '#1a1f33'],
  bedroom: ['#cfd6f0', '#8b93c7'], hospital: ['#e6f2f0', '#a9c9c4'], dark: ['#1b1b24', '#0b0b10'], shop: ['#f3e3d3', '#d1a98a'], suburb: ['#bfe3ff', '#8ecf7a'], space: ['#0b1030', '#000010'], school: ['#f3ecd9', '#b8d0a0'], park: ['#bfe3ff', '#7cc46a'] };
function background(ctx, W, Hh, img, place, zoom, cy, blur, dim) {
  ctx.save();
  if (img) { const sc = Math.max(W / img.width, Hh / img.height) * zoom, w = img.width * sc, h = img.height * sc; if (blur) ctx.filter = `blur(${blur}px)`; ctx.drawImage(img, (W - w) / 2, Math.min(0, Math.max(Hh - h, Hh * cy - h * cy)), w, h); ctx.filter = 'none'; }
  else { const [a, b] = PLACE_COLORS[place?.kind] || ['#e8e0d0', '#b9a98f']; const g = ctx.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hh); }
  if (dim) { ctx.fillStyle = `rgba(0,0,0,${dim})`; ctx.fillRect(0, 0, W, Hh); }
  ctx.restore();
}
function confetti(ctx, W, Hh, kind, seed) {
  for (let i = 0; i < 70; i++) { const x = hash(seed + 'x' + i) * W, y = hash(seed + 'y' + i) * Hh * 0.8, r = 10 + hash(seed + 's' + i) * 16;
    ctx.save(); ctx.translate(x, y); ctx.rotate(hash(seed + 'r' + i) * 6);
    if (kind === 'money') { rr(ctx, -r * 1.2, -r * 0.6, r * 2.4, r * 1.2, 3); fillStroke(ctx, '#5cb85c', 2); }
    else if (kind === 'hearts') drawText(ctx, '\u2665', 0, 0, r * 3, r * 3, { fill: '#ff3b6b', stroke: null, max: r * 3 });
    else { ctx.fillStyle = ['#e14b4b', '#f3c234', '#3d7be0', '#3ddc84', '#ff7fb0'][i % 5]; ctx.fillRect(-r / 2, -r / 4, r, r / 2); }
    ctx.restore(); }
}
// draws one shot. shot = resolved plan shot merged with the story shot; story gives cast and places
export function drawShot(ctx, W, Hh, story, shot, bg, idx) {
  const place = (story.places || {})[shot.place] || {}, cast = story.cast || {}, cam = shot.cam || 'medium';
  const who = [].concat(shot.who || []).filter((w) => cast[w]);
  const faceOf = (w) => (shot.face && typeof shot.face === 'object' ? shot.face[w] : shot.face) || 'neutral';
  const poseOf = (w, i) => { const d = shot.do && typeof shot.do === 'object' ? shot.do[w] : (i === 0 ? shot.do : null); if (d) return d; if (shot.hold && i === 0) return 'hold'; if (cam === 'face') return 'idle'; const f = faceOf(w); return FACE_POSE[f] || (idx % 3 === 0 ? 'talk' : 'idle'); };
  const side = hash(story.id + idx) > 0.5 ? 1 : -1;
  if (cam === 'sign') {
    const st = shot.signStyle || {}, bgc = st.bg || '#c8392f', ink = st.ink || '#ffffff';
    background(ctx, W, Hh, bg, place, 1.25, 0.5, 18, 0.35);
    ctx.save(); ctx.translate(W / 2, Hh / 2); ctx.rotate(-0.025 * side);
    rr(ctx, -W * 0.4, -Hh * 0.36, W * 0.8, Hh * 0.72, Hh * 0.05); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.translate(Hh * 0.015, Hh * 0.02); ctx.fill(); ctx.translate(-Hh * 0.015, -Hh * 0.02);
    rr(ctx, -W * 0.4, -Hh * 0.36, W * 0.8, Hh * 0.72, Hh * 0.05); fillStroke(ctx, bgc, Hh * 0.012);
    drawText(ctx, shot.sign || '', 0, 0, W * 0.7, Hh * 0.6, { fill: ink, stroke: ink === '#1b1b1b' || ink === INK ? null : INK, max: Hh * 0.2 });
    ctx.restore(); return;
  }
  if (cam === 'insert') {
    background(ctx, W, Hh, bg, place, 1.35, 0.6, 14, 0.25);
    const th = typeof shot.thing === 'string' ? { thing: shot.thing } : (shot.thing || {});
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = Hh * 0.04; ctx.shadowOffsetY = Hh * 0.02;
    drawThing(ctx, th.thing || th.name, th.text, W / 2, Hh * 0.45, Hh * 0.52, th); ctx.restore();
  } else {
    const F = { wide: [0.4, 0.93, 1.0, 0, 0], medium: [0.8, 1.02, 1.08, 1.5, 0], two: [0.74, 1.0, 1.08, 1.5, 0], low: [0.92, 1.04, 1.18, 2, 0], close: [1.5, 1.52, 1.35, 5, 0.05], face: [2.25, 2.05, 1.6, 8, 0.08] }[cam] || [0.8, 1.02, 1.08, 1.5, 0];
    let [uK, feetK, zoom, blur, dim] = F; const u = Hh * uK;
    background(ctx, W, Hh, bg, place, zoom, cam === 'low' ? 0.2 : 0.55, blur, dim);
    const main = (cam === 'close' || cam === 'face') ? who.slice(0, 1) : who;
    // extras behind
    const nx = (cam === 'wide' || cam === 'medium' || cam === 'two') ? Math.min(place.extras || 0, cam === 'wide' ? 6 : 3) : 0;
    const EX = ['#e14b4b', '#2fae62', '#f0a32a', '#7d5bd6', '#19b6a6', '#ff7fb0', '#9aa3ad'];
    for (let i = 0; i < nx; i++) { const sx = i % 2 ? 1 : -1, xx = W / 2 + sx * W * (0.3 + Math.floor(i / 2) * 0.13 + hash(shot.place + i) * 0.05), k = cam === 'wide' ? 0.75 : 0.62;
      ctx.save(); ctx.globalAlpha = 0.95; drawChar(ctx, { shirt: EX[(i + shot.place.length) % EX.length], pants: '#3a3f55', kind: i % 3 === 2 ? 'kid' : 'adult' }, xx, Hh * (feetK - 0.07), u * k, { face: shot.extrasFace || ['neutral', 'smile', 'bored', 'happy'][i % 4], pose: shot.extrasDo || 'idle' }); ctx.restore(); }
    const n = main.length, xs = n <= 1 ? [0.5 + (cam === 'face' || cam === 'close' ? 0 : side * 0.06)] : n === 2 ? [0.3, 0.7] : main.map((_, i) => 0.18 + (0.64 * i) / (n - 1));
    let first = null;
    const tight = cam === 'close' || cam === 'face';
    main.forEach((w, i) => { const k = KIND_SCALE[cast[w].kind || 'adult'] ?? 1, uu = tight ? u / k : u * (n > 2 ? 0.85 : 1), fy = tight ? Hh * (cam === 'face' ? 0.47 : 0.4) + 0.789 * u : Hh * feetK;
      const r = drawChar(ctx, cast[w], W * xs[i], fy, uu, { face: faceOf(w), pose: poseOf(w, i) }); if (i === 0) first = r; });
    if (shot.hold && first && cam !== 'face') { const th = typeof shot.hold === 'string' ? { thing: shot.hold } : shot.hold, [a, b] = first.hands, mid = poseOf(main[0], 0) === 'give' ? b : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      drawThing(ctx, th.thing || th.name, th.text, mid[0], mid[1] - first.u * 0.02, first.u * 0.2, th); }
  }
  for (const f of [].concat(shot.fx || [])) if (['confetti', 'money', 'hearts'].includes(f)) confetti(ctx, W, Hh, f, idx);
  if (shot.label) { ctx.save(); const y = Hh * 0.14; drawText(ctx, shot.label, W * (0.5 - side * 0.18), y, W * 0.5, Hh * 0.2, { fill: shot.labelColor || '#f3c234', stroke: INK, max: Hh * 0.13, rot: -0.04 * side, sw: 0.18 }); ctx.restore(); }
}
