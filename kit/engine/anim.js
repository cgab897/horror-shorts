// anim.js — procedural acting. poseAt(action, te, seed) -> pose (degrees), plus how far the body moves (dx, dz).
// Every action starts from a living idle (breathing, weight shift) so nobody is ever frozen.
const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const S = Math.sin;
export const ACTIONS = ['idle', 'talk', 'wave', 'point', 'cheer', 'shrug', 'facepalm', 'cry', 'laugh', 'jump', 'walk', 'run', 'think',
  'scared', 'clap', 'dance', 'nod', 'no', 'fall', 'sit', 'hold', 'give', 'hug', 'stomp', 'flex', 'bow', 'knock', 'look', 'peek', 'scream', 'sleep', 'carry', 'type', 'eat', 'throw', 'grab', 'shiver', 'float', 'holdside', 'lie', 'climb', 'pull', 'shout', 'squeeze', 'catch', 'hips', 'crossed', 'rub', 'fistpump', 'headhold', 'openarms', 'pointup', 'handsup', 'fists', 'droop', 'chin', 'wring'];

function idle(te, seed) {
  const b = S(te * 2.1 + seed) * 2.2, w = S(te * 0.9 + seed * 2);
  const dir = Math.floor(seed * 7) % 2 ? 1 : -1, glance = (ease((te - 0.8) / 0.35) - ease((te - 1.7) / 0.35)) * 14 * dir + ease((te - 2.2) / 0.4) * -8 * dir;
  const hip = dir * 4; // contrapposto: weight on one leg, shoulders and head tilted against it
  return { armL: [3 + b * 0.6, 6 + b * 0.5], armR: [3 - b * 0.6, 6 + b * 0.5], legL: [dir > 0 ? 4 : -2, 0], legR: [dir > 0 ? -2 : 4, 0], head: [b * 0.6, w * 5 + glance, w * 1.5 + hip * 1.2], torso: [b * 0.4, w * 2 + glance * 0.2, -hip * 0.6] };
}
export const GESTURE = { proud: 'hips', bored: 'crossed', evil: 'rub', smirk: 'rub', determined: 'fistpump', worried: 'headhold', happy: 'openarms', grin: 'openarms', shock: 'handsup', scared: 'handsup', angry: 'fists', mad: 'fists', sad: 'droop', cry: 'droop', confused: 'chin', nervous: 'wring', laugh: 'laugh', love: 'openarms' };
export function poseAt(action, te, seed = 0, o = {}) {
  const p = idle(te, seed), a = action || 'idle', u = ['hold', 'carry', 'holdside'].includes(a) ? 1 : ease(te / 0.35); // u: blend into the action (holding is already in the hands)
  const mix = (base, tgt) => base.map((v, i) => v + (tgt[i] - v) * u);
  let dx = 0, dz = 0;
  switch (a) {
    case 'talk': p.armR = mix(p.armR, [35 + S(te * 5) * 14, 10]); p.head = [S(te * 6) * 4, p.head[1], S(te * 3) * 4]; break;
    case 'wave': p.armR = mix(p.armR, [160, 30 + S(te * 11) * 22]); p.head[2] = 6; break;
    case 'point': p.armR = mix(p.armR, [90, o.side === 'left' ? -30 : o.side === 'right' ? 35 : 0]); p.torso[1] = (o.side === 'left' ? 10 : o.side === 'right' ? -10 : 0) * u; break;
    case 'cheer': { const k = Math.abs(S(te * 7)); p.armL = mix(p.armL, [165, 22 + k * 10]); p.armR = mix(p.armR, [165, 22 + k * 10]); p.lift = k * 0.5 * u; p.legL = [k * 12]; p.legR = [k * 12]; break; }
    case 'shrug': { const k = ease((te % 1.6) / 0.4) * (1 - ease(((te % 1.6) - 0.9) / 0.4)); p.armL = mix(p.armL, [40, 40 + 10 * k]); p.armR = mix(p.armR, [40, 40 + 10 * k]); p.head[2] = 10 * k; p.lift = 0; break; }
    case 'facepalm': p.armR = mix(p.armR, [118, -12]); p.head = [26 * u, 0, -6]; break; // hand in front of the face, head bowed into it
    case 'cry': p.armL = mix(p.armL, [128, -30 + S(te * 9) * 4]); p.armR = mix(p.armR, [128, -30 - S(te * 9) * 4]); p.head = [20 * u + S(te * 14) * 3, 0, 0]; p.torso[0] = 8 * u + S(te * 14) * 2; break;
    case 'laugh': { const k = S(te * 16); p.armL = mix(p.armL, [70, 10]); p.armR = mix(p.armR, [70, 10]); p.torso = [10 + k * 6, 0, 0]; p.head = [-14 + k * 6, 0, 0]; break; }
    case 'jump': { const ph = (te % 1.0), h = Math.max(0, S(ph * Math.PI)) ; p.lift = h * 2.2; p.armL = [150 * h, 20]; p.armR = [150 * h, 20]; p.legL = [25 * h]; p.legR = [-10 * h]; break; }
    case 'walk': case 'run': { const sp = a === 'run' ? 13 : 8, amp = a === 'run' ? 50 : 32, k = S(te * sp); p.legL = [k * amp]; p.legR = [-k * amp]; p.armL = [-k * amp * 0.9, 6]; p.armR = [k * amp * 0.9, 6]; p.lift = Math.abs(S(te * sp)) * (a === 'run' ? 0.35 : 0.12); p.torso[0] = a === 'run' ? 10 : 2; dz = 0; dx = (o.dir || 1) * te * (a === 'run' ? 7 : 3.4); break; }
    case 'think': p.armR = mix(p.armR, [105, -18]); p.armL = mix(p.armL, [40, -30]); p.head = [-8, 12, 8]; break;
    case 'scared': { const k = S(te * 30) * 1.5; p.armL = mix(p.armL, [105, 28]); p.armR = mix(p.armR, [105, 28]); p.torso = [-8 * u, k, 0]; p.head = [-6, k * 2, 0]; break; }
    case 'shiver': { const k = S(te * 40) * 2; p.armL = mix(p.armL, [40, -35]); p.armR = mix(p.armR, [40, -35]); p.torso = [6, k, 0]; break; }
    case 'clap': { const k = Math.abs(S(te * 9)); p.armL = mix(p.armL, [80, -18 + k * 22]); p.armR = mix(p.armR, [80, -18 + k * 22]); break; }
    case 'dance': { const k = S(te * 8); p.armL = [120 + k * 30, 30]; p.armR = [60 - k * 30, 30]; p.torso = [0, k * 15, k * 6]; p.lift = Math.abs(k) * 0.25; p.legL = [k * 20]; p.legR = [-k * 20]; break; }
    case 'nod': p.head = [S(te * 9) * 14, 0, 0]; break;
    case 'no': p.head = [0, S(te * 9) * 22, 0]; break;
    case 'fall': { const k = ease(te / 0.5); p.torso = [-80 * k, 0, 0]; p.lift = -1.6 * k; p.armL = [150 * k, 40]; p.armR = [150 * k, 40]; p.legL = [70 * k]; p.legR = [60 * k]; break; }
    case 'sit': p.legL = [90]; p.legR = [90]; p.lift = -1.1; p.armL = [45, 4]; p.armR = [45, 4]; break;
    case 'sleep': p.legL = [90]; p.legR = [90]; p.lift = -1.1; p.head = [25, 0, 14]; p.armL = [30, 0]; p.armR = [30, 0]; break;
    case 'hold': case 'carry': p.armL = mix(p.armL, [72, -26]); p.armR = mix(p.armR, [72, -26]); break;
    case 'give': p.armR = mix(p.armR, [80, -6]); p.armL = mix(p.armL, [80, -6]); p.torso[0] = 8 * u; break;
    case 'grab': p.armR = mix(p.armR, [95 - 40 * ease((te - 0.3) / 0.3), -4]); break;
    case 'throw': { const k = ease(te / 0.25), r = ease((te - 0.3) / 0.15); p.armR = [170 * k - 120 * r, 10]; p.torso = [-10 * k + 18 * r, 0, 0]; break; }
    case 'lie': { const br = S(te * 2.2); p.armL = [10 + br * 4, 20]; p.armR = [170 - br * 6, 10]; p.head = [br * 3, 0, 10 + S(te * 0.9) * 6]; p.legL = [4 + Math.max(0, S(te * 1.1)) * 14]; p.legR = [-4]; p.torso = [br * 2, 0, 0]; break; }
    case 'climb': { const k = S(te * 7); p.armL = [150 + k * 22, 12]; p.armR = [150 - k * 22, 12]; p.legL = [35 + k * 30]; p.legR = [35 - k * 30]; p.head = [-18, 0, 0]; p.torso = [6, 0, 0]; break; } // ladder: hand over hand, knees up
    case 'pull': { const k = S(te * 6); p.armR = [125 + k * 35, -8]; p.armL = [125 - k * 35, -8]; p.torso = [-14 + k * 4, 0, 0]; p.head = [-20, 0, 0]; p.legL = [-12]; p.legR = [14]; break; } // hand-over-hand pulling a rope that goes up
    case 'shout': { const k = Math.abs(S(te * 5)); p.armL = mix(p.armL, [150, 30]); p.armR = mix(p.armR, [150, 30]); p.head = [-14 - k * 4, 0, 0]; p.torso = [-6, 0, 0]; p.lift = k * 0.25; break; }
    case 'squeeze': { const q = ease((te - 0.15) / 0.35); p.armL = mix(p.armL, [72, -26 - 22 * q]); p.armR = mix(p.armR, [72, -26 - 22 * q]); p.torso = [8 * q, 0, 0]; p.head = [6 * q, 0, 0]; break; } // hands press together on a held thing
    case 'catch': { const P = o.period || 1.1, ph = ((te + P * 0.5 + (o.offset || 0)) % (2 * P)) / P; const hit = ph < 0.25 ? 1 - ph / 0.25 : 0, wind = ph > 0.75 && ph < 1.25 ? Math.sin((ph - 0.75) * 2 * Math.PI) : 0; p.armL = mix(p.armL, [62 + wind * 30 - hit * 10, -14]); p.armR = mix(p.armR, [62 + wind * 30 - hit * 10, -14]); p.torso = [hit * 8 - wind * 6, 0, 0]; p.legL = [hit * 10]; p.legR = [-hit * 6]; break; }
    // ---- gesture library (layered over the idle breathing; picked automatically from the face when a shot has no "do") ----
    case 'hips': p.armL = mix(p.armL, [-10, 48]); p.armR = mix(p.armR, [-10, 48]); p.head[2] += 5 * u; p.torso[1] += 4 * u; break;           // proud / sassy
    case 'crossed': p.armL = mix(p.armL, [70, -42]); p.armR = mix(p.armR, [62, -46]); p.head[2] += -4 * u; break;                         // bored / unimpressed
    case 'rub': { const k = S(te * 14) * 6; p.armL = mix(p.armL, [62, -30 + k]); p.armR = mix(p.armR, [62, -30 - k]); p.head[0] = 6; break; } // evil plan
    case 'fistpump': { const k = Math.max(0, S(te * 6)); p.armR = mix(p.armR, [110 + k * 30, 10]); p.armL = mix(p.armL, [30, -10]); p.lift = k * 0.15 * u; break; } // determined / yes!
    case 'headhold': p.armR = mix(p.armR, [168, 16]); p.armL = mix(p.armL, [20, 8]); p.head = [6 * u, p.head[1], -8 * u]; break;          // worried
    case 'openarms': p.armL = mix(p.armL, [55, 55]); p.armR = mix(p.armR, [55, 55]); p.head[0] = -6 * u; break;                           // happy / welcome
    case 'pointup': p.armR = mix(p.armR, [165, 12]); p.head[0] = -18 * u; break;                                                           // look up there
    case 'handsup': { const k = S(te * 24) * 2; p.armL = mix(p.armL, [150, 38 + k]); p.armR = mix(p.armR, [150, 38 - k]); p.torso[0] = -6 * u; p.head[0] = -8 * u; break; } // shock
    case 'fists': { const k = Math.abs(S(te * 10)) * 6; p.armL = mix(p.armL, [35 + k, 22]); p.armR = mix(p.armR, [35 + k, 22]); p.torso[0] = 6 * u; break; } // angry
    case 'droop': p.armL = mix(p.armL, [-4, 2]); p.armR = mix(p.armR, [-4, 2]); p.head = [7 * u, p.head[1] * 0.3, 0]; p.torso[0] = 5 * u; break; // sad
    case 'chin': p.armR = mix(p.armR, [118, -30]); p.armL = mix(p.armL, [45, -40]); p.head = [-6 * u, 10 * u, 6 * u]; break;              // thinking / confused
    case 'wring': { const k = S(te * 9) * 8; p.armL = mix(p.armL, [58, -26 + k]); p.armR = mix(p.armR, [58, -26 - k]); p.head[2] += 6 * u; break; } // nervous
    case 'holdside': p.armR = mix(p.armR, [38, 4]); break;
    case 'hug': p.armL = mix(p.armL, [90, -40]); p.armR = mix(p.armR, [90, -40]); p.torso[0] = 6; break;
    case 'stomp': { const k = Math.max(0, S(te * 9)); p.legL = [k * 40]; p.armL = [20 + k * 15, 8]; p.armR = [20 + k * 15, 8]; p.torso = [-6, 0, 0]; break; }
    case 'flex': p.armL = mix(p.armL, [90, 80]); p.armR = mix(p.armR, [90, 80]); p.head[0] = -8; break;
    case 'bow': p.torso[0] = 40 * u; p.head[0] = 10; break;
    case 'knock': p.armR = mix(p.armR, [100 + Math.abs(S(te * 10)) * 18, 0]); break;
    case 'look': p.head = [-4, S(te * 2.4) * 40, 0]; p.torso[1] = S(te * 2.4) * 10; break;
    case 'peek': p.torso = [0, 0, 18 * u]; p.head = [0, 0, 12 * u]; break;
    case 'scream': { const k = S(te * 22) * 2; p.armL = mix(p.armL, [160, 40]); p.armR = mix(p.armR, [160, 40]); p.head = [-12 + k, k, 0]; break; }
    case 'type': { const k = S(te * 18) * 6; p.armL = [70 + k, -10]; p.armR = [70 - k, -10]; p.head[0] = 10; break; }
    case 'eat': { const k = Math.abs(S(te * 6)); p.armR = mix(p.armR, [100 + k * 40, -30]); break; }
    case 'float': p.lift = 0.3 + S(te * 2) * 0.15; p.armL = [18 + S(te * 1.6) * 8, 16]; p.armR = [18 - S(te * 1.6) * 8, 16]; p.legL = [8 + S(te * 1.3) * 6]; p.legR = [-4 - S(te * 1.3) * 6]; p.head = [-4, S(te * 0.8) * 8, 0]; break;
  }
  if (o.mirror) { const a = p.armL; p.armL = p.armR; p.armR = a; if (p.head) p.head = [p.head[0], -p.head[1], -p.head[2]]; if (p.torso) p.torso = [p.torso[0], -p.torso[1], -p.torso[2]]; const l = p.legL; p.legL = p.legR; p.legR = l; }
  return { pose: p, dx, dz };
}
