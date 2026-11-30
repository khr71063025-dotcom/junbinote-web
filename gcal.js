// 구글 캘린더 (여러 계정) — Google Identity Services 토큰 + Calendar API v3
import { GOOGLE_CLIENT_ID } from './config.js';

const SCOPE = 'https://www.googleapis.com/auth/calendar';
const API = 'https://www.googleapis.com/calendar/v3';
const LS_ACC = 'gcal_accounts';
const SS_TOK = 'gcal_tokens';

export const configured = !!(GOOGLE_CLIENT_ID && !GOOGLE_CLIENT_ID.startsWith('['));
export function accounts() { try { return JSON.parse(localStorage.getItem(LS_ACC) || '[]'); } catch (e) { return []; } }
function saveAccounts(a) { localStorage.setItem(LS_ACC, JSON.stringify(a)); }
function tokens() { try { return JSON.parse(sessionStorage.getItem(SS_TOK) || '{}'); } catch (e) { return {}; } }
function saveToken(email, token, expiresIn) { const t = tokens(); t[email] = { token, exp: Date.now() + (expiresIn - 60) * 1000 }; sessionStorage.setItem(SS_TOK, JSON.stringify(t)); }
export function hasToken(email) { const t = tokens()[email]; return !!(t && t.exp > Date.now()); }
const tokenOf = (email) => (tokens()[email] || {}).token;

function waitGis() {
  return new Promise((res) => { const tick = () => (window.google && google.accounts && google.accounts.oauth2 ? res() : setTimeout(tick, 100)); tick(); });
}

/** 버튼을 눌렀을 때 호출(팝업). email이 없으면 새 계정 추가 */
export async function connect(email) {
  await waitGis();
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE + ' email',
      hint: email || undefined,
      prompt: email ? '' : 'select_account',
      callback: async (resp) => {
        if (resp.error) { reject(resp); return; }
        try {
          const info = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + resp.access_token } })).json();
          const mail = info.email || email;
          saveToken(mail, resp.access_token, resp.expires_in || 3600);
          const acc = accounts();
          if (!acc.find((a) => a.email === mail)) { acc.push({ email: mail }); saveAccounts(acc); }
          resolve(mail);
        } catch (e) { reject(e); }
      },
    });
    client.requestAccessToken();
  });
}
export function removeAccount(email) {
  saveAccounts(accounts().filter((a) => a.email !== email));
  const t = tokens(); delete t[email]; sessionStorage.setItem(SS_TOK, JSON.stringify(t));
}

async function api(email, path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: { Authorization: 'Bearer ' + tokenOf(email), 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  if (r.status === 401) { const t = tokens(); delete t[email]; sessionStorage.setItem(SS_TOK, JSON.stringify(t)); throw new Error('expired'); }
  if (!r.ok && r.status !== 204) throw new Error('api ' + r.status);
  return r.status === 204 ? null : r.json();
}

/** 모든 연결된 계정의 캘린더 목록 */
export async function calendars() {
  const out = [];
  for (const a of accounts()) {
    if (!hasToken(a.email)) continue;
    try {
      const r = await api(a.email, '/users/me/calendarList?maxResults=250');
      (r.items || []).forEach((c) => out.push({ id: c.id, account: a.email, name: c.summaryOverride || c.summary, color: c.backgroundColor || '#2F6FEB', writable: ['owner', 'writer'].includes(c.accessRole) }));
    } catch (e) {}
  }
  return out;
}

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export { ymd };

/** 기간 안의 일정 (반복은 회차로 펼침) */
export async function events(cals, from, to, hidden = []) {
  const out = [];
  await Promise.all(cals.filter((c) => !hidden.includes(c.id)).map(async (c) => {
    try {
      let pageToken = '';
      do {
        const r = await api(c.account, `/calendars/${encodeURIComponent(c.id)}/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(from.toISOString())}&timeMax=${encodeURIComponent(to.toISOString())}${pageToken ? '&pageToken=' + pageToken : ''}`);
        (r.items || []).forEach((e) => {
          if (e.status === 'cancelled') return;
          const allDay = !!(e.start && e.start.date);
          const s = allDay ? new Date(e.start.date + 'T00:00:00') : new Date(e.start.dateTime);
          const en = allDay ? new Date(e.end.date + 'T00:00:00') : new Date(e.end.dateTime);
          out.push({
            id: e.id, baseId: e.recurringEventId || e.id, recurring: !!e.recurringEventId, calId: c.id, account: c.account, calName: c.name,
            title: e.summary || '(제목 없음)', start: s, end: en, allDay, color: c.color, location: e.location || '', description: e.description || '', writable: c.writable,
          });
        });
        pageToken = r.nextPageToken || '';
      } while (pageToken);
    } catch (e) {}
  }));
  out.sort((a, b) => (a.allDay === b.allDay ? a.start - b.start : a.allDay ? -1 : 1));
  return out;
}

/** 날짜별로 묶기 (여러 날 일정은 매일 표시) */
export function byDay(list) {
  const m = {};
  list.forEach((e) => {
    let d = new Date(e.start.getFullYear(), e.start.getMonth(), e.start.getDate());
    let last = new Date(e.end.getTime() - (e.allDay ? 86400000 : 1));
    if (last < d) last = d;
    for (let i = 0; i < 62 && d <= last; i++) { (m[ymd(d)] = m[ymd(d)] || []).push(e); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); }
  });
  return m;
}

export const prepKey = (e) => `${e.baseId}_${ymd(e.start)}`;

function body(title, date, start, end, desc) {
  const b = { summary: title, description: desc || '' };
  if (!start) { const n = new Date(date + 'T00:00:00'); n.setDate(n.getDate() + 1); b.start = { date }; b.end = { date: ymd(n) }; }
  else {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    let endDate = date; if (end <= start) { const n = new Date(date + 'T00:00:00'); n.setDate(n.getDate() + 1); endDate = ymd(n); }
    b.start = { dateTime: `${date}T${start}:00`, timeZone: tz }; b.end = { dateTime: `${endDate}T${end}:00`, timeZone: tz };
  }
  return b;
}
export async function insert(cal, title, date, start, end, desc) {
  return api(cal.account, `/calendars/${encodeURIComponent(cal.id)}/events`, { method: 'POST', body: JSON.stringify(body(title, date, start, end, desc)) });
}
/** 고치기: 반복 일정은 제목만, 캘린더 이동은 move */
export async function update(e, cal, title, date, start, end) {
  if (!e.recurring && cal && cal.id !== e.calId && cal.account === e.account) {
    await api(e.account, `/calendars/${encodeURIComponent(e.calId)}/events/${encodeURIComponent(e.id)}/move?destination=${encodeURIComponent(cal.id)}`, { method: 'POST' });
    e = { ...e, calId: cal.id };
  } else if (!e.recurring && cal && cal.account !== e.account) {
    const r = await insert(cal, title, date, start, end, e.description);
    await remove(e, false);
    return r;
  }
  const patch = e.recurring ? { summary: title } : body(title, date, start, end, e.description);
  const id = e.recurring ? e.baseId : e.id;
  return api(e.account, `/calendars/${encodeURIComponent(e.calId)}/events/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
}
/** 삭제: onlyThis면 그 회차만, 아니면 반복 전체 */
export async function remove(e, onlyThis = true) {
  const id = e.recurring && !onlyThis ? e.baseId : e.id;
  return api(e.account, `/calendars/${encodeURIComponent(e.calId)}/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
