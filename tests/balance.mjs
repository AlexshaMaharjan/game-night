// Plays thousands of made-up game nights to see whether any single game decides the winner. Run: node tests/balance.mjs
import * as L from '../js/logic.js';
let seed = 7; const rnd = () => { seed = seed * 1664525 + 1013904223 >>> 0; return seed / 2 ** 32; };
const norm = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
const N = Number(process.argv[2]) || 25, NIGHTS = Number(process.argv[3]) || 1500, ids = Array.from({ length: N }, (_, i) => i), zero = () => ids.map(() => 0);
const logistic = x => 1 / (1 + Math.exp(-x));
// Each game: raw points per player, plus how many turns were played. `skill` is that player's own talent for this game.
const quiz = n => skill => { const p = zero(); for (let q = 0; q < n; q++) { const hard = norm(); ids.forEach(i => { if (rnd() < 0.15 + 0.8 * logistic(1.3 * skill[i] - hard)) p[i] += 10 + Math.round(5 * rnd()); }); } return [p, n]; };
const songs = n => skill => { const p = zero(); for (let s = 0; s < n; s++) { const order = ids.map(i => [i, 1.5 * skill[i] + 1.3 * norm()]).sort((a, b) => b[1] - a[1]); for (const [i] of order.slice(0, 3)) { if (rnd() < 0.75) { p[i] += 10; break; } p[i] -= 5; } } return [p, n]; };
const draw = (n, k) => skill => { const p = zero(), t = L.deal(ids, k, rnd); for (let r = 0; r < n; r++) t.forEach(m => { const good = m.reduce((a, i) => a + skill[i], 0) / m.length; const x = 10 * Math.max(0, Math.round(3 + good * 1.5 + norm() * 1.2)); m.forEach(i => { p[i] += x; }); }); return [p, n]; };
const sit = skill => { const p = zero(); let left = [...ids], r = 0; while (left.length > 1) { const k = Math.max(1, Math.round(left.length * 0.2)); left.sort((a, b) => 0.4 * skill[a] + norm() - 0.4 * skill[b] - norm()); left.splice(0, k).forEach(i => { p[i] = 5 * r; }); r++; } if (left.length) p[left[0]] = 5 * r; return [p, 1]; };
const dice = skill => { const p = zero(); ids.map(i => [i, 0.2 * skill[i] + norm()]).sort((a, b) => b[1] - a[1]).forEach(([i], k) => { p[i] = 5 * (N - 1 - k); }); return [p, 1]; };
const nights = {
  'your list: 44 questions, 9 photos, 17 songs': [['Quiz', 'quiz', quiz(44)], ['Kid', 'kid', quiz(9)], ['Songs', 'buzz', songs(17)], ['Pictionary', 'manual', draw(4, Math.max(2, Math.round(N / 6)))], ['Sitting', 'out', sit], ['1 to 100', 'rank', dice]],
  'short night: 10 questions, 5 photos, 6 songs': [['Quiz', 'quiz', quiz(10)], ['Kid', 'kid', quiz(5)], ['Songs', 'buzz', songs(6)], ['Pictionary', 'manual', draw(3, 2)], ['Sitting', 'out', sit], ['1 to 100', 'rank', dice]],
};
let bad = 0;
for (const [title, games] of Object.entries(nights)) for (const mode of ['plain points', 'fair points']) {
  const pull = games.map(() => 0), wins = games.map(() => 0), top = games.map(() => 0); let talent = 0;
  for (let k = 0; k < NIGHTS; k++) {
    const all = ids.map(() => 0.5 * norm()), res = games.map(([, kind, play]) => { const skill = all.map(a => a + 0.87 * norm()), [p, turns] = play(skill); return { skill, s: mode[0] === 'p' ? p : ids.map((x => i => x[i])(L.fairGame({ kind }, { ...p }, turns))) }; });
    const sum = ids.map(i => res.reduce((a, r) => a + r.s[i], 0)), mean = sum.reduce((a, b) => a + b) / N, v = sum.reduce((a, b) => a + (b - mean) ** 2, 0) || 1, champ = sum.indexOf(Math.max(...sum));
    res.forEach((r, g) => { const m = r.s.reduce((a, b) => a + b) / N; pull[g] += r.s.reduce((a, x, i) => a + (x - m) * (sum[i] - mean), 0) / v / NIGHTS; top[g] += Math.max(...r.s) / NIGHTS; if (r.s[champ] === Math.max(...r.s)) wins[g] += 1 / NIGHTS; });
  }
  console.log(`\n${title}, ${N} players, ${mode}`);
  games.forEach(([n], g) => console.log(`  ${n.padEnd(11)} best score ${String(Math.round(top[g])).padStart(4)}   decides ${String(Math.round(pull[g] * 100)).padStart(3)}% of the ranking   its winner also wins the night ${String(Math.round(wins[g] * 100)).padStart(3)}%`));
  if (mode[0] === 'f' && (Math.max(...pull) > 0.3 || Math.min(...pull) < 0.07)) { bad++; console.log('  NOT BALANCED'); }
}
console.log(bad ? '\nNOT BALANCED' : '\nBALANCED'); process.exit(bad ? 1 : 0);
