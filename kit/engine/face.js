// face.js — our own Roblox-style faces, drawn in code on a canvas (no image packs).
// drawFace(ctx, size, { expr, mouth (0..1 lip-sync openness), blink (0..1), blush, tears, sweat, style })
// expr: neutral smile happy grin laugh smirk sad cry angry mad shock scared worried love cool sleep dead
//       evil determined bored cute tongue proud nervous confused
// style: 'classic' (round black eyes like the original avatar) or 'anime' (big eyes with highlights)
export const EXPRS = ['neutral', 'smile', 'happy', 'grin', 'laugh', 'smirk', 'sad', 'cry', 'angry', 'mad', 'shock', 'scared',
  'worried', 'love', 'cool', 'sleep', 'dead', 'evil', 'determined', 'bored', 'cute', 'tongue', 'proud', 'nervous', 'confused'];

const INK = '#1b1b22';

function ellipse(ctx, x, y, rx, ry, fill, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
function line(ctx, pts, w, col = INK) { w *= 0.78; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = col; ctx.stroke(); }
function arc(ctx, x, y, r, a0, a1, w, col = INK) { w *= 0.78; ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.stroke(); }
function heart(ctx, x, y, s, col) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.beginPath(); ctx.moveTo(0, 0.35); ctx.bezierCurveTo(-1, -0.3, -0.45, -1.05, 0, -0.45); ctx.bezierCurveTo(0.45, -1.05, 1, -0.3, 0, 0.35); ctx.fillStyle = col; ctx.fill(); ctx.restore(); }

// eye kinds: dot | big | happyArc | closed | x | heart | star | wide | half | angry
function eye(ctx, S, x, y, kind, side, o) {
  const s = S / 256, anime = o.style === 'anime';
  switch (kind) {
    case 'happyArc': arc(ctx, x, y + 6 * s, 15 * s, Math.PI * 1.1, Math.PI * 1.9, 9 * s); break;
    case 'closed': line(ctx, [[x - 15 * s, y + 2 * s], [x + 15 * s, y + 2 * s]], 8 * s); break;
    case 'sleep': arc(ctx, x, y - 4 * s, 14 * s, Math.PI * 0.15, Math.PI * 0.85, 8 * s); break;
    case 'x': line(ctx, [[x - 12 * s, y - 12 * s], [x + 12 * s, y + 12 * s]], 8 * s); line(ctx, [[x + 12 * s, y - 12 * s], [x - 12 * s, y + 12 * s]], 8 * s); break;
    case 'heart': heart(ctx, x, y + 6 * s, 26 * s, '#ff3b6b'); break;
    case 'wide': ellipse(ctx, x, y, 22 * s, 26 * s, '#fff'); ctx.lineWidth = 6 * s; ctx.strokeStyle = INK; ctx.stroke(); ellipse(ctx, x + side * 2 * s, y + 2 * s, 7 * s, 8 * s, INK); break;
    case 'half': ellipse(ctx, x, y + 3 * s, 12 * s, 9 * s, INK); line(ctx, [[x - 17 * s, y - 4 * s], [x + 17 * s, y - 4 * s]], 7 * s); break;
    default: {
      const big = kind === 'big' || anime;
      const rx = (big ? 15 : 11) * s, ry = (big ? 21 : 15) * s;
      const bl = o.blink ?? 0;
      if (bl > 0.6) { line(ctx, [[x - rx, y + 2 * s], [x + rx, y + 2 * s]], 7 * s); break; }
      ellipse(ctx, x, y, rx, ry * (1 - bl), INK);
      if (anime) { ellipse(ctx, x, y + ry * 0.35, rx * 0.75, ry * 0.4, o.eyeColor || '#3a6df0'); }
      ellipse(ctx, x - rx * 0.35, y - ry * 0.4, rx * 0.38, ry * 0.3 * (1 - bl), '#fff');
      if (anime) ellipse(ctx, x + rx * 0.35, y + ry * 0.3, rx * 0.18, ry * 0.14, '#fff');
    }
  }
}
function brow(ctx, S, x, y, side, tilt, lift = 0, thick = 7.5) { // tilt>0 = angry (inner end down), <0 = sad (inner end up)
  const s = S / 256, w = 17 * s, inner = x - side * w, outer = x + side * w;
  line(ctx, [[outer, y - lift * s], [inner, y + tilt * s - lift * s]], thick * s);
}
function mouth(ctx, S, kind, open, o) {
  const s = S / 256, cx = 128 * s, cy = 170 * s;
  const lip = typeof open === 'object' && open ? open : (open > 0.05 ? { open, shape: 'mid' } : null);
  if (lip && kind !== 'laugh') { // lip-sync wins over the expression's mouth while talking
    const a = lip.open, big = kind === 'shockO' || kind === 'scream' ? 1.25 : 1, smile = ['smile', 'smallSmile', 'teeth', 'smirk', 'cat', 'tongue'].includes(kind);
    if (lip.shape === 'shut' || a < 0.1) { if (smile) arc(ctx, cx, cy - 18 * s, 22 * s, Math.PI * 0.25, Math.PI * 0.75, 7 * s); else line(ctx, [[cx - 16 * s, cy], [cx + 16 * s, cy]], 7 * s); return; }
    let w, h; if (lip.shape === 'round') { w = (9 + 5 * a) * s; h = (8 + 16 * a) * s; } else if (lip.shape === 'wide') { w = (19 + 9 * a) * s; h = (5 + 20 * a) * s; } else if (lip.shape === 'teeth') { w = (17 + 6 * a) * s; h = (5 + 9 * a) * s; } else { w = (15 + 8 * a) * s; h = (5 + 15 * a) * s; }
    w *= big; h *= big; const y = cy + 3 * s + (smile ? -2 * s : 0);
    ellipse(ctx, cx, y, w, h, '#3b1214');
    if (h > 9 * s && lip.shape !== 'teeth') ellipse(ctx, cx, y + h * 0.55, w * 0.6, h * 0.36, '#e2566a');
    if (lip.shape === 'teeth' || lip.shape === 'wide') { ctx.save(); ctx.beginPath(); ctx.ellipse(cx, y, w, h, 0, 0, 7); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fillRect(cx - w, y - h, w * 2, Math.max(3 * s, h * 0.42)); ctx.restore(); }
    ctx.beginPath(); ctx.ellipse(cx, y, w, h, 0, 0, 7); ctx.lineWidth = 4.5 * s; ctx.strokeStyle = INK; ctx.stroke();
    return;
  }
  switch (kind) {
    case 'smile': arc(ctx, cx, cy - 22 * s, 30 * s, Math.PI * 0.2, Math.PI * 0.8, 8 * s); break;
    case 'smallSmile': arc(ctx, cx, cy - 14 * s, 18 * s, Math.PI * 0.25, Math.PI * 0.75, 7 * s); break;
    case 'frown': arc(ctx, cx, cy + 22 * s, 24 * s, Math.PI * 1.22, Math.PI * 1.78, 8 * s); break;
    case 'flat': line(ctx, [[cx - 18 * s, cy], [cx + 18 * s, cy]], 7.5 * s); break;
    case 'smirk': ctx.beginPath(); ctx.moveTo(cx - 20 * s, cy + 2 * s); ctx.quadraticCurveTo(cx + 6 * s, cy + 10 * s, cx + 24 * s, cy - 10 * s); ctx.lineWidth = 7.5 * s; ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.stroke(); break;
    case 'wavy': line(ctx, [[cx - 22 * s, cy], [cx - 11 * s, cy - 6 * s], [cx, cy], [cx + 11 * s, cy - 6 * s], [cx + 22 * s, cy]], 7 * s); break;
    case 'teeth': { ctx.beginPath(); ctx.moveTo(cx - 34 * s, cy - 10 * s); ctx.quadraticCurveTo(cx, cy + 34 * s, cx + 34 * s, cy - 10 * s); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 6 * s; ctx.strokeStyle = INK; ctx.stroke(); line(ctx, [[cx - 30 * s, cy - 2 * s], [cx + 30 * s, cy - 2 * s]], 3.5 * s); break; }
    case 'laugh': { ctx.beginPath(); ctx.moveTo(cx - 32 * s, cy - 12 * s); ctx.quadraticCurveTo(cx, cy + (40 + 8 * open) * s, cx + 32 * s, cy - 12 * s); ctx.closePath(); ctx.fillStyle = '#3b1214'; ctx.fill(); ellipse(ctx, cx, cy + 12 * s, 16 * s, 9 * s, '#e2566a'); ctx.beginPath(); ctx.rect(cx - 26 * s, cy - 12 * s, 52 * s, 8 * s); ctx.fillStyle = '#fff'; ctx.fill(); break; }
    case 'shockO': ellipse(ctx, cx, cy + 6 * s, (14 + 4 * open) * s, (20 + 6 * open) * s, '#3b1214'); break;
    case 'scream': ellipse(ctx, cx, cy + 10 * s, 26 * s, 34 * s, '#3b1214'); ellipse(ctx, cx, cy + 28 * s, 15 * s, 12 * s, '#e2566a'); ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy + 10 * s, 26 * s, 34 * s, 0, 0, 7); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fillRect(cx - 26 * s, cy - 24 * s, 52 * s, 9 * s); ctx.restore(); ctx.beginPath(); ctx.ellipse(cx, cy + 10 * s, 26 * s, 34 * s, 0, 0, 7); ctx.lineWidth = 5 * s; ctx.strokeStyle = INK; ctx.stroke(); break;
    case 'gasp': ellipse(ctx, cx, cy + 8 * s, 20 * s, 28 * s, '#3b1214'); ellipse(ctx, cx, cy + 22 * s, 11 * s, 8 * s, '#e2566a'); ctx.beginPath(); ctx.ellipse(cx, cy + 8 * s, 20 * s, 28 * s, 0, 0, 7); ctx.lineWidth = 5 * s; ctx.strokeStyle = INK; ctx.stroke(); break;
    case 'tongue': arc(ctx, cx, cy - 18 * s, 26 * s, Math.PI * 0.2, Math.PI * 0.8, 8 * s); ellipse(ctx, cx + 6 * s, cy + 12 * s, 11 * s, 13 * s, '#e2566a'); break;
    case 'grit': { ctx.beginPath(); ctx.moveTo(cx - 30 * s, cy + 8 * s); ctx.quadraticCurveTo(cx, cy - 16 * s, cx + 30 * s, cy + 8 * s); ctx.lineTo(cx + 26 * s, cy + 18 * s); ctx.quadraticCurveTo(cx, cy - 2 * s, cx - 26 * s, cy + 18 * s); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 5 * s; ctx.strokeStyle = INK; ctx.stroke(); for (const dx of [-12, 0, 12]) line(ctx, [[cx + dx * s, cy - 2 * s], [cx + dx * s, cy + 12 * s]], 3 * s); break; }
    case 'cat': line(ctx, [[cx - 20 * s, cy - 4 * s], [cx - 10 * s, cy + 4 * s], [cx, cy - 4 * s], [cx + 10 * s, cy + 4 * s], [cx + 20 * s, cy - 4 * s]], 7 * s); break;
    default: arc(ctx, cx, cy - 20 * s, 26 * s, Math.PI * 0.25, Math.PI * 0.75, 7.5 * s);
  }
}
// expression -> parts
const MAP = {
  neutral: { eye: 'dot', brow: 0, mouth: 'smallSmile' },
  smile: { eye: 'dot', brow: 0, mouth: 'smile' },
  happy: { eye: 'happyArc', brow: -2, mouth: 'smile', blush: 1 },
  grin: { eye: 'dot', brow: -2, mouth: 'teeth' },
  laugh: { eye: 'closedHappy', brow: -4, mouth: 'laugh', blush: 1 },
  smirk: { eye: 'half', brow: 4, browL: -6, mouth: 'smirk' },
  sad: { eye: 'dot', brow: -12, mouth: 'frown' },
  cry: { eye: 'closed', brow: -14, mouth: 'wavy', tears: 1 },
  angry: { eye: 'dot', brow: 14, mouth: 'frown' },
  mad: { eye: 'dot', brow: 20, mouth: 'grit', red: 1 },
  shock: { eye: 'wide', brow: -6, lift: 10, mouth: 'shockO' },
  scared: { eye: 'wide', brow: -14, lift: 6, mouth: 'wavy', sweat: 1 },
  worried: { eye: 'dot', brow: -12, mouth: 'wavy', sweat: 1 },
  love: { eye: 'heart', brow: -2, mouth: 'smile', blush: 1 },
  cool: { eye: 'shades', brow: 0, mouth: 'smirk' },
  sleep: { eye: 'sleep', brow: 0, mouth: 'flat' },
  dead: { eye: 'x', brow: 0, mouth: 'flat' },
  evil: { eye: 'half', brow: 18, mouth: 'teeth' },
  determined: { eye: 'dot', brow: 10, mouth: 'flat' },
  bored: { eye: 'half', brow: 0, mouth: 'flat' },
  cute: { eye: 'big', brow: -3, mouth: 'cat', blush: 1 },
  tongue: { eye: 'happyArc', brow: 0, mouth: 'tongue' },
  proud: { eye: 'happyArc', brow: 6, mouth: 'smirk' },
  nervous: { eye: 'dot', brow: -10, mouth: 'teeth', sweat: 1 },
  confused: { eye: 'dot', brow: 8, browL: -10, mouth: 'wavy' },
  yell: { eye: 'wide', brow: -16, lift: 12, mouth: 'scream', sweat: 1, tears: 1 },
  shook: { eye: 'wide', brow: -12, lift: 10, mouth: 'gasp', sweat: 1 },
  thrilled: { eye: 'happyArc', brow: -6, mouth: 'laugh', blush: 1 },
};
export function drawFace(ctx, S, o = {}) {
  ctx.clearRect(0, 0, S, S);
  const m = MAP[o.expr] || MAP.neutral, s = S / 256;
  const ey = 112 * s, ex = 40 * s;
  if (m.red || o.red) { const g = ctx.createRadialGradient(128 * s, 120 * s, 10 * s, 128 * s, 120 * s, 140 * s); g.addColorStop(0, 'rgba(230,40,40,0.55)'); g.addColorStop(1, 'rgba(230,40,40,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S); }
  if (m.blush || o.blush) { ellipse(ctx, 128 * s - 66 * s, 146 * s, 18 * s, 9 * s, 'rgba(255,105,130,0.55)'); ellipse(ctx, 128 * s + 66 * s, 146 * s, 18 * s, 9 * s, 'rgba(255,105,130,0.55)'); }
  // personalities: each character keeps its own face style on top of the expression
  const P = o.persona, eyeK = m.eye === 'dot' ? ({ smug: 'half', sweet: 'big', cool: 'half' }[P] || 'dot') : m.eye, browT = { grumpy: 12, cool: 11, smug: 9 }[P] || 7.5, browDy = { grumpy: 8, smug: -2 }[P] || 0;
  if (o.freckles || P === 'goofy') for (const sd of [-1, 1]) for (const [dx, dy] of [[52, 132], [64, 140], [58, 150], [72, 133]]) ellipse(ctx, 128 * s + sd * dx * s, dy * s, 3.2 * s, 3.2 * s, 'rgba(150,80,40,0.55)');
  for (const side of [-1, 1]) {
    const x = 128 * s + side * ex;
    if (m.eye === 'shades') continue;
    if (m.eye === 'closedHappy') { arc(ctx, x, ey + 10 * s, 14 * s, Math.PI * 1.1, Math.PI * 1.9, 9 * s); continue; }
    eye(ctx, S, x, ey, P === 'goofy' && side > 0 && eyeK === 'dot' ? 'big' : eyeK, side, o);
    if ((P === 'sweet' || P === 'goth') && !['closed', 'closedHappy', 'sleep', 'x', 'heart', 'happyArc'].includes(m.eye)) for (let k = 0; k < 3; k++) line(ctx, [[x + side * (8 + k * 6) * s, ey - 16 * s + k * 3 * s], [x + side * (14 + k * 8) * s, ey - 26 * s + k * 5 * s]], 4 * s); // lashes
    if (P === 'goth') line(ctx, [[x + side * 14 * s, ey - 2 * s], [x + side * 28 * s, ey - 12 * s]], 5 * s);
  }
  if (m.eye === 'shades') { ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(56 * s, 96 * s, 64 * s, 30 * s, 8 * s); ctx.roundRect(136 * s, 96 * s, 64 * s, 30 * s, 8 * s); ctx.fill(); line(ctx, [[118 * s, 104 * s], [138 * s, 104 * s]], 6 * s); ellipse(ctx, 76 * s, 104 * s, 9 * s, 4 * s, 'rgba(255,255,255,0.7)'); ellipse(ctx, 156 * s, 104 * s, 9 * s, 4 * s, 'rgba(255,255,255,0.7)'); }
  if (!['closedHappy', 'shades', 'sleep', 'x', 'heart'].includes(m.eye)) for (const side of [-1, 1]) brow(ctx, S, 128 * s + side * ex, ey - 34 * s + browDy * s, side, (side < 0 && m.browL !== undefined ? m.browL : m.brow) + (P === 'smug' && side > 0 ? -8 : 0), m.lift || 0, browT);
  if (o.animal) { // muzzle + nose + whiskers under the eyes
    ellipse(ctx, 128 * s, 168 * s, 52 * s, 36 * s, 'rgba(255,240,215,0.95)');
    ctx.fillStyle = '#3b2216'; ctx.beginPath(); ctx.moveTo(110 * s, 140 * s); ctx.lineTo(146 * s, 140 * s); ctx.lineTo(128 * s, 160 * s); ctx.closePath(); ctx.fill();
    for (const sd of [-1, 1]) for (const k of [-1, 0, 1]) line(ctx, [[128 * s + sd * 50 * s, 166 * s + k * 9 * s], [128 * s + sd * 100 * s, 160 * s + k * 16 * s]], 4 * s, '#3b2216');
  }
  if (o.beard) { // a drawn beard: cheeks down to the chin, with an open gap around the mouth
    ctx.save(); ctx.fillStyle = o.beard; ctx.globalAlpha = 0.92; ctx.beginPath();
    ctx.moveTo(52 * s, 140 * s); ctx.quadraticCurveTo(50 * s, 236 * s, 128 * s, 246 * s); ctx.quadraticCurveTo(206 * s, 236 * s, 204 * s, 140 * s);
    ctx.lineTo(186 * s, 142 * s); ctx.quadraticCurveTo(184 * s, 200 * s, 128 * s, 206 * s); ctx.quadraticCurveTo(72 * s, 200 * s, 70 * s, 142 * s); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(128 * s, 154 * s, 36 * s, 9 * s, 0, Math.PI, 0); ctx.fill(); // moustache
    ctx.restore(); }
  mouth(ctx, S, m.mouth, o.mouth || 0, o);
  if (m.tears || o.tears) for (const side of [-1, 1]) { const x = 128 * s + side * 46 * s; ctx.fillStyle = 'rgba(90,170,255,0.9)'; ctx.fillRect(x - 6 * s, ey + 12 * s, 12 * s, 90 * s); }
  if (m.sweat || o.sweat) { ctx.fillStyle = '#7cc8ff'; ctx.beginPath(); const x = 200 * s, y = 70 * s; ctx.moveTo(x, y - 18 * s); ctx.quadraticCurveTo(x + 14 * s, y + 6 * s, x, y + 10 * s); ctx.quadraticCurveTo(x - 14 * s, y + 6 * s, x, y - 18 * s); ctx.fill(); }
}
