import { useState, useEffect } from '../vendor/preact-htm.js';
import { html, Garland, Countdown, Timer, Prompt, Photo, Podium, LETTERS, AVATARS, Ico, IconPick, Stars, signed, plural, toast } from './ui.js';
import { iconOf } from './icons.js';
import { useGames } from './live.js';
import { useDb, useNow, write, serverTimestamp, logout, confirmPin, typed } from './store.js';
import { buzzOrder, gameTotal, playerTotal, norm, fmt, counted, slotOf, koRounds, koScores, nightTotal, worthOf, byTap, ordinal, rkPoints, gameTeams, sideMap, matchWho } from './logic.js';

export function Player({ uid, me, isHost }) {
  const live = useDb('live') || {}, scores = useDb(`scores/${uid}`), games = useGames() || {}, teams = useDb('teams') || {};
  const [tab, setTab] = useState('play');
  useEffect(() => { setTab('play'); }, [live.qid, live.screen, live.buzz?.id]);
  useEffect(() => { scrollTo(0, 0); }, [tab, live.screen, live.qid]);
  const night = useDb(`night/${uid}`), { plain, mode } = useDb('settings') || {}, valid = counted(scores, games), total = plain ? playerTotal(valid) + (night?.bonus || 0) : nightTotal(night), game = games[live.act], players = useDb('players') || {};
  // During a game: the team for that game, or none when it is played solo. Otherwise the party team.
  const inGame = game?.by === 't' ? gameTeams(game, players, teams, live.set ?? undefined) : null, side = live.sides?.[uid] || sideMap(inGame)[uid], mates = inGame?.[side], team = game ? mates : teams[me?.team];
  return html`<div class="phone">
    <header class="top"><span class="face"><${Ico} of=${me?.emoji} /></span><div><b>${me?.name}</b>${team && html`<small style=${`color:${team.color}`}>${team.name}</small>`}</div>
      <button class="total" onClick=${() => setTab('mine')} aria-label=${`Your total: ${total} ${plain ? 'points' : 'stars'}`}>${plain ? html`${fmt(total)}<small>pts</small>` : html`<${Stars} n=${total} />`}</button></header><${Garland} />${mode === 'try' && html`<p class="trynote">Try-out. These points do not count.</p>`}
    <main>${tab === 'mine' ? html`<${MyScores} ...${{ uid, me, scores, valid, games, total, isHost, night, plain }} />`
      : live.screen === 'quiz' ? html`<${Question} key=${live.qid + live.startsAt} ...${{ uid, live, scores, game, team: live.sides?.[uid] ? team : null }} />`
      : live.screen === 'game' ? html`<${PhysicalGame} ...${{ uid, live, game, scores: valid, teams, mates, side }} />`
      : live.screen === 'teams' && inGame ? html`<div class="stage"><h1><${Ico} of=${game.emoji} /> ${game.title}</h1>${mates ? html`<div class="myteam" style=${`--t:${mates.color}`}><small>You play in</small><b>${mates.name}</b></div><ul class="crowd big">${mates.members.map(p => html`<li key=${p}><${Ico} of=${players[p].emoji} /> ${p === uid ? 'You' : players[p].name}</li>`)}</ul>` : html`<p class="big">You play this one alone.</p>`}</div>`
      : live.screen === 'podium' ? html`<${Podium} live=${live} /><p class="center">You finished with <b>${fmt(total)} ${plain ? 'points' : 'stars'}</b>.</p>`
      : html`<${Lobby} ...${{ uid, me, isHost }} />`}</main>
    <nav class="tabs"><button aria-current=${tab === 'play'} onClick=${() => setTab('play')}><${Ico} of="controller" /><span>Play</span></button>
      <button aria-current=${tab === 'mine'} onClick=${() => setTab('mine')}><${Ico} of="star" /><span>My scores</span></button>
      ${isHost && html`<button onClick=${() => { location.hash = ''; }}><${Ico} of="sliders" /><span>Host</span></button>`}</nav></div>`;
}

// Only for people who logged in before PINs were saved. Everyone else never sees this.
function PinCheck({ uid, me, isHost }) {
  const saved = useDb(isHost ? null : `logins/${uid}`), [pin, setPin] = useState(''), [err, setErr] = useState('');
  if (isHost || !me || saved !== null || typed.pin) return null;
  const go = async e => { e.preventDefault(); setErr(''); try { await confirmPin(uid, me.name, pin); toast('Saved'); } catch (x) { setErr(/password|credential/.test(x.code) ? 'That is not your PIN.' : 'That did not save. Try again in a minute.'); } };
  return html`<form class="card stack pincheck" onSubmit=${go}><label class="field"><span>Type your PIN once</span><input type="password" value=${pin} onInput=${e => setPin(e.target.value)} maxlength="40" autocomplete="current-password" /><small>The host will see it and can tell you if you forget it.</small></label>
    ${err && html`<p class="error" role="alert">${err}</p>`}<button class="btn" disabled=${pin.length < 4}>Save</button></form>`;
}

function Lobby(who) {
  const players = useDb('players') || {};
  const list = Object.values(players).filter(p => !p.hidden);
  return html`<div class="stage"><h1>You're in!</h1><p class="muted">Watch this screen. The next game starts here.</p>
    <p><b>${plural(list.length, 'player')}</b> so far</p><ul class="crowd">${list.map(p => html`<li><${Ico} of=${p.emoji} /> ${p.name}</li>`)}</ul><${PinCheck} ...${who} /></div>`;
}

function Question({ uid, live, scores, game, team }) {
  const mine = useDb(`answers/${live.act}/${live.qid}/${uid}`), said = useDb(team ? `said/${uid}/${live.act}/${live.qid}` : null);
  const [text, setText] = useState(''), [find, setFind] = useState('');
  const t = useNow(200, live.status === 'open');
  const early = t < live.startsAt, over = live.status !== 'open' || t > live.endsAt;
  const send = v => { if (mine || early || over || !v.trim()) return;
    write(`answers/${live.act}/${live.qid}/${uid}`, { v: v.trim(), at: serverTimestamp() }).catch(() => toast('Too late, that answer did not count.')); };
  const aloud = live.type === 'buzz', players = useDb(aloud ? 'players' : null) || {}, mineBuzz = buzzOrder(useDb(aloud ? `buzz/${live.buzz?.id}` : null), players, live.buzz).list.find(x => x.id === uid);
  if (live.status === 'reveal' && aloud) {
    const own = scores?.[live.act], pts = (own?.[live.qid] || 0) + (own?.['tm_' + live.qid] || 0), won = live.buzz?.won, kind = pts > 0 ? 'right' : live.buzz?.out?.[uid] ? 'wrong' : 'none';
    return html`<div class=${'result ' + kind} role="status"><span class="mark" aria-hidden="true"><${Ico} of=${{ right: 'check', wrong: 'x', none: 'minus' }[kind]} /></span>
      <h1>${kind === 'right' ? 'Correct!' : kind === 'wrong' ? 'Not this time' : won ? 'Round over' : 'Nobody got it'}</h1><p class="plus">${signed(pts)} points${game?.skip?.[live.qid] ? ', but this question does not count' : ''}</p>
      <div class="answer"><small>Correct answer</small><b>${live.correct}</b>${won && won.id !== uid && html`<small>${players[won.id]?.name || 'Someone who left'} got it</small>`}${mineBuzz && html`<small>You buzzed ${ordinal(mineBuzz.n)}</small>`}</div></div>`;
  }
  if (live.status === 'reveal') {
    const own = scores?.[live.act], pts = (own?.[live.qid] || 0) + (own?.['tm_' + live.qid] || 0), kind = pts > 0 ? 'right' : mine || said ? 'wrong' : 'none';
    return html`<div class=${'result ' + kind} role="status"><span class="mark" aria-hidden="true"><${Ico} of=${{ right: 'check', wrong: 'x', none: 'minus' }[kind]} /></span>
      <h1>${{ right: 'Correct!', wrong: 'Not this time', none: 'No answer' }[kind]}</h1>
      <p class="plus">${signed(pts)} points${game?.skip?.[live.qid] ? ', but this question does not count' : ''}</p>
      <div class="answer"><small>Correct answer</small><b>${live.correct}</b>${said && html`<small>${team.name} said: ${said.v} (${said.n} of ${plural(said.of, 'vote')})</small>`}${mine && (kind !== 'right' || said) && html`<small>You said: ${mine.v}</small>`}</div></div>`;
  }
  const many = live.type === 'person' && live.options?.length > 6;
  const opts = (live.options || []).filter(o => !find || norm(o).includes(norm(find)));
  return html`<div class="ask"><div class="row between muted"><span><${Ico} of=${game?.emoji} /> ${game?.title}</span><span>${live.n} of ${live.total} · ${fmt(live.points)} pts</span></div>
    ${team && html`<p class="teamnote">${aloud ? html`You buzz for <b>${team.name}</b>.` : html`You vote for <b>${team.name}</b>. The answer most of you pick counts.`}</p>`}
    <${Countdown} live=${live} /><${Prompt} text=${live.prompt} />${live.img && html`<${Photo} id=${live.img} />`}
    ${aloud ? live.buzz && html`<div class="padbox"><${BuzzPad} ...${{ uid, buzz: live.buzz, side: live.sides?.[uid], early, after: '' }} /></div>` : mine ? html`<div class="locked"><small>Your ${team ? 'vote' : 'answer'} is in</small><b>${mine.v}</b><small>${live.waiting ? `Waiting for ${plural(live.waiting, 'player')}` : 'Results are coming…'}</small></div>`
      : over ? html`<div class="locked"><b>Time's up</b></div>`
      : live.type === 'text' ? html`<form class="stack" onSubmit=${e => { e.preventDefault(); send(text); }}>
          <input class="bigin" aria-label="Your answer" placeholder="Type your answer" maxlength="100" autocomplete="off" value=${text} onInput=${e => setText(e.target.value)} />
          <button class="btn big" disabled=${early || !text.trim()}>Send answer</button></form>`
      : html`${many && html`<input aria-label="Find a name" placeholder="Find a name" value=${find} onInput=${e => setFind(e.target.value)} />`}
          <div class=${many ? 'tiles names' : 'tiles'}>${opts.map((o, i) => html`<button key=${o} class=${many ? 'tile' : 'tile c' + i % 6} disabled=${early} onClick=${() => send(o)}>${!many && html`<i>${LETTERS[i]}</i>`}<span>${o}</span></button>`)}</div>`}</div>`;
}

// The buzzer for songs and for questions answered aloud. It always shows your own rank and whose turn it is.
function BuzzPad({ uid, buzz, side, early, after }) {
  const players = useDb('players') || {}, { list, next } = buzzOrder(useDb(`buzz/${buzz.id}`), players, buzz), place = list.find(x => x.id === uid)?.n, out = buzz.out?.[uid], first = next?.id, turn = first === uid;
  const [sending, setSending] = useState(false); // the rank is shown once the server has put everyone in order
  const hit = () => { if (place || !buzz.open || early) return; navigator.vibrate?.(60); setSending(true); write(`buzz/${buzz.id}/${uid}`, serverTimestamp()).catch(() => toast('Too late, the buzzer is locked.')).finally(() => setSending(false)); };
  const won = buzz?.won, me = !!won && (won.id === uid || (!!won.team && won.team === side)), state = won ? (me ? 'hit' : 'shut') : out ? 'out' : place ? 'hit' : buzz.open && !early ? 'ready' : 'shut';
  return html`<button class=${'buzzer ' + state} disabled=${state !== 'ready'} onPointerDown=${hit} onClick=${hit}>${won ? (won.id === uid ? 'You got it!' : me ? 'Your team got it!' : 'Round over') : { out: 'Wait for the next one', hit: sending ? 'Buzzed!' : place === 1 ? "You're first!" : `You're number ${place}`, ready: 'BUZZ', shut: early ? 'Get ready' : 'Locked' }[state]}</button>
      <p role="status">${won ? (me ? `${won.bonus ? 'Song and artist, well done!' : 'Well done!'} ${after}` : html`<b><${Ico} of=${players[won.id]?.emoji} /> ${players[won.id]?.name}</b> got it. ${after}`) : turn && !sending ? html`<b>${place > 1 ? "It's your turn now. " : ''}Say your answer!</b>` : first && !sending ? html`<b><${Ico} of=${players[first]?.emoji} /> ${players[first]?.name}</b> answers` : buzz.open ? 'Buzz when you know it' : 'The host opens the buzzer'}</p>`;
}

function PhysicalGame({ uid, live, game, scores, teams, mates, side }) {
  const buzz = live.buzz, players = useDb('players') || {};
  return html`<div class="stage"><h1><${Ico} of=${game?.emoji} /> ${game?.title}</h1><${Timer} timer=${live.timer} />
    ${buzz && html`<${BuzzPad} ...${{ uid, buzz, side, after: 'The next song comes soon.' }} />`}
    ${byTap(game) && html`<${Standing} ...${{ uid, game, players, teams }} />`}
    ${mates && !byTap(game) && html`<p>You play in <b>${mates.name}</b>${mates.members.length > 1 ? ` with ${mates.members.filter(p => p !== uid).map(p => players[p].name).join(', ')}` : ''}</p>`}
    ${!buzz && !live.timer && !byTap(game) && html`<p class="muted">Put your phone down and play. Your host adds the points.</p>`}
    <p>You have <b>${fmt(gameTotal(scores?.[live.act]))} points</b> in this game</p></div>`;
}

function Standing({ uid: player, game, players, teams }) {
  const t = game.tasks?.[game.cur], { by, who } = matchWho(game, t, players, teams), uid = by === 't' ? sideMap(who)[player] : player, us = by === 't' ? who[uid]?.name : null;
  if (by === 't' && !uid) return html`<div class="standing none"><b>You have no team yet</b><span>Ask your host.</span></div>`;
  const round = t?.out?.[uid], n = koRounds(t || {}).length + 1, place = (t?.places || []).indexOf(uid) + 1;
  const [big, small, kind] = place ? [place === 1 ? (us ? `${us} won!` : 'You won!') : `${us || 'You'} finished ${ordinal(place)}`, `${signed(rkPoints(t, place))} points for this place`, place === 1 ? 'right' : 'none']
    : game.kind === 'rank' && round !== 'none' && !t?.done ? ['Keep going', t?.places ? `${ordinal(t.places.length + 1)} place is next` : 'First place is still open', 'right']
    : t?.winner === uid ? [us ? `${us} won!` : 'You won!', 'Everyone else is out.', 'right']
    : round === 'none' ? [us ? `${us} sits this one out` : 'You sit this one out', 'You can play in the next game.', 'none']
    : round ? [`${us ? `${us} is out` : 'Out'} in round ${t.rounds?.[round]?.n}`, `${signed(koScores(t)[uid] || 0)} points for this round`, 'none']
    : t?.done ? ['This game is over', '', 'none'] : [us ? `${us} is still in` : "You're still in", `Round ${n}`, 'right'];
  return html`<div class=${'standing ' + kind} role="status"><b>${big}</b><span>${small}</span></div>`;
}

function MyScores({ uid, me, scores, valid, games, total, isHost, night, plain }) {
  const labels = useDb('labels') || {};
  const list = Object.entries(games).filter(([id]) => scores?.[id] || labels[id]).sort((a, b) => a[1].order - b[1].order);
  return html`<div class="stack"><div class="sum"><small>Your total</small><b style=${`font-size:min(4.2rem, ${150 / fmt(total).length}vw)`}>${fmt(total)}</b><small>${plain ? 'Only you and the host can see this' : 'stars. Only you and the host can see this'}</small></div>
    ${!plain && html`<p class="muted center">Points show how well you do in one game. Every game then gives you stars, so each game counts fairly.</p>`}
    ${!list.length && html`<p class="center muted">No points yet. They appear here after each game.</p>`}
    ${list.map(([id, g]) => html`<details class="card" key=${id} open=${list.length < 3}><summary><span><${Ico} of=${g.emoji} /> ${g.title}</span><b>${plain ? fmt(gameTotal(valid[id])) : html`<${Stars} n=${night?.[id] || 0} /><small> of ${fmt(worthOf(g))}</small>`}</b></summary>
      ${!plain && html`<div class="bar thin"><i style=${`transform:scaleX(${Math.max(0, Math.min(1, (night?.[id] || 0) / (worthOf(g) || 1)))})`}></i></div><p class="muted">${fmt(gameTotal(valid[id]))} points in this game</p>`}
      <ul class="lines">${Object.entries(labels[id] || {}).sort((a, b) => a[1].n - b[1].n).map(([q, l]) => html`<${QuizLine} key=${q} ...${{ uid, act: id, q, l, off: g.skip?.[q], pts: (scores?.[id]?.[q] || 0) + (scores?.[id]?.['tm_' + q] || 0), team: l.side === 't' }} />`)}
        ${Object.entries(scores?.[id] || {}).filter(([s]) => !labels[id]?.[slotOf(s)]).map(([s, v]) => { const task = slotOf(s), off = g.skip?.[task];
          return html`<li key=${s} class=${off ? 'off' : ''}><span>${g.tasks?.[task]?.title || 'Points from the host'}${s !== task ? ' (team)' : ''}${off && html`<small>Does not count</small>`}</span><b>${signed(v)}</b></li>`; })}</ul></details>`)}
    ${night?.bonus ? html`<div class="card row between"><b>Bonus from the host</b><b>${signed(night.bonus)}</b></div>` : null}
    ${me && html`<details class="card"><summary><span><${Ico} of=${me.emoji} /> Change your icon</span></summary><${IconPick} legend="Your icon" list=${AVATARS} value=${iconOf(me.emoji)} onPick=${n => write(`players/${uid}/emoji`, n).catch(() => toast('That did not save. Try again.'))} /></details>`}
    <${PinCheck} ...${{ uid, me, isHost }} />
    ${!isHost && html`<button class="btn ghost" onClick=${logout}>Log out</button>`}</div>`;
}
function QuizLine({ uid, act, q, l, pts, off, team }) {
  const mine = useDb(`answers/${act}/${q}/${uid}`);
  return html`<li class=${off ? 'off' : ''}><span class=${pts > 0 ? 'ok' : 'no'} aria-label=${pts > 0 ? 'Correct' : 'Wrong'}><${Ico} of=${pts > 0 ? 'check' : 'x'} /></span><span>${l.n}. ${l.prompt || 'Photo'}<small>${l.correct}${pts > 0 ? '' : l.buzz ? '' : mine ? ` · you said ${mine.v}` : ' · no answer'}${team ? ' · team' : ''}${off ? ' · does not count' : ''}</small></span><b>${signed(pts)}</b></li>`;
}
