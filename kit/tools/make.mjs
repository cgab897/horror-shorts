// make.mjs — the whole video in one command: voice -> check -> picture -> sound -> final mp4 + contact sheet.
//   node tools/make.mjs <story-dir> [--provider free|elevenlabs] [--voice id] [--rate +12%] [--res 1080] [--draft]
// --draft renders at 540 wide (4x faster) to check timing before the full render.
import { spawnSync } from 'node:child_process';
import { resolve, join, dirname, basename } from 'node:path';
import { existsSync, readFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [, , dirArg, ...rest] = process.argv; if (!dirArg) { console.log('node tools/make.mjs <story-dir> [--provider free|elevenlabs] [--draft]'); process.exit(1); }
const DIR = resolve(dirArg), OUT = join(DIR, 'out'), draft = rest.includes('--draft');
const run = (cmd, args, label) => { console.log(`\n== ${label}`); const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: SKILL }); if (r.status !== 0) { console.error(`FAILED at: ${label}`); process.exit(1); } };
const pass = rest.filter((a) => /^--(provider|voice|rate|pitch|pause)/.test(a));
run('node', ['tools/check.mjs', DIR], 'check the story');
run('node', ['tools/voice.mjs', DIR, ...pass], 'voice');
run('node', ['tools/render.mjs', DIR, 'sheet'], 'contact sheet (one frame per shot)');
run('node', ['tools/render.mjs', DIR, 'qa'], 'self-check every 0.1 s: faces/people in frame, heads not cut, labels on screen (fix any QA lines in story.json)');
const resArg = rest.find((a) => a.startsWith('--res')); const res = draft ? '540' : (resArg ? resArg.split('=')[1] : '1080');
run('node', ['tools/render.mjs', DIR, 'video', `--res=${res}`], `picture (${res} wide)`);
run('uv', ['run', '-q', '--with', 'numpy', '--with', 'scipy', 'python', 'tools/mix.py', DIR], 'sound');
const name = basename(DIR), final = join(OUT, `${name}${draft ? '-draft' : ''}.mp4`);
run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(OUT, 'picture.mp4'), '-i', join(OUT, 'mix.wav'), '-c:v', 'copy', '-af', 'apad', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', final], 'mux');
console.log(`\nDONE: ${final}\nContact sheet: ${join(OUT, 'sheet.jpg')}`);
