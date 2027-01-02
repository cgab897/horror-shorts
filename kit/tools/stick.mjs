// node tools/stick.mjs <story-dir> [--only=i,j] [--name=000]
// "Picture while talking" long-form: one drawn still per shot (engine/stick.html), a slow zoom on each,
// hard cuts on the narration, word-by-word captions. Needs out/plan.json (render.mjs plan) and voice/words.json.
// Writes out/pics/*.jpg and out/picture_<name>.mp4 (silent; make.mjs / longform.py add the mix).
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'fs';
import { join, resolve, dirname, relative } from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [, , dirArg, ...rest] = process.argv;
if (!dirArg) { console.log('node tools/stick.mjs <story-dir>'); process.exit(1); }
const opt = Object.fromEntries(rest.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const DIR = resolve(dirArg), OUT = join(DIR, 'out'), PICS = join(OUT, 'pics');
const story = JSON.parse(readFileSync(join(DIR, 'story.json'), 'utf8'));
const plan = JSON.parse(readFileSync(join(OUT, 'plan.json'), 'utf8'));
const words = JSON.parse(readFileSync(join(DIR, 'voice', 'words.json'), 'utf8'));
const W = 1920, H = 1080, PW = 2304, PH = 1296, FPS = 30;
const ff = (args) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' }); if (r.status) { console.error('ffmpeg failed'); process.exit(1); } };
const t0 = Date.now();

// ---- 1. stills
mkdirSync(PICS, { recursive: true });
const only = opt.only ? new Set(String(opt.only).split(',').map(Number)) : null;
{
  const page = join(SKILL, 'engine', 'stick.html');
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--mute-audio'] });
  const p = await b.newPage({ viewport: { width: 800, height: 450 } });
  p.on('pageerror', (e) => console.error('[page error]', e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_FILE_NOT_FOUND') && !m.text().includes('Failed to load')) console.error('[page]', m.text()); });
  await p.goto('file://' + page + `?w=${PW}&h=${PH}&dir=${encodeURIComponent(relative(dirname(page), DIR))}`);
  await p.waitForFunction(() => window.READY || window.FAILED, null, { timeout: 120000 });
  const failed = await p.evaluate(() => window.FAILED); if (failed) { console.error('FAILED:', failed); process.exit(1); }
  for (let i = 0; i < plan.shots.length; i++) { if (only && !only.has(i)) continue; const d = await p.evaluate((i) => window.draw(i), i); writeFileSync(join(PICS, String(i).padStart(3, '0') + '.jpg'), Buffer.from(d.split(',')[1], 'base64')); }
  await b.close();
  console.log(`[stick] ${only ? only.size : plan.shots.length} stills -> ${PICS}`);
}
if (only) process.exit(0);

// ---- 2. captions (ASS, two or three words at a time, the spoken word in yellow)
const ws = words.words || words;
const ts = (s) => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = (s % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${x}`; };
const clean = (w) => w.toUpperCase().replace(/[{}]/g, '').replace(/[.,;:\u2026]+$/, '').replace(/\u2014/g, '');
const groups = []; let cur = [];
for (const w of ws) { cur.push(w); if (cur.length >= 3 || /[.,!?;:\u2014\u2026]$/.test(w.w)) { groups.push(cur); cur = []; } }
if (cur.length) groups.push(cur);
const capsOff = story.captions === false;
let ass = `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 2\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: C,Lilita One,84,&H00FFFFFF,&H00FFFFFF,&H00221B1B,&H99000000,0,0,0,0,100,100,1,0,1,7,3,2,80,80,70,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
if (!capsOff) groups.forEach((g, gi) => {
  const end = gi + 1 < groups.length ? Math.min(groups[gi + 1][0].t, g[g.length - 1].e + 0.6) : g[g.length - 1].e + 0.8;
  g.forEach((w, wi) => {
    const s = w.t, e = wi + 1 < g.length ? g[wi + 1].t : end;
    const text = g.map((x, xi) => (xi === wi ? `{\\c&H0034D2F3&}${clean(x.w)}{\\c&H00FFFFFF&}` : clean(x.w))).join(' ');
    ass += `Dialogue: 0,${ts(s)},${ts(e)},C,,0,0,0,,{\\fad(0,0)}${text}\n`;
  });
});
writeFileSync(join(OUT, 'captions.ass'), ass);

// ---- 3. one clip per shot: slow zoom (in, out, or a drift), white flash on "flash"
const CL = join(OUT, '.clips'); rmSync(CL, { recursive: true, force: true }); mkdirSync(CL, { recursive: true });
const list = [];
plan.shots.forEach((s, i) => {
  const dur = Math.max(0.2, (i + 1 < plan.shots.length ? plan.shots[i + 1].start : plan.duration) - s.start), N = Math.max(1, Math.round(dur * FPS));
  const flat = story.lines.flatMap((L) => L.shots)[i] || {}, fx = [].concat(flat.fx || []);
  const fast = fx.includes('zoom'), mode = fast ? 'in' : ['in', 'out', 'left', 'right', 'in'][i % 5], rate = fast ? 0.35 : 0.06;
  const zi = `min(1+${rate}*on/${N},${fast ? 1.35 : 1.06})`, zo = `1.06-0.06*on/${N}`;
  const z = mode === 'out' ? zo : mode === 'in' ? zi : '1.05';
  const x = mode === 'left' ? `(iw-iw/zoom)*(1-on/${N})` : mode === 'right' ? `(iw-iw/zoom)*on/${N}` : 'iw/2-(iw/zoom/2)';
  const y = (s.cam === 'face' || s.cam === 'close') ? 'ih/2-(ih/zoom/2)-ih*0.02*(zoom-1)/0.06' : 'ih/2-(ih/zoom/2)';
  let vf = `zoompan=z='${z}':x='${x}':y='${y}':d=${N}:s=${W}x${H}:fps=${FPS},format=yuv420p`;
  if (fx.includes('flash')) vf += `,fade=t=in:st=0:d=0.2:color=white`;
  if (fx.includes('shake')) vf = vf.replace('format=yuv420p', `crop=${W - 24}:${H - 24}:12+10*sin(n*1.7):12+10*cos(n*2.3),scale=${W}:${H},format=yuv420p`);
  const f = join(CL, String(i).padStart(3, '0') + '.mp4');
  ff(['-loop', '1', '-framerate', String(FPS), '-i', join(PICS, String(i).padStart(3, '0') + '.jpg'), '-vf', vf, '-frames:v', String(N), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', String(FPS), f]);
  list.push(`file '${f}'`);
});
writeFileSync(join(CL, 'list.txt'), list.join('\n'));

// ---- 4. join, burn captions
const name = opt.name || '000', out = join(OUT, `picture_${name}.mp4`);
const fonts = join(SKILL, 'assets', 'fonts'), esc = (p) => p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
ff(['-f', 'concat', '-safe', '0', '-i', join(CL, 'list.txt'), '-vf', `ass='${esc(join(OUT, 'captions.ass'))}':fontsdir='${esc(fonts)}'`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', String(FPS), out]);
rmSync(CL, { recursive: true, force: true });
console.log(`[stick] ${plan.shots.length} shots, ${plan.duration.toFixed(1)} s -> ${out} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
