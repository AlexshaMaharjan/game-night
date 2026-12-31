import { useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { html, Garland, Countdown, Timer, Prompt, Photo, Podium, QR, joinUrl, LETTERS, Ico, Stars, plural } from './ui.js';
import { useDb } from './store.js';
import { sorted, useGames } from './live.js';
import { buzzOrder, totals, ranking, countedAll, progress, viewerMode, koLeft, koRounds, fmt, byTap, ordinal, rkLeft, byName, gameTeams, matchWho, nightAll, nightTotal, teamStars } from './logic.js';

// The viewer: the big screen for everyone in the room. Points appear here only when the host shows the leaderboard or the
// winners. The leaderboard is read with the host's own login, so a guest who opens this page cannot see it.
export function TV({ me, isHost }) {
  const live = useDb('live') || {}, players = useDb('players') || {}, games = useGames() || {}, viewer = useDb('viewer'), teams = useDb('teams') || {};
  const stats = { labels: useDb('labels'), quiz: useDb(isHost ? 'quiz' : null), scores: useDb(isHost ? 'scores' : null), teamScores: useDb(isHost ? 'teamScores' : null) };
  const order = useDb(live.buzz ? `buzz/${live.buzz.id}` : null) || {};
  const list = Object.entries(players).filter(([, p]) => !p.hidden), game = games[live.act], mode = viewerMode(viewer, live);
  const queue = live.buzz && html`<${Queue} ...${{ buzz: live.buzz, order, players, teams: game?.teams || teams }} />`;
  const match = byTap(game) ? game.tasks?.[game.cur] || {} : null, who = match && matchWho(game, match, players, teams).who;
  const all = sorted(games).map(g => ({ ...g, ...progress(g.id, g, stats), now: live.act === g.id }));
  return html`<div class="tv"><${Garland} />${useDb('settings')?.mode === 'try' && html`<p class="trynote">Try-out. These points do not count.</p>`}<div class="tvmain">
    ${mode === 'board' ? html`<${Board} ...${{ viewer, players, games, isHost, stats }} />`
      : mode === 'progress' ? html`<${Progress} all=${all} />`
      : live.screen === 'quiz' ? html`<div class="tvq"><div class="row between muted"><span><${Ico} of=${game?.emoji} /> ${game?.title}</span><span>Question ${live.n} of ${live.total}</span></div>
        <${Countdown} live=${live} /><${Prompt} text=${live.prompt} /><div class="tvbody">${live.img && html`<${Photo} id=${live.img} big />`}
        ${live.type === 'choice' && html`<div class="tiles">${live.options.map((o, i) => html`<div class=${`tile c${i} ${live.status === 'reveal' ? (o === live.correct ? 'yes' : 'dim') : ''}`}><i>${LETTERS[i]}</i><span>${o}</span>${live.status === 'reveal' && html`<b>${live.dist?.[i] || 0}</b>`}</div>`)}</div>`}</div>
        ${live.type === 'buzz' && live.status !== 'reveal' ? queue : live.type === 'buzz' ? html`<div class="answer"><small>Correct answer</small><b>${live.correct}</b><small>${live.buzz?.won ? `${players[live.buzz.won.id]?.name || 'Someone who left'} got it` : 'Nobody got it'}</small></div>`
          : live.status === 'reveal' ? html`<div class="answer"><small>Correct answer</small><b>${live.correct}</b><small>${plural(live.right, live.sides ? 'team' : 'player')} got it</small></div>`
          : html`<p class="big">${plural(live.count || 0, 'answer')} in${live.waiting ? `, waiting for ${live.waiting}` : ''}</p>`}</div>`
      : live.screen === 'game' ? html`<div class="stage"><h1><${Ico} of=${game?.emoji} /> ${game?.title}</h1>${!byTap(game) && game?.tasks?.[game.cur] && html`<p class="big">${game.tasks[game.cur].title}</p>`}<${Timer} timer=${live.timer} />
        ${game?.kind === 'out' && html`<${Knockout} t=${match} players=${who} />`}${game?.kind === 'rank' && html`<${Places} t=${match} players=${who} />`}
        ${queue}</div>`
      : live.screen === 'teams' && game ? html`<${Teams} ...${{ game, players, teams }} />`
      : live.screen === 'podium' ? html`<${Podium} live=${live} />`
      : html`<div class="stage"><h1>Join Game Night</h1>${me?.code && html`<${QR} text=${joinUrl(me.code)} /><p class="big">Party code <b class="code">${me.code}</b></p><p>${location.host}${location.pathname}</p>`}
        <ul class="crowd">${list.map(([id, p]) => html`<li key=${id}><${Ico} of=${p.emoji} /> ${p.name}</li>`)}</ul></div>`}</div>
    ${mode !== 'progress' && all.length > 0 && html`<ol class="track" aria-label="Games">${all.map(g => html`<li key=${g.id} class=${g.now ? 'cur' : g.finished ? 'done' : ''}><${Ico} of=${g.finished && !g.now ? 'check' : g.emoji} /> ${g.title}</li>`)}</ol>`}</div>`;
}

// The three fastest who can still answer, with their real rank. Whose turn it is stands out.
function Queue({ buzz, order, players, teams }) {
  const { list, next } = buzzOrder(order, players, buzz), left = list.filter(x => !x.out), gone = list.filter(x => x.out), name = x => html`<${Ico} of=${players[x.id].emoji} /> ${players[x.id].name}`;
  if (buzz.won) return html`<div class="winner"><b>${buzz.won.team ? `${teams[buzz.won.team]?.name} · ` : ''}<${Ico} of=${players[buzz.won.id]?.emoji} /> ${players[buzz.won.id]?.name}</b><span>${buzz.won.bonus ? 'got the song and the artist!' : 'got it!'}</span></div>`;
  return html`${left.length > 0 && html`<ol class="ranks n1 buzzers">${left.slice(0, 3).map(x => html`<li key=${x.id} class=${x === next ? 'top1' : ''}><i>${x.n}</i><span>${name(x)}</span>${x === next ? html`<b>answers now</b>` : null}</li>`)}</ol>`}
    ${left.length > 3 && html`<p class="muted center">and ${left.length - 3} more</p>`}${!left.length && html`<p class="big">${buzz.open ? 'Buzzers are open!' : 'Buzzers are locked'}</p>`}
    ${gone.length > 0 && html`<p class="muted center">Already answered: ${gone.map(x => players[x.id].name).join(', ')}</p>`}`;
}

function Knockout({ t, players }) {
  const left = koLeft(t, players), rounds = koRounds(t), last = rounds[rounds.length - 1], w = players[t.winner];
  const gone = last ? Object.keys(t.out || {}).filter(p => t.out[p] === last.id && players[p]).map(p => players[p].name).sort(byName) : [];
  return html`${w ? html`<div class="winner"><span class="face"><${Ico} of="crown" /></span><b><${Ico} of=${w.emoji} /> ${w.name}</b><span>wins!</span></div>`
      : t.done ? html`<p class="big">Nobody is left</p>` : html`<p class="big">Round ${rounds.length + 1} · ${left.length} still in</p><ul class="crowd">${left.map(p => html`<li key=${p}><${Ico} of=${players[p].emoji} /> ${players[p].name}</li>`)}</ul>`}
    ${gone.length > 0 && html`<p class="muted">Out in round ${last.n}: ${gone.join(', ')}</p>`}`;
}

function Places({ t, players }) {
  const list = (t.places || []).map((p, i) => ({ id: p, n: i + 1, ...players[p] })).filter(x => x.name), left = rkLeft(t, players), cols = list.length > 30 ? 4 : list.length > 16 ? 3 : list.length > 8 ? 2 : 1;
  return html`<p class="big">${t.done ? 'Final order' : list.length ? `${left.length} still playing` : 'Who finishes first?'}</p>
    ${list.length > 0 && html`<ol class=${'ranks n' + cols} style=${`grid-template-rows:repeat(${Math.ceil(list.length / cols)},auto)`}>${list.map(x => html`<li key=${x.id} class=${x.n < 4 ? 'top' + x.n : ''}><i>${x.n}</i><span><${Ico} of=${x.emoji} /> ${x.name}</span></li>`)}</ol>`}`;
}

// Everyone finds their team here. Ten teams or more still fit on one screen.
function Teams({ game, players, teams }) {
  const list = sorted(gameTeams(game, players, teams)), many = list.length > 8 || list.some(t => t.members.length > 6);
  return html`<div class="stage"><h1><${Ico} of=${game.emoji} /> ${game.title}</h1><ol class=${many ? 'teamwall many' : 'teamwall'}>${list.map(t => html`<li key=${t.id} style=${`--t:${t.color}`}><b>${t.name}</b><span>${t.members.map(p => html`<span class="mate"><${Ico} of=${players[p].emoji} /> ${players[p].name}</span>`)}</span></li>`)}</ol></div>`;
}

function Progress({ all }) {
  const text = g => g.now ? 'Now' : g.finished ? 'Finished' : g.played ? 'Started' : 'Coming up';
  return html`<div class="stage"><h1>Tonight's games</h1><ol class="plan">${all.map(g => html`<li key=${g.id} class=${g.now ? 'cur' : g.finished ? 'done' : ''}><span class="face"><${Ico} of=${g.emoji} /></span><span><b>${g.title}</b><small>${text(g)}${g.total && g.played && !g.finished ? ` · ${g.played} of ${g.total}` : ''}</small></span><em>${g.finished && html`<${Ico} of="check" />`}</em></li>`)}</ol>
    <p class="big">${all.filter(g => g.finished).length} of ${plural(all.length, 'game')} finished</p></div>`;
}

function Board({ viewer, players, games, isHost, stats }) {
  const party = useDb('teams') || {}, act = games[viewer.act] ? viewer.act : undefined, teams = act && games[act].teams && games[act].by === 't' ? gameTeams(games[act], players, party) : party;
  const fix = useDb(isHost ? 'fix' : null), settings = useDb('settings'), stars = !act && !settings?.plain;
  if (!isHost) return html`<div class="stage"><h1>Leaderboard</h1><p class="big">Log in as the host on this screen to show it.</p></div>`;
  const night = nightAll({ ...stats, players, games, scores: countedAll(stats.scores, games), teamScores: countedAll(stats.teamScores, games), fix, plain: settings?.plain, mode: settings?.mode });
  const t = !act ? { p: Object.fromEntries(Object.entries(night).map(([p, n]) => [p, nightTotal(n)])), t: stars ? teamStars(players, teams, night) : totals(players, teams, countedAll(stats.scores, games), countedAll(stats.teamScores, games), undefined, games).t } : totals(players, teams, countedAll(stats.scores, games), countedAll(stats.teamScores, games), act, games), team = viewer.by === 't' && Object.keys(teams).length > 0;
  const list = team ? ranking(teams, t.t) : ranking(players, t.p), cols = list.length > 30 ? 4 : list.length > 16 ? 3 : list.length > 8 ? 2 : 1;
  return html`<div class="stage"><h1>${act ? html`<${Ico} of=${games[act].emoji} /> ${games[act].title}` : 'Leaderboard'}</h1>
    <ol class=${'ranks n' + cols} style=${`grid-template-rows:repeat(${Math.ceil(list.length / cols) || 1},auto)`}>${list.map(x => html`<li key=${x.id} class=${x.pts > 0 && x.rank < 4 ? 'top' + x.rank : ''}><i>${x.rank}</i><span><${Ico} of=${x.emoji || 'users'} /> ${x.name}</span><b><${Stars} n=${x.pts} plain=${!stars} /></b></li>`)}</ol></div>`;
}

// The real viewer at 1280 x 720, scaled down, so the host sees exactly what everyone else sees.
export function Preview(props) {
  const box = useRef(), [w, setW] = useState(0);
  useEffect(() => { const o = new ResizeObserver(() => setW(box.current?.clientWidth || 0)); o.observe(box.current); return () => o.disconnect(); }, []);
  return html`<div class="preview" ref=${box} style=${`height:${w * 9 / 16}px`} aria-hidden="true" inert><div style=${`transform:scale(${w / 1280})`}><${TV} ...${props} /></div></div>`;
}
