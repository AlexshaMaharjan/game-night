import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

test('typed answers forgive typos but not wrong numbers', () => {
  assert(L.isMatch('Kathmndu', ['Kathmandu']));
  assert(L.isMatch('the lion king!', ['Lion King']));
  assert(L.isMatch('काठमाडौं', ['काठमाडौं']));
  assert(L.isMatch('beyonce', ['Beyoncé']));
  assert(!L.isMatch('1998', ['1997']));
  assert(!L.isMatch('', ['x']));
  assert(!L.isMatch('Goa', ['Doa']));
  assert(!L.isMatch('Pokhara', ['Kathmandu']));
});
test('answers per type', () => {
  assert(L.isRight({ type: 'choice', options: ['A', 'B'], correct: 1 }, 'B'));
  assert(!L.isRight({ type: 'choice', options: ['A', 'B'], correct: 1 }, 'A'));
  assert(L.isRight({ type: 'text', answer: 'Everest; Sagarmatha' }, 'sagarmatha'));
  assert(!L.isRight({ type: 'person', answer: 'Sita' }, 'Gita'), 'names are picked, never fuzzy');
  assert.equal(L.problem({ type: 'person', img: 'x' }), 'Choose who it is');
});
test('speed bonus', () => {
  assert.equal(L.answerPoints(10, 5, 1000, 1000, 21000), 15);
  assert.equal(L.answerPoints(10, 5, 11000, 1000, 21000), 13);
  assert.equal(L.answerPoints(10, 5, 22000, 1000, 21000), 10);
  assert.equal(L.answerPoints(10, 5, 0, 1000, 21000), 15);
});
test('team awards reach members once and do not double in the team total', () => {
  const players = { a: { team: 'x' }, b: { team: 'x' }, c: { team: 'y' } }, teams = { x: {}, y: {} };
  const teamScores = { x: { g1: { task1: 10 } } };
  const scores = { a: { g1: { tm_task1: 10 }, g2: { q1: 5, m: -2 } }, b: { g1: { tm_task1: 10 } }, gone: { g2: { m: 99 } } };
  assert.deepEqual(L.totals(players, teams, scores, teamScores), { p: { a: 13, b: 10, c: 0 }, t: { x: 13, y: 0 } });
  assert.deepEqual(L.totals(players, teams, scores, teamScores, 'g2'), { p: { a: 3, b: 0, c: 0 }, t: { x: 3, y: 0 } });
});
test('ranking shares ties and hides the host', () => {
  const r = L.ranking({ a: { name: 'A' }, b: { name: 'B' }, c: { name: 'C' }, h: { name: 'H', hidden: true } }, { a: 5, b: 9, c: 9, h: 50 });
  assert.deepEqual(r.map(x => [x.id, x.rank]), [['b', 1], ['c', 1], ['a', 3]]);
});
test('name options always include the right person', () => {
  const r = Array.from({ length: 25 }, (_, i) => 'P' + i);
  for (let i = 0; i < 50; i++) { const o = L.nameOptions(r, 'P7', 4); assert.equal(o.length, 4); assert(o.includes('P7')); assert.equal(new Set(o).size, 4); }
  assert.equal(L.nameOptions(r, 'P7', 0).length, 25);
});
test('import', () => {
  const { good, bad } = L.parseImport('# note\nCapital? | Rome | Paris* | Bern\nTallest?\tEverest; Sagarmatha\nbroken\nQ | a | b');
  assert.equal(good.length, 2); assert.equal(bad.length, 2);
  assert.equal(good[0].correct, 1); assert.equal(good[0].options[1], 'Paris'); assert.equal(good[1].type, 'text');
});
test('emoji prompts', () => { assert(L.emojiOnly('🦁👑')); assert(!L.emojiOnly('2 🍕')); assert(!L.emojiOnly('Hi')); });
test('names come from joined players and the host list, once each', () => {
  assert.deepEqual(L.peopleNames({ a: { name: 'silpi' }, b: { name: 'Dibas' } }, ['Silpi', 'Rita'], ''), ['Dibas', 'Rita', 'silpi']);
  assert.deepEqual(L.peopleNames({ a: { name: 'silpi' } }, null, 'Silpi'), ['Silpi'], 'a saved answer keeps its exact spelling');
  assert.deepEqual(L.peopleNames(null, null), []);
});
test('a round waits only for people who can answer', () => {
  const players = { a: {}, b: {}, off: {}, host: { hidden: true }, noPhone: { guest: true } }, online = { a: { t: true }, b: true, host: true };
  assert.deepEqual(L.waitingFor(players, online, null), ['a', 'b']);
  assert.deepEqual(L.waitingFor(players, online, { a: {} }), ['b']);
  assert.deepEqual(L.waitingFor(players, online, { a: {}, b: {} }), []);
});
test('time limits and unlimited points', () => {
  assert.equal(L.secondsFor({}, { seconds: 45 }), 45); assert.equal(L.secondsFor({ seconds: 0 }, { seconds: 45 }), 0); assert.equal(L.secondsFor({}, {}), 20);
  assert.equal(L.timeText(0), 'No limit'); assert.equal(L.timeText(90), '1 min 30 s');
  assert.equal(L.int('1000000'), 1000000); assert.equal(L.int('-5.4'), -5); assert.equal(L.int('abc'), 0); assert.equal(L.int(1e20), 1e12); assert.equal(L.fmt(-1234567), '−1,234,567');
});

const P = { a: { name: 'Asha' }, b: { name: 'Bikash' }, c: { name: 'Chandra' }, d: { name: 'Dipa' }, h: { name: 'Host', hidden: true } };
test('knockout: 0, 5, 10 and the winner gets the most', () => {
  let t = L.koNew({}, 1);
  assert.deepEqual(L.koLeft(t, P), ['a', 'b', 'c', 'd']);
  t = L.koOut(t, ['a'], L.koPoints(t, 1)); t = L.koOut(t, ['b', 'c'], L.koPoints(t, 2)); t = L.koWin(t, 'd');
  assert.deepEqual(L.koScores(t), { a: 0, b: 5, c: 5, d: 10 });
  assert.deepEqual(L.koLeft(t, P), []);
});
test('knockout: changing the steps keeps numbers the host typed', () => {
  let t = L.koOut(L.koNew({}, 1), ['a'], 0); t = L.koOut(t, ['b'], 50); t = L.koWin(L.koOut(t, ['c'], 10), 'd');
  const n = L.koSettle(t, { start: 10, step: 20 });
  assert.deepEqual(L.koScores(n), { a: 10, b: 50, c: 50, d: 70 });
  assert.deepEqual(L.koDiff(t, n, p => ({ a: 999, c: 10, d: 15 })[p]), { c: 50, d: 70 });
});
test('knockout: bringing someone back reopens the game and the empty round', () => {
  const t = L.koWin(L.koOut(L.koOut(L.koNew({}, 1), ['a', 'b'], 0), ['c'], 5), 'd'), n = L.koBack(t, 'c');
  assert.deepEqual(L.koLeft(n, P), ['c', 'd']); assert.equal(L.koRounds(n).length, 1);
  assert.deepEqual(L.koDiff(t, n, p => L.koScores(t)[p]), { c: null, d: null });
  assert.equal(L.koRounds(L.koBack(t, 'a')).length, 2);
});
test('knockout: people who do not play get nothing', () => {
  const t = L.koRest(L.koNew({}, 1), ['a']);
  assert.deepEqual(L.koLeft(t, P), ['b', 'c', 'd']); assert.deepEqual(L.koScores(t), {});
});
test('rounds that do not count leave player and team totals', () => {
  const games = { g: { skip: { r1: true } } }, s = { a: { g: { r1: 50, r2: 5, tm_r1: 7, tm_r2: 3 } } };
  assert.deepEqual(L.countedAll(s, games), { a: { g: { r2: 5, tm_r2: 3 } } });
  assert.equal(L.playerTotal(L.counted(s.a, games)), 8); assert.deepEqual(L.counted(undefined, games), {});
});
test('progress of questions and rounds', () => {
  const q = { kind: 'quiz' }, m = { kind: 'manual', tasks: { r1: {}, r2: { played: true }, r3: {} } };
  assert.deepEqual(L.progress('g', q, { quiz: { g: { x: {}, y: {} } }, labels: { g: { x: {}, gone: {} } } }), { played: 1, total: 2, finished: false });
  assert.equal(L.progress('g', q, { quiz: { g: { x: {} } }, labels: { g: { x: {} } } }).finished, true);
  assert.equal(L.progress('g', { ...q, finished: false }, { quiz: { g: { x: {} } }, labels: { g: { x: {} } } }).finished, false);
  assert.deepEqual(L.progress('g', m, { scores: { a: { g: { tm_r1: 4 } } } }), { played: 2, total: 3, finished: false });
});
test('viewer follows the game again when something new starts', () => {
  const live = { screen: 'quiz', act: 'g', qid: 'q1', startsAt: 1 }, v = { show: 'board', key: L.liveKey(live) };
  assert.equal(L.viewerMode(v, { ...live, status: 'reveal' }), 'board'); assert.equal(L.viewerMode(v, { ...live, qid: 'q2' }), 'live'); assert.equal(L.viewerMode(null, live), 'live');
});
test('same name twice is flagged', () => assert.deepEqual([...L.sameNames({ a: { name: 'Silpi' }, b: { name: 'silpi ' }, c: { name: 'AJ' } })].sort(), ['a', 'b']));
test('finishing order: first gets the most, last person is placed by itself', () => {
  let t = L.rkUpdate(L.koNew({}, 1), P, { places: ['c'] }); assert.deepEqual(L.rkScores(t), { c: 15 });
  t = L.rkUpdate(t, P, { places: ['c', 'a'] }); t = L.rkUpdate(t, P, { places: ['c', 'a', 'd'] });
  assert.equal(t.done, true); assert.deepEqual(L.rkScores(t), { c: 15, a: 10, d: 5, b: 0 });
  assert.deepEqual(L.rkScores(L.rkUpdate(t, { ...P, e: { name: 'Late' } }, { step: 10 })), { c: 30, a: 20, d: 10, b: 0 }); // joining later changes nothing
  const u = L.rkUpdate(t, P, { places: ['c', 'd', 'b'], done: null }, false); assert.equal(u.done, undefined); assert.deepEqual(L.rkLeft(u, P), ['a']);
});
test('finishing order: fewer players means fewer points, own numbers stay with the place', () => {
  const t = L.rkUpdate({ ...L.koNew({}, 1), places: ['a'], n: 4 }, P, { out: { b: 'none' } }); assert.deepEqual(L.rkScores(t), { a: 10 });
  assert.deepEqual(L.rkScores(L.rkUpdate(t, P, { own: { p1: 100 }, places: ['d', 'a'] })), { d: 100, a: 5, c: 0 });
  assert.deepEqual([1, 2, 3, 4, 11, 12, 21, 22, 113].map(L.ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '21st', '22nd', '113th']);
});
test('teams are even for any size', () => {
  assert.deepEqual(L.teamSizes(25, 10), [3, 3, 3, 3, 3, 2, 2, 2, 2, 2]); assert.equal(L.sizesText(25, 10), '5 with 3, 5 with 2'); assert.equal(L.sizesText(20, 10), '2 each');
  assert.equal(L.teamCount(25, 2), 12); assert.equal(L.teamCount(25, 10), 3); assert.equal(L.teamCount(24, 2), 12); assert.equal(L.teamCount(7, 3), 2); assert.equal(L.teamCount(3, 2), 2);
  for (let n = 2; n < 41; n++) {
    const ids = Array.from({ length: n }, (_, i) => 'p' + i);
    for (let k = 2; k <= n; k++) { const t = L.deal(ids, k), s = t.map(x => x.length); assert.equal(new Set(t.flat()).size, n); assert(Math.max(...s) - Math.min(...s) <= 1 && Math.min(...s) > 0); }
    for (let z = 2; z <= n; z++) { const k = L.teamCount(n, z); assert(k >= 2 && k <= n); if (n > 3) assert(!L.teamSizes(n, k).includes(1), `${n} people, ${z} per team`); }
  }
});
test('teams differ from shuffle to shuffle', () => { const ids = 'abcdefghijkl'.split(''); assert(new Set(Array.from({ length: 20 }, () => JSON.stringify(L.deal(ids, 6)))).size > 10); });
test('team answer is what most members said', () => {
  const q = { type: 'text', answer: 'Everest; Sagarmatha' }, a = { a: { v: 'K2', at: 1 }, b: { v: 'everst', at: 5 }, c: { v: 'Sagarmatha', at: 3 }, d: { v: 'Lhotse', at: 2 } };
  assert.deepEqual(L.teamVote(q, a, ['a', 'b', 'c', 'd']), { v: 'Sagarmatha', ok: true, at: 3, n: 2, of: 4 });
  assert.equal(L.teamVote(q, a, ['a', 'b']).v, 'K2'); assert.equal(L.teamVote(q, a, ['x']), null);
});
test('teams of one game, party teams and earlier teams', () => {
  const pl = { a: { name: 'A', team: 'p1' }, b: { name: 'B', team: 'p1' }, h: { name: 'H', hidden: true, team: 'p1' } }, party = { p1: { name: 'Red' }, p2: { name: 'Empty' } };
  assert.deepEqual(L.gameTeams({}, pl, party).p1.members, ['a', 'b']); assert.equal(L.gameTeams({}, pl, party).p2, undefined);
  const g = { by: 't', teams: { x: { name: 'T1', set: 0, members: { a: true, b: true } }, y: { name: 'T1', set: 1, members: { a: true, gone: true } }, z: { name: 'T2', set: 1, members: { b: true } } } };
  assert.deepEqual(L.sideMap(L.gameTeams(g, pl, party)), { a: 'y', b: 'z' }); assert.equal(L.slotSet('g', g, 'r1', { x: { g: { r1: 5 } } }), 0);
  assert.equal(L.matchWho(g, { out: { a: 'r1' } }, pl, party).by, 'p'); assert.equal(L.matchWho(g, {}, pl, party).by, 't'); assert.deepEqual(Object.keys(L.matchWho({ ...g, by: 'p' }, { places: ['x'], side: 't', set: 0 }, pl, party).who), ['x']);
  const sc = { a: { g: { tm_r1: 5, r2: 1 }, s: { q: 2 } }, b: { g: { tm_r1: 5 } } }, ts = { y: { g: { r1: 5 } } };
  assert.deepEqual(L.totals(pl, L.gameTeams(g, pl, party), sc, ts, 'g', { g }).t, { y: 6, z: 0 }); assert.equal(L.totals(pl, party, sc, ts, undefined, { g, s: {} }).t.p1, 13);
});
test('fair stars: every game is capped, one huge score cannot decide the night', () => {
  const s = L.fairGame({ kind: 'quiz' }, { a: 999999, b: 50, c: 40, d: 0 }, 10); assert.equal(s.a, 100); assert(s.b >= 33 && s.b <= 34); assert.equal(s.d, 0);
  assert.deepEqual(L.fairGame({ kind: 'rank' }, { a: 120, b: 60, c: 0 }, 1), { a: 60, b: 30, c: 0 });
  assert.deepEqual(L.fairGame({ kind: 'rank' }, { a: 12000, b: 6000, c: 0 }, 1), { a: 60, b: 30, c: 0 }); // the size of the numbers does not matter
  assert.equal(L.fairGame({ kind: 'buzz' }, { a: 10, b: 0 }, 1).a, 10); assert.equal(L.fairGame({ kind: 'buzz' }, { a: 10, b: 0 }, 20).a, 80); // one song is only a small part
  assert.deepEqual(L.fairGame({ kind: 'quiz' }, { a: 5, b: 5 }, 10), { a: 100, b: 100 }); assert.deepEqual(L.fairGame({ kind: 'quiz' }, { a: -5, b: 0 }, 10), { a: -50, b: 0 }); assert.deepEqual(L.fairGame({ kind: 'quiz' }, { a: 5 }, 10), { a: 100 });
});
test('stars of the night: host corrections, bonus, uncounted rounds, plain points', () => {
  const x = { players: { a: { name: 'A' }, b: { name: 'B' }, h: { hidden: true } }, games: { r: { kind: 'rank', tasks: { m: { done: true } } }, q: { kind: 'manual', worth: 30, turns: 2, tasks: { t1: {}, t2: {} }, skip: { t2: true } } }, scores: { a: { r: { m: 5 }, q: { t1: 4 } }, b: { r: { m: 0 } } } };
  assert.deepEqual(L.nightAll(x), { a: { r: 60, q: 15 }, b: {} });
  assert.deepEqual(L.nightAll({ ...x, fix: { a: { r: 7, bonus: -3 }, b: { r: 0 } } }), { a: { r: 7, q: 15, bonus: -3 }, b: { r: 0 } });
  assert.deepEqual(L.nightAll({ ...x, plain: true, fix: { a: { r: 7, bonus: 2 } } }), { a: { r: 5, q: 4, bonus: 2 }, b: {} });
  assert.deepEqual(L.teamStars({ a: { team: 't' }, b: { team: 't' } }, { t: {} }, { a: { r: 60 }, b: { r: 20 } }), { t: 40 });
});
test('host passwords need length, letters and numbers', () => { for (const p of ['1234', 'hostpassword', '1234567890', 'short1']) assert(!L.strongPassword(p), p); for (const p of ['lamplight2027', 'नमस्तेसाथी123']) assert(L.strongPassword(p), p); });
test('points below zero cost stars, but never more than half the game', () => {
  assert.deepEqual(L.fairGame({ kind: 'buzz' }, { a: 10, b: -5, c: 0 }, 1), { a: 10, b: -2, c: 0 }); assert.equal(L.fairGame({ kind: 'buzz' }, { a: 10, b: -9999, c: 0 }, 8).b, -40); assert.equal(L.fairGame({ kind: 'buzz' }, { a: 1000, b: -1, c: 0 }, 1).b, -1);
});
test('try-out and real game are kept apart', () => {
  const games = { t: { kind: 'rank', try: true, tasks: { m: { done: true } } }, r: { kind: 'rank', tasks: { m: { done: true } } } }, scores = { a: { t: { m: 5 }, r: { m: 3 } } }, fix = { a: { bonus: 2, tryBonus: 7 } }, players = { a: { name: 'A' } };
  const at = mode => { const g = L.inMode(games, mode); return L.nightAll({ players, games: g, scores: L.countedAll(scores, g), fix, plain: true, mode }); };
  assert.deepEqual(at('try'), { a: { t: 5, bonus: 7 } }); assert.deepEqual(at(undefined), { a: { r: 3, bonus: 2 } });
  assert.deepEqual(L.namesFor({ names: ['Nisha S', 'Nisha N'] }, { x: { name: 'Zed' } }, ['Old']), ['Nisha N', 'Nisha S']); assert.deepEqual(L.namesFor({}, { x: { name: 'Zed' } }, ['Old']), ['Old', 'Zed']);
});
test('questions answered aloud: list format and whose turn it is', () => {
  const { good, bad } = L.parseImport('Tallest mountain? | Everest; also Sagarmatha\nPick | A | B*', 'buzz'); assert.equal(bad.length, 0); assert.equal(good[0].type, 'buzz'); assert.equal(L.correctText(good[0]), 'Everest; also Sagarmatha'); assert.equal(good[1].type, 'choice'); assert.equal(L.problem(good[0]), '');
  const o = { b: 20, a: 10, gone: 5, c: 30 }, p = { a: {}, b: {}, c: {} }; assert.deepEqual(L.buzzOrder(o, p, {}).list.map(x => x.id + x.n), ['a1', 'b2', 'c3']); assert.equal(L.buzzOrder(o, p, { out: { a: true } }).next.id, 'b'); assert.equal(L.buzzOrder(o, p, { won: { id: 'a' } }).next, undefined); assert.equal(L.buzzOrder(null, p, null).next, undefined);
});
