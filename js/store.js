import { useState, useEffect } from '../vendor/preact-htm.js';
import { firebaseConfig } from './config.js';
const V = 'https://www.gstatic.com/firebasejs/13.5.1/';
const [A, U, D] = await Promise.all(['app', 'auth', 'database'].map(m => import(`${V}firebase-${m}.js`)));

// Local testing: http://localhost:8080/?emu uses the Firebase emulator, never the real project.
// ?emu=1 shifts the ports by 1, so several test runs can work side by side.
const emu = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emu');
const shift = Number(new URLSearchParams(location.search).get('emu')) || 0;
export const configured = emu || !!firebaseConfig.databaseURL;
const app = configured && A.initializeApp(emu
  ? { apiKey: 'demo', projectId: 'demo-gamenight', databaseURL: `http://127.0.0.1:${9000 + shift}?ns=demo-gamenight-default-rtdb` }
  : firebaseConfig);
export const auth = configured && U.getAuth(app);
const db = configured && D.getDatabase(app);
if (emu) { U.connectAuthEmulator(auth, `http://127.0.0.1:${9099 + shift}`, { disableWarnings: true }); D.connectDatabaseEmulator(db, '127.0.0.1', 9000 + shift); }

export const { increment, serverTimestamp } = D;
export const at = path => D.ref(db, path);
export const read = async path => (await D.get(at(path))).val();
export const write = (path, v) => D.set(at(path), v);
export const patch = updates => D.update(at('/'), updates);
export const newId = () => D.push(at('ids')).key;
export const onUser = cb => U.onAuthStateChanged(auth, cb);
export const logout = () => U.signOut(auth);

let offset = 0;
if (configured) D.onValue(at('.info/serverTimeOffset'), s => { offset = s.val() || 0; });
export const now = () => Date.now() + offset;

// undefined = still loading, null = nothing there
const subs = new Map();
export function useDb(path) {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!path) return;
    let s = subs.get(path);
    if (!s) {
      s = { v: undefined, set: new Set() };
      subs.set(path, s);
      const tell = v => { s.v = v; s.set.forEach(f => f()); };
      s.off = D.onValue(at(path), x => tell(x.val()), () => tell(null));
    }
    const f = () => bump(n => n + 1);
    s.set.add(f); f();
    return () => { s.set.delete(f); if (!s.set.size) { s.off(); subs.delete(path); } };
  }, [path]);
  return path ? subs.get(path)?.v : undefined;
}

export function useNow(ms = 250, active = true) {
  const [, bump] = useState(0);
  useEffect(() => { if (!active) return; const i = setInterval(() => bump(n => n + 1), ms); return () => clearInterval(i); }, [ms, active]);
  return now();
}

const media = new Map();
export function useMedia(id) {
  const [src, set] = useState(media.get(id));
  useEffect(() => {
    let on = true;
    set(media.get(id));
    if (id && !media.has(id)) read(`media/${id}`).then(v => { if (v) media.set(id, v); if (on) set(v); }, () => {});
    return () => { on = false; };
  }, [id]);
  return src;
}
export function trackOnline(uid) {
  const mine = D.push(at(`online/${uid}`)); // one entry per open tab, so closing the TV tab keeps the host online
  return D.onValue(at('.info/connected'), s => {
    if (s.val()) D.onDisconnect(mine).remove().then(() => D.set(mine, true)).catch(() => {});
  });
}

// Accounts are name + PIN. Firebase wants an email, so one is derived from the name; it is never mailed.
async function emailFor(name) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name.trim().toLowerCase().normalize('NFC'))));
  return `p${[...bytes].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('')}@gamenight.example.com`;
}
export const typed = {}; // name and PIN of this login, until they are saved for the host
export async function enter(name, pin) {
  const email = await emailFor(name);
  Object.assign(typed, { name, pin });
  try {
    await U.createUserWithEmailAndPassword(auth, email, `gn:${pin}`);
  } catch (e) {
    if (e.code !== 'auth/email-already-in-use') throw e;
    await U.signInWithEmailAndPassword(auth, email, `gn:${pin}`);
  }
}
// Hosts only ever sign in here. A typing mistake must not create a new account.
export async function enterHost(name, password) {
  await U.signInWithEmailAndPassword(auth, await emailFor(name), `gn:${password}`);
  Object.assign(typed, { name, pin: password });
}
export async function changePassword(next, current) {
  if (current !== undefined) await U.signInWithEmailAndPassword(auth, auth.currentUser.email, `gn:${current}`);
  await U.updatePassword(auth.currentUser, `gn:${next}`);
}
// For people who were already logged in before PINs were saved.
export async function confirmPin(uid, name, pin) {
  await U.signInWithEmailAndPassword(auth, auth.currentUser.email, `gn:${pin}`);
  const known = await emailFor(name) === auth.currentUser.email;
  await write(`logins/${uid}`, { name: known ? name : `${name} (or an earlier name)`.slice(0, 60), pin });
}
