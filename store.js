// Firebase(Firestore) 저장소 — 앱(안드로이드)과 같은 구조로 실시간 동기화
// users/{uid}/
//   memos/{id}            { title, date, locked, inkText, updated, pageCount, deleted, deletedAt }
//   memos/{id}/pages/{nnn} { bg, h, bgBlob, text, strokes(JSON 문자열) | strokesBlob, images(JSON 문자열), updated }
//   blobs/{id}            { mime, parts }   blobs/{id}/parts/{n} { d: base64 }
//   todos/{id}            { text, date, done, updated, deleted, deletedAt }
//   ddays/{id}            { title, date, pinned, updated, deleted, deletedAt }
//   preps/{eventKey}      { text, done, updated }        eventKey = 구글 일정 ID + "_" + 날짜
//   settings/main         { birthDate, birthLunar, birthLeap, birthHour, cityName, hiddenCalendars, updated }
import { firebaseConfig } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut as fbSignOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, setDoc, getDoc, getDocs,
  writeBatch, deleteDoc, query, orderBy, documentId,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export const ready = !!(firebaseConfig && firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('['));
let app, auth, db, uid = null;
if (ready) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
}

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));
const col = (name) => collection(db, 'users', uid, name);
const ref = (name, id) => doc(db, 'users', uid, name, id);

export function onAuth(cb) {
  if (!ready) { cb(null); return; }
  onAuthStateChanged(auth, (u) => { uid = u ? u.uid : null; cb(u); });
}
export async function signIn() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(auth, p);
}
export const signOut = () => fbSignOut(auth);

/** 컬렉션 실시간 구독 → cb(배열) */
export function watch(name, cb) {
  return onSnapshot(col(name), (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))));
}
export function watchSettings(cb) {
  return onSnapshot(ref('settings', 'main'), (d) => cb(d.exists() ? d.data() : {}));
}
export const saveSettings = (patch) => setDoc(ref('settings', 'main'), { ...patch, updated: Date.now() }, { merge: true });

// ---------- 할 일 ----------
export const addTodo = (text, date = null) => { const id = uuid(); return setDoc(ref('todos', id), { text, date, done: false, updated: Date.now(), deleted: false }); };
export const updateTodo = (id, patch) => setDoc(ref('todos', id), { ...patch, updated: Date.now() }, { merge: true });
export const trashItem = (name, id) => setDoc(ref(name, id), { deleted: true, deletedAt: Date.now(), updated: Date.now() }, { merge: true });
export const restoreItem = (name, id) => setDoc(ref(name, id), { deleted: false, deletedAt: null, updated: Date.now() }, { merge: true });

// ---------- D-day ----------
export const saveDday = (d) => setDoc(ref('ddays', d.id || uuid()), { title: d.title, date: d.date, pinned: !!d.pinned, updated: Date.now(), deleted: false }, { merge: true });

// ---------- 일정별 준비물 ----------
export const savePrep = (key, text, done) => setDoc(ref('preps', key), { text, done: !!done, updated: Date.now() }, { merge: true });

// ---------- 메모 ----------
export async function loadPages(memoId) {
  const snap = await getDocs(query(collection(db, 'users', uid, 'memos', memoId, 'pages'), orderBy(documentId())));
  const pages = [];
  for (const d of snap.docs) {
    const p = d.data();
    let strokes = [];
    try { strokes = p.strokesBlob ? JSON.parse(await getBlobText(p.strokesBlob)) : JSON.parse(p.strokes || '[]'); } catch (e) { strokes = []; }
    let images = [];
    try { images = JSON.parse(p.images || '[]'); } catch (e) {}
    pages.push({ bg: p.bg || 'LINED', h: p.h || 1414, bgBlob: p.bgBlob || null, text: p.text || '', strokes, images });
  }
  return pages;
}

/** 메모 저장: dirty 페이지만 다시 씀 */
export async function saveMemo(meta, pages, dirty = null) {
  const batch = writeBatch(db);
  batch.set(ref('memos', meta.id), {
    title: meta.title || '', date: meta.date, locked: !!meta.locked, inkText: meta.inkText || '',
    pageCount: pages.length, updated: Date.now(), deleted: false, hasInk: pages.some((p) => p.strokes.length > 0),
    snippet: (pages.map((p) => p.text).join('\n').trim().split('\n').find((l) => l.trim()) || '').slice(0, 60),
  }, { merge: true });
  for (let i = 0; i < pages.length; i++) {
    if (dirty && !dirty.has(i)) continue;
    const p = pages[i];
    const json = JSON.stringify(p.strokes);
    const data = { bg: p.bg, h: p.h, bgBlob: p.bgBlob || null, text: p.text || '', images: JSON.stringify(p.images || []), updated: Date.now() };
    if (json.length > 800000) { data.strokesBlob = await putBlob(new TextEncoder().encode(json), 'application/json'); data.strokes = ''; }
    else { data.strokes = json; data.strokesBlob = null; }
    batch.set(doc(db, 'users', uid, 'memos', meta.id, 'pages', String(i).padStart(3, '0')), data);
  }
  // 줄어든 페이지 정리
  const snap = await getDocs(collection(db, 'users', uid, 'memos', meta.id, 'pages'));
  snap.docs.forEach((d) => { if (parseInt(d.id, 10) >= pages.length) batch.delete(d.ref); });
  await batch.commit();
}

export async function purgeMemo(id) {
  const snap = await getDocs(collection(db, 'users', uid, 'memos', id, 'pages'));
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(ref('memos', id));
  await batch.commit();
}
export const purgeItem = (name, id) => deleteDoc(ref(name, id));

// ---------- 그림·PDF 저장 (Firestore 문서 1MB 제한 → 700KB 조각) ----------
const blobCache = new Map();
function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s) { const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
export async function putBlob(bytes, mime) {
  const id = uuid();
  const enc = b64(bytes);
  const size = 700000;
  const parts = Math.ceil(enc.length / size);
  const batch = writeBatch(db);
  batch.set(ref('blobs', id), { mime, parts, updated: Date.now() });
  for (let i = 0; i < parts; i++) batch.set(doc(db, 'users', uid, 'blobs', id, 'parts', String(i).padStart(3, '0')), { d: enc.slice(i * size, (i + 1) * size) });
  await batch.commit();
  blobCache.set(id, new Blob([bytes], { type: mime }));
  return id;
}
export async function getBlob(id) {
  if (blobCache.has(id)) return blobCache.get(id);
  const meta = await getDoc(ref('blobs', id));
  if (!meta.exists()) return null;
  const snap = await getDocs(query(collection(db, 'users', uid, 'blobs', id, 'parts'), orderBy(documentId())));
  const enc = snap.docs.map((d) => d.data().d).join('');
  const blob = new Blob([unb64(enc)], { type: meta.data().mime });
  blobCache.set(id, blob);
  return blob;
}
async function getBlobText(id) { const b = await getBlob(id); return b ? await b.text() : '[]'; }
const urlCache = new Map();
export async function blobUrl(id) {
  if (urlCache.has(id)) return urlCache.get(id);
  const b = await getBlob(id);
  if (!b) return null;
  const u = URL.createObjectURL(b);
  urlCache.set(id, u);
  return u;
}
