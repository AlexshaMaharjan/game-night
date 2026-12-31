import { html, useState, useEffect } from '../vendor/preact-htm.js';
import qrcode from '../vendor/qrcode.js';
import { useMedia, useNow } from './store.js';
import { emojiOnly, fmt } from './logic.js';
import { ICONS, AVATARS, GAME_ICONS, iconOf } from './icons.js';

export { html };
export { AVATARS, GAME_ICONS };
export const Ico = ({ of, label }) => html`<svg class="ico" viewBox="0 0 256 256" role=${label ? 'img' : null} aria-label=${label} aria-hidden=${label ? null : 'true'}><path d=${ICONS[iconOf(of)]} /></svg>`;
// Choosing one icon out of a list, for people and for games.
export const IconPick = ({ list, value, onPick, legend }) => html`<fieldset class="faces"><legend>${legend}</legend>${list.map(n => html`<button type="button" key=${n} aria-label=${n} aria-pressed=${n === value} onClick=${() => onPick(n)}><${Ico} of=${n} /></button>`)}</fieldset>`;
export const Stars = ({ n, plain }) => html`<span class="stars">${fmt(n)}${!plain && html`<${Ico} of="star" label="stars" />`}</span>`;
export const LETTERS = 'ABCDEF';
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));

let show = () => {};
export const toast = msg => show({ toast: msg });
export const ask = (title, body, yes) => new Promise(done => show({ ask: { title, body, yes, done } }));
export const run = async p => {
  try { return await p; } catch (e) {
    console.error(e);
    toast(/permission/i.test(e.code + e.message) ? 'That was not allowed. Check that you are still the host.' : 'That did not save. Check your connection and try again.');
  }
};
export function Overlay() {
  const [msg, setMsg] = useState(''), [q, setQ] = useState(null);
  show = x => { if (x.toast) setMsg(x.toast); else setQ(x.ask); };
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 3500); return () => clearTimeout(t); }, [msg]);
  const end = v => { q.done(v); setQ(null); };
  return html`${msg && html`<div class="toast" role="status">${msg}</div>`}
    ${q && html`<${Modal} title=${q.title} onClose=${() => end(false)}><p>${q.body}</p>
      <div class="row end"><button class="btn ghost" onClick=${() => end(false)}>Cancel</button>
      <button class="btn" onClick=${() => end(true)}>${q.yes}</button></div><//>`}`;
}
export function Modal({ title, icon, onClose, children }) {
  useEffect(() => { const k = e => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return html`<div class="shade" onClick=${e => e.target === e.currentTarget && onClose()}>
    <div class="modal" role="dialog" aria-modal="true" aria-label=${title}>
      <div class="row between"><h2>${icon && html`<${Ico} of=${icon} /> `}${title}</h2><button class="icon" aria-label="Close" onClick=${onClose}><${Ico} of="x" /></button></div>${children}</div></div>`;
}

export const Garland = () => html`<div class="garland" aria-hidden="true"></div>`;
export const Seg = ({ value, options, onChange, label }) => html`<div class="seg" role="group" aria-label=${label}>
  ${options.map(([v, t]) => html`<button type="button" aria-pressed=${v === value} onClick=${() => onChange(v)}>${t}</button>`)}</div>`;
export const Field = ({ label, hint, children }) => html`<label class="field"><span>${label}</span>${children}${hint && html`<small>${hint}</small>`}</label>`;

export const PASSWORD_RULE = 'At least 10 characters, with letters and numbers.';
export function NewPassword({ label = 'New password', value, onInput }) {
  return html`<${Field} label=${label} hint=${PASSWORD_RULE}><input type="password" value=${value} onInput=${e => onInput(e.target.value)} maxlength="40" autocomplete="new-password" /><//>`;
}

export function Photo({ id, big }) {
  const src = useMedia(id);
  return html`<div class=${big ? 'photo big' : 'photo'}>${src ? html`<img src=${src} alt="Question photo" />` : html`<span class="muted">Loading photo…</span>`}</div>`;
}
export const Prompt = ({ text }) => text ? html`<h2 class=${emojiOnly(text) ? 'prompt emoji' : 'prompt'}>${text}</h2>` : null;

export function Countdown({ live }) {
  const t = useNow(200, live.status === 'open');
  if (live.status !== 'open' || live.stopped) return null;
  const ready = Math.ceil((live.startsAt - t) / 1000);
  if (live.noLimit) return html`<div class="count"><b>${ready > 0 ? `Get ready… ${ready}` : 'No time limit'}</b></div>`;
  const left = Math.max(0, live.endsAt - t), share = Math.min(1, left / (live.endsAt - live.startsAt));
  return html`<div class=${left < 5000 ? 'count hurry' : 'count'} role="timer">
    <div class="bar"><i style=${`transform:scaleX(${share})`}></i></div>
    <b>${ready > 0 ? `Get ready… ${ready}` : left ? Math.ceil(left / 1000) : "Time's up"}</b></div>`;
}
export function Timer({ timer }) {
  const t = useNow(250, !!timer);
  if (!timer) return null;
  const s = Math.max(0, Math.ceil((timer.endsAt - t) / 1000));
  return html`<div class=${s <= 10 ? 'timer hurry' : 'timer'} role="timer">${s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : "Time's up!"}</div>`;
}

export const joinUrl = code => `${location.origin}${location.pathname}?${new URLSearchParams(location.search).has('emu') ? `emu=${new URLSearchParams(location.search).get('emu')}&` : ''}code=${code}`;
export function QR({ text }) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return html`<div class="qr" role="img" aria-label="QR code to join" dangerouslySetInnerHTML=${{ __html: q.createSvgTag({ scalable: true, margin: 2 }) }}></div>`;
}

export function Podium({ live }) {
  const block = (list, title) => list?.length ? html`<section class="podium"><h2>${title}</h2>
    <ol>${list.map(x => html`<li class=${'p' + x.rank}><span class="face"><${Ico} of=${x.emoji || 'medal'} /></span><b>${x.name}</b><span class="step">${x.rank}<small>${fmt(x.pts)} ${live.unit || 'pts'}</small></span></li>`)}</ol></section>` : null;
  return html`<div class="stage"><div class="confetti" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => html`<i style=${`left:${(i * 37) % 100}%;animation-delay:${-(i * 0.43) % 5}s;--c:var(--${i % 2 ? 'gold' : 'cream'})`}></i>`)}</div>
    <h1>And the winners are…</h1>${block(live.teams, 'Teams')}${block(live.top, live.teams ? 'Players' : 'Top players')}</div>`;
}

export function useAwake() {
  useEffect(() => {
    let lock; const get = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then(l => { lock = l; }, () => {}); };
    get(); document.addEventListener('visibilitychange', get);
    return () => { document.removeEventListener('visibilitychange', get); lock?.release(); };
  }, []);
}
