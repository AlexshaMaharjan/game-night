import { html, Garland, Countdown, Timer, Prompt, Photo, Podium, QR, joinUrl, LETTERS, plural } from './ui.js';
import { useDb } from './store.js';
import { LiveDriver } from './live.js';

// The big screen. It never shows anyone's points unless the host announces the winners.
export function TV({ isHost, me }) {
  const live = useDb('live') || {}, players = useDb('players') || {}, games = useDb('activities') || {};
  const order = useDb(live.buzz ? `buzz/${live.buzz.id}` : null) || {};
  const list = Object.entries(players).filter(([, p]) => !p.hidden), game = games[live.act];
  const buzzed = Object.entries(order).sort((a, b) => a[1] - b[1]).filter(([id]) => players[id]);
  return html`<div class="tv"><${Garland} />${isHost && html`<${LiveDriver} />`}
    ${live.screen === 'quiz' ? html`<div class="tvq"><div class="row between muted"><span>${game?.emoji} ${game?.title}</span><span>Question ${live.n} of ${live.total}</span></div>
        <${Countdown} live=${live} /><${Prompt} text=${live.prompt} /><div class="tvbody">${live.img && html`<${Photo} id=${live.img} big />`}
        ${live.type === 'choice' && html`<div class="tiles">${live.options.map((o, i) => html`<div class=${`tile c${i} ${live.status === 'reveal' ? (o === live.correct ? 'yes' : 'dim') : ''}`}><i>${LETTERS[i]}</i><span>${o}</span>${live.status === 'reveal' && html`<b>${live.dist?.[i] || 0}</b>`}</div>`)}</div>`}</div>
        ${live.status === 'reveal' ? html`<div class="answer"><small>Correct answer</small><b>${live.correct}</b><small>${plural(live.right, 'player')} got it</small></div>`
          : html`<p class="big">${plural(live.count || 0, 'answer')} in</p>`}</div>`
      : live.screen === 'game' ? html`<div class="stage"><h1>${game?.emoji} ${game?.title}</h1><${Timer} timer=${live.timer} />
        ${live.buzz && html`<ol class="queue">${buzzed.slice(0, 5).map(([id]) => html`<li class=${live.buzz.out?.[id] ? 'dim' : ''}>${players[id].emoji} ${players[id].name}</li>`)}</ol>${!buzzed.length && html`<p class="big">${live.buzz.open ? 'Buzzers are open!' : 'Buzzers are locked'}</p>`}`}</div>`
      : live.screen === 'podium' ? html`<${Podium} live=${live} />`
      : html`<div class="stage"><h1>Join Game Night</h1>${me?.code && html`<${QR} text=${joinUrl(me.code)} /><p class="big">Party code <b class="code">${me.code}</b></p><p>${location.host}${location.pathname}</p>`}
        <ul class="crowd">${list.map(([id, p]) => html`<li key=${id}>${p.emoji} ${p.name}</li>`)}</ul></div>`}</div>`;
}
