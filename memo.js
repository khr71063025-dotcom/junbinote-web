// 메모 편집기: 펜·형광펜·지우개·이미지 이동 + 타이핑 + 이미지·PDF 가져오기 (앱과 같은 페이지 형식)
import * as store from './store.js';

export const PAGE_W = 1000, PAGE_H = 1414, LINE_GAP = 52;
export const PEN_COLORS = [0xFF1C1F24, 0xFF1D3FA6, 0xFFC2412D, 0xFF12805C, 0xFF6D4AD8, 0xFFE8731A, 0xFFFFD84D, 0xFF7FE0B2, 0xFFFF9EC7, 0xFF8DD3FF].map((c) => c | 0);
export const PEN_SIZES = [2, 3, 4.5, 7, 10];
export const HL_SIZES = [12, 18, 24, 32, 42];

export const css = (c) => `rgba(${(c >>> 16) & 255},${(c >>> 8) & 255},${c & 255},${((c >>> 24) & 255) / 255})`;
const parseNums = (s) => (s ? String(s).split(',').map(Number) : []);

export const TEMPLATES = [
  ['BLANK', '빈 노트', '', ''], ['LINED', '줄 노트', '', ''], ['GRID', '모눈 노트', '', ''],
  ['LINED', '회의록', '회의록', '일시:\n참석:\n\n[안건]\n\n[논의 내용]\n\n[결정 사항]\n\n[할 일 · 담당 · 기한]\n'],
  ['LINED', '수업 계획', '수업 계획', '학년/반:          차시:\n학습 목표:\n\n[도입]\n\n[전개]\n\n[정리]\n\n[준비물]\n'],
  ['LINED', '상담 기록', '상담 기록', '일시:\n대상:\n\n[상담 내용]\n\n[후속 조치]\n'],
  ['LINED', '주간 준비 체크리스트', '주간 준비', '월 □\n\n화 □\n\n수 □\n\n목 □\n\n금 □\n\n주말 □\n'],
];

export class Editor {
  constructor(host, opts) {
    this.host = host; this.opts = opts; // opts: { onChange(meta), penOnly }
    this.tool = 'pen'; this.typing = false; this.color = PEN_COLORS[1]; this.sizeIdx = 1;
    this.undo = []; this.redo = []; this.dirty = new Set(); this.saveTimer = null;
    this.meta = null; this.pages = []; this.selImage = null;
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(host);
  }

  async open(meta, pages) {
    await this.flush();
    this.meta = meta; this.pages = pages; this.undo = []; this.redo = []; this.dirty = new Set(); this.selImage = null;
    this.render();
  }

  width() { return Math.min(this.host.clientWidth - 48, 1100); }
  strokeWidth() { return (this.tool === 'hl' ? HL_SIZES : PEN_SIZES)[this.sizeIdx]; }

  markDirty(i) {
    if (i != null) this.dirty.add(i);
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 1200);
    this.opts.onChange && this.opts.onChange(this.meta);
  }
  async flush() {
    clearTimeout(this.saveTimer);
    if (!this.meta || this.dirty.size === 0 && !this.metaDirty) return;
    const empty = !this.meta.title && this.pages.every((p) => !p.strokes.length && !p.text && !p.images.length && p.bg !== 'IMAGE');
    if (empty) return;
    const d = this.dirty; this.dirty = new Set(); this.metaDirty = false;
    try { await store.saveMemo(this.meta, this.pages, d.size ? d : new Set([-1])); } catch (e) { console.error(e); this.dirty = new Set([...d, ...this.dirty]); }
  }
  touchMeta() { this.metaDirty = true; this.markDirty(null); }

  render() {
    this.host.innerHTML = '';
    if (!this.meta) return;
    const w = this.width();
    this.pages.forEach((p, i) => this.host.appendChild(this.pageEl(p, i, w)));
  }
  layout() {
    const w = this.width();
    if (Math.abs((this.lastW || 0) - w) > 4) { this.lastW = w; this.render(); }
  }

  pageEl(p, i, w) {
    const s = w / PAGE_W, h = p.h * s, dpr = window.devicePixelRatio || 1;
    const wrap = document.createElement('div');
    wrap.className = 'page-wrap';
    const page = document.createElement('div');
    page.className = 'page'; page.style.width = w + 'px'; page.style.height = h + 'px';
    // 배경
    const bg = document.createElement('canvas');
    bg.width = w * dpr; bg.height = h * dpr; bg.className = 'layer';
    const bx = bg.getContext('2d'); bx.scale(dpr * s, dpr * s);
    bx.fillStyle = '#fff'; bx.fillRect(0, 0, PAGE_W, p.h); bx.strokeStyle = '#E4EAF3'; bx.lineWidth = 1.5;
    if (p.bg === 'LINED') for (let y = 120; y < p.h; y += LINE_GAP) { bx.beginPath(); bx.moveTo(0, y); bx.lineTo(PAGE_W, y); bx.stroke(); }
    if (p.bg === 'GRID') { for (let y = 0; y < p.h; y += 40) { bx.beginPath(); bx.moveTo(0, y); bx.lineTo(PAGE_W, y); bx.stroke(); } for (let x = 0; x < PAGE_W; x += 40) { bx.beginPath(); bx.moveTo(x, 0); bx.lineTo(x, p.h); bx.stroke(); } }
    page.appendChild(bg);
    if (p.bg === 'IMAGE' && p.bgBlob) {
      const img = document.createElement('img'); img.className = 'layer'; img.style.width = '100%'; img.style.height = '100%';
      store.blobUrl(p.bgBlob).then((u) => { if (u) img.src = u; });
      page.appendChild(img);
    }
    // 가져온 이미지
    (p.images || []).forEach((im) => {
      const [id, x, y, iw, ih] = im;
      const img = document.createElement('img'); img.className = 'pimg' + (this.selImage === im ? ' sel' : '');
      Object.assign(img.style, { left: x * s + 'px', top: y * s + 'px', width: iw * s + 'px', height: ih * s + 'px' });
      store.blobUrl(id).then((u) => { if (u) img.src = u; });
      img.draggable = false;
      page.appendChild(img);
    });
    // 타이핑
    const ta = document.createElement('textarea');
    ta.className = 'ptext'; ta.value = p.text || ''; ta.spellcheck = false; ta.setAttribute('aria-label', `${i + 1}쪽 글자`);
    Object.assign(ta.style, { fontSize: 30 * s + 'px', lineHeight: LINE_GAP * s + 'px', padding: `${(120 - LINE_GAP + 10) * s}px ${60 * s}px 0` });
    ta.readOnly = !this.typing; ta.style.pointerEvents = this.typing ? 'auto' : 'none';
    ta.addEventListener('input', () => { p.text = ta.value; this.markDirty(i); });
    page.appendChild(ta);
    // 필기
    const ink = document.createElement('canvas');
    ink.width = w * dpr; ink.height = h * dpr; ink.className = 'layer ink';
    ink.style.pointerEvents = this.typing ? 'none' : 'auto';
    page.appendChild(ink);
    const ctx = ink.getContext('2d');
    const redraw = (cur) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ink.width, ink.height); ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
      p.strokes.forEach((st) => drawStroke(ctx, st));
      if (cur) drawStroke(ctx, cur);
    };
    redraw();
    this.attachInput(ink, p, i, s, redraw, page);
    wrap.appendChild(page);
    const no = document.createElement('div'); no.className = 'pageno'; no.textContent = `${i + 1} / ${this.pages.length}`;
    wrap.appendChild(no);
    return wrap;
  }

  attachInput(ink, p, i, s, redraw, pageEl) {
    let cur = null, erasedNow = null, drag = null, t0 = 0;
    const pos = (ev) => { const r = ink.getBoundingClientRect(); return [(ev.clientX - r.left) / s, (ev.clientY - r.top) / s]; };
    ink.addEventListener('pointerdown', (ev) => {
      // 터치 노트북에서 펜을 처음 쓰면 '펜으로만 쓰기'를 자동으로 켬(손바닥 무시)
      if (ev.pointerType === 'pen' && !this.opts.penOnly() && this.opts.onPenDetected) this.opts.onPenDetected();
      if (this.opts.penOnly() && ev.pointerType === 'touch') return; // 손가락·손바닥은 스크롤
      ev.preventDefault(); try { ink.setPointerCapture(ev.pointerId); } catch (e) {}
      const [x, y] = pos(ev);
      const eraserBtn = ev.pointerType === 'pen' && (ev.button === 5 || (ev.buttons & 32));
      if (this.tool === 'select') {
        const hit = [...(p.images || [])].reverse().find((im) => x >= im[1] && x <= im[1] + im[3] && y >= im[2] && y <= im[2] + im[4]);
        this.selImage = hit || null;
        pageEl.querySelectorAll('.pimg').forEach((el, k) => el.classList.toggle('sel', p.images[k] === this.selImage));
        this.opts.onSelectImage && this.opts.onSelectImage(this.selImage);
        if (hit) drag = { im: hit, x, y, resize: x > hit[1] + hit[3] - 60 && y > hit[2] + hit[4] - 60, ratio: hit[4] / hit[3] };
        return;
      }
      if (this.tool === 'eraser' || eraserBtn) { erasedNow = []; this.eraseAt(p, x, y, erasedNow); redraw(); return; }
      t0 = ev.timeStamp;
      cur = { t: this.tool === 'hl' ? 1 : 0, c: this.color, w: this.strokeWidth(), a: -1, pts: [x, y], tms: [0] };
    });
    ink.addEventListener('pointermove', (ev) => {
      if (drag) {
        const [x, y] = pos(ev); const dx = x - drag.x, dy = y - drag.y; drag.x = x; drag.y = y;
        if (drag.resize) { drag.im[3] = Math.max(80, Math.min(PAGE_W, drag.im[3] + dx)); drag.im[4] = drag.im[3] * drag.ratio; }
        else { drag.im[1] += dx; drag.im[2] += dy; }
        const k = p.images.indexOf(drag.im); const el = pageEl.querySelectorAll('.pimg')[k];
        if (el) Object.assign(el.style, { left: drag.im[1] * s + 'px', top: drag.im[2] * s + 'px', width: drag.im[3] * s + 'px', height: drag.im[4] * s + 'px' });
        return;
      }
      if (erasedNow) { const [x, y] = pos(ev); this.eraseAt(p, x, y, erasedNow); redraw(); return; }
      if (!cur) return;
      let evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : []; if (!evs || !evs.length) evs = [ev];
      evs.forEach((e) => { const [x, y] = pos(e); const lx = cur.pts[cur.pts.length - 2], ly = cur.pts[cur.pts.length - 1]; if (Math.hypot(x - lx, y - ly) > 0.8) { cur.pts.push(x, y); cur.tms.push(Math.round(e.timeStamp - t0)); } });
      redraw(cur);
    });
    const end = () => {
      if (drag) { drag = null; this.markDirty(i); return; }
      if (erasedNow) { if (erasedNow.length) { this.undo.push({ type: 'erase', i, list: erasedNow }); this.redo = []; this.markDirty(i); } erasedNow = null; return; }
      if (!cur) return;
      const st = { t: cur.t, c: cur.c, w: cur.w, a: -1, p: cur.pts.map((v) => Math.round(v * 10) / 10).join(','), ts: cur.tms.join(',') };
      p.strokes.push(st); this.undo.push({ type: 'add', i, st }); this.redo = [];
      cur = null; redraw(); this.markDirty(i);
    };
    ink.addEventListener('pointerup', end); ink.addEventListener('pointercancel', end);
  }

  eraseAt(p, x, y, out) {
    const keep = [];
    p.strokes.forEach((st) => { if (minDist(st, x, y) < 18 + st.w / 2) out.push(st); else keep.push(st); });
    p.strokes = keep;
  }

  doUndo() {
    const a = this.undo.pop(); if (!a) return;
    const p = this.pages[a.i];
    if (a.type === 'add') p.strokes = p.strokes.filter((s) => s !== a.st);
    if (a.type === 'erase') p.strokes.push(...a.list);
    if (a.type === 'image') p.images = p.images.filter((m) => m !== a.im);
    this.redo.push(a); this.markDirty(a.i); this.render();
  }
  doRedo() {
    const a = this.redo.pop(); if (!a) return;
    const p = this.pages[a.i];
    if (a.type === 'add') p.strokes.push(a.st);
    if (a.type === 'erase') p.strokes = p.strokes.filter((s) => !a.list.includes(s));
    if (a.type === 'image') p.images.push(a.im);
    this.undo.push(a); this.markDirty(a.i); this.render();
  }

  visiblePage() {
    const els = [...this.host.querySelectorAll('.page')];
    const top = this.host.getBoundingClientRect().top;
    let best = 0;
    els.forEach((el, k) => { if (el.getBoundingClientRect().top - top < this.host.clientHeight / 2) best = k; });
    return best;
  }

  addPage(bg = 'LINED') { this.pages.push({ bg, h: PAGE_H, bgBlob: null, text: '', strokes: [], images: [] }); this.markDirty(this.pages.length - 1); this.render(); }

  async addImage(file) {
    const bmp = await createImageBitmap(file);
    const sc = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
    const id = await store.putBlob(new Uint8Array(await blob.arrayBuffer()), 'image/jpeg');
    const i = this.visiblePage(); const w = 600, h = w * cv.height / cv.width;
    const im = [id, (PAGE_W - w) / 2, 160, w, h];
    this.pages[i].images = this.pages[i].images || []; this.pages[i].images.push(im);
    this.undo.push({ type: 'image', i, im }); this.tool = 'select'; this.typing = false;
    this.markDirty(i); this.render();
  }

  async addPdf(file, onProgress) {
    if (!window.pdfjsLib) {
      await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const onlyEmpty = this.pages.length === 1 && !this.pages[0].strokes.length && !this.pages[0].text && !this.pages[0].images.length && this.pages[0].bg !== 'IMAGE';
    if (onlyEmpty) this.pages = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 60); n++) {
      onProgress && onProgress(n, pdf.numPages);
      const pg = await pdf.getPage(n);
      const vp0 = pg.getViewport({ scale: 1 }); const vp = pg.getViewport({ scale: 1200 / vp0.width });
      const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      await pg.render({ canvasContext: cx, viewport: vp }).promise;
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      const id = await store.putBlob(new Uint8Array(await blob.arrayBuffer()), 'image/png');
      this.pages.push({ bg: 'IMAGE', h: PAGE_W * cv.height / cv.width, bgBlob: id, text: '', strokes: [], images: [] });
      this.dirty.add(this.pages.length - 1);
    }
    if (!this.meta.title) this.meta.title = 'PDF 메모';
    for (let k = 0; k < this.pages.length; k++) this.dirty.add(k);
    this.markDirty(null); this.render();
  }

  deleteSelectedImage() {
    if (!this.selImage) return;
    this.pages.forEach((p, i) => { const before = p.images.length; p.images = p.images.filter((m) => m !== this.selImage); if (p.images.length !== before) this.markDirty(i); });
    this.selImage = null; this.render();
  }

  /** 인쇄(→ PDF로 저장) */
  async print() {
    const imgs = [];
    for (const p of this.pages) imgs.push(await renderPagePng(p));
    const w = window.open('', '_blank');
    w.document.write(`<title>${(this.meta.title || '메모').replace(/</g, '')}</title><style>body{margin:0}img{width:100%;page-break-after:always;display:block}</style>` + imgs.map((u) => `<img src="${u}">`).join(''));
    w.document.close(); setTimeout(() => w.print(), 600);
  }
}

export function drawStroke(ctx, st) {
  const pts = st.pts || parseNums(st.p);
  if (pts.length < 2) return;
  const hl = st.t === 1;
  ctx.save();
  ctx.globalAlpha = hl ? 0.35 : 1;
  ctx.strokeStyle = css(st.c); ctx.lineWidth = st.w; ctx.lineCap = hl ? 'square' : 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  if (pts.length === 2) ctx.lineTo(pts[0] + 0.1, pts[1] + 0.1);
  for (let i = 2; i < pts.length - 2; i += 2) { ctx.quadraticCurveTo(pts[i], pts[i + 1], (pts[i] + pts[i + 2]) / 2, (pts[i + 1] + pts[i + 3]) / 2); }
  if (pts.length > 2) ctx.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
  ctx.stroke(); ctx.restore();
}

function minDist(st, x, y) {
  const pts = st.pts || (st._pts = st._pts || parseNums(st.p));
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i += 2) { const d = (pts[i] - x) ** 2 + (pts[i + 1] - y) ** 2; if (d < best) best = d; }
  return Math.sqrt(best);
}

async function loadImg(url) { return new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = url; }); }

export async function renderPagePng(p) {
  const s = 1.4, cv = document.createElement('canvas');
  cv.width = PAGE_W * s; cv.height = p.h * s;
  const c = cv.getContext('2d'); c.scale(s, s); c.fillStyle = '#fff'; c.fillRect(0, 0, PAGE_W, p.h);
  c.strokeStyle = '#E4EAF3'; c.lineWidth = 1.5;
  if (p.bg === 'LINED') for (let y = 120; y < p.h; y += LINE_GAP) { c.beginPath(); c.moveTo(0, y); c.lineTo(PAGE_W, y); c.stroke(); }
  if (p.bg === 'IMAGE' && p.bgBlob) { const im = await loadImg(await store.blobUrl(p.bgBlob)); if (im) c.drawImage(im, 0, 0, PAGE_W, p.h); }
  for (const m of p.images || []) { const im = await loadImg(await store.blobUrl(m[0])); if (im) c.drawImage(im, m[1], m[2], m[3], m[4]); }
  if (p.text) { c.fillStyle = '#1C1F24'; c.font = '30px "Noto Sans KR", sans-serif'; p.text.split('\n').forEach((ln, k) => c.fillText(ln, 60, 120 - 14 + k * LINE_GAP)); }
  p.strokes.forEach((st) => drawStroke(c, st));
  return cv.toDataURL('image/png');
}
