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
