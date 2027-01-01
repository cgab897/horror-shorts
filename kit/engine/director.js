// director.js — turns story.json + words.json into frames. window.seek(t) draws time t exactly (no state between frames).
import * as THREE from 'three';
import { makeChar, applyPose } from './char.js';
import { poseAt, GESTURE } from './anim.js';
import { buildPlace, makeThing } from './world.js';

const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const clean = (w) => String(w).toLowerCase().replace(/[^a-z0-9$%']/g, '');
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

export async function start({ story, words, env, W, H, root = '' }) {
  await document.fonts.load('100px "Lilita One"');
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  document.getElementById('stage').appendChild(renderer.domElement);
  const cap = document.createElement('canvas'); cap.width = W; cap.height = H; cap.id = 'cap'; document.getElementById('stage').appendChild(cap);
  const cg = cap.getContext('2d');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, W / H, 0.1, 3000); scene.add(camera);

  // ---------- light ----------
  const hemi = new THREE.HemisphereLight('#dff0ff', '#6b8a4a', 1.15); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4e0', 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 140 }); scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#cfe0ff', 0.55); scene.add(fill, fill.target);
  const indoorLamp = new THREE.PointLight('#ffe6c0', 0, 40, 1.4); scene.add(indoorLamp);

  // ---------- places ----------
  const placeSpecs = story.places || { here: { kind: 'suburb' } };
  const places = {}; let pi = 0;
  for (const [name, spec] of Object.entries(placeSpecs)) { const p = buildPlace(spec, pi); p.origin = new THREE.Vector3(pi * 3000, 0, 0); p.group.position.copy(p.origin); p.group.visible = false; scene.add(p.group); places[name] = p; pi++; }
  const firstPlace = Object.keys(places)[0];
  const EXTRA_LOOKS = [['#e14b4b', '#2b3550', 'short', '#3b2416'], ['#2fae62', '#4a4f5c', 'bob', '#c98a4b'], ['#f0a32a', '#28324a', 'spiky', '#1b1b1b'], ['#7d5bd6', '#2b2f3c', 'long', '#5a3418'], ['#19b6a6', '#3a3f55', 'curly', '#2b1a12'], ['#f4f4f4', '#2f62c7', 'short', '#e8c070'], ['#ff7fb0', '#1c1c22', 'pigtails', '#1a1a1e'], ['#c8392f', '#22242c', 'mohawk', '#2a1e1a']];
  const SKINL = ['light', 'fair', 'tan', 'brown', 'dark'];
  for (const [name, spec] of Object.entries(placeSpecs)) { const P = places[name]; P.extras = []; const n = spec.extras ?? (P.indoor ? 0 : 6);
    for (let i = 0; i < n; i++) { const L = EXTRA_LOOKS[(i + name.length) % EXTRA_LOOKS.length], c = makeChar({ kind: i % 3 === 0 ? 'kid' : 'adult', skin: SKINL[(i * 3 + name.length) % 5], shirt: L[0], pants: L[1], hair: L[2], hairColor: L[3], top: ['hoodie', 'stripes', 'jacket', '', 'overalls'][i % 5] });
      const side = i % 2 ? 1 : -1, x = side * (5 + (i >> 1) * 3.2 + hash(name + i) * 1.5), z = P.indoor ? -3.5 : -4 - hash('z' + name + i) * 9; c.root.position.set(x, 0, z); c.root.rotation.y = -side * 0.4 + (hash('r' + i) - 0.5) * 0.6; c.setFace({ expr: ['smile', 'neutral', 'happy', 'bored'][i % 4] }); P.group.add(c.root); P.extras.push({ c, seed: hash(name + 'e' + i) * 10, act: ['idle', 'talk', 'idle', 'look', 'idle', 'wave'][i % 6] }); } }

  // ---------- cast ----------
  const cast = story.cast || {};
  const models = {}; // key name|look
  function model(name, look) { const k = name + '|' + (look || name); if (!models[k]) { const spec = cast[look || name] || cast[name] || {}; const c = makeChar(spec); c.root.visible = false; scene.add(c.root); models[k] = c; } return models[k]; }
  for (const n of Object.keys(cast)) model(n);

  // ---------- timeline ----------
  const WL = words.words; // [{w,t,e,line}]
  const DUR = (WL.length ? (WL[WL.length - 1].e + 0.65) : (words.duration || 3)) + 0.55; // hold >= 1.2 s after the last word
  const shots = []; const lines = story.lines || [];
  lines.forEach((L, li) => {
    const lw = WL.filter((w) => w.line === li); const ls = lw.length ? lw[0].t : (words.lines?.[li]?.t ?? 0);
    let cursor = 0;
    (L.shots && L.shots.length ? L.shots : [{}]).forEach((S, si) => {
      let t = ls;
      if (si > 0 || S.on !== undefined) {
        if (typeof S.on === 'number') { const w = lw[Math.min(S.on, lw.length - 1)]; if (w) { t = w.t; cursor = lw.indexOf(w); } }
        else if (S.on) { const want = clean(S.on); let k = lw.findIndex((w, i) => i >= cursor && clean(w.w) === want); if (k < 0) k = lw.findIndex((w) => clean(w.w).startsWith(want)); if (k < 0) console.warn(`line ${li + 1}: word "${S.on}" not found`); else { t = lw[k].t; cursor = k; } }
        else if (si > 0) { const k = Math.min(lw.length - 1, Math.round(lw.length * si / L.shots.length)); if (lw[k]) t = lw[k].t; }
      }
      if (S.wait !== undefined && shots.length) t = shots[shots.length - 1].start + 0.06 + S.wait;
      shots.push({ ...S, line: li, idx: shots.length, start: Math.max(0, t - 0.06), place: S.place || L.place, mood: S.mood || L.mood });
    });
  });
  shots.sort((a, b) => a.start - b.start); shots[0].start = 0;
  let lastPlace = firstPlace, lastWho = null;
  shots.forEach((s, i) => { s.end = i + 1 < shots.length ? shots[i + 1].start : DUR; s.idx = i; s.place = s.place || lastPlace; lastPlace = s.place; if (!s.who) s.who = lastWho || [Object.keys(cast)[0]]; if (typeof s.who === 'string') s.who = [s.who]; lastWho = s.who; if (!places[s.place]) { console.warn('unknown place', s.place); s.place = firstPlace; } });
  const keySet = new Set((story.keys || []).map(clean)); shots.forEach((s) => { if (typeof s.on === 'string') keySet.add(clean(s.on)); });

  // trait changes, in time order: [{t, name, set, poof}]
  const changes = []; for (const s of shots) if (s.set) for (const [n, v0] of Object.entries(s.set)) { const fromV = {}, v = {}; for (const [k, x] of Object.entries(v0)) { if (Array.isArray(x)) { fromV[k] = x[0]; v[k] = x[1]; } else v[k] = x; }
    if (Object.keys(fromV).length) changes.push({ t: s.start - 0.002, name: n, v: fromV, over: 0.01, instant: true }); const pf = !!(s.fx?.includes?.('poof') || s.poof); changes.push({ t: s.start + (pf ? 0.33 : s.instant ? -0.001 : 0.05) + (s.after || 0), name: n, v, over: s.over || 0.5, instant: !!(pf || s.instant), curve: s.ease }); }
  const BASE = { neck: 0, head: 1, belly: 1, size: 1, float: 0, shoes: 1 };
  function traitsAt(name, t) {
    const st = { ...BASE, ...(cast[name]?.traits || {}) }; let look = null, red = false, glow = 0, face = null;
    for (const c of changes) { if (c.name !== name || c.t > t) continue; const u0 = Math.min(1, Math.max(0, (t - c.t) / c.over)), k = c.instant ? 1 : c.curve === 'in' ? u0 * u0 * u0 : ease(u0);
      for (const [key, val] of Object.entries(c.v)) { if (key in BASE) st[key] = st[key] + (val - st[key]) * k; else if (key === 'look') look = val; else if (key === 'red') red = !!val; else if (key === 'glow') glow = val ? 1 : 0; else if (key === 'face') face = val; } }
    return { st, look, red, glow, face };
  }

  // ---------- things ----------
  const thingCache = new Map();
  function thing(spec, key) { const o = typeof spec === 'string' ? { thing: spec } : spec; const k = key + JSON.stringify(o); if (!thingCache.has(k)) { const g = makeThing(o.thing || o.name, o); g.visible = false; scene.add(g); thingCache.set(k, { g, o }); } return thingCache.get(k); }
  // pre-build everything once (so seek() is cheap)
  for (const s of shots) { if (s.catch) thing({ thing: 'ball', color: s.ballColor || '#e8462f' }, 'catch' + s.idx); for (const h of [].concat(s.has || [])) thing(h, 'has' + s.idx); if (s.thing) thing(s.thing, 'ins' + s.idx); if (s.hold) thing(s.hold, 'hold' + s.idx); if (s.sign) thing({ thing: 'sign', text: s.sign, ...(s.signStyle || {}) }, 'sign' + s.idx); }
  // persistent things per place: story.props = [{place, thing, at:[x,z], text}]
  const placeProps = (story.props || []).map((p, i) => { const t = thing(p, 'pp' + i); return { ...p, t }; });

  // ---------- crowd (shot.crowd = number of people, rows behind the cast) ----------
  const crowdPool = []; const maxCrowd = Math.max(0, ...shots.map((s) => s.crowd || 0));
  for (let i = 0; i < maxCrowd; i++) { const L = EXTRA_LOOKS[i % EXTRA_LOOKS.length], c = makeChar({ kind: i % 4 === 0 ? 'kid' : 'adult', skin: SKINL[(i * 7) % 5], shirt: L[0], pants: L[1], hair: ['short', 'spiky', 'long', 'bob', 'curly', 'bun', 'pigtails'][i % 7], hairColor: L[3], top: ['hoodie', 'stripes', 'jacket', '', 'overalls', 'dress'][i % 6] }); c.root.visible = false; scene.add(c.root); crowdPool.push({ c, seed: hash('crowd' + i) * 10 }); }
  // ---------- FX (pure functions of time) ----------
  const fxRoot = new THREE.Group(); scene.add(fxRoot);
  const tether = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), new THREE.MeshStandardMaterial({ color: '#c9a36a', roughness: 0.8 })); tether.castShadow = true; scene.add(tether);
  const puffGeo = new THREE.SphereGeometry(1, 14, 10), puffMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, emissive: '#ffffff', emissiveIntensity: 0.35 });
  const puffs = Array.from({ length: 22 }, () => { const m = new THREE.Mesh(puffGeo, puffMat.clone()); fxRoot.add(m); return m; });
  const bitGeo = new THREE.PlaneGeometry(0.5, 0.3), bits = Array.from({ length: 140 }, (_, i) => { const m = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide })); fxRoot.add(m); return m; });
  const rainGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.4, 4), rain = Array.from({ length: 220 }, () => { const m = new THREE.Mesh(rainGeo, new THREE.MeshBasicMaterial({ color: '#bcd7ff', transparent: true, opacity: 0.55 })); fxRoot.add(m); return m; });

  const seqChange = (s, te) => { if (!s.faceSeq) return null; let c = null; for (const [ft, fe] of s.faceSeq) if (ft > 0 && te >= ft - 0.05) c = { ft, fe, dt: te - ft }; return c; }; // a face change mid-shot reads as a reaction
  // ---------- staging ----------
  function lanes(n) { return { 1: [0], 2: [-1.7, 1.7], 3: [-3.2, 0, 3.2], 4: [-4.8, -1.6, 1.6, 4.8], 5: [-6.2, -3.1, 0, 3.1, 6.2] }[Math.min(n, 5)] || [0]; }
  function stage(s, t) {
    const te = t - s.start, P = places[s.place], O = P.origin, who = s.who.slice(0, 6), out = [];
    const L = lanes(who.length), two = s.cam === 'two' || s.cam === 'ots';
    who.forEach((name, i) => {
      const tr = traitsAt(name, t), C = model(name, tr.look); const wide = Math.max(1, tr.st.size);
      let x = L[i] * (who.length > 1 ? Math.max(1, ...who.map((n) => traitsAt(n, t).st.size)) : 1), z = 0, ry = 0;
      if (who.length === 2) { x = x * 0.78; z = i === 0 ? 0.55 : -0.55; ry = (i === 0 ? 1 : -1) * (two ? 0.55 : 0.32); }
      if (who.length >= 3) ry = -L[i] * 0.06;
      if (s.cam === 'ots' && i === 1) { x = 1.4; z = 2.2; ry = Math.PI - 0.5; }
      if (s.cam === 'ots' && i === 0) { x = -0.6; z = -1.4; ry = 0.35; }
      const holdTall = s.hold && (() => { const th = thingFor(s, 'hold'); return th && th.g.userData.h * (th.o.scale || 1) > 2.2; })();
      let act = i === 0 ? (s.do || (s.hold ? (holdTall ? 'holdside' : 'hold') : s.talk ? 'talk' : 'idle')) : (s.acts?.[name] || 'idle');
      if (act === 'idle' && s.gesture !== false && story.gestures !== false && !(tr.st.float > 0.3) && !['insert', 'sign', 'aerial', 'top', 'face'].includes(s.cam)) { // acting: no "do" -> a gesture that fits the face
        let fe = typeof s.face === 'object' && s.face ? s.face[name] : (i === 0 || !s.faces ? s.face : s.faces[name]); if (i === 0 && s.faceSeq) for (const [ft, f2] of s.faceSeq) if (te >= ft) fe = f2;
        let g = GESTURE[fe || tr.face]; if (who.length > 1 && ({ openarms: 1, handsup: 1, headhold: 1, fistpump: 1 })[g]) g = { openarms: 'clap', handsup: 'wring', headhold: 'wring', fistpump: 'fists' }[g]; if (g) act = g; else if (i === 0 && (lines[s.line]?.speaker || narrator) === name && s.cam !== 'face') act = 'talk'; }
      const seed = hash(name) * 10, { pose, dx } = poseAt(act === 'idle' && tr.st.float > 0.3 ? 'float' : act, te, seed, { side: s.toward, dir: x <= 0 ? 1 : -1, period: s.period || 1.1, offset: s.catch && name === s.catch[1] ? (s.period || 1.1) : 0, mirror: who.length > 1 && x < -0.2 && !['hold', 'holdside', 'catch'].includes(act) }); if (act !== 'float' && act !== 'idle' && tr.st.float > 0.3) pose.lift = Math.min(0, pose.lift || 0); if (tr.st.float > 0.6 && act !== 'lie' && act !== 'sit') { const kk = Math.sin(te * 3.1 + seed); pose.legL = [(pose.legL?.[0] || 0) + kk * 12]; pose.legR = [(pose.legR?.[0] || 0) - kk * 12]; } // floating legs dangle and kick // no hopping in the air, but sitting stays seated
      if (act === 'walk' || act === 'run') { const dist = act === 'run' ? 7 : 3.4, d = Math.min(te * (act === 'run' ? 7 : 3.4), dist); z = z - dist + d; }
      if (s.from && i === 0) { const k = ease(te / 0.8); x = x + (s.from === 'left' ? -6 : 6) * (1 - k); ry = (s.from === 'left' ? 1 : -1) * 1.2 * (1 - k); }
      if (i === 0) { const ch = seqChange(s, te); if (ch && ch.dt >= 0 && ch.dt < 0.45) { const k = 1 - ease(ch.dt / 0.45); pose.head = [(pose.head?.[0] || 0) - 14 * k, pose.head?.[1] || 0, pose.head?.[2] || 0]; pose.torso = [(pose.torso?.[0] || 0) - 5 * k, pose.torso?.[1] || 0, pose.torso?.[2] || 0]; } }
      C.setTraits(tr.st); applyPose(C, pose);
      if (i === 0 && s.at) { x = s.at[0]; z = s.at[1]; }
      if (s.pos?.[name]) { x = s.pos[name][0]; z = s.pos[name][1]; }
      if (s.turn?.[name] !== undefined) ry = s.turn[name] * Math.PI / 180;
      const lie = act === 'lie', fl = tr.st.float || 0; C.root.position.set(O.x + x, O.y + fl + (fl > 0.05 && !lie ? Math.sin(t * 1.7 + seed) * 0.18 : 0) + (lie ? 0.55 * C.scaleK : 0), O.z + z); C.root.rotation.order = 'YXZ'; C.root.rotation.set(lie ? -Math.PI / 2 : 0, ry, 0); C.root.visible = true;
      out.push({ name, C, tr, act, x, z });
    });
    return out;
  }

  // ---------- camera ----------
  const tmpV = new THREE.Vector3();
  function frameCam(s, staged, t) {
    const te = t - s.start, P = places[s.place], O = P.origin, main = staged[0];
    const cam = s.cam || 'medium', side = (s.idx % 2 ? 1 : -1);
    const changing = !!s.set && main && s.set[main.name];
    const liveHead = () => { if (!main) return 4; main.C.P.head.updateWorldMatrix(true, false); const v = new THREE.Vector3(); main.C.P.head.getWorldPosition(v); return v.y - O.y; };
    let target, frameH, camY, camX = 0, fov = 30, dist, tilt = 0;
    const mx = main ? main.C.root.position.x : O.x, mz = main ? main.C.root.position.z : O.z;
    const s0 = main ? traitsAt(main.name, s.start + 0.07).st : null, s1 = main ? traitsAt(main.name, s.end - 0.001).st : null;
    const fol = ease((te - 0.75) / 0.5), fsz = main ? (s1.size < s0.size ? s0.size + (s1.size - s0.size) * fol : Math.max(s0.size, s1.size)) : 1, fneck = main ? Math.max(s0.neck, s1.neck) : 0;
    const SITL = { sit: -1.1, sleep: -1.1 }, poseDrop = (c) => (SITL[c.act] || 0) * c.C.scaleK; // sitting lowers the head: frame where it really is
    const scl = main ? main.C.scaleK * fsz : 1, headY = main ? poseDrop(main) + (2 + 2 + 0.04 + fneck + 0.62) * main.C.scaleK * fsz + (s.still ? s0.float : s1.float < s0.float - 0.5 ? s1.float : Math.max(s0.float, s1.float)) : 4;
    switch (cam) {
      case 'face': target = new THREE.Vector3(mx, liveHead() + 0.15 * scl, mz); frameH = 2.9 * Math.max(scl, 0.6); camY = target.y - 0.15; break;
      case 'close': target = new THREE.Vector3(mx, (changing ? headY : liveHead()) - 0.55 * scl, mz); frameH = 3.6 * Math.max(scl, 0.55); camY = target.y + 0.1; break;
      case 'medium': target = new THREE.Vector3(mx, headY - 1.5 * scl, mz); frameH = 6.2 * Math.max(scl, 0.6); camY = target.y + 0.5; break;
      case 'two': case 'group': { // waist-up on everyone: from the tallest hair line down to the waists, wide enough for all of them
        const xs = staged.map((c) => c.C.root.position.x), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const tops = staged.map((c) => c.C.root.position.y - O.y + c.C.headY() + 1.05 * c.C.scaleK * c.tr.st.size), waists = staged.map((c) => c.C.root.position.y - O.y + 2.2 * c.C.scaleK * c.tr.st.size);
        const top = Math.max(...tops), bot = Math.min(...waists), span = Math.max(...xs) - Math.min(...xs) + 2.1;
        frameH = Math.max((top - bot) / 0.82, span * H / W * 0.95); target = new THREE.Vector3(cx, top - frameH * 0.45, O.z); camY = target.y + 0.4; break; }
      case 'ots': { const sp = staged[0], li = staged[1]; target = new THREE.Vector3(sp.C.root.position.x, sp.C.headY() - 0.6, sp.C.root.position.z); frameH = 4.6; camX = (li ? li.C.root.position.x : mx) + 0.9 - target.x; camY = target.y + 0.4; break; }
      case 'low': target = new THREE.Vector3(mx, headY - 1.0 * scl, mz); frameH = 6.2 * scl; camY = 0.6; fov = 40; break;
      case 'top': target = new THREE.Vector3(mx, 0.5, mz); frameH = 8; camY = 16; break;
      case 'aerial': target = new THREE.Vector3(O.x, 0, O.z - 34); frameH = 60; camY = 30; fov = 45; break;
      case 'wide': { const xs = staged.map((c) => c.C.root.position.x); const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : mx; target = new THREE.Vector3(cx, Math.max(4, headY * 0.5), mz - 1); } { const big = headY > 9; frameH = Math.max(s.zoom ? 14 / s.zoom : 15, headY * (big ? 1.7 : 1.25)); camY = big ? 2.5 : target.y + 2.5; } fov = 40; break;
      case 'insert': case 'sign': { const th = cam === 'sign' ? thingFor(s, 'sign') : thingFor(s, 'ins'); if (th) { const sc = th.g.scale.x, h = th.g.userData.h * sc, w = (th.g.userData.w || 1) * sc, cyy = (th.g.userData.cy ?? h / 2) * (cam === 'sign' ? 1 : sc); const ctr = th.g.position.clone(); ctr.y += cam === 'sign' ? h - (th.o.h || 2.4) / 2 - 0.1 : cyy; target = ctr; frameH = cam === 'sign' ? Math.max(3.2, (th.o.w || 4.5) * 1.25 * H / W) : Math.max(1.8, h * 1.5, w * 1.35 * H / W); camY = ctr.y + 0.2; } else { target = new THREE.Vector3(mx, headY, mz); frameH = 3; camY = headY; } break; }
      default: target = new THREE.Vector3(mx, headY - 1.5, mz); frameH = 6; camY = target.y + 0.5;
    }
    if (s.track && main && !['insert', 'sign', 'aerial', 'top'].includes(cam)) { const dy = (liveHead() - headY) * (typeof s.track === 'number' ? s.track : 1); target.y += dy; camY += dy; } // follow the moving head
    if (s.frame) frameH *= s.frame; // manual tighten/loosen
    // headroom: every head (with hair) inside the frame with a margin, unless the shot is meant to lose them (still)
    const f0 = typeof s.face === 'string' ? s.face : s.faceSeq ? s.faceSeq[0][1] : null;
    const punch = (s.fx || []).includes('zoom') || (s.punch !== false && ['close', 'face'].includes(cam) && ['shock', 'scared', 'mad', 'angry'].includes(f0)); // reactions punch in
    const prevS = shots[s.idx - 1], newPlace = prevS && prevS.place !== s.place, reveal = ['wide', 'aerial', 'low'].includes(cam) && (newPlace || !prevS);
    const zoomK = punch ? 0.88 : 1;
    const landing = main && s1.float < s0.float - 0.5;
    if (!s.still && !landing && ['face', 'close', 'medium', 'two', 'group', 'wide', 'ots', 'low'].includes(cam) && staged.length) {
      const tops = staged.filter((c) => cam === 'wide' || cam === 'two' || cam === 'group' || c === main).filter((c) => c.act !== 'lie').map((c) => c.C.root.position.y - O.y + poseDrop(c) + c.C.topY() + 0.12 * c.C.scaleK * c.tr.st.size);
      if (tops.length) { const top = Math.max(...tops), lim = target.y + frameH * zoomK * 0.91 * (cam === 'face' ? 0.47 : 0.44); if (top > lim) { target.y += top - lim; camY += top - lim; } } }
    const push = 1 - Math.min(s.push || (reveal ? 0.16 : 0.09), te * (s.push ? s.push / 1.5 : reveal ? 0.06 : 0.035)) * (s.still ? 0 : 1); // slow push-in on every shot, stronger on a reveal
    dist = (frameH * push * (W > H ? 1.12 : 1) / 2) / Math.tan(fov * Math.PI / 360);
    const drift = (s.still ? 0 : 1) * side * Math.min(te, 3) * 0.06;
    let cx = target.x + camX + (punch ? 0 : drift + (cam === 'close' || cam === 'face' ? side * 0.35 * scl : 0)); // punch-ins stay centred on the face
    let cz = target.z + dist; let cy = camY;
    if (newPlace && s.whip !== false && !s.still && te < 0.2) cx += side * (1 - ease(te / 0.2)) * frameH * 0.55; // whip-pan into a new place
    if (s.orbit) { const a = s.orbit * Math.PI / 180, ox = cx - target.x, oz = cz - target.z; cx = target.x + ox * Math.cos(a) + oz * Math.sin(a); cz = target.z - ox * Math.sin(a) + oz * Math.cos(a); }
    if (cam === 'top') { cz = target.z + 3; cy = target.y + dist; }
    if (cam === 'aerial' && s.at && main) { const f = s.frame || 1; main.C.root.updateMatrixWorld(true); const bc = new THREE.Box3().setFromObject(main.C.root).getCenter(new THREE.Vector3()); const mx = bc.x, mz = bc.z; target.set(mx, main.C.root.position.y, mz); cz = mz + 60 * f * 0.55 - Math.min(te, 3) * 0.6; cy = target.y + 30 * f * 0.55 - Math.min(te, 3) * 0.4; cx = mx + drift * 2; }
    else if (cam === 'aerial') { cz = O.z + 26 - Math.min(te, 3) * 1.2; cy = 30 - Math.min(te, 3) * 0.8; cx = O.x + drift * 4; }
    if (cam === 'low') { cy = O.y + 0.7; }
    // punch-in at the start ("zoom" fx) and camera shake
    let shake = 0; if ((s.fx || []).includes('shake')) shake = Math.max(0, 1 - te / 0.6) * 0.25;
    const chP = seqChange(s, te), pun2 = chP && chP.dt >= 0 && ['shock', 'scared', 'mad', 'angry'].includes(chP.fe) ? 0.08 * ease(chP.dt / 0.14) : 0; camera.fov = fov * (punch ? 1 - 0.12 * ease(te / 0.16) : 1) * (1 - pun2); camera.updateProjectionMatrix();
    camera.position.set(cx + Math.sin(t * 61) * shake, cy + Math.cos(t * 53) * shake, cz);
    camera.lookAt(target.x + drift * 0.5, target.y + tilt, target.z);
  }
  function thingFor(s, kind) { const key = kind + s.idx; for (const [k, v] of thingCache) if (k.startsWith(key + '{')) return v; return null; }

  // ---------- captions ----------
  const chunks = []; { let cur = [];
    const push = () => { if (cur.length) chunks.push({ words: cur, t: cur[0].t }); cur = []; };
    WL.forEach((w, i) => { const prev = WL[i - 1]; if (cur.length && (cur.length >= 3 || cur.map((x) => x.w).join(' ').length + w.w.length > 16 || w.line !== prev.line || w.t - prev.e > 0.28 || /[.,!?;:]$/.test(prev.w))) push(); cur.push(w); }); push();
    chunks.forEach((c, i) => { c.end = i + 1 < chunks.length ? chunks[i + 1].t : c.words[c.words.length - 1].e + 0.4; }); }
  function drawCaption(t, s) {
    cg.clearRect(0, 0, W, H); if (story.captions === false) return;
    const c = chunks.find((c) => t >= c.t && t < c.end); if (!c) return;
    const U = Math.min(W, H * 0.75), fs = Math.round(U * 0.098), pop = 0.82 + 0.18 * ease((t - c.t) / 0.09);
    let capY = s && (s.cam === 'insert' || s.cam === 'sign' || (s.hold && ['close', 'medium', 'face'].includes(s.cam || 'medium'))) ? 0.8 : s && (s.cam === 'face' || s.cam === 'close') ? 0.83 : (story.captionY || 0.64);
    if (s && capCache.has(s.idx)) capY = capCache.get(s.idx); // decided once per shot (no jumping mid-shot)
    if (W > H) capY = story.captionY || 0.86; // landscape: captions sit low, under the faces
    cg.save(); cg.translate(W / 2, H * capY); cg.scale(pop, pop);
    cg.font = `${fs}px "Lilita One"`; cg.textBaseline = 'middle'; cg.lineJoin = 'round';
    const parts = c.words.map((w) => ({ txt: w.w.replace(/^["“]|["”,]$/g, '').replace(/[.;:]$/, '').toUpperCase(), key: keySet.has(clean(w.w)) || /\d/.test(w.w) }));
    const sp = fs * 0.25, widths = parts.map((p) => cg.measureText(p.txt).width), total = widths.reduce((a, b) => a + b, 0) + sp * (parts.length - 1);
    let scale = Math.min(1, (W * 0.9) / total); cg.scale(scale, scale);
    let x = -total / 2; parts.forEach((p, i) => {
      cg.lineWidth = fs * 0.2; cg.strokeStyle = '#000'; cg.shadowColor = 'rgba(0,0,0,0.55)'; cg.shadowBlur = 0; cg.shadowOffsetY = fs * 0.07; cg.strokeText(p.txt, x, 0);
      cg.shadowColor = 'transparent'; cg.fillStyle = p.key ? '#ffd21f' : '#ffffff'; cg.fillText(p.txt, x, 0); x += widths[i] + sp; });
    cg.restore();
  }
  const capCache = new Map(); let popFx = null, lastLabel = null, lastStaged = [], lastShot = null;
  function drawLabel(s, staged, t) { // floating screen text next to the main person ("+R$1,000", "-30%", "ZZZ"); never on the face or hair
    if (s.labelSeq) { let L = null; for (const [lt, lv] of s.labelSeq) if (t - s.start >= lt) L = lv; s = { ...s, label: L }; }
    if (!s.label || !staged[0]) return; const te = t - s.start, C = staged[0].C, p = C.root.position, k = C.scaleK * staged[0].tr.st.size;
    const P = (dx, dy) => { const v = new THREE.Vector3(p.x + dx, p.y + dy, p.z).project(camera); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
    const hy = C.headY() + staged[0].tr.st.float * 0 , [lx] = P(-1.0 * k, hy), [rx] = P(1.0 * k, hy), [, top] = P(0, hy + 1.5 * k), [, bot] = P(0, hy - 0.75 * k);
    const fs = Math.min(W, H * 0.75) * 0.085; cg.font = `${fs}px "Lilita One"`; const tw = cg.measureText(s.label).width, m = W * 0.035;
    let x, y;
    if (top - fs * 0.6 > H * 0.05) { x = (lx + rx) / 2; y = top - fs * 0.6; }                       // above the head
    else if (lx - m > tw + m * 2 || W - rx - m > tw + m * 2) { const right = W - rx > lx; x = right ? rx + m + tw / 2 : lx - m - tw / 2; y = Math.max(H * 0.08, Math.min(H * 0.45, (top + bot) / 2)); } // beside it
    else { x = W / 2; y = H * 0.075; }                                                               // no room: top strip (over hair/sky, never the face)
    if (s.labelTop || y > H * 0.52) { x = W / 2; y = H * 0.075; } // never in the caption band
    y = Math.max(y, fs * 0.7 + H * 0.03);
    x = Math.min(W - tw / 2 - m, Math.max(tw / 2 + m, x)); y -= ease(te / 0.25) * H * 0.012;
    const col = s.labelColor || (/^-/.test(s.label) ? '#ff4040' : '#3fe060');
    lastLabel = { x0: x - tw / 2, x1: x + tw / 2, y0: y - fs * 0.55, y1: y + fs * 0.55, text: s.label };
    cg.save(); cg.globalAlpha = ease(te / 0.15); cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.lineJoin = 'round'; cg.lineWidth = fs * 0.18; cg.strokeStyle = '#000'; cg.strokeText(s.label, x, y); cg.fillStyle = col; cg.fillText(s.label, x, y); cg.restore();
  }

  // ---------- lip-sync / blink ----------
  const narrator = story.narrator || 'me';
  // Lip-sync: how open = the voice's real loudness (attack fast, close a bit slower), what shape = the letter being said
  // at that moment (o/u/w round, a/i wide, e mid, m/b/p shut, f/v teeth). Closed between words and in pauses.
  const ENV = env && env.v, EHZ = (env && env.hz) || 100;
  const envAt = (t) => { if (!ENV) return null; const f = t * EHZ, i = Math.floor(f), a = ENV[i] || 0, b = ENV[i + 1] || 0; return a + (b - a) * (f - i); };
  const loud = (t) => { if (!ENV) return null; let v = 0; for (let k = 0; k <= 6; k++) { const d = k * 0.012; v = Math.max(v, envAt(t + 0.02 - d) * Math.exp(-d / 0.05)); } return v; }; // ~20 ms lead, ~50 ms release
  function shapeAt(w, t) { const word = w.w.toLowerCase().replace(/[^a-z]/g, ''); if (!word) return { k: 'mid', o: 0.7 }; const u = Math.min(0.999, Math.max(0, (t - w.t) / Math.max(0.05, w.e - w.t))), c = word[Math.floor(u * word.length)], nx = word[Math.floor(u * word.length) + 1] || '';
    if ('mbp'.includes(c)) return { k: 'shut', o: 0 }; if ('fv'.includes(c)) return { k: 'teeth', o: 0.35 }; if ('ouw'.includes(c) || (c === 'o' && nx === 'o')) return { k: 'round', o: 0.8 };
    if ('ai'.includes(c)) return { k: 'wide', o: 1 }; if (c === 'e' || c === 'y') return { k: 'mid', o: 0.75 }; if ('sztcdnlrgkjxhq'.includes(c)) return { k: 'teeth', o: 0.45 }; return { k: 'mid', o: 0.6 }; }
  function speakers(s) { const L = lines[s.line] || {}; if (L.chorus) return null; return [L.speaker || narrator]; }
  function mouthAt(name, s, t) {
    const L = lines[s.line] || {}, sp = speakers(s); if (sp && !sp.includes(name)) return 0;
    if (!sp && !(s.who || []).includes(name)) return 0; // a chorus line: everybody in the shot says it
    const w = WL.find((w) => t >= w.t - 0.03 && t <= w.e + 0.06 && w.line === s.line); if (!w) return 0;
    const sh = shapeAt(w, t), lv = loud(t); const open = lv === null ? 0.25 + 0.75 * Math.abs(Math.sin((t - w.t) / Math.max(0.05, w.e - w.t) * Math.PI * 2)) : Math.min(1, lv * 1.25);
    if (open < 0.08) return 0; return { open: Math.min(1, open * (0.35 + 0.65 * sh.o)), shape: sh.k };
  }
  const blinkAt = (name, t) => { const ph = (t + hash(name) * 3) % 3.4; return ph < 0.11 ? 1 : 0; };

  // ---------- moods ----------
  const MOOD = {
    day: { hemi: ['#d6ebff', '#5d7a3c', 0.95], sun: ['#fff1d6', 3.1], fog: null, exp: 1.0 },
    night: { hemi: ['#5d74b8', '#1d2440', 0.55], sun: ['#9fb4ff', 0.7], fog: ['#0b1430', 40, 260], exp: 1.15 },
    dusk: { hemi: ['#ffd0b0', '#5a4a6a', 0.9], sun: ['#ffb47a', 2.0], fog: null, exp: 1.05 },
    fog: { hemi: ['#d0d6dd', '#7a8088', 1.0], sun: ['#f4f4f4', 0.9], fog: ['#c7ced6', 6, 60], exp: 1.0 },
    red: { hemi: ['#ff8a7a', '#3a0b0b', 0.75], sun: ['#ff5a40', 1.6], fog: ['#3a0b0b', 20, 140], exp: 1.0 },
    dark: { hemi: ['#3a3f55', '#111', 0.4], sun: ['#ffffff', 0.5], fog: ['#08080c', 10, 80], exp: 1.0 },
  };
  function setLight(s) {
    const P = places[s.place], O = P.origin; const m = MOOD[s.mood] || MOOD[P.time] || MOOD.day;
    hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2] * (P.indoor ? 0.95 : 1);
    sun.color.set(m.sun[0]); sun.intensity = m.sun[1] * (P.indoor ? 0.55 : 1);
    sun.position.set(O.x + 14, 30, O.z + 22); sun.target.position.set(O.x, 0, O.z - 2); fill.position.set(O.x - 20, 10, O.z + 30); fill.target.position.set(O.x, 2, O.z); fill.intensity = P.indoor ? 0.9 : 0.55;
    indoorLamp.intensity = P.indoor ? 28 : 0; indoorLamp.position.set(O.x, 8.4, O.z + 6);
    scene.fog = m.fog ? new THREE.Fog(m.fog[0], m.fog[1], m.fog[2]) : null; renderer.toneMappingExposure = m.exp;
    renderer.domElement.style.filter = s.mood === 'memory' ? 'sepia(0.75) saturate(0.8) brightness(1.05)' : '';
  }

  // ---------- one frame ----------
  function seek(t) {
    t = Math.max(0, Math.min(DUR - 1e-3, t));
    const s = shots.find((x) => t >= x.start && t < x.end) || shots[shots.length - 1], te = t - s.start;
    if (!capCache.has(s.idx)) { let capY = s.cam === 'insert' || s.cam === 'sign' || (s.hold && ['close', 'medium', 'face'].includes(s.cam || 'medium')) ? 0.8 : s.cam === 'face' || s.cam === 'close' ? 0.83 : (story.captionY || 0.64);
      if (!['insert', 'sign'].includes(s.cam)) { const tq = s.start + Math.min(0.35, (s.end - s.start) / 2); for (const c of Object.values(models)) c.root.visible = false; const st = stage(s, tq); frameCam(s, st, tq); camera.updateMatrixWorld(true);
        const faceYs = st.map((c) => { const v = new THREE.Vector3(); c.C.root.updateMatrixWorld(true); c.C.P.head.getWorldPosition(v); v.y += 0.6 * c.C.scaleK; v.project(camera); return Math.abs(v.x) < 1 && v.y > -1.1 && v.y < 1.1 ? -v.y * 0.5 + 0.5 : -9; });
        const hits = (y) => faceYs.some((f) => Math.abs(f - y) < 0.1); if (hits(capY)) capY = [0.83, 0.64, 0.2].find((y) => !hits(y)) ?? capY; }
      capCache.set(s.idx, capY); }
    for (const p of Object.values(places)) p.group.visible = false; places[s.place].group.visible = true;
    for (const c of Object.values(models)) c.root.visible = false; for (const [, v] of thingCache) v.g.visible = false;
    setLight(s); for (const c of (places[s.place].group.userData.clutter || [])) if (c) c.visible = !((s.crowd || 0) > 40); // street props never poke out of a big crowd
    for (const e of places[s.place].extras) { const sf = s.extrasFace; applyPose(e.c, poseAt(s.extrasDo || e.act, t, e.seed).pose); e.bx ??= e.c.root.position.x; e.c.root.position.x = s.extrasFloat ? e.bx * 0.42 : e.bx; e.c.root.position.y = s.extrasFloat ? s.extrasFloat + Math.sin(t * 1.7 + e.seed) * 0.25 : 0; if (sf) e.c.setFace({ expr: sf }); e.c.root.visible = s.extras !== false; }
    popFx = null; const staged = stage(s, t); lastStaged = staged; lastShot = s; lastLabel = null;
    crowdPool.forEach((p, i) => { p.c.root.visible = false; if (i >= (s.crowd || 0)) return; const O2 = places[s.place].origin, NC = (s.crowd || 0) > 60 ? 17 : 9, row = Math.floor(i / NC), col = i % NC;
      p.c.root.position.set(O2.x + (col - (NC - 1) / 2) * 1.7 + (row % 2) * 0.85, 0, O2.z - 2.2 - row * 1.9); p.c.root.rotation.set(0, (hash('cr' + i) - 0.5) * 0.5, 0); p.c.root.visible = true;
      applyPose(p.c, poseAt(s.extrasDo || ['cheer', 'wave', 'clap', 'idle'][i % 4], t - s.start + i * 0.13, p.seed).pose); p.c.setFace({ expr: s.extrasFace || ['happy', 'grin', 'smile', 'laugh'][i % 4], blink: blinkAt('c' + i, t) }); });
    // faces
    staged.forEach((c, i) => { let expr = (typeof s.face === 'object' && s.face) ? (s.face[c.name] || (i === 0 ? 'neutral' : c.tr.face || 'neutral')) : (i === 0 ? (s.face || c.tr.face || 'neutral') : (s.faces?.[c.name] || s.face || c.tr.face || 'neutral'));
      if (i === 0 && s.faceSeq) for (const [ft, fe] of s.faceSeq) if (t - s.start >= ft) expr = fe;
      const chg = i === 0 ? seqChange(s, t - s.start) : null, bl = chg && chg.dt > -0.05 && chg.dt < 0.04 ? 1 : blinkAt(c.name, t);
      c.C.setFace({ expr, mouth: mouthAt(c.name, s, t), blink: bl, red: c.tr.red }); });
    const O = places[s.place].origin;
    // held thing
    if (s.hold && staged[0]) { const th = thingFor(s, 'hold'); if (th) { // in the hands: small things in both hands at chest height, tall things gripped in the right hand
      const C = staged[0].C, k = C.scaleK * staged[0].tr.st.size; C.root.updateMatrixWorld(true);
      const hp = (arm) => { const v = new THREE.Vector3(); C.P[arm].userData.hand.getWorldPosition(v); return v; };
      const L = hp('armL'), Rh = hp('armR'), h0 = th.g.userData.h, w0 = th.g.userData.w || 1, fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), C.root.rotation.y);
      th.g.visible = true; th.g.rotation.set(0, C.root.rotation.y, 0);
      if ((th.o.thing || th.o.name) === 'sign') { const sc = (th.o.scale || 0.42) * k; th.g.scale.setScalar(sc); th.g.position.copy(L).add(Rh).multiplyScalar(0.5).add(fwd.clone().multiplyScalar(0.45 * k)); th.g.position.y -= 2.6 * sc; }
      else if (h0 * (th.o.scale || 1) > 2.2) { const sc = (th.o.scale || 1) * k * 0.85; th.g.scale.setScalar(sc); th.g.position.copy(Rh).add(fwd.clone().multiplyScalar(0.25 * k)); th.g.position.y -= h0 * sc * 0.42; }
      else { const gap = L.distanceTo(Rh), sc = (th.o.scale || Math.min(1.1, Math.max(0.35, (gap * 0.95) / Math.max(w0, 0.5)) / k)) * k; th.g.scale.setScalar(sc); th.g.position.copy(L).add(Rh).multiplyScalar(0.5).add(fwd.clone().multiplyScalar(0.12 * k)); th.g.position.y -= (th.g.userData.cy || 0.5) * sc * 0.9; }
      if (th.o.pop) { const pt = th.o.popAt ?? 0.5, k2 = te - pt; if (k2 >= 0) { th.g.visible = false; if (k2 < 1.0) popFx = { p: th.g.position.clone(), k2, color: th.o.color || '#e8462f' }; } else th.g.scale.multiplyScalar(1 + 0.2 * ease((te - pt + 0.3) / 0.3)); }
    } }
    // things placed with the people (has)
    [].concat(s.has || []).forEach((h, i) => { const th = thing(h, 'has' + s.idx); const o = th.o; th.g.visible = true; const at = o.at || [(i % 2 ? 1 : -1) * (2.2 + i * 0.6), 0.9]; th.g.position.set(O.x + at[0], o.y || 0, O.z + at[1]); th.g.rotation.y = o.ry || 0; th.g.scale.setScalar(o.scale || 1);
      for (const c of staged) { const hp = c.C.root.position.clone(); hp.y += c.C.headY(); const tp = th.g.position.clone(); tp.y += (th.g.userData.cy || 0.5) * th.g.scale.x; if (Math.abs(tp.x - hp.x) < 1.0 * c.C.scaleK && Math.abs(tp.y - hp.y) < 1.1 * c.C.scaleK && tp.z > hp.z - 0.5) { th.g.position.y = Math.max(0, th.g.position.y - 2.2 * c.C.scaleK); th.g.position.x += (tp.x >= hp.x ? 1 : -1) * 0.9 * c.C.scaleK; } } });
    for (const p of placeProps) if (p.place === s.place) { p.t.g.visible = true; const at = p.at || [0, -3]; p.t.g.position.set(O.x + at[0], p.y || 0, O.z + at[1]); p.t.g.scale.setScalar(p.scale || 1); p.t.g.rotation.y = p.ry || 0; }
    // insert / sign: the thing alone, in front of the scene
    if (s.cam === 'insert' && s.thing) { const th = thingFor(s, 'ins'); th.g.visible = true; const sc = th.o.scale || 1; th.g.scale.setScalar(sc); th.g.userData.h = th.g.userData.h0 ??= th.g.userData.h; th.g.userData.h = th.g.userData.h0 * sc;
      const fall = th.o.fall ? (1 - ease(te / 0.5)) * 4 : 0; th.g.position.set(O.x, (th.o.y ?? 1.2) + fall, O.z + 3.2); th.g.rotation.y = (th.o.spin ? te * 1.5 : Math.sin(te * 1.3) * 0.25) + (th.o.ry || 0); th.g.rotation.z = th.o.fall ? (1 - ease(te / 0.5)) * 0.8 : 0; if (th.g.userData.flat) th.g.rotation.x = 0.95;
      if (th.o.pop) { const pt = th.o.popAt ?? 0.4; if (te >= pt) { th.g.visible = false; } else th.g.scale.setScalar(sc * (1 + 0.25 * ease((te - pt + 0.25) / 0.25))); }
      for (const c of staged) c.C.root.visible = !!s.keepPeople; }
    if (s.cam === 'sign' && s.sign) { const th = thingFor(s, 'sign'); th.g.visible = true; th.g.position.set(O.x + (s.signX ?? 0), 0, O.z + 2.0); th.g.rotation.set(0, 0, 0); for (const c of staged) c.C.root.visible = !!s.keepPeople; }
    tether.visible = false;
    if (s.rope && staged[0]) { const tg = staged.find((q) => q.name === s.rope); if (tg) { const a = new THREE.Vector3(), b = new THREE.Vector3(); staged[0].C.root.updateMatrixWorld(true); tg.C.root.updateMatrixWorld(true);
      staged[0].C.P.armR.userData.hand.getWorldPosition(a); const ha = new THREE.Vector3(); staged[0].C.P.armL.userData.hand.getWorldPosition(ha); a.add(ha).multiplyScalar(0.5);
      if (s.ropeTo === 'torso') { tg.C.P.torso.getWorldPosition(b); b.y += 0.6 * tg.C.scaleK; } else { tg.C.P.legR.updateWorldMatrix(true, false); b.copy(tg.C.P.legR.localToWorld(new THREE.Vector3(0, -1.55, 0))); }
      const mid = a.clone().add(b).multiplyScalar(0.5); tether.visible = true; tether.position.copy(mid); tether.scale.set(1.6, a.distanceTo(b), 1.6); tether.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); } }
    if (s.tether && staged[0] && s.has) { const th = thing([].concat(s.has)[0], 'has' + s.idx), C = staged[0].C; C.root.updateMatrixWorld(true); const a = th.g.position.clone(); a.y += th.g.userData.h * th.g.scale.x * 0.85; const b = new THREE.Vector3(); C.P.armR.userData.hand.getWorldPosition(b);
      const mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b); tether.visible = true; tether.position.copy(mid); tether.scale.set(1, len, 1); tether.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); }
    frameCam(s, staged, t);
    // fx
    const fx = [].concat(s.fx || []).concat(s.poof ? ['poof'] : []);
    if (s.catch) { const A = lastStaged.find((c) => c.name === s.catch[0]), B = lastStaged.find((c) => c.name === s.catch[1]), th = thingFor(s, 'catch');
      if (A && B && th) { const hand = (c) => { const o = c.C.root.position, oth = (c === A ? B : A).C.root.position, dir = new THREE.Vector3(oth.x - o.x, 0, oth.z - o.z).normalize(); return new THREE.Vector3(o.x, o.y + 2.75 * c.C.scaleK, o.z).add(dir.multiplyScalar(1.0 * c.C.scaleK)).add(new THREE.Vector3(0, 0, 0.35)); }; // fixed catch point in front of the chest: a smooth flight, no wobble from bobbing hands
        const P = s.period || 1.1, n = Math.floor((te + P * 0.5) / P), u = ((te + P * 0.5) % P) / P, fly = Math.min(1, Math.max(0, (u - 0.22) / 0.78)), from = n % 2 ? B : A, to = n % 2 ? A : B;
        const live = (c) => { c.C.root.updateMatrixWorld(true); const a = new THREE.Vector3(), b = new THREE.Vector3(); c.C.P.armL.userData.hand.getWorldPosition(a); c.C.P.armR.userData.hand.getWorldPosition(b); return a.add(b).multiplyScalar(0.5); };
        const p0 = hand(from), p1 = hand(to), pos = new THREE.Vector3().lerpVectors(p0, p1, fly); pos.y += Math.sin(Math.PI * fly) * (s.arc || 2.6);
        const w0 = 1 - ease(fly / 0.15), w1 = ease((fly - 0.82) / 0.18); // leaves the thrower's real hands, settles into the catcher's real hands
        if (w0 > 0) pos.lerp(live(from), w0); if (w1 > 0) pos.lerp(live(to), w1);
        th.g.visible = true; th.g.scale.setScalar(s.ballScale || 0.55); th.g.position.copy(pos); th.g.position.y -= (th.g.userData.cy || 0.5) * th.g.scale.x; th.g.rotation.set(fly > 0 && fly < 1 ? te * 9 : 0, fly > 0 && fly < 1 ? te * 4 : 0, 0); } }
    puffs.forEach((m) => (m.visible = false)); bits.forEach((m) => (m.visible = false)); rain.forEach((m) => (m.visible = false));
    if (popFx) { const { p, k2 } = popFx; bits.slice(0, 60).forEach((m, i) => { const a = hash('pa' + i) * Math.PI * 2, b = (hash('pb' + i) - 0.5) * 2, v = 2 + hash('pv' + i) * 3; m.visible = true; m.position.set(p.x + Math.cos(a) * v * 1.3 * k2, p.y + 0.1 + (Math.sin(a) * 0.5 + 0.3) * v * k2 - 9 * k2 * k2, p.z + 0.8 + b * v * k2 * 0.4); m.rotation.set(k2 * 9 * hash('r' + i), k2 * 7, i); m.material.color.set(popFx.color); m.scale.set(0.5, 0.5, 1); }); }
    if (fx.includes('poof') && te < 1.0) { const tgt = (s.cam === 'insert' && thingFor(s, 'ins')) ? thingFor(s, 'ins').g : staged[0]?.C.root; if (tgt) { const atFeet = !!(s.set && Object.values(s.set).some((v) => v && 'shoes' in v)); const onHead = !atFeet && ['close', 'face'].includes(s.cam) && staged[0]; const base = onHead ? new THREE.Vector3(tgt.position.x, tgt.position.y + staged[0].C.headY() - 1.5, tgt.position.z - 0.2) : tgt.position, h = s.cam === 'insert' ? (thingFor(s, 'ins').g.userData.h * tgt.scale.x) : atFeet ? 1.1 : onHead ? 3.4 : staged[0].C.height(), w = atFeet ? 1.5 : onHead ? 2.5 : Math.max(1.6, h * 0.45);
      puffs.forEach((m, i) => { const a = (i / puffs.length + hash('p' + i) * 0.04) * Math.PI * 2, r = (0.25 + 0.6 * hash('r' + i)) * w, k = ease(te / 0.3), fade = 1 - ease((te - 0.45) / 0.5); m.visible = fade > 0.01; m.position.set(base.x + Math.cos(a) * r * (0.5 + 0.7 * k), base.y + h * (0.15 + 0.85 * hash('y' + i)), base.z + 0.9 + Math.sin(a) * 0.4 * w); m.scale.setScalar(w * (0.35 + hash('s' + i) * 0.45) * (0.5 + 0.7 * k) * Math.max(0.3, fade)); m.material.opacity = 0.97 * fade; }); } }
    const burst = (kind) => { bits.forEach((m, i) => { const seed = hash(kind + i); const x = (hash('x' + i) - 0.5) * 12, z = (hash('z' + i) - 0.5) * 6 + 1, sp = 2 + hash('v' + i) * 3; let y = 12 - ((te * sp + seed * 14) % 14); m.visible = true;
      m.position.set(camera.position.x + x * 0.8, camera.position.y - 6 + y, camera.position.z - 9 + z); m.rotation.set(te * 5 * seed, te * 3, seed * 6);
      m.material.color.set(kind === 'money' ? '#3fae5a' : kind === 'hearts' ? '#ff4f7a' : ['#ff4f4f', '#ffd21f', '#4fa3ff', '#5ad15a', '#c35aff'][i % 5]); m.scale.set(kind === 'money' ? 2 : 0.8, kind === 'money' ? 2 : 0.8, 1); }); };
    if (fx.includes('rise')) bits.slice(0, 50).forEach((m, i) => { const sp = 14 + hash('r' + i) * 10, y = 9 - ((te * sp + hash('ry' + i) * 22) % 22), x = (hash('rx' + i) - 0.5) * 9, z = (hash('rz' + i) - 0.5) * 4; m.visible = true; m.position.set(camera.position.x + x, camera.position.y + y, camera.position.z - 12 + z); m.rotation.set(0, 0, 0); m.material.color.set('#ffffff'); m.scale.set(0.035, 4, 1); });
    if (fx.includes('wind')) bits.forEach((m, i) => { const sp = 9 + hash('w' + i) * 8; const x = ((te * sp + hash('wx' + i) * 30) % 30) - 15, y = (hash('wy' + i) - 0.3) * 14 + Math.sin(te * 3 + i) * 0.6, z = (hash('wz' + i) - 0.5) * 8; m.visible = true; m.position.set(camera.position.x + x, camera.position.y + y - 3, camera.position.z - 10 + z); m.rotation.set(te * 7 * hash('a' + i), te * 5, i); m.material.color.set(i % 3 === 0 ? '#ffffff' : ['#e8a23a', '#c8642a', '#9bc45a'][i % 3]); if (i % 3 === 0) { m.rotation.set(0, 0, 0); m.scale.set(9, 0.08, 1); } else m.scale.set(0.6, 0.6, 1); });
    if (s.cam === 'insert' && thingFor(s, 'ins')?.o.pop) { const th = thingFor(s, 'ins'), pt = th.o.popAt ?? 0.4, k = te - pt; if (k > 0 && k < 1.2) bits.slice(0, 60).forEach((m, i) => { const a = hash('pa' + i) * Math.PI * 2, b = (hash('pb' + i) - 0.5) * 2, v = 5 + hash('pv' + i) * 6; m.visible = true; m.position.set(th.g.position.x + Math.cos(a) * v * k, th.g.position.y + th.g.userData.cy * th.g.scale.x + Math.sin(a) * v * k - 4 * k * k, th.g.position.z + b * v * k * 0.4); m.rotation.set(k * 9 * hash('r' + i), k * 7, i); m.material.color.set(th.o.color || '#e8462f'); m.scale.set(0.9, 0.9, 1); }); }
    if (fx.includes('confetti')) burst('confetti'); if (fx.includes('money')) burst('money'); if (fx.includes('hearts')) burst('hearts');
    if (fx.includes('rain')) rain.forEach((m, i) => { m.visible = true; const x = (hash('rx' + i) - 0.5) * 16, z = (hash('rz' + i) - 0.5) * 10; const y = 14 - ((te * 22 + hash('ry' + i) * 14) % 14); m.position.set(camera.position.x + x, camera.position.y - 7 + y, camera.position.z - 8 + z); });
    renderer.render(scene, camera);
    drawCaption(t, s); drawLabel(s, staged, t);
    if (fx.includes('flash') && te < 0.25) { cg.fillStyle = `rgba(255,255,255,${0.9 * (1 - te / 0.25)})`; cg.fillRect(0, 0, W, H); }
    if (s.mood === 'red' || s.vignette) { const gr = cg.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, s.mood === 'red' ? 'rgba(80,0,0,0.55)' : 'rgba(0,0,0,0.5)'); cg.fillStyle = gr; cg.fillRect(0, 0, W, H); }
  }

  // sound cues for the mixer
  const CUES = []; shots.forEach((s, i) => { if (i) CUES.push({ t: s.start, kind: 'cut' }); const fx = [].concat(s.fx || []).concat(s.poof ? ['poof'] : []); if (s.cam === 'insert' && s.thing?.pop) CUES.push({ t: s.start + (s.thing.popAt ?? 0.4), kind: 'pop' }); if (s.hold?.pop) CUES.push({ t: s.start + (s.hold.popAt ?? 0.5), kind: 'pop' }); for (const f of fx) if (['poof', 'confetti', 'money', 'shake', 'flash', 'hearts', 'wind'].includes(f) && !(f === 'shake' && s.sfx)) CUES.push({ t: s.start + (f === 'poof' ? 0.05 : 0), kind: f }); if (s.sfx) CUES.push({ t: s.start + (s.sfxAt || 0), kind: s.sfx }); if (s.do === 'fall') CUES.push({ t: s.start + 0.45, kind: 'shake' }); });
  const PLAN = shots.map((s) => ({ i: s.idx, line: s.line + 1, start: +s.start.toFixed(2), end: +s.end.toFixed(2), cam: s.cam || 'medium', who: s.who, place: s.place, do: s.do, thing: s.thing?.thing || s.thing, sign: s.sign }));

  // ---------- self-check (node tools/render.mjs <dir> qa) ----------
  const _b = new THREE.Box3(), _v = new THREE.Vector3();
  function screenBox(obj) { obj.updateMatrixWorld(true); _b.setFromObject(obj); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) { _v.set(i & 1 ? _b.max.x : _b.min.x, i & 2 ? _b.max.y : _b.min.y, i & 4 ? _b.max.z : _b.min.z).project(camera); const x = (_v.x * 0.5 + 0.5) * W, y = (-_v.y * 0.5 + 0.5) * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1 }; }
  function QA(t) { seek(t); const s = lastShot, out = []; if (!s || ['insert', 'sign', 'aerial', 'top'].includes(s.cam)) return out;
    lastStaged.forEach((c, i) => { if (!c.C.root.visible) return; const b = screenBox(c.C.root), area = Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0));
      const ix = Math.max(0, Math.min(W, b.x1) - Math.max(0, b.x0)), iy = Math.max(0, Math.min(H, b.y1) - Math.max(0, b.y0)), inside = ix * iy / area;
      const hb = screenBox(c.C.P.head), hcx = (hb.x0 + hb.x1) / 2, hcy = (hb.y0 + hb.y1) / 2, faceIn = hcx > 0 && hcx < W && hcy > 0 && hcy < H;
      if (!faceIn) out.push({ who: c.name, kind: 'face out of frame' });
      else if (inside < 0.35 && !['face', 'close'].includes(s.cam)) out.push({ who: c.name, kind: `only ${Math.round(inside * 100)}% in frame` });
      if (i === 0 && faceIn && ['face', 'close', 'medium', 'low'].includes(s.cam) && c.act !== 'lie') { if (hb.y0 < -0.04 * H && s.cam !== 'face') out.push({ who: c.name, kind: 'top of head cut' }); if (hcy > 0.6 * H) out.push({ who: c.name, kind: `face low in frame (${Math.round(hcy / H * 100)}%)` }); }
    });
    const vis = lastStaged.filter((c) => c.C.root.visible); // a hand over someone else's face
    for (const c of vis) for (const d of vis) { if (c === d) continue; const hb = screenBox(d.C.P.head), mx = (hb.x1 - hb.x0) * 0.15, my = (hb.y1 - hb.y0) * 0.15;
      for (const arm of ['armL', 'armR']) { const v = new THREE.Vector3(); c.C.P[arm].userData.hand.getWorldPosition(v); v.project(camera); const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
        if (x > hb.x0 + mx && x < hb.x1 - mx && y > hb.y0 + my && y < hb.y1 - my && v.z < 1) { out.push({ who: c.name, kind: `hand over ${d.name}'s face` }); break; } } }
    if (lastLabel) { const L = lastLabel; if (L.y0 < 0.01 * H || L.x0 < 0 || L.x1 > W) out.push({ who: 'label', kind: `label "${L.text}" off the edge` }); }
    return out; }
  Object.assign(window, { QA, seek, DURATION: DUR, CUES, PLAN, SHOTS: shots });
  seek(0); window.READY = true;
}
