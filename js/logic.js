// Pure helpers: no Firebase, no DOM. Covered by tests/logic.test.mjs.

export const norm = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().replace(/^(the|a|an) /, '');

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

// Accepts small typos in words. Anything with a digit must match exactly (1997 is not 1998).
export function isMatch(given, accepted) {
  const g = norm(given).replace(/ /g, '');
  if (!g) return false;
  return accepted.some(x => {
    const a = norm(x).replace(/ /g, '');
    if (!a) return false;
    if (g === a) return true;
    if (/\p{N}/u.test(a + g)) return false;
    return distance(g, a) <= (a.length < 4 ? 0 : a.length < 8 ? 1 : 2);
  });
}

export const acceptedAnswers = q => q.type === 'choice'
  ? [q.options?.[q.correct]].filter(Boolean)
  : String(q.answer ?? '').split(q.type === 'text' ? ';' : /$^/).map(s => s.trim()).filter(Boolean);
export const correctText = q => acceptedAnswers(q)[0] || '';
export const isRight = (q, v) => q.type === 'text' ? isMatch(v, acceptedAnswers(q)) : !!v && v === correctText(q);

export function problem(q) {
  if (!q.prompt && !q.img) return 'Needs a question or a photo';
  if (q.type === 'choice' && (q.options || []).filter(Boolean).length < 2) return 'Needs at least 2 options';
  if (!correctText(q)) return q.type === 'person' ? 'Choose who it is' : 'Needs a correct answer';
  return '';
}

export function answerPoints(base, speed, at, startsAt, endsAt) {
  const left = Math.max(0, Math.min(1, (endsAt - at) / (endsAt - startsAt)));
  return base + Math.round(speed * left);
}

// scores/{player}/{game}/{slot}. Slots: a question or task id, "m" for a free adjustment,
// and "tm_..." for a player's share of a team award.
const isShare = slot => slot.startsWith('tm_');
export const gameTotal = (slots, skipShares) => Object.entries(slots || {})
  .reduce((n, [k, v]) => skipShares && isShare(k) ? n : n + v, 0);
export const playerTotal = (games, onlyAct) => Object.entries(games || {})
  .reduce((n, [act, slots]) => onlyAct && act !== onlyAct ? n : n + gameTotal(slots), 0);
export function totals(players, teams, scores, teamScores, onlyAct) {
  const p = {}, t = {};
  for (const id in teams || {}) t[id] = playerTotal(teamScores?.[id], onlyAct);
  for (const id in players || {}) {
    p[id] = playerTotal(scores?.[id], onlyAct);
    const team = players[id].team;
    if (!(team in t)) continue;
    for (const [act, slots] of Object.entries(scores?.[id] || {}))
      if (!onlyAct || act === onlyAct) t[team] += gameTotal(slots, true); // shares are already in the team's own score
  }
  return { p, t };
}

// Players a question still waits for. Skips the host (unless playing), people without a phone, and phones that are offline.
export const waitingFor = (players, online, answers) => Object.entries(players || {})
  .filter(([id, p]) => !p.hidden && !p.guest && online?.[id] && !answers?.[id]).map(([id]) => id);

// 0 seconds means no time limit. A question can override its game.
export const secondsFor = (q, g) => q.seconds ?? g.seconds ?? 20;
export const timeText = s => !s ? 'No limit' : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
// Host points are practically unlimited. The bound only keeps sums exact.
export const MAX = 1e12;
export const int = v => Math.max(-MAX, Math.min(MAX, Math.round(Number(v)) || 0));
export const fmt = n => Number(n || 0).toLocaleString('en-US').replace('-', '−');

export function ranking(items, pts) {
  const list = Object.entries(items || {}).filter(([, x]) => !x.hidden)
    .map(([id, x]) => ({ id, ...x, pts: pts[id] || 0 }))
    .sort((a, b) => b.pts - a.pts || String(a.name).localeCompare(String(b.name)));
  list.forEach((x, i) => { x.rank = i && list[i - 1].pts === x.pts ? list[i - 1].rank : i + 1; });
  return list;
}

export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Everyone who joined plus the names the host added. The same name in different upper or lower case counts once.
export function peopleNames(players, roster, ...extra) {
  const seen = new Map();
  for (const n of [...extra, ...Object.values(players || {}).map(p => p.name), ...(roster || [])]) if (n && !seen.has(norm(n) || n)) seen.set(norm(n) || n, n);
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function nameOptions(roster, correct, limit) {
  const others = [...new Set(roster || [])].filter(n => n && n !== correct);
  const picked = limit ? shuffle(others).slice(0, limit - 1) : others;
  return [...picked, correct].sort((a, b) => a.localeCompare(b));
}

// One question per line: "Question | answer; other spelling" or "Question | A | B* | C | D". Tabs work too.
export function parseImport(text) {
  const good = [], bad = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const [prompt, ...rest] = line.split(line.includes('\t') ? '\t' : '|').map(s => s.trim());
    const cells = rest.filter(Boolean);
    if (!prompt || !cells.length) return bad.push(`Line ${i + 1}: no answer found`);
    if (cells.length === 1) return good.push({ type: 'text', prompt, answer: cells[0].replace(/^\*|\*$/g, '').trim() });
    const starred = cells.map((c, k) => /^\*|\*$/.test(c) ? k : -1).filter(k => k >= 0);
    if (starred.length !== 1) return bad.push(`Line ${i + 1}: mark exactly one option with *`);
    if (cells.length > 6) return bad.push(`Line ${i + 1}: at most 6 options`);
    good.push({ type: 'choice', prompt, options: cells.map(c => c.replace(/^\*|\*$/g, '').trim()), correct: starred[0] });
  });
  return { good, bad };
}

export const emojiOnly = s => /\p{Extended_Pictographic}/u.test(s || '') && !/[\p{L}\p{N}]/u.test(s);
