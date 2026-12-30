import { useEffect, useRef } from '../vendor/preact-htm.js';
import { useDb, read, patch, now } from './store.js';
import { isRight, answerPoints, correctText, nameOptions } from './logic.js';
import { run } from './ui.js';

export const sorted = map => Object.entries(map || {}).map(([id, x]) => ({ id, ...x })).sort((a, b) => a.order - b.order);

export async function startQuestion(act, game, qid, quiz, roster, scores) {
  const list = sorted(quiz), q = quiz[qid], seconds = q.seconds || game.seconds || 20;
  const options = q.type === 'choice' ? q.options.filter(Boolean) : q.type === 'person' ? nameOptions(roster, q.answer, game.limit) : null;
  const up = { [`answers/${act}/${qid}`]: null, [`labels/${act}/${qid}`]: null };
  for (const p in scores || {}) if (scores[p][act]?.[qid] !== undefined) up[`scores/${p}/${act}/${qid}`] = null;
  const startsAt = now() + 3000;
  up.live = { screen: 'quiz', act, qid, n: list.findIndex(x => x.id === qid) + 1, total: list.length, type: q.type, prompt: q.prompt || '', img: q.img || null,
    options, points: q.points ?? game.points, status: 'open', startsAt, endsAt: startsAt + seconds * 1000, count: 0 };
  await patch(up);
}

// Closes the question first, then reads the answers, so a last-moment answer is never missed.
export async function reveal(live) {
  const { act, qid } = live;
  await patch({ 'live/status': 'locked' });
  const [answers, q, game] = await Promise.all([read(`answers/${act}/${qid}`), read(`quiz/${act}/${qid}`), read(`activities/${act}`)]);
  const correct = correctText(q), dist = (live.options || []).map(() => 0), up = {};
  let right = 0;
  for (const [uid, a] of Object.entries(answers || {})) {
    const ok = isRight(q, a.v), i = (live.options || []).indexOf(a.v);
    if (i >= 0) dist[i]++;
    if (ok) right++;
    up[`scores/${uid}/${act}/${qid}`] = ok ? answerPoints(q.points ?? game.points ?? 10, game.speed || 0, a.at, live.startsAt, live.endsAt) : null;
  }
  up[`labels/${act}/${qid}`] = { n: live.n, prompt: q.prompt || '', correct };
  Object.assign(up, { 'live/correct': correct, 'live/dist': dist, 'live/right': right, 'live/count': Object.keys(answers || {}).length, 'live/status': 'reveal' });
  await patch(up);
}

// Runs on the host's screen: counts answers and shows the result as soon as time is up.
export function LiveDriver() {
  const live = useDb('live') || {}, open = live.screen === 'quiz' && live.status === 'open';
  const answers = useDb(open ? `answers/${live.act}/${live.qid}` : null), count = Object.keys(answers || {}).length;
  const latest = useRef(live); latest.current = live;
  useEffect(() => { if (open && answers !== undefined && count !== live.count) patch({ 'live/count': count }).catch(() => {}); }, [open, count, live.count]);
  useEffect(() => {
    if (!open) return;
    const check = () => { const l = latest.current; if (l.status === 'open' && now() > l.endsAt + 1100) { clearInterval(i); run(reveal(l)); } };
    const i = setInterval(check, 250);
    return () => clearInterval(i);
  }, [open, live.qid, live.startsAt]);
  return null;
}
