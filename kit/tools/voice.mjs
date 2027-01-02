// voice.mjs — the narration + exact word times for a story.
//   node tools/voice.mjs <story-dir> [--provider free|elevenlabs] [--voice <id>] [--rate +15%] [--pause 0.12]
// Writes <story-dir>/voice/voice.wav and voice/words.json  { duration, lines:[{t,e}], words:[{w,t,e,line}] }
// free       = Microsoft Edge neural voices (no account, no key). Default: en-US-AndrewMultilingualNeural, +12% speed.
// elevenlabs = ElevenLabs (paid plans and the free tier). Needs ELEVENLABS_API_KEY in .env (story folder, skill folder or home).
// Lines that did not change are reused from voice/cache, so re-runs are free.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve, join, dirname } from 'node:path';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [, , dirArg, ...rest] = process.argv;
if (!dirArg) { console.log('node tools/voice.mjs <story-dir> [--provider free|elevenlabs] [--voice id] [--rate +12%]'); process.exit(1); }
const opt = Object.fromEntries(rest.map((a) => { const s = a.replace(/^--/, ''), i = s.indexOf('='); return i < 0 ? [s, '1'] : [s.slice(0, i), s.slice(i + 1)]; }));
const DIR = resolve(dirArg), VD = join(DIR, 'voice'), CACHE = join(VD, 'cache'); mkdirSync(CACHE, { recursive: true });
const story = JSON.parse(readFileSync(join(DIR, 'story.json'), 'utf8'));

function loadEnv() { for (const f of [join(DIR, '.env'), join(SKILL, '.env'), join(process.cwd(), '.env'), join(homedir(), '.env')]) { if (!existsSync(f)) continue; for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]] && m[2]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } } }
loadEnv();
const V = story.voice || {};
const provider = 'free'; // lite: free Microsoft voice only (the full skill adds ElevenLabs)
const FREE_DEFAULT = 'en-US-AndrewMultilingualNeural';
const voiceId = opt.voice || (provider === 'free' ? (V.free || FREE_DEFAULT) : (V.elevenlabs || 'pNInz6obpgDQGcFmaJgB'));
const rate = opt.rate || V.rate || (provider === 'free' ? '+12%' : null);
const pitch = opt.pitch || V.pitch || '+0Hz';
const pause = +(opt.pause || V.pause || 0.12);
const ff = (args) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]); if (r.status) throw new Error('ffmpeg: ' + r.stderr); };
const probeDur = (f) => +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout.toString().trim();

// spoken text: the line as written, minus stage notes in [brackets]
const spoken = (s) => s.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
const norm = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, '');

async function edgeLine(text, vid = voiceId, rt = rate) { // via the edge-tts Python package (run by uv; no install step, no key)
  const mp3 = join(CACHE, 'edge.tmp.mp3'), js = join(CACHE, 'edge.tmp.json');
  const r = spawnSync('uv', ['run', '-q', '--with', 'edge-tts', 'python', join(SKILL, 'tools', 'edge_voice.py'), vid, rt || '+0%', pitch, mp3, js], { input: text, encoding: 'utf8' });
  if (r.error) throw new Error('uv is not installed. Install it once: curl -LsSf https://astral.sh/uv/install.sh | sh  (Windows: powershell -c \"irm https://astral.sh/uv/install.ps1 | iex\")');
  if (r.status !== 0) throw new Error('free voice failed: ' + (r.stderr || '').slice(-300));
  return { audio: readFileSync(mp3), ext: 'mp3', words: JSON.parse(readFileSync(js, 'utf8')) };
}
async function elevenLine(text) {
  const key = process.env.ELEVENLABS_API_KEY; if (!key) throw new Error('No ELEVENLABS_API_KEY. Put ELEVENLABS_API_KEY=... in a .env file in the skill folder (never paste it in chat), or use --provider free.');
  const body = { text, model_id: V.model || 'eleven_multilingual_v2', voice_settings: V.settings || { stability: 0.45, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true } };
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const d = await r.json(), a = d.alignment || d.normalized_alignment, words = []; let cur = null;
  a.characters.forEach((ch, i) => { if (/\s/.test(ch)) { if (cur) { words.push(cur); cur = null; } return; } if (!cur) cur = { w: '', t: a.character_start_times_seconds[i], e: 0 }; cur.w += ch; cur.e = a.character_end_times_seconds[i]; }); if (cur) words.push(cur);
  return { audio: Buffer.from(d.audio_base64, 'base64'), ext: 'mp3', words };
}

// give every written word a time, using the TTS word times as anchors
function align(written, said, dur) {
  const out = written.map((w) => ({ w, t: null, e: null })); let j = 0;
  for (let i = 0; i < out.length; i++) { const n = norm(out[i].w); if (!n) continue; for (let k = j; k < Math.min(said.length, j + 4); k++) { const m = norm(said[k].w); if (m && (m === n || n.startsWith(m) || m.startsWith(n))) { out[i].t = said[k].t; out[i].e = said[k].e; j = k + 1; break; } } }
  // fill gaps by spreading time over characters
  for (let i = 0; i < out.length; i++) if (out[i].t === null) { let a = i - 1, b = i; while (b < out.length && out[b].t === null) b++; const t0 = a >= 0 ? out[a].e : 0.02, t1 = b < out.length ? out[b].t : dur - 0.05; const len = out.slice(i, b).reduce((s, x) => s + x.w.length + 1, 0); let t = t0; for (let k = i; k < b; k++) { const d = (t1 - t0) * (out[k].w.length + 1) / len; out[k].t = t; out[k].e = t + d * 0.92; t += d; } i = b - 1; }
  return out;
}

function estimate(text, wav, dur) { // no word times from the voice: spread the words over the speech, using the pauses in the sound
  const out = spawnSync('ffmpeg', ['-i', wav, '-af', 'silencedetect=noise=-38dB:d=0.12', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const gaps = []; let st = null; for (const l of out.split('\n')) { let m = l.match(/silence_start: ([\d.]+)/); if (m) st = +m[1]; m = l.match(/silence_end: ([\d.]+)/); if (m && st !== null) { if (st > 0.05 && +m[1] < dur - 0.05) gaps.push([st, +m[1]]); st = null; } }
  const ws = text.split(/\s+/).filter(Boolean), syl = (w) => Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length) + (/\d/.test(w) ? 2 : 0);
  // phrases = words between punctuation; match phrases to the sound's gaps in order
  const phrases = [[]]; ws.forEach((w, i) => { phrases[phrases.length - 1].push(w); if (/[,.;:!?]$/.test(w) && i < ws.length - 1) phrases.push([]); });
  const bounds = [0]; const useG = gaps.slice(0, phrases.length - 1); useG.forEach((g) => bounds.push(g[0], g[1])); bounds.push(dur);
  const res = []; phrases.forEach((ph, pi) => { let t0 = bounds[pi * 2], t1 = bounds[pi * 2 + 1]; if (t1 === undefined || pi * 2 + 1 >= bounds.length) { t0 = res.length ? res[res.length - 1].e + 0.05 : 0; t1 = dur; }
    const tot = ph.reduce((a, w) => a + syl(w), 0); let t = t0; for (const w of ph) { const d = (t1 - t0) * syl(w) / tot; res.push({ w, t, e: t + d * 0.92 }); t += d; } });
  return res;
}
const lines = story.lines || []; const pieces = [], WORDS = [], LINES = []; let T = 0.15;
const sil = join(CACHE, 'sil.wav'); ff(['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '1', sil]);
if (!V.flow) for (let li = 0; li < lines.length; li++) {
  const text = spoken(lines[li].say), key = createHash('sha1').update([provider, voiceId, rate, pitch, V.model || '', text].join('|')).digest('hex').slice(0, 16);
  const wav = join(CACHE, key + '.wav'), meta = join(CACHE, key + '.json');
  if (!existsSync(wav) || !existsSync(meta)) {
    process.stdout.write(`voicing ${li + 1}/${lines.length}: ${text.slice(0, 60)}\n`);
    let r; for (let k = 0; k < 7; k++) { try { r = provider === 'elevenlabs' ? await elevenLine(text) : await edgeLine(text); break; } catch (e) { if (k === 6 || /API_KEY|401|402/.test(e.message)) { console.error('VOICE FAILED:', e.message); process.exit(1); } console.log(`voice retry ${k + 1} in ${3 * (k + 1)} s`); await new Promise((ok) => setTimeout(ok, 3000 * (k + 1))); } }
    const raw = join(CACHE, key + '.' + r.ext); writeFileSync(raw, r.audio);
    // trim leading/trailing silence, keep the word times consistent
    const lead = r.words.length ? Math.max(0, r.words[0].t - 0.04) : 0;
    ff(['-i', raw, '-ss', lead.toFixed(3), '-af', 'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse', '-ar', '44100', '-ac', '1', wav]);
    writeFileSync(meta, JSON.stringify(r.words.map((w) => ({ ...w, t: w.t - lead, e: w.e - lead }))));
  }
  // "chorus": true → a crowd says it: the narrator's take plus 4 free voices, slightly offset, mixed together
  let lineWav = wav;
  if (lines[li].chorus) {
    const CH = ['en-US-EmmaMultilingualNeural', 'en-US-BrianMultilingualNeural', 'en-US-AnaNeural', 'en-US-AvaMultilingualNeural', 'en-US-ChristopherNeural'];
    const ck = createHash('sha1').update(key + '|chorus2').digest('hex').slice(0, 16), cw = join(CACHE, ck + '.chorus.wav');
    if (!existsSync(cw)) {
      const ins = ['-i', wav], fl = ['[0]volume=1.0[a0]'];
      for (let k = 0; k < CH.length; k++) { const r = await edgeLine(text, CH[k], ['+4%', '+10%', '+16%', '+0%', '+8%'][k]); const f = join(CACHE, ck + '.' + k + '.mp3'); writeFileSync(f, r.audio); ins.push('-i', f); const d = Math.round([40, 90, 20, 130, 65][k] - (r.words[0]?.t || 0) * 1000 + 30); fl.push(`[${k + 1}]atrim=start=${Math.max(0, (r.words[0]?.t || 0) - 0.03).toFixed(3)},asetpts=N/SR/TB,adelay=${Math.max(0, d)},volume=0.8[a${k + 1}]`); }
      ff([...ins, '-filter_complex', fl.join(';') + ';' + CH.map((_, k) => `[a${k}]`).join('') + `[a${CH.length}]amix=inputs=${CH.length + 1}:normalize=0,volume=0.55,aecho=0.8:0.5:35:0.25[o]`, '-map', '[o]', '-ar', '44100', '-ac', '1', cw]);
    }
    lineWav = cw;
  }
  const pcm = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', lineWav, '-f', 's16le', '-ac', '1', '-ar', '44100', '-'], { maxBuffer: 1 << 28 }).stdout;
  const dur = pcm.length / 2 / 44100; let said = JSON.parse(readFileSync(meta, 'utf8'));
  if (!said.length) said = estimate(text, wav, dur);
  const written = text.split(/\s+/).filter(Boolean), al = align(written, said, dur);
  for (const w of al) WORDS.push({ w: w.w, t: +(T + w.t).toFixed(3), e: +(T + Math.min(w.e, dur)).toFixed(3), line: li });
  LINES.push({ t: +T.toFixed(3), e: +(T + dur).toFixed(3) }); pieces.push(pcm);
  const gapN = Math.round((lines[li].pause ?? pause) * 44100); pieces.push(Buffer.alloc(gapN * 2));
  T += dur + gapN / 44100;
}
// "flow": true (long-form): voice whole paragraphs in one go so the tone carries across lines, then trim the
// voice's long pauses (about 0.45 s at every comma and period) down to natural lengths, keeping the word times exact
if (V.flow) {
  const maxC = V.chunk || 650, chunks = []; let cur = [], len = 0;
  lines.forEach((L, li) => { if (cur.length && (L.chapter || len + L.say.length > maxC)) { chunks.push(cur); cur = []; len = 0; } cur.push(li); len += L.say.length; });
  if (cur.length) chunks.push(cur);
  const SR = 44100, capS = V.gapSentence ?? 0.3, capC = V.gapComma ?? 0.14, between = V.chunkPause ?? 0.36;
  for (const [ci, ids] of chunks.entries()) {
    const text = ids.map((i) => spoken(lines[i].say)).join(' '), key = createHash('sha1').update(['flow', provider, voiceId, rate, pitch, text].join('|')).digest('hex').slice(0, 16);
    const wav = join(CACHE, key + '.wav'), meta = join(CACHE, key + '.json');
    if (!existsSync(wav) || !existsSync(meta)) {
      process.stdout.write(`voicing part ${ci + 1}/${chunks.length}: ${text.slice(0, 60)}\n`);
      let r; for (let k = 0; k < 7; k++) { try { r = await edgeLine(text); break; } catch (e) { if (k === 6) { console.error('VOICE FAILED:', e.message); process.exit(1); } console.log(`voice retry ${k + 1} in ${3 * (k + 1)} s`); await new Promise((ok) => setTimeout(ok, 3000 * (k + 1))); } }
      const raw = join(CACHE, key + '.' + r.ext); writeFileSync(raw, r.audio);
      const lead = r.words.length ? Math.max(0, r.words[0].t - 0.04) : 0;
      ff(['-i', raw, '-ss', lead.toFixed(3), '-af', 'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse', '-ar', '44100', '-ac', '1', wav]);
      writeFileSync(meta, JSON.stringify(r.words.map((w) => ({ ...w, t: w.t - lead, e: w.e - lead }))));
    }
    const pcm = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', wav, '-f', 's16le', '-ac', '1', '-ar', '44100', '-'], { maxBuffer: 1 << 28 }).stdout;
    const dur = pcm.length / 2 / SR; let said = JSON.parse(readFileSync(meta, 'utf8')); if (!said.length) said = estimate(text, wav, dur);
    const written = ids.flatMap((i) => spoken(lines[i].say).split(/\s+/).filter(Boolean).map((w) => ({ w, li: i })));
    const al = align(written.map((x) => x.w), said, dur);
    const cuts = []; // [start, end] seconds of silence to remove
    for (let j = 0; j + 1 < al.length; j++) { const g = al[j + 1].t - al[j].e, cap = /[.!?]["'\u201d)]*$/.test(al[j].w) ? capS : /[,;:\u2014\u2013-]["'\u201d)]*$/.test(al[j].w) ? capC : null;
      if (cap !== null && g > cap + 0.03) { const mid = (al[j].e + al[j + 1].t) / 2, half = (g - cap) / 2; cuts.push([mid - half, mid + half]); } }
    const keep = []; let pos = 0; for (const [a, b] of cuts) { keep.push(pcm.subarray(Math.round(pos * SR) * 2, Math.round(a * SR) * 2)); pos = b; } keep.push(pcm.subarray(Math.round(pos * SR) * 2));
    const out = Buffer.concat(keep), nd = out.length / 2 / SR;
    const mapT = (t) => { let d = 0; for (const [a, b] of cuts) { if (t >= b) d += b - a; else if (t > a) d += t - a; } return t - d; };
    al.forEach((w, j) => WORDS.push({ w: w.w, t: +(T + mapT(w.t)).toFixed(3), e: +(T + Math.min(mapT(w.e), nd)).toFixed(3), line: written[j].li }));
    for (const i of ids) { const lw = WORDS.filter((w) => w.line === i); LINES[i] = { t: lw.length ? lw[0].t : +T.toFixed(3), e: lw.length ? lw[lw.length - 1].e : +T.toFixed(3) }; }
    pieces.push(out); const gapN = Math.round(between * SR); pieces.push(Buffer.alloc(gapN * 2)); T += nd + gapN / SR;
  }
}
// join sample-exactly (an ffmpeg concat list snaps silence cuts to ~93 ms blocks, so the voice drifted late line by line)
{ const lead = Buffer.alloc(Math.round(0.15 * 44100) * 2), raw = join(VD, 'voice.raw'); writeFileSync(raw, Buffer.concat([lead, ...pieces]));
  ff(['-f', 's16le', '-ar', '44100', '-ac', '1', '-i', raw, join(VD, 'voice.wav')]); }
// "shift": raise (>1) or lower (<1) the pitch, same speed and word times
if (V.shift && V.shift !== 1) { const k = +V.shift, tmp = join(VD, 'voice.pre.wav'); ff(['-i', join(VD, 'voice.wav'), '-c', 'copy', tmp]);
  ff(['-i', tmp, '-af', `asetrate=${Math.round(44100 * k)},aresample=44100,atempo=${(1 / k).toFixed(5)}`, '-ar', '44100', '-ac', '1', join(VD, 'voice.wav')]); }
const total = probeDur(join(VD, 'voice.wav'));
{ // mouth driver: RMS loudness per 10 ms, normalised to the loud end of the voice
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', join(VD, 'voice.wav'), '-f', 's16le', '-ac', '1', '-ar', '16000', '-'], { maxBuffer: 1 << 28 });
  const b = r.stdout, n = Math.floor(b.length / 2), hop = 160, env = [];
  for (let i = 0; i + hop <= n; i += hop) { let a = 0; for (let k = 0; k < hop; k++) { const v = b.readInt16LE((i + k) * 2) / 32768; a += v * v; } env.push(Math.sqrt(a / hop)); }
  const sorted = env.filter((v) => v > 0.005).sort((x, y) => x - y), ref = sorted[Math.floor(sorted.length * 0.95)] || 1;
  writeFileSync(join(VD, 'env.json'), JSON.stringify({ hz: 100, v: env.map((v) => +Math.min(1, v / ref).toFixed(3)) }));
}
writeFileSync(join(VD, 'words.json'), JSON.stringify({ provider, voice: voiceId, duration: +total.toFixed(3), lines: LINES, words: WORDS }, null, 0));
const wpm = WORDS.length / (total / 60);
console.log(`voice -> ${join(VD, 'voice.wav')} (${total.toFixed(1)} s, ${Math.round(wpm)} words/min, ${provider}: ${voiceId})`);
if (wpm < 170) console.log('PACE: slow for this format (aim 180-230 words/min). Raise --rate (free) or shorten the lines.');
