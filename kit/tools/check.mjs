// check.mjs — catches story.json mistakes before anything is rendered. Errors stop the build; tips don't.
//   node tools/check.mjs <story-dir>
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
const DIR = resolve(process.argv[2] || '.');
const S = JSON.parse(readFileSync(join(DIR, 'story.json'), 'utf8'));
const CAMS = ['aerial', 'close', 'face', 'medium', 'two', 'group', 'ots', 'low', 'top', 'wide', 'insert', 'sign'];
const ACTS = ['idle', 'talk', 'wave', 'point', 'cheer', 'shrug', 'facepalm', 'cry', 'laugh', 'jump', 'walk', 'run', 'think', 'scared', 'clap', 'dance', 'nod', 'no', 'fall', 'sit', 'hold', 'give', 'hug', 'stomp', 'flex', 'bow', 'knock', 'look', 'peek', 'scream', 'sleep', 'carry', 'type', 'eat', 'throw', 'grab', 'shiver', 'float', 'holdside', 'lie', 'climb', 'pull', 'shout', 'squeeze', 'catch', 'hips', 'crossed', 'rub', 'fistpump', 'headhold', 'openarms', 'pointup', 'handsup', 'fists', 'droop', 'chin', 'wring'];
const FACES = ['neutral', 'smile', 'happy', 'grin', 'laugh', 'smirk', 'sad', 'cry', 'angry', 'mad', 'shock', 'scared', 'worried', 'love', 'cool', 'sleep', 'dead', 'evil', 'determined', 'bored', 'cute', 'tongue', 'proud', 'nervous', 'confused', 'yell', 'thrilled', 'shook'];
const KINDS = ['living', 'kitchen', 'classroom', 'bedroom', 'hallway', 'hospital', 'shop', 'office', 'cafeteria', 'hall', 'dark', 'suburb', 'street', 'square', 'park', 'hill', 'forest', 'school', 'beach', 'space', 'sky'];
const THINGS = ['card', 'sign', 'note', 'phone', 'cake', 'balloon', 'money', 'moneypile', 'coin', 'burger', 'pizza', 'book', 'key', 'gift', 'box', 'clock', 'trophy', 'glove', 'crown', 'bag', 'tissues', 'ball', 'flower', 'heart', 'star', 'umbrella', 'bucket', 'cup', 'machine', 'door', 'car', 'letter', 'bell', 'hammer', 'apple', 'icecream', 'egg', 'potion', 'sword', 'shield', 'map', 'ticket', 'mirror', 'bottle', 'candle', 'skull', 'ghost', 'tv', 'computer', 'camera', 'rocket', 'bed', 'chair', 'dog', 'cat', 'bird', 'fish', 'tree', 'house', 'bus', 'monster', 'hand', 'eye', 'water', 'fire', 'food', 'rope', 'watertower', 'mailbox', 'cookies', 'earth', 'plate', 'phones', 'doorway'];
const FX = ['wind', 'poof', 'confetti', 'money', 'hearts', 'rain', 'shake', 'flash', 'zoom', 'rise'];
const err = [], tip = []; const cast = Object.keys(S.cast || {}), places = Object.keys(S.places || {});
const clean = (w) => String(w).toLowerCase().replace(/[^a-z0-9$%']/g, '');
if (!S.lines?.length) err.push('no "lines"');
for (const [n, p] of Object.entries(S.places || {})) if (!KINDS.includes(p.kind)) err.push(`place "${n}": unknown kind "${p.kind}" (use ${KINDS.join(', ')})`);
if (!cast.includes(S.narrator || 'me')) tip.push(`narrator "${S.narrator || 'me'}" is not in the cast: nobody's mouth will move`);
let shots = 0, closes = 0, inserts = 0, wides = 0, words = 0, lastPlace = null; const placesUsed = new Set();
S.lines?.forEach((L, i) => {
  const n = i + 1; if (!L.say) err.push(`line ${n}: no "say"`); const lw = (L.say || '').split(/\s+/).filter(Boolean).map(clean); words += lw.length;
  if (!L.shots?.length) { err.push(`line ${n}: no shots`); return; }
  let cursor = 0;
  L.shots.forEach((s, k) => {
    shots++; const where = `line ${n} shot ${k + 1}`; const cam = s.cam || 'medium';
    if (!CAMS.includes(cam)) err.push(`${where}: unknown cam "${cam}"`);
    if (['close', 'face', 'low'].includes(cam)) closes++; if (['insert', 'sign'].includes(cam)) inserts++; if (cam === 'wide') wides++;
    for (const w of [].concat(s.who || [])) if (!cast.includes(w)) err.push(`${where}: "${w}" is not in the cast`);
    if (s.place && !places.includes(s.place)) err.push(`${where}: unknown place "${s.place}"`);
    const pl = s.place || L.place || lastPlace || places[0]; if (pl !== lastPlace) { placesUsed.add(pl); if (lastPlace !== null && !['wide', 'medium', 'two', 'group', 'sign', 'insert'].includes(cam)) tip.push(`${where}: first shot in "${pl}" is a ${cam}; a wide or medium shows where we are`); } lastPlace = pl;
    if (s.do && !ACTS.includes(s.do)) err.push(`${where}: unknown action "${s.do}" (use ${ACTS.join(', ')})`);
    for (const f of typeof s.face === 'object' && s.face ? Object.values(s.face) : s.face ? [s.face] : []) if (!FACES.includes(f)) err.push(`${where}: unknown face "${f}"`);
    for (const f of [].concat(s.fx || [])) if (!FX.includes(f)) err.push(`${where}: unknown fx "${f}" (use ${FX.join(', ')})`);
    for (const th of [s.thing, s.hold, ...[].concat(s.has || [])].filter(Boolean)) { const nm = typeof th === 'string' ? th : th.thing; if (!THINGS.includes(nm)) tip.push(`${where}: "${nm}" is not a built-in thing; it shows as a labelled crate (pick one of: ${THINGS.join(' ')})`); }
    if (cam === 'insert' && !s.thing) err.push(`${where}: insert needs "thing"`); if (cam === 'sign' && !s.sign) err.push(`${where}: sign needs "sign" text`);
    if (s.set) for (const nm of Object.keys(s.set)) if (!cast.includes(nm)) err.push(`${where}: set on unknown "${nm}"`); else if (s.set[nm].look && !cast.includes(s.set[nm].look)) err.push(`${where}: look "${s.set[nm].look}" is not in the cast`);
    if (typeof s.on === 'string') { const w = clean(s.on), at = lw.indexOf(w, cursor); if (at < 0 && !lw.some((x) => x.startsWith(w))) err.push(`${where}: cut word "${s.on}" is not in the line`); else cursor = Math.max(cursor, at); }
    if (k > 0 && s.on === undefined) tip.push(`${where}: no "on" word; it will cut at an even split of the line`);
  });
});
const secs = words / 3.6, per = secs / Math.max(1, shots);
if (per > 2.2) tip.push(`about ${per.toFixed(1)} s per shot: the hits cut every ~1.4 s. Add shots (an insert of the thing a line names, a reaction close-up).`);
if (closes / shots < 0.3) tip.push(`only ${Math.round(closes / shots * 100)}% close-ups: hits use ~45% (faces fill the frame).`);
if (inserts / shots < 0.12) tip.push(`only ${inserts} insert/sign shots: show the nouns (the card, the cake, the sign) on their word.`);
if (placesUsed.size < 2 && words > 60) tip.push('one place only: move between 2-4 places as the story moves.');
for (const e of err) console.log('ERROR', e); for (const t of tip) console.log('TIP  ', t);
console.log(`${S.lines?.length || 0} lines, ${shots} shots, ~${secs.toFixed(0)} s, ${placesUsed.size} places, ${closes} close-ups, ${inserts} inserts/signs, ${wides} wides${err.length ? `, ${err.length} ERRORS` : ', OK'}`);
process.exit(err.length ? 1 : 0);
