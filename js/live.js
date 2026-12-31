import { useEffect, useRef } from '../vendor/preact-htm.js';
import { useDb, read, patch, now, newId } from './store.js';
import { inMode, countedAll, nightAll, isRight, answerPoints, correctText, nameOptions, waitingFor, secondsFor, currentSet, teamVote } from './logic.js';
import { run } from './ui.js';

export const sorted = map => Object.entries(map || {}).map(([id, x]) => ({ id, ...x })).sort((a, b) => a.order - b.order);

// Only the games of the current mode, so the try-out never touches the real game.
export function useGames() {
  const games = useDb('activities'), settings = useDb('settings');
  return games === undefined || settings === undefined ? undefined : inMode(games, settings?.mode);
}

// `sides` is {player: team} when the question is played in teams. It is fixed at the start, so a shuffle cannot change an open question.
export async function startQuestion(act, game, qid, quiz, roster, { scores, teamScores, players }, sides) {
  const list = sorted(quiz), q = quiz[qid], seconds = secondsFor(q, game);
  const options = q.type === 'choice' ? q.options.filter(Boolean) : q.type === 'person' ? nameOptions(roster, q.answer, game.limit) : null;
  const up = { [`answers/${act}/${qid}`]: null, [`labels/${act}/${qid}`]: null, [`activities/${act}/skip/${qid}`]: null };
  for (const p in scores || {}) for (const s of [qid, 'tm_' + qid]) if (scores[p][act]?.[s] !== undefined) up[`scores/${p}/${act}/${s}`] = null;
  for (const t in teamScores || {}) if (teamScores[t][act]?.[qid] !== undefined) up[`teamScores/${t}/${act}/${qid}`] = null;
  for (const p in players || {}) up[`said/${p}/${act}/${qid}`] = null;
  const startsAt = now() + 3000;
  up.live = { screen: 'quiz', act, qid, n: list.findIndex(x => x.id === qid) + 1, total: list.length, type: q.type, prompt: q.prompt || '', img: q.img || null,
    options, points: q.points ?? game.points, status: 'open', startsAt, seconds, noLimit: seconds ? null : true, endsAt: startsAt + (seconds || 86400) * 1000, count: 0,
    sides: sides || null, set: sides ? currentSet(game) : null, buzz: q.type === 'buzz' ? { id: newId(), open: true } : null };
  await patch(up);
}

// The end of a question that was answered aloud. `win` is { id, pts, team } or null when nobody knew it. The host gives the points.
export const buzzResult = (live, q, win) => ({ [`labels/${live.act}/${live.qid}`]: { n: live.n, prompt: q.prompt || '', correct: correctText(q), buzz: true, ...(live.sides ? { side: 't', set: live.set || 0 } : {}) },
  'live/correct': correctText(q), 'live/right': win ? 1 : 0, 'live/buzz/open': false, 'live/buzz/won': win, 'live/status': 'reveal' });

// Closes the question first, then reads the answers, so a last-moment answer is never missed.
export async function reveal(live) {
  const { act, qid, sides } = live;
  if (live.type === 'buzz') { const q = await read(`quiz/${act}/${qid}`); return patch(q ? buzzResult(live, q, null) : { live: { screen: 'lobby' } }); }
  await patch({ 'live/status': 'locked' });
  const [answers, q, game] = await Promise.all([read(`answers/${act}/${qid}`), read(`quiz/${act}/${qid}`), read(`activities/${act}`)]);
  if (!q || !game) return patch({ live: { screen: 'lobby' } }); // deleted while it was open
  const correct = correctText(q), dist = (live.options || []).map(() => 0), up = {}, teams = {};
  const worth = at => answerPoints(q.points ?? game.points ?? 10, live.noLimit ? 0 : game.speed || 0, at, live.startsAt, live.startsAt + (live.seconds || 20) * 1000);
  let right = 0;
  for (const [uid, a] of Object.entries(answers || {})) {
    const i = (live.options || []).indexOf(a.v); if (i >= 0) dist[i]++;
    if (sides?.[uid]) continue;
    const ok = isRight(q, a.v); if (ok) right++;
    up[`scores/${uid}/${act}/${qid}`] = ok ? worth(a.at) : null;
  }
  for (const [uid, t] of Object.entries(sides || {})) (teams[t] ||= []).push(uid);
  for (const [t, members] of Object.entries(teams)) {
    const vote = teamVote(q, answers, members), pts = vote?.ok ? worth(vote.at) || null : null;
    if (vote?.ok) right++;
    up[`teamScores/${t}/${act}/${qid}`] = pts;
    for (const p of members) { up[`scores/${p}/${act}/tm_${qid}`] = pts; up[`said/${p}/${act}/${qid}`] = vote && { v: vote.v, n: vote.n, of: vote.of }; }
  }
  up[`labels/${act}/${qid}`] = { n: live.n, prompt: q.prompt || '', correct, ...(sides ? { side: 't', set: live.set || 0 } : {}) };
  Object.assign(up, { 'live/correct': correct, 'live/dist': dist, 'live/right': right, 'live/count': Object.keys(answers || {}).length, 'live/status': 'reveal' });
  await patch(up);
}

// Runs on every screen where the host is logged in. Ends a question when time is up or as soon as everyone has answered.
export function LiveDriver() {
  const live = useDb('live') || {}, open = live.screen === 'quiz' && live.status === 'open';
  const aloud = live.type === 'buzz', answers = useDb(open ? (aloud ? `buzz/${live.buzz?.id}` : `answers/${live.act}/${live.qid}`) : null), players = useDb('players'), online = useDb('online');
  const count = Object.keys(answers || {}).length, waiting = waitingFor(players, online, answers).length;
  const ready = open && answers !== undefined && !!players && online !== undefined, allIn = ready && !aloud && count > 0 && !waiting;
  const latest = useRef(live), buzzed = useRef(0); latest.current = live; buzzed.current = aloud ? count : 0;
  const finish = () => { if (latest.current.status === 'open' && !buzzed.current) run(reveal(latest.current)); };
  useEffect(() => { if (ready && (count !== live.count || waiting !== live.waiting)) patch({ 'live/count': count, 'live/waiting': waiting }).catch(() => {}); }, [ready, count, waiting, live.count, live.waiting]);
  // The first buzz stops the clock. Whoever buzzed can answer in peace, and the host decides what comes next.
  useEffect(() => { if (ready && aloud && count > 0 && !live.stopped) patch({ 'live/stopped': true, 'live/noLimit': true, 'live/endsAt': now() + 86400000 }).catch(() => {}); }, [ready, aloud, count > 0, live.stopped]);
  useEffect(() => {
    if (!allIn) return;
    const t = setTimeout(finish, 300);
    return () => clearTimeout(t);
  }, [allIn, live.qid, live.startsAt]);
  useEffect(() => {
    if (!open) return;
    const i = setInterval(() => { if (now() > latest.current.endsAt + 1100) { clearInterval(i); finish(); } }, 250);
    return () => clearInterval(i);
  }, [open, live.qid, live.startsAt]);
  const ticking = live.screen === 'game' && live.buzz?.open && !!live.timer; // time up also locks the buzzers
  useEffect(() => {
    if (!ticking) return;
    const i = setInterval(() => { if (now() > (latest.current.timer?.endsAt ?? Infinity)) { clearInterval(i); patch({ 'live/buzz/open': false }).catch(() => {}); } }, 250);
    return () => clearInterval(i);
  }, [ticking, live.buzz?.id, live.timer?.endsAt]);
  return null;
}

// Players cannot see other people's points, so the host's screen works out the stars and gives each player only their own.
export function StarKeeper() {
  const [players, games, scores, teamScores, quiz, labels, fix, settings, night] = ['players', 'activities', 'scores', 'teamScores', 'quiz', 'labels', 'fix', 'settings', 'night'].map(p => p === 'activities' ? useGames() : useDb(p));
  const ready = [players, games, scores, teamScores, quiz, labels, fix, settings, night].every(x => x !== undefined) && players && games;
  const want = ready ? nightAll({ players, games, scores: countedAll(scores, games), teamScores: countedAll(teamScores, games), quiz, labels, fix, plain: settings?.plain, mode: settings?.mode }) : null;
  const up = {};
  if (ready) for (const p of new Set([...Object.keys(want), ...Object.keys(night || {})])) if (!same(want[p], night?.[p])) up[`night/${p}`] = want[p] && Object.keys(want[p]).length ? want[p] : null;
  const key = JSON.stringify(up);
  useEffect(() => { if (key === '{}') return; const t = setTimeout(() => patch(JSON.parse(key)).catch(() => {}), 120); return () => clearTimeout(t); }, [key]);
  return null;
}
const same = (a = {}, b = {}) => { const k = Object.keys(a || {}), n = Object.keys(b || {}); return k.length === n.length && k.every(x => a[x] === b[x]); };
