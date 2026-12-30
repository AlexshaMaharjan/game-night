import { createContext, useContext, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { html, Garland, Modal, Field, Seg, Photo, Prompt, Countdown, Timer, QR, joinUrl, LETTERS, EMOJIS, ask, toast, run, plural, signed } from './ui.js';
import { useDb, patch, newId, now, logout, read } from './store.js';
import { sorted, startQuestion, reveal } from './live.js';
import { totals, ranking, isRight, correctText, problem, parseImport, shuffle, norm, gameTotal, peopleNames, waitingFor, secondsFor, timeText, int, fmt } from './logic.js';

const Ctx = createContext();
const useHost = () => useContext(Ctx);
const save = up => run(patch(up));
const isQuiz = g => g.kind === 'quiz' || g.kind === 'kid';
const KINDS = { quiz: 'Quiz, scored automatically', kid: 'Photo guessing, scored automatically', buzz: 'Buzzer, you judge', manual: 'You enter the points' };
const COLORS = ['#ff7a6b', '#7fb0ff', '#ffc233', '#5ed6a0', '#d79bff'];

export function Host({ uid, me }) {
  const [tab, setTab] = useState('games'), [open, setOpen] = useState(null);
  const ctx = { uid, me, live: useDb('live') || {}, players: useDb('players') || {}, teams: useDb('teams') || {}, games: useDb('activities') || {},
    scores: useDb('scores') || {}, teamScores: useDb('teamScores') || {}, labels: useDb('labels') || {}, online: useDb('online') || {},
    hosts: useDb('hosts') || {}, secret: useDb('secret') || {}, setOpen };
  const go = t => { setTab(t); setOpen(null); };
  const game = ctx.games[open];
  return html`<${Ctx.Provider} value=${ctx}><div class="phone host">
    <header class="top"><span class="face">🎛️</span><button class="now" disabled=${!ctx.games[ctx.live.act]} onClick=${() => { setTab('games'); setOpen(ctx.live.act); }}><b>Host</b><small>${onScreen(ctx)}</small></button>
      ${ctx.live.screen !== 'lobby' && html`<button class="btn small ghost" onClick=${() => save({ live: { screen: 'lobby' } })}>Back to lobby</button>`}</header><${Garland} />
    <main>${tab === 'games' ? (game ? html`<${Game} key=${open} id=${open} g=${game} />` : html`<${Games} />`)
      : tab === 'scores' ? html`<${Overview} />` : tab === 'people' ? html`<${People} />` : html`<${Setup} />`}</main>
    <nav class="tabs">${[['games', '🎮', 'Games'], ['scores', '⭐', 'Scores'], ['people', '👥', 'People'], ['setup', '⚙️', 'Setup']].map(([k, e, t]) =>
      html`<button aria-current=${tab === k} onClick=${() => go(k)}>${e}<span>${t}</span></button>`)}</nav></div><//>`;
}
const onScreen = ({ live, games }) => live.screen === 'podium' ? 'Phones show the winners' : live.status === 'open' ? `Question open · ${live.count || 0} in, ${live.waiting || 0} to go` : games[live.act] ? `Phones show ${games[live.act].title}` : 'Phones show the lobby';

function Games() {
  const { games, live, labels, setOpen } = useHost(), [add, setAdd] = useState(false);
  const info = g => isQuiz(g) ? `${timeText(secondsFor({}, g))} per question · ${plural(Object.keys(labels[g.id] || {}).length, 'question')} played` : `${KINDS[g.kind]}${g.tasks ? ` · ${plural(Object.keys(g.tasks).length, 'round')}` : ''}`;
  return html`<div class="stack"><h1>Games</h1><div class="gamegrid">${sorted(games).map(g => html`<button key=${g.id} class="card game" onClick=${() => setOpen(g.id)}>
      <span class="face">${g.emoji}</span><span><b>${g.title}</b><small>${info(g)}</small></span>${live.act === g.id && html`<em>On screens</em>`}</button>`)}</div>
    <button class="btn ghost" onClick=${() => setAdd(true)}>Add a game</button>
    ${add && html`<${GameForm} onClose=${() => setAdd(false)} />`}</div>`;
}

function GameForm({ id, g, onClose }) {
  const { games, setOpen, scores, teamScores } = useHost();
  const [f, set] = useState({ title: '', emoji: '🎯', kind: 'manual', by: 'p', points: 10, speed: 0, wrong: 5, seconds: 20, limit: 0, ...g });
  const num = (k, label, hint) => html`<${Field} label=${label} hint=${hint}><input type="number" inputmode="numeric" value=${f[k]} onInput=${e => set({ ...f, [k]: e.target.value })} /><//>`;
  const submit = async e => {
    e.preventDefault(); if (!f.title.trim()) return toast('Give the game a name.');
    const v = { ...f, title: f.title.trim(), points: Math.max(0, int(f.points)), speed: Math.max(0, int(f.speed)), wrong: Math.abs(int(f.wrong)), seconds: Math.max(0, int(f.seconds)), limit: Number(f.limit), order: f.order ?? Object.keys(games).length };
    await save({ [`activities/${id || newId()}`]: v }); onClose();
  };
  const del = async () => {
    if (!await ask(`Delete ${g.title}?`, 'This also deletes its questions, photos and points.', 'Delete')) return;
    const up = { [`activities/${id}`]: null, [`quiz/${id}`]: null, [`labels/${id}`]: null, [`answers/${id}`]: null, live: { screen: 'lobby' } };
    Object.values(await read(`quiz/${id}`) || {}).forEach(q => { if (q.img) up[`media/${q.img}`] = null; });
    for (const p in scores) up[`scores/${p}/${id}`] = null;
    for (const t in teamScores) up[`teamScores/${t}/${id}`] = null;
    setOpen(null); save(up);
  };
  return html`<${Modal} title=${id ? 'Game settings' : 'Add a game'} onClose=${onClose}><form class="stack" onSubmit=${submit}>
    <div class="row"><${Field} label="Icon"><input class="tiny" value=${f.emoji} maxlength="8" onInput=${e => set({ ...f, emoji: e.target.value })} /><//>
      <div class="grow"><${Field} label="Name"><input value=${f.title} maxlength="40" onInput=${e => set({ ...f, title: e.target.value })} /><//></div></div>
    ${!id && html`<${Field} label="How it works"><select value=${f.kind} onChange=${e => set({ ...f, kind: e.target.value })}>${Object.entries(KINDS).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select><//>`}
    <div class="row">${num('points', 'Usual points')}${isQuiz(f) && num('speed', 'Speed bonus', 'Up to this many extra')}${f.kind === 'buzz' && num('wrong', 'Minus if wrong')}</div>
    ${isQuiz(f) && html`<${Field} label="Time limit per question"><${TimeSelect} value=${f.seconds} onChange=${seconds => set({ ...f, seconds })} /><//>`}
    ${isQuiz(f) && html`<${Field} label="Names shown for photo questions"><select value=${f.limit} onChange=${e => set({ ...f, limit: e.target.value })}><option value="0">Everyone on the name list</option><option value="4">4 names</option><option value="6">6 names</option></select><//>`}
    ${!isQuiz(f) && html`<${Seg} label="Who scores" value=${f.by || 'p'} onChange=${by => set({ ...f, by })} options=${[['p', 'Players'], ['t', 'Teams']]} />`}
    <div class="row between">${id ? html`<button type="button" class="btn ghost danger" onClick=${del}>Delete game</button>` : html`<span></span>`}<button class="btn">Save</button></div></form><//>`;
}

function Game({ id, g }) {
  const { setOpen } = useHost(), quiz = useDb(isQuiz(g) ? `quiz/${id}` : null);
  const [view, setView] = useState(null), [form, setForm] = useState(false);
  const loaded = quiz !== undefined, shown = isQuiz(g) ? view : 'score';
  // Pick the first view once. Adding the first question must not pull the host out of the editor.
  useEffect(() => { if (loaded && !view) setView(quiz ? 'play' : 'prepare'); }, [loaded]);
  return html`<div class="stack"><div class="row between"><button class="btn small ghost" onClick=${() => setOpen(null)}>← Games</button><button class="btn small ghost" onClick=${() => setForm(true)}>Settings</button></div>
    <h1>${g.emoji} ${g.title}</h1>
    ${isQuiz(g) && html`<${Seg} label="View" value=${shown} onChange=${setView} options=${[['play', 'Play'], ['prepare', 'Questions'], ['score', 'Points']]} />`}
    ${shown === 'play' ? html`<${RunQuiz} ...${{ id, g, quiz: quiz || {} }} />` : shown === 'prepare' ? html`<${Prepare} ...${{ id, g, quiz: quiz || {} }} />` : shown === 'score' ? html`<${ScoreSheet} ...${{ id, g }} />` : null}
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
  const ctx = useHost(), { live, labels, secret, scores, players, online } = ctx, list = sorted(quiz);
  const liveHere = live.screen === 'quiz' && live.act === id ? live.qid : null;
  const [pick, setPick] = useState(null), [busy, setBusy] = useState(false);
  const cur = quiz[pick] ? pick : quiz[liveHere] ? liveHere : (list.find(q => !labels[id]?.[q.id]) || list[0])?.id;
  const q = quiz[cur], answers = useDb(cur ? `answers/${id}/${cur}` : null) || {};
  if (!q) return html`<p class="muted">Add questions first, under Questions.</p>`;
  const i = list.findIndex(x => x.id === cur), here = liveHere === cur, status = here ? live.status : '', next = list[i + 1], bad = problem(q), done = labels[id]?.[cur];
  const start = async qid => {
    if (problem(quiz[qid])) { setPick(qid); return; }
    if (labels[id]?.[qid] && !await ask('Play this question again?', 'Its earlier answers and points will be cleared.', 'Play again')) return;
    setBusy(true); await run(startQuestion(id, g, qid, quiz, peopleNames(players, secret.roster, quiz[qid].answer), scores)); setPick(null); setBusy(false);
  };
  const end = async () => { setBusy(true); await run(reveal(live)); setBusy(false); };
  const points = q.points ?? g.points, waiting = status === 'open' ? waitingFor(players, online, answers) : [];
  // After the result everyone is listed, so the host can also give points to someone who did not answer.
  const rows = Object.entries(players).filter(([p, x]) => answers[p] || (done && !x.hidden)).sort((a, b) => (answers[a[0]]?.at ?? Infinity) - (answers[b[0]]?.at ?? Infinity) || a[1].name.localeCompare(b[1].name));
  return html`<div class="stack"><div class="split"><div class="stack">
      <div class="card stack"><div class="row between muted"><span>Question ${i + 1} of ${list.length}</span><span>${fmt(points)} pts · ${timeText(secondsFor(q, g))}</span></div>
        ${here && html`<${Countdown} live=${live} />`}<${Prompt} text=${q.prompt} />${q.img && html`<${Photo} id=${q.img} />`}
        <div class="answer"><small>Correct answer, only you see this</small><b>${correctText(q) || 'Not set'}</b></div>
        ${bad && html`<p class="error">${bad}. Fix it under Questions.</p>`}</div>
      <div class="card row"><span class="grow"><b>Time limit</b><small class="block">${q.seconds !== undefined ? 'Only for this question' : `All of ${g.title}`}</small></span>
        <div class="timepick"><${TimeSelect} key=${cur} value=${secondsFor(q, g)} onChange=${s => save(q.seconds !== undefined ? { [`quiz/${id}/${cur}/seconds`]: s } : { [`activities/${id}/seconds`]: s })} /></div></div></div>
    <div class="stack">${(here || done) && html`<section class="card"><h2>Answers <small>${Object.keys(answers).length} in${waiting.length ? `, waiting for ${waiting.length}` : ''}</small></h2>
        ${waiting.length > 0 && html`<p class="muted waiting">Still thinking: ${waiting.map(p => players[p].name).join(', ')}</p>`}
        ${done && html`<p class="muted">Tap ✓ or ✕ to overrule. Type any number to change the points.</p>`}
        <ul class="lines">${rows.map(([p, x]) => { const a = answers[p], pts = scores[p]?.[id]?.[cur] || 0, ok = done ? pts > 0 : isRight(q, a.v);
          return html`<li key=${p}>${done ? html`<button class=${ok ? 'ok flip' : 'no flip'} aria-label=${`${x.name}: ${ok ? 'correct, mark wrong' : 'wrong, mark correct'}`} onClick=${() => setPoints(ctx, id, 'p', p, cur, ok ? 0 : points)}>${ok ? '✓' : '✕'}</button>` : html`<span class=${ok ? 'ok' : 'no'} aria-label=${ok ? 'Correct' : 'Wrong'}>${ok ? '✓' : '✕'}</span>`}
            <span>${x.emoji} ${x.name}<small>${a ? a.v : 'No answer'}</small></span>${done && html`<${NumberBox} value=${pts} label=${`Points for ${x.name}`} onSet=${v => setPoints(ctx, id, 'p', p, cur, v)} />`}</li>`; })}</ul>
        ${!rows.length && html`<p class="muted">No answers yet.</p>`}</section>`}
      <section class="card stack"><h2>All questions</h2><ol class="jump">${list.map((x, k) => html`<li><button aria-label=${`Question ${k + 1}${labels[id]?.[x.id] ? ', played' : ''}`} aria-current=${x.id === cur} class=${labels[id]?.[x.id] ? 'done' : problem(x) ? 'bad' : ''} onClick=${() => setPick(x.id)}>${k + 1}</button></li>`)}</ol></section></div></div>
    <div class="actionbar">${status === 'open' ? html`${!live.noLimit && html`<button class="btn ghost" onClick=${() => save({ 'live/endsAt': live.endsAt + 10000 })}>+10 s</button>`}<button class="btn big stop" disabled=${busy} onClick=${end}>End now and show results</button>`
      : status === 'locked' ? html`<button class="btn big" disabled=${busy} onClick=${end}>Show results</button>`
      : status === 'reveal' && next ? html`<button class="btn big" disabled=${busy} onClick=${() => start(next.id)}>Next question</button>`
      : status === 'reveal' ? html`<p class="center grow"><b>That was the last question.</b></p>`
      : liveHere && live.status === 'open' ? html`<button class="btn big" onClick=${() => setPick(null)}>Back to the open question</button>`
      : html`<button class="btn big" disabled=${busy || !!bad} onClick=${() => start(cur)}>${done ? 'Play again' : 'Start question'}</button>`}</div></div>`;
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
  const { secret, players } = useHost(), list = sorted(quiz), roster = secret.roster || [], people = peopleNames(players, roster);
  const [edit, setEdit] = useState(null), [names, setNames] = useState(null), [paste, setPaste] = useState(null), [busy, setBusy] = useState('');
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
  const parsed = paste === null ? null : parseImport(paste);
  const addPasted = async () => { const up = {}; parsed.good.forEach((q, i) => { up[`quiz/${id}/${newId()}`] = { ...q, order: last + i }; }); await save(up); toast(`${plural(parsed.good.length, 'question')} added`); setPaste(null); };
  return html`<div class="stack"><div class="row wrap">
      <button class="btn" onClick=${() => setEdit({ type: g.kind === 'kid' ? 'person' : 'choice', order: last })}>Add question</button>
      <label class="btn ghost">${busy || 'Add photos'}<input type="file" accept="image/*" multiple hidden disabled=${!!busy} onChange=${upload} /></label>
      <button class="btn ghost" onClick=${() => setNames(roster.join('\n'))}>Name list (${people.length})</button>
      <button class="btn ghost" onClick=${() => setPaste('')}>Paste a list</button></div>
    ${g.kind === 'kid' && html`<p class="muted">Add all photos at once, then choose who is in each one. Everyone who joined is already in the list, and you can add more names.</p>`}
    ${list.map((q, i) => html`<div class="card qrow" key=${q.id}>${q.img && html`<${Photo} id=${q.img} />`}<div class="grow"><b>${i + 1}. ${q.prompt || 'Photo'}</b>
        ${q.type === 'person' ? html`<${WhoPicker} value=${q.answer || ''} onPick=${n => save({ [`quiz/${id}/${q.id}/answer`]: n })} />`
          : html`<small>${correctText(q)}</small>`}${problem(q) && html`<small class="error">${problem(q)}</small>`}<small>${fmt(q.points ?? g.points)} pts · ${timeText(secondsFor(q, g))}</small></div>
      <div class="acts"><button class="icon" aria-label="Move up" disabled=${!i} onClick=${() => move(i, -1)}>↑</button><button class="icon" aria-label="Move down" disabled=${i === list.length - 1} onClick=${() => move(i, 1)}>↓</button>
        <button class="icon" aria-label="Edit" onClick=${() => setEdit(q)}>✎</button><button class="icon" aria-label="Delete" onClick=${() => del(q)}>✕</button></div></div>`)}
    ${edit && html`<${QuestionForm} ...${{ id, g, q: edit }} onClose=${() => setEdit(null)} />`}
    ${names !== null && html`<${Modal} title="Name list" onClose=${() => setNames(null)}><p class="muted">Joined already, always included: <b>${peopleNames(players).join(', ') || 'nobody yet'}</b></p><p class="muted">Add anyone else here, one name per line.</p>
      <textarea rows="12" aria-label="Names" value=${names} onInput=${e => setNames(e.target.value)}></textarea>
      <div class="row between"><span></span>
      <button class="btn" onClick=${async () => { await save({ 'secret/roster': [...new Set(names.split('\n').map(s => s.trim().slice(0, 60)).filter(Boolean))] }); setNames(null); }}>Save</button></div><//>`}
    ${parsed && html`<${Modal} title="Paste a list" onClose=${() => setPaste(null)}><p class="muted">One question per line. Put * after the correct option. With a single answer, players type it. Rows copied from Excel work too.</p>
      <textarea rows="10" aria-label="Questions" placeholder=${'Capital of Nepal? | Pokhara | Kathmandu* | Butwal\nHighest mountain? | Everest; Sagarmatha'} value=${paste} onInput=${e => setPaste(e.target.value)}></textarea>
      ${parsed.bad.map(b => html`<p class="error">${b}</p>`)}<div class="row end"><button class="btn" disabled=${!parsed.good.length} onClick=${addPasted}>Add ${plural(parsed.good.length, 'question')}</button></div><//>`}</div>`;
}

function WhoPicker({ value, onPick }) {
  const { players, secret } = useHost(), [add, setAdd] = useState(null), ref = useRef();
  const names = peopleNames(players, secret.roster, value);
  useEffect(() => { if (add !== null) ref.current?.focus(); }, [add !== null]);
  const save1 = async () => {
    const n = add.trim().slice(0, 60); if (!n) return setAdd(null);
    const known = names.find(x => norm(x) === norm(n));
    if (!known) await save({ 'secret/roster': [...(secret.roster || []), n] });
    onPick(known || n); setAdd(null);
  };
  if (add !== null) return html`<div class="row"><input ref=${ref} class="grow" aria-label="New name" placeholder="Type a name" maxlength="60" value=${add} onInput=${e => setAdd(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); save1(); } }} />
    <button type="button" class="btn small" onClick=${save1}>Add</button><button type="button" class="icon" aria-label="Cancel" onClick=${() => setAdd(null)}>✕</button></div>`;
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
    <${Seg} label="Answer type" value=${f.type} onChange=${type => set({ ...f, type, answer: '' })} options=${[['choice', 'Options'], ['text', 'Typed'], ['person', 'Name']]} />
    <${Field} label="Question" hint="Emojis work here too"><textarea rows="2" maxlength="300" value=${f.prompt} onInput=${put('prompt')}></textarea><//>
    <div class="row">${photo ? html`<div class="photo"><img src=${photo} alt="New photo" /></div>` : f.img && html`<${Photo} id=${f.img} />`}
      <label class="btn ghost small">${photo || f.img ? 'Change photo' : 'Add a photo'}<input type="file" accept="image/*" hidden onChange=${async e => { try { setPhoto(await shrink(e.target.files[0])); } catch { toast('That photo cannot be opened. Save it as JPG.'); } }} /></label>
      ${(photo || f.img) && html`<button type="button" class="btn ghost small" onClick=${() => { setPhoto(null); set({ ...f, img: null }); }}>Remove photo</button>`}</div>
    ${f.type === 'choice' ? html`<fieldset class="stack"><legend>Options. Select the correct one.</legend>${f.options.map((o, i) => html`<div class="row"><input type="radio" name="correct" aria-label=${`Option ${LETTERS[i]} is correct`} checked=${f.correct === i} onChange=${() => set({ ...f, correct: i })} />
        <input class="grow" aria-label=${`Option ${LETTERS[i]}`} placeholder=${LETTERS[i]} maxlength="100" value=${o} onInput=${e => set({ ...f, options: f.options.map((x, k) => k === i ? e.target.value : x) })} /></div>`)}</fieldset>`
      : f.type === 'text' ? html`<${Field} label="Correct answer" hint="Separate other accepted spellings with ;"><input value=${f.answer} maxlength="200" onInput=${put('answer')} /><//>`
      : html`<div class="field"><span>Who is it?</span><${WhoPicker} value=${f.answer} onPick=${answer => set({ ...f, answer })} /></div>`}
    <div class="row"><${Field} label="Points"><input type="number" inputmode="numeric" placeholder=${g.points} value=${f.points ?? ''} onInput=${put('points')} /><//>
      <${Field} label="Time limit"><${TimeSelect} same=${`Same as game (${timeText(secondsFor({}, g))})`} value=${f.seconds} onChange=${seconds => set({ ...f, seconds })} /><//></div>
    <div class="row end"><button class="btn">Save question</button></div></form><//>`;
}

// Every point the host sets by hand goes through here, so it can always be undone.
const history = [];
function setPoints(ctx, act, by, id, slot, value) {
  const v = int(value) || null, up = {}, old = {};
  const put = (path, val, before) => { up[path] = val; old[path] = before ?? null; };
  if (by === 'p') put(`scores/${id}/${act}/${slot}`, v, ctx.scores[id]?.[act]?.[slot]);
  else {
    put(`teamScores/${id}/${act}/${slot}`, v, ctx.teamScores[id]?.[act]?.[slot]);
    for (const p in ctx.players) if (ctx.players[p].team === id) put(`scores/${p}/${act}/tm_${slot}`, v, ctx.scores[p]?.[act]?.['tm_' + slot]);
  }
  history.push(old); return save(up);
}

function NumberBox({ value, label, onSet }) {
  const [t, set] = useState(null), shown = String(t ?? value);
  const done = () => { if (t !== null && t !== '' && int(t) !== value) onSet(int(t)); set(null); };
  return html`<input class="num" style=${`width:max(68px, ${shown.length + 2.5}ch)`} type="number" inputmode="text" enterkeyhint="done" aria-label=${label} value=${t ?? value} onFocus=${e => e.target.select()} onInput=${e => set(e.target.value)} onBlur=${done} onKeyDown=${e => e.key === 'Enter' && e.target.blur()} />`;
}

function ScoreSheet({ id, g }) {
  const ctx = useHost(), { players, teams, scores, teamScores, labels, live } = ctx, quiz = isQuiz(g);
  const slots = quiz ? Object.entries(labels[id] || {}).sort((a, b) => a[1].n - b[1].n).map(([k, l]) => ({ id: k, title: `${l.n}. ${l.prompt || 'Photo'}` })) : sorted(g.tasks);
  const [slot, setSlot] = useState(null), [by, setBy] = useState(g.by === 't' && Object.keys(teams).length ? 't' : 'p'), [form, setForm] = useState(null);
  const cur = slot && (slot === 'm' || slots.some(s => s.id === slot)) ? slot : quiz ? 'm' : slots.length ? slots[slots.length - 1].id : 'm';
  const task = g.tasks?.[cur], usual = task?.points ?? g.points ?? 10, [amount, setAmount] = useState({}), step = amount[cur] ?? usual;
  const src = by === 'p' ? scores : teamScores, value = who => src[who]?.[id]?.[cur] || 0, set = (who, v) => setPoints(ctx, id, by, who, cur, v);
  const rows = Object.entries(by === 'p' ? players : teams).filter(([, x]) => !x.hidden).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const noun = g.kind === 'buzz' ? 'Song' : 'Round';
  const addTask = () => { const k = newId(), n = slots.length + 1; setSlot(k); return save({ [`activities/${id}/tasks/${k}`]: { title: `${noun} ${n}`, points: g.points ?? 10, order: n } }); };
  const undo = () => { const old = history.pop(); if (old) save(old).then(() => toast('Last change undone')); };
  const onHere = live.screen === 'game' && live.act === id;
  return html`<div class=${quiz ? 'stack' : 'split'}>
    ${!quiz && html`<div class="stack"><div class="card stack">${g.kind === 'buzz' && html`<${Buzzer} ...${{ id, g, step, cur, addTask, setBoth: setPoints }} />`}<${TimerBox} ...${{ id, g, live, onHere }} /></div><${Notes} id=${id} /></div>`}
    <section class="card stack"><div class="row between"><h2>Points</h2><button class="btn small ghost" disabled=${!history.length} onClick=${undo}>Undo</button></div>
      <div class="chips" role="group" aria-label="Round">${slots.map(s => html`<button aria-pressed=${s.id === cur} onClick=${() => setSlot(s.id)}>${s.title}${s.points !== undefined && html`<small>${fmt(s.points)} pts</small>`}</button>`)}
        <button aria-pressed=${cur === 'm'} onClick=${() => setSlot('m')}>Extra points</button>${!quiz && html`<button class="add" onClick=${addTask}>+ ${noun}</button>`}</div>
      ${task && html`<button class="link" onClick=${() => setForm({ ...task })}>Change name or points of ${task.title}</button>`}
      <${Seg} label="Who scores" value=${by} onChange=${setBy} options=${[['p', 'Players'], ['t', 'Teams']]} />
      ${by === 't' && html`<p class="muted">Every member gets the team's points too.</p>`}
      ${!rows.length && html`<p class="muted">${by === 't' ? 'Make teams under People first.' : 'Nobody has joined yet.'}</p>`}
      <div class="row between"><span>Points per tap</span><${NumberBox} value=${step} label="Points per tap" onSet=${v => setAmount({ ...amount, [cur]: Math.abs(v) })} /></div>
      <ul class="lines sheet">${rows.map(([who, x]) => html`<li key=${who}><span>${x.emoji || '👥'} ${x.name}<small>${fmt(gameTotal(src[who]?.[id]))} in this game</small></span>
        <div class="stepper"><button class="btn ghost" aria-label=${`Take ${step} from ${x.name}`} onClick=${() => set(who, value(who) - step)}>−</button>
        <${NumberBox} value=${value(who)} label=${`Points for ${x.name}`} onSet=${v => set(who, v)} />
        <button class="btn" aria-label=${`Give ${step} to ${x.name}`} onClick=${() => set(who, value(who) + step)}>+</button></div></li>`)}</ul></section>
    ${form && html`<${Modal} title="Round" onClose=${() => setForm(null)}><form class="stack" onSubmit=${async e => { e.preventDefault(); await save({ [`activities/${id}/tasks/${cur}`]: { title: form.title.trim() || noun, points: Math.max(0, int(form.points)), order: task.order } }); setForm(null); }}>
      <${Field} label="Name" hint="Players see this next to their points."><input value=${form.title} maxlength="40" onInput=${e => setForm({ ...form, title: e.target.value })} /><//>
      <${Field} label="Points"><input type="number" inputmode="numeric" value=${form.points} onInput=${e => setForm({ ...form, points: e.target.value })} /><//><button class="btn">Save</button></form><//>`}</div>`;
}

function Notes({ id }) {
  const { secret } = useHost(), text = secret.notes?.[id] || '', [t, set] = useState(null);
  return html`<details class="card"><summary>Host notes <small>Only you see this</small></summary>
    <textarea rows="12" aria-label="Host notes" placeholder="Song titles, words to draw or act, rules…" value=${t ?? text} onInput=${e => set(e.target.value)} onBlur=${() => { if (t !== null && t !== text) save({ [`secret/notes/${id}`]: t || null }); set(null); }}></textarea></details>`;
}

function Buzzer({ id, g, step, cur, addTask, setBoth }) {
  const ctx = useHost(), { live, players, scores } = ctx, buzz = live.screen === 'game' && live.act === id ? live.buzz : null;
  const order = Object.entries(useDb(buzz ? `buzz/${buzz.id}` : null) || {}).sort((a, b) => a[1] - b[1]);
  const timer = live.timer?.endsAt > now() ? live.timer : null; // a finished timer would lock the buzzers again at once
  const fresh = (open, keep) => save({ live: { screen: 'game', act: id, buzz: { id: newId(), open }, timer: keep && buzz ? timer : null } });
  const first = order.find(([p]) => !buzz.out?.[p])?.[0];
  const judge = async ok => {
    const was = scores[first]?.[id]?.[cur] || 0;
    await setBoth(ctx, id, 'p', first, cur, was + (ok ? step : -(g.wrong || 0)));
    await save(ok ? { 'live/buzz/open': false } : { [`live/buzz/out/${first}`]: true });
    if (ok) toast(`${players[first]?.name} gets ${fmt(step)} points`);
  };
  return html`<div class="row between"><h2>Everyone's buzzer</h2><b class=${buzz?.open ? 'pill on' : 'pill'}>${buzz?.open ? 'Open' : 'Locked'}</b></div>
    <div class="row three"><button class="btn" disabled=${buzz?.open} onClick=${() => buzz ? save({ 'live/buzz/open': true, 'live/timer': timer }) : fresh(true)}>Open all</button>
      <button class="btn stop" disabled=${!buzz?.open} onClick=${() => save({ 'live/buzz/open': false })}>Lock all</button>
      <button class="btn ghost" onClick=${() => fresh(true, true)}>Reset all</button></div>
    ${first && html`<div class="first"><small>${order.length > 1 ? 'Up now' : 'Buzzed first'}</small><b>${players[first]?.emoji} ${players[first]?.name}</b>
      <div class="row"><button class="btn yes" onClick=${() => judge(true)}>Correct +${fmt(step)}</button><button class="btn stop" onClick=${() => judge(false)}>Wrong −${g.wrong || 0}</button></div></div>`}
    ${order.length > 0 && html`<ol class="lines">${order.map(([p, t], i) => html`<li key=${p} class=${buzz.out?.[p] ? 'dim' : ''}><span>${i + 1}. ${players[p]?.emoji} ${players[p]?.name}</span><b>${i ? `+${((t - order[0][1]) / 1000).toFixed(2)} s` : 'first'}</b></li>`)}</ol>`}
    <button class="btn ghost" onClick=${async () => { await addTask(); fresh(false); }}>Next song</button>`;
}

function TimerBox({ id, g, live, onHere }) {
  const secs = g.timer || 300, on = onHere && live.timer, set = timer => save(onHere ? { 'live/timer': timer } : { live: { screen: 'game', act: id, timer } });
  return html`<div class="row between"><h2>Timer</h2>${on ? html`<${Timer} timer=${live.timer} />` : null}</div>
    <div class="row"><div class="grow"><${TimeSelect} noLimit=${false} value=${secs} onChange=${timer => save({ [`activities/${id}/timer`]: timer })} /></div>
      <button class="btn" onClick=${() => set({ endsAt: now() + secs * 1000 })}>${on ? 'Restart' : 'Start'}</button>
      ${on && html`<button class="btn ghost" onClick=${() => set(null)}>Stop</button>`}</div>
    ${on && html`<button class="btn ghost" onClick=${() => set({ endsAt: Math.max(now(), live.timer.endsAt) + 30000 })}>Add 30 s</button>`}`;
}

function Overview() {
  const { players, teams, scores, teamScores, games, labels } = useHost(), [act, setAct] = useState(''), [who, setWho] = useState(null), [by, setBy] = useState('p');
  const t = totals(players, teams, scores, teamScores, act || undefined), list = by === 'p' ? ranking(players, t.p) : ranking(teams, t.t);
  const announce = async () => {
    if (!await ask('Announce the winners?', 'Every phone and the TV will show the top 3 places with names and points.', 'Announce')) return;
    const all = totals(players, teams, scores, teamScores), top = l => l.filter(x => x.rank <= 3).map(({ name, emoji, pts, rank }) => ({ name, emoji: emoji || '👥', pts, rank }));
    save({ live: { screen: 'podium', top: top(ranking(players, all.p)), ...(Object.keys(teams).length ? { teams: top(ranking(teams, all.t)) } : {}) } });
  };
  const p = players[who];
  return html`<div class="stack"><h1>Scores</h1><p class="muted">Only you see this page. Players see just their own points.</p>
    <${Field} label="Show"><select value=${act} onChange=${e => setAct(e.target.value)}><option value="">All games together</option>${sorted(games).map(g => html`<option value=${g.id}>${g.title}</option>`)}</select><//>
    ${Object.keys(teams).length > 0 && html`<${Seg} label="Rank" value=${by} onChange=${setBy} options=${[['p', 'Players'], ['t', 'Teams']]} />`}
    <ol class="lines card board">${list.map(x => html`<li key=${x.id}><button disabled=${by === 't'} onClick=${() => setWho(x.id)}><i>${x.rank}</i><span>${x.emoji || '👥'} ${x.name}</span><b>${fmt(x.pts)}</b></button></li>`)}</ol>
    ${!list.length && html`<p class="muted">Nobody has joined yet.</p>`}
    <button class="btn big" disabled=${!list.length} onClick=${announce}>Announce the winners</button>
    ${p && html`<${Modal} title=${`${p.emoji} ${p.name}`} onClose=${() => setWho(null)}>${sorted(games).filter(g => scores[who]?.[g.id]).map(g => html`<h3 class="row between"><span>${g.emoji} ${g.title}</span><b>${fmt(gameTotal(scores[who][g.id]))}</b></h3>
      <ul class="lines">${Object.entries(scores[who][g.id]).map(([s, v]) => { const k = s.replace(/^tm_/, ''), l = labels[g.id]?.[s]; return html`<li><span>${l ? `${l.n}. ${l.prompt || 'Photo'}` : g.tasks?.[k]?.title || 'Extra points'}${k !== s ? ' (team)' : ''}</span><b>${signed(v)}</b></li>`; })}</ul>`)}
      ${!scores[who] && html`<p class="muted">No points yet.</p>`}<//>`}</div>`;
}

function People() {
  const { players, teams, online, hosts, uid } = useHost(), [guest, setGuest] = useState(''), [size, setN] = useState(0), [who, setWho] = useState(null);
  const list = Object.entries(players).sort((a, b) => a[1].name.localeCompare(b[1].name)), teamList = sorted(teams), p = players[who], n = size || (teamList.length > 1 ? Math.min(5, teamList.length) : 3);
  const make = async () => {
    if (teamList.length && !await ask('Make new teams?', 'Everyone is shuffled again. Points stay as they are.', 'Shuffle')) return;
    const up = {}, ids = Array.from({ length: n }, (_, i) => teamList[i]?.id || newId());
    teamList.slice(n).forEach(t => { up[`teams/${t.id}`] = null; });
    ids.forEach((t, i) => { up[`teams/${t}`] = { name: teams[t]?.name || `Team ${i + 1}`, color: COLORS[i], order: i }; });
    shuffle(list.filter(([, x]) => !x.hidden)).forEach(([id], i) => { up[`players/${id}/team`] = ids[i % n]; });
    save(up);
  };
  const add = e => { e.preventDefault(); if (guest.trim()) save({ [`players/guest_${newId()}`]: { name: guest.trim(), emoji: EMOJIS[Math.floor(Math.random() * EMOJIS.length)], guest: true, joinedAt: Date.now() } }).then(() => setGuest('')); };
  return html`<div class="stack"><h1>People</h1>
    <section class="card stack"><h2>Teams</h2>${teamList.map(t => html`<div class="row" key=${t.id}><i class="dot" style=${`background:${t.color}`}></i><input class="grow" aria-label="Team name" value=${t.name} maxlength="24" onChange=${e => save({ [`teams/${t.id}/name`]: e.target.value.trim() || t.name })} /><span class="muted">${list.filter(([, x]) => x.team === t.id).length}</span></div>`)}
      <div class="row"><select aria-label="Number of teams" value=${n} onChange=${e => setN(Number(e.target.value))}>${[2, 3, 4, 5].map(k => html`<option value=${k}>${k} teams</option>`)}</select><button class="btn" onClick=${make}>${teamList.length ? 'Shuffle again' : 'Make random teams'}</button></div></section>
    <section class="card"><h2>Players <small>${list.filter(([, x]) => !x.hidden).length}</small></h2><ul class="lines board">${list.map(([id, x]) => html`<li key=${id}><button onClick=${() => setWho(id)}><i class=${online[id] ? 'dot live' : 'dot'} aria-label=${online[id] ? 'Online' : 'Offline'}></i><span>${x.emoji} ${x.name}<small>${[hosts[id] && 'Host', x.guest && 'No phone', teams[x.team]?.name].filter(Boolean).join(' · ')}</small></span><b>›</b></button></li>`)}</ul></section>
    <form class="row" onSubmit=${add}><input class="grow" aria-label="Name" placeholder="Someone without a phone" maxlength="24" value=${guest} onInput=${e => setGuest(e.target.value)} /><button class="btn">Add</button></form>
    ${p && html`<${Modal} title=${`${p.emoji} ${p.name}`} onClose=${() => setWho(null)}><div class="stack"><${Field} label="Team"><select value=${p.team || ''} onChange=${e => save({ [`players/${who}/team`]: e.target.value || null })}><option value="">No team</option>${teamList.map(t => html`<option value=${t.id}>${t.name}</option>`)}</select><//>
      ${!p.guest && who !== uid && html`<button class="btn ghost" onClick=${() => save(hosts[who] ? { [`hosts/${who}`]: null } : { [`hosts/${who}`]: true })}>${hosts[who] ? 'Stop being a co-host' : 'Make co-host (sees all answers and scores)'}</button>`}
      ${who !== uid && html`<button class="btn ghost danger" onClick=${async () => { if (await ask(`Remove ${p.name}?`, 'Their points are deleted too.', 'Remove')) { setWho(null); save({ [`players/${who}`]: null, [`scores/${who}`]: null, [`hosts/${who}`]: null }); } }}>Remove from the party</button>`}</div><//>`}</div>`;
}

function Setup() {
  const { secret, me, uid } = useHost(), url = joinUrl(secret.code || '');
  const reset = async () => { if (await ask('Reset all points?', 'This clears every score and answer. Questions, photos, players and teams stay.', 'Reset points')) { history.length = 0; await save({ scores: null, teamScores: null, answers: null, labels: null, buzz: null, live: { screen: 'lobby' } }); toast('All points are at zero'); } };
  return html`<div class="stack"><h1>Setup</h1><section class="card stack center"><h2>Invite</h2>${!secret.code ? html`<p class="muted">Creating your party code…</p>` : html`<${QR} text=${url} /><p>Party code <b class="code">${secret.code}</b></p>
      <button class="btn" onClick=${() => navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => toast(url))}>Copy invite link</button>`}</section>
    <section class="card stack"><h2>TV</h2><p>Open this on the laptop connected to the TV. It never shows anyone's points until you announce the winners.</p><a class="btn ghost" href="#tv" target="_blank">Open TV view</a></section>
    <section class="card stack"><h2>You</h2><label class="row"><input type="checkbox" checked=${!me?.hidden} onChange=${e => save({ [`players/${uid}/hidden`]: e.target.checked ? null : true })} />I'm playing too, include me in the scores</label>
      <button class="btn ghost" onClick=${() => { location.hash = '#play'; }}>Open my player view</button></section>
    <section class="card stack"><h2>After testing</h2><button class="btn ghost danger" onClick=${reset}>Reset all points</button><button class="btn ghost" onClick=${logout}>Log out</button></section></div>`;
}
