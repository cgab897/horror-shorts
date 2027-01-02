// render.mjs — frame-exact render of a story with headless Chromium (Playwright) + ffmpeg.
//   node tools/render.mjs <story-dir> video  [--workers=3 --fps=30 --res=1080]     -> <story-dir>/out/picture.mp4
//   node tools/render.mjs <story-dir> stills [t1,t2,...]  [--res=540]              -> <story-dir>/out/stills/*.jpg (default: middle of every shot)
//   node tools/render.mjs <story-dir> sheet  [--res=270]                           -> <story-dir>/out/sheet.jpg (one frame per shot, tiled)
//   node tools/render.mjs <story-dir> plan                                         -> prints the shot list (times, camera, who)
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { resolve, join, relative, dirname } from 'node:path';
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [, , dirArg, mode = 'stills', ...rest] = process.argv;
if (!dirArg) { console.log('node tools/render.mjs <story-dir> video|stills|sheet|plan'); process.exit(1); }
const opt = Object.fromEntries(rest.filter((a) => a.startsWith('--')).map((a) => { const s = a.slice(2), i = s.indexOf('='); return i < 0 ? [s, '1'] : [s.slice(0, i), s.slice(i + 1)]; }));
const pos = rest.filter((a) => !a.startsWith('--'));
const DIR = resolve(dirArg), OUT = join(DIR, 'out'); mkdirSync(OUT, { recursive: true });
const RES = +(opt.res || (mode === 'video' ? 1080 : mode === 'sheet' ? 270 : 540));
// "aspect": "landscape" in story.json renders 16:9 (long-form); RES is then the height
let LAND = opt.aspect === 'landscape'; try { LAND = LAND || JSON.parse(readFileSync(join(DIR, 'story.json'), 'utf8')).aspect === 'landscape'; } catch {}
const W = LAND ? Math.round(RES * 16 / 9) : RES, H = LAND ? RES : Math.round(RES * 16 / 9);
const page = join(SKILL, 'engine', 'index.html');
const url = 'file://' + page + `?w=${W}&h=${H}&dir=${encodeURIComponent(relative(dirname(page), DIR))}`;
const ARGS = ['--allow-file-access-from-files', '--mute-audio', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];
const t0 = Date.now();

async function open() {
  const b = await chromium.launch({ args: ARGS });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.error('[page error]', e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.error('[page]', m.text()); });
  await p.goto(url); await p.waitForFunction(() => window.READY || window.FAILED, null, { timeout: 180000 });
  const failed = await p.evaluate(() => window.FAILED); if (failed) { console.error('FAILED:', failed); process.exit(1); }
  return { b, p };
}
const grab = async (p, t, path, q = 90) => { await p.evaluate((t) => window.seek(t), t); await p.screenshot({ path, type: 'jpeg', quality: q }); };

const probe = await open(); const DUR = await probe.p.evaluate(() => window.DURATION); const PLAN = await probe.p.evaluate(() => window.PLAN); const CUES = await probe.p.evaluate(() => window.CUES);
writeFileSync(join(OUT, 'plan.json'), JSON.stringify({ duration: DUR, shots: PLAN, cues: CUES }, null, 1));

if (mode === 'plan') { for (const s of PLAN) console.log(`${String(s.i).padStart(3)} L${String(s.line).padEnd(3)} ${s.start.toFixed(2).padStart(6)}-${s.end.toFixed(2).padEnd(6)} ${s.cam.padEnd(7)} ${s.place.padEnd(10)} ${[].concat(s.who).join(',').padEnd(18)} ${s.do || ''} ${s.thing || ''} ${s.sign || ''}`); console.log(`${PLAN.length} shots, ${DUR.toFixed(1)} s, avg ${(DUR / PLAN.length).toFixed(2)} s/shot`); await probe.b.close(); process.exit(0); }

if (mode === 'qa') { // sample every 0.1 s: faces in frame, people in frame, heads not cut, labels on screen
  const res = []; for (let t = 0.05; t < DUR; t += 0.1) { const r = await probe.p.evaluate((t) => window.QA(t), t); if (r.length) res.push({ t: +t.toFixed(2), r }); }
  const groups = new Map(); for (const { t, r } of res) for (const x of r) { const sh = PLAN.find((s) => t >= s.start && t < s.end); const k = `${sh ? sh.i : '?'}|${x.who}|${x.kind.replace(/\(.*\)|\d+%/g, '')}`; const g = groups.get(k) || { shot: sh?.i, line: sh?.line, cam: sh?.cam, who: x.who, kind: x.kind, t0: t, t1: t, n: 0 }; g.t1 = t; g.n++; groups.set(k, g); }
  const list = [...groups.values()].filter((g) => g.n >= 2); writeFileSync(join(OUT, 'qa.json'), JSON.stringify(list, null, 1));
  for (const g of list) console.log(`QA  shot ${String(g.shot).padStart(2)} (L${g.line} ${g.cam}) ${g.t0.toFixed(1)}-${g.t1.toFixed(1)}s  ${g.who}: ${g.kind}`);
  console.log(list.length ? `${list.length} QA problems -> fix story.json (at/pos/frame/cam) and re-run` : 'QA clean'); await probe.b.close(); process.exit(0); }
if (mode === 'stills' || mode === 'sheet') {
  const times = pos.length ? pos[0].split(',').map(Number) : PLAN.map((s) => +(s.start + Math.min(0.6, (s.end - s.start) * 0.6)).toFixed(2));
  const dir = join(OUT, mode === 'sheet' ? 'sheet-frames' : 'stills'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  let i = 0; for (const t of times) await grab(probe.p, t, join(dir, `s_${String(i++).padStart(3, '0')}_${t.toFixed(2)}.jpg`));
  await probe.b.close();
  if (mode === 'sheet') { const cols = 8; spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-pattern_type', 'glob', '-i', join(dir, '*.jpg'), '-vf', `tile=${cols}x${Math.ceil(times.length / cols)}:padding=4:color=black`, '-frames:v', '1', join(OUT, 'sheet.jpg')], { stdio: 'inherit' }); console.log('sheet ->', join(OUT, 'sheet.jpg')); }
  else console.log(`${times.length} stills -> ${dir}`);
  process.exit(0);
}
await probe.b.close();

// video: frames split across workers, one ffmpeg encode
// --from=S --to=S renders only that stretch to out/picture_<--name>.mp4, so a long video can render on several machines and be joined
const fps = +(opt.fps || 30), workers = +(opt.workers || 3), NALL = Math.ceil(DUR * fps), tmp = join(OUT, '.frames' + (opt.name ? '_' + opt.name : ''));
const F0 = opt.from ? Math.max(0, Math.round(+opt.from * fps)) : 0, F1 = opt.to ? Math.min(NALL, Math.round(+opt.to * fps)) : NALL, N = F1 - F0;
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
let done = 0;
await Promise.all(Array.from({ length: workers }, async (_, w) => {
  const { b, p } = await open();
  for (let i = w; i < N; i += workers) { await grab(p, (F0 + i) / fps, join(tmp, `f_${String(i).padStart(5, '0')}.jpg`), 93); if (++done % fps === 0) process.stdout.write(`\rrendering ${Math.round(done / N * 100)}% (${(done / fps).toFixed(0)}s of ${DUR.toFixed(0)}s)`); }
  await b.close();
}));
const pic = join(OUT, opt.name ? `picture_${opt.name}.mp4` : 'picture.mp4');
const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(tmp, 'f_%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'medium', '-movflags', '+faststart', pic], { stdio: 'inherit' });
if (r.status === 0) rmSync(tmp, { recursive: true, force: true });
console.log(`\rpicture -> ${pic}: ${N} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
