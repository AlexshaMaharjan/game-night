import { render, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { html, Overlay, Garland, Field, Seg, AVATARS, IconPick, NewPassword, PASSWORD_RULE, toast, run, useAwake } from './ui.js';
import { configured, onUser, useDb, enter, enterHost, changePassword, logout, patch, newId, trackOnline, typed, write } from './store.js';
import { iconOf } from './icons.js';
import { strongPassword } from './logic.js';
import { Player } from './player.js';
import { Host } from './host.js';
import { TV } from './tv.js';
import { LiveDriver, StarKeeper } from './live.js';

const saved = JSON.parse(localStorage.getItem('gamenight') || '{}');
const save = x => localStorage.setItem('gamenight', JSON.stringify(Object.assign(saved, x)));
const urlCode = (new URLSearchParams(location.search).get('code') || '').toUpperCase();
const profile = code => ({ name: saved.name, emoji: iconOf(saved.emoji), code, joinedAt: Date.now() });

const Shell = ({ children }) => html`<main class="gate"><${Garland} /><h1>Game Night</h1>${children}</main>`;

function Login() {
  const [f, set] = useState({ name: saved.name || '', pin: '', code: urlCode || saved.code || '', emoji: saved.emoji ? iconOf(saved.emoji) : '' });
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const put = k => e => set({ ...f, [k]: e.target.value });
  const [host, setHost] = useState(location.hash === '#host');
  const goHost = async e => {
    e.preventDefault(); setErr('');
    if (!f.name.trim() || !f.pin) return setErr('Enter your username and password.');
    setBusy(true);
    try { await enterHost(f.name, f.pin); } catch (x) {
      setBusy(false);
      setErr(/too-many/.test(x.code) ? 'Too many tries. Wait a minute, then try again.' : /network/.test(x.code) ? 'Could not connect. Check your internet and try again.' : 'That username or password is not right.');
    }
  };
  const who = html`<${Seg} label="Log in as" value=${host ? 'h' : 'p'} onChange=${v => { setHost(v === 'h'); setErr(''); set({ ...f, name: v === 'h' ? '' : saved.name || '', pin: '' }); }} options=${[['p', 'Player'], ['h', 'Host']]} />`;
  if (host) return html`<${Shell}><form class="card stack" onSubmit=${goHost}>${who}
    <${Field} label="Username"><input value=${f.name} onInput=${put('name')} maxlength="24" autocomplete="username" autocapitalize="none" /><//>
    <${Field} label="Password"><input type="password" value=${f.pin} onInput=${put('pin')} maxlength="40" autocomplete="current-password" /><//>
    ${err && html`<p class="error" role="alert">${err}</p>`}
    <button class="btn big" disabled=${busy}>${busy ? 'Opening…' : 'Open the host page'}</button></form><//>`;
  const go = async e => {
    e.preventDefault(); setErr('');
    const name = f.name.trim().replace(/\s+/g, ' ');
    if (!name) return setErr('Enter your name.');
    if (f.pin.length < 4) return setErr('Your PIN needs at least 4 characters.');
    if (!f.emoji) return setErr('Choose your icon.');
    setBusy(true); typed.icon = f.emoji; save({ name, emoji: f.emoji, code: f.code.trim().toUpperCase() });
    try { await enter(name, f.pin); } catch (x) {
      setBusy(false);
      setErr(/wrong-password|invalid-credential/.test(x.code) ? `"${name}" is already taken and this PIN does not match. Try your PIN again, or add your last name.`
        : /too-many/.test(x.code) ? 'Too many tries. Wait a minute, then try again.'
        : /operation-not-allowed|configuration-not-found/.test(x.code) ? 'Login is not switched on yet in Firebase (Email/Password).' : 'Could not connect. Check your internet and try again.');
    }
  };
  return html`<${Shell}><form class="card stack" onSubmit=${go}>${who}
    <${Field} label="Your name"><input value=${f.name} onInput=${put('name')} maxlength="24" autocomplete="username" autofocus /><//>
    <${Field} label="PIN" hint="You need it again on another phone. The host can see it, so don't use a PIN from your bank or phone."><input type="password" value=${f.pin} onInput=${put('pin')} maxlength="40" autocomplete="current-password" /><//>
    ${!urlCode && html`<${Field} label="Party code" hint="From your host. Setting up as the host? Leave it empty."><input class="code" value=${f.code} onInput=${put('code')} maxlength="8" autocapitalize="characters" autocomplete="off" /><//>`}
    <${IconPick} legend="Choose your icon" list=${AVATARS} value=${f.emoji} onPick=${emoji => { set({ ...f, emoji }); setErr(''); }} />
    ${err && html`<p class="error" role="alert">${err}</p>`}
    <button class="btn big" disabled=${busy}>${busy ? 'Joining…' : 'Join the party'}</button></form><//>`;
}

function Join({ uid }) {
  const [code, setCode] = useState(urlCode || saved.code || ''), [name, setName] = useState(saved.name || ''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async e => {
    e?.preventDefault(); if (!code.trim() || !name.trim()) return;
    setBusy(true); setErr(''); save({ name: name.trim(), code: code.trim().toUpperCase() });
    try { await patch({ [`players/${uid}`]: profile(saved.code) }); save({ removed: null }); } catch { setErr('That party code is not right. Ask your host.'); setBusy(false); }
  };
  const removed = saved.removed === uid; // only a new login joins by itself, not someone the host just removed
  useEffect(() => { if (!removed) go(); }, []);
  return html`<${Shell}><form class="card stack" onSubmit=${go}>
    ${removed && html`<p>The host removed you from the party or started a new one. You can join again here.</p>`}
    <${Field} label="Your name"><input value=${name} onInput=${e => setName(e.target.value)} maxlength="24" /><//>
    <${Field} label="Party code"><input class="code" value=${code} onInput=${e => setCode(e.target.value)} maxlength="8" autocapitalize="characters" autocomplete="off" /><//>
    ${err && html`<p class="error" role="alert">${err}</p>`}
    <button class="btn big" disabled=${busy}>${busy ? 'Joining…' : 'Join'}</button>
    <button type="button" class="btn ghost" onClick=${logout}>Use another name</button></form><//>`;
}

const GAMES = [
  { title: 'Quiz', emoji: 'brain', kind: 'quiz', seconds: 20, points: 10, speed: 5 },
  { title: 'Guess the kid', emoji: 'baby', kind: 'kid', seconds: 20, points: 10, speed: 0, limit: 0 },
  { title: 'Guess the song', emoji: 'music', kind: 'buzz', points: 10, wrong: 5, bonus: 5 },
  { title: 'Pictionary + charades', emoji: 'palette', kind: 'manual', by: 't', points: 10 },
  { title: 'Sitting game', emoji: 'chair', kind: 'out', start: 0, step: 5 },
  { title: 'Write 1 to 100', emoji: 'dice', kind: 'rank', start: 0, step: 5 },
];
function Claim({ uid }) {
  const [busy, setBusy] = useState(false), [pw, setPw] = useState(''), weak = !strongPassword(typed.pin || '');
  const go = async () => {
    if (weak && !strongPassword(pw)) return toast(PASSWORD_RULE);
    setBusy(true);
    if (weak) { try { await changePassword(pw); typed.pin = pw; } catch { setBusy(false); return toast('That did not save. Log out, log in again and retry.'); } }
    const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
    await run((async () => {
      await patch({ [`hosts/${uid}`]: true });
      const up = { 'secret/code': code, [`players/${uid}`]: { ...profile(code), hidden: true }, live: { screen: 'lobby' } };
      GAMES.forEach((g, order) => { up[`activities/${newId()}`] = { ...g, order }; });
      await patch(up);
    })());
    setBusy(false);
  };
  return html`<${Shell}><div class="card stack"><p>Nobody is hosting yet. The first person to press this button becomes the host.</p>
    ${weak && html`<${NewPassword} label="Choose a host password" value=${pw} onInput=${setPw} />`}
    <button class="btn big" disabled=${busy} onClick=${go}>${busy ? 'Setting up…' : "I'm the host"}</button>
    <button class="btn ghost" onClick=${logout}>I'm a guest, go back</button></div><//>`;
}

// A co-host keeps their name but needs a real password the next time they log in.
function Stronger({ uid, onDone }) {
  const [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const go = async e => {
    e.preventDefault(); if (!strongPassword(pw)) return setErr(PASSWORD_RULE);
    setBusy(true); setErr('');
    try { await changePassword(pw); typed.pin = ''; await write(`logins/${uid}`, null).catch(() => {}); onDone(); } catch { setErr('That did not save. Log out, log in again and retry.'); setBusy(false); }
  };
  return html`<${Shell}><form class="card stack" onSubmit=${go}><p>Hosts can see every answer, score and PIN, so your short PIN is not enough. Choose a password. Your name stays the same.</p>
    <${NewPassword} value=${pw} onInput=${setPw} />${err && html`<p class="error" role="alert">${err}</p>`}
    <button class="btn big" disabled=${busy}>Save password</button><button type="button" class="btn ghost" onClick=${logout}>Log out</button></form><//>`;
}

const useHash = () => { const [h, set] = useState(location.hash); useEffect(() => { const f = () => set(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []); return h; };
function Party({ uid }) {
  const hosts = useDb('hosts'), me = useDb(`players/${uid}`), hash = useHash();
  useAwake();
  const isHost = !!hosts?.[uid], inside = isHost || !!me;
  const wasIn = useRef(false), [, again] = useState(0);
  if (inside) wasIn.current = true; else if (me === null && wasIn.current) { wasIn.current = false; save({ removed: uid }); }
  // Saved for the host only, in case somebody forgets it. A host's own PIN is never stored.
  useEffect(() => { if (me && hosts && !isHost && typed.pin) { const { name, pin } = typed; write(`logins/${uid}`, { name, pin }).then(() => { typed.pin = ''; }, () => {}); } }, [uid, !!me, !!hosts, isHost]);
  // Someone who logs in again keeps their place in the party and gets the icon they just chose.
  useEffect(() => { if (me && typed.icon) { const n = typed.icon; typed.icon = ''; if (n !== me.emoji) write(`players/${uid}/emoji`, n).catch(() => {}); } }, [uid, !!me]);
  useEffect(() => inside ? trackOnline(uid) : undefined, [uid, inside]);
  if (hosts === undefined || me === undefined) return html`<${Shell}><p class="center muted">Loading…</p><//>`;
  if (!hosts) return html`<${Claim} uid=${uid} />`;
  if (!inside) return html`<${Join} uid=${uid} />`;
  if (isHost && typed.pin && !strongPassword(typed.pin)) return html`<${Stronger} uid=${uid} onDone=${() => again(1)} />`;
  return html`${isHost && html`<${LiveDriver} /><${StarKeeper} />`}${hash === '#tv' ? html`<${TV} me=${me} isHost=${isHost} />`
    : isHost && hash !== '#play' ? html`<${Host} uid=${uid} me=${me} />` : html`<${Player} uid=${uid} me=${me} isHost=${isHost} />`}`;
}
function App() {
  const [user, set] = useState(undefined);
  useEffect(() => configured ? onUser(set) : undefined, []);
  if (!configured) return html`<${Shell}><div class="card"><p>Firebase is not connected yet. Follow the setup steps in README.md, then fill in js/config.js.</p></div><//>`;
  if (user === undefined) return html`<${Shell}><p class="center muted">Loading…</p><//>`;
  return user ? html`<${Party} key=${user.uid} uid=${user.uid} />` : html`<${Login} />`;
}
const root = document.getElementById('app'); root.textContent = '';
render(html`<${App} /><${Overlay} />`, root);
