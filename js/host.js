import { createContext, useContext, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { html, Garland, Modal, Field, Seg, Photo, Prompt, Countdown, Timer, QR, joinUrl, LETTERS, AVATARS, GAME_ICONS, Ico, IconPick, Stars, NewPassword, PASSWORD_RULE, ask, toast, run, plural, signed } from './ui.js';
import { useDb, patch, newId, now, logout, changePassword, read } from './store.js';
import { sorted, startQuestion, reveal, buzzResult, useGames } from './live.js';
import { totals, ranking, isRight, correctText, problem, parseImport, shuffle, norm, gameTotal, peopleNames, waitingFor, secondsFor, timeText, int, fmt, autoScored, countedAll, progress, slotOf, liveKey, viewerMode, sameNames,
  koPoints, koNew, koRounds, koLeft, koOut, koWin, koRest, koBack, koSettle, koSetPoints, koScores, koDiff, byTap, ordinal, rkLeft, rkPoints, rkScores, rkUpdate,
  byName, currentSet, slotSet, gameTeams, sideMap, matchWho, teamCount, teamSizes, sizesText, deal, teamVote, nightAll, nightTotal, teamStars, namesFor, bonusKey, buzzOrder, worthOf, turnsOf, strongPassword } from './logic.js';
import { Preview } from './tv.js';
import { iconOf } from './icons.js';

const Ctx = createContext();
const useHost = () => useContext(Ctx);
const save = up => run(patch(up));
const isQuiz = autoScored;
const KINDS = { quiz: 'Quiz, scored automatically', kid: 'Photo guessing, scored automatically', buzz: 'Buzzer, you judge', manual: 'You enter the points', out: 'Knockout, tap who is out', rank: 'Finishing order, tap who is done' };
const COLORS = ['#ff7a6b', '#7fb0ff', '#ffc233', '#5ed6a0', '#d79bff'], teamColor = i => COLORS[i] || `hsl(${(i * 47 + 200) % 360} 75% 74%)`;
const playing = players => Object.keys(players).filter(p => !players[p].hidden);

export function Host({ uid, me }) {
  const [tab, setTab] = useState('games'), [open, setOpen] = useState(null);
  const ctx = { uid, me, live: useDb('live') || {}, players: useDb('players') || {}, teams: useDb('teams') || {}, games: useGames() || {},
    scores: useDb('scores') || {}, teamScores: useDb('teamScores') || {}, labels: useDb('labels') || {}, online: useDb('online') || {},
    hosts: useDb('hosts') || {}, secret: useDb('secret') || {}, quiz: useDb('quiz') || {}, viewer: useDb('viewer'), logins: useDb('logins') || {}, setOpen };
  ctx.valid = countedAll(ctx.scores, ctx.games); ctx.validTeams = countedAll(ctx.teamScores, ctx.games); // without rounds that do not count
  ctx.fix = useDb('fix') || {}; const settings = useDb('settings') || {}; ctx.plain = !!settings.plain; ctx.mode = settings.mode === 'try' ? 'try' : 'real'; 
  ctx.night = nightAll({ ...ctx, scores: ctx.valid, teamScores: ctx.validTeams });
  const go = t => { setTab(t); setOpen(null); };
  useEffect(() => { scrollTo(0, 0); }, [tab, open]);
  const game = ctx.games[open];
  return html`<${Ctx.Provider} value=${ctx}><div class="phone host">
    <header class="top"><span class="face"><${Ico} of="sliders" /></span><button class="now" disabled=${!ctx.games[ctx.live.act]} onClick=${() => { setTab('games'); setOpen(ctx.live.act); }}><b>Host${ctx.mode === 'try' && html` <em class="pill try">Try-out</em>`}</b><small>${onScreen(ctx)}</small></button>
      ${ctx.live.screen !== 'lobby' && html`<button class="btn small ghost" onClick=${() => save({ live: { screen: 'lobby' } })}>Back to lobby</button>`}</header><${Garland} />
    <main>${tab === 'games' ? (game ? html`<${Game} key=${open} id=${open} g=${game} />` : html`<${Games} />`)
      : tab === 'present' ? html`<${Present} />` : tab === 'scores' ? html`<${Overview} />` : tab === 'people' ? html`<${People} />` : html`<${Setup} />`}</main>
    <nav class="tabs">${[['games', 'controller', 'Games'], ['present', 'tv', 'Present'], ['scores', 'star', 'Scores'], ['people', 'users', 'People'], ['setup', 'gear', 'Setup']].map(([k, e, t]) =>
      html`<button aria-current=${tab === k} onClick=${() => go(k)}><${Ico} of=${e} /><span>${t}</span></button>`)}</nav></div><//>`;
}
const onScreen = ({ live, games }) => live.screen === 'podium' ? 'Phones show the winners' : live.status === 'open' && live.type === 'buzz' ? `Buzzers open · ${live.count || 0} buzzed` : live.status === 'open' ? `Question open · ${live.count || 0} in, ${live.waiting || 0} to go` : games[live.act] ? `Phones show ${games[live.act].title}` : 'Phones show the lobby';

const statusOf = (g, live) => { const on = live.act === g.id && live.screen !== 'podium'; return on ? ['On screens', 'on'] : g.finished ? ['Finished', 'done'] : g.played ? ['Started', ''] : ['Not started', '']; };
const withProgress = ctx => sorted(ctx.games).map(g => ({ ...g, ...progress(g.id, g, ctx) }));
const counts = g => { const w = isQuiz(g) ? 'question' : g.kind === 'buzz' ? 'song' : byTap(g) ? 'game' : 'round'; return g.total ? `${g.played} of ${plural(g.total, w)} played` : `No ${w}s yet`; };

// Clears one game so it can be played from the start. Questions, photos, rounds and names stay.
const fresh = (id, g) => ({ ...Object.fromEntries(Object.entries(g.teams || {}).filter(([, t]) => (t.set || 0) < currentSet(g)).map(([t]) => [`activities/${id}/teams/${t}`, null])), [`activities/${id}/finished`]: null, [`activities/${id}/skip`]: null, [`activities/${id}/cur`]: null,
  ...(byTap(g) ? { [`activities/${id}/tasks`]: null } : Object.fromEntries(Object.keys(g.tasks || {}).flatMap(t => ['played', 'won'].map(k => [`activities/${id}/tasks/${t}/${k}`, null])))) });
async function replay(ctx, id) {
  const g = ctx.games[id];
  if (!await ask(`Play ${g.title} again?`, 'It starts from the beginning and its points are cleared. Questions, photos and rounds stay. You can still undo this until you start playing.', 'Play again')) return false;
  const [answers, said] = await Promise.all([run(read(`answers/${id}`)), run(read('said'))]), up = { ...fresh(id, g), [`labels/${id}`]: null, [`answers/${id}`]: null };
  const old = { [`activities/${id}`]: g, [`labels/${id}`]: ctx.labels[id] ?? null, [`answers/${id}`]: answers ?? null };
  for (const [root, all] of [['scores', ctx.scores], ['teamScores', ctx.teamScores]]) for (const who in all) if (all[who]?.[id]) { up[`${root}/${who}/${id}`] = null; old[`${root}/${who}/${id}`] = all[who][id]; }
  for (const p in ctx.fix) if (ctx.fix[p][id] !== undefined) { up[`fix/${p}/${id}`] = null; old[`fix/${p}/${id}`] = ctx.fix[p][id]; }
  for (const p in said || {}) if (said[p][id]) { up[`said/${p}/${id}`] = null; old[`said/${p}/${id}`] = said[p][id]; }
  if (ctx.live.act === id) up.live = { screen: 'lobby' };
  history.push({ old, replay: id }); await save(up); toast(`${g.title} is ready to play again`); return true;
}
const finish = (id, g) => save({ [`activities/${id}/finished`]: !g.finished });
const undo = async () => { const last = history.pop(); if (last) { again(); const same = last.buzz && await run(read('live/buzz/id')) === last.buzz; await save({ ...last.old, ...(same ? last.back : {}) }); toast('Last change undone'); } };
const Undo = () => html`<button class="btn small ghost" disabled=${!history.length} onClick=${undo}>Undo</button>`;

function Games() {
  const ctx = useHost(), { live, setOpen } = ctx, [add, setAdd] = useState(false), list = withProgress(ctx);
  const info = g => `${counts(g)} · ${isQuiz(g) ? `${timeText(secondsFor({}, g))} each` : KINDS[g.kind]}`;
  return html`<div class="stack"><div class="row between"><h1>Games</h1><${Undo} /></div><${ModeCard} /><div class="gamegrid">${list.map(g => { const [t, c] = statusOf(g, live); return html`<div key=${g.id} class="card gamebox"><button class="game" onClick=${() => setOpen(g.id)}>
      <span class="face"><${Ico} of=${g.emoji} /></span><span><b>${g.title}</b><small>${info(g)}</small></span><em class=${c}>${t}</em></button>
      <div class="row"><button class="btn small ghost" aria-label=${`Play ${g.title} again`} disabled=${!g.played && !g.finished} onClick=${async () => { if (await replay(ctx, g.id)) setOpen(g.id); }}>Play again</button>
        <button class="btn small ghost" aria-label=${g.finished ? `Reopen ${g.title}` : `Mark ${g.title} as finished`} onClick=${() => finish(g.id, g)}>${g.finished ? 'Reopen' : 'Mark finished'}</button></div></div>`; })}</div>
    <button class="btn ghost" onClick=${() => setAdd(true)}>Add a game</button>
    <section class="card row wrap between"><span><b>Play everything again?</b><small class="block">Sets everyone back to 0 points</small></span><${NewNight} /></section>
    ${add && html`<${GameForm} onClose=${() => setAdd(false)} />`}</div>`;
}

// Switching only changes which games everyone sees. Nothing is moved, cleared or mixed.
function ModeCard() {
  const { mode, live } = useHost();
  const go = async m => {
    if (m === mode) return;
    if (live.status === 'open' && !await ask('A question is still open', 'It stops without results if you switch now.', 'Switch')) return;
    await save({ 'settings/mode': m === 'try' ? 'try' : null, live: { screen: 'lobby' }, viewer: null }); toast(m === 'try' ? 'Try-out is on. Points do not count.' : 'The real game is on. Points count now.');
  };
  return html`<section class="card stack modecard"><${Seg} label="Mode" value=${mode} onChange=${go} options=${[['try', 'Try-out'], ['real', 'Real game']]} />
    <p class="muted">${mode === 'try' ? 'For testing. Everything works and shows points, but they never count in the real game.' : 'These points count. The try-out keeps its own games and points, and you can go back to it at any time.'}</p></section>`;
}

// Presenter mode: what everyone sees, what comes next, and the controls of the current game on one page.
function Present() {
  const ctx = useHost(), { live, viewer, games, me } = ctx, list = withProgress(ctx), [pick, setPick] = useState(null);
  const mode = viewerMode(viewer, live), cur = (games[pick] && pick) || (games[live.act] && live.act) || (list.find(g => !g.finished) || list[0])?.id;
  const next = list.find(g => !g.finished && g.id !== cur), opt = { act: '', by: 'p', ...(mode === 'board' ? viewer : {}) };
  const show = (what, more = {}) => save({ viewer: what === 'live' ? null : { show: what, act: opt.act || '', by: opt.by, ...more, key: liveKey(live) } });
  return html`<div class="stack"><div class="row between"><h1>Present</h1><a class="btn small" href="#tv" target="_blank">Open viewer</a></div>
    <div class="split present"><div class="stack pcol">
      <section class="card stack"><div class="row between"><h2>Everyone sees</h2><small>Open the viewer on the TV</small></div><${Preview} me=${me} isHost=${true} />
        <${Seg} label="Viewer shows" value=${mode} onChange=${m => show(m)} options=${[['live', 'Live game'], ['progress', 'Progress'], ['board', 'Leaderboard']]} />
        ${mode === 'board' && html`<div class="row"><select aria-label="Leaderboard of" value=${opt.act} onChange=${e => show('board', { act: e.target.value })}><option value="">All games together</option>${list.map(g => html`<option value=${g.id}>${g.title}</option>`)}</select>
          ${Object.keys(boardTeams(ctx, opt.act)).length > 0 && html`<select aria-label="Leaderboard for" value=${opt.by} onChange=${e => show('board', { by: e.target.value })}><option value="p">Players</option><option value="t">Teams</option></select>`}</div>`}
        ${mode !== 'live' && html`<p class="muted">Goes back to the game by itself when you start the next question or game.</p>`}</section>
      <section class="card later"><h2>Running order</h2><ol class="lines board order">${list.map(g => { const [t, c] = statusOf(g, live); return html`<li key=${g.id}><button aria-current=${g.id === cur} onClick=${() => setPick(g.id)}><i><${Ico} of=${g.finished ? 'check' : g.emoji} /></i><span>${g.title}<small>${counts(g)}</small></span><em class=${'pill ' + c}>${g.id === next?.id && !g.played ? 'Next' : t}</em></button></li>`; })}</ol></section></div>
    <div>${cur ? html`<${Game} key=${cur} id=${cur} g=${games[cur]} embed />` : html`<p class="muted">Add a game first.</p>`}</div></div></div>`;
}

function GameForm({ id, g, onClose }) {
  const { games, setOpen, scores, teamScores, live, players, mode } = useHost();
  const [f, set] = useState({ title: '', emoji: 'target', kind: 'manual', by: 'p', points: 10, speed: 0, wrong: 5, bonus: 1, seconds: 20, limit: 0, start: 0, step: 5, ...(g ? { wrong: 0 } : {}), ...g });
  const num = (k, label, hint) => html`<${Field} label=${label} hint=${hint}><input type="number" inputmode="numeric" value=${f[k]} onInput=${e => set({ ...f, [k]: e.target.value })} /><//>`;
  const submit = async e => {
    e.preventDefault(); if (!f.title.trim()) return toast('Give the game a name.');
    const v = { title: f.title.trim(), emoji: f.emoji, kind: f.kind, by: f.by, points: Math.max(0, int(f.points)), speed: Math.max(0, int(f.speed)), wrong: !id && isQuiz(f) ? 0 : Math.abs(int(f.wrong)), ...(f.kind === 'buzz' ? { songPts: Math.max(0, int(f.points)), artistPts: Math.abs(int(f.bonus)), minusPts: Math.abs(int(f.wrong)) } : {}), seconds: Math.max(0, int(f.seconds)), limit: Number(f.limit), start: int(f.start), step: int(f.step), order: f.order ?? Object.keys(games).length };
    await save(id ? Object.fromEntries(Object.entries(v).map(([k, x]) => [`activities/${id}/${k}`, x])) : { [`activities/${newId()}`]: { ...v, try: mode === 'try' ? true : null } }); onClose();
  };
  const del = async () => {
    if (!await ask(`Delete ${g.title}?`, 'This also deletes its questions, photos and points.', 'Delete')) return;
    const up = { [`activities/${id}`]: null, [`quiz/${id}`]: null, [`labels/${id}`]: null, [`answers/${id}`]: null, [`secret/notes/${id}`]: null, ...(live.act === id ? { live: { screen: 'lobby' } } : {}) };
    Object.values(await read(`quiz/${id}`) || {}).forEach(q => { if (q.img) up[`media/${q.img}`] = null; });
    for (const p in scores) up[`scores/${p}/${id}`] = null;
    for (const t in teamScores) up[`teamScores/${t}/${id}`] = null;
    for (const p in players) up[`said/${p}/${id}`] = null;
    setOpen(null); save(up);
  };
  return html`<${Modal} title=${id ? 'Game settings' : 'Add a game'} onClose=${onClose}><form class="stack" onSubmit=${submit}>
    <${Field} label="Name"><input value=${f.title} maxlength="40" onInput=${e => set({ ...f, title: e.target.value })} /><//>
    <${IconPick} legend="Icon" list=${GAME_ICONS} value=${iconOf(f.emoji)} onPick=${emoji => set({ ...f, emoji })} />
    ${(!id || g.kind === 'manual' || byTap(g)) && html`<${Field} label="How it works"><select value=${f.kind} onChange=${e => set({ ...f, kind: e.target.value })}>${Object.entries(KINDS).filter(([k]) => !id || k === 'manual' || byTap({ kind: k })).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select><//>`}
    <div class="row">${f.kind === 'out' ? html`${num('start', 'Round 1 gives')}${num('step', 'Each new round adds')}` : f.kind === 'rank' ? html`${num('start', 'Last place gets')}${num('step', 'Each better place adds')}` : num('points', 'Usual points')}${isQuiz(f) && num('speed', 'Speed bonus', 'Up to this many extra')}${(f.kind === 'buzz' || (id && isQuiz(f))) && num('wrong', 'Minus if wrong', isQuiz(f) ? 'Buzzer questions' : '')}</div>
    ${f.kind === 'buzz' && html`<div class="row">${num('bonus', 'Bonus for the artist', 'Extra points for naming the artist too. 0 turns it off.')}</div>`}
    ${isQuiz(f) && html`<${Field} label="Time limit per question"><${TimeSelect} value=${f.seconds} onChange=${seconds => set({ ...f, seconds })} /><//>`}
    ${isQuiz(f) && html`<${Field} label="Names shown for photo questions"><select value=${f.limit} onChange=${e => set({ ...f, limit: e.target.value })}><option value="0">Everyone on the name list</option><option value="4">4 names</option><option value="6">6 names</option></select><//>`}
    ${!isQuiz(f) && !byTap(f) && html`<${Seg} label="Who scores" value=${f.by || 'p'} onChange=${by => set({ ...f, by })} options=${[['p', 'Players'], ['t', 'Teams']]} />`}
    <div class="row between">${id ? html`<button type="button" class="btn ghost danger" onClick=${del}>Delete game</button>` : html`<span></span>`}<button class="btn">Save</button></div></form><//>`;
}

function Game({ id, g, embed }) {
  const ctx = useHost(), { setOpen, live } = ctx, p = progress(id, g, ctx), [status, tone] = statusOf({ ...g, ...p, id }, live), quiz = useDb(isQuiz(g) ? `quiz/${id}` : null);
  const [view, setView] = useState(null), [half, setHalf] = useState(g.kind === 'manual' ? 'points' : 'play'), [form, setForm] = useState(false);
  const loaded = quiz !== undefined, shown = isQuiz(g) ? view : 'score';
  // Pick the first view once. Adding the first question must not pull the host out of the editor.
  useEffect(() => { if (loaded && !view) setView(quiz ? 'play' : 'prepare'); }, [loaded]);
  return html`<div class="stack"><header class="gamehead">${!embed && html`<button class="icon" aria-label="Back to games" onClick=${() => setOpen(null)}><${Ico} of="back" /></button>`}<h1><${Ico} of=${g.emoji} /> ${g.title}</h1><em class=${'pill ' + tone}>${status}</em>
      <div class="row tools"><button class="btn small ghost" disabled=${!p.played && !p.finished} onClick=${() => replay(ctx, id)}>Play again from start</button>${isQuiz(g) && shown !== 'score' && html`<${Undo} />`}<button class="btn small ghost" onClick=${() => setForm(true)}>Settings</button></div></header>
    <${TeamCard} ...${{ id, g }} />
    ${isQuiz(g) && html`<${Seg} label="View" value=${shown} onChange=${setView} options=${[['play', 'Play'], ['prepare', 'Questions'], ['score', 'Points']]} />`}
    ${!isQuiz(g) && html`<div class="onphone"><${Seg} label="Part" value=${half} onChange=${setHalf} options=${[['play', g.kind === 'manual' ? 'Timer and notes' : 'Play'], ['points', 'Points']]} /></div>`}
    ${shown === 'play' ? html`<${RunQuiz} ...${{ id, g, quiz: quiz || {} }} />` : shown === 'prepare' ? html`<${Prepare} ...${{ id, g, quiz: quiz || {} }} />` : shown === 'score' ? html`<${ScoreSheet} key=${g.by || 'p'} ...${{ id, g, half }} />` : null}
    ${form && html`<${GameForm} ...${{ id, g }} onClose=${() => setForm(false)} />`}</div>`;
}

// Time limits in one place: usual choices, no limit, or any other number of seconds.
const TIMES = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600];
function TimeSelect({ value, onChange, same, noLimit = true }) {
  const [other, setOther] = useState(null), known = value !== undefined && value !== null;
  const done = () => { const n = int(other); if (n > 0) onChange(Math.min(n, 86400)); setOther(null); };
  if (other !== null) return html`<div class="row"><input type="number" inputmode="numeric" min="1" aria-label="Seconds" placeholder="Seconds" autofocus value=${other} onInput=${e => setOther(e.target.value)} onBlur=${done} onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); done(); } }} /><span>s</span></div>`;
  return html`<select aria-label="Time limit" value=${known ? String(value) : 'same'} onChange=${e => { const v = e.target.value; if (v === 'other') { e.target.value = known ? String(value) : 'same'; setOther(''); } else onChange(v === 'same' ? null : Number(v)); }}>
    ${same && html`<option value="same">${same}</option>`}${[...new Set([...TIMES, ...(value ? [value] : [])])].sort((a, b) => a - b).map(t => html`<option value=${String(t)}>${timeText(t)}</option>`)}
    ${noLimit && html`<option value="0">No limit</option>`}<option value="other">Other…</option></select>`;
}

function RunQuiz({ id, g, quiz }) {
  const ctx = useHost(), { live, labels, secret, scores, teamScores, players, online } = ctx, list = sorted(quiz);
  const liveHere = live.screen === 'quiz' && live.act === id ? live.qid : null;
  const [pick, setPick] = useState(null), [busy, setBusy] = useState(false);
  const cur = quiz[pick] ? pick : quiz[liveHere] ? liveHere : (list.find(q => !labels[id]?.[q.id]) || list[0])?.id;
  const q = quiz[cur], aloud = q?.type === 'buzz', sent = useDb(cur && !aloud ? `answers/${id}/${cur}` : null) || {}, buzz = aloud && liveHere === cur ? live.buzz : null, line = buzzOrder(useDb(buzz ? `buzz/${buzz.id}` : null), players, buzz).list;
  const answers = aloud ? Object.fromEntries(line.map(x => [x.id, { v: `Buzzed ${ordinal(x.n)}`, at: x.at }])) : sent;
  if (!q) return html`<p class="muted">Add questions first, under Questions.</p>`;
  const i = list.findIndex(x => x.id === cur), here = liveHere === cur, status = here ? live.status : '', next = [...list.slice(i + 1), ...list.slice(0, i)].find(x => !labels[id]?.[x.id]), off = !!g.skip?.[cur], bad = problem(q), done = labels[id]?.[cur];
  const start = async qid => {
    if (problem(quiz[qid])) { setPick(qid); return; }
    const sides = g.by === 't' ? sideMap(gameTeams(g, players, ctx.teams)) : null;
    if (sides && !Object.keys(sides).length) return toast('Make teams first, or choose Solo.');
    if (labels[id]?.[qid] && !await ask('Play this question again?', 'Its earlier answers and points will be cleared.', 'Play again')) return;
    setBusy(true); dropReplay(id); await run(startQuestion(id, g, qid, quiz, namesFor(g, players, secret.roster, quiz[qid].answer), ctx, sides)); setPick(null); setBusy(false);
  };
  const end = async () => { setBusy(true); await run(reveal(live)); setBusy(false); };
  const points = q.points ?? g.points, waiting = status === 'open' && !aloud ? waitingFor(players, online, answers) : [];
  // In teams the points belong to the team. The single answers stay visible as votes.
  const inTeams = here && status !== 'reveal' ? !!live.sides : done?.side === 't', sideTeams = inTeams ? gameTeams(g, players, ctx.teams, here ? live.set : done?.set) : {}, sideOf = here && live.sides ? live.sides : sideMap(sideTeams);
  // After the result everyone is listed, so the host can also give points to someone who did not answer.
  const rows = Object.entries(players).filter(([p, x]) => answers[p] || (done && !x.hidden && !(inTeams && sideOf[p]))).sort((a, b) => (answers[a[0]]?.at ?? Infinity) - (answers[b[0]]?.at ?? Infinity) || a[1].name.localeCompare(b[1].name));
  const teamRows = sorted(sideTeams).map(t => ({ ...t, vote: aloud ? null : teamVote(q, answers, t.members), pts: teamScores[t.id]?.[id]?.[cur] || 0 }));
  return html`<div class="stack"><div class="split"><div class="stack">
      <div class="card stack"><div class="row between muted"><span>Question ${i + 1} of ${list.length}</span><span>${fmt(points)} pts · ${timeText(secondsFor(q, g))}</span></div>
        ${here && html`<${Countdown} live=${live} />`}<${Prompt} text=${q.prompt} />${q.img && html`<${Photo} id=${q.img} />`}
        <div class="answer"><small>Correct answer, only you see this</small><b>${correctText(q) || 'Not set'}</b></div>
        ${bad && html`<p class="error">${bad}. Fix it under Questions.</p>`}</div>
      <div class="card row"><span class="grow"><b>Time limit</b><small class="block">${q.seconds !== undefined ? 'Only for this question' : `All of ${g.title}`}</small></span>
        <div class="timepick"><${TimeSelect} key=${cur} value=${secondsFor(q, g)} onChange=${s => save(q.seconds !== undefined ? { [`quiz/${id}/${cur}/seconds`]: s } : { [`activities/${id}/seconds`]: s })} /></div></div></div>
    <div class="stack">${aloud && status === 'open' ? html`<${BuzzJudge} key=${buzz?.id} ...${{ id, g, q, cur, points }} />` : (here || done) && html`<section class="card"><h2>${aloud ? 'Points' : 'Answers'} <small>${Object.keys(answers).length} ${aloud ? 'buzzed' : 'in'}${waiting.length ? `, waiting for ${waiting.length}` : ''}</small></h2>
        ${waiting.length > 0 && html`<p class="muted waiting">Still thinking: ${waiting.map(p => players[p].name).join(', ')}</p>`}
        ${done && html`<p class="muted">Tap the mark in front of a name to overrule. Type any number to change the points.</p>`}
        ${done && html`<button class="btn small ghost" onClick=${() => change(ctx, { [`activities/${id}/skip/${cur}`]: off ? null : true })}>${off ? 'Count this question again' : "Don't count this question"}</button>${off && html`<p class="error">This question does not count in anyone's total.</p>`}`}
        ${inTeams && html`<ul class="lines teamrows">${teamRows.map(t => { const ok = done ? t.pts > 0 : !!t.vote?.ok; return html`<li key=${t.id}>${done ? html`<button class=${ok ? 'ok flip' : 'no flip'} aria-label=${`${t.name}: ${ok ? 'correct, mark wrong' : 'wrong, mark correct'}`} onClick=${() => setPoints(ctx, id, 't', t.id, cur, ok ? 0 : points)}><${Ico} of=${ok ? 'check' : 'x'} /></button>` : html`<i class="dot" style=${`background:${t.color}`}></i>`}
          <span><b>${t.name}</b><small>${t.vote ? `${t.vote.v} (${t.vote.n} of ${plural(t.vote.of, 'vote')})` : aloud ? '' : 'No answer'}</small></span>${done && html`<${NumberBox} value=${t.pts} label=${`Points for ${t.name}`} onSet=${v => setPoints(ctx, id, 't', t.id, cur, v)} />`}</li>`; })}</ul><h3>${aloud ? 'Players' : 'Votes'}</h3>`}
        <ul class="lines">${rows.map(([p, x]) => { const vote = !!sideOf[p] && inTeams, done = labels[id]?.[cur] && !vote, a = answers[p], pts = scores[p]?.[id]?.[cur] || 0, ok = done ? pts > 0 : !!a && isRight(q, a.v);
          return html`<li key=${p}>${done ? html`<button class=${ok ? 'ok flip' : 'no flip'} aria-label=${`${x.name}: ${ok ? 'correct, mark wrong' : 'wrong, mark correct'}`} onClick=${() => setPoints(ctx, id, 'p', p, cur, ok ? 0 : points)}><${Ico} of=${ok ? 'check' : 'x'} /></button>` : html`<span class=${ok ? 'ok' : 'no'} aria-label=${ok ? 'Correct' : 'Wrong'}><${Ico} of=${ok ? 'check' : 'x'} /></span>`}
            <span><${Ico} of=${x.emoji} /> ${x.name}<small>${vote && sideTeams[sideOf[p]] ? `${sideTeams[sideOf[p]].name} · ` : ''}${a ? a.v : aloud ? '' : 'No answer'}</small></span>${done && html`<${NumberBox} value=${pts} label=${`Points for ${x.name}`} onSet=${v => setPoints(ctx, id, 'p', p, cur, v)} />`}</li>`; })}</ul>
        ${!rows.length && html`<p class="muted">No answers yet.</p>`}</section>`}
      <section class="card stack"><h2>All questions</h2><ol class="jump">${list.map((x, k) => html`<li><button aria-label=${`Question ${k + 1}${labels[id]?.[x.id] ? ', played' : ''}`} aria-current=${x.id === cur} class=${labels[id]?.[x.id] ? 'done' : problem(x) ? 'bad' : ''} onClick=${() => setPick(x.id)}>${k + 1}</button></li>`)}</ol></section></div></div>
    <div class="actionbar">${status === 'open' ? html`${!live.noLimit && html`<button class="btn ghost" onClick=${() => save({ 'live/endsAt': live.endsAt + 10000 })}>+10 s</button>`}<button class="btn big stop" disabled=${busy} onClick=${end}>${aloud ? 'Nobody got it, show the answer' : 'End now and show results'}</button>`
      : status === 'locked' ? html`<button class="btn big" disabled=${busy} onClick=${end}>Show results</button>`
      : status === 'reveal' && next ? html`<button class="btn ghost" disabled=${busy} onClick=${() => start(cur)}>Play again</button><button class="btn big" disabled=${busy} onClick=${() => start(next.id)}>Next question</button>`
      : status === 'reveal' ? html`<p class="center grow"><b>All questions are played.</b></p>`
      : liveHere && live.status === 'open' ? html`<button class="btn big" onClick=${() => setPick(null)}>Back to the open question</button>`
      : html`<button class="btn big" disabled=${busy || !!bad} onClick=${() => start(cur)}>${done ? 'Play again' : 'Start question'}</button>`}</div></div>`;
}

// A question answered aloud: the host hears the answer and gives the points. Wrong moves on to the next in line.
function BuzzJudge({ id, g, q, cur, points }) {
  const ctx = useHost(), { live, players, scores, teamScores } = ctx, buzz = live.buzz, { list, next } = buzzOrder(useDb(`buzz/${buzz.id}`), players, buzz), [give, setGive] = useState(points), minus = g.wrong || 0;
  const teams = live.sides ? gameTeams(g, players, ctx.teams, live.set) : {}, tid = live.sides?.[next?.id], team = p => teams[live.sides?.[p]]?.name;
  const judge = ok => {
    if (!next || twiceIn(`${buzz.id}${next.id}`)) return;
    const has = (tid ? teamScores[tid] : scores[next.id])?.[id]?.[cur] || 0, up = unfix(ctx, id, award(ctx, id, tid ? 't' : 'p', tid || next.id, cur, int(has + (ok ? give : -minus)) || null));
    const out = v => Object.fromEntries((tid ? teams[tid].members : [next.id]).map(p => [`live/buzz/out/${p}`, v])); // a wrong answer uses up the turn of the whole team
    dropReplay(id);
    change(ctx, up, ok ? buzzResult(live, q, { id: next.id, pts: give, ...(tid ? { team: tid } : {}) }) : out(true),
      { buzz: buzz.id, back: ok ? { 'live/status': 'open', 'live/correct': null, 'live/right': null, 'live/buzz/won': null, 'live/buzz/open': true, [`labels/${id}/${cur}`]: null } : out(null) });
  };
  return html`<section class="card stack"><div class="row between"><h2>Buzzers <small>${list.length} buzzed</small></h2><b class=${buzz.open ? 'pill on' : 'pill'}>${buzz.open ? 'Open' : 'Locked'}</b></div>
    ${next ? html`<div class="first"><small>${next.n > 1 ? `Buzzed ${ordinal(next.n)}, answers now` : 'Buzzed first, answers now'}</small><b>${team(next.id) ? `${team(next.id)} · ` : ''}<${Ico} of=${players[next.id].emoji} /> ${players[next.id].name}</b>
        <div class="row"><button class="btn yes" onClick=${() => judge(true)}>Correct ${signed(give)}</button><button class="btn stop" onClick=${() => judge(false)}>Wrong ${minus ? `−${fmt(minus)}` : ''}</button></div></div>`
      : html`<p class="muted">${list.length ? 'Everyone who buzzed was wrong. Others can still buzz.' : 'Waiting for the first buzz. The clock stops as soon as someone buzzes.'}</p>`}
    ${list.length > 0 && html`<ol class="lines">${list.map(x => html`<li key=${x.id} class=${x.out ? 'dim' : ''}><span>${x.n}. <${Ico} of=${players[x.id].emoji} /> ${players[x.id].name}<small>${[team(x.id), x.out && 'Wrong'].filter(Boolean).join(' · ')}</small></span><b>${x.n > 1 ? `+${((x.at - list[0].at) / 1000).toFixed(2)} s` : 'first'}</b></li>`)}</ol>`}
    <div class="row between"><span>Points for a correct answer</span><${NumberBox} value=${give} label="Points for a correct answer" onSet=${setGive} /></div>
    <div class="row between"><span>Minus for a wrong answer</span><${NumberBox} value=${minus} label="Minus for a wrong answer" onSet=${v => save({ [`activities/${id}/wrong`]: Math.abs(v) })} /></div>
    <div class="row"><button class="btn small ghost" onClick=${() => save({ 'live/buzz/open': !buzz.open })}>${buzz.open ? 'Lock all' : 'Open all'}</button><button class="btn small ghost" onClick=${() => save({ 'live/buzz': { id: newId(), open: true } })}>Clear and buzz again</button></div></section>`;
}

async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.78);
  } finally { URL.revokeObjectURL(url); }
}

function Prepare({ id, g, quiz }) {
  const { secret, players } = useHost(), list = sorted(quiz), roster = g.names || secret.roster || [], people = namesFor(g, players, roster);
  const [edit, setEdit] = useState(null), [names, setNames] = useState(null), [all, setAll] = useState(true), [paste, setPaste] = useState(null), [single, setSingle] = useState('buzz'), [busy, setBusy] = useState('');
  const last = list.length ? list[list.length - 1].order + 1 : 0;
  const upload = async e => {
    const files = [...e.target.files]; e.target.value = ''; const failed = [];
    for (const [i, file] of files.entries()) {
      setBusy(`Uploading ${i + 1} of ${files.length}…`);
      try {
        const img = newId(), base = norm(file.name.replace(/\.\w+$/, '')), data = await shrink(file);
        await patch({ [`media/${img}`]: data, [`quiz/${id}/${newId()}`]: { order: last + i, type: 'person', prompt: 'Who is this?', img, answer: people.find(n => norm(n) === base) || '' } });
      } catch { failed.push(file.name); }
    }
    setBusy(''); if (failed.length) toast(`Could not add ${failed.join(', ')}. Save them as JPG and try again.`);
  };
  const move = (i, d) => { const a = list[i], b = list[i + d]; if (b) save({ [`quiz/${id}/${a.id}/order`]: b.order, [`quiz/${id}/${b.id}/order`]: a.order }); };
  const del = async q => { if (await ask('Delete this question?', q.prompt || 'Photo question', 'Delete')) save({ [`quiz/${id}/${q.id}`]: null, ...(q.img ? { [`media/${q.img}`]: null } : {}) }); };
  const parsed = paste === null ? null : parseImport(paste, single);
  const addPasted = async () => { const up = {}; parsed.good.forEach((q, i) => { up[`quiz/${id}/${newId()}`] = { ...q, order: last + i }; }); await save(up); toast(`${plural(parsed.good.length, 'question')} added`); setPaste(null); };
  return html`<div class="stack"><div class="row wrap">
      <button class="btn" onClick=${() => setEdit({ type: g.kind === 'kid' ? 'person' : 'choice', order: last })}>Add question</button>
      <label class="btn ghost">${busy || 'Add photos'}<input type="file" accept="image/*" multiple hidden disabled=${!!busy} onChange=${upload} /></label>
      <button class="btn ghost" onClick=${() => { setNames(roster.join('\n')); setAll(!g.names); }}>Name list (${people.length})</button>
      <button class="btn ghost" onClick=${() => setPaste('')}>Paste a list</button></div>
    ${g.kind === 'kid' && html`<p class="muted">Add all photos at once, then choose who is in each one. ${g.names ? `Players choose from the ${g.names.length} names in the name list.` : 'Everyone who joined is already in the list, and you can add more names.'}</p>`}
    ${list.map((q, i) => html`<div class="card qrow" key=${q.id}>${q.img && html`<${Photo} id=${q.img} />`}<div class="grow"><b>${i + 1}. ${q.prompt || 'Photo'}</b>
        ${q.type === 'person' ? html`<${WhoPicker} ...${{ id, g }} value=${q.answer || ''} onPick=${n => save({ [`quiz/${id}/${q.id}/answer`]: n })} />`
          : html`<small>${q.type === 'buzz' ? 'Buzzer: ' : ''}${correctText(q)}</small>`}${problem(q) && html`<small class="error">${problem(q)}</small>`}<small>${fmt(q.points ?? g.points)} pts · ${timeText(secondsFor(q, g))}</small></div>
      <div class="acts"><button class="icon" aria-label="Move up" disabled=${!i} onClick=${() => move(i, -1)}><${Ico} of="up" /></button><button class="icon" aria-label="Move down" disabled=${i === list.length - 1} onClick=${() => move(i, 1)}><${Ico} of="down" /></button>
        <button class="icon" aria-label="Edit" onClick=${() => setEdit(q)}><${Ico} of="pencil" /></button><button class="icon" aria-label="Delete" onClick=${() => del(q)}><${Ico} of="x" /></button></div></div>`)}
    ${edit && html`<${QuestionForm} ...${{ id, g, q: edit }} onClose=${() => setEdit(null)} />`}
    ${names !== null && html`<${Modal} title="Name list" onClose=${() => setNames(null)}><p class="muted">One name per line. Players choose from these names.</p>
      <textarea rows="12" aria-label="Names" value=${names} onInput=${e => setNames(e.target.value)}></textarea>
      <label class="row"><input type="checkbox" checked=${all} onChange=${e => setAll(e.target.checked)} />Also offer everyone who joined${all ? `: ${peopleNames(players).join(', ') || 'nobody yet'}` : ''}</label>
      <div class="row end"><button class="btn" onClick=${async () => { const list = [...new Set(names.split('\n').map(s => s.trim().slice(0, 60)).filter(Boolean))]; if (!all && list.length < 2) return toast('Add at least 2 names.'); await save(all ? { 'secret/roster': list, [`activities/${id}/names`]: null } : { [`activities/${id}/names`]: list }); setNames(null); }}>Save</button></div><//>`}
    ${parsed && html`<${Modal} title="Paste a list" onClose=${() => setPaste(null)}><p class="muted">One question per line. Put * after the correct option. Rows copied from Excel work too.</p>
      <div class="field"><span>Questions with only one answer</span><${Seg} label="Questions with only one answer" value=${single} onChange=${setSingle} options=${[['buzz', 'Buzz and say it'], ['text', 'Type it']]} /></div>
      <textarea rows="10" aria-label="Questions" placeholder=${'Capital of Nepal? | Pokhara | Kathmandu* | Butwal\nHighest mountain? | Everest; Sagarmatha'} value=${paste} onInput=${e => setPaste(e.target.value)}></textarea>
      ${parsed.bad.map(b => html`<p class="error">${b}</p>`)}<div class="row end"><button class="btn" disabled=${!parsed.good.length} onClick=${addPasted}>Add ${plural(parsed.good.length, 'question')}</button></div><//>`}</div>`;
}

function WhoPicker({ id, g, value, onPick }) {
  const { players, secret } = useHost(), [add, setAdd] = useState(null), ref = useRef();
  const names = namesFor(g, players, secret.roster, value);
  useEffect(() => { if (add !== null) ref.current?.focus(); }, [add !== null]);
  const save1 = async () => {
    const n = add.trim().slice(0, 60); if (!n) return setAdd(null);
    const known = names.find(x => norm(x) === norm(n));
    if (!known) await save(g.names ? { [`activities/${id}/names`]: [...g.names, n] } : { 'secret/roster': [...(secret.roster || []), n] });
    onPick(known || n); setAdd(null);
  };
  if (add !== null) return html`<div class="row"><input ref=${ref} class="grow" aria-label="New name" placeholder="Type a name" maxlength="60" value=${add} onInput=${e => setAdd(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); save1(); } }} />
    <button type="button" class="btn small" onClick=${save1}>Add</button><button type="button" class="icon" aria-label="Cancel" onClick=${() => setAdd(null)}><${Ico} of="x" /></button></div>`;
  return html`<select aria-label="Who is it" value=${value || ''} onChange=${e => { if (e.target.value === '+') { e.target.value = value || ''; setAdd(''); } else onPick(e.target.value); }}>
    <option value="">Choose who it is</option>${names.map(n => html`<option value=${n}>${n}</option>`)}<option value="+">+ Add another name</option></select>`;
}

function QuestionForm({ id, g, q, onClose }) {
  const [f, set] = useState({ prompt: '', answer: '', correct: 0, ...q, options: Array.from({ length: 4 }, (_, i) => q.options?.[i] || '').concat((q.options || []).slice(4)) });
  const [photo, setPhoto] = useState(null), put = k => e => set({ ...f, [k]: e.target.value });
  const submit = async e => {
    e.preventDefault();
    const keep = f.options.map((o, i) => [o.trim(), i === f.correct]).filter(([o]) => o), hit = keep.findIndex(([, c]) => c);
    const v = { order: f.order, type: f.type, prompt: f.prompt.trim(), img: f.img || (photo && newId()) || null };
    if (f.type === 'choice') { v.options = keep.map(([o]) => o); v.correct = hit; if (hit < 0) return toast('Mark the correct option.'); if (new Set(v.options).size < v.options.length) return toast('Two options are the same.'); }
    else v.answer = f.answer.trim();
    if (f.points !== undefined && f.points !== '') v.points = Math.max(0, int(f.points));
    if (f.seconds !== undefined && f.seconds !== null) v.seconds = Math.max(0, int(f.seconds));
    if (problem(v)) return toast(problem(v) + '.');
    if (photo && f.img) v.img = newId();
    const up = { [`quiz/${id}/${q.id || newId()}`]: v };
    if (photo) up[`media/${v.img}`] = photo;
    if (q.img && q.img !== v.img) up[`media/${q.img}`] = null;
    await save(up); onClose();
  };
  return html`<${Modal} title=${q.id ? 'Edit question' : 'Add question'} onClose=${onClose}><form class="stack" onSubmit=${submit}>
    <${Seg} label="Answer type" value=${f.type} onChange=${type => set({ ...f, type, answer: '' })} options=${[['choice', 'Options'], ['buzz', 'Buzzer'], ['text', 'Typed'], ['person', 'Name']]} />
    <${Field} label="Question" hint="Emojis work here too"><textarea rows="2" maxlength="300" value=${f.prompt} onInput=${put('prompt')}></textarea><//>
    <div class="row">${photo ? html`<div class="photo"><img src=${photo} alt="New photo" /></div>` : f.img && html`<${Photo} id=${f.img} />`}
      <label class="btn ghost small">${photo || f.img ? 'Change photo' : 'Add a photo'}<input type="file" accept="image/*" hidden onChange=${async e => { try { setPhoto(await shrink(e.target.files[0])); } catch { toast('That photo cannot be opened. Save it as JPG.'); } }} /></label>
      ${(photo || f.img) && html`<button type="button" class="btn ghost small" onClick=${() => { setPhoto(null); set({ ...f, img: null }); }}>Remove photo</button>`}</div>
    ${f.type === 'choice' ? html`<fieldset class="stack"><legend>Options. Select the correct one.</legend>${f.options.map((o, i) => html`<div class="row"><input type="radio" name="correct" aria-label=${`Option ${LETTERS[i]} is correct`} checked=${f.correct === i} onChange=${() => set({ ...f, correct: i })} />
        <input class="grow" aria-label=${`Option ${LETTERS[i]}`} placeholder=${LETTERS[i]} maxlength="100" value=${o} onInput=${e => set({ ...f, options: f.options.map((x, k) => k === i ? e.target.value : x) })} /></div>`)}</fieldset>`
      : f.type === 'buzz' ? html`<${Field} label="Correct answer" hint="Players buzz and say it aloud. Only you see this until you decide."><input value=${f.answer} maxlength="300" onInput=${put('answer')} /><//>`
      : f.type === 'text' ? html`<${Field} label="Correct answer" hint="Separate other accepted spellings with ;"><input value=${f.answer} maxlength="200" onInput=${put('answer')} /><//>`
      : html`<div class="field"><span>Who is it?</span><${WhoPicker} ...${{ id, g }} value=${f.answer} onPick=${answer => set({ ...f, answer })} /></div>`}
    <div class="row"><${Field} label="Points"><input type="number" inputmode="numeric" placeholder=${g.points} value=${f.points ?? ''} onInput=${put('points')} /><//>
      <${Field} label="Time limit"><${TimeSelect} same=${`Same as game (${timeText(secondsFor({}, g))})`} value=${f.seconds} onChange=${seconds => set({ ...f, seconds })} /><//></div>
    <div class="row end"><button class="btn">Save question</button></div></form><//>`;
}

const taps = {};
const twiceIn = key => { const t = Date.now(), again = t - (taps[key] || 0) < 600; taps[key] = t; return again; }; // a double tap counts once
const again = () => { for (const k in taps) if (k !== 'next') delete taps[k]; }; // after taking something back, the same button works at once

// Every change the host makes by hand to points or rounds goes through here, so it can always be undone.
const history = [];
const dropReplay = id => { history.splice(0, history.findLastIndex(x => x.replay === id || x.replay === '*') + 1); }; // new results must not be overwritten by an old undo
// `now` is saved in the same step but not undone, `entry` holds what undoing a buzzer decision needs.
function change(ctx, up, now = {}, entry = {}) {
  const roots = { fix: ctx.fix, scores: ctx.scores, teamScores: ctx.teamScores, activities: ctx.games }, old = {};
  for (const path in up) { const [root, ...keys] = path.split('/'); old[path] = keys.reduce((x, k) => x?.[k], roots[root]) ?? null; }
  history.push({ old, ...entry }); return save({ ...up, ...now });
}
// Points for one player, or for a team and every member of it.
function award(ctx, act, by, who, slot, v) {
  if (by === 'p') return { [`scores/${who}/${act}/${slot}`]: v };
  const own = ctx.games[act]?.teams?.[who], up = { [`teamScores/${who}/${act}/${slot}`]: v };
  for (const p in ctx.players) if (own ? own.members?.[p] : ctx.players[p].team === who) up[`scores/${p}/${act}/tm_${slot}`] = v;
  return up;
}
// A star number typed by the host would hide new points, so changing points by hand makes the stars automatic again.
const unfix = (ctx, act, up) => ({ ...up, ...Object.fromEntries(Object.keys(up).map(k => k.split('/')).filter(([r, p]) => r === 'scores' && ctx.fix[p]?.[act] !== undefined).map(([, p]) => [`fix/${p}/${act}`, null])) });
function setPoints(ctx, act, by, id, slot, value) { dropReplay(act); return change(ctx, unfix(ctx, act, award(ctx, act, by, id, slot, int(value) || null))); }
function setEntry(ctx, p, act, slot, value) { dropReplay(act); return change(ctx, unfix(ctx, act, { [`scores/${p}/${act}/${slot}`]: int(value) || null })); }
function resetPoints(ctx, who, acts) {
  const up = {}, every = playing(ctx.players).every(p => who.includes(p));
  for (const act of acts) { dropReplay(act); for (const p of who) { if (ctx.scores[p]?.[act]) up[`scores/${p}/${act}`] = null; if (ctx.fix[p]?.[act] !== undefined) up[`fix/${p}/${act}`] = null; }
    if (every) for (const t in ctx.teamScores) if (ctx.teamScores[t][act]) up[`teamScores/${t}/${act}`] = null; }
  if (acts.length === Object.keys(ctx.games).length) for (const p of who) if (ctx.fix[p]?.[bonusKey(ctx.mode)]) up[`fix/${p}/${bonusKey(ctx.mode)}`] = null;
  return Object.keys(up).length ? change(ctx, up) : Promise.resolve();
}
const boardTeams = (ctx, act) => ctx.games[act]?.teams && ctx.games[act].by === 't' ? gameTeams(ctx.games[act], ctx.players, ctx.teams) : ctx.teams;

// "3 teams" or "2 per team", always with the sizes that come out of it.
function TeamPick({ n, value, onChange }) {
  const most = Math.max(2, n), text = k => n >= k ? ` (${sizesText(n, k)})` : '';
  return html`<select aria-label="Number of teams" value=${value} onChange=${e => onChange(e.target.value)}>
    <optgroup label="Number of teams">${Array.from({ length: most - 1 }, (_, i) => i + 2).map(k => html`<option value=${String(k)}>${k} teams${text(k)}</option>`)}</optgroup>
    ${n > 3 && html`<optgroup label="People per team">${Array.from({ length: Math.ceil(n / 2) - 1 }, (_, i) => i + 2).map(z => { const k = teamCount(n, z); return html`<option value=${`s${z}`}>${z === 2 ? 'Pairs' : `${z} per team`}: ${k} teams${text(k)}</option>`; })}</optgroup>`}</select>`;
}
const picked = (v, n) => v[0] === 's' ? teamCount(n, Number(v.slice(1))) : Math.min(Number(v), Math.max(2, n));

// Solo or teams, chosen for each game. New teams are only for this game and can be shuffled as often as you like.
function TeamCard({ id, g }) {
  const ctx = useHost(), { players, teams: party, teamScores, live } = ctx, team = g.by === 't', all = playing(players), base = `activities/${id}`;
  const list = sorted(gameTeams(g, players, party)), side = sideMap(gameTeams(g, players, party)), alone = all.filter(p => !side[p]), own = !!g.teams, [pick, setPick] = useState(null), [who, setWho] = useState(null), [isNew, setNew] = useState(false);
  const value = pick ?? String(Math.min(Math.max(2, list.length), Math.max(2, all.length))), name = p => players[p]?.name;
  const make = async () => {
    const cur = currentSet(g), old = g.teams || Object.fromEntries(list.map(t => [t.id, { name: t.name, color: t.color, order: t.order, set: 0, members: Object.fromEntries(t.members.map(p => [p, true])) }]));
    const used = Object.keys(old).some(t => (old[t].set || 0) === cur && teamScores[t]?.[id]) || Object.values(g.tasks || {}).some(t => t.side === 't' && (t.set || 0) === cur);
    const set = used ? cur + 1 : cur, next = Object.fromEntries(Object.entries(old).filter(([, t]) => used || (t.set || 0) < cur));
    deal(all, picked(value, all.length)).forEach((m, i) => { if (m.length) next[newId()] = { name: `Team ${i + 1}`, color: teamColor(i), order: i, set, members: Object.fromEntries(m.map(p => [p, true])) }; });
    await change(ctx, { [`${base}/teams`]: next, [`${base}/by`]: 't' }); setNew(true); toast('New teams are ready');
  };
  const place = (p, t) => change(ctx, { ...(side[p] ? { [`${base}/teams/${side[p]}/members/${p}`]: null } : {}), ...(t ? { [`${base}/teams/${t}/members/${p}`]: true } : {}) });
  const fill = () => { const size = Object.fromEntries(list.map(t => [t.id, t.members.length])), up = {}; shuffle(alone).forEach(p => { const t = Object.keys(size).sort((a, b) => size[a] - size[b])[0]; size[t]++; up[`${base}/teams/${t}/members/${p}`] = true; }); change(ctx, up); };
  const showAll = async () => { if (live.status !== 'open' || await ask('A question is still open', 'It stops without results if you show the teams now.', 'Show teams')) save({ live: { screen: 'teams', act: id } }); };
  return html`<section class="card stack teamcard"><div class="row between"><h2>Who plays</h2><div class="grow"><${Seg} label="Who plays" value=${team ? 't' : 'p'} onChange=${by => { if (by !== (g.by || 'p')) save({ [`${base}/by`]: by }); }} options=${[['p', 'Solo'], ['t', 'In teams']]} /></div></div>
    ${team && html`${all.length < 2 ? html`<p class="muted">You need at least 2 players to make teams.</p>` : html`<div class="row"><div class="grow"><${TeamPick} n=${all.length} value=${value} onChange=${setPick} /></div><button class="btn keep" onClick=${make}>${own ? 'Shuffle' : 'Make teams'}</button></div>`}
      ${!own && list.length > 0 && html`<p class="muted">Now using the party teams from People. "Make teams" creates new ones only for ${g.title}.</p>`}
      ${list.length > 0 && html`<details open=${isNew && !(live.act === id && live.status)}><summary><span>${plural(list.length, 'team')}, tap to see or change</span><small>${sizesNow(list)}</small></summary><ul class="lines teamlist">${list.map(t => html`<li key=${t.id}><div class="row"><i class="dot" style=${`background:${t.color}`}></i>${own ? html`<input class="grow" aria-label=${`Name of ${t.name}`} value=${t.name} maxlength="24" onChange=${e => save({ [`${base}/teams/${t.id}/name`]: e.target.value.trim() || t.name })} />` : html`<b class="grow">${t.name}</b>`}<span class="muted">${t.members.length}</span></div>
          <div class="row wrap outs">${t.members.map(p => own ? html`<button aria-label=${`Move ${name(p)}`} onClick=${() => setWho(p)}><${Ico} of=${players[p].emoji} /> ${name(p)}</button>` : html`<span class="tag"><${Ico} of=${players[p].emoji} /> ${name(p)}</span>`)}</div></li>`)}</ul></details>`}
      ${list.length > 0 && alone.length > 0 && html`<div><p class="error">Not in a team yet: ${alone.map(name).join(', ')}</p>${own && html`<button class="btn small ghost" onClick=${fill}>Add to the smallest teams</button>`}</div>`}
      ${list.length > 0 && html`<div class="row wrap"><button class="btn small ghost" onClick=${showAll}>Show teams on all screens</button>${own && html`<button class="btn small ghost" onClick=${undo} disabled=${!history.length}>Undo</button>`}</div>`}
      <p class="muted">${isQuiz(g) ? "A team's answer is the one most members pick. Everyone in the team gets the points." : g.kind === 'buzz' ? 'Anyone can buzz for their team. Everyone in the team gets the points.' : 'Everyone in the team gets the points.'}</p>`}
    ${who && players[who] && html`<${Modal} title=${`Move ${name(who)}`} onClose=${() => setWho(null)}><${Field} label="Team"><select value=${side[who] || ''} onChange=${e => { place(who, e.target.value); setWho(null); }}><option value="">No team, plays alone</option>${list.map(t => html`<option value=${t.id}>${t.name} (${t.members.length})</option>`)}</select><//><//>`}</section>`;
}
const sizesNow = list => { const n = list.map(t => t.members.length), a = Math.min(...n), b = Math.max(...n); return a === b ? `${a} each` : `${a} to ${b} people`; };

function NumberBox({ value, label, onSet }) {
  const [t, set] = useState(null), shown = String(t ?? value);
  const done = () => { if (t !== null && t !== '' && int(t) !== value) onSet(int(t)); set(null); };
  return html`<input class="num" style=${`width:max(68px, ${shown.length + 2.5}ch)`} type="number" inputmode="text" enterkeyhint="done" aria-label=${label} value=${t ?? value} onFocus=${e => e.target.select()} onInput=${e => set(e.target.value)} onBlur=${done} onKeyDown=${e => e.key === 'Enter' && e.target.blur()} />`;
}

function ScoreSheet({ id, g, half }) {
  const ctx = useHost(), { players, teams, scores, teamScores, labels, live } = ctx, quiz = isQuiz(g);
  const slots = quiz ? Object.entries(labels[id] || {}).sort((a, b) => a[1].n - b[1].n).map(([k, l]) => ({ id: k, title: `${l.n}. ${l.prompt || 'Photo'}` })) : sorted(g.tasks);
  const ko = byTap(g), last = slots[slots.length - 1]?.id, firstOpen = slots.find(s => !s.played && !Object.values({ ...scores, ...teamScores }).some(x => x?.[id] && Object.keys(x[id]).some(k => slotOf(k) === s.id)))?.id;
  const [slot, setSlot] = useState(null), [side, setBy] = useState(null), [form, setForm] = useState(null);
  const known = k => slots.some(s => s.id === k), cur = slot === 'm' || known(slot) ? slot : quiz ? 'm' : known(g.cur) ? g.cur : (ko ? last : firstOpen || last) || 'm';
  const choose = k => { setSlot(k === 'm' || quiz ? k : null); if (k !== 'm' && !quiz && k !== g.cur) save({ [`activities/${id}/cur`]: k, ...lockFor(k) }); };
  // Another song starts with locked buzzers, so a buzz never counts for the wrong song.
  const lockFor = (k, always) => g.kind === 'buzz' && (always || (live.act === id && live.buzz)) ? { live: { screen: 'game', act: id, buzz: { id: newId(), open: false, slot: k } } } : {};
  const task = g.tasks?.[cur], usual = (ko ? task?.step : task?.points) ?? g.points ?? 10, [amount, setAmount] = useState({}), step = amount[cur] ?? usual;
  const song = cur !== 'm' ? cur : (known(g.cur) ? g.cur : firstOpen || last) || 'm'; // the buzzers stay on the song while the host gives extra points
  const by = ko ? matchWho(g, g.tasks?.[cur], players, teams).by : side ?? (g.by === 't' && Object.keys(gameTeams(g, players, teams)).length ? 't' : 'p');
  const src = by === 'p' ? scores : teamScores, value = who => src[who]?.[id]?.[cur] || 0, set = (who, v) => setPoints(ctx, id, by, who, cur, v);
  const rows = Object.entries(by === 'p' ? players : gameTeams(g, players, teams, labels[id]?.[cur]?.set ?? slotSet(id, g, cur, teamScores))).filter(([, x]) => !x.hidden).sort((a, b) => byName(a[1].name, b[1].name));
  const noun = g.kind === 'buzz' ? 'Song' : ko ? 'Game' : 'Round', off = !!g.skip?.[cur], current = slots.find(s => s.id === cur);
  const order = Math.max(0, ...slots.map(s => s.order || 0)) + 1, k0 = `activities/${id}`;
  const blank = () => ko ? koNew(g, order) : { title: `${noun} ${order}`, points: g.points ?? 10, order };
  const addTask = (more = {}, always) => { const k = newId(); setSlot(null); return save({ [`${k0}/tasks/${k}`]: blank(), [`${k0}/cur`]: k, [`${k0}/finished`]: null, ...lockFor(k, always), ...more }); };
  const nextTask = () => { // the prepared songs come first, a new one is added only after the last
    const known = !!g.tasks?.[song], past = known ? { [`${k0}/tasks/${song}/played`]: true } : {}, n = slots[slots.findIndex(s => s.id === song) + 1];
    if (!n || !known) return addTask(past, true);
    setSlot(null); return save({ ...past, [`${k0}/cur`]: n.id, ...lockFor(n.id, true) });
  };
  const redo = () => { const k = newId(); setSlot(null); dropReplay(id); return change(ctx, { [`${k0}/skip/${cur}`]: true, [`${k0}/tasks/${k}`]: ko ? { ...koNew(task, order), title: `${task.title} again` } : { title: `${task.title} again`.slice(0, 40), points: task.points ?? g.points ?? 10, ...(g.kind === 'buzz' ? { songPts: task.points } : {}), order }, [`${k0}/cur`]: k, [`${k0}/finished`]: null }, lockFor(k)).then(() => toast(`${task.title} no longer counts. Play the new one now.`)); };
  const drop = async () => {
    if (!await ask(`Delete ${task.title}?`, 'Its points are deleted too. You can undo this.', 'Delete')) return;
    const up = { [`${k0}/tasks/${cur}`]: null, [`${k0}/skip/${cur}`]: null };
    for (const [root, all] of [['scores', scores], ['teamScores', teamScores]]) for (const who in all) for (const s of [cur, 'tm_' + cur]) if (all[who]?.[id]?.[s] !== undefined) up[`${root}/${who}/${id}/${s}`] = null;
    setForm(null); setSlot(null); change(ctx, up, lockFor(null));
  };
  const onHere = live.screen === 'game' && live.act === id;
  return html`<div class=${quiz ? 'stack' : 'split half-' + half}>
    ${!quiz && html`<div class="stack"><div class="card stack">${ko && html`<${g.kind === 'rank' ? Placing : Knockout} key=${cur === 'm' ? last : cur} ...${{ id, g, tid: cur === 'm' ? last : cur, addTask }} />`}${g.kind === 'buzz' && html`<${Buzzer} ...${{ id, g, step: amount[song] ?? g.tasks?.[song]?.points ?? g.points ?? 10, cur: song, nextTask }} />`}<${TimerBox} ...${{ id, g, live, onHere }} /></div><${Notes} id=${id} /></div>`}
    <section class="card stack"><div class="row between"><h2>Points</h2><${Undo} /></div>
      ${ko && html`<p class="muted">Filled in for you. Change any number here if someone deserves more or less.</p>`}
      <div class="chips" role="group" aria-label="Round">${slots.map(s => html`<button aria-pressed=${s.id === cur} class=${g.skip?.[s.id] ? 'off' : ''} onClick=${() => choose(s.id)}>${s.title}${s.points !== undefined && html`<small>${fmt(s.points)} pts</small>`}</button>`)}
        <button aria-pressed=${cur === 'm'} onClick=${() => choose('m')}>Extra points</button>${!quiz && html`<button class="add" onClick=${() => addTask()}>+ ${noun}</button>`}</div>
      ${current && html`<div class="row wrap tools">${task && html`<button class="btn small ghost" onClick=${() => setForm({ ...task })}>Edit ${task.title}</button>`}
        <button class="btn small ghost" onClick=${() => change(ctx, { [`${k0}/skip/${cur}`]: off ? null : true })}>${off ? 'Count it again' : "Don't count"}</button>
        ${task && html`<button class="btn small ghost" onClick=${redo}>Redo without counting this one</button>`}</div>`}
      ${off && html`<p class="error">${current?.title} does not count in anyone's total.</p>`}
      ${!ko && html`<${Seg} label="Who scores" value=${by} onChange=${setBy} options=${[['p', 'Players'], ['t', 'Teams']]} />`}
      ${by === 't' && html`<p class="muted">Every member gets the team's points too.</p>`}
      ${!rows.length && html`<p class="muted">${by === 't' ? 'Make teams first, under Who plays.' : 'Nobody has joined yet.'}</p>`}
      <div class="row between"><span>Points per tap</span><${NumberBox} value=${step} label="Points per tap" onSet=${v => setAmount({ ...amount, [cur]: Math.abs(v) })} /></div>
      <ul class="lines sheet">${rows.map(([who, x]) => html`<li key=${who}><span><${Ico} of=${x.emoji || 'users'} /> ${x.name}<small>${fmt(gameTotal((by === 'p' ? ctx.valid : ctx.validTeams)[who]?.[id]))} in this game</small></span>
        <div class="stepper"><button class="btn ghost" aria-label=${`Take ${step} from ${x.name}`} onClick=${() => set(who, value(who) - step)}>−</button>
        <${NumberBox} value=${value(who)} label=${`Points for ${x.name}`} onSet=${v => set(who, v)} />
        <button class="btn" aria-label=${`Give ${step} to ${x.name}`} onClick=${() => set(who, value(who) + step)}>+</button></div></li>`)}</ul></section>
    ${form && html`<${Modal} title="Round" onClose=${() => setForm(null)}><form class="stack" onSubmit=${async e => { e.preventDefault(); await save({ [`${k0}/tasks/${cur}/title`]: form.title.trim() || noun, ...(ko ? {} : { [`${k0}/tasks/${cur}/points`]: Math.max(0, int(form.points)), ...(g.kind === 'buzz' ? { [`${k0}/tasks/${cur}/songPts`]: Math.max(0, int(form.points)) } : {}) }) }); setForm(null); }}>
      <${Field} label="Name" hint="Players see this next to their points."><input value=${form.title} maxlength="40" onInput=${e => setForm({ ...form, title: e.target.value })} /><//>
      ${!ko && html`<${Field} label="Points"><input type="number" inputmode="numeric" value=${form.points} onInput=${e => setForm({ ...form, points: e.target.value })} /><//>`}<div class="row between"><button type="button" class="btn ghost danger" onClick=${drop}>Delete ${noun.toLowerCase()}</button><button class="btn">Save</button></div></form><//>`}</div>`;
}

// Tap everyone who is out. The points climb by themselves from round to round, and every number can be changed.
function Knockout({ id, g, tid, addTask }) {
  const ctx = useHost(), { live } = ctx, t = g.tasks?.[tid] || koNew(g, 1), { by, who: players } = matchWho(g, t, ctx.players, ctx.teams), scores = by === 't' ? ctx.teamScores : ctx.scores, [sel, setSel] = useState([]), [own, setOwn] = useState(null);
  const rounds = koRounds(t), n = rounds.length + 1, left = koLeft(t, players), chosen = sel.filter(p => left.includes(p)), pts = own ?? koPoints(t, n), name = p => players[p]?.name || 'Someone who left';
  const key = tid || newId(), base = `activities/${id}`, start = t.start ?? 0, step = t.step ?? 5;
  const store = (next, more = {}) => {
    const up = { [`${base}/tasks/${key}`]: by === 't' ? { ...next, side: 't', set: t.set ?? currentSet(g) } : next, [`${base}/cur`]: key, ...more };
    if (!!next.done !== !!t.done) up[`${base}/finished`] = next.done ? true : null;
    for (const [p, v] of Object.entries(koDiff(t, next, p => scores[p]?.[id]?.[key]))) if (players[p]) Object.assign(up, award(ctx, id, by, p, key, v));
    dropReplay(id); setSel([]); setOwn(null); return change(ctx, up);
  };
  const onScreens = () => { if (live.status !== 'open' && live.act !== id) save({ live: { screen: 'game', act: id } }); };
  const knock = async () => {
    const rest = left.filter(p => !chosen.includes(p));
    if (!rest.length && !await ask('Is everyone out?', 'Then this game ends without a winner.', 'Everyone is out')) return;
    const next = koOut(t, chosen, pts);
    await store(rest.length === 1 ? koWin(next, rest[0]) : rest.length ? next : { ...next, done: true }); onScreens();
    if (rest.length === 1) toast(`${name(rest[0])} wins!`);
  };
  const Names = ({ list }) => html`<div class="row wrap outs">${list.map(p => html`<button aria-label=${`Bring back ${name(p)}`} onClick=${() => store(koBack(t, p))}><${Ico} of=${players[p]?.emoji} /> ${name(p)} <${Ico} of="undo" /></button>`)}</div>`;
  const resting = Object.keys(t.out || {}).filter(p => t.out[p] === 'none' && players[p]);
  return html`<div class="row between"><h2>${t.done ? `${t.title} is over` : `${t.title}, round ${n}`}</h2>${!t.done && html`<b class="pill">${left.length} still in</b>`}</div>
    ${t.done ? html`<div class="first"><small>${t.winner ? 'Winner' : 'No winner'}</small>${t.winner && html`<b><${Ico} of="crown" /> ${name(t.winner)}</b><div class="row"><span>Points</span><${NumberBox} value=${t.winPoints || 0} label="Points for the winner" onSet=${v => store(koSetPoints(t, 'win', v))} /></div>`}
        <div class="row wrap"><button class="btn" onClick=${() => addTask()}>Play another game</button>${t.winner && html`<button class="btn stop" onClick=${() => store(koBack(t, t.winner))}>Not over yet</button>`}</div></div>`
      : left.length === 1 && rounds.length ? html`<button class="btn big" onClick=${() => store(koWin(t, left[0]))}>${name(left[0])} is the winner</button>`
      : html`<p class="muted">Tap everyone who is out in this round.</p>
        <div class="picks">${left.map(p => html`<button key=${p} aria-pressed=${chosen.includes(p)} onClick=${() => setSel(chosen.includes(p) ? chosen.filter(x => x !== p) : [...chosen, p])}><${Ico} of=${players[p].emoji} /> ${players[p].name}</button>`)}</div>
        ${!left.length && html`<p class="muted">${by === 't' ? 'Make teams first, under Who plays.' : 'Nobody has joined yet.'}</p>`}
        <div class="row between"><span>Points for going out now</span><${NumberBox} value=${pts} label="Points for this round" onSet=${setOwn} /></div>
        <div class="row"><button class="btn big" disabled=${!chosen.length} onClick=${knock}>${chosen.length ? `${plural(chosen.length, by === 't' ? 'team' : 'player')} out` : 'Choose who is out'}</button>${chosen.length > 0 && html`<button class="btn ghost" onClick=${() => store(koRest(t, chosen))}>Not playing</button>`}</div>`}
    ${rounds.length > 0 && html`<ol class="lines rounds">${rounds.map(r => html`<li key=${r.id}><div class="row between"><b>Out in round ${r.n}</b><${NumberBox} value=${r.points} label=${`Points for round ${r.n}`} onSet=${v => store(koSetPoints(t, r.id, v))} /></div><${Names} list=${Object.keys(t.out || {}).filter(p => t.out[p] === r.id && players[p])} /></li>`)}</ol>`}
    ${resting.length > 0 && html`<div><small>Not playing</small><${Names} list=${resting} /></div>`}
    <div class="row between"><span>Round 1 gives</span><${NumberBox} value=${start} label="Points for the first round" onSet=${v => store(koSettle(t, { start: v }), { [`${base}/start`]: v })} /></div>
    <div class="row between"><span>Each new round adds</span><${NumberBox} value=${step} label="More points each round" onSet=${v => store(koSettle(t, { step: v }), { [`${base}/step`]: v })} /></div>
    <${Undo} />`;
}

function Notes({ id }) {
  const { secret } = useHost(), text = secret.notes?.[id] || '', [t, set] = useState(null);
  return html`<details class="card"><summary>Host notes <small>Only you see this</small></summary>
    <textarea rows="12" aria-label="Host notes" placeholder="Song titles, words to draw or act, rules…" value=${t ?? text} onInput=${e => set(e.target.value)} onBlur=${() => { if (t !== null && t !== text) save({ [`secret/notes/${id}`]: t || null }); set(null); }}></textarea></details>`;
}

// Tap people in the order they finish. First place gets the most and the last person is placed by itself.
function Placing({ id, g, tid, addTask }) {
  const ctx = useHost(), { live } = ctx, t = g.tasks?.[tid] || koNew(g, 1), { by, who: players } = matchWho(g, t, ctx.players, ctx.teams), scores = by === 't' ? ctx.teamScores : ctx.scores, [rest, setRest] = useState(false);
  const places = (t.places || []).filter(p => players[p]), left = rkLeft(t, players), key = tid || newId(), base = `activities/${id}`, name = p => players[p]?.name;
  const store = (next, more = {}) => {
    const up = { [`${base}/tasks/${key}`]: by === 't' ? { ...next, side: 't', set: t.set ?? currentSet(g) } : next, [`${base}/cur`]: key, ...more };
    if (!!next.done !== !!t.done) up[`${base}/finished`] = next.done ? true : null;
    for (const [p, v] of Object.entries(koDiff(t, next, p => scores[p]?.[id]?.[key], rkScores))) if (players[p]) Object.assign(up, award(ctx, id, by, p, key, v));
    dropReplay(id); return change(ctx, up);
  };
  const update = (c, auto) => store(rkUpdate(t, players, c, auto));
  const tap = async p => {
    if (twiceIn(`${key}${p}`)) return;
    if (places.includes(p)) return update({ places: places.filter(x => x !== p) }, false);
    if (rest) return update({ out: { ...t.out, [p]: 'none' } });
    await update({ places: [...places, p] });
    if (live.status !== 'open' && live.act !== id) save({ live: { screen: 'game', act: id } });
  };
  const move = (i, d) => { const a = [...places]; [a[i], a[i + d]] = [a[i + d], a[i]]; update({ places: a }); };
  const back = p => { const out = { ...t.out }; delete out[p]; update({ out, done: null }, false); };
  const stop = async () => { if (await ask('End the game here?', `${plural(left.length, by === 't' ? 'team' : 'player')} did not finish and get 0 points.`, 'End game')) update({ done: true }); };
  const all = [...places, ...left].sort((a, b) => byName(name(a), name(b))), resting = Object.keys(t.out || {}).filter(p => players[p]);
  return html`<div class="row between"><h2>${t.done ? `${t.title} is over` : `${t.title}: who is ${ordinal(places.length + 1)}?`}</h2>${!t.done && html`<b class="pill">${left.length} to go</b>`}</div>
    ${t.done ? html`<div class="first"><small>Winner</small><b><${Ico} of="crown" /> ${name(places[0]) || 'Someone who left'}</b><button class="btn" onClick=${() => addTask()}>Play another game</button></div>`
      : html`<p class="muted">${rest ? 'Tap everyone who is not playing.' : 'Tap people in the order they finish. Tap again to take someone out.'}</p>
        <div class="picks placing">${all.map(p => { const n = places.indexOf(p) + 1; return html`<button key=${p} aria-pressed=${n > 0} disabled=${rest && n > 0} aria-label=${n ? `${name(p)}, ${ordinal(n)}` : name(p)} onClick=${() => tap(p)}>${n > 0 && html`<i>${n}</i>`}<${Ico} of=${players[p].emoji} /> ${name(p)}</button>`; })}</div>
        ${!all.length && html`<p class="muted">${by === 't' ? 'Make teams first, under Who plays.' : 'Nobody has joined yet.'}</p>`}
        <div class="row wrap"><button class="btn small ghost" aria-pressed=${rest} onClick=${() => setRest(!rest)}>${rest ? 'Back to finishing order' : 'Someone is not playing'}</button>${places.length > 0 && html`<button class="btn small ghost" onClick=${stop}>End here</button>`}</div>`}
    ${places.length > 0 && html`<ol class="lines finish">${places.map((p, i) => html`<li key=${p}><b>${ordinal(i + 1)}</b><span><${Ico} of=${players[p].emoji} /> ${name(p)}</span>
      <button class="icon" aria-label=${`Move ${name(p)} up`} disabled=${!i} onClick=${() => move(i, -1)}><${Ico} of="up" /></button><button class="icon" aria-label=${`Move ${name(p)} down`} disabled=${i === places.length - 1} onClick=${() => move(i, 1)}><${Ico} of="down" /></button>
      <${NumberBox} value=${rkPoints(t, i + 1)} label=${`Points for ${ordinal(i + 1)} place`} onSet=${v => update({ own: { ...t.own, ['p' + (i + 1)]: v } })} /></li>`)}</ol>`}
    ${resting.length > 0 && html`<div><small>Not playing</small><div class="row wrap outs">${resting.map(p => html`<button aria-label=${`Bring back ${name(p)}`} onClick=${() => back(p)}><${Ico} of=${players[p].emoji} /> ${name(p)} <${Ico} of="undo" /></button>`)}</div></div>`}
    <div class="row between"><span>Last place gets</span><${NumberBox} value=${t.start ?? 0} label="Points for last place" onSet=${v => store(rkUpdate(t, players, { start: v }), { [`${base}/start`]: v })} /></div>
    <div class="row between"><span>Each better place adds</span><${NumberBox} value=${t.step ?? 5} label="More points each place" onSet=${v => store(rkUpdate(t, players, { step: v }), { [`${base}/step`]: v })} /></div>
    <${Undo} />`;
}

// One song, one winner. "Correct" gives the points, locks every buzzer and ends the round in a single step.
// After a decision other buttons move under the finger. The second half of a double tap must not hit them.
let decidedAt = 0;
const settling = () => Date.now() - decidedAt < 400;
function Buzzer({ id, g, step, cur, nextTask }) {
  const ctx = useHost(), { live, players, scores } = ctx, mine = live.screen === 'game' && live.act === id && live.buzz, buzz = mine && (!mine.slot || mine.slot === cur) ? mine : null;
  const order = Object.entries(useDb(buzz ? `buzz/${buzz.id}` : null) || {}).filter(([p]) => players[p]).sort((a, b) => a[1] - b[1]);
  const timer = live.timer?.endsAt > now() ? live.timer : null; // a finished timer would lock the buzzers again at once
  const task = `activities/${id}/tasks/${cur}/won`, known = !!g.tasks?.[cur], won = buzz?.won || g.tasks?.[cur]?.won;
  const newBuzz = (open, keep) => save({ live: { screen: 'game', act: id, buzz: { id: newId(), open, slot: cur }, timer: keep && buzz ? timer : null }, ...(known ? { [`activities/${id}/cur`]: cur } : {}) });
  const first = won ? null : order.find(([p]) => !buzz.out?.[p])?.[0];
  const teams = g.by === 't' ? gameTeams(g, players, ctx.teams) : {}, side = sideMap(teams), tid = side[first], label = p => side[p] ? `${teams[side[p]].name} · ` : '';
  const has = (team, p) => (team ? ctx.teamScores[team] : scores[p])?.[id]?.[cur] || 0;
  const bonus = g.bonus ?? 0; // for naming the artist as well
  const judge = (ok, artist) => {
    if (won || !first || twiceIn(`${buzz.id}${ok}`)) return;
    decidedAt = Date.now();
    const pts = step + (artist ? bonus : 0), by = ok ? pts : -(g.wrong || 0), up = award(ctx, id, tid ? 't' : 'p', tid || first, cur, int(has(tid, first) + by) || null), win = { id: first, pts, ...(artist ? { bonus } : {}), ...(tid ? { team: tid } : {}) };
    const out = v => Object.fromEntries((tid ? teams[tid].members : [first]).map(p => [`live/buzz/out/${p}`, v])); // a wrong answer locks out the whole team
    if (ok && known) up[task] = win;
    dropReplay(id);
    change(ctx, up, ok ? { 'live/buzz/open': false, 'live/buzz/won': win, 'live/timer': null } : out(true),
      { buzz: buzz.id, won: ok && `${id}/${cur}`, back: ok ? { 'live/buzz/won': null } : out(null) });
  };
  // The artist was named a moment after the song was already marked correct.
  const addArtist = () => {
    if (won.bonus || settling() || twiceIn(`artist${cur}`)) return;
    decidedAt = Date.now();
    const more = { ...won, pts: won.pts + bonus, bonus };
    dropReplay(id);
    change(ctx, { ...award(ctx, id, won.team ? 't' : 'p', won.team || won.id, cur, int(has(won.team, won.id) + bonus) || null), ...(known ? { [task]: more } : {}) }, buzz ? { 'live/buzz/won': more } : {},
      { buzz: buzz?.id, won: `${id}/${cur}`, back: { 'live/buzz/won': won } });
  };
  const takeBack = () => {
    if (settling()) return;
    again();
    for (let i = history.length - 1; i >= 0; i--) if (history[i].won === `${id}/${cur}`) history.splice(i, 1);
    save({ ...(won.team || players[won.id] ? award(ctx, id, won.team ? 't' : 'p', won.team || won.id, cur, int(has(won.team, won.id) - won.pts) || null) : {}), ...(known ? { [task]: null } : {}), ...(buzz ? { 'live/buzz/won': null } : {}) });
  };
  return html`<div class="row between"><h2>Everyone's buzzer <small>${g.tasks?.[cur]?.title || ''}</small></h2><b class=${buzz?.open ? 'pill on' : 'pill'}>${won ? 'Round over' : buzz?.open ? 'Open' : 'Locked'}</b></div>
    ${won ? html`<div class="first" role="status"><small>Round over</small><b>${label(won.id)}<${Ico} of=${players[won.id]?.emoji} /> ${players[won.id]?.name || 'Someone who left'} got it</b><span>+${fmt(won.pts)} points${won.bonus ? `, with ${fmt(won.bonus)} for the artist` : ''}</span>${bonus > 0 && !won.bonus && (won.team || players[won.id]) && html`<button class="btn yes" onClick=${addArtist}>Artist too +${fmt(bonus)}</button>`}<button class="btn small stop" onClick=${takeBack}>Take it back</button></div>`
    : html`<div class="row three"><button class="btn" disabled=${buzz?.open} onClick=${() => buzz ? save({ 'live/buzz/open': true, 'live/timer': timer }) : newBuzz(true)}>Open all</button>
      <button class="btn stop" disabled=${!buzz?.open} onClick=${() => save({ 'live/buzz/open': false })}>Lock all</button>
      <button class="btn ghost" onClick=${() => newBuzz(true, true)}>Reset all</button></div>`}
    ${first && html`<div class="first"><small>${order.length > 1 ? 'Up now' : 'Buzzed first'}</small><b>${label(first)}<${Ico} of=${players[first]?.emoji} /> ${players[first]?.name}</b>
      <div class="row"><button class="btn yes" onClick=${() => judge(true)}>Correct +${fmt(step)}</button><button class="btn stop" onClick=${() => judge(false)}>Wrong −${g.wrong || 0}</button></div>
      ${bonus > 0 && html`<button class="btn yes wide" onClick=${() => judge(true, true)}>Song and artist +${fmt(step + bonus)}</button>`}</div>`}
    ${!won && order.length > 0 && html`<ol class="lines">${order.map(([p, t], i) => html`<li key=${p} class=${buzz.out?.[p] ? 'dim' : ''}><span>${i + 1}. <${Ico} of=${players[p]?.emoji} /> ${players[p]?.name}${side[p] && html`<small>${teams[side[p]].name}</small>`}</span><b>${i ? `+${((t - order[0][1]) / 1000).toFixed(2)} s` : 'first'}</b></li>`)}</ol>`}
    <button class=${won ? 'btn big' : 'btn ghost'} onClick=${() => { if (!settling() && !twiceIn('next')) nextTask(); }}>Next song</button>`;
}

function TimerBox({ id, g, live, onHere }) {
  const secs = g.timer || 300, on = onHere && live.timer, set = timer => save(onHere ? { 'live/timer': timer } : { live: { screen: 'game', act: id, timer } });
  return html`<div class="row between"><h2>Timer</h2>${on ? html`<${Timer} timer=${live.timer} />` : null}</div>
    <div class="row"><div class="grow"><${TimeSelect} noLimit=${false} value=${secs} onChange=${timer => save({ [`activities/${id}/timer`]: timer })} /></div>
      <button class="btn" onClick=${() => set({ endsAt: now() + secs * 1000 })}>${on ? 'Restart' : 'Start'}</button>
      ${on && html`<button class="btn ghost" onClick=${() => set(null)}>Stop</button>`}</div>
    ${!onHere && html`<button class="btn ghost" onClick=${async () => { if (live.status !== 'open' || await ask('A question is still open', 'It stops without results if you show this game now.', 'Show this game')) save({ live: { screen: 'game', act: id } }); }}>Show this game on all screens</button>`}
    ${on && html`<button class="btn ghost" onClick=${() => set({ endsAt: Math.max(now(), live.timer.endsAt) + 30000 })}>Add 30 s</button>`}`;
}

// How much every game counts. The defaults come from tests/balance.mjs, which plays thousands of made-up nights.
function FairCard() {
  const ctx = useHost(), { games, plain } = ctx, list = withProgress(ctx), all = list.reduce((n, g) => n + worthOf(g), 0), own = list.some(g => g.worth !== undefined || g.turns !== undefined);
  const set = (g, k, v) => change(ctx, { [`activities/${g.id}/${k}`]: Math.max(k === 'turns' ? 1 : 0, v) });
  return html`<section class="card stack fair"><div class="row between wrap"><h2>How games count</h2><div class="grow"><${Seg} label="Scoring" value=${plain ? 'plain' : 'fair'} onChange=${v => save({ 'settings/plain': v === 'plain' ? true : null })} options=${[['fair', 'Fair stars'], ['plain', 'Plain points']]} /></div></div>
    ${plain ? html`<p class="muted">All points are simply added up. A game with many questions or big numbers can decide the whole night.</p>`
      : html`<p class="muted">Points decide who is good in one game. Each game then gives stars, half for the place and half for the points compared with the best player. So one lucky game or one huge number cannot decide the night. Winning every game gives ${fmt(all)} stars. You can change every number here, or tap a player to change their stars.</p>
        <ul class="lines">${list.map(g => html`<li key=${g.id}><span><${Ico} of=${g.emoji} /> ${g.title}<small>${g.played >= turnsOf(g) ? 'Counts fully now' : `Counts fully after ${plural(turnsOf(g), isQuiz(g) ? 'question' : g.kind === 'buzz' ? 'song' : byTap(g) ? 'game' : 'round')}, ${g.played} played`}</small></span>
          <label class="mini"><small>Needed</small><${NumberBox} value=${turnsOf(g)} label=${`Rounds until ${g.title} counts fully`} onSet=${v => set(g, 'turns', v)} /></label><label class="mini"><small>Most stars</small><${NumberBox} value=${worthOf(g)} label=${`Most stars in ${g.title}`} onSet=${v => set(g, 'worth', v)} /></label></li>`)}</ul>
        ${own && html`<button class="btn small ghost" onClick=${() => change(ctx, Object.fromEntries(list.flatMap(g => [[`activities/${g.id}/worth`, null], [`activities/${g.id}/turns`, null]])))}>Back to the recommended values</button>`}`}</section>`;
}

function Overview() {
  const ctx = useHost(), { players, teams, scores, valid, validTeams, games, labels } = ctx, [act, setAct] = useState(''), [who, setWho] = useState(null), [mode, setBy] = useState('p'), [reset, setReset] = useState(false);
  const shown = boardTeams(ctx, act), by = Object.keys(shown).length ? mode : 'p', raw = totals(players, shown, valid, validTeams, act || undefined, games), night = Object.fromEntries(Object.entries(ctx.night).map(([p, n]) => [p, nightTotal(n)])), t = act ? raw : { p: night, t: ctx.plain ? raw.t : teamStars(players, shown, ctx.night) }, plainNow = !!act || ctx.plain, list = by === 'p' ? ranking(players, t.p) : ranking(shown, t.t);
  const announce = async () => {
    if (!await ask('Announce the winners?', 'Every phone and the TV will show the top 3 places with names and points.', 'Announce')) return;
    const all = { p: night, t: ctx.plain ? totals(players, teams, valid, validTeams, undefined, games).t : teamStars(players, teams, ctx.night) }, top = l => l.filter(x => x.rank <= 3).map(({ name, emoji, pts, rank }) => ({ name, emoji: emoji || 'users', pts, rank }));
    save({ live: { screen: 'podium', unit: ctx.plain ? 'pts' : 'stars', top: top(ranking(players, all.p)), ...(Object.keys(teams).length ? { teams: top(ranking(teams, all.t)) } : {}) } });
  };
  const p = players[who];
  return html`<div class="stack"><div class="row between wrap"><h1>Scores</h1><div class="row"><button class="btn small ghost" disabled=${!playing(players).length} onClick=${() => setReset(true)}>Reset points</button><${Undo} /></div></div><p class="muted">Only you see this page. Tap a player to change, correct or remove any of their points.</p><div class="split"><div class="stack">
    <${Field} label="Show"><select value=${act} onChange=${e => setAct(e.target.value)}><option value="">All games together</option>${sorted(games).map(g => html`<option value=${g.id}>${g.title}</option>`)}</select><//>
    ${Object.keys(shown).length > 0 && html`<${Seg} label="Rank" value=${by} onChange=${setBy} options=${[['p', 'Players'], ['t', 'Teams']]} />`}
    <ol class="lines card board">${list.map(x => html`<li key=${x.id}><button disabled=${by === 't'} onClick=${() => setWho(x.id)}><i>${x.rank}</i><span><${Ico} of=${x.emoji || 'users'} /> ${x.name}</span><b><${Stars} n=${x.pts} plain=${plainNow} /></b></button></li>`)}</ol>
    ${!list.length && html`<p class="muted">Nobody has joined yet.</p>`}
    <button class="btn big" disabled=${!list.length} onClick=${announce}>Announce the winners</button></div>
    <${FairCard} /></div>
    ${p && html`<${PersonPoints} who=${who} onClose=${() => setWho(null)} />`}${reset && html`<${ResetPoints} start=${act} onClose=${() => setReset(false)} />`}</div>`;
}

// Every single entry of one player. All of it can be typed over or removed, in every game and at any time.
function PersonPoints({ who, onClose }) {
  const ctx = useHost(), { players, games, scores, valid, labels, plain, night, fix, mode } = ctx, p = players[who], bonus = bonusKey(mode);
  if (!p) return null;
  const rows = g => { // questions and rounds in order, also those without points, so points can be given afterwards
    const own = scores[who]?.[g.id] || {}, known = isQuiz(g) ? Object.entries(labels[g.id] || {}).sort((a, b) => a[1].n - b[1].n).map(([k, l]) => [k, `${l.n}. ${l.prompt || 'Photo'}`]) : sorted(g.tasks).map(t => [t.id, t.title]);
    const list = known.flatMap(([k, t]) => { const has = [k, 'tm_' + k].filter(s => own[s] !== undefined); return (has.length ? has : [k]).map(s => [s, t + (s === k ? '' : ' (team)')]); });
    return [...list, ...Object.keys(own).filter(s => s !== 'm' && !list.some(([x]) => x === s)).map(s => [s, 'Other points']), ['m', 'Extra points']];
  };
  const reset = async (acts, text) => { await resetPoints(ctx, [who], acts); toast(text); };
  return html`<${Modal} title=${p.name} icon=${p.emoji} onClose=${onClose}><div class="stack"><div class="row between"><b>Total</b><b class="big"><${Stars} n=${nightTotal(night[who])} plain=${plain} /></b></div>
    ${sorted(games).map(g => { const all = gameTotal(valid[who]?.[g.id]), own = scores[who]?.[g.id] || {}, fixed = fix[who]?.[g.id] !== undefined; return html`<section class="gamescore" key=${g.id}>
      <div class="row between"><h3><${Ico} of=${g.emoji} /> ${g.title}</h3><div class="row"><${NumberBox} value=${all} label=${`Points in ${g.title}`} onSet=${v => setEntry(ctx, who, g.id, 'm', (own.m || 0) + v - all)} /><small>pts</small></div></div>
      ${!plain && html`<div class="row between"><small>${fixed ? 'Stars, set by you' : 'Stars, automatic'}</small><div class="row">${fixed && html`<button class="btn small ghost" onClick=${() => change(ctx, { [`fix/${who}/${g.id}`]: null })}>Automatic</button>`}<${NumberBox} value=${night[who]?.[g.id] || 0} label=${`Stars in ${g.title}`} onSet=${v => change(ctx, { [`fix/${who}/${g.id}`]: v })} /><${Ico} of="star" label="stars" /></div></div>`}
      <details><summary><small>Every ${isQuiz(g) ? 'question' : g.kind === 'buzz' ? 'song' : byTap(g) ? 'game' : 'round'}</small></summary><ul class="lines entries">${rows(g).map(([s, t]) => { const off = g.skip?.[slotOf(s)], v = own[s] || 0; return html`<li key=${s} class=${off ? 'off' : ''}><span>${t}${off && html`<small>Does not count</small>`}</span>
          <${NumberBox} value=${v} label=${`${g.title}: ${t}`} onSet=${n => setEntry(ctx, who, g.id, s, n)} /><button class="icon danger" aria-label=${`Remove points: ${g.title}, ${t}`} disabled=${!v} onClick=${() => setEntry(ctx, who, g.id, s, 0)}><${Ico} of="x" /></button></li>`; })}</ul>
        <button class="btn small ghost danger" disabled=${!Object.keys(own).length && !fixed} onClick=${() => reset([g.id], `${p.name} is at 0 in ${g.title}`)}>Reset ${g.title}</button></details></section>`; })}
    <div class="row between"><span>Bonus or penalty for the whole night</span><${NumberBox} value=${fix[who]?.[bonus] || 0} label="Bonus" onSet=${v => change(ctx, { [`fix/${who}/${bonus}`]: v || null })} /></div>
    <div class="row between"><button class="btn ghost danger" onClick=${() => reset(Object.keys(games), `${p.name} is at 0`)}>Reset all their points</button><${Undo} /></div></div><//>`;
}

// One player, some players or everyone, in one game or in all of them.
function ResetPoints({ start, onClose }) {
  const ctx = useHost(), { players, games, valid, mode } = ctx, all = playing(players).sort((a, b) => byName(players[a].name, players[b].name)), [sel, setSel] = useState([]), [act, setAct] = useState(start || '');
  const chosen = sel.filter(p => all.includes(p)), acts = act ? [act] : Object.keys(games), pts = p => acts.reduce((n, a) => n + gameTotal(valid[p]?.[a]), 0);
  const go = async () => { await resetPoints(ctx, chosen, acts); toast(`${plural(chosen.length, 'player')} set to 0. Use Undo to bring the points back.`); onClose(); };
  return html`<${Modal} title="Reset points" onClose=${onClose}><div class="stack"><${Field} label="In"><select value=${act} onChange=${e => setAct(e.target.value)}><option value="">All games${mode === 'try' ? ' of the try-out' : ''}</option>${sorted(games).map(g => html`<option value=${g.id}>${g.title}</option>`)}</select><//>
    <div class="row between"><b>Who</b><button class="btn small ghost" onClick=${() => setSel(chosen.length === all.length ? [] : all)}>${chosen.length === all.length ? 'Select nobody' : 'Select everyone'}</button></div>
    <div class="picks">${all.map(p => html`<button key=${p} aria-pressed=${chosen.includes(p)} onClick=${() => setSel(chosen.includes(p) ? chosen.filter(x => x !== p) : [...chosen, p])}><${Ico} of=${players[p].emoji} /> ${players[p].name}<small class="block">${fmt(pts(p))} pts</small></button>`)}</div>
    <button class="btn big stop" disabled=${!chosen.length} onClick=${go}>${chosen.length ? `Reset ${plural(chosen.length, 'player')} to 0` : 'Choose who to reset'}</button></div><//>`;
}

function People() {
  const { players, teams, online, hosts, uid, logins, valid, night, plain } = useHost(), [points, setPoint] = useState(null), [pins, setPins] = useState(false), twice = sameNames(players), [guest, setGuest] = useState(''), [size, setN] = useState(null), [who, setWho] = useState(null);
  const list = Object.entries(players).sort((a, b) => a[1].name.localeCompare(b[1].name)), teamList = sorted(teams), p = players[who], count = playing(players).length, value = size ?? String(Math.min(teamList.length > 1 ? teamList.length : 3, Math.max(2, count))), n = picked(value, count);
  const make = async () => {
    if (teamList.length && !await ask('Make new teams?', 'Everyone is shuffled again. Points stay as they are.', 'Shuffle')) return;
    const up = {}, ids = Array.from({ length: n }, (_, i) => teamList[i]?.id || newId());
    teamList.slice(n).forEach(t => { up[`teams/${t.id}`] = null; });
    ids.forEach((t, i) => { up[`teams/${t}`] = { name: teams[t]?.name || `Team ${i + 1}`, color: teamColor(i), order: i }; });
    shuffle(list.filter(([, x]) => !x.hidden)).forEach(([id], i) => { up[`players/${id}/team`] = ids[i % n]; });
    save(up);
  };
  const clear = async () => { if (await ask('Remove the party teams?', 'Everyone plays solo unless you make teams inside a game. Points stay as they are.', 'Remove teams')) save({ teams: null, ...Object.fromEntries(list.filter(([, x]) => x.team).map(([id]) => [`players/${id}/team`, null])) }); };
  const remove = async id => {
    const x = players[id], pts = Object.values(valid[id] || {}).reduce((n, g) => n + gameTotal(g), 0);
    if (!await ask(`Remove ${x.name}?`, `Their ${fmt(pts)} points are deleted too. This cannot be undone.`, 'Remove')) return;
    setWho(null); await save({ [`players/${id}`]: null, [`scores/${id}`]: null, [`hosts/${id}`]: null, [`logins/${id}`]: null, [`said/${id}`]: null, [`fix/${id}`]: null, [`night/${id}`]: null }); toast(`${x.name} is removed`);
  };
  const add = e => { e.preventDefault(); if (list.some(([, x]) => norm(x.name) === norm(guest) && guest.trim())) return toast(`${guest.trim()} is already in the list.`); if (guest.trim()) save({ [`players/guest_${newId()}`]: { name: guest.trim(), emoji: AVATARS[Math.floor(Math.random() * AVATARS.length)], guest: true, joinedAt: Date.now() } }).then(() => setGuest('')); };
  return html`<div class="stack"><h1>People</h1>
    <section class="card stack"><h2>Party teams</h2><p class="muted">For the whole night. To play solo or with new teams in one game, open that game and use <b>Who plays</b>.</p>${teamList.map(t => html`<div class="row" key=${t.id}><i class="dot" style=${`background:${t.color}`}></i><input class="grow" aria-label="Team name" value=${t.name} maxlength="24" onChange=${e => save({ [`teams/${t.id}/name`]: e.target.value.trim() || t.name })} /><span class="muted">${list.filter(([, x]) => x.team === t.id).length}</span></div>`)}
      <div class="row"><div class="grow"><${TeamPick} n=${count} value=${value} onChange=${setN} /></div><button class="btn keep" onClick=${make}>${teamList.length ? 'Shuffle again' : 'Make random teams'}</button></div>
      ${teamList.length > 0 && html`<button class="btn small ghost" onClick=${clear}>Remove party teams</button>`}</section>
    <section class="card"><div class="row between"><h2>Players <small>${list.filter(([, x]) => !x.hidden).length}</small></h2><button class="btn small ghost" aria-pressed=${pins} onClick=${() => setPins(!pins)}>${pins ? 'Hide PINs' : 'Show PINs'}</button></div>
      ${twice.size > 0 && html`<p class="error">Some names are in the list twice. Remove the one they no longer use.</p>`}<ul class="lines board people">${list.map(([id, x]) => html`<li key=${id}><button onClick=${() => setWho(id)}><i class=${online[id] ? 'dot live' : 'dot'} aria-label=${online[id] ? 'Online' : 'Offline'}></i><span><${Ico} of=${x.emoji} /> ${x.name}<small>${[hosts[id] && 'Host', x.guest && 'No phone', twice.has(id) && 'Same name twice', teams[x.team]?.name].filter(Boolean).join(' · ')}</small>${pins && !x.guest && !hosts[id] && html`<small class="pin">${logins[id] ? html`Login: ${logins[id].name} · PIN: <b>${logins[id].pin}</b>` : 'PIN not saved yet'}</small>`}</span><b><${Stars} n=${nightTotal(night[id])} plain=${plain} /></b></button>
        ${id !== uid ? html`<button class="icon danger" aria-label=${`Remove ${x.name}`} onClick=${() => remove(id)}><${Ico} of="x" /></button>` : html`<span class="icon"></span>`}</li>`)}</ul></section>
    <form class="row" onSubmit=${add}><input class="grow" aria-label="Name" placeholder="Someone without a phone" maxlength="24" value=${guest} onInput=${e => setGuest(e.target.value)} /><button class="btn">Add</button></form>
    ${p && html`<${Modal} title=${p.name} icon=${p.emoji} onClose=${() => setWho(null)}><div class="stack">${!p.guest && !hosts[who] && html`<div class="answer login"><small>Login name</small><b>${logins[who]?.name || p.name}</b><small>PIN</small><b>${logins[who]?.pin || 'Not saved yet'}</b></div>
        ${!logins[who] && html`<p class="muted">${p.name} logged in before PINs were saved. They can type it once on their start screen or under My scores.</p>`}`}
      <${Field} label="Team"><select value=${p.team || ''} onChange=${e => save({ [`players/${who}/team`]: e.target.value || null })}><option value="">No team</option>${teamList.map(t => html`<option value=${t.id}>${t.name}</option>`)}</select><//>
      ${!p.guest && who !== uid && html`<button class="btn ghost" onClick=${() => save(hosts[who] ? { [`hosts/${who}`]: null } : { [`hosts/${who}`]: true })}>${hosts[who] ? 'Stop being a co-host' : 'Make co-host (sees all answers and scores)'}</button>`}
      ${!p.hidden && html`<button class="btn ghost" onClick=${() => { setPoint(who); setWho(null); }}>Change their points</button>`}
      ${who !== uid && html`<button class="btn ghost danger" onClick=${() => remove(who)}>Remove from the party</button>`}</div><//>`}${points && html`<${PersonPoints} who=${points} onClose=${() => setPoint(null)} />`}</div>`;
}

// Everything back to zero. Questions, photos, rounds, songs and notes always stay.
function NewNight() {
  const ctx = useHost(), { games, players, hosts, uid, logins, teams, scores, teamScores, labels } = ctx, [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const guests = Object.keys(players).filter(p => p !== uid && !hosts[p]);
  const go = async everyone => {
    setBusy(true);
    const [answers, said] = await Promise.all([run(read('answers')), run(read('said'))]), or = x => Object.keys(x).length ? x : null;
    const gone = everyone ? guests : [], ids = Object.keys(games), wipe = {}, was = {}, roots = { scores, teamScores, said: said || {}, fix: ctx.fix };
    for (const id of ids) { wipe[`labels/${id}`] = null; was[`labels/${id}`] = labels[id] ?? null; wipe[`answers/${id}`] = null; was[`answers/${id}`] = answers?.[id] ?? null; }
    for (const [root, all] of Object.entries(roots)) for (const who in all) {
      if (root !== 'teamScores' && gone.includes(who)) { wipe[`${root}/${who}`] = null; was[`${root}/${who}`] = all[who]; continue; } // someone who leaves takes all their points with them
      for (const k of root === 'fix' ? [...ids, bonusKey(ctx.mode)] : ids) if (all[who][k] !== undefined) { wipe[`${root}/${who}/${k}`] = null; was[`${root}/${who}/${k}`] = all[who][k]; }
    }
    const up = { ...wipe, buzz: null, viewer: null, live: { screen: 'lobby' }, ...Object.assign({}, ...Object.entries(games).map(([id, g]) => fresh(id, g))) };
    const old = { ...was, ...Object.fromEntries(Object.entries(games).map(([id, g]) => [`activities/${id}`, g])) };
    if (everyone) {
      up.teams = null; old.teams = or(teams);
      for (const id in games) if (games[id].teams) { Object.keys(up).filter(k => k.startsWith(`activities/${id}/teams/`)).forEach(k => delete up[k]); up[`activities/${id}/teams`] = null; }
      for (const p of guests) { up[`players/${p}`] = null; old[`players/${p}`] = players[p]; up[`logins/${p}`] = null; old[`logins/${p}`] = logins[p] ?? null; }
      for (const p in players) if (!guests.includes(p) && players[p].team) { up[`players/${p}/team`] = null; old[`players/${p}/team`] = players[p].team; }
    }
    await patch(up).then(() => { history.length = 0; history.push({ old, replay: '*' }); setOpen(false); toast('New game night! Everyone is at 0 points.'); }, e => run(Promise.reject(e)));
    setBusy(false);
  };
  return html`<button class="btn" onClick=${() => setOpen(true)}>Start a new game night</button>
    ${open && html`<${Modal} title="Start a new game night?" onClose=${() => setOpen(false)}><div class="stack"><p>${ctx.mode === 'try' ? 'This is only for the try-out. The real game stays as it is. ' : 'This is for the real game. The try-out stays as it is. '}All points and answers are cleared and every game starts again. Your questions, photos, songs and notes stay.</p>
      <button class="btn big" disabled=${busy} onClick=${() => go(false)}>Same players, 0 points</button>
      <button class="btn ghost danger" disabled=${busy} onClick=${() => go(true)}>New players, remove ${plural(guests.length, 'player')}</button>
      <p class="muted">Removed players can join again with the same link. Pressed it by mistake? Use Undo under Games before you start playing or refresh this page.</p></div><//>`}`;
}

function Setup() {
  const { secret, me, uid } = useHost(), url = joinUrl(secret.code || '');
  return html`<div class="stack"><h1>Setup</h1><section class="card stack center"><h2>Invite</h2>${!secret.code ? html`<p class="muted">Creating your party code…</p>` : html`<${QR} text=${url} /><p>Party code <b class="code">${secret.code}</b></p>
      <button class="btn" onClick=${() => navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => toast(url))}>Copy invite link</button>`}</section>
    <section class="card stack"><h2>Viewer for the TV</h2><p>Open this on the laptop connected to the TV, logged in as you. Choose what it shows under <b>Present</b>. It shows points only when you pick the leaderboard or announce the winners.</p><a class="btn ghost" href="#tv" target="_blank">Open viewer</a></section>
    <section class="card stack"><h2>You</h2><label class="row"><input type="checkbox" checked=${!me?.hidden} onChange=${e => save({ [`players/${uid}/hidden`]: e.target.checked ? null : true })} />I'm playing too, include me in the scores</label>
      <button class="btn ghost" onClick=${() => { location.hash = '#play'; }}>Open my player view</button></section>
    <section class="card stack"><h2>Start fresh</h2><p>Everyone goes back to 0 points and every game starts from the beginning.</p><${NewNight} /></section>
    <${HostLogin} name=${me?.name} />
    <button class="btn ghost" onClick=${logout}>Log out</button></div>`;
}

function HostLogin({ name }) {
  const [old, setOld] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), url = `${location.origin}${location.pathname}#host`;
  const go = async e => {
    e.preventDefault(); if (!strongPassword(pw)) return toast(PASSWORD_RULE);
    setBusy(true);
    try { await changePassword(pw, old); setOld(''); setPw(''); toast('Your new password is saved'); } catch (x) { toast(/password|credential/.test(x.code) ? 'Your current password is not right.' : 'That did not save. Try again in a minute.'); }
    setBusy(false);
  };
  return html`<section class="card stack"><h2>Host login</h2><p>Open the host page on any phone or laptop: choose <b>Host</b> on the start page and log in as <b>${name}</b>.</p>
    <button class="btn ghost" onClick=${() => navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => toast(url))}>Copy host link</button>
    <details><summary>Change password</summary><form class="stack" onSubmit=${go}><${Field} label="Current password"><input type="password" value=${old} onInput=${e => setOld(e.target.value)} maxlength="40" autocomplete="current-password" /><//>
      <${NewPassword} value=${pw} onInput=${setPw} /><button class="btn" disabled=${busy || !old || !pw}>Save new password</button></form></details></section>`;
}
