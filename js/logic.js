// Pure helpers: no Firebase, no DOM. Covered by tests/logic.test.mjs.

// A host sees every answer, score and PIN, so a short PIN is not enough for a host.
export const strongPassword = p => p.length >= 10 && /\p{L}/u.test(p) && /\d/.test(p);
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
// `teams` may carry their own member lists (teams made for one game). Otherwise a player's `team` decides.
export function totals(players, teams, scores, teamScores, onlyAct, games) {
  const p = {}, t = {}, side = sideMap(teams);
  for (const id in teams || {}) t[id] = Object.entries(teamScores?.[id] || {}).reduce((n, [act, slots]) => onlyAct ? act === onlyAct ? n + gameTotal(slots) : n : games?.[act]?.teams ? n : n + gameTotal(slots), 0);
  for (const id in players || {}) {
    p[id] = playerTotal(scores?.[id], onlyAct);
    const team = side[id] || players[id].team;
    if (!(team in t)) continue;
    for (const [act, slots] of Object.entries(scores?.[id] || {}))
      if (!onlyAct || act === onlyAct) t[team] += gameTotal(slots, !!onlyAct || !games?.[act]?.teams); // shares are already in the team's own score, unless other teams played that game
  }
  return { p, t };
}

// Fair scoring. Points inside a game only decide how well somebody did in that game. Every game then gives at most `worth` night points,
// so 5 songs, 44 questions or one long round weigh the same however big their own numbers are.
// Skill games are worth 100 and games of luck less. `turns` is how much has to be played before a game gives its full worth.
export const FAIR = { quiz: { worth: 100, turns: 10 }, kid: { worth: 100, turns: 6 }, buzz: { worth: 80, turns: 8 }, manual: { worth: 100, turns: 3 }, out: { worth: 60, turns: 1 }, rank: { worth: 60, turns: 1 } };
export const worthOf = g => g?.worth ?? FAIR[g?.kind]?.worth ?? 100;
export const turnsOf = g => Math.max(1, g?.turns ?? FAIR[g?.kind]?.turns ?? 1);
// Half for the place, half for the points compared with the best. One lucky or huge score can win a game but never the whole night.
export function fairShare(points) {
  const all = Object.values(points), best = Math.max(0, ...all), size = Math.max(1, ...all.map(Math.abs)), out = {};
  for (const [id, x] of Object.entries(points)) {
    const above = all.filter(y => y > x).length;
    out[id] = x > 0 ? (1 - above / Math.max(1, all.length - 1)) / 2 + x / best / 2 : x / size / 2; // below zero costs stars too, at most half of what the game can give
  }
  return out;
}
export function fairGame(g, points, played) {
  const worth = worthOf(g) * Math.min(1, played / turnsOf(g));
  return Object.fromEntries(Object.entries(fairShare(points)).map(([id, x]) => [id, x < 0 && worth ? Math.min(-1, Math.round(x * worth)) : Math.round(x * worth)]));
}

// Stars of the night for everyone: { player: { game: stars, bonus } }. The host can fix the stars of one player in one game or add a bonus.
// `plain` switches fair scoring off, then every point simply counts as it is.
export function nightAll({ players, games, scores, teamScores, quiz, labels, fix, plain, mode }) {
  const out = {}, on = Object.keys(players || {}).filter(p => !players[p].hidden);
  for (const p of on) out[p] = {};
  for (const [id, g] of Object.entries(games || {})) {
    const points = Object.fromEntries(on.map(p => [p, gameTotal(scores?.[p]?.[id])]));
    let stars = points;
    if (!plain) {
      const counts = Object.keys(g.skip || {}).length ? { ...g, tasks: Object.fromEntries(Object.entries(g.tasks || {}).filter(([t]) => !g.skip[t])) } : g;
      const shown = g.skip && labels?.[id] ? { ...labels, [id]: Object.fromEntries(Object.entries(labels[id]).filter(([q]) => !g.skip[q])) } : labels;
      stars = fairGame(g, points, Math.max(1, progress(id, counts, { quiz, labels: shown, scores, teamScores }).played));
    }
    for (const p of on) { const v = (!plain ? fix?.[p]?.[id] : undefined) ?? stars[p]; if (v || fix?.[p]?.[id] === 0) out[p][id] = v; }
  }
  for (const p of on) if (fix?.[p]?.[bonusKey(mode)]) out[p].bonus = fix[p][bonusKey(mode)];
  return out;
}
// Two separate worlds: games marked `try` are for the try-out, all others are the real game. Each keeps its own questions, answers and points.
// Songs: 1 point for the name, 1 more for the artist, 1 less for a wrong answer, unless the host sets other numbers.
// Older numbers stored as points, bonus and wrong are ignored on purpose.
export const songRules = g => g.kind !== 'buzz' ? g : { ...g, points: g.songPts ?? 1, bonus: g.artistPts ?? 1, wrong: g.minusPts ?? 1,
  ...(g.tasks ? { tasks: Object.fromEntries(Object.entries(g.tasks).map(([k, t]) => [k, { ...t, points: t.songPts ?? g.songPts ?? 1 }])) } : {}) };
export const inMode = (games, mode) => Object.fromEntries(Object.entries(games || {}).filter(([, g]) => !!g.try === (mode === 'try')).map(([k, g]) => [k, songRules(g)]));
export const bonusKey = mode => mode === 'try' ? 'tryBonus' : 'bonus';
export const nightTotal = n => Object.values(n || {}).reduce((a, b) => a + b, 0);
// A team's stars are the average of its members, so a bigger team has no advantage.
export const teamStars = (players, teams, night) => Object.fromEntries(Object.entries(teams || {}).map(([id, t]) => {
  const m = (t.members || Object.keys(players).filter(p => players[p].team === id)).filter(p => night[p]);
  return [id, m.length ? Math.round(m.reduce((n, p) => n + nightTotal(night[p]), 0) / m.length) : 0];
}));

// Teams. A game can have its own teams: activities/{game}/teams/{id} = { name, color, order, set, members: {player: true} }.
// Without them it uses the party teams. A shuffle after points were given starts a new `set`, so earlier rounds keep the teams that played them.
export const byName = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
export const currentSet = g => Math.max(0, ...Object.values(g?.teams || {}).map(t => t.set || 0));
export const slotSet = (id, g, slot, teamScores) => g?.tasks?.[slot]?.set
  ?? Object.entries(g?.teams || {}).find(([t]) => teamScores?.[t]?.[id]?.[slot] !== undefined)?.[1].set ?? currentSet(g);
export function gameTeams(g, players, party, set) {
  const own = g?.teams, out = {}, on = p => players?.[p] && !players[p].hidden;
  for (const [id, t] of Object.entries(own || party || {})) {
    if (own && (t.set || 0) !== (set ?? currentSet(g))) continue;
    const members = (own ? Object.keys(t.members || {}) : Object.keys(players || {}).filter(p => players[p].team === id)).filter(on);
    if (members.length) out[id] = { emoji: 'users', name: t.name, color: t.color, order: t.order, members };
  }
  return out;
}
export const sideMap = teams => Object.fromEntries(Object.entries(teams || {}).flatMap(([id, t]) => (t.members || []).map(p => [p, id])));
// A knockout or finishing order that already started keeps its players or teams, even if the host switches the game afterwards.
export function matchWho(g, t, players, party) {
  const started = !!(t?.out || t?.places || t?.rounds), team = started ? t.side === 't' : g?.by === 't';
  return { by: team ? 't' : 'p', who: team ? gameTeams(g, players, party, started ? t.set : undefined) : players };
}
// Even teams: sizes never differ by more than one. For "people per team" the count that comes closest wins, and nobody ends up alone if a slightly bigger team is as close.
export const teamSizes = (n, k) => Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
export function teamCount(n, size) {
  const off = k => Math.max(...teamSizes(n, k).map(x => Math.abs(x - size))), low = Math.max(2, Math.floor(n / size)), high = Math.max(2, Math.ceil(n / size));
  return Math.min(Math.max(2, n), off(high) < off(low) ? high : low);
}
export const deal = (ids, k, rnd) => { const teams = Array.from({ length: k }, () => []); shuffle(ids, rnd).forEach((p, i) => teams[i % k].push(p)); return teams; };
export function sizesText(n, k) {
  const c = new Map(); teamSizes(n, k).filter(Boolean).forEach(x => c.set(x, (c.get(x) || 0) + 1));
  return c.size === 1 ? `${[...c.keys()][0]} each` : [...c].map(([x, m]) => `${m} with ${x}`).join(', ');
}
// The answer most members gave. With equal votes the one that came first counts. All accepted spellings are one answer.
export function teamVote(q, answers, members) {
  const groups = new Map(); let of = 0;
  for (const p of members) {
    const a = answers?.[p]; if (!a) continue;
    const ok = isRight(q, a.v), key = ok ? '' : norm(a.v) || a.v, x = groups.get(key) || { v: a.v, ok, at: a.at, n: 0 };
    if (a.at < x.at) { x.at = a.at; x.v = a.v; }
    x.n++; of++; groups.set(key, x);
  }
  const best = [...groups.values()].sort((a, b) => b.n - a.n || a.at - b.at)[0];
  return best ? { ...best, of } : null;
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
    .sort((a, b) => b.pts - a.pts || byName(a.name, b.name));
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

// A game with its own name list offers only those names. Otherwise everyone who joined is included.
export const namesFor = (g, players, roster, ...extra) => g?.names ? peopleNames({}, g.names, ...extra) : peopleNames(players, roster, ...extra);

export function nameOptions(roster, correct, limit) {
  const others = [...new Set(roster || [])].filter(n => n && n !== correct);
  const picked = limit ? shuffle(others).slice(0, limit - 1) : others;
  return [...picked, correct].sort((a, b) => a.localeCompare(b));
}

// One question per line: "Question | answer; other spelling" or "Question | A | B* | C | D". Tabs work too.
// `single` is what a line with only one answer becomes: typed on the phone, or said aloud after buzzing.
export function parseImport(text, single = 'text') {
  const good = [], bad = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const [prompt, ...rest] = line.split(line.includes('\t') ? '\t' : '|').map(s => s.trim());
    const cells = rest.filter(Boolean);
    if (!prompt || !cells.length) return bad.push(`Line ${i + 1}: no answer found`);
    if (cells.length === 1) return good.push({ type: single, prompt, answer: cells[0].replace(/^\*|\*$/g, '').trim() });
    const starred = cells.map((c, k) => /^\*|\*$/.test(c) ? k : -1).filter(k => k >= 0);
    if (starred.length !== 1) return bad.push(`Line ${i + 1}: mark exactly one option with *`);
    if (cells.length > 6) return bad.push(`Line ${i + 1}: at most 6 options`);
    good.push({ type: 'choice', prompt, options: cells.map(c => c.replace(/^\*|\*$/g, '').trim()), correct: starred[0] });
  });
  return { good, bad };
}

// Rounds, songs and questions the host marked "does not count". Points stay stored but leave every total.
export const slotOf = s => s.replace(/^tm_/, '');
export const counted = (acts, games) => Object.fromEntries(Object.entries(acts || {}).filter(([act]) => !games || games[act]).map(([act, slots]) => {
  const skip = games?.[act]?.skip;
  return [act, skip ? Object.fromEntries(Object.entries(slots).filter(([s]) => !skip[slotOf(s)])) : slots];
}));
export const countedAll = (all, games) => Object.fromEntries(Object.entries(all || {}).map(([who, acts]) => [who, counted(acts, games)]));

// How far a game is. Questions count once their result was shown, rounds once somebody has points or the host moved on.
// Games the host scores by tapping names: who is out, or who finished next.
export const byTap = g => g?.kind === 'out' || g?.kind === 'rank';
export const autoScored = g => g.kind === 'quiz' || g.kind === 'kid';
export function progress(id, g, { quiz, labels, scores, teamScores } = {}) {
  let ids, isPlayed;
  if (autoScored(g)) { ids = Object.keys(quiz?.[id] || {}); isPlayed = q => !!labels?.[id]?.[q]; }
  else {
    const used = new Set();
    for (const all of [scores, teamScores]) for (const who in all || {}) for (const s in all[who]?.[id] || {}) used.add(slotOf(s));
    ids = Object.keys(g.tasks || {}); isPlayed = t => !!(g.tasks[t].played || g.tasks[t].done || g.tasks[t].rounds || g.tasks[t].places || used.has(t));
  }
  const played = ids.filter(isPlayed).length, total = ids.length;
  return { played, total, finished: g.finished ?? (autoScored(g) && total > 0 && played >= total) };
}

// Who buzzed, fastest first. `next` is whose turn it is: the fastest one who has not answered wrong yet.
export function buzzOrder(order, players, buzz) {
  const list = Object.entries(order || {}).filter(([p]) => players[p]).sort((a, b) => a[1] - b[1]).map(([id, at], i) => ({ id, at, n: i + 1, out: !!buzz?.out?.[id] }));
  return { list, next: buzz?.won ? undefined : list.find(x => !x.out) };
}

// The viewer goes back to the running game by itself as soon as the host starts something new.
export const liveKey = l => [l?.screen, l?.act, l?.qid, l?.startsAt, l?.buzz?.id].map(x => x ?? '').join('/');
export const viewerMode = (viewer, live) => viewer?.show && viewer.key === liveKey(live) ? viewer.show : 'live';

export function sameNames(players) {
  const seen = new Map(), twice = new Set();
  for (const [id, p] of Object.entries(players || {})) {
    const k = norm(p.name) || p.name;
    if (seen.has(k)) { twice.add(id); twice.add(seen.get(k)); } else seen.set(k, id);
  }
  return twice;
}

// Knockout. One match = { title, order, start, step, rounds: {r1: {n, points, own}}, out: {player: 'r1' or 'none'}, winner, winPoints, done }.
// Out in round 1 gives `start`, every later round `step` more, and the winner gets one step more than the last round.
export const koPoints = (t, n) => int((t.start ?? 0) + (t.step ?? 5) * (n - 1));
export const koNew = (g, n) => ({ title: `Game ${n}`, order: n, start: g.start ?? 0, step: g.step ?? 5 });
export const koRounds = t => Object.entries(t.rounds || {}).map(([id, r]) => ({ id, ...r })).sort((a, b) => a.n - b.n);
export const koLeft = (t, players) => t.done ? [] : Object.entries(players || {}).filter(([id, p]) => !p.hidden && !t.out?.[id])
  .sort((a, b) => byName(a[1].name, b[1].name)).map(([id]) => id);
export function koOut(t, ids, points) {
  const n = koRounds(t).length + 1, id = `r${n}`, out = { ...t.out };
  ids.forEach(p => { out[p] = id; });
  return { ...t, out, rounds: { ...t.rounds, [id]: { n, points, ...(points === koPoints(t, n) ? {} : { own: true }) } } };
}
export const koWin = (t, id) => ({ ...t, winner: id, winPoints: koPoints(t, koRounds(t).length + 1), done: true });
export const koRest = (t, ids) => ({ ...t, out: { ...t.out, ...Object.fromEntries(ids.map(p => [p, 'none'])) } });
export function koBack(t, id) {
  const { winner, winPoints, winOwn, done, ...rest } = t, out = { ...t.out }, rounds = { ...t.rounds };
  delete out[id];
  for (const r of koRounds(t).reverse()) { if (Object.values(out).includes(r.id)) break; delete rounds[r.id]; } // empty last rounds are played again
  return { ...rest, out, rounds };
}
export function koSettle(t, change) {
  const next = { ...t, ...change, rounds: {} };
  for (const { id, ...r } of koRounds(t)) next.rounds[id] = r.own ? r : { ...r, points: koPoints(next, r.n) };
  if (t.winner && !t.winOwn) next.winPoints = koPoints(next, koRounds(t).length + 1);
  return next;
}
export const koSetPoints = (t, id, points) => id === 'win' ? { ...t, winPoints: points, winOwn: true } : { ...t, rounds: { ...t.rounds, [id]: { ...t.rounds[id], points, own: true } } };
export function koScores(t) {
  const s = {};
  for (const [p, r] of Object.entries(t?.out || {})) if (t.rounds?.[r]) s[p] = t.rounds[r].points;
  if (t?.winner) s[t.winner] = t.winPoints || 0;
  return s;
}
// Only touches scores that change. A number the host typed for one person is kept, unless that person is back in.
export function koDiff(old, next, current, score = koScores) {
  const a = score(old), b = score(next), up = {};
  for (const p of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[p] === b[p]) continue;
    if (b[p] === undefined) up[p] = null; else if ((current(p) || 0) === (a[p] || 0)) up[p] = b[p] || null;
  }
  return up;
}

// Finishing order. One match = { title, order, start, step, places: [first, second, ...], out: {player: 'none'}, own: {p1: points}, n, done }.
// Last place gives `start` and every better place `step` more. `n` is how many people are in the match.
export const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export const rkLeft = (t, players) => koLeft(t, players).filter(p => !(t.places || []).includes(p));
export const rkPoints = (t, place) => t.own?.['p' + place] ?? int((t.start ?? 0) + (t.step ?? 5) * Math.max(0, (t.n || 0) - place));
export const rkScores = t => Object.fromEntries((t?.places || []).map((p, i) => [p, rkPoints(t, i + 1)]));
// `auto` places the last person by themselves. It is off when the host takes someone out of the order again.
export function rkUpdate(t, players, change, auto = true) {
  const { done, ...next } = { ...t, ...change };
  next.places = (next.places || []).filter(p => players[p]);
  if (done) return { ...next, n: t.n || next.places.length, done };
  const left = rkLeft(next, players);
  if (auto && next.places.length && left.length === 1) next.places.push(left.pop());
  next.n = next.places.length + left.length;
  return next.places.length && !left.length ? { ...next, done: true } : next;
}

export const emojiOnly = s => /\p{Extended_Pictographic}/u.test(s || '') && !/[\p{L}\p{N}]/u.test(s);
