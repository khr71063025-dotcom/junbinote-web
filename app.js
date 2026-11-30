// 준비노트 웹 — 앱과 같은 화면·같은 데이터(Firebase)
import * as store from './store.js';
import * as gcal from './gcal.js';
import { reading, lunarLabel } from './fortune.js';
import { fetchWeather, CITIES } from './weather.js';
import { Editor, TEMPLATES, PEN_COLORS, PEN_SIZES, HL_SIZES, css, PAGE_H } from './memo.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ymd = gcal.ymd;
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const md = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
const short = (d) => `${d.getMonth() + 1}.${d.getDate()}`;
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayDiff = (a, b) => Math.round((parseYmd(ymd(a)) - parseYmd(ymd(b))) / 86400000);
const todayD = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };

const IC = {
  cal: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', pen: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  star: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z', set: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', edit: 'M4 20h4L19 9l-4-4L4 16z', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', plus: 'M12 5v14M5 12h14',
  speak: 'M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12', hl: 'M9 15l-5 5h6l2-2M9 15l7-11 4 4-11 7zM9 15l3 3', eraser: 'M7 20h13M4 15l9-9 6 6-8 8H8z',
  hand: 'M8 13V5a1.5 1.5 0 013 0v6M11 11V4a1.5 1.5 0 013 0v7M14 11V6a1.5 1.5 0 013 0v7M17 12v-1a1.5 1.5 0 013 0v4a7 7 0 01-14 0v-2l-1.5-2.5a1.4 1.4 0 012.3-1.6L8 13',
  text: 'M5 6V4h14v2M12 4v16M9 20h6', image: 'M3 5h18v14H3zM8 10a1.5 1.5 0 100-.1M21 15l-5-5L5 19', pdf: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3', redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 000 10h3', menu: 'M4 6h16M4 12h16M4 18h16', print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4', cloud: 'M7 18a5 5 0 01-.6-10A6 6 0 0118 9a4.5 4.5 0 01-.5 9zM9.5 13l2 2 3.5-3.5', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
};
const svg = (k, sw = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[k]}"/></svg>`;

const S = {
  user: null, view: 'home', settings: {}, todos: [], ddays: [], preps: {}, memos: [],
  cals: [], events: [], byDay: {}, next7: [], weather: null,
  month: new Date(todayD().getFullYear(), todayD().getMonth(), 1), sel: todayD(),
  undo: null, memoId: null, memoQuery: '', memoRange: 'all', selectMode: false, picked: new Set(), listOpen: true,
  penOnly: localStorage.getItem('penOnly') === '1', unlocked: new Set(),
};
let editor = null;
const unsub = [];

// ---------------- 테마 ----------------
function applyTheme() {
  const t = localStorage.getItem('theme') || 'auto';
  const h = new Date().getHours();
  const dark = t === 'dark' || (t === 'auto' && (h >= 19 || h < 7));
  document.body.classList.toggle('dark', dark);
}
applyTheme(); setInterval(applyTheme, 10 * 60000);

// ---------------- 시작 ----------------
const root = $('#app');
if (!store.ready) {
  root.innerHTML = `<div class="signin"><div class="box"><div class="logo" style="margin:0 auto">준</div><h2 style="margin:0">설정이 필요해요</h2><p class="hint">config.js에 Firebase 설정값(firebaseConfig)을 넣어 주세요.</p></div></div>`;
} else {
  store.onAuth((u) => {
    S.user = u;
    unsub.splice(0).forEach((f) => f());
    if (!u) { renderSignIn(); return; }
    unsub.push(store.watchSettings((st) => { const oldName = S.settings.displayName; S.settings = st; refreshWeather(); if (oldName !== st.displayName && $('.nav') && S.view !== 'memo') render(); else renderPartial(); }));
    unsub.push(store.watch('todos', (l) => { S.todos = l; renderPartial(); }));
    unsub.push(store.watch('ddays', (l) => { S.ddays = l; renderPartial(); }));
    unsub.push(store.watch('preps', (l) => { S.preps = Object.fromEntries(l.map((p) => [p.id, p])); renderPartial(); }));
    unsub.push(store.watch('memos', (l) => { S.memos = l; purgeOldTrash(); renderPartial(); }));
    render();
    loadCalendar();
    refreshWeather();
  });
}

function renderSignIn() {
  root.innerHTML = `<div class="signin"><div class="box">
    <div class="logo" style="margin:0 auto">준</div>
    <h2 style="margin:0">준비노트</h2>
    <p class="hint" style="margin:0">태블릿 앱과 <b>같은 구글 계정</b>으로 로그인하면<br>메모·할 일·D-day가 자동으로 맞춰져요.</p>
    <button class="btn primary" style="justify-content:center;height:48px" id="signin">Google 계정으로 로그인</button></div></div>`;
  $('#signin').onclick = () => store.signIn().catch((e) => alert('로그인하지 못했어요: ' + e.message));
}

async function refreshWeather() { S.weather = await fetchWeather(S.settings.cityName || '광주'); renderPartial(); }

let lastPurge = 0;
function purgeOldTrash() {
  if (Date.now() - lastPurge < 3600000) return; lastPurge = Date.now();
  const old = (x) => x.deleted && x.deletedAt && Date.now() - x.deletedAt > 30 * 86400000;
  S.memos.filter(old).forEach((m) => store.purgeMemo(m.id));
  S.todos.filter(old).forEach((t) => store.purgeItem('todos', t.id));
  S.ddays.filter(old).forEach((d) => store.purgeItem('ddays', d.id));
}

// ---------------- 캘린더 ----------------
async function loadCalendar() {
  const hidden = S.settings.hiddenCalendars || [];
  S.cals = await gcal.calendars();
  const cells = monthCells(S.month);
  const from = new Date(Math.min(cells[0], todayD()));
  const to = new Date(Math.max(+cells[cells.length - 1] + 86400000, +todayD() + 8 * 86400000));
  S.events = S.cals.length ? await gcal.events(S.cals, from, to, hidden) : [];
  S.byDay = gcal.byDay(S.events);
  const t = todayD(); const seen = new Set(); S.next7 = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i);
    (S.byDay[ymd(d)] || []).forEach((e) => { const k = e.id; if (!seen.has(k)) { seen.add(k); S.next7.push(e); } });
  }
  renderPartial();
}
function monthCells(m) {
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const off = first.getDay();
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const weeks = off + days > 35 ? 6 : 5;
  return Array.from({ length: weeks * 7 }, (_, i) => new Date(m.getFullYear(), m.getMonth(), 1 - off + i));
}
const prepOf = (e) => S.preps[gcal.prepKey(e)] || {};

// ---------------- 공통 렌더 ----------------
function render() {
  if (!S.user) return;
  const nav = [['home', '홈', 'cal'], ['memo', '메모', 'pen'], ['dday', 'D-day', 'flag'], ['fortune', '운세', 'star'], ['settings', '설정', 'set']];
  const nm = (S.settings.displayName || '준').trim() || '준';
  root.innerHTML = `<div class="shell"><nav class="nav" aria-label="주 메뉴"><div class="logo" style="padding:0 8px;width:auto;min-width:44px;max-width:72px;font-size:${nm.length <= 1 ? 18 : nm.length === 2 ? 15 : nm.length === 3 ? 13 : 11}px;white-space:nowrap">${esc(nm)}</div>
    ${nav.map(([v, l, i]) => `<button class="navbtn ${S.view === v ? 'on' : ''}" data-view="${v}" aria-label="${l}">${svg(i)}<span>${l}</span></button>`).join('')}
    </nav><div class="main" id="main"></div></div><div id="modal"></div>`;
  root.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => go(b.dataset.view)));
  renderMain();
}
function go(v) {
  if (editor && S.view === 'memo') editor.flush();
  S.view = v; S.undo = null; render();
}
function renderMain() {
  const main = $('#main'); if (!main) return;
  if (S.view === 'home') renderHome(main);
  if (S.view === 'memo') renderMemo(main);
  if (S.view === 'dday') renderDday(main);
  if (S.view === 'fortune') renderFortune(main);
  if (S.view === 'settings') renderSettings(main);
}
/** 데이터가 바뀌었을 때: 메모 편집 중이면 목록만 */
function renderPartial() {
  if (!S.user || !$('#main')) return;
  if (S.view === 'memo') { renderMemoList(); return; }
  if (document.activeElement && document.activeElement.matches('input[type=text],textarea') && document.activeElement.closest('#main')) return;
  renderMain();
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 5000);
}
function setUndo(message, restore) { S.undo = { message, restore, at: Date.now() }; Promise.resolve().then(renderPartial); setTimeout(() => { if (S.undo && Date.now() - S.undo.at >= 6900) { S.undo = null; renderPartial(); } }, 7000); }
const undoHtml = () => (S.undo ? `<div class="undo" role="status"><span class="grow">${esc(S.undo.message)}</span><button data-act="undo">되돌리기</button></div>` : '');
function bindUndo(el) { const b = el.querySelector('[data-act=undo]'); if (b) b.onclick = () => { const u = S.undo; S.undo = null; u && u.restore(); renderPartial(); }; }

// ---------------- 홈 ----------------
function renderHome(main) {
  const t = todayD();
  const cells = monthCells(S.month);
  const hidden = S.settings.hiddenCalendars || [];
  const memosBy = {};
  S.memos.filter((m) => !m.deleted).forEach((m) => (memosBy[m.date] = memosBy[m.date] || []).push(m));
  const needConnect = gcal.accounts().filter((a) => !gcal.hasToken(a.email));
  const cellHtml = cells.map((d, i) => {
    const key = ymd(d), col = i % 7, inM = d.getMonth() === S.month.getMonth();
    const evs = (S.byDay[key] || []).map((e) => `<div class="ev" style="background:${e.color}26;box-shadow:inset 3px 0 0 ${e.color}">${esc(e.title)}</div>`);
    const ms = (memosBy[key] || []).map((m) => `<div class="ev" style="background:var(--soft);box-shadow:inset 3px 0 0 #9AA0A8">✎ ${esc(m.locked ? '잠긴 메모' : m.title || '제목 없는 메모')}</div>`);
    const items = evs.concat(ms);
    const color = !inM ? 'var(--mute)' : col === 0 ? 'var(--sun)' : col === 6 ? 'var(--sat)' : 'var(--ink)';
    return `<div class="cell ${inM ? '' : 'other'} ${+d === +t ? 'today' : ''} ${+d === +S.sel ? 'sel' : ''}" data-day="${key}"><div class="num" style="color:${+d === +t ? '#fff' : color}">${d.getDate()}</div>${items.slice(0, 4).join('')}${items.length > 4 ? `<div class="more">+${items.length - 4}</div>` : ''}</div>`;
  }).join('');
  const w = S.weather;
  const fr = reading(S.settings);
  const dd = S.ddays.filter((d) => !d.deleted && (d.pinned || dayDiff(parseYmd(d.date), t) >= 0)).sort((a, b) => (b.pinned - a.pinned) || a.date.localeCompare(b.date));
  const ddl = (d) => { const n = dayDiff(parseYmd(d.date), t); return n > 0 ? 'D-' + n : n === 0 ? 'D-DAY' : 'D+' + -n; };
  const todos = S.todos.filter((x) => !x.deleted).sort((a, b) => (a.done - b.done) || (a.date || '9999').localeCompare(b.date || '9999'));
  const selKey = ymd(S.sel);
  const evRow = (e) => {
    const p = prepOf(e); const isT = ymd(e.start) === ymd(t);
    return `<div class="row ${isT ? 'today' : ''}" data-ev="${esc(e.id)}"><div class="dcol"><small style="color:${isT ? 'var(--accent)' : ''}">${isT ? '오늘' : DOW[e.start.getDay()]}</small><b style="color:${isT ? 'var(--accent)' : ''}">${e.start.getDate()}</b></div>
      <div class="bar" style="background:${e.color}"></div><div class="grow"><div class="t1">${esc(e.title)}${e.allDay ? '' : ' ' + hm(e.start)}</div>${p.text ? `<div class="t2" style="${p.done ? 'text-decoration:line-through' : ''}">준비: ${esc(p.text)}</div>` : ''}</div>
      ${e.writable ? `<button class="icon del" data-evdel="${esc(e.id)}" aria-label="일정 삭제">${svg('trash')}</button>` : ''}</div>`;
  };
  main.innerHTML = `
  <section class="cal-col">
    <div class="cal-head">
      <h1>${S.month.getFullYear()}년 ${S.month.getMonth() + 1}월</h1>
      <button class="icon" data-act="prev" aria-label="이전 달">${svg('left')}</button>
      <button class="icon" data-act="next" aria-label="다음 달">${svg('right')}</button>
      <button class="btn" data-act="today">오늘</button>
      <span class="hint">← → 키 또는 좌우로 밀어서 달 넘기기</span>
      <span class="spacer"></span>
      <span class="sync">${svg('cloud')}앱과 동기화됨</span>
      <button class="btn primary" data-act="addev">${svg('plus')}일정</button>
    </div>
    ${!gcal.configured ? `<div class="card">구글 캘린더를 쓰려면 config.js에 GOOGLE_CLIENT_ID를 넣어 주세요.</div>` :
      gcal.accounts().length === 0 ? `<div class="card hrow">구글 캘린더를 연결하면 일정이 보여요.<span class="spacer"></span><button class="btn primary" data-act="connect">구글 캘린더 연결</button></div>` :
      needConnect.length ? `<div class="card hrow">보안을 위해 1시간마다 다시 연결이 필요해요.<span class="spacer"></span>${needConnect.map((a) => `<button class="btn" data-reconnect="${esc(a.email)}">${esc(a.email)} 다시 연결</button>`).join('')}</div>` : ''}
    <div class="chips">${S.cals.map((c) => `<button class="chip ${hidden.includes(c.id) ? 'off' : ''}" data-cal="${esc(c.id)}"><span class="dot" style="background:${hidden.includes(c.id) ? 'var(--line)' : c.color}"></span>${esc(c.name)}</button>`).join('')}<span class="chip off">✎ 메모</span></div>
    <div class="month" id="month"><div class="dows">${DOW.map((d, i) => `<div style="color:${i === 0 ? 'var(--sun)' : i === 6 ? 'var(--sat)' : ''}">${d}</div>`).join('')}</div><div class="grid">${cellHtml}</div></div>
  </section>
  <aside class="side">
    <div class="hrow"><div class="grow"><div class="hint">${md(t)} · ${lunarLabel(t)}</div><div style="font-size:21px;font-weight:700">오늘의 준비</div></div>
      <button class="btn dark" data-act="brief">${svg('speak')}브리핑</button></div>
    ${w ? `<div class="card hrow"><b style="font-size:24px">${w.temp}°</b><div class="grow"><div style="font-size:13px;font-weight:500">${esc(w.city)} · ${esc(w.desc)} · ${w.max}°/${w.min}°</div><div class="hint">강수 ${w.pop}% · 미세먼지 ${esc(w.dust)}</div></div></div>` : ''}
    ${dd.length ? `<div class="ddays">${dd.slice(0, 4).map((d) => `<div class="dd ${d.pinned ? 'pin' : ''}"><b>${ddl(d)}</b>${esc(d.title)}</div>`).join('')}</div>` : ''}
    <div class="card fortune" data-act="fortune"><div class="star">${svg('star')}</div><div class="grow"><div style="font-size:12px;font-weight:700;color:var(--gold)">오늘의 운세 · 재미로 보기</div><div style="font-size:13px">${fr ? esc(fr.shortLine) : '생년월일을 넣으면 사주로 오늘의 운세를 보여 드려요'}</div></div>${svg('right')}</div>
    ${selKey !== ymd(t) ? `<h2>${md(S.sel)}<span>달력에서 고른 날</span></h2><div class="list">${(S.byDay[selKey] || []).map(evRow).join('') || '<div class="row hint">일정이 없어요</div>'}${(memosBy[selKey] || []).map((m) => `<div class="row" data-openmemo="${m.id}">✎ ${esc(m.locked ? '잠긴 메모' : m.title || '제목 없는 메모')}</div>`).join('')}</div>` : ''}
    <h2>앞으로 7일<span>${short(t)} – ${short(new Date(+t + 6 * 86400000))} · 눌러서 수정</span></h2>
    <div class="list">${S.next7.map(evRow).join('') || '<div class="row hint">7일 동안 일정이 없어요</div>'}</div>
    <h2>할 일 목록${todos.length ? `<span style="color:var(--accent);font-weight:700">${todos.filter((x) => x.done).length} / ${todos.length} 완료</span>` : ''}</h2>
    <div style="display:flex;flex-direction:column;gap:6px">
      ${todos.map((x) => `<div class="todo ${x.done ? 'done' : ''}"><input type="checkbox" data-tdone="${x.id}" ${x.done ? 'checked' : ''} aria-label="완료"><span class="tx" data-tedit="${x.id}">${esc(x.text)}${x.date ? `<br><small class="hint" style="${!x.done && x.date < ymd(t) ? 'color:var(--danger)' : ''}">${md(parseYmd(x.date))}</small>` : ''}</span>
        <button class="icon" data-tedit="${x.id}" aria-label="할 일 수정">${svg('edit')}</button><button class="icon del" data-tdel="${x.id}" aria-label="할 일 삭제">${svg('trash')}</button></div>`).join('')}
      <label class="add"><span aria-hidden="true">+</span><input type="text" id="newtodo" placeholder="할 일 추가 후 Enter"></label>
    </div>
    <button class="btn dark" style="height:48px;justify-content:center" data-act="memoday">${svg('pen')}${short(S.sel)} 준비 메모 쓰기</button>
    ${undoHtml()}
  </aside>`;
  bindUndo(main);
  const act = (a, f) => main.querySelectorAll(`[data-act=${a}]`).forEach((b) => (b.onclick = f));
  act('prev', () => moveMonth(-1)); act('next', () => moveMonth(1));
  act('today', () => { S.month = new Date(t.getFullYear(), t.getMonth(), 1); S.sel = t; loadCalendar(); renderMain(); });
  act('addev', () => quickAdd(S.sel)); act('brief', briefing); act('fortune', () => go('fortune'));
  act('connect', () => gcal.connect().then(loadCalendar).then(render).catch(() => {}));
  act('memoday', () => { newMemo(ymd(S.sel)); });
  main.querySelectorAll('[data-reconnect]').forEach((b) => (b.onclick = () => gcal.connect(b.dataset.reconnect).then(loadCalendar).then(render).catch(() => {})));
  main.querySelectorAll('[data-cal]').forEach((b) => (b.onclick = () => {
    const h = new Set(S.settings.hiddenCalendars || []); h.has(b.dataset.cal) ? h.delete(b.dataset.cal) : h.add(b.dataset.cal);
    store.saveSettings({ hiddenCalendars: [...h] }); S.settings.hiddenCalendars = [...h]; loadCalendar();
  }));
  main.querySelectorAll('[data-day]').forEach((c) => {
    c.onclick = () => { S.sel = parseYmd(c.dataset.day); renderMain(); };
    c.ondblclick = () => quickAdd(parseYmd(c.dataset.day));
  });
  const findEv = (id) => S.events.find((e) => e.id === id);
  main.querySelectorAll('[data-ev]').forEach((r) => (r.onclick = (ev) => { if (ev.target.closest('[data-evdel]')) return; editEvent(findEv(r.dataset.ev)); }));
  main.querySelectorAll('[data-evdel]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); deleteEvent(findEv(b.dataset.evdel)); }));
  main.querySelectorAll('[data-openmemo]').forEach((r) => (r.onclick = () => { S.memoId = r.dataset.openmemo; go('memo'); }));
  main.querySelectorAll('[data-tdone]').forEach((c) => (c.onchange = () => store.updateTodo(c.dataset.tdone, { done: c.checked })));
  main.querySelectorAll('[data-tedit]').forEach((b) => (b.onclick = () => editTodo(S.todos.find((x) => x.id === b.dataset.tedit))));
  main.querySelectorAll('[data-tdel]').forEach((b) => (b.onclick = () => {
    const x = S.todos.find((y) => y.id === b.dataset.tdel);
    store.trashItem('todos', x.id); setUndo(`‘${x.text}’ 할 일을 지웠어요`, () => store.restoreItem('todos', x.id));
  }));
  const nt = $('#newtodo');
  nt.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && nt.value.trim()) { const v = nt.value.trim(); nt.value = ''; S.refocusTodo = true; nt.blur(); store.addTodo(v, null); } };
  if (S.refocusTodo) { S.refocusTodo = false; nt.focus(); }
  // 좌우로 밀어서 달 넘기기
  const m = $('#month'); let sx = null;
  m.onpointerdown = (e) => (sx = e.clientX);
  m.onpointerup = (e) => { if (sx != null && Math.abs(e.clientX - sx) > 80) moveMonth(e.clientX < sx ? 1 : -1); sx = null; };
}
function moveMonth(n) { S.month = new Date(S.month.getFullYear(), S.month.getMonth() + n, 1); renderMain(); loadCalendar(); }
document.addEventListener('keydown', (e) => {
  if (S.view !== 'home' || e.target.matches('input,textarea,select') || $('#modal .modal-bg')) return;
  if (e.key === 'ArrowLeft') moveMonth(-1); if (e.key === 'ArrowRight') moveMonth(1);
});

// ---------------- 대화상자 ----------------
function modal(html, bind, cls = '') {
  const m = $('#modal');
  m.innerHTML = `<div class="modal-bg"><div class="modal ${cls}" role="dialog">${html}</div></div>`;
  const close = () => (m.innerHTML = '');
  m.querySelector('.modal-bg').onclick = (e) => { if (e.target.classList.contains('modal-bg')) close(); };
  m.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
  bind && bind(m.querySelector('.modal'), close);
}
const calOptions = (selId) => S.cals.filter((c) => c.writable).map((c) => `<option value="${esc(c.id)}" ${c.id === selId ? 'selected' : ''}>${esc(c.name)} · ${esc(c.account)}</option>`).join('');

function quickAdd(date) {
  if (!S.cals.some((c) => c.writable)) { alert('먼저 구글 캘린더를 연결해 주세요.'); return; }
  const def = S.settings.defaultCalendar && S.cals.find((c) => c.id === S.settings.defaultCalendar) ? S.settings.defaultCalendar : S.cals.find((c) => c.writable).id;
  modal(`<h3>일정 추가</h3>
    <label class="field">제목<input id="q-t" autofocus></label>
    <div class="hrow"><label class="field">날짜<input type="date" id="q-d" value="${ymd(date)}"></label><label class="field">시작<input type="time" id="q-s" value="09:00"></label><label class="field">끝<input type="time" id="q-e" value="10:00"></label><label class="hrow" style="margin-top:16px"><input type="checkbox" id="q-a"> 종일</label></div>
    <label class="field">캘린더<select id="q-c">${calOptions(def)}</select></label>
    <label class="field">준비할 것 (선택)<input id="q-p"></label>
    <div class="hrow"><span class="spacer"></span><button class="btn" data-close>취소</button><button class="btn primary" id="q-ok">저장</button></div>`, (el, close) => {
    $('#q-ok', el).onclick = async () => {
      const title = $('#q-t', el).value.trim(); if (!title) return;
      const cal = S.cals.find((c) => c.id === $('#q-c', el).value); const allDay = $('#q-a', el).checked; const d = $('#q-d', el).value;
      try {
        const r = await gcal.insert(cal, title, d, allDay ? null : $('#q-s', el).value, allDay ? null : $('#q-e', el).value, '');
        const prep = $('#q-p', el).value.trim(); if (prep && r) store.savePrep(`${r.id}_${d}`, prep, false);
        store.saveSettings({ defaultCalendar: cal.id }); close(); loadCalendar();
      } catch (e) { alert('저장하지 못했어요. 구글 캘린더를 다시 연결해 주세요.'); }
    };
  });
}

function editEvent(e) {
  if (!e) return;
  const p = prepOf(e);
  modal(`<h3>일정 수정</h3>
    ${!e.writable ? '<div class="hint">읽기 전용 캘린더라 준비물만 바꿀 수 있어요.</div>' : ''}${e.recurring ? '<div class="hint">반복 일정이에요. 날짜·시간은 제목만 바꿀 수 있어요.</div>' : ''}
    <label class="field">제목<input id="e-t" value="${esc(e.title)}" ${e.writable ? '' : 'disabled'}></label>
    <div class="hrow"><label class="field">날짜<input type="date" id="e-d" value="${ymd(e.start)}" ${e.writable && !e.recurring ? '' : 'disabled'}></label>
      <label class="field">시작<input type="time" id="e-s" value="${e.allDay ? '09:00' : hm(e.start)}" ${e.writable && !e.recurring ? '' : 'disabled'}></label>
      <label class="field">끝<input type="time" id="e-e" value="${e.allDay ? '10:00' : hm(e.end)}" ${e.writable && !e.recurring ? '' : 'disabled'}></label>
      <label class="hrow" style="margin-top:16px"><input type="checkbox" id="e-a" ${e.allDay ? 'checked' : ''} ${e.writable && !e.recurring ? '' : 'disabled'}> 종일</label></div>
    ${e.writable ? `<label class="field">캘린더<select id="e-c" ${e.recurring ? 'disabled' : ''}>${calOptions(e.calId)}</select></label>` : ''}
    <label class="field">준비할 것<input id="e-p" value="${esc(p.text || '')}"></label>
    <label class="hrow"><input type="checkbox" id="e-pd" ${p.done ? 'checked' : ''}> 준비 완료<span class="spacer"></span><button class="btn" id="e-memo">준비 메모 만들기</button></label>
    <div class="hrow">${e.writable ? `<button class="btn danger" id="e-del">${svg('trash')}일정 삭제</button>` : ''}<span class="spacer"></span><button class="btn" data-close>취소</button><button class="btn primary" id="e-ok">저장</button></div>`, (el, close) => {
    const saveP = () => store.savePrep(gcal.prepKey(e), $('#e-p', el).value.trim(), $('#e-pd', el).checked);
    $('#e-memo', el).onclick = () => { saveP(); close(); newMemo(ymd(e.start), e.title + ' 준비'); };
    if (e.writable) $('#e-del', el).onclick = () => { close(); deleteEvent(e); };
    $('#e-ok', el).onclick = async () => {
      saveP();
      if (e.writable) {
        const allDay = $('#e-a', el).checked; const cal = S.cals.find((c) => c.id === ($('#e-c', el) || {}).value) || S.cals.find((c) => c.id === e.calId);
        try { await gcal.update(e, cal, $('#e-t', el).value.trim() || e.title, $('#e-d', el).value, allDay ? null : $('#e-s', el).value, allDay ? null : $('#e-e', el).value); }
        catch (err) { alert('일정을 바꾸지 못했어요. 구글 캘린더를 다시 연결해 주세요.'); }
      }
      close(); loadCalendar();
    };
  });
}

function deleteEvent(e) {
  if (!e) return;
  modal(`<h3>‘${esc(e.title)}’를 삭제할까요?</h3><div>구글 캘린더(${esc(e.calName)})에서도 지워져요. 구글 캘린더 휴지통에서 30일 안에 복원할 수 있어요.</div>
    ${e.recurring ? `<label class="hrow"><input type="radio" name="sc" value="one" checked> 이 일정만 (${md(e.start)})</label><label class="hrow"><input type="radio" name="sc" value="all"> 반복 일정 전체</label>` : ''}
    <div class="hrow"><span class="spacer"></span><button class="btn" data-close>취소</button><button class="btn solid-danger" id="d-ok">삭제</button></div>`, (el, close) => {
    $('#d-ok', el).onclick = async () => {
      const only = !e.recurring || (el.querySelector('input[name=sc]:checked') || {}).value === 'one';
      try { await gcal.remove(e, only); close(); loadCalendar(); } catch (err) { alert('삭제하지 못했어요. 구글 캘린더를 다시 연결해 주세요.'); }
    };
  });
}

function editTodo(x) {
  if (!x) return;
  modal(`<h3>할 일 수정</h3><label class="field">내용<input id="t-t" value="${esc(x.text)}"></label><label class="field">날짜 (비우면 날짜 없음)<input type="date" id="t-d" value="${x.date || ''}"></label>
    <div class="hrow"><button class="btn danger" id="t-del">${svg('trash')}삭제</button><span class="spacer"></span><button class="btn" data-close>취소</button><button class="btn primary" id="t-ok">저장</button></div>`, (el, close) => {
    $('#t-ok', el).onclick = () => { const v = $('#t-t', el).value.trim(); if (v) store.updateTodo(x.id, { text: v, date: $('#t-d', el).value || null }); close(); };
    $('#t-del', el).onclick = () => { store.trashItem('todos', x.id); setUndo(`‘${x.text}’ 할 일을 지웠어요`, () => store.restoreItem('todos', x.id)); close(); };
  });
}

// ---------------- 브리핑 ----------------
function briefingLines() {
  const t = todayD(); const out = [];
  const pin = S.ddays.filter((d) => !d.deleted && d.pinned)[0];
  let dd = ''; if (pin) { const n = dayDiff(parseYmd(pin.date), t); if (n > 0) dd = ` ${pin.title}까지 ${n}일 남았어요.`; if (n === 0) dd = ` 오늘은 ${pin.title}이에요.`; }
  out.push(['날짜', `${t.getMonth() + 1}월 ${t.getDate()}일 ${DOW[t.getDay()]}요일입니다.${dd}`]);
  const w = S.weather; if (w) { const tm = w.hours.find((h) => h.label === '내일'); out.push(['날씨', `${w.city} ${w.temp}도, ${w.desc}. 최고 ${w.max}도, 최저 ${w.min}도, 미세먼지 ${w.dust}.${tm && tm.pop >= 50 ? ' 내일은 비 소식이 있어요.' : ''}`]); }
  const evs = S.byDay[ymd(t)] || [];
  const sp = (d) => { const h = d.getHours(); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${d.getMinutes() ? ' ' + d.getMinutes() + '분' : ''}`; };
  out.push(['일정', evs.length ? `오늘 일정은 ${evs.length}개예요. ` + evs.slice(0, 5).map((e) => `${e.allDay ? '하루 종일' : sp(e.start)} ${e.title}${prepOf(e).text ? ', 준비물은 ' + prepOf(e).text : ''}`).join('. ') + '.' : '오늘은 캘린더 일정이 없어요.']);
  const td = S.todos.filter((x) => !x.deleted && !x.done && (!x.date || x.date <= ymd(t)));
  out.push(['할 일', td.length ? '남은 할 일은 ' + td.slice(0, 5).map((x) => x.text).join(', ') + (td.length > 5 ? ` 외 ${td.length - 5}개` : '') + '예요.' : '남은 할 일이 없어요.']);
  const r = reading(S.settings); if (r) out.push(['운세', `${r.zodiac} 오늘의 운세. ${r.headline} ${r.advice}`]);
  return out;
}
function briefing() {
  const lines = briefingLines();
  let speaking = false;
  modal(`<div class="hrow"><span style="color:#F5B454">${svg('speak')}</span><h3 class="grow" style="color:#fff">오늘의 브리핑</h3><span class="hint" id="b-st" style="color:#C9CDD3">화면으로 보기</span></div>
    ${lines.map(([k, v]) => `<div class="hrow" style="align-items:flex-start;flex-wrap:nowrap"><span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join('')}
    <div class="hrow"><button class="btn" id="b-read" style="flex:1;justify-content:center;height:48px;background:#F5B454;border-color:#F5B454;color:#1C1F24;font-weight:700">▶ 읽어 주기</button><button class="btn" data-close style="height:48px">닫기</button></div>
    <div class="hint" style="color:#A9AFB8">사무실에서는 화면만 보이고, ‘읽어 주기’를 누를 때만 소리가 나요.</div>`, (el) => {
    const btn = $('#b-read', el);
    btn.onclick = () => {
      const syn = window.speechSynthesis;
      if (speaking) { syn.cancel(); speaking = false; btn.textContent = '▶ 읽어 주기'; $('#b-st', el).textContent = '화면으로 보기'; return; }
      syn.cancel();
      const voice = syn.getVoices().find((v) => v.lang && v.lang.startsWith('ko'));
      lines.forEach(([, v], i) => { const u = new SpeechSynthesisUtterance(v); u.lang = 'ko-KR'; if (voice) u.voice = voice; if (i === lines.length - 1) u.onend = () => { speaking = false; btn.textContent = '▶ 읽어 주기'; }; syn.speak(u); });
      speaking = true; btn.textContent = '■ 멈추기'; $('#b-st', el).textContent = '읽는 중';
    };
    el.parentElement.addEventListener('click', (e) => { if (e.target === el.parentElement) window.speechSynthesis.cancel(); });
    el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => window.speechSynthesis.cancel()));
  }, 'brief');
}

// ---------------- 메모 ----------------
function memoList() {
  const t = todayD(); const ws = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7));
  const q = S.memoQuery.trim().toLowerCase();
  return S.memos.filter((m) => !m.deleted).filter((m) => {
    const d = parseYmd(m.date);
    const inR = S.memoRange === 'all' || (S.memoRange === 'week' && d >= ws && d < new Date(+ws + 7 * 86400000)) || (S.memoRange === 'next' && d >= new Date(+ws + 7 * 86400000) && d < new Date(+ws + 14 * 86400000)) || (S.memoRange === 'month' && d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear());
    const text = ((m.title || '') + ' ' + (m.locked ? '' : (m.snippet || '') + ' ' + (m.inkText || ''))).toLowerCase();
    return inR && (!q || text.includes(q));
  }).sort((a, b) => b.date.localeCompare(a.date) || (b.updated || 0) - (a.updated || 0));
}
function renderMemo(main) {
  main.innerHTML = `${S.listOpen ? `<aside class="mlist" id="mlist"></aside>` : ''}<section class="editor"><div class="etop" id="etop"></div><div class="tools ${S.penOnly ? 'pen-only' : ''}" id="tools"></div><div class="paper ${S.penOnly ? 'pen-only' : ''}" id="paper"></div></section>`;
  editor = new Editor($('#paper'), {
    penOnly: () => S.penOnly, onChange: () => {}, onSelectImage: () => renderTools(),
    onPenDetected: () => {
      if (localStorage.getItem('penAuto') === 'off') return;
      S.penOnly = true; localStorage.setItem('penOnly', '1'); localStorage.setItem('penAuto', 'off');
      $('#paper').classList.add('pen-only'); renderTools();
      toast('펜이 감지돼서 ‘펜으로만 쓰기’를 켰어요. 손바닥·손가락이 닿아도 필기되지 않고, 손가락으로는 화면을 넘겨요.');
    },
  });
  renderMemoList(); renderTools();
  if (S.pendingNew) { const p = S.pendingNew; S.pendingNew = null; newMemo(p.date, p.title, p.tpl); return; }
  const list = memoList();
  const id = S.memoId && S.memos.find((m) => m.id === S.memoId && !m.deleted) ? S.memoId : list[0] && list[0].id;
  if (id) openMemo(id); else newMemo(ymd(todayD()));
}
function renderMemoList() {
  const el = $('#mlist'); if (!el) { renderTop(); return; }
  const list = memoList();
  const focused = document.activeElement && document.activeElement.id === 'msearch';
  el.innerHTML = `<label class="search">${svg('menu')}<input id="msearch" placeholder="제목·본문·손글씨 검색" value="${esc(S.memoQuery)}" aria-label="메모 검색"></label>
    <div class="ranges">${[['all', '전체'], ['week', '이번 주'], ['next', '다음 주'], ['month', '이번 달']].map(([k, l]) => `<button class="range ${S.memoRange === k ? 'on' : ''}" data-range="${k}">${l}</button>`).join('')}</div>
    <div class="hint">${S.memoQuery ? `‘${esc(S.memoQuery)}’ 검색 결과 ${list.length}개` : `메모 ${list.length}개 · 날짜순`}</div>
    <div class="mitems">${list.map((m) => `<div class="mitem">${S.selectMode ? `<input type="checkbox" data-pick="${m.id}" ${S.picked.has(m.id) ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--danger)" aria-label="선택">` : ''}
      <div class="mcard ${m.id === S.memoId ? 'on' : ''} ${S.picked.has(m.id) ? 'pick' : ''}" data-memo="${m.id}"><div class="grow"><small>${md(parseYmd(m.date))}${m.locked ? ' · 잠김' : ''}</small><b>${esc(m.title || '제목 없는 메모')}</b><span>${esc(m.locked ? '잠긴 메모' : m.snippet || (m.hasInk ? '손글씨 메모' : ''))}</span></div>
      ${S.selectMode ? '' : `<button class="icon del" data-mdel="${m.id}" aria-label="메모 삭제">${svg('trash')}</button>`}</div></div>`).join('') || '<div class="hint">메모가 없어요.</div>'}</div>
    ${undoHtml()}
    <div class="hrow"><button class="btn" id="msel">${S.selectMode ? '취소' : '여러 개 선택'}</button>
    ${S.selectMode ? `<button class="btn solid-danger" id="mdelsel" style="flex:1;justify-content:center" ${S.picked.size ? '' : 'disabled'}>${S.picked.size ? S.picked.size + '개 삭제' : '선택해 주세요'}</button>` : `<button class="btn" id="mnew" style="flex:1;justify-content:center">${svg('plus')}새 메모</button>`}</div>`;
  bindUndo(el);
  const s = $('#msearch', el); s.oninput = () => { S.memoQuery = s.value; renderMemoList(); };
  if (focused) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
  el.querySelectorAll('[data-range]').forEach((b) => (b.onclick = () => { S.memoRange = b.dataset.range; renderMemoList(); }));
  el.querySelectorAll('[data-memo]').forEach((c) => (c.onclick = (e) => {
    if (e.target.closest('[data-mdel]')) return;
    if (S.selectMode) { togglePick(c.dataset.memo); return; }
    openMemo(c.dataset.memo);
  }));
  el.querySelectorAll('[data-pick]').forEach((c) => (c.onchange = () => togglePick(c.dataset.pick)));
  el.querySelectorAll('[data-mdel]').forEach((b) => (b.onclick = () => deleteMemos([b.dataset.mdel])));
  $('#msel', el).onclick = () => { S.selectMode = !S.selectMode; S.picked.clear(); renderMemoList(); };
  const ds = $('#mdelsel', el); if (ds) ds.onclick = () => { deleteMemos([...S.picked]); S.picked.clear(); S.selectMode = false; };
  const nb = $('#mnew', el); if (nb) nb.onclick = () => newMemo(ymd(todayD()));
  renderTop();
}
function togglePick(id) { S.picked.has(id) ? S.picked.delete(id) : S.picked.add(id); renderMemoList(); }
async function deleteMemos(ids) {
  await editor.flush();
  const titles = ids.map((id) => (S.memos.find((m) => m.id === id) || {}).title || '메모');
  ids.forEach((id) => store.trashItem('memos', id));
  setUndo(ids.length === 1 ? `‘${titles[0]}’ 메모를 지웠어요` : `메모 ${ids.length}개를 지웠어요`, () => ids.forEach((id) => store.restoreItem('memos', id)));
  if (ids.includes(S.memoId)) {
    const next = memoList().find((m) => !ids.includes(m.id));
    if (next) openMemo(next.id); else newMemo(ymd(todayD()));
  } else renderMemoList();
}
async function openMemo(id) {
  const meta = S.memos.find((m) => m.id === id); if (!meta) return;
  S.memoId = id;
  const m = { id, title: meta.title || '', date: meta.date, locked: !!meta.locked, inkText: meta.inkText || '' };
  if (m.locked && !S.unlocked.has(id)) {
    await editor.open(null, []);
    $('#paper').innerHTML = `<div class="locked">${svg('lock')}<h3>잠긴 메모예요</h3><button class="btn primary" id="unlock">이 PC에서 열기</button></div>`;
    $('#unlock').onclick = () => { if (confirm('잠긴 메모를 열까요?')) { S.unlocked.add(id); openMemo(id); } };
    renderMemoList(); return;
  }
  const pages = await store.loadPages(id);
  await editor.open(m, pages.length ? pages : [{ bg: 'LINED', h: PAGE_H, bgBlob: null, text: '', strokes: [], images: [] }]);
  renderMemoList(); renderTools();
}
async function newMemo(date, title = '', tpl = null) {
  if (S.view !== 'memo') { S.pendingNew = { date, title, tpl }; S.memoId = null; go('memo'); return; }
  const t = tpl || TEMPLATES[1];
  const m = { id: store.uuid(), title: title || t[2], date, locked: false, inkText: '' };
  S.memoId = m.id;
  await editor.open(m, [{ bg: t[0], h: PAGE_H, bgBlob: null, text: t[3], strokes: [], images: [] }]);
  if (title || t[3]) { editor.dirty.add(0); editor.markDirty(null); }
  renderMemoList(); renderTools();
}
function renderTop() {
  const el = $('#etop'); if (!el || !editor) return;
  const m = editor.meta;
  el.innerHTML = `<button class="icon" id="tlist" aria-label="메모 목록 숨기기/보이기" style="${S.listOpen ? 'color:var(--accent)' : ''}">${svg('menu')}</button>
    ${m ? `<input class="title" id="ttitle" value="${esc(m.title)}" placeholder="제목 없는 메모" aria-label="제목">
    <label class="btn" style="padding:0 10px">${svg('cal')}메모 날짜<input type="date" id="tdate" value="${m.date}" style="border:0;background:transparent;font-size:13px"></label>
    <button class="btn" id="ttpl">${svg('grid')}템플릿</button>
    <button class="icon" id="tlock" aria-label="${m.locked ? '잠금 해제' : '잠그기'}" style="${m.locked ? 'color:var(--prep)' : ''}">${svg('lock')}</button>
    <button class="icon" id="tundo" aria-label="실행 취소">${svg('undo')}</button><button class="icon" id="tredo" aria-label="다시 실행">${svg('redo')}</button>
    <button class="btn" id="tprint">${svg('print')}PDF·인쇄</button>
    <button class="icon del" id="tdel" aria-label="이 메모 삭제">${svg('trash')}</button>` : '<span class="grow"></span>'}`;
  $('#tlist', el).onclick = () => { S.listOpen = !S.listOpen; editor.flush(); const id = S.memoId; renderMemo($('#main')); };
  if (!m) return;
  $('#ttitle', el).oninput = (e) => { m.title = e.target.value; editor.touchMeta(); };
  $('#tdate', el).onchange = (e) => { if (e.target.value) { m.date = e.target.value; editor.touchMeta(); } };
  $('#ttpl', el).onclick = () => modal(`<h3>템플릿으로 새 메모</h3>${TEMPLATES.map((t, i) => `<button class="btn" data-tpl="${i}" style="justify-content:flex-start;height:48px">${t[1]}</button>`).join('')}
    <div class="hrow"><button class="btn" id="addLined">이 메모에 줄 페이지 추가</button><button class="btn" id="addGrid">모눈 페이지 추가</button><span class="spacer"></span><button class="btn" data-close>닫기</button></div>`, (mel, close) => {
    mel.querySelectorAll('[data-tpl]').forEach((b) => (b.onclick = () => { close(); newMemo(m.date, '', TEMPLATES[+b.dataset.tpl]); }));
    $('#addLined', mel).onclick = () => { close(); editor.addPage('LINED'); };
    $('#addGrid', mel).onclick = () => { close(); editor.addPage('GRID'); };
  });
  $('#tlock', el).onclick = () => { m.locked = !m.locked; S.unlocked.add(m.id); editor.touchMeta(); renderTop(); };
  $('#tundo', el).onclick = () => editor.doUndo(); $('#tredo', el).onclick = () => editor.doRedo();
  $('#tprint', el).onclick = () => editor.print();
  $('#tdel', el).onclick = () => deleteMemos([m.id]);
}
function renderTools() {
  const el = $('#tools'); if (!el || !editor) return;
  const sizes = editor.tool === 'hl' ? HL_SIZES : PEN_SIZES;
  el.innerHTML = `<div class="seg"><button class="${!editor.typing ? 'on' : ''}" data-mode="pen">펜 필기</button><button class="${editor.typing ? 'on' : ''}" data-mode="type">타이핑</button></div>
    ${[['pen', '펜', 'pen'], ['hl', '형광펜', 'hl'], ['eraser', '지우개', 'eraser'], ['select', '이미지 이동', 'hand'], ['text', '텍스트', 'text']].map(([k, l, i]) => `<button class="tool ${(k === 'text' ? editor.typing : !editor.typing && editor.tool === k) ? 'on' : ''}" data-tool="${k}">${svg(i)}<span>${l}</span></button>`).join('')}
    <span class="vdiv"></span>${sizes.map((w, i) => `<button class="sz ${editor.sizeIdx === i ? 'on' : ''}" data-size="${i}" aria-label="굵기 ${i + 1}"><span style="display:block;width:${4 + i * 4}px;height:${4 + i * 4}px;border-radius:50%;background:${editor.tool === 'hl' ? css(editor.color) : 'var(--ink)'}"></span></button>`).join('')}
    <span class="vdiv"></span>${PEN_COLORS.map((c) => `<button class="sw ${editor.color === c ? 'on' : ''}" data-color="${c}" aria-label="색"><span style="background:${css(c)}"></span></button>`).join('')}
    <span class="vdiv"></span><label class="hrow" style="font-size:12px;white-space:nowrap;line-height:14px"><input type="checkbox" id="penonly" ${S.penOnly ? 'checked' : ''} style="width:18px;height:18px"><span>펜으로만 쓰기<br><small class="hint">${S.penOnly ? '손은 스크롤만' : '손가락·마우스도 필기'}</small></span></label>
    <span class="vdiv"></span><label class="btn" style="flex-shrink:0">${svg('image')}이미지<input type="file" accept="image/*" id="fimg" hidden></label>
    <label class="btn" style="flex-shrink:0">${svg('pdf')}PDF<input type="file" accept="application/pdf" id="fpdf" hidden></label>
    <button class="btn" id="addpage" style="flex-shrink:0">+ 페이지</button>
    ${editor.selImage ? '<button class="btn danger" id="delimg" style="flex-shrink:0">선택한 이미지 삭제</button>' : ''}`;
  el.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { editor.typing = b.dataset.mode === 'type'; if (!editor.typing && editor.tool === 'select') editor.tool = 'pen'; editor.render(); renderTools(); }));
  el.querySelectorAll('[data-tool]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.tool;
    if (k === 'text') editor.typing = true; else { editor.typing = false; editor.tool = k; if (k === 'hl' && PEN_COLORS.indexOf(editor.color) < 6) editor.color = PEN_COLORS[6]; }
    editor.render(); renderTools();
  }));
  el.querySelectorAll('[data-size]').forEach((b) => (b.onclick = () => { editor.sizeIdx = +b.dataset.size; renderTools(); }));
  el.querySelectorAll('[data-color]').forEach((b) => (b.onclick = () => { editor.color = +b.dataset.color; if (editor.tool === 'eraser' || editor.tool === 'select') editor.tool = 'pen'; if (editor.typing) { editor.typing = false; editor.render(); } renderTools(); }));
  $('#penonly', el).onchange = (e) => { S.penOnly = e.target.checked; localStorage.setItem('penOnly', S.penOnly ? '1' : '0'); localStorage.setItem('penAuto', 'off'); $('#paper').classList.toggle('pen-only', S.penOnly); renderTools(); };
  $('#fimg', el).onchange = async (e) => { const f = e.target.files[0]; if (f && editor.meta) { await editor.addImage(f); renderTools(); } };
  $('#fpdf', el).onchange = async (e) => {
    const f = e.target.files[0]; if (!f || !editor.meta) return;
    const b = $('#addpage', el); try { await editor.addPdf(f, (n, tot) => (b.textContent = `PDF ${n}/${tot}…`)); } catch (err) { alert('PDF를 열지 못했어요.'); }
    renderTools();
  };
  $('#addpage', el).onclick = () => editor.meta && editor.addPage('LINED');
  const di = $('#delimg', el); if (di) di.onclick = () => { editor.deleteSelectedImage(); renderTools(); };
}
window.addEventListener('beforeunload', () => { if (editor) editor.flush(); });

// ---------------- D-day ----------------
function renderDday(main) {
  const t = todayD();
  const list = S.ddays.filter((d) => !d.deleted).sort((a, b) => (b.pinned - a.pinned) || a.date.localeCompare(b.date));
  const lab = (d) => { const n = dayDiff(parseYmd(d.date), t); return n > 0 ? 'D-' + n : n === 0 ? 'D-DAY' : 'D+' + -n; };
  main.innerHTML = `<div class="pagebody"><div class="hrow"><div class="grow"><h1 style="margin:0;font-size:26px">D-day</h1><div class="hint">고정한 D-day는 위젯과 홈 맨 앞에 항상 보여요.</div></div><button class="btn primary" id="dadd">${svg('plus')}D-day 추가</button></div>
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:16px;max-width:760px">${list.map((d) => `<div class="panel hrow" style="${d.pinned ? 'background:var(--nav);color:#fff;border-color:var(--nav)' : ''}">
      <b style="font-size:28px;width:150px;color:${d.pinned ? '#F5B454' : 'var(--accent)'}">${lab(d)}</b><div class="grow"><b>${esc(d.title)}</b><div class="hint" style="${d.pinned ? 'color:#C9CDD3' : ''}">${parseYmd(d.date).getFullYear()}년 ${md(parseYmd(d.date))}</div></div>
      <button class="icon" data-dpin="${d.id}" aria-label="${d.pinned ? '고정 해제' : '고정'}" style="color:${d.pinned ? '#F5B454' : ''}">${svg('flag')}</button><button class="icon" data-dedit="${d.id}" aria-label="수정">${svg('edit')}</button><button class="icon del" data-ddel="${d.id}" aria-label="삭제">${svg('trash')}</button></div>`).join('') || '<div class="hint">아직 D-day가 없어요.</div>'}
    ${undoHtml()}</div></div>`;
  bindUndo(main);
  const ed = (d) => modal(`<h3>${d ? 'D-day 수정' : 'D-day 추가'}</h3><label class="field">이름 (예: 수능)<input id="dd-t" value="${esc(d ? d.title : '')}"></label><label class="field">날짜<input type="date" id="dd-d" value="${d ? d.date : ymd(new Date(+t + 30 * 86400000))}"></label><label class="hrow"><input type="checkbox" id="dd-p" ${d && d.pinned ? 'checked' : ''}> 위젯·홈에 고정</label>
    <div class="hrow"><span class="spacer"></span><button class="btn" data-close>취소</button><button class="btn primary" id="dd-ok">저장</button></div>`, (el, close) => {
    $('#dd-ok', el).onclick = () => { const title = $('#dd-t', el).value.trim(); if (!title) return; store.saveDday({ id: d && d.id, title, date: $('#dd-d', el).value, pinned: $('#dd-p', el).checked }); close(); };
  });
  $('#dadd').onclick = () => ed(null);
  main.querySelectorAll('[data-dedit]').forEach((b) => (b.onclick = () => ed(S.ddays.find((d) => d.id === b.dataset.dedit))));
  main.querySelectorAll('[data-dpin]').forEach((b) => (b.onclick = () => { const d = S.ddays.find((x) => x.id === b.dataset.dpin); store.saveDday({ ...d, pinned: !d.pinned }); }));
  main.querySelectorAll('[data-ddel]').forEach((b) => (b.onclick = () => { const d = S.ddays.find((x) => x.id === b.dataset.ddel); store.trashItem('ddays', d.id); setUndo(`‘${d.title}’ D-day를 지웠어요`, () => store.restoreItem('ddays', d.id)); }));
}

// ---------------- 운세 ----------------
function birthHtml() {
  const st = S.settings;
  return `<div class="panel" style="display:flex;flex-direction:column;gap:8px"><b>운세용 생년월일 <span class="hint" style="font-weight:400">· 내 계정에만 저장</span></b>
    <div class="seg" style="width:max-content"><button class="${!st.birthLunar ? 'on' : ''}" data-lunar="0">양력</button><button class="${st.birthLunar ? 'on' : ''}" data-lunar="1">음력</button></div>
    <div class="setrow"><span class="grow">생년월일</span><input type="date" id="bdate" value="${st.birthDate || ''}" class="btn"></div>
    ${st.birthLunar ? `<label class="setrow"><span class="grow">윤달</span><input type="checkbox" id="bleap" ${st.birthLeap ? 'checked' : ''}></label>` : ''}
    <div class="setrow"><span class="grow">태어난 시간</span><select id="bhour" class="btn"><option value="-1">모름</option>${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${st.birthHour === h ? 'selected' : ''}>${h}시</option>`).join('')}</select></div></div>`;
}
function bindBirth(el) {
  el.querySelectorAll('[data-lunar]').forEach((b) => (b.onclick = () => store.saveSettings({ birthLunar: b.dataset.lunar === '1' })));
  $('#bdate', el).onchange = (e) => store.saveSettings({ birthDate: e.target.value });
  const lp = $('#bleap', el); if (lp) lp.onchange = (e) => store.saveSettings({ birthLeap: e.target.checked });
  $('#bhour', el).onchange = (e) => store.saveSettings({ birthHour: +e.target.value });
}
function renderFortune(main) {
  const r = reading(S.settings);
  const showT = localStorage.getItem('sajuTerms') === '1';
  main.innerHTML = `<div class="pagebody"><div class="two">
    <div style="display:flex;flex-direction:column;gap:14px;flex:1.6"><div><h1 style="margin:0;font-size:26px">오늘의 운세</h1><div class="hint">${md(todayD())} · 사주 기반 · 재미로 보는 운세</div></div>
    ${!r ? `<div class="panel"><b>생년월일을 넣어 주세요</b><p class="hint">오른쪽에 입력하면 사주팔자로 매일의 운세를 쉬운 말로 풀어 드려요.</p></div>` : `<div class="panel" style="display:flex;flex-direction:column;gap:14px;padding:22px 24px">
      <div class="hrow" style="flex-wrap:nowrap"><div class="star" style="width:56px;height:56px">${svg('star')}</div><div><div style="font-size:12px;font-weight:700;color:var(--gold)">${r.zodiac}</div><div style="font-size:18px;line-height:27px">${esc(r.headline)}</div></div></div>
      <div style="font-size:15px;line-height:23px;color:var(--mute2)">${esc(r.advice)}</div>
      <div class="parts">${[['일·공부', r.work], ['사람', r.people], ['건강', r.health], ['돈', r.money]].map(([k, v]) => `<div class="part"><small>${k}</small>${esc(v)}</div>`).join('')}</div>
      <div class="pills"><span class="pill">행운의 색 · ${r.color}</span><span class="pill">행운의 숫자 · ${r.number}</span><span class="pill">좋은 시간 · ${r.goodTime}</span></div>
      <button class="btn" id="terms" style="width:max-content">${showT ? '자세히 접기' : '자세히 보기 (사주 용어)'}</button>
      ${showT ? `<div class="panel" style="display:flex;flex-direction:column;gap:10px"><div class="hint">내 사주팔자${r.saju.hour ? '' : ' (태어난 시간 모름 → 6글자)'}</div>
        <div class="pillars">${[['년주', r.saju.year], ['월주', r.saju.month], ['일주', r.saju.day], ['시주', r.saju.hour]].map(([k, p]) => `<div class="pillar"><small>${k}</small><b>${p ? p.hanja : '—'}</b><small>${p ? p.hangul : '모름'}</small></div>`).join('')}</div>
        <div style="font-size:13px;color:var(--mute2)">${esc(r.termLine)}</div><div class="hint">절기는 근사값으로 계산해요. 재미로 봐 주세요.</div></div>` : ''}</div>`}</div>
    <div style="display:flex;flex-direction:column;gap:14px;max-width:420px">
      <div class="panel brief" style="display:flex;flex-direction:column;gap:10px;border:0"><b style="color:#fff">오늘의 브리핑</b><span style="color:#C9CDD3;font-size:13px">날짜·날씨·일정·할 일·운세를 한 장으로 보여 줘요.</span><button class="btn" id="obrief" style="justify-content:center;height:46px;background:#F5B454;border-color:#F5B454;color:#1C1F24;font-weight:700">브리핑 열기</button></div>
      ${birthHtml()}</div></div></div>`;
  const tb = $('#terms'); if (tb) tb.onclick = () => { localStorage.setItem('sajuTerms', showT ? '0' : '1'); renderMain(); };
  $('#obrief').onclick = briefing;
  bindBirth(main);
}

// ---------------- 설정 ----------------
function renderSettings(main) {
  const hidden = S.settings.hiddenCalendars || [];
  const trash = [...S.memos.filter((m) => m.deleted).map((m) => ['memos', m.id, '메모', m.title || '제목 없는 메모', m.deletedAt]),
    ...S.todos.filter((x) => x.deleted).map((x) => ['todos', x.id, '할 일', x.text, x.deletedAt]),
    ...S.ddays.filter((d) => d.deleted).map((d) => ['ddays', d.id, 'D-day', d.title, d.deletedAt])].sort((a, b) => (b[4] || 0) - (a[4] || 0));
  const left = (at) => Math.max(0, 30 - Math.floor((Date.now() - (at || 0)) / 86400000));
  const theme = localStorage.getItem('theme') || 'auto';
  main.innerHTML = `<div class="pagebody"><div class="two">
    <div style="display:flex;flex-direction:column;gap:14px"><h1 style="margin:0;font-size:24px">구글 캘린더 계정</h1>
      <div class="panel" style="display:flex;flex-direction:column;gap:8px"><b>왼쪽 위 표시 이름</b><span class="hint">메뉴 맨 위 파란 칸에 보이는 글자예요. 한두 글자가 가장 잘 보여요. 앱과 함께 바뀌어요.</span>
        <div class="hrow"><input id="dname" class="btn" style="flex:1" maxlength="4" value="${esc(S.settings.displayName || '준')}" aria-label="표시 이름"><button class="btn primary" id="dname-ok">저장</button></div></div>
      <div class="hint">여러 구글 계정을 연결할 수 있어요. 보안을 위해 1시간마다 ‘다시 연결’을 눌러야 할 수 있어요.</div>
      ${gcal.configured ? `<button class="btn primary" id="gadd" style="width:max-content">${svg('plus')}Google 계정 추가</button>` : '<div class="card">config.js에 GOOGLE_CLIENT_ID를 넣으면 쓸 수 있어요.</div>'}
      ${gcal.accounts().map((a) => `<div class="panel"><div class="hrow"><b class="grow">${esc(a.email)}</b>${gcal.hasToken(a.email) ? '<span class="sync">연결됨</span>' : `<button class="btn" data-recon="${esc(a.email)}">다시 연결</button>`}<button class="btn danger" data-gdel="${esc(a.email)}">연결 해제</button></div>
        ${S.cals.filter((c) => c.account === a.email).map((c) => `<label class="setrow"><span class="dot" style="background:${c.color};width:14px;height:14px"></span><span class="grow">${esc(c.name)}${S.settings.defaultCalendar === c.id ? ' <small class="hint" style="color:var(--accent)">기본 저장</small>' : ''}</span><input type="checkbox" data-show="${esc(c.id)}" ${hidden.includes(c.id) ? '' : 'checked'} style="width:20px;height:20px"></label>`).join('')}</div>`).join('')}
      <div class="panel"><div class="hrow"><b class="grow">${esc(S.user.email)}</b><button class="btn" id="logout">로그아웃</button></div><div class="hint">이 계정으로 앱과 메모·할 일·D-day가 동기화돼요.</div></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:14px;max-width:440px">
      <div class="panel"><b>화면 · 날씨</b>
        <div class="setrow"><span class="grow">다크 모드</span><select id="theme" class="btn">${[['auto', '야간 자동 (19:00–07:00)'], ['light', '항상 밝게'], ['dark', '항상 어둡게']].map(([k, l]) => `<option value="${k}" ${theme === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="setrow"><span class="grow">날씨 지역</span><select id="city" class="btn">${CITIES.map((c) => `<option ${(S.settings.cityName || '광주') === c[0] ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></div></div>
      <div class="panel" style="display:flex;flex-direction:column;gap:6px"><b>휴지통</b><div class="hint">지운 메모·할 일·D-day는 30일 동안 보관돼요. 앱과 같은 휴지통이에요.</div>
        ${trash.map(([col, id, k, title, at]) => `<div class="setrow"><small class="hint" style="width:44px;font-weight:700">${k}</small><span class="grow">${esc(title)}</span><small class="hint">${left(at)}일 남음</small><button class="btn" data-restore="${col}|${id}">복원</button></div>`).join('') || '<div class="hint">휴지통이 비어 있어요.</div>'}
        ${trash.length ? '<button class="btn danger" id="empty" style="width:max-content">휴지통 비우기</button>' : ''}</div>
      ${birthHtml()}
    </div></div></div>`;
  const g = $('#gadd'); if (g) g.onclick = () => gcal.connect().then(loadCalendar).then(() => renderMain()).catch(() => {});
  main.querySelectorAll('[data-recon]').forEach((b) => (b.onclick = () => gcal.connect(b.dataset.recon).then(loadCalendar).then(() => renderMain()).catch(() => {})));
  main.querySelectorAll('[data-gdel]').forEach((b) => (b.onclick = () => { if (confirm('이 계정의 캘린더 연결을 해제할까요?')) { gcal.removeAccount(b.dataset.gdel); loadCalendar().then(() => renderMain()); } }));
  main.querySelectorAll('[data-show]').forEach((c) => (c.onchange = () => {
    const h = new Set(S.settings.hiddenCalendars || []); c.checked ? h.delete(c.dataset.show) : h.add(c.dataset.show);
    store.saveSettings({ hiddenCalendars: [...h] }); S.settings.hiddenCalendars = [...h]; loadCalendar();
  }));
  $('#dname-ok').onclick = () => { const v = $('#dname').value.trim() || '준'; store.saveSettings({ displayName: v }); S.settings.displayName = v; render(); };
  $('#logout').onclick = () => { if (confirm('로그아웃할까요?')) store.signOut(); };
  $('#theme').onchange = (e) => { localStorage.setItem('theme', e.target.value); applyTheme(); };
  $('#city').onchange = (e) => store.saveSettings({ cityName: e.target.value });
  main.querySelectorAll('[data-restore]').forEach((b) => (b.onclick = () => { const [col, id] = b.dataset.restore.split('|'); store.restoreItem(col, id); }));
  const em = $('#empty'); if (em) em.onclick = () => {
    if (!confirm(`${trash.length}개 항목을 완전히 지울까요? 되살릴 수 없어요.`)) return;
    trash.forEach(([col, id]) => (col === 'memos' ? store.purgeMemo(id) : store.purgeItem(col, id)));
  };
  bindBirth(main);
}
