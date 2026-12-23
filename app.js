/* Spotter © 2026 Manuel. Sva prava pridržana (vidi LICENSE). Kopiranje i korištenje bez dopuštenja nije dozvoljeno. */
{
/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pdate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : null; };
const fmt = n => n == null ? '–' : (Math.round(n * 10) / 10).toString().replace('.', ',');
const fmtT = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + pad(s % 60); };
const DAYS = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
const MON = ['sij', 'velj', 'ožu', 'tra', 'svi', 'lip', 'srp', 'kol', 'ruj', 'lis', 'stu', 'pro'];
const MUS = {chest:'Prsa',frontDelt:'Prednje rame',sideDelt:'Bočno rame',rearDelt:'Stražnje rame',biceps:'Biceps',triceps:'Triceps',forearms:'Podlaktice',traps:'Trapez',lats:'Latovi',midBack:'Sredina leđa',lowerBack:'Donja leđa',abs:'Trbuh',obliques:'Kosi trbušni',quads:'Kvadricepsi',hamstrings:'Stražnja loža',glutes:'Gluteus',calves:'Listovi'};
const EQ = {bb:'Šipka',db:'Bučice',cable:'Sajla',machine:'Sprava',bw:'Vlastita težina',time:'Na vrijeme',cardio:'Kardio'};
const COLORS = ['#38d0c4', '#ff7a3d', '#5b9dff', '#a78bfa', '#b8f03a', '#ff6fae', '#ffd23f', '#ff6262'];
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

/* ---------- storage (s redom čekanja kad nema signala) ---------- */
const queues = {};
const isNetErr = e => !navigator.onLine || !e || !e.code || /fetch|network|load failed|timeout/i.test(e.message || '');
const Outbox = {
  k: () => 'tl_outbox_' + (Cloud.user ? Cloud.user.id : ''),
  all() { return ls.get(this.k(), {}) || {}; },
  count() { return Object.keys(this.all()).length; },
  add(col, id, data) { const a = this.all(); a[col + '/' + id] = {col, id, data, t: Date.now()}; ls.set(this.k(), a); this.ui(); },
  drop(key) { const a = this.all(); delete a[key]; ls.set(this.k(), a); },
  ui() { const n = this.count(), el = document.getElementById('obx'); if (el) { el.style.display = n ? '' : 'none'; el.textContent = '⟳ ' + n; } },
  busy: false,
  async flush() {
    if (this.busy || !navigator.onLine) return; const a = this.all(); const keys = Object.keys(a).sort((x, y) => a[x].t - a[y].t); if (!keys.length) return;
    this.busy = true; let sent = 0, failed = 0;
    for (const key of keys) {
      const it = a[key];
      try { if (it.data === null) await Cloud.del(it.col, it.id); else await Cloud.put(it.col, it.id, it.data); this.drop(key); sent++; }
      catch (e) { if (isNetErr(e)) break; this.drop(key); failed++; }
    }
    this.busy = false; this.ui();
    if (sent && !this.count()) toast('Sve je poslano ✓');
    if (failed) toast('Neke promjene nije bilo moguće spremiti (' + failed + ')');
  }
};
const snapSave = (() => { let t; return () => { clearTimeout(t); t = setTimeout(() => { if (!Cloud.user || S.offline) return; try { ls.set('tl_snap_' + Cloud.user.id, {profiles: S.profiles, routines: S.routines, custom: S.custom, workouts: S.workouts, bw: S.bw, basics: S.basics, partnerBasics: S.partnerBasics, drafts: S.drafts, owners: Cloud.owners, partner: Cloud.partner, t: Date.now()}); } catch (e) {} }, 1000); }; })();
const Store = {
  list: col => Cloud.list(col),
  put(col, id, data) {
    const key = col + '/' + id;
    const run = async () => {
      if (S.offline || !navigator.onLine) { Outbox.add(col, id, data); snapSave(); return; }
      try { await Cloud.put(col, id, data); const a = Outbox.all(); if (a[key]) Outbox.drop(key); snapSave(); }
      catch (e) { if (isNetErr(e)) { Outbox.add(col, id, data); snapSave(); toast('Nema signala: spremljeno na mobitelu, poslat će se samo'); } else { toast(e && e.code === '42501' ? 'Spremanje nije uspjelo: nemaš dozvolu za ovo.' : 'Spremanje nije uspjelo.'); throw e; } }
    };
    queues[key] = (queues[key] || Promise.resolve()).then(run, run);
    return queues[key];
  },
  del(col, id) {
    const key = col + '/' + id;
    const run = async () => {
      if (S.offline || !navigator.onLine) { Outbox.add(col, id, null); snapSave(); return; }
      if (col === 'workouts' || col === 'bw') setTimeout(() => badgeRevoke().catch(() => {}), 400);
      try { await Cloud.del(col, id); snapSave(); } catch (e) { if (isNetErr(e)) { Outbox.add(col, id, null); snapSave(); } else throw e; }
    };
    queues[key] = (queues[key] || Promise.resolve()).then(run, run);
    return queues[key];
  }
};
window.addEventListener('online', () => { if (S.offline) location.reload(); else Outbox.flush(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Outbox.flush(); });
setInterval(() => { if (Outbox.count()) Outbox.flush(); }, 30000);
const local = false;

/* ---------- state ---------- */
const S = {isAdmin: false, basics: null, me: null, profiles: [], routines: [], custom: [], workouts: [], bw: [], drafts: {}, progMode: 'mine', repMonth: 0, pid: null, tab: 'train', active: null, bodyMode: 'vol', progQ: '', progAll: false};
let EX = {};
/* nazivi vježbi: 'hr' samo hrvatski, 'hren' hrvatski + engleski ispod (zadano), 'en' samo engleski */
const exLang = () => LANG.cur() === 'en' ? 'en' : ls.get('tl_exlang', 'hren');
const langEx = (e, L) => L === 'hr' ? Object.assign({}, e, {en: '', _en: e.en}) : L === 'en' && e.en ? Object.assign({}, e, {n: e.en, en: '', _hr: e.n, _en: e.en}) : e;
const rebuildEx = () => { EX = {}; const L = exLang(); LIB.forEach(e => EX[e.id] = langEx(e, L)); S.custom.forEach(e => EX[e.id] = e); };
const exName = id => EX[id] ? EX[id].n : 'Obrisana vježba';
const prof = (pid = S.pid) => S.profiles.find(p => p.id === pid);
const myW = (pid = S.pid) => S.workouts.filter(w => w.profile === pid).sort((a, b) => (b.start || 0) - (a.start || 0));
const myR = () => { const t = dstr(new Date()); return S.routines.filter(r => !r.until || r.until >= t).sort((a, b) => (b.until ? 1 : 0) - (a.until ? 1 : 0) || (b.locked ? 1 : 0) - (a.locked ? 1 : 0) || (a.order || 0) - (b.order || 0)); };
const canEditR = r => !!r && Cloud.isMine('routines', r.id, r);
const imgOf = id => EX[id] && EX[id].img ? 'img/' + id + '_' : null;
const isTime = id => EX[id] && EX[id].eq === 'time';
/* vježbe na vrijeme s utegom (npr. nošenje kofera): kile se spremaju u s.kg, pa ne ulaze u volumen kao kile × sekunde */
const isTW = id => !!(EX[id] && EX[id].tw);
const tTxt = s => (s.r || 0) + ' s' + (num(s.kg) > 0 ? ' · ' + fmt(num(s.kg)) + ' kg' : '');
const lastKg = (ex, pid) => { const h = (S.workouts || []).filter(w => w.profile === (pid || S.pid)).sort((a, b) => b.start - a.start); for (const w of h) for (const e of w.entries || []) if (e.ex === ex) { const s = (e.sets || []).find(x => num(x.kg) > 0); if (s) return num(s.kg); } return ''; };
const inc = (id, pid) => { const q = EX[id] ? EX[id].eq : 'bb'; if (q === 'bw' || q === 'time') return 0; const pp = prof(pid || S.pid) || {}; const sm = pp.smallStep; { const xs = (pp.exStep || {})[id]; if (xs > 0 && unitOf(id, pid) === 'kg') return xs; } if ((q === 'cable' || q === 'machine') && unitOf(id, pid) === 'kg') { const g = (pp.gyms || []).find(x => x.id === pp.gym); if (g && g.cable) return g.cable; } if (unitOf(id, pid) === 'lb') return (sm ? 2.5 : 5) * LB; return q === 'db' ? (sm ? 1 : 2) : (sm ? 1.25 : 2.5); };
const LB = 0.45359237;
const unitOf = (ex, pid) => { const p = prof(pid || S.pid) || {}; const o = (p.exUnit || {})[ex]; if (o) return o; if (EX[ex] && EX[ex].eq === 'db') { const g = (p.gyms || []).find(x => x.id === p.gym); if (g && (g.db || []).length) return g.dbUnit; } return p.unit === 'lb' ? 'lb' : p.dbLb && EX[ex] && EX[ex].eq === 'db' ? 'lb' : 'kg'; };
const SU = pid => ((prof(pid || S.pid) || {}).statU === 'lb' ? 'lb' : 'kg');
const sv = (kg, pid) => SU(pid) === 'lb' ? kg / LB : kg;
const sk = (kg, pid) => fmt(sv(kg, pid)) + ' ' + SU(pid);
const skR = (kg, pid) => Math.round(sv(kg, pid)).toLocaleString('hr-HR') + ' ' + SU(pid);
const toU = (ex, kg, pid) => kg === '' || kg == null ? '' : unitOf(ex, pid) === 'lb' ? Math.round(kg / LB * 10) / 10 : kg;
const fromU = (ex, v, pid) => v === '' || v == null ? v : unitOf(ex, pid) === 'lb' ? v * LB : v;
const wt = (ex, kg, pid) => fmt(toU(ex, kg, pid)) + ' ' + unitOf(ex, pid);
const wx = (ex, kg, pid) => fmt(toU(ex, kg, pid));
const e1 = (w, r) => !w || !r ? 0 : w * (1 + Math.min(r, 15) / 30);
const working = s => s.t !== 'w';
/* iOS/Android aplikacija (Capacitor): lokalne obavijesti za kraj odmora; na webu ne radi ništa */
const Native = {
  on: () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),
  ln: () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications,
  _end: 0, _ok: null,
  async perm() { const L = this.ln(); if (!L) return false; if (this._ok != null) return this._ok; try { let p = await L.checkPermissions(); if (p.display === 'prompt' || p.display === 'prompt-with-rationale') p = await L.requestPermissions(); this._ok = p.display === 'granted'; } catch (e) { this._ok = false; } return this._ok; },
  async restSync(T) { if (!this.on()) return; const L = this.ln(); if (!L) return; const end = T ? T.end : 0;
    if (Math.abs(end - this._end) < 600) return; this._end = end;
    try { await L.cancel({notifications: [{id: 7001}]}); } catch (e) {}
    if (!T || end - Date.now() < 3000 || !(await this.perm())) return;
    try { await L.schedule({notifications: [{id: 7001, title: 'Odmor je gotov 💪', body: (T.label ? T.label + ' · ' : '') + 'vrijeme je za sljedeću seriju', schedule: {at: new Date(end), allowWhileIdle: true}, sound: null}]}); } catch (e) { ErrLog.soft(e, 'native_rest'); } }
};
/* vježbe s vlastitom težinom: koliki dio tijela stvarno dižeš (okvirno, prema mjerenjima sile) + dodatni uteg − pomoć trake ili sprave */
const BW_FR = {pullup: .95, band_pu: .95, assist_pu: .95, dips: .9, chair_dip: .6, pushup: .65, pushup_close: .65, pushup_slow: .65, smith_pushup: .5, pike: .7, inv_row: .55, bw_squat: .7, bw_split_squat: .8, bw_lunge: .7, bw_rev_lunge: .7, side_lunge: .7};
const BAND = [['Bez trake', 0], ['Lagana', 10], ['Srednja', 20], ['Jaka', 30]];
function bwAt(t, pid) { pid = pid || S.pid; const L = (S.bw || []).filter(b => b.profile === pid && num(b.kg) > 0).sort((a, b) => a.t - b.t); if (L.length) { let k = L[0]; for (const b of L) if (b.t <= t) k = b; return num(k.kg); } const p = prof(pid) || {}; return num(p.kcalKg) || 0; }
function setKg(ex, s, t, pid) { const w = num(s.w) || 0, f = BW_FR[ex]; if (!f) return w; const b = bwAt(t || Date.now(), pid); if (!b) return w; let a = 0; if (ex === 'band_pu') a = (BAND[s.band == null ? 2 : s.band] || BAND[2])[1]; else if (ex === 'assist_pu') { if (!(num(s.as) > 0)) return w; a = num(s.as); } return Math.max(0, f * b + w - a); }
const e1s = (ex, s, t, pid) => e1(setKg(ex, s, t, pid), s.r);
/* zadnja traka / pomoć: iz ranije serije u ovom treningu, inače iz zadnjeg treninga */
function lastAid(ex, key, ss, j, pid) { if (ss) for (let q = j - 1; q >= 0; q--) if (ss[q][key] != null && ss[q][key] !== '') return num(ss[q][key]); for (const {e} of histFor(ex, S.active && S.active.id, false, pid)) { const s = (e.sets || []).slice().reverse().find(x => x[key] != null && x[key] !== ''); if (s) return num(s[key]); } return key === 'band' ? 2 : null; }
function bestEff(ex, excludeId, pid) { let b = 0; histFor(ex, excludeId, false, pid).forEach(({w, e}) => e.sets.filter(working).forEach(s => { b = Math.max(b, e1s(ex, s, w.start, pid)); })); return b; }
const AIDX = id => id === 'band_pu' || id === 'assist_pu';
const aidTxt = (ex, s) => ex === 'band_pu' ? (BAND[s.band == null ? 2 : s.band] || BAND[2])[0].toLowerCase() + (s.band === 0 ? '' : ' traka') : num(s.as) > 0 ? 'pomoć ' + fmt(num(s.as)) + ' kg' : '';
const RPE_L = {1: 'Lako', 2: 'Taman', 3: 'Teško'};

const LOGO = '<svg class="logo" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="23" fill="#1d1a17"/><g transform="rotate(-35 50 50)" fill="#38d0c4"><rect x="28" y="46" width="44" height="8" rx="4"/><rect x="18" y="33" width="11" height="34" rx="4"/><rect x="71" y="33" width="11" height="34" rx="4"/><rect x="11" y="39" width="7" height="22" rx="3"/><rect x="82" y="39" width="7" height="22" rx="3"/></g></svg>';
window.LOGO_SVG = LOGO;
window.__spotterBusy = strict => !!(S.active && S.active.open) || !!document.querySelector('input:focus, textarea:focus') || (strict && !!document.querySelector('#mod .sheet'));
window.__spotterSave = () => { try { if (S.active) saveDraft(); snapSave(); } catch (e) {} };
/* ---------- toast / modal ---------- */
let tt;
/* obavijest s tipkom Poništi (5 s) nakon brisanja */
function undoToast(msg, fn) { const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span> <button class="tundo">Poništi</button>`; t.className = 'toast on'; clearTimeout(tt); let done = false; t.querySelector('.tundo').onclick = async () => { if (done) return; done = true; t.className = 'toast'; try { await fn(); toast('Vraćeno'); } catch (e) { toast('Vraćanje nije uspjelo'); } }; tt = setTimeout(() => t.className = 'toast', 5000); }
function toast(msg, pr, bot) { const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (pr ? ' pr' : '') + (bot ? ' bot' : ''); clearTimeout(tt); tt = setTimeout(() => t.className = 'toast' + (bot ? ' bot' : ''), pr ? 3500 : 2200); }
/* pamti položaj (i otvorene <details>) svakog prozora, pa „Natrag” vraća tamo gdje si bio, a ne na vrh */
const MSTATE = {};
function modal(title, html, onMount) {
  const prev = document.querySelector('#mod .sheet'), pt = prev && prev.getAttribute('aria-label');
  if (prev) MSTATE[pt] = {top: prev.scrollTop, open: [...prev.querySelectorAll('details')].map(d => d.open)};
  const st = MSTATE[title], keep = st ? st.top : 0;
  $('#mod').innerHTML = `<div class="modal" id="mbg"><div class="sheet" role="dialog" aria-label="${esc(title)}"><div class="hd"><h3>${esc(title)}</h3><button class="x" id="mx" aria-label="Zatvori">×</button></div><div id="mb">${html}</div></div></div>`;
  $('#mx').onclick = closeModal;
  $('#mbg').onclick = e => { if (e.target.id === 'mbg') closeModal(); };
  if (onMount) onMount($('#mb'));
  { const bb = [...document.querySelectorAll('#mb button')].find(x => /^Natrag/.test(x.textContent.trim())); if (bb) { const t = document.createElement('button'); t.className = 'x bk'; t.setAttribute('aria-label', bb.textContent.trim()); t.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'; t.onclick = () => bb.click(); $('#mx').before(t); } }
  if (st) { const sh = document.querySelector('#mod .sheet'); if (sh) { const ds = sh.querySelectorAll('details'); if (st.open.length === ds.length) ds.forEach((d, i) => { if (st.open[i]) d.open = true; }); if (keep) sh.scrollTop = keep; } }
}
function closeModal() { $('#mod').innerHTML = ''; for (const k in MSTATE) delete MSTATE[k]; }
/* kad mobitel ne da kopirati: poveznica u našem prozoru (umjesto sistemskog) */
function copyBox(url, txt) { modal('Kopiraj poveznicu', `<p class="sm mut" style="margin-top:-4px">Dodirni polje, označi sve i kopiraj, pa zalijepi u poruku.</p><textarea class="in" id="cpb" rows="3" readonly style="font-size:15px">${esc(txt || url)}</textarea><button class="btn p w" id="cpok" style="margin-top:10px">Gotovo</button>`, b => { const t = b.querySelector('#cpb'); t.onfocus = () => t.select(); setTimeout(() => { t.focus(); t.select(); }, 100); b.querySelector('#cpok').onclick = closeModal; }); }
function confirmBox(title, text, yes, fn, danger) {
  modal(title, `<p>${esc(text)}</p><div class="row" style="margin-top:14px"><button class="btn w ${danger ? 'd' : 'p'}" id="cy">${esc(yes)}</button><button class="btn w" id="cn">Odustani</button></div>`, b => {
    b.querySelector('#cy').onclick = () => { closeModal(); fn(); };
    b.querySelector('#cn').onclick = closeModal;
  });
}

/* ---------- history-derived stats ---------- */
function histFor(exId, excludeId, noTest, pid) {
  const out = [];
  myW(pid || S.pid).forEach(w => { if (w.id === excludeId || (noTest && (w.test || w.deload))) return; (w.entries || []).forEach(e => { if (e.ex === exId && e.sets && e.sets.length) out.push({w, e}); }); });
  return out; // newest first
}
const CALIB = 3;
const calibrated = (exId, pid) => histFor(exId, S.active && S.active.id, true, pid).length >= CALIB;
function calibFloor(exId, pid, bw) { const h = histFor(exId, S.active && S.active.id, true, pid).slice().reverse().slice(0, CALIB); let b = 0; h.forEach(({e}) => e.sets.filter(working).forEach(s => { b = Math.max(b, bw ? (isTime(exId) || !(s.w > 0) ? s.r || 0 : 0) : e1(s.w, s.r)); })); return b * 1.05; }
function bestBW(exId, excludeId, pid) { let br = 0; histFor(exId, excludeId, false, pid).forEach(({e}) => e.sets.filter(working).forEach(s => { if (isTime(exId) || !(s.w > 0)) br = Math.max(br, s.r || 0); })); return br; }
const prTxt = (ex, w, r, pid) => isTime(ex) ? r + ' s' : w > 0 ? wt(ex, w, pid) + ' × ' + r : r + ' ponavljanja';
/* granice upisa (dogovor 18. 12.) */
const W_BIG = new Set(['leg_press', 'calf_press', 'hack_sq', 'belt_sq']);
const wMax = id => W_BIG.has(id) ? 1000 : ({bb: 500, db: 100, cable: 200, machine: 400, bw: 150})[(EX[id] || {}).eq] || 500;
const W_WHAT = id => W_BIG.has(id) ? 'za ovu spravu' : ({bb: 'za šipku', db: 'po bučici', cable: 'na sajli', machine: 'na spravi', bw: 'dodatnog utega'})[(EX[id] || {}).eq] || '';
function limErr(id, w, r, pid) {
  if (num(w) > wMax(id) + 1e-6) return 'Najviše ' + fmt(Math.round(toU(id, wMax(id), pid))) + ' ' + unitOf(id, pid) + ' ' + W_WHAT(id) + '. Provjeri upis.';
  if (num(w) < 0) return 'Težina ne može biti negativna.';
  if (isTime(id) ? num(r) > 3600 : num(r) > 100) return isTime(id) ? 'Najviše 3600 sekundi (1 sat).' : 'Najviše 100 ponavljanja. Provjeri upis.';
  return '';
}
function bestOf(exId, excludeId, pid) {
  let be = 0, bw = 0, br = 0;
  histFor(exId, excludeId, false, pid).forEach(({e}) => e.sets.filter(working).forEach(s => { be = Math.max(be, e1(s.w, s.r)); bw = Math.max(bw, s.w || 0); br = Math.max(br, s.r || 0); }));
  return {e1: be, w: bw, r: br};
}
function suggest(exId, item, pid) {
  pid = pid || S.pid;
  const h = histFor(exId, S.active && S.active.id, true, pid)[0];
  const rmin = item ? item.rmin : 8, rmax = item ? item.rmax : 12;
  const tg = ((prof(pid) || {}).targets || {})[exId];
  if (tg && (!h || tg.d > h.w.start)) return {w: tg.w, r: rmin, txt: wt(exId, tg.w, pid) + ' × ' + rmin + '+ (' + (tg.src === 'start' ? 'tvoja početna težina' : 'nova težina nakon testa') + ')'};
  if (!h) return null;
  if (inDeload(pid) || (item && item.dl)) { const ws0 = h.e.sets.filter(working); const top0 = Math.max(0, ...ws0.map(s => s.w || 0)); const st = inc(exId, pid); let dw = top0 && st ? Math.max(st, Math.floor(top0 * .9 / st + 1e-6) * st) : top0; { const sd = top0 ? dbDown(exId, top0 * .9, pid) : null; if (sd) dw = sd; } return {w: dw, r: rmin, txt: 'Deload: ' + (dw ? wt(exId, dw, pid) + ' × ' : '') + rmin + ' (~90 % težine), 3–4 pon. od otkaza'}; }
  const ws = h.e.sets.filter(working);
  if (!ws.length) return null;
  if (isTime(exId)) { const top = Math.max(...ws.map(s => s.r || 0)); return {w: 0, r: top >= rmax ? rmax : top + 5, txt: top >= rmax ? 'Drži ' + rmax + ' s, probaj težu varijantu' : 'Cilj: ' + (top + 5) + ' s'}; }
  const top = Math.max(...ws.map(s => s.w || 0));
  const atTop = ws.filter(s => (s.w || 0) === top);
  const allMax = atTop.length >= Math.min(ws.length, item ? item.sets : ws.length) && atTop.every(s => (s.r || 0) >= rmax);
  const step = inc(exId, pid);
  const hard = ws.filter(s => s.rpe === 3).length, easy = ws.length > 0 && ws.every(s => s.rpe === 1);
  if (hard >= 2) { const minR0 = Math.min(...atTop.map(s => s.r || 0)); return {w: top, r: Math.max(rmin, Math.min(rmax, minR0)), txt: (top ? wt(exId, top, pid) + ' × ' : '') + Math.max(rmin, Math.min(rmax, minR0)) + ' (prošli put više serija teško: ponovi isto)'}; }
  if (allMax && hard) return {w: top, r: rmax, txt: (top ? wt(exId, top, pid) + ' × ' : '') + rmax + ' (zadnja serija bila je teška: ostani na ovoj težini)'};
  if (easy && step && !allMax && top) { const nx = dbList(exId, pid) ? dbUp(exId, top, pid) : top + step; if (nx) return {w: nx, r: rmin, up: true, txt: wt(exId, nx, pid) + ' × ' + rmin + '+ (sve serije su bile lake: dodaj težinu)'}; }
  const fs = ws.filter(s => s.t === 'f' && s.w && s.r >= rmax + 3).sort((a, b) => b.w * (1 + b.r / 30) - a.w * (1 + a.r / 30))[0];
  if (fs && step) { const E = fs.w * (1 + Math.min(fs.r, 25) / 30); let nw = Math.round(E / (1 + rmax / 30) / step) * step; const topW = Math.max(...ws.map(s => s.w || 0)); { const L = dbList(exId, pid); if (L) { nw = dbDown(exId, E / (1 + rmax / 30), pid); if (!(nw > topW + 1e-6)) nw = 0; } } if (nw && nw > (dbList(exId, pid) ? topW + 1e-6 : topW + step - 1e-6)) return {w: nw, r: rmin, up: true, txt: wt(exId, nw, pid) + ' × ' + rmin + '+ (' + (nw > topW + 2 * step - 1e-6 ? 'veći skok' : 'dodaj težinu') + ': do otkaza si napravio ' + fs.r + ' pon., težina je bila prelagana)'}; }
  if (allMax && step) { const nx = dbList(exId, pid) ? dbUp(exId, top, pid) : top + step; if (nx) return {w: nx, r: rmin, up: true, txt: wt(exId, nx, pid) + ' × ' + rmin + '+ (dodaj težinu)'}; return {w: top, r: rmax, txt: wt(exId, top, pid) + ' × ' + rmax + ' (najteže bučice u tvom gymu)'}; }
  const minR = Math.min(...atTop.map(s => s.r || 0));
  const target = Math.min(rmax, Math.max(rmin, minR + 1));
  return {w: top, r: target, txt: (top ? wt(exId, top, pid) + ' × ' : '') + target + ' (ponavljanje više)'};
}

/* ---------- XP / levels / recovery ---------- */
/* razine: najviše 100 (dogovor 18. 12.); m = razina jednog mišića (blaža krivulja) */
const LV_MAX = 100;
const lvlBase = (L, m) => Math.round((m ? 9 : 20) * Math.pow(L - 1, 1.75));
const lvlFrom = (xp, m) => { let L = 1; while (L < LV_MAX && lvlBase(L + 1, m) <= xp) L++; return L; };
const lvlNext = (L, m) => L >= LV_MAX ? lvlBase(L, m) + 1 : lvlBase(L + 1, m);
const LV_TIERS = [[85, 'Legenda'], [65, 'Elita'], [45, 'Napredni'], [25, 'Iskusni'], [10, 'Rekreativac'], [1, 'Početnik']];
const lvlTier = L => (LV_TIERS.find(([n]) => L >= n) || [0, 'Početnik'])[1];
const lvlTierI = L => L >= 85 ? 5 : L >= 65 ? 4 : L >= 45 ? 3 : L >= 25 ? 2 : L >= 10 ? 1 : 0;
function setXP(exId, s) { const x = EX[exId]; const out = {}; if (!x || !working(s)) return out; x.p.forEach(m => out[m] = (out[m] || 0) + 10 + (s.pr ? 25 : 0)); x.s.forEach(m => out[m] = (out[m] || 0) + 5); return out; }
/* po treningu: najviše 20 serija po mišiću nose bodove, bonus za rekord jednom po vježbi */
/* kardio: bodovi po minuti (lagano 6, umjereno 8, jako 11), najviše 120 min po treningu, dijele se mišićima koji rade */
const C_LEGS = ['quads', 'glutes', 'hamstrings', 'calves'], C_ALL = ['quads', 'glutes', 'hamstrings', 'lats', 'midBack', 'chest', 'frontDelt', 'triceps', 'abs'];
const CARDIO_MUS = {c_run: C_LEGS, c_walk: C_LEGS, c_bike: C_LEGS, c_stairs: C_LEGS, c_rope: C_LEGS, c_ellip: C_LEGS, c_row: ['lats', 'midBack', 'quads', 'glutes', 'biceps'], c_ski: ['lats', 'triceps', 'abs', 'quads'], c_airbike: ['quads', 'glutes', 'frontDelt', 'triceps'], c_swim: C_ALL, c_hiit: C_ALL, c_sport: C_ALL};
const C_RATE = {1: 6, 2: 8, 3: 11};
function xpTotals(ws) { const t = {}; Object.keys(MUS).forEach(m => t[m] = 0); ws.forEach(w => { const cnt = {}; let cmin = 0;
  (w.entries || []).forEach(e => { if (!e.cardio || !isCardio(e.ex)) return; const mn = Math.max(0, Math.min(num(e.cardio.min) || 0, 120 - cmin)); if (!mn) return; cmin += mn; const ms = CARDIO_MUS[e.ex] || C_ALL; const pts = mn * (C_RATE[e.cardio.int] || 8) / ms.length; ms.forEach(m => t[m] += pts); }); (w.entries || []).forEach(e => { let prDone = false; (e.sets || []).forEach(s => { const s2 = s.pr && !prDone ? s : Object.assign({}, s, {pr: false}); if (s.pr && working(s)) prDone = true; const x = setXP(e.ex, s2); for (const m in x) { cnt[m] = (cnt[m] || 0) + 1; if (cnt[m] <= 20) t[m] += x[m]; } }); }); }); return t; }
function fracSets(ws) { const t = {}; Object.keys(MUS).forEach(m => t[m] = 0); ws.forEach(w => (w.entries || []).forEach(e => { const x = EX[e.ex]; if (!x) return; const n = (e.sets || []).filter(working).length; x.p.forEach(m => t[m] += n); x.s.forEach(m => t[m] += n * .5); })); return t; }
function weekStart(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); return x; }
function recovery() {
  const now = Date.now(), r = {}; Object.keys(MUS).forEach(m => r[m] = 100);
  /* umor ovisi o broju serija (1 serija ≈ 20 %, 3 ≈ 50 %, 6 ≈ 75 %, 10+ ≈ 95 %), pada linearno kroz 24–96 h, a umor iz više treninga se zbraja (dogovor 22. 12.) */
  const fat = {}; myW().filter(w => now - (w.end || w.start) < 8 * 864e5 && now >= (w.start || 0)).forEach(w => {
    const f = fracSets([w]); const hrs = Math.max(0, (now - (w.end || w.start)) / 36e5);
    for (const m in f) if (f[m] > 0) { const F0 = 100 * (1 - Math.exp(-f[m] / 4)), T = Math.min(96, 24 + 6 * f[m]); fat[m] = (fat[m] || 0) + F0 * Math.max(0, 1 - hrs / T); }
  });
  for (const m in fat) r[m] = Math.max(0, Math.round(100 - Math.min(100, fat[m])));
  return r;
}

/* ---------- jezik aplikacije (23. 12.): hrvatski je izvor, engleski se prevodi na ekranu ----------
   Tekstovi u kodu ostaju hrvatski. Kad je odabran engleski, svaki tekst koji se pojavi na ekranu
   (i placeholder, aria-label, title, data-tip) zamijeni se iz rječnika EN_D ili pravilom iz EN_P.
   Korisnički sadržaj (nazivi treninga, bilješke, hrana) se ne dira: element s data-notr ili unutar njega. */
const LANG = {
  cur: () => { try { return ls.get('tl_lang', 'hr') === 'en' ? 'en' : 'hr'; } catch (e) { return 'hr'; } },
  miss: (() => { try { return localStorage.getItem('tl_i18n_collect') ? new Set() : null; } catch (e) { return null; } })(), // Set za prikupljanje neprevedenih tekstova (samo za razvoj: LANG.miss = new Set())
  seen: new WeakMap()
};
const EN_D = {}; // 'hrvatski tekst' -> 'English text' (puni se u 00b-rjecnik.js)
const EN_P = [];
const EN_V = new Set(); // već engleski tekstovi (da se ne bilježe kao neprevedeni) // [RegExp, zamjena | funkcija] za tekstove s brojevima i imenima
const TR_ATTR = ['placeholder', 'aria-label', 'title', 'data-tip', 'alt'];
const trNorm = s => s.replace(/\s+/g, ' ').trim();
function trStr(s) {
  if (!s || LANG.cur() !== 'en') return s;
  const k = trNorm(s); if (!k || !/[A-Za-zČĆŽŠĐčćžšđ]/.test(k)) return s;
  let out = EN_D[k];
  if (out == null) for (const [re, rep] of EN_P) { if (re.test(k)) { out = k.replace(re, rep); break; } }
  if (out == null) { if (LANG.miss && !EN_V.has(k)) LANG.miss.add(k); return s; }
  const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0];
  return lead + out + tail;
}
const trSkip = el => !!(el && el.closest && el.closest('[data-notr],script,style,textarea,code,.exn-user'));
function trNode(root) {
  if (LANG.cur() !== 'en' || !root) return;
  if (root.nodeType === 3) { trText(root); return; }
  if (root.nodeType !== 1 || trSkip(root)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {acceptNode: n => n.nodeType === 1 ? (trSkip(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_ACCEPT});
  const els = [root]; let n; while ((n = w.nextNode())) { if (n.nodeType === 3) trText(n); else els.push(n); }
  els.forEach(el => { if (el.nodeType !== 1) return; TR_ATTR.forEach(a => { const v = el.getAttribute(a); if (v) { const t = trStr(v); if (t !== v) el.setAttribute(a, t); } }); if ((el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit')) && el.value) el.value = trStr(el.value); });
}
function trText(t) { const v = t.nodeValue; if (!v || LANG.seen.get(t) === v) return; if (trSkip(t.parentElement)) return; const o = trStr(v); if (o !== v) t.nodeValue = o; LANG.seen.set(t, t.nodeValue); }
const LangObs = {
  mo: null, q: new Set(), raf: 0,
  start() {
    if (this.mo || LANG.cur() !== 'en' || !window.MutationObserver) return;
    document.documentElement.lang = 'en'; Object.values(EN_D).forEach(v => EN_V.add(v));
    this.mo = new MutationObserver(ms => { ms.forEach(m => { if (m.type === 'characterData') this.q.add(m.target); else m.addedNodes.forEach(x => this.q.add(x)); if (m.type === 'attributes') this.q.add(m.target); }); this.flush(); });
    this.mo.observe(document.body, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TR_ATTR});
    trNode(document.body);
    const t = document.title; if (t) document.title = trStr(t);
  },
  flush() { const L = [...this.q]; this.q.clear(); if (this.mo) this.mo.disconnect(); try { L.forEach(x => { if (x.isConnected) trNode(x); }); } finally { if (this.mo) this.mo.observe(document.body, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TR_ATTR}); } }
};
/* sinkrono za tekstove koji ne idu kroz DOM (naslov, obavijesti, dijeljenje, slike) */
const tr = s => trStr(s);
/* pokreće se tek kad se učita cijeli app.js (i rječnik u 00b) */
if (LANG.cur() === 'en') Promise.resolve().then(() => { if (document.body) LangObs.start(); else document.addEventListener('DOMContentLoaded', () => LangObs.start()); });
/* engleski rječnik: hrvatski tekst s ekrana -> engleski (dio 1: glavni ekrani, 23. 12.) */
Object.assign(EN_D, {
  // navigacija i općenito
  'Učitavam…': 'Loading…', 'Kraj': 'End', 'Trening': 'Training', 'Povijest': 'History', 'Prehrana': 'Nutrition', 'Tijelo': 'Body', 'Napredak': 'Progress', 'Dodaj': 'Add',
  'Zatvori': 'Close', 'Spremi': 'Save', 'Obriši': 'Delete', 'Ukloni': 'Remove', 'Natrag': 'Back', 'Gotovo': 'Done', 'Uredi': 'Edit', 'Odustani': 'Cancel', 'Dalje': 'Next', 'Preskoči': 'Skip', 'Da': 'Yes', 'Ne': 'No', 'U redu': 'OK', 'Više': 'More', 'Manje': 'Less', 'otvori': 'open', 'ili': 'or', 'Opcije': 'Options', 'Profil': 'Profile', 'Odjava': 'Sign out',
  'Postavke ove kartice': 'Settings for this tab', 'Aplikacija je u razvoju: pošalji dojam ili grešku': 'The app is in development: send feedback or report a bug',
  'Promjene su spremljene na mobitelu i čekaju signal. Pošalju se same čim se veza vrati.': 'Changes are saved on your phone and waiting for a signal. They sync automatically once you are back online.',
  // pozdravni ekran
  'Veličina slova': 'Text size', 'Normalno': 'Normal', 'Veće': 'Larger', 'Najveće': 'Largest',
  'Dnevnik treninga koji misli umjesto tebe.': 'A training log that thinks for you.', 'Sve za teretanu i prehranu na jednom mjestu': 'Everything for the gym and nutrition in one place',
  'Predlaže težinu': 'Suggests the weight', 'Za svaku seriju zna koliko staviti idući put.': 'For every set it knows what to load next time.', 'Gotovi planovi': 'Ready-made plans', 'Masa, snaga, mršavljenje, kod kuće. Ili složi svoj.': 'Muscle, strength, fat loss, at home. Or build your own.',
  'Prehrana i barkod': 'Nutrition and barcode', 'Kalorije i proteini, skeniraj proizvod iz dućana.': 'Calories and protein, scan products from the store.', 'Mišići u bojama': 'Muscles in colour', 'Vidiš što si radio, a što se još odmara.': 'See what you trained and what is still recovering.',
  'Avatar koji raste': 'An avatar that grows', 'Tvoj lik jača s tobom i daje savjete.': 'Your character gets stronger with you and gives tips.', 'Dnevni izazov': 'Daily challenge', '10 minuta doma, niz i značke.': '10 minutes at home, streaks and badges.',
  'Tim i partner': 'Team and partner', 'Tjedni bodovi s prijateljima, trening u paru.': 'Weekly points with friends, training in pairs.', 'Napredak i rekordi': 'Progress and records', 'Grafovi, razine, slike za dijeljenje.': 'Charts, levels, shareable images.',
  'Kreni': 'Start', 'Besplatno · bez reklama · u razvoju (BETA).': 'Free · no ads · in development (BETA).',
  // početna
  'Danas na redu': 'Up today', 'Sljedeći trening': 'Next workout', 'Zajedno (Dominik)': 'Together (Dominik)', 'Imam 30 min': 'I have 30 min', 'Već odrađen? Upiši odrađen trening': 'Already done? Log a past workout',
  'TJEDNI CILJ': 'WEEKLY GOAL', 'MJESEČNI CILJ': 'MONTHLY GOAL', 'DIGNUTO OVAJ TJEDAN': 'LIFTED THIS WEEK', 'RADNE SERIJE': 'WORKING SETS', 'PROGRAM': 'PROGRAM', 'KALORIJE': 'CALORIES', 'PROTEINI': 'PROTEIN', 'KARDIO': 'CARDIO',
  'Moji treninzi': 'My workouts', 'Prehrana · danas': 'Nutrition · today', 'Tijelo · oporavak': 'Body · recovery', 'Napredak · ovaj mjesec': 'Progress · this month',
  'Ja sam tvoj Spotter i rastem s tvojim treninzima. Dodirni me!': 'I am your Spotter and I grow with your workouts. Tap me!', 'Uredi avatara': 'Edit avatar',
  'Vježbe današnjeg treninga': 'Exercises in today\u2019s workout', 'Krugovi dana, dodirni za postavke': 'Daily rings, tap for settings', 'Avatar: dodirni za novu poruku': 'Avatar: tap for a new message',
  'Značke su obnovljene: pogledaj ih na svom profilu': 'Badges have been updated: see them on your profile', '✓ Danas si odradio trening': '✓ You trained today', 'Danas si odradio trening': 'You trained today',
  'Moji planovi': 'My plans', 'Nova mapa': 'New folder', 'Krugovi na početnoj': 'Rings on the home screen',
  // prehrana
  'Danas': 'Today', 'Uneseno': 'Eaten', 'Ugljikohidrati': 'Carbs', 'Proteini': 'Protein', 'Masti': 'Fat', 'Kalorije': 'Calories',
  'Postavi cilj kalorija u „Ciljevi prehrane” i ovdje vidiš koliko ti je preostalo.': 'Set a calorie goal in \u201cNutrition goals\u201d to see how much you have left here.',
  'Doručak': 'Breakfast', 'Ručak': 'Lunch', 'Večera': 'Dinner', 'Međuobroci': 'Snacks', 'Ništa upisano': 'Nothing logged', 'Zadnjih 7 dana': 'Last 7 days', 'uneseno': 'eaten', 'trening': 'training',
  'Pon': 'Mon', 'Uto': 'Tue', 'Sri': 'Wed', 'Čet': 'Thu', 'Pet': 'Fri', 'Sub': 'Sat', 'Ned': 'Sun',
  'Ponedjeljak': 'Monday', 'Utorak': 'Tuesday', 'Srijeda': 'Wednesday', 'Četvrtak': 'Thursday', 'Petak': 'Friday', 'Subota': 'Saturday', 'Nedjelja': 'Sunday',
  'Dodirni stupac za brojke tog dana': 'Tap a bar to see that day\u2019s numbers', 'Ciljevi prehrane': 'Nutrition goals', 'Vrijednosti su okvirne. Prehranu vidiš samo ti, ni partner ni tim.': 'Values are approximate. Only you can see your nutrition, not your partner or team.',
  'Dan prije': 'Previous day', 'Dan poslije': 'Next day', 'Uneseno i potrošeno treningom zadnjih 7 dana': 'Eaten and burned in training over the last 7 days',
  'Dodaj hranu': 'Add food', 'Skeniraj barkod': 'Scan barcode', 'Ručni upis': 'Manual entry', 'Brzi unos': 'Quick add', '+ Moje jelo': '+ My meal', 'Pretraži namirnicu ili jelo, ili skeniraj barkod.': 'Search for a food or meal, or scan a barcode.', 'Obrok': 'Meal', 'Traži, npr. piletina, riža, jogurt': 'Search, e.g. chicken, rice, yogurt',
  // tijelo
  'Ovaj tjedan': 'This week', 'Oporavak': 'Recovery', 'Razine': 'Levels', 'Sprijeda': 'Front', 'Straga': 'Back', '20+ serija': '20+ sets', 'Dodirni mišić za detalje. Pomoćni mišić broji se kao pola serije.': 'Tap a muscle for details. A secondary muscle counts as half a set.',
  'Uvidi': 'Insights', 'Noge su ovaj tjedan slabije': 'Legs are behind this week', 'Prošli tjedan si ih trenirao.': 'You trained them last week.', 'Serije ovaj tjedan': 'Sets this week',
  'Prsa': 'Chest', 'Leđa': 'Back', 'Latovi': 'Lats', 'Sredina leđa': 'Mid back', 'Trapez': 'Traps', 'Donja leđa': 'Lower back', 'Ramena': 'Shoulders', 'Prednje rame': 'Front delts', 'Bočno rame': 'Side delts', 'Stražnje rame': 'Rear delts', 'Ruke': 'Arms', 'Biceps': 'Biceps', 'Triceps': 'Triceps', 'Podlaktice': 'Forearms', 'Noge': 'Legs', 'Kvadricepsi': 'Quads', 'Stražnja loža': 'Hamstrings', 'Gluteus': 'Glutes', 'Listovi': 'Calves', 'Core': 'Core', 'Trbuh': 'Abs', 'Kosi trbušni': 'Obliques', 'Cijelo tijelo': 'Full body', 'Vučenje': 'Pulling',
  'Zeleno polje je cilj za rast mišića (10–20 serija tjedno, manji mišići manje).': 'The green zone is the target for muscle growth (10\u201320 sets a week, fewer for small muscles).',
  'Vaga i mjerenja': 'Scale and measurements', 'Tijelo i vaga': 'Body and scale', 'Težina': 'Weight', 'Promjena u odnosu na mjerenje od prije otprilike mjesec dana. Tapni vrijednost za graf.': 'Change compared with a measurement about a month ago. Tap a value for the chart.',
  'Upiši mjerenje': 'Log a measurement', 'Kućne vage s mjerenjem masti nisu precizne u apsolutnim brojevima, ali dobro pokazuju trend. Važi se ujutro, natašte, na isti način.': 'Home scales with body fat are not accurate in absolute numbers, but they show the trend well. Weigh yourself in the morning, before eating, the same way each time.',
  'Dodir na mjerenje ga uređuje, povuci ulijevo za brisanje.': 'Tap a measurement to edit it, swipe left to delete.', 'Tijelo sprijeda': 'Body, front', 'Tijelo straga': 'Body, back', 'Uredi mjerenje': 'Edit measurement',
  'Sve je odmorno, možeš punom snagom.': 'Everything is rested, you can go all out.', 'spreman': 'ready', 'djelomično': 'partly', 'umoran': 'tired', 'Procjena: mišić se oporavlja 1–4 dana, ovisno o broju serija.': 'Estimate: a muscle recovers in 1\u20134 days, depending on the number of sets.',
  'Zadnja 4 tjedna': 'Last 4 weeks', 'Malo rada u 3 od 4 tjedna:': 'Little work in 3 of 4 weeks:', '. Tu je mjesto za napredak.': '. There is room for progress here.', 'Razine mišića': 'Muscle levels', 'Svi mišići': 'All muscles',
  'Svaka radna serija daje 10 bodova glavnim i 5 bodova pomoćnim mišićima. Novi rekord donosi +25 bodova (jednom po vježbi u treningu). Po treningu se za svaki mišić broji najviše 20 serija.': 'Each working set gives 10 points to the main muscles and 5 to the secondary ones. A new record adds +25 points (once per exercise in a workout). Per workout, at most 20 sets count for each muscle.',
  'R = razina mišića (najviše 100). Raste s bodovima iz radnih serija za taj mišić.': 'L = muscle level (up to 100). It grows with points from working sets for that muscle.',
  'Početnik': 'Beginner', 'Rekreativac': 'Regular', 'Iskusni': 'Experienced', 'Napredni': 'Advanced', 'Elita': 'Elite', 'Legenda': 'Legend', 'Novak': 'Rookie',
  // napredak
  'Snaga': 'Strength', 'Kardio': 'Cardio', 'Usporedba': 'Compare', 'TRENINZI OVAJ MJESEC': 'WORKOUTS THIS MONTH', 'Napredak se pokaže čim digneš više ili napraviš ponavljanje više': 'Progress shows up as soon as you lift more or do one more rep',
  'rekorda': 'records', 'treninga': 'workouts', 'dignuto': 'lifted', 'SPOTTER SKOR': 'SPOTTER SCORE', 'ZADNJIH 12 TJEDANA': 'LAST 12 WEEKS', 'Kako se računa i odakle su podaci': 'How it is calculated and where the data comes from',
  'Razine su prema javnim standardima stranice Strength Level (strengthlevel.com), sastavljenima iz više od 190 milijuna dizanja koja su upisali njihovi korisnici.': 'Levels follow the public standards of Strength Level (strengthlevel.com), built from more than 190 million lifts logged by its users.',
  'Rangovi po vježbama': 'Ranks by exercise', 'Bronca': 'Bronze', 'Srebro': 'Silver', 'Zlato': 'Gold', 'Platina': 'Platinum', 'Dijamant': 'Diamond', '⚪ Bez ranga': '⚪ No rank', 'Moje vježbe': 'My exercises', 'Sve vježbe': 'All exercises', 'proc. max': 'est. max',
  'Što je Spotter skor?': 'What is the Spotter score?', 'Spotter skor: Jedan broj od 0 do 100 za snagu: tvoja najbolja dizanja u odnosu na tjelesnu težinu, za šest skupina mišića.': 'Spotter score: one number from 0 to 100 for strength: your best lifts relative to your body weight, across six muscle groups.',
  'Radar ravnoteže snage': 'Strength balance radar', 'Traži vježbu': 'Search exercises', '+ Upiši kardio': '+ Log cardio', 'cilj 150 min': 'goal 150 min', 'Jaki kardio broji se dvostruko. Cilj mijenjaš u Postavkama.': 'Hard cardio counts double. Change the goal in Settings.', 'Minute po tjednima': 'Minutes per week',
  'Još nema kardija. Upiši prvi tipkom gore ili dodaj kardio na kraj treninga.': 'No cardio yet. Log your first with the button above or add cardio at the end of a workout.', 'Podijeli svoj napredak': 'Share your progress', 'Slika za Instagram story s brojkama i mišićima': 'An image for an Instagram story with your numbers and muscles',
  'Slika tjedna': 'Week image', 'Slika mjeseca': 'Month image', 'treninga ukupno': 'workouts in total', 'ovaj mjesec': 'this month', 'tjedana zaredom': 'weeks in a row', 'Zadnjih 16 tjedana': 'Last 16 weeks', 'Svaki stupac je jedan tjedan, od ponedjeljka (gore) do nedjelje (dolje).': 'Each column is one week, Monday (top) to Sunday (bottom).',
  'Treninzi': 'Workouts', 'Mjesečni izvještaj': 'Monthly report', 'Pogledaj mjesec kao priču': 'See your month as a story', 'rekordi, napredak, omiljena vježba': 'records, progress, favourite exercise', 'serija': 'sets', 'Volumen:': 'Volume:', 'Prethodni mjesec': 'Previous month', 'Sljedeći mjesec': 'Next month', 'Ovaj mjesec': 'This month',
  'Treninga': 'Workouts', 'Radnih serija': 'Working sets', 'Volumen (kg)': 'Volume (kg)', 'Rekorda': 'Records', 'Procijenjeni max (kg)': 'Estimated max (kg)', 'Pojavit će se kad oboje odradite istu vježbu.': 'Appears once you have both done the same exercise.',
  'Procijenjeni max (1RM): koliko bi otprilike digao za jedno ponavljanje, izračunato iz tvojih serija. Ne moraš ga nikad dizati.': 'Estimated max (1RM): roughly what you could lift for one rep, calculated from your sets. You never have to lift it.',
  'Tvoj napredak': 'Your progress', 'Najveći napredak': 'Biggest progress', 'Moji rekordi': 'My records',
  // izbornik +
  'Kreni trening': 'Start workout', 'Hrana': 'Food', 'obrok ili barkod': 'meal or barcode', 'trčanje, bicikl…': 'running, cycling…', 'Prazan trening': 'Empty workout', 'kreni i dodaj vježbe usput': 'start and add exercises as you go', 'Upiši odrađen trening': 'Log a past workout', 'zaboravio si upisati': 'forgot to log it',
  'Cross trening (WOD)': 'Cross training (WOD)', 'AMRAP, EMOM, na vrijeme': 'AMRAP, EMOM, for time', 'Novi trening': 'New workout', 'složi trening koji ćeš ponavljati': 'build a workout you will repeat', 'Novi tjedni plan': 'New weekly plan', 'grupa treninga': 'a group of workouts', 'za svaki cilj i kod kuće': 'for every goal and at home',
  'Programi s tjednima': 'Programs by week', '6, 8 ili 12 tjedana do cilja': '6, 8 or 12 weeks to your goal', 'Dodatni dan': 'Extra day', 'trening za najodmornije mišiće': 'a workout for your most rested muscles', 'Test dan': 'Test day', 'izmjeri koliko najviše dižeš': 'measure your max lifts',
  // trening u tijeku
  'Završi': 'Finish', 'Smanji': 'Minimize', 'Pokreni odmor': 'Start rest', 'Zagrijavanje': 'Warm-up', 'kardio 5 min i mobilnost prije prve vježbe': '5 min cardio and mobility before the first exercise', 'Tablica': 'Table', 'Fokus': 'Focus', 'ZAGRIJ': 'WARM-UP', 'Cilj:': 'Goal:', 'Prijedlog:': 'Suggestion:', 'Zagrij.': 'Warm-up',
  'TEŽINA · kg': 'WEIGHT · kg', 'TEŽINA · lb': 'WEIGHT · lb', 'PONAVLJANJA': 'REPS', 'DODATNI UTEG · kg': 'ADDED WEIGHT · kg', '✓ Serija gotova': '✓ Set done', '+ Serija': '+ Set', '− Serija': '− Set', 'Sprava zauzeta': 'Machine taken', 'Zauzeto': 'Taken', 'Superset A': 'Superset A', 'Superset B': 'Superset B', 'Superset C': 'Superset C', 'Superset D': 'Superset D', 'DO OTKAZA': 'TO FAILURE', 'NEOBAVEZNO': 'OPTIONAL', '+ Dodaj vježbu': '+ Add exercise', 'Odbaci trening': 'Discard workout', 'Kako se izvodi': 'How to do it',
  'Spotter prije radnih serija doda serije zagrijavanja (W) s lakšom težinom. Ne ulaze u napredak.': 'Before the working sets, Spotter adds warm-up sets (W) with a lighter weight. They do not count toward progress.',
  'Vrsta serije': 'Set type', 'Ponavljanja': 'Reps', 'Superset: vježbe s istim slovom radiš jednu za drugom, a odmaraš tek nakon obje.': 'Superset: do exercises with the same letter back to back, and rest only after both.', 'Zadnju seriju radi do otkaza: dok ne možeš napraviti još jedno ponavljanje čisto.': 'Take the last set to failure: until you cannot do another clean rep.',
  'Nastavi trening': 'Continue workout', 'Nastavi': 'Continue', 'Prošli put': 'Last time', '✓ zagrijavanje gotovo': '✓ warm-up done', 'Dodir = odrađeno · dodir na ✓ = ispravi': 'Tap = done · tap ✓ = edit', 'Sprava zauzeta: brza zamjena': 'Machine taken: quick swap', 'Bilješka za ovu vježbu': 'Note for this exercise', 'Zamijeni vježbu': 'Replace exercise', 'Pomakni gore': 'Move up', 'Pomakni dolje': 'Move down', 'Ukloni iz treninga': 'Remove from workout',
  'Razdvoji superset': 'Split superset', 'Razdvoji krug': 'Split circuit', 'Prvo završi trening u tijeku': 'Finish the workout in progress first', 'Već imaš trening u tijeku': 'You already have a workout in progress', 'Odbaci trening?': 'Discard workout?', 'Ništa iz ovog treninga neće biti spremljeno.': 'Nothing from this workout will be saved.', 'Odbaci': 'Discard',
  'Lako': 'Easy', 'Taman': 'Just right', 'Teško': 'Hard', 'Kako je išla serija?': 'How did the set go?', 'Odmor': 'Rest', 'Radna': 'Working',
  // kardio
  'Novi kardio': 'New cardio', 'Trčanje': 'Running', 'Hodanje': 'Walking', 'Bicikl': 'Cycling', 'Veslanje': 'Rowing', 'Eliptični': 'Elliptical', 'Stepenice': 'Stairs', 'Uže': 'Jump rope', 'Plivanje': 'Swimming', 'Intervali': 'Intervals', 'Sport': 'Sport',
  'TRAJANJE · min': 'DURATION · min', 'UDALJENOST · km': 'DISTANCE · km', 'KOLIKO JE BILO NAPORNO?': 'HOW HARD WAS IT?', 'Lagano': 'Easy', 'Umjereno': 'Moderate', 'Jako': 'Hard', 'Umjereno = možeš pričati, ali ne pjevati.': 'Moderate = you can talk, but not sing.', 'PROSJ. PULS · nije obavezno': 'AVG. HEART RATE · optional', 'DATUM': 'DATE', 'Spremi kardio': 'Save cardio',
  // WOD
  'WOD je uvijek zaseban trening.': 'A WOD is always a separate workout.', 'GOTOVI WOD-OVI': 'BENCHMARK WODS', 'FORMAT': 'FORMAT', 'Što više krugova u X min': 'As many rounds as possible in X min', 'Na početku svake minute': 'At the start of every minute', 'Što brže': 'As fast as possible', '20 s rada / 10 s odmora': '20 s work / 10 s rest', 'Krugovi': 'Rounds', 'N krugova na vrijeme': 'N rounds for time', 'Dugi niz, jednom': 'One long sequence',
  'MINUTA': 'MINUTES', 'PONAVLJANJA PO KRUGU': 'REPS PER ROUND', 'Ista': 'Same', 'Rastu (+početno)': 'Increase (+start)', 'Duplo (×2)': 'Double (×2)', 'Pokreti': 'Movements', '+ Dodaj pokret': '+ Add movement', '▶ Kreni': '▶ Start', 'Što je WOD?': 'What is a WOD?', 'WOD: Workout of the Day: trening dana iz crossfita, obično kratak i intenzivan.': 'WOD: Workout of the Day, a CrossFit-style daily workout, usually short and intense.', 'Ponavljanja po krugu': 'Reps per round',
  // planovi i uređivanje
  'Naziv': 'Name', 'Opis': 'Description', 'Plan': 'Plan', 'Moje rutine': 'My routines', '+ Novi plan…': '+ New plan…', 'Vježbe': 'Exercises', 'Svaka serija ima svoj red. Dodirni vrstu serije da je promijeniš:': 'Each set has its own row. Tap the set type to change it:', 'F · do otkaza': 'F · to failure', '(radiš dok više ne možeš s dobrom tehnikom).': '(you go until you cannot keep good form).', 'su serije zagrijavanja, koje Spotter sam izračuna prema radnoj težini.': 'are warm-up sets, calculated by Spotter from your working weight.',
  'Sve oznake': 'All labels', 'Još nema vježbi.': 'No exercises yet.', 'Spremi trening': 'Save workout', 'npr. Prsa · Biceps': 'e.g. Chest · Biceps', 'Naziv plana': 'Plan name', 'Premjesti u ovaj plan': 'Move into this plan', 'npr. Deload': 'e.g. Deload',
  'Tjedni plan je grupa treninga, npr. „Deload” ili „Ljeto”. Upiši naziv i označi treninge koje želiš premjestiti u njega. Trening kasnije možeš premjestiti i u uređivanju treninga.': 'A weekly plan is a group of workouts, e.g. \u201cDeload\u201d or \u201cSummer\u201d. Enter a name and tick the workouts you want to move into it. You can also move a workout later when editing it.',
  'Ruke dodatno': 'Extra arms', 'Zona 2': 'Zone 2', 'Duži kardio': 'Longer cardio', 'Kod kuće A': 'Home A', 'Kod kuće B': 'Home B', 'Kod kuće C': 'Home C', 'Kod kuće': 'At home', 'Prema opremi koju imaš doma': 'Based on the equipment you have at home',
  '15 planova za teretanu i plan za kod kuće': '15 gym plans and a home plan', 'Masa': 'Muscle', 'Gubitak masnoće': 'Fat loss', 'Održavanje': 'Maintenance', 'Kondicija': 'Conditioning', 'Mišićna masa': 'Muscle mass', 'Kondicija i zdravlje': 'Fitness and health',
  'Cijelo tijelo 3×, 8–12 ponavljanja, zadnja serija izolacija do otkaza. Svaki mišić 2–3× tjedno.': 'Full body 3×, 8\u201312 reps, last set of isolation exercises to failure. Every muscle 2\u20133× a week.', 'Gornji / donji dio': 'Upper / lower', 'Gornji/donji dio 2×. Više serija po mišiću nego na 3 dana.': 'Upper/lower 2×. More sets per muscle than the 3-day plan.',
  'Push / Pull / Noge + Gornji / Donji': 'Push / Pull / Legs + Upper / Lower', 'Push / Pull / Noge + Gornji / Donji. Najveći volumen, za iskusnije.': 'Push / Pull / Legs + Upper / Lower. Highest volume, for experienced lifters.', 'Push / Pull / Noge': 'Push / Pull / Legs',
  'Pon · Sri · Pet': 'Mon · Wed · Fri', 'Pon · Uto · Čet · Pet': 'Mon · Tue · Thu · Fri', 'Pon · Uto · Sri · Čet · Pet': 'Mon · Tue · Wed · Thu · Fri', 'Kako su složeni planovi': 'How the plans are built',
  'Dodaj u moje planove': 'Add to my plans', 'Postavi kao moj tjedni plan': 'Set as my weekly plan', 'Kartica Danas predlaže iz ovog plana': 'The Today card suggests from this plan',
  // programi
  'Program te vodi tjedan po tjedan: kad ide lakše, kad jače, a na kraju test i sažetak napretka. Propušten tjedan ne preskače, nego čeka.': 'A program guides you week by week: when to go easier, when harder, with a test and a progress summary at the end. A missed week is not skipped, it waits for you.',
  'Cilj': 'Goal', 'Dana tjedno': 'Days per week', 'Trajanje': 'Duration', '6 tj.': '6 wks', '8 tj.': '8 wks', '12 tj.': '12 wks', 'Spotter složi treninge za tvoj cilj': 'Spotter builds the workouts for your goal', 'tvoj plan iz Mojih treninga': 'your plan from My workouts',
  'Ponavljanja u gornjem dijelu raspona, kad ih stigneš, kile idu gore.': 'Reps in the upper part of the range; once you reach them, the weight goes up.', 'Na glavnim vježbama drži se donjeg dijela raspona ponavljanja i diži teže.': 'On the main lifts, stay at the lower end of the rep range and lift heavier.', 'Snagu drži, a kardio tjedno malo produži (npr. +10 min).': 'Keep your strength and add a little cardio each week (e.g. +10 min).', 'Snaga i kardio podjednako, bez žurbe s kilama.': 'Strength and cardio equally, no rush with the weights.',
  'Kreni ovaj tjedan': 'Start this week', 'Kreni danas': 'Start today', 'Uvod': 'Intro', 'Gradnja': 'Build', 'Gradnja +': 'Build +', 'Jače': 'Harder', 'Lakši tjedan': 'Deload week', 'Vrh': 'Peak', 'Test': 'Test', 'Promijeni broj dana': 'Change days per week', 'Prekini program': 'Stop program', 'Prekinuti program?': 'Stop the program?', 'Prekini': 'Stop',
  'iste serije · 3 ponavljanja u rezervi · upoznaj kile': 'same sets · 3 reps in reserve · get to know the weights', 'kila ili ponavljanje više nego prošli put · 2 u rezervi': 'more weight or one more rep than last time · 2 in reserve', '+1 serija na glavnim vježbama · 2 u rezervi': '+1 set on the main lifts · 2 in reserve', '+1 serija na glavnim, zadnja do otkaza': '+1 set on the main lifts, last one to failure', 'pola serija, iste kile · oporavak': 'half the sets, same weights · recovery', 'najteži tjedan: +1 serija i drop set na izolacijama': 'the hardest week: +1 set and a drop set on isolation exercises', 'zadnja serija glavnih vježbi do otkaza → novi rekordi': 'last set of the main lifts to failure \u2192 new records',
  'Program završen! 🏁': 'Program complete! 🏁', 'SNAGA OD PRVOG TJEDNA': 'STRENGTH SINCE WEEK 1', 'NAJVEĆI NAPREDAK': 'BIGGEST PROGRESS', 'ŠTO DALJE?': 'WHAT NEXT?', 'Kreni ispočetka (krug 2)': 'Start again (round 2)', 'Drugi program': 'Another program', 'Završi program': 'Finish program',
  // dodatni dan, test
  'Ovaj tjedan je sve dobro pokriveno. Ako ipak želiš trenirati, ovo je lagani dodatak koji neće smetati sutrašnjem treningu.': 'Everything is well covered this week. If you still want to train, this is a light extra that will not affect tomorrow\u2019s workout.', 'Prijedlog vježbi': 'Suggested exercises', 'Započni': 'Start',
  'Upiši rezultat za vježbe koje testiraš.': 'Enter results for the exercises you are testing.', '1 ponavljanje': '1 rep', 'Prije testa se dobro zagrij. Prazna polja se preskaču.': 'Warm up well before the test. Empty fields are skipped.', 'Težina (kg)': 'Weight (kg)', 'Proc. max': 'Est. max', 'Kalkulator': 'Calculator', 'Ako digneš X kg N puta, koliko puta digneš Y kg?': 'If you lift X kg N times, how many times can you lift Y kg?', 'Spremi test i izračunaj nove težine': 'Save the test and calculate new weights', 'X kg': 'X kg', 'N puta': 'N times', 'Y kg': 'Y kg'
});
/* nazivi mjeseci za datume */
const EN_MON = {siječnja: 'January', veljače: 'February', ožujka: 'March', travnja: 'April', svibnja: 'May', lipnja: 'June', srpnja: 'July', kolovoza: 'August', rujna: 'September', listopada: 'October', studenoga: 'November', studenog: 'November', prosinca: 'December', Siječanj: 'January', Veljača: 'February', Ožujak: 'March', Travanj: 'April', Svibanj: 'May', Lipanj: 'June', Srpanj: 'July', Kolovoz: 'August', Rujan: 'September', Listopad: 'October', Studeni: 'November', Prosinac: 'December'};
const EN_MS = {sij: 'Jan', velj: 'Feb', ožu: 'Mar', tra: 'Apr', svi: 'May', lip: 'Jun', srp: 'Jul', kol: 'Aug', ruj: 'Sep', lis: 'Oct', stu: 'Nov', pro: 'Dec'};
const trW = s => EN_D[s] || s; // jedna riječ ili naziv iz rječnika
const trList = s => s.split(/(\s*[,·]\s*)/).map(x => /^\s*[,·]\s*$/.test(x) ? x : trW(x.replace(/\s*\([^)]*\)$/, m => '') ) + (x.match(/\s*\([^)]*\)$/) || [''])[0]).join('');
const pl = (n, one, many) => (String(n).replace(',', '.') === '1' ? one : many);
EN_P.push(
  [/^(Ponedjeljak|Utorak|Srijeda|Četvrtak|Petak|Subota|Nedjelja), (\d+)\. (\S+)$/, (m, d, n, mo) => EN_D[d] + ', ' + n + ' ' + (EN_MON[mo] || mo)],
  [/^(Ponedjeljak|Utorak|Srijeda|Četvrtak|Petak|Subota|Nedjelja), (\d+)\. (\S+): uneseno (.+) · trening (.+)$/, (m, d, n, mo, a, b) => EN_D[d] + ', ' + n + ' ' + (EN_MON[mo] || mo) + ': eaten ' + a + ' · training ' + b],
  [/^(Siječanj|Veljača|Ožujak|Travanj|Svibanj|Lipanj|Srpanj|Kolovoz|Rujan|Listopad|Studeni|Prosinac) (\d{4})$/, (m, mo, y) => EN_MON[mo] + ' ' + y],
  [/^Bok, (.+)$/, 'Hi, $1'],
  [/^(\d+) (vježbi|vježbe|vježba)$/, (m, n) => n + ' ' + pl(n, 'exercise', 'exercises')],
  [/^zadnji put prije (\d+) (dana|dan)$/, (m, n) => 'last done ' + n + ' ' + pl(n, 'day', 'days') + ' ago'],
  [/^zadnji put (danas|jučer)$/, (m, d) => 'last done ' + (d === 'danas' ? 'today' : 'yesterday')],
  [/^još nije odrađen$/, 'not done yet'],
  [/^(\d+) (treninga|trening|treninzi) · (.+)$/, (m, n, x, f) => n + ' ' + pl(n, 'workout', 'workouts') + ' · ' + f],
  [/^(\d+) tj\. zaredom · razina (\d+)$/, '$1-week streak · level $2'],
  [/^(\d+) (rekorda|rekord|rekordi)$/, (m, n) => n + ' ' + pl(n, 'record', 'records')],
  [/^(.+) (\d+) %$/, (m, a, n) => (EN_D[a] ? EN_D[a] + ' ' + n + ' %' : m)],
  [/^(\d+) min · (\d+) (serija|serije) gotovo$/, (m, a, n) => a + ' min · ' + n + ' ' + pl(n, 'set', 'sets') + ' done'],
  [/^Sljedeća serija: (.+)$/, 'Next set: $1'],
  [/^Dodaj u (.+)$/, (m, x) => 'Add to ' + (EN_D[x.charAt(0).toUpperCase() + x.slice(1)] || x).toLowerCase()],
  [/^(\d+) od (\d+) (serija|serije)$/, '$1 of $2 sets'],
  [/^(Cilj )?(\d+) × ([\d–+]+) pon\.$/, (m, c, a, b) => (c ? 'Goal ' : '') + a + ' × ' + b + ' reps'],
  [/^(\d+) × ([\d–+]+) s$/, '$1 × $2 s'],
  [/^(Bronca|Srebro|Zlato|Platina|Dijamant) · do (Bronce|Srebra|Zlata|Platine|Dijamanta): (.+)$/, (m, a, b, x) => EN_D[a] + ' · to ' + ({Bronce: 'Bronze', Srebra: 'Silver', Zlata: 'Gold', Platine: 'Platinum', Dijamanta: 'Diamond'})[b] + ': ' + x],
  [/^Do (Bronce|Srebra|Zlata|Platine|Dijamanta): (.+?)( \(prema tvojoj tjelesnoj težini\))?$/, (m, b, x, t) => 'To ' + ({Bronce: 'Bronze', Srebra: 'Silver', Zlata: 'Gold', Platine: 'Platinum', Dijamanta: 'Diamond'})[b] + ': ' + x + (t ? ' (based on your body weight)' : '')],
  [/^(\d+)× odrađeno · zadnje prije (\d+) (dana|dan)$/, (m, a, n) => 'Done ' + a + '× · last ' + n + ' ' + pl(n, 'day', 'days') + ' ago'],
  [/^(.+): razina (\d+) od 100 · (.+)$/, (m, a, n, r) => trW(a) + ': level ' + n + ' of 100 · ' + trW(r)],
  [/^R(\d+)$/, 'L$1'], [/^(\d+) b\.$/, '$1 pts'],
  [/^od (\d+)\. (\d+)\.$/, 'from $1.$2.'],
  [/^VJEŽBA (\d+) OD (\d+)$/, 'EXERCISE $1 OF $2'],
  [/^· Prošli put: (.+)$/, '· Last time: $1'],
  [/^(.+) \(dodaj težinu\)$/, '$1 (add weight)'],
  [/^Korak kile: (.+)$/, 'Weight step: $1'],
  [/^(\d+) kcal$/, '$1 kcal'],
  [/^zadnje: (\d+)\. (\S+)$/, (m, d, mo) => 'last: ' + d + ' ' + (EN_MS[mo] || mo)],
  [/^(\d+)\. (sij|velj|ožu|tra|svi|lip|srp|kol|ruj|lis|stu|pro) (\d{4})$/, (m, d, mo, y) => d + ' ' + EN_MS[mo] + ' ' + y],
  [/^(\S+) · (Pon|Uto|Sri|Čet|Pet|Sub|Ned)$/, (m, mo, d) => (EN_MS[mo] || mo) + ' · ' + EN_D[d]],
  [/^Sva mjerenja \((\d+)\)$/, 'All measurements ($1)'],
  [/^(\d+(?:,\d+)?) (serija|serije), prošli tjedan (.+)\.$/, '$1 sets, last week $3.'],
  [/^(.+): (\d+(?:,\d+)?) (serija|serije) ovaj tjedan$/, (m, a, n) => trList(a).replace(' i ', ' and ') + ': ' + n + ' sets this week'],
  [/^(.+) i (.+): (\d+(?:,\d+)?) (serija|serije) ovaj tjedan$/, (m, a, b, n) => trW(a) + ' and ' + trW(b) + ': ' + n + ' sets this week'],
  [/^Sutra ti je (.+)\.$/, (m, d) => 'Tomorrow: ' + trW(d) + '.'],
  [/^Najslabija karika: (.+)$/, (m, a) => 'Weakest link: ' + trW(a)],
  [/^Najviše rada: (.+)$/, (m, a) => 'Most work: ' + a.split(', ').map(x => x.replace(/^(.+?) \(/, (q, w) => trW(w) + ' (')).join(', ')],
  [/^(Noge|Stražnja loža|Prsa|Ramena|Vučenje|Ruke) (\d+)$/, (m, a, n) => trW(a) + ' ' + n],
  [/^Prema tvojoj tjelesnoj težini \((.+)\)\. Bronca · Srebro · Zlato · Platina · Dijamant\.$/, 'Based on your body weight ($1). Bronze · Silver · Gold · Platinum · Diamond.'],
  [/^(\d+) min · (\d+) (serija|serije) · (.+)$/, '$1 min · $2 sets · $4'],
  [/^Gotovi planovi › (.+)$/, (m, a) => 'Ready-made plans › ' + trW(a)],
  [/^Gotov plan: (.+) · (\d) dana$/, (m, a, d) => 'Ready-made plan: ' + trW(a) + ' · ' + d + ' days'],
  [/^(\d) dana$/, '$1 days'],
  [/^(.+) · (\d) dana · (\d+) tjedana$/, (m, a, d, w) => trW(a) + ' · ' + d + ' days · ' + w + ' weeks'],
  [/^(.+) · (\d+) tjedana$/, (m, a, w) => trW(a) + ' · ' + w + ' weeks'],
  [/^Tjedan (\d+) od (\d+) · (.+)$/, (m, a, b, p) => 'Week ' + a + ' of ' + b + ' · ' + trW(p)],
  [/^Tjedan (\d+) · ([^:]+): (.+)$/, (m, a, p, x) => 'Week ' + a + ' · ' + trW(p) + ': ' + trW(x)],
  [/^(\d+) \/ (\d+) treninga ovaj tjedan · (.+)$/, (m, a, b, x) => a + ' / ' + b + ' workouts this week · ' + trW(x)],
  [/^PROGRAM · (.+) (\d) DANA$/, (m, a, d) => 'PROGRAM · ' + (trW(a.charAt(0) + a.slice(1).toLowerCase()) || a).toUpperCase() + ' ' + d + ' DAYS'],
  [/^(\d+)\. (.+?)( · \d+\. .+)*$/, (m) => m.split(' · ').map(x => x.replace(/^(\d+)\. (.+)$/, (q, n, p) => n + '. ' + trW(p))).join(' · ')],
  [/^(\d+(?:,\d+)?) % oporavljen$/, '$1% recovered'], [/^(\d+)% oporavljen$/, '$1% recovered'],
  [/^Procijenjeni max (.+)\. S (.+) otprilike (.+) ponavljanja\.$/, 'Estimated max $1. With $2 roughly $3 reps.'],
  [/^Tjedni cilj (\d+) od (\d+)(.*)$/, (m, a, b, r) => 'Weekly goal ' + a + ' of ' + b + r.replace(/Mjesečni cilj/g, 'Monthly goal').replace(/Dignuto ovaj tjedan/g, 'Lifted this week').replace(/Radne serije/g, 'Working sets').replace(/ od /g, ' of ')],
  [/^Avatar: (\S+), razina (\d+)$/, (m, a, n) => 'Avatar: ' + ({odmoran: 'rested', umoran: 'tired', pospan: 'sleepy', slavi: 'celebrating'}[a] || a) + ', level ' + n],
  [/^\+(\d+(?:,\d+)?) (.*)iznad cilja$/, '+$1 $2above goal']
);
/* engleski rječnik, dio 2: profil, postavke, značke, obavijesti, avatar, pomoć (23. 12.) */
Object.assign(EN_D, {
  'BETA': 'BETA', 'kg': 'kg', 'lb': 'lb', 'Od': 'From', 'Do': 'To', 'Datum': 'Date', 'Početak': 'Start time', 'Trajanje (min)': 'Duration (min)', 'Moje': 'Mine', 'Sve': 'All', 'Ostalo': 'Other', 'Pošalji': 'Send', 'Automatski': 'Automatic', 'Ručno': 'Manual', 'Bez': 'None', 'Blago': 'Mild', 'Jače': 'Harder', 'odabran': 'selected', 'uključen': 'on', 'uključena': 'on', 'isključene': 'off', 'isključen': 'off', 'nije upisan': 'not set', 'radne': 'working', 'Pon.': 'Reps', 'Po strani': 'Per side',
  // naknadni upis i treninzi iz kataloga
  'Za trening koji si odradio bez aplikacije. Odaberi trening, datum i vrijeme, pa upiši težine i ponavljanja.': 'For a workout you did without the app. Pick the workout, date and time, then enter the weights and reps.', 'Bez spremljenog treninga (dodajem vježbe sam)': 'No saved workout (I will add exercises myself)',
  'Full body': 'Full body', 'Cijelo tijelo A': 'Full body A', 'Cijelo tijelo B': 'Full body B', 'Cijelo tijelo C': 'Full body C', 'Gornji A': 'Upper A', 'Donji A': 'Lower A', 'Gornji B': 'Upper B', 'Donji B': 'Lower B', 'Push': 'Push', 'Pull': 'Pull',
  'Čučanj + potisak': 'Squat + press', 'Mrtvo + iznad glave': 'Deadlift + overhead', 'Čučanj + kosa klupa': 'Squat + incline', 'Snaga + zona 2': 'Strength + zone 2', 'Snaga + intervali': 'Strength + intervals', 'Snaga + duži kardio': 'Strength + longer cardio',
  'Lagani kardio · 35 min': 'Easy cardio · 35 min', 'Kardio · 20 min': 'Cardio · 20 min', 'Umjereno · 45 min': 'Moderate · 45 min', 'Cross': 'Cross', 'Cross · Zamah · Burpee · Skok na kutiju': 'Cross · Swing · Burpee · Box jump', 'Cross · neparne min medicinka, parne zgibovi': 'Cross · odd minutes medicine ball, even minutes pull-ups', 'Cross · na vrijeme': 'Cross · for time', 'Kod kuće bez opreme': 'At home, no equipment',
  // izbornik profila
  'Moj profil': 'My profile', 'avatar, značke, razina': 'avatar, badges, level', 'Društvo': 'Friends', 'Postavke': 'Settings', 'Pomoć i vodič': 'Help and guide', 'sprave, savjeti': 'machines, tips', 'Pošalji dojam ili grešku': 'Send feedback or a bug', 'aplikacija je u razvoju': 'the app is in development', 'Korisnici': 'Users', 'Prijave korisnika': 'User reports', 'Pravila privatnosti': 'Privacy policy',
  'Dodaj sliku': 'Add photo', 'Bez slike krug je u tvojoj boji s inicijalom. Sliku vidi i partner.': 'Without a photo, the circle shows your colour and initial. Your partner can see the photo too.', 'Nadimak': 'Nickname', 'početnik': 'beginner',
  // značke
  'Značke': 'Badges', 'Prvi korak': 'First step', 'Osvojena': 'Earned', 'Pun tjedan': 'Full week', 'Tone': 'Tonnes', 'Svestrani': 'All-rounder', 'Regruter': 'Recruiter', 'Sat i sekunda': 'Clockwork', 'Dodirni značku za detalje. Do 3 značke možeš istaknuti: vidi ih tvoj tim.': 'Tap a badge for details. You can feature up to 3 badges: your team sees them.', 'Sve značke': 'All badges',
  'Redovitost': 'Consistency', 'Niz': 'Streak', 'Vikend ratnik': 'Weekend warrior', 'Lovac na rekorde': 'Record hunter', 'Svoja težina na benchu': 'Body weight on the bench', 'Radna serija na benchu s tvojom tjelesnom težinom (žene 60 %)': 'A working set on the bench press with your body weight (women 60 %)',
  'Čučanj 1,5×': 'Squat 1.5×', 'Radna serija čučnja s 1,5× tvoje težine (žene 1×)': 'A working squat set with 1.5× your body weight (women 1×)', 'Mrtvo dizanje 2×': 'Deadlift 2×', 'Radna serija mrtvog dizanja s 2× tvoje težine (žene 1,25×)': 'A working deadlift set with 2× your body weight (women 1.25×)', 'Klub 100': '100 Club', '100 kg na benchu. Čisto za hvalisanje.': '100 kg on the bench. Purely for bragging rights.',
  'Navike': 'Habits', 'Ranoranilac': 'Early bird', 'Noćna ptica': 'Night owl', 'Kratko i jako': 'Short and hard', 'Izmjeren': 'Measured', 'Odrađen test dan': 'Completed a test day', 'Pametan odmor': 'Smart rest', 'Odrađen lakši tjedan': 'Completed a deload week', 'Na vagi': 'On the scale', 'Raznolikost': 'Variety', 'Ne preskačem noge': 'I never skip legs', 'Izazovi': 'Challenges', 'Društveno': 'Social', 'Dvojac': 'Duo', 'Pobjednik tjedna': 'Winner of the week', 'Razina': 'Level', 'Povratnik': 'Comeback',
  'Vratio se nakon 10+ dana pauze i odradio pun tjedan (3 treninga)': 'Came back after a 10+ day break and completed a full week (3 workouts)', 'Sramotne': 'Shameful', 'Kauč-krumpir': 'Couch potato', '10 dana zaredom bez treninga (godišnji odmor se ne računa)': '10 days in a row without training (holidays do not count)', 'Preskočio noge': 'Skipped legs', '4 tjedna zaredom trening bez ijedne vježbe za noge': '4 weeks in a row without a single leg exercise', 'Duh': 'Ghost', '3 puta započet pa odbačen trening': 'Started and then discarded a workout 3 times', 'Zaboravko': 'Forgetful', '3 puta zaboravio završiti trening': 'Forgot to finish a workout 3 times',
  'Skrivene': 'Hidden', 'Kad sat otkuca…': 'When the clock strikes…', 'Jedan dan u godini kad su svi za stolom.': 'One day of the year when everyone is at the table.', 'Dok drugi spavaju nakon slavlja…': 'While others sleep after the party…', 'Praznovjerni ne bi došli.': 'The superstitious would stay home.', 'Deset puta deset.': 'Ten times ten.',
  'Postavke avatara': 'Avatar settings', 'Avatar: dodirni': 'Avatar: tap', 'Niz: tjedni zaredom u kojima si ispunio tjedni cilj treninga. Jedan propušteni trening mjesečno pokriva džoker.': 'Streak: weeks in a row in which you hit your weekly training goal. One missed workout a month is covered by a joker.',
  // društvo
  'Ljudi s kojima treniraš i natječeš se.': 'People you train and compete with.', 'Partner': 'Partner', 'Tim': 'Team', 'natjecanje u bodovima, do 10 ljudi': 'a points competition, up to 10 people', 'Pozovi prijatelja': 'Invite a friend', 'poveznica na Spotter, ulazi bez čekanja': 'a link to Spotter, they get in without waiting',
  // postavke
  'Osnovni podaci': 'Basic info', 'cilj, iskustvo, dani, visina': 'goal, experience, days, height', 'Moj tjedni plan': 'My weekly plan', 'Moj gym i oprema': 'My gym and equipment', 'Jedinice i povećanje težine': 'Units and weight increments', 'Pločice i zagrijavanje': 'Plates and warm-up', 'Automatski odmor': 'Automatic rest', 'Nakon serije se sam pokrene odmor': 'Rest starts automatically after a set', 'Motivacija': 'Motivation', 'Obavijesti': 'Notifications', 'Avatar': 'Avatar', 'na početnoj i profilu': 'on the home screen and profile',
  'Godišnji odmor': 'Holiday', 'čuva niz dok si na odmoru': 'keeps your streak while you are away', 'Kardio, kalorije i prehrana': 'Cardio, calories and nutrition', 'Tjedni cilj kardija i kalorije': 'Weekly cardio goal and calories', 'uključena · upis hrane i barkod': 'on · food logging and barcode', 'Izgled i jezik': 'Appearance and language', 'Izgled: tema, boja, veličina teksta': 'Appearance: theme, colour, text size',
  'Privatnost i podaci': 'Privacy and data', 'Partner vidi moje osnovne podatke': 'My partner can see my basic info', 'Spol, dob i visina': 'Sex, age and height', 'Preuzmi sigurnosnu kopiju': 'Download a backup', 'JSON': 'JSON', 'Obriši račun': 'Delete account', 'Traži postavku, npr. odmor, kg, obavijesti': 'Search settings, e.g. rest, kg, notifications', 'Natrag na postavke': 'Back to settings',
  'Spol': 'Sex', 'Muško': 'Male', 'Žensko': 'Female', 'Datum rođenja': 'Date of birth', 'Visina (cm)': 'Height (cm)', 'Tjelesnu težinu upisuješ u kartici Tijelo kao mjerenje.': 'Log your body weight as a measurement in the Body tab.', 'Ciljevi': 'Goals', 'Odaberi jedan ili više. Prvi odabrani je glavni i prema njemu se slaže plan.': 'Choose one or more. The first one is the main goal and the plan is built around it.', 'Dana treninga tjedno': 'Training days per week', 'Iskustvo': 'Experience', 'Srednje': 'Intermediate', 'Napredno': 'Advanced', 'Početno': 'Beginner',
  'partnerov plan · 1 treninga': 'partner\u2019s plan · 1 workout', 'Bez plana': 'No plan', 'ne predlaži ništa': 'do not suggest anything', 'Automatski preuzmi partnerove planove za praznike i posebne tjedne (npr. Božićni tjedan)': 'Automatically take over your partner\u2019s plans for holidays and special weeks (e.g. Christmas week)',
  '+ Dodaj gym': '+ Add gym', 'Težine upisujem u': 'I enter weights in', 'Bučice': 'Dumbbells', 'kao ostalo (kg)': 'same as the rest (kg)', 'uvijek u lb': 'always in lb', 'Statistiku prikazuj u': 'Show statistics in', 'Za koliko se povećava težina': 'Weight increment', '2,5 kg (bučice 2)': '2.5 kg (dumbbells 2)', '1,25 kg (bučice 1)': '1.25 kg (dumbbells 1)',
  'Pojedinu vježbu možeš prebaciti u drugu jedinicu kad dodirneš njenu sliku (Jedinica za ovu vježbu).': 'You can switch a single exercise to another unit by tapping its image (Unit for this exercise).', 'Radna težina (kg)': 'Working weight (kg)', 'Šipka (kg)': 'Bar (kg)', 'Na svaku stranu šipke:': 'On each side of the bar:', 'Pločice': 'Plates',
  'Dvije serije su dovoljne. Ako je radna težina velika, dodaj još jednu oko 85 % s 1–2 ponavljanja.': 'Two sets are enough. If the working weight is heavy, add one more at about 85 % for 1\u20132 reps.', 'Automatski odmor isključen': 'Automatic rest is off',
  // obavijesti
  'Što želiš primati': 'What you want to receive', 'Prvi i drugi trening': 'First and second workout', 'Dok još nemaš nijedan trening: najviše 3 puta u prvih 10 dana. Nakon prvog treninga jednom podsjetnik za drugi, 2–10 dana poslije. U 18:00.': 'While you have no workouts yet: at most 3 times in the first 10 days. After your first workout, one reminder for the second, 2\u201310 days later. At 18:00.',
  'Podsjetnik na trening': 'Workout reminder', 'Na dane iz tvog plana, sat prije nego obično kreneš. Ne dolazi ako si taj dan već trenirao.': 'On your plan days, an hour before you usually start. Not sent if you have already trained that day.', 'U 20:30, ako danas još ništa nisi upisao (najviše 3 puta tjedno, samo ako koristiš Prehranu).': 'At 20:30 if you have not logged anything today (at most 3 times a week, only if you use Nutrition).',
  'Povratak nakon pauze': 'Back after a break', 'Jednom, kad prođe 7 dana bez treninga.': 'Once, after 7 days without training.', 'Niz u opasnosti': 'Streak at risk', 'Nedjelja u 18:00, ako ti za tjedni cilj fali jedan trening.': 'Sunday at 18:00, if you are one workout short of your weekly goal.', 'U podne na dane izazova, ako ga imaš uključenog.': 'At noon on challenge days, if you have it turned on.',
  'Partner i tim': 'Partner and team', 'Kad kum ili netko iz tima završi trening (najviše 2 dnevno).': 'When your partner or someone on your team finishes a workout (at most 2 a day).', 'Nedjelja u 20:00: treninzi, rekordi i vrijeme u tjednu.': 'Sunday at 20:00: workouts, records and time for the week.', 'Vrijeme podsjetnika': 'Reminder time', 'Najviše jedna obavijest dnevno (osim partnera i tima) i ništa između 22:00 i 8:00.': 'At most one notification a day (except partner and team) and nothing between 22:00 and 8:00.', 'Pošalji probnu obavijest': 'Send a test notification',
  // avatar
  'Muški': 'Male', 'Ženski': 'Female', 'Boja kože': 'Skin tone', 'svijetla': 'light', 'srednja': 'medium', 'tamnija': 'darker', 'tamna': 'dark', 'Frizura': 'Hairstyle', 'Šiljasta': 'Spiky', 'Kratka': 'Short', 'Duga': 'Long', 'Rep': 'Ponytail', 'Boja kose': 'Hair colour', 'crna': 'black', 'smeđa': 'brown', 'plava': 'blonde', 'crvena': 'red', 'tirkizna': 'teal',
  'Zezancija kad ne treniraš': 'Teasing when you skip training', 'Blagdanski izgled': 'Holiday look', 'Kapa, šal, snijeg i zimske animacije od 1. 12. do 6. 1.': 'Hat, scarf, snow and winter animations from 1 Dec to 6 Jan.', 'Savjeti o aplikaciji': 'App tips', '„Jesi li znao…” za funkcije koje još nisi probao': '\u201cDid you know…\u201d for features you have not tried yet', 'Prikaži na početnoj': 'Show on the home screen', 'Inače je avatar samo na tvom profilu': 'Otherwise the avatar is only on your profile', 'Veliki avatar': 'Large avatar', 'Inače je na početnoj manji, u jednom redu s porukom': 'Otherwise it is smaller on the home screen, in one row with the message',
  // dnevni izazov i odmor
  'Kratki trening doma bez opreme. Vježbe se biraju prema oporavku: preskaču se umorni mišići i oni koje sutra treniraš u teretani.': 'A short home workout without equipment. Exercises are picked by recovery: tired muscles and the ones you train at the gym tomorrow are skipped.', 'Kada': 'When', 'Dane bez teretane': 'Days without the gym', 'Biram dane sam': 'I choose the days', 'Dani izazova:': 'Challenge days:', 'Što želim': 'What I want', 'Mješovito': 'Mixed', 'Core i mobilnost': 'Core and mobility', 'Gornji dio': 'Upper body',
  'Mješovito: izmjenjuju se noge, core i mobilnost te gornji dio.': 'Mixed: legs, core and mobility, and upper body take turns.', '5 min': '5 min', '10 min': '10 min', '15 min': '15 min', 'Mjesto: doma, bez opreme. Izazovi s bučicama i gumama dolaze s novim vježbama.': 'Place: at home, no equipment. Challenges with dumbbells and bands are coming with new exercises.',
  'Upiši kad si na odmoru. Tjedni u kojima si na odmoru barem 3 dana ne prekidaju niz, a ni dnevni izazov se tih dana ne računa.': 'Enter when you are on holiday. Weeks with at least 3 holiday days do not break your streak, and the daily challenge does not count on those days.', 'Dodaj odmor': 'Add holiday',
  // pomoć
  'Sprave i vježbe': 'Machines and exercises', 'kako se namješta, mišići, česte greške': 'setup, muscles, common mistakes', 'Rječnik pojmova': 'Glossary', 'serija, drop set, RPE, deload, AMRAP…': 'set, drop set, RPE, deload, AMRAP…', 'Što je novo': 'What\u2019s new', 'zadnje promjene u aplikaciji': 'latest changes in the app', 'Prođi vodič ponovno': 'Take the tour again', '5 koraka kroz aplikaciju': '5 steps through the app', 'Savjeti za prvi put': 'First-time tips', 'kratki vodič kad prvi put otvoriš trening, prehranu, WOD…': 'a short guide the first time you open a workout, nutrition, WOD…', 'Savjeti': 'Tips', 'kratki popis korisnih funkcija': 'a short list of useful features',
  'Prijedlozi i prijave grešaka': 'Suggestions and bug reports', 'Dodaj na početni zaslon': 'Add to home screen', 'Spotter kao aplikacija na mobitelu': 'Spotter as an app on your phone', 'Prijedlozi i greške': 'Suggestions and bugs', 'Nova prijava': 'New report', 'Spotter je u razvoju': 'Spotter is in development', 'i tvoj dojam ga oblikuje. Piši kratko i slobodno: greška, ideja, što ti smeta ili što ti se sviđa.': 'and your feedback shapes it. Write freely and briefly: a bug, an idea, what bothers you or what you like.',
  'Kod greške pomaže: što si radio i što se dogodilo.': 'For a bug it helps to say what you did and what happened.', 'Greška': 'Bug', 'Prijedlog': 'Suggestion', 'Uz prijavu se šalju tvoj nadimak, e-mail, verzija aplikacije i vrsta uređaja, da te možemo kontaktirati i lakše pronaći grešku.': 'Your nickname, email, app version and device type are sent with the report so we can contact you and find the bug more easily.',
  'Statistika korištenja (30 dana)': 'Usage statistics (30 days)', 'Greške u aplikaciji': 'App errors', 'Nitko ne čeka odobrenje.': 'Nobody is waiting for approval.', 'Odobren': 'Approved', 'zadnji put u aplikaciji:': 'last in the app:', 'nema podatka': 'no data', 'Još nema prijava.': 'No reports yet.', 'Odjaviti se?': 'Sign out?', 'Podaci ostaju spremljeni na tvom računu.': 'Your data stays saved in your account.',
  'Iz označenog plana kartica na početnoj predlaže trening na redu. Ako trening u nazivu ima dan (npr. „Ponedjeljak” ili „(pon)”), prijedlog prati dane u tjednu.': 'The home card suggests the next workout from the selected plan. If a workout has a day in its name (e.g. \u201cMonday\u201d or \u201c(mon)\u201d), the suggestion follows the days of the week.',
  'Svaka radna serija daje 10 bodova glavnim i 5 bodova pomoćnim mišićima. Novi rekord donosi +25 bodova (jednom po vježbi u treningu). Po treningu se za svaki mišić broji najviše 20 serija, a bodovi se zbrajaju u razinu.': 'Each working set gives 10 points to the main muscles and 5 to the secondary ones. A new record adds +25 points (once per exercise in a workout). Per workout, at most 20 sets count for each muscle, and the points add up to your level.'
});
EN_P.push(
  [/^Razina (\d+) · (\S+) · niz (\d+) (tjedana|tjedan|tjedna)$/, (m, a, r, n) => 'Level ' + a + ' · ' + trW(r) + ' · ' + n + '-week streak'],
  [/^Razina (\d+) od 100 · (\S+)\. (.+)$/, (m, a, r) => 'Level ' + a + ' of 100 · ' + trW(r) + '. It grows with points from working sets. Muscle levels are in Body › Levels.'],
  [/^Razina (\d+) · (\S+)\. Mišići i odjeća rastu s treninzima, a raspoloženje prati oporavak\.$/, (m, a, r) => 'Level ' + a + ' · ' + trW(r) + '. Muscles and outfit grow with your workouts, and the mood follows your recovery.'],
  [/^Spotter skor · (.+)$/, (m, a) => 'Spotter score · ' + trW(a)],
  [/^Tajna · (\S+) (\d{4})$/, (m, mo, y) => 'Secret · ' + (EN_MON[mo.charAt(0).toUpperCase() + mo.slice(1)] || mo) + ' ' + y],
  [/^(Bronca|Srebro|Zlato|Dijamant): (.+)$/, (m, t, x) => trW(t) + ': ' + x
    .replace(/^(\d+) (treninga|trening)$/, (q, n) => n + ' ' + pl(n, 'workout', 'workouts'))
    .replace(/^(\d+) tjedana zaredom ispunjen tjedni cilj$/, '$1 weeks in a row hitting the weekly goal')
    .replace(/^(\d+) treninga u istom tjednu$/, '$1 workouts in the same week')
    .replace(/^(\d+) treninga vikendom$/, '$1 weekend workouts')
    .replace(/^Prvi osobni rekord$/, 'First personal record')
    .replace(/^(\d+) tona ukupno dignuto$/, '$1 tonnes lifted in total')
    .replace(/^(\d+) trening započet prije (\d+) h$/, '$1 workout started before $2:00')
    .replace(/^(\d+) trening započet od (\d+) h$/, '$1 workout started from $2:00')
    .replace(/^(\d+) treninga do (\d+) min s barem (\d+) radnih serija$/, '$1 workouts under $2 min with at least $3 working sets')
    .replace(/^(\d+) mjerenja tijela$/, '$1 body measurements')
    .replace(/^(\d+) treninga s nogama$/, '$1 workouts with legs')
    .replace(/^(\d+) različitih vježbi$/, '$1 different exercises')
    .replace(/^(\d+) minuta kardija$/, '$1 minutes of cardio')
    .replace(/^Prvi WOD$/, 'First WOD')
    .replace(/^(\d+) dana dnevnog izazova$/, '$1 daily challenge days')
    .replace(/^(\d+) zajedničkih treninga$/, '$1 workouts together')
    .replace(/^(\d+) pobjeda u tjednom poretku tima$/, '$1 win in the weekly team ranking')
    .replace(/^Doveo (\d+) prijatelja u Spotter ili tim$/, 'Brought $1 friends to Spotter or a team')
    .replace(/^Razina (\d+)$/, 'Level $1')],
  [/^povezan: (.+) · zajednički treninzi i upis za oboje$/, 'linked: $1 · shared workouts and logging for both'],
  [/^partner (.+) · tim · pozovi$/, 'partner $1 · team · invite'],
  [/^(\d+) čeka$/, '$1 waiting'],
  [/^verzija (.+)$/, 'version $1'],
  [/^(\d+) min tjedno · kalorije (isključene|uključene)$/, (m, n, s) => n + ' min a week · calories ' + (s === 'isključene' ? 'off' : 'on')],
  [/^(Svijetla|Tamna|Automatski) · (\S+) · Hrvatski$/, (m, t, c) => ({Svijetla: 'Light', Tamna: 'Dark', Automatski: 'Automatic'})[t] + ' · ' + trW(c.toLowerCase()).replace(/^./, x => x.toUpperCase()) + ' · English'],
  [/^(\d+) (treninga|trening)$/, (m, n) => n + ' ' + pl(n, 'workout', 'workouts')],
  [/^(.+) · (.+) · tjedni plan$/, '$1 · $2 · weekly plan'], [/^(.+) · tjedni plan$/, '$1 · weekly plan'],
  [/^([A-ZČĆŽŠĐ][^·]+)( · [A-ZČĆŽŠĐ][^·]+)+$/, m => m.split(' · ').map(x => EN_D[x] || x).join(' · ')],
  [/^· obično kreneš oko (\S+), pa javimo sat ranije$/, '· you usually start around $1, so we remind you an hour earlier'],
  [/^Svi korisnici \((\d+)\)$/, 'All users ($1)'],
  [/^(.+) · prijava (.+)$/, '$1 · signed up $2'],
  [/^Uto, Čet, Sub$/, 'Tue, Thu, Sat'],
  [/^((?:Pon|Uto|Sri|Čet|Pet|Sub|Ned)(?:, )?)+$/, m => m.split(', ').map(x => EN_D[x] || x).join(', ')],
  [/^\((\d+)\)\. Dodaj čučanj ili nožni potisak u jedan trening tjedno\.$/, '($1). Add squats or leg press to one workout a week.'],
  [/^(\d+(?:,\d+)?) (serija|serije) ovaj tjedan, (\d+(?:,\d+)?) još u planu · cilj (\d+)\+(.*)$/, (m, a, s, b, c, r) => a + ' sets this week, ' + b + ' more planned · goal ' + c + '+' + r.replace(' · radi se prekosutra, zato lakše', ' · trained the day after tomorrow, so lighter')]
);
Object.assign(EN_D, {
  'Tjedni plan je grupa treninga, npr. „Deload” ili „Ljeto”. Upiši naziv i označi treninge koje želiš premjestiti u njega. Trening kasnije možeš premjestiti i u uređivanju treninga (polje Plan).': 'A weekly plan is a group of workouts, e.g. \u201cDeload\u201d or \u201cSummer\u201d. Enter a name and tick the workouts you want to move into it. You can also move a workout later when editing it (Plan field).',
  'Kako su složeni gotovi planovi Planovi prate znanstvene smjernice, a ne nečije osobno mišljenje: • rast mišića: 10–20 serija tjedno po mišiću (meta-analiza Schoenfeld i sur., 2017), svaki mišić barem 2× tjedno (Schoenfeld i sur., 2016) • snaga: teže serije 3–6 ponavljanja i duži odmori (ACSM, 2009) • održavanje: dovoljna je otprilike trećina volumena (Bickel i sur., 2011) • kondicija i zdravlje: 150–300 min kardija i snaga 2× tjedno (WHO, 2020) Važno: plan je polazna točka, a ne čarobna formula. Prilagodi ga svom tijelu, iskustvu i eventualnim ozljedama. Za rezultate su jednako važni prehrana (dovoljno proteina), san i redovitost, a napredak se vidi kroz mjesece. Ako imaš zdravstvenih tegoba, prvo se posavjetuj s liječnikom.': 'How the ready-made plans are built The plans follow scientific guidelines, not anyone\u2019s personal opinion: \u2022 muscle growth: 10\u201320 sets per muscle per week (meta-analysis by Schoenfeld et al., 2017), each muscle at least 2× a week (Schoenfeld et al., 2016) \u2022 strength: heavier sets of 3\u20136 reps and longer rests (ACSM, 2009) \u2022 maintenance: about a third of the volume is enough (Bickel et al., 2011) \u2022 fitness and health: 150\u2013300 min of cardio and strength training 2× a week (WHO, 2020) Important: a plan is a starting point, not a magic formula. Adapt it to your body, experience and any injuries. Nutrition (enough protein), sleep and consistency matter just as much for results, and progress shows over months. If you have health problems, talk to a doctor first.',
  'Sutra ti je': 'Tomorrow you have', ', pa izbjegavam mišiće koje on gađa. Biram mišiće koji su odmorni i ovaj tjedan imaju najmanje serija, računajući i treninge koji te još čekaju.': ', so I avoid the muscles it targets. I pick muscles that are rested and have the fewest sets this week, counting the workouts still ahead of you.',
  'znači pravi maksimum (samo s čuvarom). Sigurnija opcija je težina s kojom možeš 3–8 ponavljanja do otkaza: iz toga se procijeni maksimum. Za biceps i triceps radi samo test ponavljanja (8–12 do otkaza), ne pravi maksimum.': 'means a true max (only with a spotter). A safer option is a weight you can do for 3\u20138 reps to failure: the max is estimated from that. For biceps and triceps only do a rep test (8\u201312 to failure), not a true max.',
  'Iz označenog plana kartica na početnoj predlaže trening na redu. Ako trening u nazivu ima dan (npr. „Ponedjeljak” ili „(pon)”), prijedlog prati dane; inače predlaže onaj koji najdulje nisi radio.': 'The home card suggests the next workout from the selected plan. If a workout has a day in its name (e.g. \u201cMonday\u201d or \u201c(mon)\u201d), the suggestion follows the days; otherwise it suggests the one you have not done for the longest.',
  'Upiši koje bučice, pločice i sprave tvoja teretana ima. Prijedlozi težine tada idu samo na težine koje stvarno postoje, a zamjene i „Samo moj gym” na sprave koje imaš.': 'Enter which dumbbells, plates and machines your gym has. Weight suggestions then only use weights that actually exist, and swaps and \u201cOnly my gym\u201d only use machines you have.',
  'Sretan Božić!': 'Merry Christmas!', 'Tjedni izvještaj': 'Weekly report', '3 day split': '3 day split'
});
/* ---------- rendering: shell ---------- */
/* ---------- anonimna statistika korištenja (#26): samo naziv funkcije i broj, bez korisnika ---------- */
/* bilježenje grešaka: anonimno (poruka, mjesto u kodu, verzija, ekran, preglednik), najviše 8 po otvaranju */
const ErrLog = {n: 0, seen: new Set(),
  send(msg, src, line, stack) { try {
    msg = String(msg || '').slice(0, 400); if (!msg || /^Script error\.?$/i.test(msg) || /ResizeObserver loop|extension:\/\/|AbortError|NotAllowedError|The user aborted|Load failed|Failed to fetch|NetworkError/i.test(msg + ' ' + (src || '') + ' ' + (stack || ''))) return;
    if (src && !String(src).includes(location.host) && !/app\.js|data\.js/.test(src)) return;
    const k = msg + '|' + line; if (this.seen.has(k) || this.n >= 8) return; this.seen.add(k); this.n++;
    if (typeof Cloud === 'undefined' || !Cloud.sb || !Cloud.user || localStorage.getItem('__cfg')) return;
    const scr = S && S.active && S.active.open ? 'trening' : (S && S.tab) || ''; const ua = (navigator.userAgent.match(/(iPhone|iPad|Android [0-9.]+|Windows|Mac OS X [0-9_]+)/) || [''])[0] + ' · ' + (navigator.userAgent.match(/(CriOS|FxiOS|Edg|Chrome|Firefox|Safari)\/[0-9]+/) || [''])[0] + (matchMedia('(display-mode: standalone)').matches ? ' · PWA' : '');
    Cloud.sb.rpc('log_error', {p: {msg, src: String(src || '').split('/').pop(), line: line || '', stack: String(stack || '').slice(0, 1500), ver: APP_VERSION, scr, ua}}).then(() => {}, () => {});
  } catch (e) {} },
  soft(e, where) { try { this.send('[' + where + '] ' + (e && e.message ? e.message : String(e)), 'app.js', where, e && e.stack); } catch (x) {} }};
window.addEventListener('error', ev => ErrLog.send(ev.message, ev.filename, ev.lineno, ev.error && ev.error.stack));
window.addEventListener('unhandledrejection', ev => { const r = ev.reason; ErrLog.send(r && r.message ? r.message : String(r), r && r.stack ? (r.stack.match(/\/([a-z]+\.js)/) || [, 'app.js'])[1] : '', '', r && r.stack); });
const Usage = {
  hit(k) { try { const a = ls.get('tl_usage', {}) || {}; a[k] = (a[k] || 0) + 1; ls.set('tl_usage', a); const u = ls.get('tl_used', {}) || {}; if (!u[k]) { u[k] = 1; ls.set('tl_used', u); } } catch (e) {} },
  async flush() { const a = ls.get('tl_usage', {}) || {}; if (!Object.keys(a).length || !navigator.onLine || !Cloud.user || S.offline) return; ls.set('tl_usage', {}); try { const {error} = await Cloud.sb.rpc('track_usage', {p_events: a}); if (error) throw error; } catch (e) { const b = ls.get('tl_usage', {}) || {}; for (const k in a) b[k] = (b[k] || 0) + a[k]; ls.set('tl_usage', b); } }
};
setInterval(() => Usage.flush(), 5 * 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Usage.flush(); });
function setTab(t) { Usage.hit('tab_' + t); S.tab = t; S.plansView = false; S.editPlans = false; S.foodEdit = false; ls.set('tl_tab', t); render(); window.scrollTo(0, 0); }
document.querySelectorAll('#nav button[data-t]').forEach(b => b.onclick = () => setTab(b.dataset.t));
document.getElementById('navplus').onclick = () => plusMenu();
const gearBtn = k => k ? `<button class="tgear" id="tgear" data-g="${k}" aria-label="Postavke ove kartice">${ico('gear', 20)}</button>` : '';
function topBar(title, gear) {
  const p = prof();
  return `<div class="top"><div style="flex:1"><span class="wm">SPOTTER</span><h1>${esc(title)} <button class="betab" data-beta aria-label="Aplikacija je u razvoju: pošalji dojam ili grešku">BETA</button></h1></div>${gearBtn(gear)}<span id="obx" class="xs" data-tip="Promjene su spremljene na mobitelu i čekaju signal. Pošalju se same čim se veza vrati." style="${Outbox.count() ? '' : 'display:none;'}color:var(--mut);margin-right:4px">⟳ ${Outbox.count()}</span>${S.offline ? '<span class="xs" style="color:var(--mut);margin-right:6px">offline</span>' : ''}${avatar(p, 'av', 'pbtn', ((S.pendingN || 0) + (S.fbN || 0)) || '')}</div>`;
}
function bindTop() { const b = $('#pbtn'); if (b) b.onclick = profileMenu; document.querySelectorAll('[data-beta]').forEach(x => x.onclick = () => feedbackModal()); const bg = $('#betago'), bo = $('#betaok'); const bs = async () => { const p = prof(); p.betaSeen = true; await saveProf(p); }; if (bg) bg.onclick = async () => { await bs(); feedbackModal(); }; if (bo) bo.onclick = async () => { await bs(); render(); }; const g = $('#tgear'); if (g) g.onclick = () => (S.fromGear = true, {train: () => settingsModal('Trening'), food: () => foodSetModal(), prog: () => cardioSetModal()})[g.dataset.g](); }
function render() {
  document.body.dataset.area = S.active && S.active.open ? 'train' : S.tab === 'hist' ? 'prog' : S.tab || 'train';
  { const p = prof(); if (!document.getElementById('bgfx') || (p && p.bgs && p.bgs !== document.documentElement.dataset.bg)) applyBg(p && p.bgs); }
  { const p = prof(); if (p && p.txt && p.txt !== ls.get('tl_txt', 'n')) applyText(p.txt); if (p && p.exLang && p.exLang !== exLang()) { ls.set('tl_exlang', p.exLang); rebuildEx(); } const c = p && p.color ? p.color : COLORS[0]; document.documentElement.style.setProperty('--acc', c); document.documentElement.style.setProperty('--on', onCol(c)); applyTheme(p && p.theme); document.documentElement.style.setProperty('--acct', accText(c)); }
  const fOn = S.pid && Food.on(); if (S.tab === 'food' && !fOn) S.tab = 'train';
  { const hb = $('#nav button[data-t=hist]'), fb = $('#nav button[data-t=food]'); if (hb) hb.style.display = fOn ? 'none' : ''; if (fb) fb.style.display = fOn ? '' : 'none'; }
  document.querySelectorAll('#nav button[data-t]').forEach(b => b.classList.toggle('on', (b.dataset.t === S.tab || (fOn && S.tab === 'hist' && b.dataset.t === 'prog')) && !(S.active && S.active.open)));
  $('#nav').style.display = S.active && S.active.open ? 'none' : ''; document.body.classList.toggle('nonav', !!(S.active && S.active.open));
  if (!S.pid) return renderOnboard();
  if (S.active && S.active.open) return renderActive();
  ({train: renderTrain, hist: renderHist, body: renderBody, prog: renderProg, food: renderFood})[S.tab]();
  if (S.active && !S.active.open) { /* 23. 12. (Manuel): spušteni trening pluta na vrhu svake kartice */
    const A0 = S.active, mn = Math.max(0, Math.round((Date.now() - A0.start) / 60000)), ns = (A0.entries || []).reduce((n, e) => n + (e.sets || []).filter(x => x.done && x.t !== 'w').length, 0);
    const bar = document.createElement('div'); bar.id = 'resbar'; bar.className = 'resbar';
    bar.innerHTML = `<button class="rmain" aria-label="${esc('Nastavi trening ' + (A0.name || ''))}"><span class="rdot" aria-hidden="true"></span><span class="rtx"><b>${esc((A0.name || 'Trening').replace(/ \(.*\)$/, ''))}</b><span>${mn} min · ${plural(ns, 'serija', 'serije', 'serija')} gotovo</span></span><span class="rgo">Nastavi</span></button><button class="rx" aria-label="Odbaci trening">${ico('x', 16)}</button>`;
    bar.querySelector('.rmain').onclick = () => { S.active.open = true; render(); window.scrollTo(0, 0); };
    bar.querySelector('.rx').onclick = () => confirmBox('Odbaci trening?', 'Ništa iz ovog treninga neće biti spremljeno.', 'Odbaci', discardActive, true);
    const app = $('#app'), wr = app && app.querySelector('.wrap'); if (wr) wr.prepend(bar); else if (app) app.prepend(bar);
  }
  if (S._lt !== S.tab) { const ord = ['train', 'food', 'hist', 'prog', 'body'], dir = S._lt ? (ord.indexOf(S.tab) > ord.indexOf(S._lt) ? 1 : -1) : 0; S._lt = S.tab; const wr = document.querySelector('#app .wrap'); if (wr && !animRed()) { wr.style.setProperty('--tx', dir * 18 + 'px'); [...wr.children].slice(0, 10).forEach((c, i) => c.style.setProperty('--i', i)); wr.classList.add('tabin'); setTimeout(() => wr.classList.remove('tabin'), 900); } }
  { const t = {food: 'food', body: 'body', prog: 'prog'}[S.tab]; if (t && !S.homeEdit) tipMaybe(t, 900); }
  if (fOn && S.tab === 'hist') { const w = document.querySelector('#app .wrap'); if (w) { w.insertAdjacentHTML('afterbegin', progSeg('hist').replace('class="seg"', 'class="seg" style="margin-bottom:12px"')); bindPm(); } }
  bindTop();
  if (S.tab === 'train') tourMaybe();
}

/* ---------- onboarding / profiles ---------- */
const OB = {step: 0, name: '', sex: '', birth: '', height: '', weight: '', exp: '', goal: '', goals: [], days: 3, start: {}};
const SEXN = {m: 'Muško', f: 'Žensko'}, EXPN = {beg: 'Početnik (do 1 godine)', mid: 'Srednje (1–3 godine)', adv: 'Napredno (3+ godine)'}, GOALN = {mass: 'Mišićna masa', str: 'Snaga', cut: 'Gubitak masnoće', fit: 'Kondicija i zdravlje', keep: 'Održavanje'};
const ageOf = b => { if (!b) return null; const d = pdate(b), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; };
function obSeg(k, opts) { return `<div class="seg" style="flex-wrap:wrap">${opts.map(([v, l]) => `<button type="button" data-ob="${k}" data-v="${v}" class="${String(OB[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`; }
function basicsFields(o) {
  return `<label class="sm mut">Spol</label>${obSeg('sex', [['m', 'Muško'], ['f', 'Žensko']])}
  <label class="sm mut" for="obb">Datum rođenja</label><input class="in" id="obb" type="date" max="${dstr(new Date())}" value="${esc(o.birth || '')}"><div style="height:10px"></div>
  <div class="row"><div style="flex:1"><label class="sm mut" for="obh">Visina (cm)</label><input class="in" id="obh" inputmode="decimal" value="${esc(o.height || '')}"></div>
  <div style="flex:1"><label class="sm mut" for="obw">Tjelesna težina (kg)</label><input class="in" id="obw" inputmode="decimal" value="${esc(o.weight || '')}"></div></div>`;
}
function readBasics() {
  const g = id => document.getElementById(id);
  if (g('obb')) OB.birth = g('obb').value; if (g('obh')) OB.height = g('obh').value; if (g('obw')) OB.weight = g('obw').value;
  const h = num(OB.height), w = num(OB.weight), a = ageOf(OB.birth);
  if (OB.height && (h == null || h < 100 || h > 250)) return 'Visina izgleda pogrešno (cm).';
  if (OB.weight && (w == null || !(w > 0) || w > 300)) return 'Tjelesna težina mora biti između 0 i 300 kg.';
  if (OB.birth && (a == null || a > 100)) return 'Datum rođenja izgleda pogrešno.'; if (OB.birth && a < 16) return 'Spotter je namijenjen osobama od 16 godina naviše.';
  return null;
}
function renderOnboard() {
  $('#nav').style.display = 'none';
  const dots = `<div class="row" style="gap:6px;margin:0 0 14px">${[1, 2, 3, 4, 5].map(i => `<span style="flex:1;height:4px;border-radius:2px;background:${i <= OB.step ? 'var(--acc)' : 'var(--line)'}"></span>`).join('')}</div>`;
  const head = `<div class="wrap" style="padding-top:30px"><div style="margin-bottom:10px">${LOGO.replace('class="logo"', 'class="logo" style="width:48px;height:48px"')}</div>${dots}`;
  let body = '';
  if (OB.step === 0) { $('#app').innerHTML = `<div class="wrap wel"><div class="weltx" role="group" aria-label="Veličina slova"><span>Veličina slova</span>${[['n', 'Normalno', 15], ['v', 'Veće', 19], ['x', 'Najveće', 23]].map(([k, l, z]) => `<button data-obtxt="${k}" class="${ls.get('tl_txt', 'n') === k ? 'on' : ''}" aria-label="${l}" aria-pressed="${ls.get('tl_txt', 'n') === k}" style="font-size:${z}px">A</button>`).join('')}</div><div class="welh">${LOGO.replace('class="logo"', 'class="logo" style="width:64px;height:64px"')}<h1>Spotter</h1><p>Dnevnik treninga koji misli umjesto tebe.</p></div>
    <h2 class="welt">Sve za teretanu i prehranu na jednom mjestu</h2>
    <div class="welg">${[['trend', 'Predlaže težinu', 'Za svaku seriju zna koliko staviti idući put.'], ['list', 'Gotovi planovi', 'Masa, snaga, mršavljenje, kod kuće. Ili složi svoj.'], ['flame', 'Prehrana i barkod', 'Kalorije i proteini, skeniraj proizvod iz dućana.'], ['body', 'Mišići u bojama', 'Vidiš što si radio, a što se još odmara.'], ['user', 'Avatar koji raste', 'Tvoj lik jača s tobom i daje savjete.'], ['star', 'Dnevni izazov', '10 minuta doma, niz i značke.'], ['trophy', 'Tim i partner', 'Tjedni bodovi s prijateljima, trening u paru.'], ['gauge', 'Napredak i rekordi', 'Grafovi, razine, slike za dijeljenje.']].map(([i, a, b]) => `<div class="welc"><span class="weli">${ico(i, 20)}</span><b>${a}</b><span>${b}</span></div>`).join('')}</div>
    <button class="btn p w welgo" id="obstart">Kreni</button><p class="xs mut" style="text-align:center;margin-top:10px">Besplatno · bez reklama · u razvoju (BETA). <a href="#" id="oblo" style="color:var(--mut)">Odjava</a></p></div>`;
    document.querySelectorAll('[data-obtxt]').forEach(b => b.onclick = () => { applyText(b.dataset.obtxt); renderOnboard(); });
    $('#obstart').onclick = () => { OB.step = 1; renderOnboard(); }; $('#oblo').onclick = e => { e.preventDefault(); Cloud.signOut(); }; return; }
  if (OB.step === 1) body = `<h1 class="cond" style="font-size:40px;line-height:1;margin:0 0 8px">Dobrodošao u Spotter</h1><p class="mut">Kako da te zovemo? Nadimak vidi i partner s kojim se povežeš.</p>
    <div class="card"><label class="sm mut" for="obn">Nadimak / ime</label><input class="in" id="obn" maxlength="30" value="${esc(OB.name)}" autocomplete="nickname"><div style="height:12px"></div>
    <label class="row sm obok" style="gap:12px;align-items:center;flex-wrap:nowrap;margin-bottom:14px"><input type="checkbox" id="obok" ${OB.ok ? 'checked' : ''}><span>Pročitao sam i prihvaćam <a href="privatnost.html" target="_blank" style="color:var(--acct)">pravila privatnosti</a>, uključujući spremanje podataka o treninzima i tijelu koje upišem.</span></label><button class="btn p w" id="obnext">Dalje</button></div>`;
  if (OB.step === 2) body = `<h1 class="cond" style="font-size:36px;line-height:1;margin:0 0 8px">Osnovni podaci</h1><p class="mut">Služe za usporedbu snage, procjene i graf tjelesne težine. Vidiš ih samo ti, osim ako ih kasnije ne odlučiš pokazati partneru.</p>
    <div class="card">${basicsFields(OB)}<div style="height:12px"></div><button class="btn p w" id="obnext">Dalje</button><div style="height:8px"></div><div class="row"><button class="btn sm" id="obback" style="flex:1">Natrag</button><button class="btn sm" id="obskip" style="flex:1">Preskoči</button></div></div>`;
  if (OB.step === 3) body = `<h1 class="cond" style="font-size:36px;line-height:1;margin:0 0 8px">Tvoj trening</h1><p class="mut">Prema ovome dobiješ početni plan. Kasnije ga možeš mijenjati kako god želiš.</p>
    <div class="card"><label class="sm mut">Iskustvo</label>${obSeg('exp', [['beg', 'Početnik'], ['mid', 'Srednje'], ['adv', 'Napredno']])}
    <p class="xs mut" style="margin:-6px 0 12px">Početnik: do 1 godine · Srednje: 1–3 godine · Napredno: 3+ godine</p>
    <label class="sm mut">Ciljevi</label><div style="margin:4px 0 14px">${goalChips(OB.goals)}</div>
    <label class="sm mut">Dana treninga tjedno</label>${obSeg('days', [[3, '3'], [4, '4'], [5, '5']])}
    <button class="btn p w" id="obnext">Dalje</button><div style="height:8px"></div><button class="btn sm w" id="obback">Natrag</button></div>`;
  if (OB.step === 4) { const lifts = obLifts();
    body = `<h1 class="cond" style="font-size:36px;line-height:1;margin:0 0 8px">Početne težine</h1><p class="mut">Koliko otprilike dižeš na glavnim vježbama iz plana? Prema tome ti prvi trening predlaže težine. Ako ne znaš, ostavi prazno: prvi trening će to pokazati.</p>
    <div class="card">${lifts.map(it => `<label class="sm" for="st_${esc(it.ex)}" style="display:block;font-weight:600">${esc(exName(it.ex))}<span class="exen">${it.rmin}–${it.rmax} ponavljanja · kg${EX[it.ex].eq === 'db' ? ' po bučici' : ''}</span></label><input class="in" id="st_${esc(it.ex)}" data-st="${esc(it.ex)}" inputmode="decimal" placeholder="ne znam" value="${esc(OB.start[it.ex] || '')}"><div style="height:10px"></div>`).join('')}
    <button class="btn p w" id="obnext">Napravi moj plan</button><div style="height:8px"></div><button class="btn sm w" id="obback">Natrag</button></div>`; }
  if (OB.step === 5) { const av = Object.assign(avState([], {av: {}}), {mood: 'slavi'});
    body = `<div class="card obpr"><div style="display:flex;justify-content:center">${avSvg(av, 120)}</div><h1 class="cond" style="font-size:32px;line-height:1.1;margin:10px 0 6px;text-align:center">Tvoje obećanje</h1><p class="mut" style="text-align:center;margin:0 0 14px">Kad si nešto obećaš, lakše ostaneš dosljedan. Spotter te podsjeti i čuva tvoj niz.</p>
    <div class="obpt">Treniram<b>${OB.days}× tjedno</b></div>
    <button class="obhold" id="obhold" aria-label="Drži za obećanje"><span class="obfill"></span><span class="obtx">Drži za obećanje</span></button>
    <button class="btn sm w" id="obnext" style="margin-top:10px;background:transparent;border:0;color:var(--mut)">Preskoči</button><button class="btn sm w" id="obback">Natrag</button></div>`; }
  $('#app').innerHTML = head + body + `<p class="xs mut" style="text-align:center"><a href="#" id="oblo" style="color:var(--mut)">Odjava</a></p></div>`;
  { const h = document.getElementById('obhold'); if (h) { let t = null, t0 = 0; const fill = h.querySelector('.obfill');
    const go = () => { clearTimeout(t); fill.style.transition = 'none'; fill.style.width = '0%'; }; 
    h.addEventListener('pointerdown', ev => { ev.preventDefault(); t0 = Date.now(); fill.style.transition = 'width 1.2s linear'; fill.style.width = '100%'; if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) {} t = setTimeout(() => { OB.promise = true; h.querySelector('.obtx').textContent = 'Obećano! 🤝'; if (navigator.vibrate) try { navigator.vibrate([30, 40, 60]); } catch (e) {} setTimeout(() => document.getElementById('obnext').onclick(), 500); }, 1200); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => h.addEventListener(k, () => { if (!OB.promise) go(); })); h.addEventListener('contextmenu', ev => ev.preventDefault()); h.onclick = () => { if (!OB.promise) toast('Drži tipku dok se ne napuni'); }; } }
  const g = id => document.getElementById(id);
  document.querySelectorAll('[data-ob]').forEach(b => b.onclick = () => { readBasics(); const k = b.dataset.ob; OB[k] = k === 'days' ? Number(b.dataset.v) : b.dataset.v; renderOnboard(); });
  document.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => { const k = b.dataset.goal; const i = OB.goals.indexOf(k); if (i >= 0) OB.goals.splice(i, 1); else OB.goals.push(k); renderOnboard(); });
  const readStart = () => document.querySelectorAll('[data-st]').forEach(x => { OB.start[x.dataset.st] = x.value.trim(); });
  g('oblo').onclick = e => { e.preventDefault(); Cloud.signOut(); };
  if (g('obback')) g('obback').onclick = () => { readBasics(); readStart(); OB.step--; renderOnboard(); };
  if (g('obskip')) g('obskip').onclick = () => { OB.sex = OB.birth = OB.height = OB.weight = ''; OB.step = 3; renderOnboard(); };
  g('obnext').onclick = async () => {
    if (OB.step === 1) { OB.name = g('obn').value.trim(); OB.ok = g('obok').checked; if (!OB.name) { toast('Upiši nadimak'); return; } if (!OB.ok) { toast('Za nastavak prihvati pravila privatnosti'); return; } OB.step = 2; return renderOnboard(); }
    if (OB.step === 2) { const er = readBasics(); if (er) { toast(er); return; } OB.step = 3; return renderOnboard(); }
    if (OB.step === 3) { if (!OB.exp || !OB.goals.length) { toast('Odaberi iskustvo i barem jedan cilj'); return; } OB.goal = OB.goals[0]; OB.step = 4; return renderOnboard(); }
    if (OB.step === 4) { readStart(); for (const k in OB.start) { const v = num(OB.start[k]); if (OB.start[k] && (v == null || v <= 0 || v > wMax(k))) { toast('Težina za ' + exName(k) + ' izgleda pogrešno (najviše ' + wMax(k) + ' kg)'); return; } } OB.step = 5; return renderOnboard(); }
    g('obnext').disabled = true;
    try { await createProfile(OB.name); } catch (e) { console.error(e); toast('Nešto nije uspjelo, pokušaj ponovno'); g('obnext').disabled = false; }
  };
}
function obLifts() { const seen = new Set(); return buildPlan(OB.days, OB.exp, OB.goals[0]).flatMap(d => d.items).filter(i => i.warm && EX[i.ex] && ['bb', 'db', 'machine', 'cable'].includes(EX[i.ex].eq) && !seen.has(i.ex) && seen.add(i.ex)).slice(0, 6); }
function basicsObj(o) { const b = {}; if (o.sex) b.sex = o.sex; if (o.birth) b.birth = o.birth; if (num(o.height) != null) b.height = num(o.height); return b; }
async function createProfile(name) {
  const id = 'p_' + uid();
  const targets = {}; for (const k in OB.start) { const v = num(OB.start[k]); if (v > 0) targets[k] = {w: v, d: Date.now(), src: 'start'}; }
  const p = {name, color: COLORS[0], created: Date.now(), order: 0, notes: {}, unit: 'kg', dbLb: false, statU: 'kg', exp: OB.exp, txt: ls.get('tl_txt', 'n'), goal: OB.goals[0], goals: OB.goals.slice(), days: OB.days, shareBasics: false, privacyOk: new Date().toISOString(), targets, planFolder: OB.days + ' day split', promise: OB.promise ? {days: OB.days, at: Date.now()} : null};
  await Store.put('profiles', id, p);
  S.profiles.push({id, ...p});
  S.basics = basicsObj(OB); await Store.put('private', id, S.basics);
  if (num(OB.weight) != null) { const bid = 'b_' + uid(), o = {profile: id, kg: num(OB.weight), t: Date.now()}; S.bw.push({id: bid, ...o}); await Store.put('bodyweight', bid, o); }
  const plan = buildPlan(OB.days, OB.exp, OB.goals[0]);
  for (let i = 0; i < plan.length; i++) {
    const t = plan[i], rid = 'r_' + uid();
    const r = {profile: id, locked: true, name: t.name, sub: t.sub, order: i, items: t.items, folder: OB.days + ' day split'};
    S.routines.push({id: rid, ...r}); await Store.put('routines', rid, r);
  }
  ls.set('tl_seen_ver', WN_VER); ls.set('tl_recap', RECAP.id); selectProfile(id); closeModal(); toast('Bok ' + name + '! Plan je spreman'); window.scrollTo(0, 0); seedReady().then(() => render()).catch(e => console.error(e)); if (!partnerLinkCheck() && !teamLinkCheck()) shareLinkCheck();
}
function unitsModal(first) {
  const p = prof(); if (!p) return;
  const st = {unit: p.unit || 'kg', dbLb: !!p.dbLb, statU: p.statU || 'kg', smallStep: !!p.smallStep};
  const seg = (k, opts) => `<div class="seg" style="display:flex;gap:6px;margin:6px 0 14px">${opts.map(([v, l]) => `<button class="btn sm ${st[k] === v ? 'p' : ''}" data-k="${k}" data-v="${String(v)}" style="flex:1">${l}</button>`).join('')}</div>`;
  const body = () => `${first ? '<p class="sm mut" style="margin-top:0">Odaberi kako želiš upisivati težine. Sve se može promijeniti kasnije u Postavkama.</p>' : ''}
  <b class="sm">Težine upisujem u</b>${seg('unit', [['kg', 'kg'], ['lb', 'lb']])}
  ${st.unit === 'kg' ? `<b class="sm">Bučice</b>${seg('dbLb', [[false, 'kao ostalo (kg)'], [true, 'uvijek u lb']])}` : ''}
  <b class="sm">Statistiku prikazuj u</b>${seg('statU', [['kg', 'kg'], ['lb', 'lb']])}
  <b class="sm">Za koliko se povećava težina</b>${seg('smallStep', [[false, st.unit === 'lb' ? '5 lb' : '2,5 kg (bučice 2)'], [true, st.unit === 'lb' ? '2,5 lb' : '1,25 kg (bučice 1)']])}
  <p class="xs mut">Pojedinu vježbu možeš prebaciti u drugu jedinicu kad dodirneš njenu sliku (Jedinica za ovu vježbu).</p>
  <button class="btn p w" id="usv">Spremi</button>`;
  const mount = b => { b.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { const k = x.dataset.k, v = x.dataset.v; st[k] = v === 'true' ? true : v === 'false' ? false : v; b.querySelector('#mb').innerHTML = body(); mount(b); });
    b.querySelector('#usv').onclick = async () => { Object.assign(p, st); if (p.unit === 'lb') p.dbLb = false; await saveProf(p); closeModal(); toast('Jedinice spremljene'); render(); }; };
  modal(first ? 'Jedinice' : 'Jedinice i povećanje težine', body(), b => mount(document));
}
function selectProfile(id) { S.pid = id; ls.set('tl_pid', id); S.active = null; const d = S.drafts[id]; if (d && d.entries) { S.active = d; S.active.open = false; } render(); }
function partnerProf() { return Cloud.partner ? S.profiles.find(p => Cloud.owners['profiles/' + p.id] === Cloud.partner) : null; }
function partnerModal() {
  Usage.hit('partner');
  const pp = partnerProf();
  if (Cloud.partner) return modal('Partner', `<p>Tvoj partner: <b>${esc(pp ? pp.name : 'povezan')}</b></p>
    <p class="sm mut">Partner vidi tvoje treninge, planove i nadimak, može upisivati i uređivati treninge, ali ne i brisati. Vagu ne vidi${prof().shareBasics ? '' : ', a ni osnovne podatke'}.</p>
    ${S.partnerBasics ? `<div class="card sm">${[S.partnerBasics.sex ? SEXN[S.partnerBasics.sex] : '', ageOf(S.partnerBasics.birth) != null ? ageOf(S.partnerBasics.birth) + ' god.' : '', S.partnerBasics.height ? fmt(S.partnerBasics.height) + ' cm' : ''].filter(Boolean).join(' · ') || 'Nema osnovnih podataka'}</div>` : ''}
    <button class="btn d w" id="pun">Prekini vezu</button>`, b => {
      b.querySelector('#pun').onclick = () => confirmBox('Prekinuti vezu?', 'Više nećete vidjeti treninge jedan drugoga. Svatko zadržava svoje podatke. Vezu možete ponovno napraviti novim kodom.', 'Prekini', async () => { try { await Cloud.unlink(); location.reload(); } catch (e) { toast('Nije uspjelo, pokušaj ponovno'); } }, true);
    });
  modal('Poveži partnera', `<p class="sm mut">Povezani partneri vide treninge i planove jedan drugoga i mogu upisivati zajednički trening. Vagu i osnovne podatke partner ne vidi, osim ako to sam ne uključiš.</p>
    <div class="card"><b>Imam kod od partnera</b><p class="xs mut" style="margin:2px 0 0">Ako ti je partner poslao poveznicu, samo je otvori.</p><div class="row" style="margin-top:8px"><input class="in" id="pcode" maxlength="6" placeholder="npr. K7M2QX" style="flex:1;text-transform:uppercase;letter-spacing:2px" autocomplete="off"><button class="btn p" id="pred">Poveži</button></div></div>
    <div class="card"><b>Pozovi partnera</b><p class="sm mut" style="margin:4px 0 8px">Napravi poveznicu i pošalji je partneru (npr. WhatsAppom). Kad je otvori, poveže se jednim dodirom. Vrijedi 24 sata.</p><div id="pout"></div><button class="btn p w" id="pmk">Napravi poveznicu</button></div>`, b => {
    b.querySelector('#pmk').onclick = async () => { try { const c = await Cloud.makeCode(); b.querySelector('#pout').innerHTML = `<div class="cond" style="font-size:40px;letter-spacing:6px;text-align:center;margin:4px 0 10px">${esc(c)}</div>`; b.querySelector('#pmk').textContent = 'Pošalji poveznicu'; b.querySelector('#pmk').onclick = async () => { const t = 'Poveži se sa mnom u Spotteru (dodirni poveznicu): ' + APP_URL + '?pc=' + c + ' · ili upiši kod ' + c; try { if (navigator.share) await navigator.share({text: t}); else { await navigator.clipboard.writeText(t); toast('Kopirano'); } } catch (e) {} }; } catch (e) { toast('Nije uspjelo, pokušaj ponovno'); } };
    b.querySelector('#pred').onclick = async () => { const c = b.querySelector('#pcode').value.trim().toUpperCase(); if (c.length !== 6) { toast('Kod ima 6 znakova'); return; } try { await Cloud.redeem(c); toast('Povezano!'); setTimeout(() => location.reload(), 600); } catch (e) { const m = (e && e.message) || ''; toast(/own_code/.test(m) ? 'To je tvoj kod. Pošalji ga partneru.' : /invalid_code/.test(m) ? 'Kod ne postoji ili je istekao' : 'Nije uspjelo, pokušaj ponovno'); } };
  });
}
/* ---------- prijedlozi i prijave grešaka ---------- */
const APP_VERSION = '2026-12-23l';
const FBK = {bug: 'Greška', idea: 'Prijedlog', other: 'Ostalo'}, FBS = {new: 'Novo', seen: 'Pročitano', done: 'Riješeno'};
const fbDate = t => new Date(t).toLocaleDateString('hr-HR', {day: 'numeric', month: 'short'}) + ' ' + new Date(t).toLocaleTimeString('hr-HR', {hour: '2-digit', minute: '2-digit'});
function fbItem(f, admin) {
  return `<div class="card"><div class="row"><b style="flex:1">${FBK[f.kind] || ''}${admin ? ' · ' + esc(f.name || f.email || '') : ''}</b><span class="xs mut">${fbDate(f.created_at)}</span></div>
  <p class="sm" style="white-space:pre-wrap;margin:6px 0">${esc(f.body)}</p>
  <div class="row xs mut"><span style="flex:1">${FBS[f.status]}${admin && f.email ? ' · ' + esc(f.email) : ''}</span></div>
  ${f.reply ? `<div class="banner sm" style="margin-top:6px"><b>Odgovor:</b> ${esc(f.reply)}</div>` : ''}
  ${admin ? `<div class="row" style="margin-top:8px;flex-wrap:wrap">${['new', 'seen', 'done'].map(s => `<button class="btn sm ${f.status === s ? 'p' : ''}" data-fst="${f.id}" data-v="${s}">${FBS[s]}</button>`).join('')}<button class="btn sm" data-frp="${f.id}">Odgovori</button><button class="btn sm d" data-fdl="${f.id}">Obriši</button></div>` : ''}</div>`;
}
async function feedbackModal(tab) {
  tab = tab || 'new';
  const isAdmin = await Cloud.isAdmin();
  const tabs = `<div class="seg"><button data-ft="new" class="${tab === 'new' ? 'on' : ''}">Nova prijava</button><button data-ft="mine" class="${tab === 'mine' ? 'on' : ''}">Moje</button>${isAdmin ? `<button data-ft="all" class="${tab === 'all' ? 'on' : ''}">Sve</button>` : ''}</div>`;
  let body = '';
  if (tab === 'new') body = `<p class="sm" style="margin-top:0"><b>Spotter je u razvoju</b> i tvoj dojam ga oblikuje. Piši kratko i slobodno: greška, ideja, što ti smeta ili što ti se sviđa.</p><p class="xs mut" style="margin-top:0">Kod greške pomaže: što si radio i što se dogodilo.</p>
    <div class="seg" id="fkind">${Object.entries(FBK).map(([k, l], i) => `<button data-fk="${k}" class="${i === 0 ? 'on' : ''}">${l}</button>`).join('')}</div>
    <textarea class="in" id="fbody" rows="6" maxlength="4000" placeholder="npr. Kod upisa hrane bi mi dobro došlo…"></textarea><div style="height:10px"></div>
    <button class="btn p w" id="fsend">Pošalji</button><p class="xs mut">Uz prijavu se šalju tvoj nadimak, e-mail, verzija aplikacije i vrsta uređaja, da te možemo kontaktirati i lakše pronaći grešku.</p>`;
  else {
    let q = Cloud.sb.from('feedback').select('*').order('created_at', {ascending: false}).limit(200);
    if (tab === 'mine') q = q.eq('user_id', Cloud.user.id);
    const {data, error} = await q;
    body = error ? '<p class="mut">Ne mogu učitati prijave.</p>' : data.length ? data.map(f => fbItem(f, tab === 'all')).join('') : '<p class="mut">Još nema prijava.</p>';
    if (tab === 'all' && !error) { const nw = data.filter(f => f.status === 'new').map(f => f.id); if (nw.length) { Cloud.sb.from('feedback').update({status: 'seen'}).in('id', nw).then(() => { S.fbN = 0; if (!$('#mod .sheet')) render(); }, () => {}); S.fbN = 0; } }
  }
  modal('Prijedlozi i greške', tabs + body, b => {
    b.querySelectorAll('[data-ft]').forEach(x => x.onclick = () => feedbackModal(x.dataset.ft));
    let kind = 'bug';
    b.querySelectorAll('[data-fk]').forEach(x => x.onclick = () => { kind = x.dataset.fk; b.querySelectorAll('[data-fk]').forEach(y => y.classList.toggle('on', y === x)); });
    const send = b.querySelector('#fsend');
    if (send) send.onclick = async () => {
      const text = b.querySelector('#fbody').value.trim(); if (text.length < 3) { toast('Napiši malo više'); return; }
      send.disabled = true;
      const p = prof() || {};
      const {error} = await Cloud.sb.from('feedback').insert({kind, body: text, name: p.name || null, email: Cloud.user.email || null, page: S.tab, app_version: APP_VERSION, ua: navigator.userAgent.slice(0, 300)});
      if (error) { send.disabled = false; toast('Slanje nije uspjelo, pokušaj ponovno'); return; }
      toast('Hvala! Prijava je poslana.'); feedbackModal('mine');
    };
    const upd = async (id, patch) => { const {error} = await Cloud.sb.from('feedback').update(patch).eq('id', id); if (error) toast('Nije uspjelo'); else feedbackModal('all'); };
    b.querySelectorAll('[data-fst]').forEach(x => x.onclick = () => upd(x.dataset.fst, {status: x.dataset.v}));
    b.querySelectorAll('[data-frp]').forEach(x => x.onclick = () => modal('Odgovor', `<textarea class="in" id="frt" rows="4" maxlength="2000"></textarea><div style="height:10px"></div><button class="btn p w" id="frs">Spremi odgovor</button>`, bb => bb.querySelector('#frs').onclick = () => upd(x.dataset.frp, {reply: bb.querySelector('#frt').value.trim() || null, status: 'seen'})));
    b.querySelectorAll('[data-fdl]').forEach(x => x.onclick = () => confirmBox('Obrisati prijavu?', 'Ovo se ne može poništiti.', 'Obriši', async () => { const {error} = await Cloud.sb.from('feedback').delete().eq('id', x.dataset.fdl); if (error) toast('Nije uspjelo'); feedbackModal('all'); }, true));
  });
}

/* ---------- odobravanje korisnika ---------- */
function renderPending(st) {
  $('#nav').style.display = 'none';
  $('#app').innerHTML = `<div class="wrap" style="padding-top:40px"><div style="margin-bottom:14px">${LOGO.replace('class="logo"', 'class="logo" style="width:64px;height:64px"')}</div>
  <h1 class="cond" style="font-size:40px;line-height:1;margin:0 0 10px">${st === 'rejected' ? 'Pristup nije odobren' : 'Čekaš odobrenje'}</h1>
  <p class="mut">${st === 'rejected' ? 'Tvoj zahtjev za korištenje Spottera nije odobren. Za pitanja piši na spotter.app.gym@gmail.com.' : 'Spotter je trenutno u testiranju. Tvoj zahtjev je poslan i čim ga odobrimo, možeš krenuti. Otvori aplikaciju ponovno malo kasnije.'}</p>
  <p class="sm mut">Prijavljen si kao ${esc(Cloud.user.email || '')}.</p>
  ${st === 'rejected' ? '' : '<div class="card" style="margin:14px 0"><b>Imaš pozivni kod?</b><div class="xs mut" style="margin:4px 0 8px">Ako te netko pozvao, upiši kod iz poruke i ulaziš odmah.</div><div class="row" style="flex-wrap:nowrap"><input class="in" id="pcd" placeholder="npr. NENWAXNC" autocapitalize="characters" autocomplete="off" style="flex:1;text-transform:uppercase"><button class="btn p" id="pcgo">Uđi</button></div></div><button class="btn w" id="pre">Provjeri ponovno</button><div style="height:8px"></div>'}<button class="btn w" id="plo">Odjava</button></div>`;
  if ($('#pre')) $('#pre').onclick = () => location.reload();
  const pg = $('#pcgo'); if (pg) pg.onclick = async () => { const c = $('#pcd').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length < 6) { toast('Kod ima barem 6 znakova'); return; } pg.disabled = true;
    try { const {data: r, error} = await Cloud.sb.rpc('invite_redeem', {p_code: c}); if (!error && r && r.status === 'approved') { location.reload(); return; } } catch (e) {}
    try { const {data: r, error} = await Cloud.sb.rpc('team_join', {p_code: c}); if (!error && r && r.status === 'member') { location.reload(); return; } } catch (e) {}
    pg.disabled = false; toast('Kod nije ispravan ili je istekao'); };
  $('#plo').onclick = () => Cloud.signOut();
}
const USAGE_N = {food: 'Prehrana (upis)', tab_food: 'Kartica Prehrana', home_edit: 'Uređivanje početne', tab_train: 'Kartica Trening', tab_hist: 'Kartica Povijest', tab_body: 'Kartica Tijelo', tab_prog: 'Kartica Napredak', start_routine: 'Trening iz plana', start_duo: 'Zajednički trening', start_quick: 'Imam 30 min / dodatni', start_empty: 'Prazan trening', start_challenge: 'Dnevni izazov', finish_workout: 'Završen trening', test_day: 'Test dan', backfill: 'Upis odrađenog', img_record: 'Slika rekorda', img_workout: 'Slika treninga', img_week: 'Slika tjedna', img_month: 'Slika mjeseca', extra_day: 'Dodatni dan', busy: 'Sprava zauzeta', settings: 'Postavke', gym: 'Moj gym', vacation: 'Godišnji odmor', challenge_settings: 'Postavke izazova', new_plan: 'Novi plan', my_profile: 'Moj profil', routine_sheet: 'Pregled treninga', team: 'Tim', cardio: 'Kardio', wod: 'Cross WOD', catalog: 'Gotovi planovi', share_plan: 'Dijeljenje plana', plan_settings: 'Postavke plana'};
/* admin: greške koje su se dogodile korisnicima (anonimno) */
async function errorsModal() {
  const {data, error} = await Cloud.sb.from('client_errors').select('*').order('last_at', {ascending: false}).limit(60);
  if (error) { toast('Ne mogu učitati greške'); return; }
  modal('Greške u aplikaciji', `<p class="sm mut" style="margin-top:0">Zadnjih 60 vrsta grešaka kod korisnika, bez imena. Ista greška se zbraja (×N).</p>${data.length ? data.map(r => `<details class="card" style="margin-bottom:8px"><summary class="sm"><b>${esc(r.msg)}</b><span class="xs mut" style="display:block">×${r.n} · ${esc(r.ver || '')} · ${esc(r.scr || '')} · ${relDay(new Date(r.last_at).getTime())}</span></summary><pre class="xs" style="white-space:pre-wrap;word-break:break-all;margin:8px 0 0">${esc((r.src || '') + (r.line ? ':' + r.line : '') + '\n' + (r.stack || '') + '\n' + (r.ua || ''))}</pre></details>`).join('') : '<p class="mut">Nema zabilježenih grešaka. 🎉</p>'}${data.length ? '<button class="btn d w" id="errclr" style="margin-top:8px">Obriši sve (popravljeno)</button>' : ''}<button class="btn w" id="errbk" style="margin-top:8px">Natrag</button>`, b => {
    b.querySelector('#errbk').onclick = () => usersModal();
    const c = b.querySelector('#errclr'); if (c) c.onclick = () => confirmBox('Obrisati sve zapise grešaka?', 'Briše se samo popis grešaka, ne podaci korisnika.', 'Obriši', async () => { await Cloud.sb.from('client_errors').delete().gt('id', 0); toast('Obrisano'); errorsModal(); }, true);
  });
}
async function usageModal() {
  const since = new Date(); since.setDate(since.getDate() - 30);
  const {data, error} = await Cloud.sb.from('usage').select('event,n').gte('day', dstr(since));
  if (error) { toast('Ne mogu učitati statistiku'); return; }
  const t = {}; data.forEach(r => t[r.event] = (t[r.event] || 0) + r.n); const ks = Object.keys(t).sort((a, b) => t[b] - t[a]); const mx = Math.max(1, ...Object.values(t));
  modal('Statistika korištenja', `<p class="sm mut" style="margin-top:0">Zadnjih 30 dana, svi korisnici zajedno. Broji se samo koliko je puta funkcija korištena, bez imena i sadržaja treninga.</p>${ks.map(k => `<div class="mrow"><span class="n" style="width:150px">${esc(USAGE_N[k] || k)}</span><span class="bar"><i style="width:${t[k] / mx * 100}%"></i></span><span class="v">${t[k]}</span></div>`).join('') || '<p class="mut">Još nema podataka. Šalju se svakih nekoliko minuta.</p>'}`);
}
function seenTxt(t) { if (!t) return 'nema podatka'; const d = new Date(t), m = (Date.now() - d) / 60000; if (m < 15) return 'sada'; if (m < 60) return 'prije ' + Math.round(m) + ' min'; const day = Math.round((pdate(dstr(new Date())) - pdate(dstr(d))) / 864e5), hm = d.toLocaleTimeString('hr-HR', {hour: '2-digit', minute: '2-digit'}); return day === 0 ? 'danas u ' + hm : day === 1 ? 'jučer u ' + hm : day < 7 ? 'prije ' + day + ' dana' : d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear() + '.'; }
async function usersModal() {
  const {data, error} = await Cloud.sb.from('members').select('*').order('created_at', {ascending: false});
  if (error) { toast('Ne mogu učitati korisnike'); return; }
  const SN = {pending: 'Čeka', approved: 'Odobren', rejected: 'Odbijen'};
  const row = m => `<div class="card"><div class="row"><b style="flex:1">${esc(m.name || m.email || '')}</b><span class="xs mut">${SN[m.status]}</span></div><p class="xs mut" style="margin:4px 0 8px">${esc(m.email || '')} · prijava ${fbDate(m.created_at)}<br>zadnji put u aplikaciji: <b>${seenTxt(m.last_seen)}</b></p>
    ${m.uid === Cloud.user.id ? '' : `<div class="row">${m.status !== 'approved' ? `<button class="btn sm p" data-mok="${m.uid}" style="flex:1">Odobri</button>` : ''}${m.status !== 'rejected' ? `<button class="btn sm" data-mno="${m.uid}" style="flex:1">${m.status === 'approved' ? 'Ukini pristup' : 'Odbij'}</button>` : ''}</div>`}</div>`;
  const pend = data.filter(m => m.status === 'pending'), rest = data.filter(m => m.status !== 'pending');
  modal('Korisnici', `<button class="btn sm w" id="ustat" style="margin-bottom:8px">Statistika korištenja (30 dana)</button><button class="btn sm w" id="uerr" style="margin-bottom:10px">Greške u aplikaciji</button>${pend.length ? '<b class="sm">Čekaju odobrenje</b>' + pend.map(row).join('') : '<p class="mut">Nitko ne čeka odobrenje.</p>'}<details style="margin-top:8px"><summary class="sm mut">Svi korisnici (${rest.length})</summary>${rest.map(row).join('')}</details>`, b => {
    const set = async (uid, status) => { const {error} = await Cloud.sb.from('members').update({status, decided_at: new Date().toISOString()}).eq('uid', uid); if (error) { toast('Nije uspjelo'); return; } const {count} = await Cloud.sb.from('members').select('uid', {count: 'exact', head: true}).eq('status', 'pending'); S.pendingN = count || 0; toast(status === 'approved' ? 'Odobreno' : 'Spremljeno'); render(); usersModal(); };
    b.querySelector('#ustat').onclick = () => usageModal(); { const ue = b.querySelector('#uerr'); if (ue) ue.onclick = () => errorsModal(); }
    b.querySelectorAll('[data-mok]').forEach(x => x.onclick = () => set(x.dataset.mok, 'approved'));
    b.querySelectorAll('[data-mno]').forEach(x => x.onclick = () => confirmBox('Sigurno?', 'Korisnik neće moći koristiti Spotter. Njegovi podaci ostaju spremljeni.', 'Potvrdi', () => set(x.dataset.mno, 'rejected'), true));
  });
}
/* ---------- Trening tab ---------- */
const MAIN_F = '3 day split';
const planLabel = k => k && k.startsWith('partner:') ? ((partnerProf() || {}).name || 'Partner') + ' · ' + k.slice(8) : k;
const ownFolder = r => r.folder || (r.locked ? MAIN_F : 'Moji treninzi');
const folderOf = r => !Cloud.isMine('routines', r.id, r) ? ((partnerProf() || {}).name || 'Partner') + ' · ' + ownFolder(r) : ownFolder(r);
function foldOpen(k, st) { st = st || ls.get('tl_fold', {}) || {}; if (k in st) return !!st[k]; return k === '★ Favoriti' || k === MAIN_F; }
const readyOrd = k => { const L = ['Full body', 'Gornji / donji dio', 'Push / Pull / Noge', 'Snaga', 'Gubitak masnoće', 'Kondicija', 'Održavanje', 'Kardio', 'Cross', 'Kod kuće bez opreme']; const i = L.indexOf(k.slice(READY_P.length)); return i < 0 ? 99 : i; };
function folderView(rs, card) {
  const fav = new Set((prof() || {}).fav || []); const groups = {}, pgroups = {};
  const favs = rs.filter(r => fav.has(r.id)); if (favs.length) groups['★ Favoriti'] = favs;
  rs.forEach(r => { const f = ownFolder(r); const mine = Cloud.isMine('routines', r.id, r); if (!mine && r.priv) return; /* „samo za mene”: partner ne vidi */ const g = mine ? groups : pgroups; (g[f] = g[f] || []).push(r); });
  const PO = (prof() || {}).planOrder || []; const po = k => { const i = PO.indexOf(k); return i < 0 ? 999 : i; };
  const ord = (a, b) => { const o = k => k === '★ Favoriti' ? 0 : k === MAIN_F ? 1 : k === 'Moji treninzi' ? 3 : 2; return (a === '★ Favoriti' ? -1 : b === '★ Favoriti' ? 1 : 0) || po(a) - po(b) || o(a) - o(b) || a.localeCompare(b, 'hr'); };
  const fold = (k, label, list, inner, sub) => { const op = foldOpen(k); const until = !inner && k !== '★ Favoriti' && list.every(r => r.until) ? list[0].until : null;
    const own = !inner && k !== '★ Favoriti' && k !== 'partner' && !k.startsWith('partner:'); const pchk = (own || k.startsWith('partner:')) && !until; const act = pchk && k === (prof() || {}).planFolder;
    return `<div class="fold${op ? ' op' : ''}"${sub ? ' style="margin-left:14px"' : ''}><div class="foldr">${pchk ? `<button class="pchk${act ? ' on' : ''}" data-plan="${esc(k)}" aria-pressed="${act}" aria-label="${act ? 'Ovo je moj tjedni plan' : 'Označi kao moj tjedni plan'}">${act ? '✓' : ''}</button>` : ''}<button class="foldh" data-fold="${esc(k)}" aria-expanded="${op}"><span class="fn"${sub ? ' style="font-size:18px"' : ''}>${esc(label)}${k === 'ready' ? ` <span class="qtip" data-tip="${esc(PLAN_INFO)}" aria-label="Kako su složeni gotovi planovi">?</span>` : ''}${until ? `<span class="fsub">${esc(tmpNote(list))}</span>` : ''}</span><span class="fc">${own && planMode(k) ? `<em data-tip="${esc(PM_TIP[planMode(k).mode])}" class="pmtag">${PM_L[planMode(k).mode]}</em> ` : ''}${list.length}</span><span class="car">${op ? '▾' : '▸'}</span></button>${own && S.editPlans ? `<span class="ectl"><button class="btn sm" data-pmset="${esc(k)}" aria-label="Postavke plana">${ico('gear', 16)}</button><button class="btn sm" data-pmv="${esc(k)}" data-d="-1" aria-label="Plan gore">↑</button><button class="btn sm" data-pmv="${esc(k)}" data-d="1" aria-label="Plan dolje">↓</button><button class="btn sm d" data-pdel="${esc(k)}" aria-label="Obriši plan">${ico('trash', 16)}</button></span>` : ''}</div>${op ? `<div class="foldb">${inner || list.map(card).join('')}</div>` : ''}</div>`; };
  const pfn = (prof() || {}).planFolder;
  const rk = Object.keys(groups).filter(k => k.startsWith(READY_P)).sort((a, b) => po(a) - po(b) || readyOrd(a) - readyOrd(b));
  let html = Object.keys(groups).filter(k => !k.startsWith(READY_P)).sort(ord).map(k => fold(k, k, groups[k])).join('');
  if (rk.length) html += fold('ready', 'Gotovi planovi', rk.flatMap(k => groups[k]), rk.map(k => fold(k, k.slice(READY_P.length), groups[k], null, true)).join(''));
  const pk = Object.keys(pgroups).filter(k => !k.startsWith(READY_P)).sort(ord); /* partnerove kopije gotovih planova se ne ponavljaju: svatko ima svoje */
  if (pk.length) { const pn = (partnerProf() || {}).name || 'Partner'; const all = pk.flatMap(k => pgroups[k]);
    html += fold('partner', pn, all, pk.map(k => fold('partner:' + k, k, pgroups[k], null, true)).join('')); }
  return html;
}
/* mapa u Mojim planovima (23. 12., Manuel): korisnik sam napravi mapu i premjesti treninge u nju */
function mapModal() {
  const mine = S.routines.filter(r => canEditR(r)), pf = (prof() || {}).planFolder;
  modal('Nova mapa', `<p class="sm mut" style="margin-top:0">Mapa skuplja treninge na jedno mjesto, da popis bude kraći. Mapa je sklopljena dok je ne otvoriš.</p>
    <label class="sm mut" for="mpn">Naziv mape</label><input class="in" id="mpn" maxlength="30" placeholder="npr. Stari treninzi"><div style="height:12px"></div>
    ${mine.length ? `<b class="sm">Premjesti u mapu</b><div class="menu" style="margin:6px 0 8px">${mine.map(r => `<label class="row" style="gap:10px;padding:10px 4px;border-bottom:1px solid var(--line)"><input type="checkbox" data-mp="${esc(r.id)}"><span style="flex:1">${esc(r.name)}<br><span class="xs mut">${esc(folderOf(r))}</span></span></label>`).join('')}</div>` : ''}
    ${pf ? `<p class="xs mut" id="mpw" hidden style="margin:0 0 10px;color:var(--warm);font-weight:700">Premještaš trening iz plana koji pratiš („${esc(planLabel(pf))}”). On se tada više neće predlagati kao trening na redu.</p>` : ''}
    <button class="btn p w" id="mpsv">Spremi mapu</button>`, b => {
    const w = b.querySelector('#mpw'); b.querySelectorAll('[data-mp]').forEach(x => x.onchange = () => { if (w) w.hidden = ![...b.querySelectorAll('[data-mp]:checked')].some(c => ownFolder(S.routines.find(r => r.id === c.dataset.mp) || {}) === pf); });
    b.querySelector('#mpsv').onclick = async () => {
      const name = b.querySelector('#mpn').value.trim(); if (!name) { toast('Upiši naziv mape'); return; }
      if (name === '★ Favoriti' || name.startsWith(READY_P)) { toast('Odaberi drugi naziv'); return; }
      const ids = [...b.querySelectorAll('[data-mp]:checked')].map(x => x.dataset.mp);
      if (!ids.length) { toast('Označi barem jedan trening'); return; }
      const prev = ids.map(id => { const r = S.routines.find(x => x.id === id); return [r, r.folder]; });
      for (const [r] of prev) { r.folder = name; const {id: rid, ...d} = r; await Store.put('routines', rid, d); }
      const st = ls.get('tl_fold', {}) || {}; st[name] = false; ls.set('tl_fold', st);
      closeModal(); render();
      undoToast('Mapa „' + name + '” napravljena', async () => { for (const [r, f] of prev) { if (f == null) delete r.folder; else r.folder = f; const {id: rid, ...d} = r; await Store.put('routines', rid, d); } render(); });
    };
  });
}
/* premjesti jedan trening u postojeću ili novu mapu */
function moveModal(r) {
  if (!r || !canEditR(r)) return; const cur = ownFolder(r), pf = (prof() || {}).planFolder;
  const fs = [...new Set(S.routines.filter(x => canEditR(x)).map(ownFolder))].filter(f => f !== cur).sort((a, b) => a.localeCompare(b, 'hr'));
  modal('Premjesti: ' + r.name, `<p class="sm mut" style="margin-top:0">Sad je u: <b>${esc(planLabel(cur))}</b></p>${cur === pf ? '<p class="xs" style="margin:-4px 0 10px;color:var(--warm);font-weight:700">Ovo je plan koji pratiš: kad trening premjestiš, više se neće predlagati kao trening na redu.</p>' : ''}
    <div class="menu">${fs.map((f, i) => `<button data-mvf="${i}">${esc(f.startsWith(READY_P) ? 'Gotovi planovi · ' + f.slice(READY_P.length) : f)}</button>`).join('')}</div>
    <div style="height:10px"></div><label class="sm mut" for="mvn">Ili nova mapa</label><div class="row" style="flex-wrap:nowrap;gap:8px"><input class="in" id="mvn" maxlength="30" placeholder="Naziv nove mape" style="flex:1"><button class="btn p" id="mvgo">Premjesti</button></div>`, b => {
    const go = async f => { const old = r.folder; r.folder = f; const {id: rid, ...d} = r; await Store.put('routines', rid, d); closeModal(); render();
      undoToast('Premješteno u „' + (f.startsWith(READY_P) ? f.slice(READY_P.length) : f) + '”', async () => { if (old == null) delete r.folder; else r.folder = old; const {id: i2, ...d2} = r; await Store.put('routines', i2, d2); render(); }); };
    b.querySelectorAll('[data-mvf]').forEach(x => x.onclick = () => go(fs[+x.dataset.mvf]));
    b.querySelector('#mvgo').onclick = () => { const n = b.querySelector('#mvn').value.trim(); if (!n) { toast('Upiši naziv mape'); return; } if (n === '★ Favoriti' || n.startsWith(READY_P)) { toast('Odaberi drugi naziv'); return; } go(n); };
  });
}
function groupModal() {
  const mine = S.routines.filter(r => canEditR(r));
  modal('Novi tjedni plan', `<p class="sm mut" style="margin-top:0">Tjedni plan je grupa treninga, npr. „Deload” ili „Ljeto”. Upiši naziv i označi treninge koje želiš premjestiti u njega. Trening kasnije možeš premjestiti i u uređivanju treninga (polje Plan).</p>
    <label class="sm mut" for="gnm">Naziv plana</label><input class="in" id="gnm" maxlength="30" placeholder="npr. Deload"><div style="height:12px"></div>
    ${mine.length ? `<b class="sm">Premjesti u ovaj plan</b><div class="menu" style="margin:6px 0 12px">${mine.map(r => `<label class="row" style="gap:10px;padding:10px 4px;border-bottom:1px solid var(--line)"><input type="checkbox" data-gr="${esc(r.id)}"><span style="flex:1">${esc(r.name)}<br><span class="xs mut">${esc(folderOf(r))}</span></span></label>`).join('')}</div>` : ''}
    <button class="btn p w" id="gsv">Spremi</button>`, b => {
    b.querySelector('#gsv').onclick = async () => {
      const name = b.querySelector('#gnm').value.trim(); if (!name) { toast('Upiši naziv plana'); return; }
      const ids = [...b.querySelectorAll('[data-gr]:checked')].map(x => x.dataset.gr);
      if (!ids.length) { closeModal(); toast('Napravi prvi trening u planu ' + name); editRoutine(null, name); return; }
      for (const id of ids) { const r = S.routines.find(x => x.id === id); r.folder = name; const {id: rid, ...d} = r; await Store.put('routines', rid, d); }
      const st = ls.get('tl_fold', {}) || {}; st[name] = true; ls.set('tl_fold', st);
      closeModal(); toast('Plan ' + name + ' spremljen'); render();
    };
  });
}
function relDay(t) { const d = Math.round((new Date(new Date().toDateString()) - new Date(new Date(t).toDateString())) / 864e5); return d === 0 ? 'danas' : d === 1 ? 'jučer' : 'prije ' + d + ' dana'; }
const GYM_JOKERS = 1;
function weekGoal(wkStart, pid) { const days = (prof(pid || S.pid) || {}).days || 3; const hol = offs => offs.filter(o => { const d = new Date(wkStart); d.setDate(d.getDate() + o); d.setHours(12); return holiday(d); }).length; if (days === 3) return Math.max(1, 3 - hol([0, 2, 4])); return Math.max(1, days - hol([0, 1, 2, 3, 4])); }
function gymHist(pid) {
  const ws = myW(pid || S.pid).filter(w => !w.challenge); const out = {streak: 0, left: GYM_JOKERS, used: {}};
  if (!ws.length) return out;
  const byWeek = {}; ws.forEach(w => { const k = weekStart(new Date(w.start)).getTime(); byWeek[k] = (byWeek[k] || 0) + 1; });
  const first = Math.min(...Object.keys(byWeek).map(Number)); const cur = weekStart(new Date()).getTime();
  const d = new Date(first);
  for (let i = 0; i < 600 && d.getTime() <= cur; i++, d.setDate(d.getDate() + 7)) {
    const k = d.getTime(); const n = byWeek[k] || 0; const goal = weekGoal(k, pid);
    if (k === first) { if (n) out.streak++; continue; }
    if (n >= goal) { out.streak++; continue; }
    if (k === cur || vacWeek(k, pid)) continue;
    const miss = goal - n; const mk = d.getFullYear() + '-' + d.getMonth(); const u = out.used[mk] || 0;
    if (miss <= GYM_JOKERS - u) { out.used[mk] = u + miss; out.streak++; } else out.streak = 0;
  }
  const now = new Date(); out.left = GYM_JOKERS - (out.used[now.getFullYear() + '-' + now.getMonth()] || 0);
  return out;
}
function weekStreak(pid) { return gymHist(pid).streak; }

/* ---------- routine editor ---------- */
const itTypes = it => { const n = Math.max(0, it.sets || 0); if (Array.isArray(it.types) && it.types.length === n) return it.types.slice(); return Array.from({length: n}, (_, k) => it.fail && k === n - 1 ? 'f' : 'n'); };
function editRoutine(r, folder) {
  const isNew = !r;
  const R = r ? JSON.parse(JSON.stringify(r)) : {id: 'r_' + uid(), profile: S.pid, name: 'Novi trening', sub: '', order: myR().length, items: []};
  if (isNew && folder) R.folder = folder;
  R.items.forEach(it => { it.types = itTypes(it); });
  const plans = [...new Set(S.routines.filter(x => canEditR(x) && !x.until).map(ownFolder).concat([MAIN_F]))].sort((a, b) => a.localeCompare(b, 'hr'));
  let newPlan = false;
  const typeBtn = (t, i, k) => `<button class="stype ${t}" data-st="${i}:${k}" aria-label="Vrsta serije">${t === 'f' ? 'F · do otkaza' : t === 'd' ? 'D · drop set' : 'Radna'}</button>`;
  const draw = () => {
    const cur = R.folder || (R.locked ? MAIN_F : 'Moji treninzi');
    const rows = R.items.map((it, i) => { const tm = isTime(it.ex);
      const wrows = it.warm ? `<div class="srow"><span class="sn w">W</span><span class="xs" style="flex:1">2 serije zagrijavanja, automatski prema radnoj težini</span><button class="btn sm" data-tg="warm" data-i="${i}">Ukloni</button></div>` : '';
      const srows = it.types.map((t, k) => `<div class="srow"><span class="sn ${t}">${t === 'f' ? 'F' : k + 1}</span>${typeBtn(t, i, k)}<span style="flex:1"></span>${it.types.length > 1 ? `<button class="btn sm" data-srm="${i}:${k}" aria-label="Ukloni seriju">×</button>` : ''}</div>`).join('');
      return `<div class="ed"><div class="row" style="flex-wrap:nowrap"><button class="edth" data-exv="${i}" aria-label="Opis vježbe ${esc(exName(it.ex))}">${EX[it.ex] && EX[it.ex].img ? `<img src="img/${esc(it.ex)}_0.jpg" alt="" loading="lazy">` : ico('dumb', 20)}</button><b style="flex:1;cursor:pointer" data-exv="${i}">${it.g ? `<span class="ssl">${esc(it.g)}</span>` : ''}${esc(exName(it.ex))}${EX[it.ex] && EX[it.ex].en ? `<span class="exen">${esc(EX[it.ex].en)}</span>` : ''}</b><button class="btn sm" data-up="${i}" aria-label="Gore">↑</button><button class="btn sm" data-dn="${i}" aria-label="Dolje">↓</button><button class="btn sm" data-sw="${i}" aria-label="Zamijeni">⇄</button><button class="btn sm d" data-rm="${i}" aria-label="Ukloni">×</button></div>
      <div class="g" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div><label>${tm ? 'Sek od' : 'Pon. od'}</label><input data-k="rmin" data-i="${i}" inputmode="numeric" value="${esc(it.rmin)}"></div><div><label>do</label><input data-k="rmax" data-i="${i}" inputmode="numeric" value="${esc(it.rmax)}"></div><div><label>Odmor (s)</label><input data-k="rest" data-i="${i}" inputmode="numeric" value="${esc(it.rest)}"></div><div><label>Superset</label><select data-k="g" data-i="${i}">${['', 'A', 'B', 'C', 'D', 'E'].map(g => `<option ${it.g === g || (!it.g && !g) ? 'selected' : ''} value="${g}">${g || '–'}</option>`).join('')}</select></div></div>
      <div class="sets2">${wrows}${srows}</div>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-sadd="${i}">+ Serija</button>${it.warm ? '' : `<button class="btn sm" data-tg="warm" data-i="${i}">+ Zagrijavanje</button>`}<button class="tg o ${it.opt ? 'on' : ''}" data-tg="opt" data-i="${i}">Neobavezno</button></div></div>`; }).join('');
    modal(isNew ? 'Novi trening' : 'Uredi trening', `<label class="sm mut">Naziv</label><input class="in" id="rnm" value="${esc(R.name)}" maxlength="40"><div style="height:6px"></div><label class="sm mut">Opis</label><input class="in" id="rsb" value="${esc(R.sub || '')}" maxlength="60" placeholder="npr. Prsa · Biceps"><div style="height:6px"></div>
    <label class="sm mut" for="rfdsel">Plan</label><select class="in" id="rfdsel">${plans.concat(plans.includes(cur) ? [] : [cur]).map(f => `<option value="${esc(f)}" ${f === cur && !newPlan ? 'selected' : ''}>${esc(f)}</option>`).join('')}<option value="__new" ${newPlan ? 'selected' : ''}>+ Novi plan…</option></select>
    ${newPlan ? '<div style="height:6px"></div><input class="in" id="rfdnew" maxlength="30" placeholder="Naziv novog plana, npr. Ljeto">' : ''}
    <div class="sec">Vježbe</div><p class="xs mut" style="margin:-4px 0 10px">Svaka serija ima svoj red. Dodirni vrstu serije da je promijeniš: <b>Radna</b> ili <b>F · do otkaza</b> (radiš dok više ne možeš s dobrom tehnikom). <b>W</b> su serije zagrijavanja, koje Spotter sam izračuna prema radnoj težini. <a href="#" id="rleg" style="color:var(--acct)">Sve oznake</a></p>
    ${rows || '<p class="mut">Još nema vježbi.</p>'}
    <button class="btn w" id="radd">+ Dodaj vježbu</button><div style="height:12px"></div><button class="btn p w" id="rsave">Spremi trening</button>${isNew ? '' : '<div style="height:8px"></div><button class="btn d w" id="rdel">Obriši trening</button>'}`, b => {
      const sync = () => { R.name = b.querySelector('#rnm').value.trim() || R.name; R.sub = b.querySelector('#rsb').value.trim();
        const sel = b.querySelector('#rfdsel').value; if (sel === '__new') { const nf = b.querySelector('#rfdnew'); const v = nf ? nf.value.trim() : ''; if (v) R.folder = v; } else if (sel === MAIN_F && R.locked) delete R.folder; else if (sel === 'Moji treninzi' && !R.locked) delete R.folder; else R.folder = sel;
        b.querySelectorAll('[data-k]').forEach(x => { const it = R.items[+x.dataset.i], k = x.dataset.k; if (k === 'g') { if (x.value) it.g = x.value; else delete it.g; } else { const v = parseInt(x.value); if (v >= 0) it[k] = v; } }); };
      b.querySelector('#rfdsel').onchange = e => { sync(); newPlan = e.target.value === '__new'; draw(); if (newPlan) setTimeout(() => { const n = $('#rfdnew'); if (n) n.focus(); }, 30); };
      b.querySelector('#rleg').onclick = e => { e.preventDefault(); sync(); legendModal(draw); };
      if (R.items.length) tipMaybe('red', 700, true);
      b.querySelectorAll('[data-up]').forEach(x => x.onclick = () => { sync(); const i = +x.dataset.up; if (i > 0) [R.items[i - 1], R.items[i]] = [R.items[i], R.items[i - 1]]; draw(); });
      b.querySelectorAll('[data-dn]').forEach(x => x.onclick = () => { sync(); const i = +x.dataset.dn; if (i < R.items.length - 1) [R.items[i + 1], R.items[i]] = [R.items[i], R.items[i + 1]]; draw(); });
      b.querySelectorAll('[data-rm]').forEach(x => x.onclick = () => { sync(); R.items.splice(+x.dataset.rm, 1); draw(); });
      b.querySelectorAll('[data-exv]').forEach(x => x.onclick = () => { sync(); const sh = document.querySelector('#mod .sheet'), sc = sh ? sh.scrollTop : 0; S.exBack = () => { draw(); const s2 = document.querySelector('#mod .sheet'); if (s2) s2.scrollTop = sc; }; exInfo(R.items[+x.dataset.exv].ex); });
      b.querySelectorAll('[data-sw]').forEach(x => x.onclick = () => { sync(); const k = +x.dataset.sw; pickExercise(id => { R.items[k] = Object.assign({}, R.items[k], {ex: id}); draw(); }, draw, R.items[k].ex); });
      b.querySelectorAll('[data-tg]').forEach(x => x.onclick = () => { sync(); const it = R.items[+x.dataset.i]; it[x.dataset.tg] = !it[x.dataset.tg]; if (!it[x.dataset.tg]) delete it[x.dataset.tg]; draw(); });
      b.querySelectorAll('[data-st]').forEach(x => x.onclick = () => { sync(); const [i, k] = x.dataset.st.split(':').map(Number); const it = R.items[i]; it.types[k] = it.types[k] === 'n' ? 'f' : it.types[k] === 'f' ? 'd' : 'n'; draw(); });
      b.querySelectorAll('[data-sadd]').forEach(x => x.onclick = () => { sync(); const it = R.items[+x.dataset.sadd]; it.types.push('n'); it.sets = it.types.length; draw(); });
      b.querySelectorAll('[data-srm]').forEach(x => x.onclick = () => { sync(); const [i, k] = x.dataset.srm.split(':').map(Number); const it = R.items[i]; it.types.splice(k, 1); it.sets = it.types.length; draw(); });
      b.querySelector('#radd').onclick = () => { sync(); pickExercise(id => { R.items.push(isTime(id) ? {ex: id, sets: 2, rmin: 30, rmax: 60, rest: 60, types: ['n', 'n']} : {ex: id, sets: 3, rmin: 8, rmax: 12, rest: 90, types: ['n', 'n', 'n']}); draw(); }, draw); };
      b.querySelector('#rsave').onclick = async () => { sync(); if (b.querySelector('#rfdsel').value === '__new' && !(b.querySelector('#rfdnew') || {}).value) { toast('Upiši naziv novog plana'); return; }
        R.items.forEach(it => { it.sets = it.types.length; it.fail = it.types.includes('f'); if (!it.fail) delete it.fail; if (it.types.every(t => t === 'n')) delete it.types; });
        const {id, ...d} = R; const i = S.routines.findIndex(x => x.id === id); if (i >= 0) S.routines[i] = R; else S.routines.push(R); await Store.put('routines', id, d); closeModal(); toast('Trening spremljen'); render(); };
      const del = b.querySelector('#rdel'); if (del) del.onclick = () => confirmBox('Obriši trening?', 'Povijest treninga ostaje sačuvana.', 'Obriši', async () => { const old = S.routines.find(x => x.id === R.id); S.routines = S.routines.filter(x => x.id !== R.id); await Store.del('routines', R.id); render(); if (old) undoToast('Trening obrisan', async () => { const {id, ...d} = old; S.routines.push(old); await Store.put('routines', id, d); render(); }); }, true);
    });
  };
  draw();
}

/* ---------- exercise picker / custom ---------- */
function pickExercise(onPick, onBack, like) {
  const L = like && EX[like]; let q = '', m = L ? L.p[0] : '', eq = ''; const pp0 = prof() || {}; const gG = activeGym(); const canOnly = !!(gG && (gG.eq || []).length);
  const norm = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const draw = () => {
    const qq = norm(q);
    const score = e => !L ? 0 : (e.p[0] === L.p[0] ? 4 : e.p.some(x => L.p.includes(x)) ? 2 : 0) + e.s.filter(x => L.p.includes(x) || L.s.includes(x)).length * .5 + (e.eq === L.eq ? .5 : 0);
    const list = Object.values(EX).filter(e => e.id !== like && (!m || e.p.includes(m) || (!L && e.s.includes(m))) && (!eq || e.eq === eq) && (!canOnly || !pp0.onlyGym || gymHas(e.id)) && (!qq || norm(e.n).includes(qq) || norm(e.en || '').includes(qq) || norm(e._hr || '').includes(qq) || norm(e._en || '').includes(qq) || e.p.concat(e.s).some(x => norm(MUS[x]).includes(qq)) || norm(EQ[e.eq] || '').includes(qq))).sort((a, b) => score(b) - score(a) || a.n.localeCompare(b.n));
    const html = `${L ? `<p class="sm mut" style="margin-top:0">Vježbe za ${esc(L.p.map(x => MUS[x]).join(', '))}, najsličnije prve. Odaberi drugu mišićnu skupinu ili "Sve" za ostale.</p>` : ''}<input class="in" id="pq" placeholder="Traži vježbu ili mišić" value="${esc(q)}"><div style="height:8px"></div>
    <div class="row pfil" style="gap:8px;flex-wrap:nowrap;margin-bottom:8px"><select class="in" id="pfm" aria-label="Mišić"><option value="">Svi mišići</option>${Object.entries(MUS).map(([k, v]) => `<option value="${k}"${m === k ? ' selected' : ''}>${v}</option>`).join('')}</select><select class="in" id="pfe" aria-label="Oprema"><option value="">Sva oprema</option>${Object.entries(EQ).map(([k, v]) => `<option value="${k}"${eq === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
    ${canOnly ? `<div class="row" style="flex-wrap:nowrap;padding:2px 2px 8px"><span style="flex:1" class="sm"><b>Samo moj gym</b><span class="exen">vježbe za koje ${esc(gG.name)} ima opremu</span></span><button class="tgl${pp0.onlyGym ? ' on' : ''}" id="ponly" aria-pressed="${!!pp0.onlyGym}" aria-label="Samo moj gym"></button></div>` : ''}
    ${!q && !m && !eq && !L ? (() => { const seen = []; myW().slice(0, 30).forEach(w => (w.entries || []).forEach(en => { if (EX[en.ex] && !seen.includes(en.ex) && !isCardio(en.ex)) seen.push(en.ex); })); const R = seen.slice(0, 8); return R.length ? `<div class="sec" style="margin:6px 0 4px">Nedavno</div><div>${R.map(id => { const e = EX[id]; return `<button class="pick" data-id="${esc(e.id)}">${e.img ? `<span class="thumb"><img src="img/${esc(e.id)}_1.jpg" alt="" loading="lazy">${exFig(e.id, 15)}</span>` : `<span class="thumb">${exFig(e.id, 15)}</span>`}<span><b>${esc(e.n)}</b>${e.en ? `<span class="exen">${esc(e.en)}</span>` : ''}<span class="xs mut">${esc(e.p.map(x => MUS[x]).join(', '))} · ${esc(EQ[e.eq] || '')}</span></span></button>`; }).join('')}</div>` : ''; })() : ''}
    ${!q && !m && !eq && !L ? (() => { const B = BASIC_EX.filter(id => EX[id] && (!canOnly || !pp0.onlyGym || gymHas(id))); return B.length ? `<div class="sec" style="margin:6px 0 4px">Osnovne vježbe</div><div>${B.map(id => { const e = EX[id]; return `<button class="pick" data-id="${esc(e.id)}">${e.img ? `<span class="thumb"><img src="img/${esc(e.id)}_1.jpg" alt="" loading="lazy">${exFig(e.id, 15)}</span>` : `<span class="thumb">${exFig(e.id, 15)}</span>`}<span><b>${esc(e.n)}</b>${e.en ? `<span class="exen">${esc(e.en)}</span>` : ''}<span class="xs mut">${esc(e.p.map(x => MUS[x]).join(', '))} · ${esc(EQ[e.eq] || '')}</span></span></button>`; }).join('')}</div><div class="sec" style="margin:14px 0 4px">Sve vježbe od A do Ž</div>` : ''; })() : ''}
    <div>${list.map(e => `<button class="pick" data-id="${esc(e.id)}">${e.img ? `<span class="thumb"><img src="img/${esc(e.id)}_1.jpg" alt="" loading="lazy">${exFig(e.id, 15)}</span>` : `<span class="thumb">${exFig(e.id, 15)}</span>`}<span><b>${esc(e.n)}</b>${e.en ? `<span class="exen">${esc(e.en)}</span>` : ''}<span class="xs mut">${esc(e.p.map(x => MUS[x]).join(', '))} · ${esc(EQ[e.eq] || '')}</span></span></button>`).join('') || '<p class="mut">Nema rezultata.</p>'}</div>
    <div style="height:10px"></div><button class="btn w" id="pnew">+ Nova vlastita vježba</button>`;
    modal(L ? 'Zamijeni: ' + L.n : 'Odaberi vježbu', html, b => { b.closest('.sheet').classList.add('tall');
      const inp = b.querySelector('#pq'); inp.oninput = () => { q = inp.value; const pos = inp.selectionStart; draw(); const n = $('#pq'); n.focus(); n.setSelectionRange(pos, pos); };
      b.querySelector('#pfm').onchange = ev => { m = ev.target.value; draw(); }; b.querySelector('#pfe').onchange = ev => { eq = ev.target.value; draw(); };
      const po = b.querySelector('#ponly'); if (po) po.onclick = async () => { pp0.onlyGym = !pp0.onlyGym; await saveProf(pp0); draw(); };
      b.querySelectorAll('.mchips .on').forEach(c => { const p = c.parentElement; p.scrollLeft = c.offsetLeft - p.clientWidth / 2 + c.clientWidth / 2; });
      b.querySelectorAll('[data-id]').forEach(x => x.onclick = () => { closeModal(); onPick(x.dataset.id); });
      b.querySelector('#pnew').onclick = () => newExercise(id => { closeModal(); onPick(id); });
      $('#mx').onclick = () => { closeModal(); if (onBack) onBack(); };
    });
  };
  draw();
}
function newExercise(done) {
  const sel = {p: [], s: []};
  const draw = () => modal('Nova vježba', `<label class="sm mut">Naziv</label><input class="in" id="xn" maxlength="50" value="${esc(sel.n || '')}"><div style="height:8px"></div><label class="sm mut">Oprema</label><select class="in" id="xe">${Object.entries(EQ).map(([k, v]) => `<option value="${k}" ${sel.eq === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
  <h2>Glavni mišići</h2><div class="row">${Object.entries(MUS).map(([k, v]) => `<button class="tg f ${sel.p.includes(k) ? 'on' : ''}" data-pp="${k}">${v}</button>`).join('')}</div>
  <h2>Pomoćni mišići</h2><div class="row">${Object.entries(MUS).map(([k, v]) => `<button class="tg w ${sel.s.includes(k) ? 'on' : ''}" data-ss="${k}">${v}</button>`).join('')}</div>
  <div style="height:14px"></div><button class="btn p w" id="xs">Spremi vježbu</button>`, b => {
    const keep = () => { sel.n = b.querySelector('#xn').value; sel.eq = b.querySelector('#xe').value; };
    b.querySelectorAll('[data-pp]').forEach(x => x.onclick = () => { keep(); const k = x.dataset.pp; sel.p = sel.p.includes(k) ? sel.p.filter(y => y !== k) : [...sel.p, k]; sel.s = sel.s.filter(y => y !== k); draw(); });
    b.querySelectorAll('[data-ss]').forEach(x => x.onclick = () => { keep(); const k = x.dataset.ss; sel.s = sel.s.includes(k) ? sel.s.filter(y => y !== k) : [...sel.s, k]; sel.p = sel.p.filter(y => y !== k); draw(); });
    b.querySelector('#xs').onclick = async () => { keep(); const n = (sel.n || '').trim(); if (!n) { toast('Upiši naziv'); return; } if (!sel.p.length) { toast('Odaberi barem jedan glavni mišić'); return; } const id = 'c_' + uid(); const e = {n, eq: sel.eq || 'db', p: sel.p, s: sel.s, img: 0, cue: ''}; S.custom.push({id, ...e}); rebuildEx(); await Store.put('exercises', id, e); toast('Vježba dodana'); done(id); };
  });
  draw();
}

/* ---------- active workout ---------- */
function mkSets(ex, it, pid) {
  const h = histFor(ex, null, true, pid)[0]; const prev = h ? h.e.sets.filter(working) : [];
  const sg = suggest(ex, it, pid);
  const ty = Array.isArray(it.types) && it.types.length === it.sets ? it.types : null;
  return Array.from({length: it.sets}, (_, i) => ({t: ty ? (ty[i] === 'f' ? 'f' : ty[i] === 'd' ? 'd' : 'n') : it.fail && i === it.sets - 1 ? 'f' : 'n', w: sg ? sg.w : (prev[i] ? prev[i].w : ''), r: '', done: false}));
}
function mkEntry(item, exId, partner) {
  const ex = exId || item.ex; const it = item && item.sets ? item : Object.assign({sets: 3, rmin: isTime(ex) ? 30 : 8, rmax: isTime(ex) ? 60 : 12, rest: 90}, item || {}, {ex});
  if (isCardio(ex)) return {ex, item: Object.assign({sets: 1}, item || {}, {ex}), sets: [], cardio: {min: '', km: '', int: (item && item.int) || 2, done: false}};
  const e = {ex, item: it, sets: mkSets(ex, it, S.pid)};
  const pp = partner === undefined ? (S.active && S.active.partner) : partner;
  if (pp) e.sets2 = mkSets(ex, it, pp);
  return e;
}
function deloadItem(it) { const o = Object.assign({}, it, {sets: Math.max(1, Math.ceil(it.sets / 2)), fail: false}); delete o.types; return o; }
/* planirani broj serija vježbe (bez zagrijavanja i drop setova): služi da prepoznamo stvarnu izmjenu treninga, a ne preskočene vježbe */
const planN = e => e.cardio ? 1 : (e.sets || []).filter(s => s.t !== 'w' && s.t !== 'd').length;
function startWorkout(r, opts) {
  opts = opts || {};
  if (!S.active) Usage.hit(opts.challenge ? 'start_challenge' : opts.partner ? 'start_duo' : opts.quick ? 'start_quick' : r ? 'start_routine' : 'start_empty');
  if (S.active) { toast('Već imaš trening u tijeku'); S.active.open = true; render(); return; }
  if (r && r.wod && !opts.items) { wodModal(r.wod); return; }
  const items = opts.items || (r ? r.items : []);
  const partner = opts.partner || null;
  S.active = {id: 'w_' + uid(), profile: S.pid, partner, id2: partner ? 'w_' + uid() : null, routine: opts.items ? null : (r ? r.id : null), quick: !!opts.quick, challenge: !!opts.challenge, name: opts.name || (r ? r.name : 'Prazan trening'), start: Date.now(), open: true, entries: []};
  if (r && r.deload) S.active.deload = true; if (inDeload()) S.active.deload = true;
  const pmd = r && !opts.items && planMode(ownFolder(r)) && planMode(ownFolder(r)).mode === 'deload';
  S.active.entries = items.map(it => mkEntry(inDeload() || pmd ? deloadItem(it) : it, null, partner));
  S.active.entries.forEach((e, i) => { if (e.item && e.item.warm) { e.sets = autoWarm(e, e.sets, i, 'a'); if (e.sets2) e.sets2 = autoWarm(e, e.sets2, i, 'b'); } });
  if (inDeload() && !opts.name) S.active.name += ' (deload)';
  if (pmd && !inDeload() && !opts.name && progFolderOf(r)) S.active.name += ' (tjedan ' + progFolderOf(r).wk + ')';
  { const pm = r && !opts.items && !inDeload() ? applyPlanMode(r, S.active.entries) : null; if (pm && !opts.name) S.active.name += pm.prog ? ' (tjedan ' + pm.wk + ')' : ' (' + PM_L[pm.mode] + ')'; else if (!pm && !opts.name && !opts.items && progFolderOf(r)) S.active.name += ' (tjedan ' + progFolderOf(r).wk + ')'; if (progFolderOf(r) && !opts.items) S.active.prog = progFolderOf(r).P.id; }
  if (!inDeload() && !opts.challenge && (inIntense() || opts.quick)) { addDrops(S.active.entries); if (inIntense() && !opts.name) S.active.name += ' (intenzivno)'; }
  S.active.base = S.active.entries.map(e => [e.ex, planN(e)]);
  saveDraft(); render(); window.scrollTo(0, 0);
}
let draftT;
function saveDraft(now) {
  clearTimeout(draftT);
  const go = () => { if (!S.active || S.active.editing) return; const {open, ...d} = S.active; S.drafts[S.pid] = d; ls.set('tl_draft_' + S.pid, d); Store.put('drafts', S.pid, {draft: JSON.stringify(d)}).catch(() => {}); };
  if (now) go(); else draftT = setTimeout(go, 1500);
}
function clearDraft() { clearTimeout(draftT); delete S.drafts[S.pid]; ls.set('tl_draft_' + S.pid, null); Store.del('drafts', S.pid).catch(() => {}); }
function bfAll() {
  const A = S.active; if (!A) return;
  A.entries.forEach(e => { const it = e.item || {}; if (e.cardio) { e.cardio.done = true; if (!num(e.cardio.min)) e.cardio.min = it.cmin || 30; return; }
    [e.sets, e.sets2].forEach(ss => (ss || []).forEach(s => { if (s.done) return; if (s.r === '' || s.r == null) s.r = s.t === 'w' ? (s.pr0 || it.rmin || 10) : (it.rmin || 10); s.done = true; })); });
  saveDraft(); render(); toast('Sve označeno. Ispravi kile i ponavljanja gdje je bilo drugačije, pa Spremi.');
}
function discardActive() { const ed = S.active && S.active.editing; const A0 = S.active; if (A0 && !ed && !A0.backfill && (Date.now() - A0.start > 5 * 60000 || (A0.entries || []).some(e => (e.sets || []).some(x => x.done)))) { const p = prof(); if (p) { p.discN = (p.discN || 0) + 1; saveProf(p); } } S.active = null; stopTimer(); if (!ed) clearDraft(); render(); }
function prevLine(ex, pid) { const h = histFor(ex, S.active.id, true, pid)[0]; if (!h) return ''; const ws = h.e.sets.filter(working); return ws.map(s => isTime(ex) ? tTxt(s) : (s.w ? wx(ex, s.w, pid) + '×' : '') + s.r).join(' · '); }
const SETS = (e, who) => who === 'b' ? e.sets2 : e.sets;
const PIDW = who => who === 'b' ? S.active.partner : S.active.profile;
const pname = pid => { const p = S.profiles.find(x => x.id === pid); return p ? p.name : ''; };
function setTable(e, i, who) {
  const A = S.active; const pid = PIDW(who); const x = EX[e.ex] || {n: '', p: [], s: [], eq: 'db'}; const it = e.item || {};
  const sg = A.editing ? null : suggest(e.ex, it, pid);
  const h = histFor(e.ex, A.id, true, pid)[0]; const prev = h ? h.e.sets.filter(working) : [];
  let wi = 0;
  const curJ = A.editing ? -1 : SETS(e, who).findIndex(o => !o.done);
  const rows = SETS(e, who).map((s, j) => { const lab = s.t === 'w' ? 'W' : s.t === 'f' ? 'F' : s.t === 'd' ? 'D' : String(++wi); const pv = s.t === 'w' ? null : prev[wi - 1 + (s.t === 'f' ? 1 : 0)] || prev[prev.length - 1]; const k = `${who}.${i}.${j}`;
    return `<tr class="${s.done ? 'dn' : j === curJ ? 'cur' : ''}${s.t === 'f' ? ' fl' : ''}"><td><button class="st ${s.t}" data-ty="${k}" aria-label="Vrsta serije">${lab}</button></td><td class="prev">${pv ? (isTime(e.ex) ? tTxt(pv) : (pv.w ? wx(e.ex, pv.w, pid) + '×' : '') + pv.r) : '–'}</td>
    <td>${e.ex === 'assist_pu' ? `<input data-as="${k}" inputmode="decimal" value="${esc(s.as ?? '')}" placeholder="pomoć kg" aria-label="Pomoć sprave u kg">` : e.ex === 'band_pu' ? `<select data-bsel="${k}" aria-label="Traka">${[3, 2, 1, 0].map(b => `<option value="${b}"${(s.band != null ? num(s.band) : lastAid(e.ex, 'band', null, 0, pid)) === b ? ' selected' : ''}>${BAND[b][0]}</option>`).join('')}</select>` : isTW(e.ex) ? `<input data-kg="${k}" inputmode="decimal" value="${esc(s.kg ?? '')}" placeholder="${esc(lastKg(e.ex, pid) || 'kg')}" aria-label="Kile">` : isTime(e.ex) ? (s.done || A.editing ? '' : `<button class="btn sm swb" data-sw="${k}" aria-label="Štoperica">▶</button>`) : `<input data-w="${k}" inputmode="decimal" value="${esc(toU(e.ex, s.w, pid) ?? '')}" placeholder="${x.eq === 'bw' ? '+' + unitOf(e.ex, pid) : unitOf(e.ex, pid)}">`}</td>
    <td><input data-r="${k}" inputmode="numeric" value="${esc(s.r ?? '')}" placeholder="${esc(s.t === 'w' ? (s.pr0 || '') : s.t === 'f' ? 'max' : (sg ? sg.r : it.rmin || ''))}"></td><td><button class="ck" data-ck="${k}" aria-label="Gotovo">✓</button>${s.done && s.rpe ? `<i class="rdot r${s.rpe} tdot" title="${RPE_L[s.rpe]}"></i>` : ''}${s.pr ? '<span class="pr-mark">REKORD</span>' : ''}</td></tr>${s.t === 'f' && !s.done ? `<tr class="flnote"><td colspan="5">DO OTKAZA: radi dok više ne možeš s dobrom tehnikom, pa upiši težinu i koliko si ponavljanja stvarno napravio</td></tr>` : ''}`; }).join('');
  const p = S.profiles.find(y => y.id === pid) || {};
  const head = A.partner ? `<div class="row" style="padding:6px 12px 0"><span class="dot" style="background:${esc(p.color || 'var(--acc)')}"></span><b class="sm">${esc(p.name || '')}</b>${sg ? `<span class="xs sug" style="margin-left:auto">${esc(sg.txt)}</span>` : ''}</div>` : '';
  return head + `<table class="sets"><thead><tr><th>Serija</th><th>Prošli</th><th>${isTime(e.ex) ? '' : unitOf(e.ex, pid)}</th><th>${isTime(e.ex) ? 'sek' : 'pon.'}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
}
const WU = [['cardio', 'Kardio 5 min', 'bicikl, traka ili veslač, lagano do blagog znojenja'], ['mob', 'Mobilnost 2–3 min', 'kruženje ramenima, kukovima i gležnjevima, par čučnjeva bez utega']];
function warmupCard(A) {
  if (A.editing || A.challenge) return '';
  const wu = A.wu || {}; const all = WU.every(([k]) => wu[k]); const started = A.entries.some(e => allSetsOf(e).some(o => o.done));
  if (all || !A.wuOpen) return `<button class="card" id="wuopen" style="width:100%;text-align:left;display:flex;align-items:center;gap:10px;padding:10px 14px"><span class="ckc${all || started ? ' on' : ''}">${all || started ? '✓' : ''}</span><span style="flex:1"><b>${all ? 'Zagrijavanje odrađeno' : 'Zagrijavanje'}</b>${all || started ? '' : '<span class="xs mut" style="display:block">kardio 5 min i mobilnost prije prve vježbe</span>'}</span><span class="xs mut">${all ? 'uredi' : 'otvori'}</span></button>`;
  return `<div class="card"><b>Zagrijavanje</b><p class="xs mut" style="margin:2px 0 8px">Prije prve vježbe. Serije zagrijavanja s utegom dodaješ gumbom Zagrijavanje kod vježbe.</p>${WU.map(([k, n, d]) => `<button class="wu" data-wu="${k}"><span class="ckc ${wu[k] ? 'on' : ''}">${wu[k] ? '✓' : ''}</span><span style="flex:1;text-align:left"><b>${n}</b><br><span class="xs mut">${d}</span></span></button>`).join('')}</div>`;
}
function grpOf(i) { const E = S.active.entries; const g = (E[i].item || {}).g; let a = i, b = i; if (g) { while (a > 0 && (E[a - 1].item || {}).g === g) a--; while (b < E.length - 1 && (E[b + 1].item || {}).g === g) b++; } return [a, b]; }
const entryDone = e => { if (e.cardio) return !!e.cardio.done; const ws = allSetsOf(e).filter(o => o.t !== 'w'); return ws.length > 0 && ws.every(o => o.done); };
function grpDone(i) { const [a, b] = grpOf(i); for (let k = a; k <= b; k++) if (!entryDone(S.active.entries[k])) return false; return true; }
function setGrpOpen(i, v) { const [a, b] = grpOf(i); for (let k = a; k <= b; k++) S.active.entries[k].open = v; }
function openNextFrom(i) { const E = S.active.entries; const [, b] = grpOf(i); let k = E.findIndex((e, n) => n > b && !entryDone(e)); if (k < 0) k = E.findIndex(e => !entryDone(e)); if (k < 0) return -1; setGrpOpen(k, true); return grpOf(k)[0]; }
function initOpen(A) { if (A.openInit) return; A.openInit = true; if (A.editing) { A.entries.forEach(e => e.open = true); return; } A.entries.forEach(e => e.open = false); const k = A.entries.findIndex(e => !entryDone(e)); if (k >= 0) setGrpOpen(k, true); }
function doneSummary(e) { const ws = e.sets.filter(s => s.done && s.t !== 'w'); if (!ws.length) return ''; return ws.map(s => isTime(e.ex) ? tTxt(s) : (s.w ? wx(e.ex, s.w, S.active.profile) + '×' : '') + s.r).join(', '); }
function tableView(A) { if (A.editing) return false; const v = A.view || ls.get('tl_view', null); return v ? v === 'tab' : !!A.partner; }
function cellVal(e, s, who) {
  const it = e.item || {}; const pid = PIDW(who);
  let r = s.r; if (r === '' || r == null) { if (s.t === 'w') r = s.pr0 || ''; else if (s.t === 'f') r = ''; else { const sg = suggest(e.ex, it, pid); r = sg ? sg.r : it.rmin || ''; } }
  return {w: s.w, r, band: s.band, as: s.as, done: s.done};
}
function cellTxt(e, v, who) { const pid = PIDW(who); if (isTime(e.ex)) return (v.r || '?') + ' s' + (num(v.kg) > 0 ? ' · ' + fmt(num(v.kg)) + ' kg' : ''); return (num(v.w) > 0 ? wx(e.ex, v.w, pid) + '×' : (EX[e.ex] && EX[e.ex].eq === 'bw' ? '' : '— × ')) + (v.r === '' || v.r == null ? '—' : v.r) + (AIDX(e.ex) && v.done && aidTxt(e.ex, v) ? ' · ' + aidTxt(e.ex, v) : ''); }
function pairCard(ga) {
  const A = S.active; const [a, b] = grpOf(ga); const idxs = []; for (let k = a; k <= b; k++) idxs.push(k);
  const wd = k => allSetsOf(A.entries[k]).filter(o => o.t !== 'w' && o.done).length;
  let sel = A.tsel && A.tsel[ga] != null && A.tsel[ga] >= a && A.tsel[ga] <= b ? A.tsel[ga] : idxs.filter(k => !entryDone(A.entries[k])).sort((x, y) => wd(x) - wd(y) || x - y)[0];
  if (sel == null) sel = a;
  const e = A.entries[sel]; const it = e.item || {}; const x = EX[e.ex] || {n: '', p: [], s: []};
  const whos = ['a'].concat(A.partner && e.sets2 ? ['b'] : []);
  const swb = A.editing ? '' : `<button class="pswap" data-pswap="${ga}:${sel}" aria-label="Zamijeni redoslijed vježbi u supersetu" title="Zamijeni redoslijed">⇄</button>`;
  const tabs = b > a ? `<div class="ptabs">${idxs.map((k, n) => (n === 1 ? swb : '') + `<button class="${k === sel ? 'on' : ''}${entryDone(A.entries[k]) ? ' dn' : ''}" data-tsel="${ga}:${k}">${esc((A.entries[k].item || {}).g || '')}${k - a + 1} · ${esc(exName(A.entries[k].ex).replace(/\s*\(.*\)/, ''))}</button>`).join('')}</div>` : '';
  const range = it.rmin ? (isTime(e.ex) ? it.rmin + '–' + it.rmax + ' s' : it.rmin + '–' + it.rmax + ' pon.') : '';
  const tags = (it.fail ? '<span class="badge b-f" data-tip="Zadnju seriju radi do otkaza: dok ne možeš napraviti još jedno ponavljanje čisto.">ZADNJA DO OTKAZA</span> ' : '') + (it.g === 'Krug' ? '<span class="badge b-g">Kružno</span> ' : '');
  const rowsN = Math.max(...whos.map(w => SETS(e, w).length));
  let wi = 0; const curJ = Math.min(...whos.map(w => { const j = SETS(e, w).findIndex(o => !o.done); return j < 0 ? 99 : j; }));
  const wdn = w => SETS(e, w).filter(o => o.done).length; const left = w => SETS(e, w).some(o => !o.done);
  const turn = whos.filter(left).sort((p, q) => wdn(p) - wdn(q) || (p === 'a' ? -1 : 1))[0] || null;
  const prevS = whos.length === 1 && !A.editing ? ((histFor(e.ex, A.id, true, A.profile)[0] || {}).e || {sets: []}).sets.filter(working) : null; let pwi = 0;
  const rows = []; for (let j = 0; j < rowsN; j++) {
    const s0 = SETS(e, 'a')[j] || SETS(e, whos[whos.length - 1])[j]; const lab = s0.t === 'w' ? 'W' : s0.t === 'f' ? 'F' : String(++wi);
    const pv = prevS && s0.t !== 'w' ? prevS[pwi++] : null;
    rows.push(`<div class="prow${j === curJ ? ' cur' : ''}${s0.t === 'w' ? ' w' : ''}"><span class="pl ${s0.t}">${lab}</span>${prevS ? `<span class="pprev">${pv ? esc(cellTxt(e, {w: pv.w, r: pv.r, kg: pv.kg, band: pv.band, as: pv.as, done: true}, 'a')) : '–'}</span>` : ''}${whos.map(w => { const s = SETS(e, w)[j]; if (!s) return '<span class="pcell em"></span>'; const v = cellVal(e, s, w); const k = `${w}.${sel}.${j}`; return `<button class="pcell${s.done ? ' ok' : ''}${S.justDone === k ? ' pop' : ''}${s.t === 'f' && !s.done ? ' fl' : ''}${w === turn && j === SETS(e, w).findIndex(o => !o.done) ? ' tcur' : ''}" data-pc="${k}">${s.done ? '✓ ' : ''}${esc(cellTxt(e, s.done ? {w: s.w, r: s.r, kg: s.kg} : Object.assign({}, v, {kg: s.kg}), w))}${s.pr ? ' <b class="prb">PR</b>' : ''}</button>`; }).join('')}</div>`);
  }
  const names = prevS && prevS.length ? `<div class="prow hd"><span class="pl"></span><span class="pprev" style="font-weight:800">Prošli put</span><span class="xs mut" style="flex:1;text-align:center;font-weight:800">Danas</span></div>` : whos.length > 1 ? `<div class="prow hd"><span class="pl"></span>${whos.map(w => { const p = prof(PIDW(w)) || {}; return `<span class="pn${w === turn ? ' turn' : ''}" style="--pc:${esc(p.color || 'var(--acc)')}"><i style="background:${esc(p.color || 'var(--acc)')}"></i>${esc(p.name || '')}${w === turn ? '<em>na redu</em>' : ''}</span>`; }).join('')}</div>` : '';
  let go = ''; if (turn) { const tj = SETS(e, turn).findIndex(o => !o.done); const tp = prof(PIDW(turn)) || {}; const so = SETS(e, turn)[tj]; const n = so.t === 'w' ? 'zagrijavanje' : 'serija ' + SETS(e, turn).slice(0, tj + 1).filter(z => z.t !== 'w').length; const tc = tp.color || 'var(--acc)';
    go = `<div style="padding:4px 12px 0"><button class="btn w fgo" data-pcgo="${turn}.${sel}.${tj}" style="background:${esc(tc)};border-color:${esc(tc)};color:${onCol(tc)}">✓ ${whos.length > 1 ? esc(tp.name || '') + ': ' : ''}${n}${so.t === 'w' ? ' gotovo' : ' gotova'}</button></div>`; }
  return `<div class="ex pcard" id="ex${ga}">${tabs}<div class="h">${x.img ? `<button class="thumb" data-info="${sel}" aria-label="Kako se izvodi"><img src="img/${esc(e.ex)}_1.jpg" alt="">${exFig(e.ex, 17)}</button>` : `<button class="thumb" data-info="${sel}" aria-label="Info">${exFig(e.ex, 17)}</button>`}<button class="tog" data-tog="${ga}"><span class="nm">${esc(x.n)}</span>${x.en ? `<span class="exen">${esc(x.en)}</span>` : ''}<span class="xs mut" style="display:block;margin-top:3px">${range ? 'Cilj ' + esc((it.sets || '') + ' × ' + range) : ''}</span><span style="display:block;margin-top:3px">${tags}</span></button><button class="btn sm" data-menu="${sel}" aria-label="Opcije">⋯</button></div>
  ${(prof().notes || {})[e.ex] ? `<div class="note" style="margin:0 12px 6px">${ico('pen', 14)} ${esc(prof().notes[e.ex])}</div>` : ''}${(() => { if (!AIDX(e.ex) || whos.length > 1) return ''; const ss = SETS(e, 'a'), cj = ss.findIndex(o => !o.done); if (cj < 0) return ''; const s1 = ss[cj], k1 = 'a.' + sel + '.' + cj; if (e.ex === 'band_pu') { const cb = s1.band != null ? num(s1.band) : lastAid(e.ex, 'band', ss, cj, A.profile); return `<div class="seg" style="margin:0 12px 8px">${[3, 2, 1, 0].map(b => `<button data-band="${k1}:${b}" class="${cb === b ? 'on' : ''}">${BAND[b][0]}</button>`).join('')}</div>`; } return `<div class="row" style="flex-wrap:nowrap;margin:0 12px 8px;gap:10px"><span class="sm" style="flex:1">Pomoć sprave (kg)</span><input class="in" style="width:110px" data-as="${k1}" inputmode="decimal" value="${esc(s1.as ?? '')}" placeholder="${esc(lastAid(e.ex, 'as', ss, cj, A.profile) ?? 'kg')}"></div>`; })()}<div class="pgrid">${names}${rows.join('')}</div>${go}
  <div class="ft"><span class="xs mut" style="flex:1">Dodir = odrađeno · dodir na ✓ = ispravi</span>${e.sets.some(s => s.done) || (e.sets2 || []).some(s => s.done) ? '' : `<button class="btn sm busyb" data-busy="${sel}">Zauzeto</button>`}<button class="btn sm addb" data-add="${sel}">+ Serija</button></div></div>`;
}
function bindPairCell(el) {
  let t = null, long = false;
  const start = () => { long = false; t = setTimeout(() => { long = true; const k0 = el.dataset.pc, [, , j0, , s0] = idx(k0); (s0[j0] && s0[j0].done ? doneEditor : cellEditor)(k0); }, 480); };
  const stop = () => clearTimeout(t);
  el.addEventListener('pointerdown', start); el.addEventListener('pointerup', stop); el.addEventListener('pointerleave', stop); el.addEventListener('pointercancel', stop);
  el.addEventListener('contextmenu', ev => ev.preventDefault());
  el.onclick = () => { if (long) return; const key = el.dataset.pc; const [e, , j, who, ss] = idx(key); const s = ss[j];
    if (s.done) return doneEditor(key);
    if (isTime(e.ex)) return stopwatch(key, num(cellVal(e, s, who).r));
    if (s.t === 'f') return cellEditor(key);
    const v = cellVal(e, s, who); if (v.r === '' || v.r == null) return cellEditor(key);
    if ((EX[e.ex] || {}).eq !== 'bw' && !(num(s.w) > 0)) return cellEditor(key);
    checkSet(key, {w: s.w, r: num(v.r)}); };
}
/* brisanje točno određene serije (npr. jedno od dva zagrijavanja) */
function delSet(key) {
  Usage.hit('set_del');
  const [e, i, j, , ss] = idx(key); if (ss.length <= 1) { toast('To je jedina serija. Vježbu makneš preko ⋯ › Ukloni vježbu.'); return false; }
  const rm = ss.splice(j, 1)[0]; if (A_().fj && A_().fj[i] != null && A_().fj[i] >= ss.length) A_().fj[i] = ss.length - 1; saveDraft(); render(); undoToast('Serija obrisana', () => { ss.splice(j, 0, rm); saveDraft(); render(); }); return true;
}
const A_ = () => S.active || {};
function delAsk(key) {
  const [e, , j, , ss] = idx(key); const s = ss[j]; if (!s) return; const nm = s.t === 'w' ? 'zagrijavanje' : s.t === 'f' ? 'seriju do otkaza' : s.t === 'd' ? 'drop seriju' : 'radnu seriju';
  if (ss.length <= 1) { toast('To je jedina serija. Vježbu makneš preko ⋯ › Ukloni vježbu.'); return; }
  modal('Ukloniti seriju?', `<p style="margin:-4px 0 14px">${esc(exName(e.ex))}: ${nm} (${j + 1}. od ${ss.length})${s.done ? ', već odrađena' : ''}.</p><div class="row" style="gap:8px;flex-wrap:nowrap"><button class="btn w" id="dno">Odustani</button><button class="btn p w" id="dyes" style="background:var(--fail);border-color:var(--fail)">Ukloni</button></div>`, b => {
    b.querySelector('#dno').onclick = () => closeModal(); b.querySelector('#dyes').onclick = () => { if (delSet(key)) closeModal(); }; });
}
/* dugi pritisak na oznaku serije: vrsta serije i brisanje */
function setMenu(key) {
  const [e, , j, , ss] = idx(key); const s = ss[j];
  const body = () => `<p class="sm mut" style="margin:-4px 0 10px">Serija ${j + 1} od ${ss.length}${s.done ? ' · odrađena' : ''}</p><div class="seg" style="margin:0 0 12px" role="group" aria-label="Vrsta serije">${[['w', 'Zagrij.', 'Zagrijavanje'], ['n', 'Radna', 'Radna serija'], ['f', 'Otkaz', 'Do otkaza'], ['d', 'Drop', 'Drop serija']].map(([k, l, al]) => `<button data-sty="${k}" aria-label="${al}" class="${(s.t || 'n') === k ? 'on' : ''}" aria-pressed="${(s.t || 'n') === k}">${l}</button>`).join('')}</div>
  <button class="btn w" id="sdel" style="color:var(--fail)">${ico('trash', 16)} Obriši ovu seriju</button>`;
  modal(exName(e.ex), body(), b => { const mount = () => {
    b.querySelectorAll('[data-sty]').forEach(x => x.onclick = () => { s.t = x.dataset.sty; saveDraft(); render(); $('#mb').innerHTML = body(); mount(); });
    b.querySelector('#sdel').onclick = () => { if (delSet(key)) closeModal(); }; }; mount(); });
}
function bindSetLong() {
  document.querySelectorAll('[data-ty]').forEach(el => { let t = null; el._long = false;
    const start = () => { el._long = false; t = setTimeout(() => { el._long = true; setMenu(el.dataset.ty); }, 480); }, stop = () => clearTimeout(t);
    el.addEventListener('pointerdown', start); el.addEventListener('pointerup', stop); el.addEventListener('pointerleave', stop); el.addEventListener('pointercancel', stop); el.addEventListener('contextmenu', ev => ev.preventDefault()); });
}
/* ispravak već odrađene serije: ostaje odrađena */
function doneEditor(key) {
  const [e, , j, who, ss] = idx(key); const s = ss[j]; if (!s) return; const pid = PIDW(who); const x = EX[e.ex] || {};
  const tm = isTime(e.ex), hasW = !tm, step = inc(e.ex, pid) || 1, u = unitOf(e.ex, pid); let w = num(s.w) || 0, r = num(s.r) || 0, rpe = s.rpe;
  const stepW = d => { const L = dbList(e.ex, pid); if (L) return d > 0 ? (dbUp(e.ex, w, pid) || w) : (w > L[0] + 1e-6 ? dbDown(e.ex, w - 1e-3, pid) : 0); return Math.max(0, Math.round((w + d * step) * 1000) / 1000); };
  const nm = s.t === 'w' ? 'Zagrijavanje' : s.t === 'd' ? 'Drop serija' : s.t === 'f' ? 'Serija do otkaza' : 'Serija ' + ss.slice(0, j + 1).filter(z => z.t !== 'w' && z.t !== 'd').length;
  const body = () => `<p class="sm mut" style="margin:-4px 0 10px">${A_().partner ? esc(pname(pid)) + ' · ' : ''}${nm} · odrađena. Ispravi kilu ili ponavljanja, serija ostaje odrađena.</p>
  ${isTW(e.ex) ? `<label class="xs mut">Uteg (kg)</label><input class="in" id="dkg" inputmode="decimal" value="${esc(s.kg || '')}" style="margin-bottom:10px">` : ''}${hasW ? `<div class="xs mut">${x.eq === 'bw' ? 'Dodatni uteg' : 'Težina'}</div><div class="stp"><button class="btn" data-dd="w:-1" aria-label="Manje">−</button><div><b>${fmt(toU(e.ex, w, pid))}</b><span class="xs mut"> ${u}</span></div><button class="btn" data-dd="w:1" aria-label="Više">+</button></div>` : ''}
  <div class="xs mut">${tm ? 'Sekunde' : 'Ponavljanja'}</div><div class="stp"><button class="btn" data-dd="r:-1" aria-label="Manje">−</button><div><b>${r}</b><span class="xs mut"> ${tm ? 's' : 'pon.'}</span></div><button class="btn" data-dd="r:1" aria-label="Više">+</button></div>
  ${s.t !== 'w' ? `<div class="xs mut" style="margin-top:6px">Kako je išla?</div><div class="seg" style="margin:4px 0 12px">${[1, 2, 3].map(v => `<button data-drpe="${v}" class="${rpe === v ? 'on' : ''}" aria-pressed="${rpe === v}">${RPE_L[v]}</button>`).join('')}</div>` : ''}
  <button class="btn p w" id="dsave">Spremi ispravak</button>
  <div class="row" style="gap:8px;flex-wrap:nowrap;margin-top:8px"><button class="btn w" id="dundo" style="flex:1">Vrati na neodrađeno</button><button class="btn w" id="ddel" style="flex:1;color:var(--fail)">${ico('trash', 16)} Obriši</button></div>`;
  modal(exName(e.ex), body(), b => { const mount = () => {
    b.querySelectorAll('[data-dd]').forEach(q => q.onclick = () => { const [f, d] = q.dataset.dd.split(':'); if (f === 'w') w = stepW(+d); else r = Math.max(0, r + +d * (tm ? 5 : 1)); $('#mb').innerHTML = body(); mount(); });
    b.querySelectorAll('[data-drpe]').forEach(q => q.onclick = () => { const v = +q.dataset.drpe; rpe = rpe === v ? undefined : v; $('#mb').innerHTML = body(); mount(); });
    b.querySelector('#dsave').onclick = () => { const er = limErr(e.ex, hasW ? w : '', r, pid); if (er) { toast(er); return; } if (!(r > 0)) { toast('Upiši broj ponavljanja'); return; }
      const kgi = b.querySelector('#dkg'); if (kgi) { const v = num(kgi.value); s.kg = v > 0 ? v : ''; }
      if ((hasW && num(s.w) !== w) || num(s.r) !== r) delete s.pr; if (hasW) s.w = w; s.r = r; if (rpe) s.rpe = rpe; else delete s.rpe;
      saveDraft(); closeModal(); render(); toast('Serija ispravljena'); };
    b.querySelector('#dundo').onclick = () => { closeModal(); checkSet(key); };
    b.querySelector('#ddel').onclick = () => { if (delSet(key)) closeModal(); }; }; mount(); });
}
/* zamjena redoslijeda vježbi u supersetu (samo ovaj trening) */
function swapInGroup(ga, sel) {
  const A = S.active; const [a, b] = grpOf(ga); if (b <= a) return; const k = sel < b ? sel + 1 : sel - 1; const E = A.entries;
  [E[sel], E[k]] = [E[k], E[sel]]; if (A.fj) { const f1 = A.fj[sel], f2 = A.fj[k]; delete A.fj[sel]; delete A.fj[k]; if (f2 != null) A.fj[sel] = f2; if (f1 != null) A.fj[k] = f1; }
  A.tsel = A.tsel || {}; A.tsel[a] = a; saveDraft(); render(); toast(b - a === 1 ? 'Zamijenjeno: prvo ide ' + exName(E[a].ex) : exName(E[k].ex) + ' pomaknuta'); Usage.hit('ss_swap');
}
function cellEditor(key) {
  const [e, , j, who, ss] = idx(key); const s = ss[j]; const pid = PIDW(who); const v = cellVal(e, s, who);
  const hasW = !isTime(e.ex) && (EX[e.ex] || {}).eq !== 'bw'; const step = inc(e.ex, pid) || 1;
  const prevW = ss.slice(0, j).reverse().find(o => num(o.w) > 0 && o.t !== 'w'); let w = num(s.w) || (prevW ? num(prevW.w) : 0) || (s.t === 'w' ? 0 : 20), r = num(v.r) || (s.t === 'f' ? num(cellVal(e, Object.assign({}, s, {t: 'n'}), who).r) || 10 : 10);
  const u = unitOf(e.ex, pid);
  const body = () => `<div class="seg" style="margin:-4px 0 10px" role="group" aria-label="Vrsta serije">${[['w', 'Zagrij.', 'Zagrijavanje'], ['n', 'Radna', 'Radna serija'], ['f', 'Otkaz', 'Do otkaza'], ['d', 'Drop', 'Drop serija']].map(([k, l, al]) => `<button data-sty="${k}" aria-label="${al}" class="${(s.t || 'n') === k ? 'on' : ''}" aria-pressed="${(s.t || 'n') === k}">${l}</button>`).join('')}</div><p class="sm mut" style="margin-top:0">${esc(pname(pid))} · ${s.t === 'w' ? 'zagrijavanje' : s.t === 'd' ? 'drop serija: lakša kila odmah nakon prethodne' : s.t === 'f' ? 'serija do otkaza: upiši koliko si stvarno napravio' : 'serija ' + (j + 1)}</p>
  ${isTW(e.ex) ? `<label class="xs mut">Uteg (kg)</label><input class="in" id="ckg" inputmode="decimal" value="${esc(s.kg || lastKg(e.ex, pid) || '')}" style="margin-bottom:10px">` : ''}${hasW ? `<div class="stp"><button class="btn" data-d="w:-1">−</button><div><b>${fmt(toU(e.ex, w, pid))}</b><span class="xs mut"> ${u}</span></div><button class="btn" data-d="w:1">+</button></div>` : ''}
  <div class="stp"><button class="btn" data-d="r:-1">−</button><div><b>${r}</b><span class="xs mut"> ${isTime(e.ex) ? 's' : 'pon.'}</span></div><button class="btn" data-d="r:1">+</button></div>
  <button class="btn p w" id="ced">✓ Odrađeno</button>${isTime(e.ex) ? '<div style="height:8px"></div><button class="btn w" id="cesw">▶ Štoperica</button>' : ''}<button class="btn w" id="cdel" style="margin-top:8px;color:var(--fail)">${ico('trash', 16)} Obriši ovu seriju</button>`;
  modal(exName(e.ex), body(), b => { const mount = () => {
    b.querySelectorAll('[data-sty]').forEach(x => x.onclick = () => { s.t = x.dataset.sty; saveDraft(); render(); $('#mb').innerHTML = body(); mount(); });
    b.querySelectorAll('[data-d]').forEach(x => x.onclick = () => { const [f, d] = x.dataset.d.split(':'); if (f === 'w') w = Math.max(0, Math.round((w + d * step) * 1000) / 1000); else r = Math.max(0, r + d * (isTime(e.ex) ? 5 : 1)); $('#mb').innerHTML = body(); mount(); });
    b.querySelector('#ced').onclick = () => { const kgi = b.querySelector('#ckg'); if (kgi) { const v = num(kgi.value); s.kg = v > 0 ? v : ''; } closeModal(); if (hasW && s.t !== 'w') { for (let k = j + 1; k < ss.length; k++) if (!ss[k].done && ss[k].t !== 'w' && !(num(ss[k].w) > 0 && num(s.w) > 0 && ss[k].w !== s.w)) ss[k].w = w; s.w = w; if (j === ss.findIndex(o => o.t !== 'w')) recalcWarm(e, +key.split('.')[1], who); } checkSet(key, {w: hasW ? w : s.w, r}); };
    const sw = b.querySelector('#cesw'); if (sw) sw.onclick = () => { closeModal(); stopwatch(key, r); };
    b.querySelector('#cdel').onclick = () => { if (delSet(key)) closeModal(); }; }; mount(); });
}
function legendModal(back) {
  const row = (k, t, d) => `<div class="mrow" style="align-items:flex-start;gap:12px"><span style="min-width:46px;text-align:center">${k}</span><span style="flex:1"><b>${t}</b><div class="xs mut">${d}</div></span></div>`;
  modal('Oznake u treningu', row('<span class="st w" style="display:inline-flex;align-items:center;justify-content:center">W</span>', 'Zagrijavanje', 'Lakša serija prije radnih. Ne broji se u statistiku ni rekorde.')
  + row('<span class="st" style="display:inline-flex;align-items:center;justify-content:center">1</span>', 'Radna serija', 'Prava serija vježbe. Broj je redni broj radne serije.')
  + row('<span class="st" style="display:inline-flex;align-items:center;justify-content:center">2×</span>', 'Ukloni seriju', 'Dvaput brzo dodirni oznaku serije (1, W, F, D) i potvrdi. Jedan dodir mijenja vrstu serije, a dugi pritisak otvara izbor vrste i brisanje.')
  + row('<span class="st f" style="display:inline-flex;align-items:center;justify-content:center">F</span>', 'Do otkaza (failure)', 'Radiš dok više ne možeš ponoviti s dobrom tehnikom, pa upišeš koliko si stvarno napravio. Spotter iz toga procijeni treba li dodati težinu.')
  + row('<span class="st d" style="display:inline-flex;align-items:center;justify-content:center">D</span>', 'Drop set', 'Odmah nakon serije smanjiš težinu za oko 20 % i radiš do otkaza, bez odmora. Dodaješ ga tipkom „+ Drop set” ispod serija.')
  + row('<b class="prb">PR</b>', 'Rekord', 'Najbolji rezultat dosad na toj vježbi (težina × ponavljanja ili procijenjeni maksimum).')
  + row('<span class="badge b-g">A</span>', 'Superset', 'Vježbe s istim slovom radiš jednu za drugom, a odmaraš tek nakon obje.')
  + row('<span class="badge b-g">Kružno</span>', 'Kružni trening', 'Sve vježbe kruga redom, pa odmor i novi krug (npr. u dnevnom izazovu).')
  + row('<span class="badge b-w">ZAGRIJ</span>', 'Zagrijavanje uz vježbu', 'Spotter sam doda serije zagrijavanja (W) prema radnoj težini.')
  + row('<span class="badge b-o" data-tip="Neobavezna vježba: ako nemaš vremena, slobodno je preskoči.">NEOBAVEZNO</span>', 'Neobavezna vježba', 'Ako nemaš vremena, preskoči je.')
  + '<p class="xs mut">Vrstu serije biraš kod izrade treninga, a tijekom treninga tipkom uz naslov serije ili dodirom na oznaku u tablici.</p>' + '<button class="btn w" id="lggl" style="margin-bottom:8px">Rječnik svih pojmova</button>' + (back ? '<button class="btn p w" id="lgback">Natrag na trening</button>' : ''), b => { const x = b.querySelector('#lgback'); if (x) x.onclick = back; b.querySelector('#lggl').onclick = () => glossaryModal('', () => legendModal(back)); });
}
/* ---------- A: jedna serija u fokusu ---------- */
function focusBlock(e, i) {
  const A = S.active; const pid = A.profile; const it = e.item || {}; const x = EX[e.ex] || {eq: 'db'}; const ss = e.sets;
  const fj = A.fj && A.fj[i] != null && ss[A.fj[i]] ? A.fj[i] : ss.findIndex(o => !o.done);
  const chips = ss.map((o, j) => { const v = cellVal(e, o, 'a'); const lab = o.t === 'w' ? 'W' : o.t === 'f' ? 'F' : o.t === 'd' ? 'D' : String(ss.slice(0, j + 1).filter(z => z.t !== 'w' && z.t !== 'd').length);
    return `<button class="schip${o.done ? ' dn' : ''}${S.justDone === `a.${i}.${j}` ? ' pop' : ''}${j === fj ? ' cur' : ''}${o.t === 'w' ? ' w' : o.t === 'f' ? ' f' : o.t === 'd' ? ' d' : ''}" data-fj="${i}:${j}">${o.done ? '✓ ' : lab + ' · '}${esc(cellTxt(e, o.done ? {w: o.w, r: o.r, kg: o.kg} : Object.assign({}, v, {kg: o.kg}), 'a'))}${o.pr ? ' <b class="prb">PR</b>' : ''}${o.done && o.rpe ? `<i class="rdot r${o.rpe}" aria-label="${RPE_L[o.rpe]}"></i>` : ''}</button>`; }).join('');
  const lj = (() => { let q = -1; ss.forEach((o, j) => { if (o.done && o.t !== 'w') q = j; }); return q; })();
  const rbar = lj >= 0 && (fj < 0 || lj < fj) ? `<div class="frpe"><div class="frl">${esc(ss[lj].t === 'd' ? 'Drop set' : ss[lj].t === 'f' ? 'Serija do otkaza' : 'Serija ' + ss.slice(0, lj + 1).filter(z => z.t !== 'w' && z.t !== 'd').length)} ${ss[lj].t === 'd' ? 'gotov' : 'gotova'} · kako je išla? ${gq('rpe')}</div><div class="frb">${[1, 2, 3].map(v => `<button class="rb${v}${ss[lj].rpe === v ? ' on' : ''}" data-frpe="${i}:${lj}:${v}"><i class="rdot r${v}"></i>${RPE_L[v]}</button>`).join('')}</div></div>` : '';
  if (fj < 0) return `<div class="fblock">${rbar}<div class="fdone">✓ Sve serije su gotove</div><div class="schips">${chips}</div>${lj >= 0 && dropOk(e.ex) && !A.partner ? `<button class="btn sm dropb" data-drop="${i}:${lj}">+ Drop set</button>` : ''}</div>`;
  const s = ss[fj]; const k = `a.${i}.${fj}`; const sg = suggest(e.ex, it, pid);
  const wn = ss.slice(0, fj + 1).filter(z => z.t !== 'w' && z.t !== 'd').length, wt2 = ss.filter(z => z.t !== 'w' && z.t !== 'd').length;
  const title = s.t === 'w' ? 'Zagrijavanje' : s.t === 'd' ? 'Drop set · ~20 % lakše, bez odmora, do otkaza' : s.t === 'f' ? 'Serija ' + wn + ' od ' + wt2 + ' · do otkaza' : 'Serija ' + wn + ' od ' + wt2;
  const tm = isTime(e.ex); const hasW = !tm;
  const step = (f, d) => `<button class="fstep" data-fs="${k}:${f}:${d}" aria-label="${d > 0 ? 'Više' : 'Manje'}">${d > 0 ? '+' : '−'}</button>`;
  const wVal = toU(e.ex, s.w, pid) ?? ''; const rPh = s.t === 'w' ? (s.pr0 || '') : s.t === 'f' ? 'max' : (sg ? sg.r : it.rmin || '');
  return `<div class="fblock">${rbar}<div class="row" style="flex-wrap:nowrap"><b style="flex:1">${title}</b><button class="tg${s.t === 'f' ? ' on f' : s.t === 'w' ? ' on w' : s.t === 'd' ? ' on d' : ''}" data-ty="${k}" aria-label="Vrsta serije">${s.t === 'w' ? 'Zagrij.' : s.t === 'f' ? 'Do otkaza' : s.t === 'd' ? 'Drop' : 'Radna'}</button></div>
  ${s.t === 'f' && !s.done ? '<p class="xs" style="color:var(--fail);margin:6px 0 0;font-weight:700">Radi dok više ne možeš s dobrom tehnikom, pa upiši koliko si stvarno napravio.</p>' : ''}
  ${!s.done && s.t === 'w' && !num(s.w) && hasW ? '<p class="xs mut fhint">Lagano: prazna šipka ili najlakša kila, oko 10 ponavljanja. Samo da zagriješ zglobove, kila nije važna.</p>' : ''}${!s.done && s.t !== 'w' && !num(s.w) && hasW && !sg && x.eq !== 'bw' ? '<p class="xs fhint"><b>Prvi put na ovoj vježbi?</b> Uzmi kilu s kojom možeš 10–12 ponavljanja, a zadnja 2 su teška. Idući put ti Spotter sam predloži kilu.</p>' : ''}
  ${BW_FR[e.ex] && !s.done && !bwAt(Date.now(), pid) ? '<p class="xs mut fhint">Upiši svoju težinu na vagi (Tijelo) pa se i ova vježba računa u dignute kile i napredak.</p>' : ''}
  ${e.ex === 'band_pu' ? (() => { const cb = s.band != null ? num(s.band) : lastAid(e.ex, 'band', ss, fj, pid); return `<div class="xs mut" style="margin:10px 0 4px;font-weight:800;letter-spacing:.04em">TRAKA (POMOĆ)</div><div class="seg" style="margin:0">${[3, 2, 1, 0].map(b => `<button data-band="${k}:${b}" class="${cb === b ? 'on' : ''}">${BAND[b][0]}</button>`).join('')}</div>`; })() : ''}
  <div class="fsteps">${e.ex === 'assist_pu' ? `<div class="fcol"><span>POMOĆ SPRAVE · kg</span><div><input class="fin" data-as="${k}" inputmode="decimal" value="${esc(s.as ?? '')}" placeholder="${esc(lastAid(e.ex, 'as', ss, fj, pid) ?? 'kg')}" aria-label="Pomoć sprave u kg"></div></div>` : ''}${tm && isTW(e.ex) ? `<div class="fcol"><span>UTEG · kg</span><div><input class="fin" data-kg="${k}" inputmode="decimal" value="${esc(s.kg ?? '')}" placeholder="${esc(lastKg(e.ex, pid) || 'kg')}" aria-label="Kile"></div></div>` : ''}${hasW ? `<div class="fcol"><span>${x.eq === 'bw' ? 'DODATNI UTEG' : 'TEŽINA'} · ${unitOf(e.ex, pid)}</span><div>${step('w', -1)}<input class="fin" data-w="${k}" inputmode="decimal" value="${esc(wVal)}" placeholder="${x.eq === 'bw' ? '0' : '–'}" aria-label="Težina">${step('w', 1)}</div></div>` : ''}
  <div class="fcol"><span>${tm ? 'SEKUNDE' : 'PONAVLJANJA'}</span><div>${step('r', -1)}<input class="fin" data-r="${k}" inputmode="numeric" value="${esc(s.r ?? '')}" placeholder="${esc(rPh)}" aria-label="Ponavljanja">${step('r', 1)}</div></div></div>
  ${s.done ? `<button class="btn w" data-ck="${k}">Poništi ovu seriju</button>` : `${tm ? `<button class="btn w" data-sw="${k}" style="margin-bottom:8px">▶ Štoperica</button>` : ''}<button class="btn p w fgo" data-ck="${k}">✓ Serija gotova</button>`}
  <div class="schips">${chips}</div>${lj >= 0 && dropOk(e.ex) && !A.partner ? `<div class="row" style="gap:8px;align-items:center;flex-wrap:nowrap;margin-top:10px"><button class="btn sm dropb" data-drop="${i}:${lj}" style="flex:1;margin-top:0">+ Drop set nakon ove serije</button>${gq('drop')}</div>` : ''}</div>`;
}
function renderActive() {
  const A = S.active; initOpen(A); const TV = tableView(A);
  const el = Math.floor((Date.now() - A.start) / 60000);
  const cards = A.entries.map((e, i) => {
    const x = EX[e.ex] || {n: 'Obrisana vježba', p: [], s: []}; const it = e.item || {};
    const pl = A.partner ? '' : prevLine(e.ex, A.profile); const sg = A.editing || A.partner ? null : suggest(e.ex, it, A.profile);
    const note = prof().notes && prof().notes[e.ex];
    const tags = (it.g ? `<span class="badge b-g" data-tip="${it.g === 'Krug' ? 'Kružni trening: vježbe radiš jednu za drugom bez odmora, pa odmor i novi krug.' : 'Superset: vježbe s istim slovom radiš jednu za drugom, a odmaraš tek nakon obje.'}">${it.g === 'Krug' ? 'Kružno · 3 kruga' : 'Superset ' + esc(it.g)}</span> ` : '') + (it.fail ? '<span class="badge b-f" data-tip="Zadnju seriju radi do otkaza: dok ne možeš napraviti još jedno ponavljanje čisto.">DO OTKAZA</span> ' : '') + (it.warm ? '<span class="badge b-w" data-tip="Spotter prije radnih serija doda serije zagrijavanja (W) s lakšom težinom. Ne ulaze u napredak.">ZAGRIJ</span> ' : '') + (it.opt ? '<span class="badge b-o">NEOBAVEZNO</span>' : '');
    const range = it.rmin ? (isTime(e.ex) ? it.rmin + '–' + it.rmax + ' s' : it.rmin + '–' + it.rmax + ' pon.') : '';
    const op = !!e.open; const dn = entryDone(e); const all = allSetsOf(e); const nd = all.filter(o => o.done && o.t !== 'w').length, nt = all.filter(o => o.t !== 'w').length;
    const head = `<div class="ex ${it.opt ? 'opt' : ''} ${op ? '' : 'cl'} ${dn ? 'exdn' : ''}" id="ex${i}"><div class="h">${x.img ? `<button class="thumb${e.open ? ' anim2' : ''}" data-info="${i}" aria-label="Kako se izvodi"><img src="img/${esc(e.ex)}_${e.open ? 0 : 1}.jpg" alt="">${e.open ? `<img src="img/${esc(e.ex)}_1.jpg" alt="">` : ''}${exFig(e.ex, e.open ? 19 : 15)}</button>` : `<button class="thumb" data-info="${i}" aria-label="Info">${isCardio(e.ex) ? cIco(e.ex, 26) : exFig(e.ex, 15)}</button>`}<button class="tog" data-tog="${i}" aria-expanded="${op}"><span class="nm">${it.g ? `<span class="ssl">${esc(it.g)}</span>` : ''}${esc(x.n)}</span>${x.en ? `<span class="exen">${esc(x.en)}</span>` : ''}<span style="display:block;margin-top:4px">${tags}</span>${op ? '' : `<span class="xs mut cls">${dn ? '<b class="okm">✓ Gotovo</b> · ' : nd ? nd + '/' + nt + ' serija · ' : (range ? esc((it.sets || '') + ' × ' + range) : '')}${esc(doneSummary(e))}</span>`}</button>${op ? '<span class="car" aria-hidden="true">▾</span>' : `<span class="pring${dn ? ' dn' : ''}" aria-label="${nd} od ${nt} serija"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="14"/><circle cx="18" cy="18" r="14" class="pv" stroke-dasharray="${(nt ? nd / nt : 0) * 88} 88" transform="rotate(-90 18 18)"/></svg><b>${dn ? '✓' : nd + '/' + nt}</b></span>`}<button class="btn sm" data-menu="${i}" aria-label="Opcije">⋯</button></div>`;
    if (!op) return head + '</div>';
    if (e.cardio) return head + cardioBlock(e, i) + '</div>';
    if (TV) { const [ga] = grpOf(i); return ga === i ? pairCard(i) : ''; }
    return head + `
    <div class="info"><span class="xs" style="font-weight:800;color:var(--acct)">VJEŽBA ${i + 1} OD ${A.entries.length}</span><br>${range ? `Cilj: <b>${esc((it.sets || '') + (it.max ? '–' + it.max : '') + ' × ' + range)}</b>` : ''}${pl ? ` · Prošli put: ${esc(pl)}` : ''}${sg ? `<div class="sugbox">Prijedlog: <b>${esc(sg.txt)}</b></div>` : ''}</div>
    ${(() => { if (A.partner || A.editing || !hasRank(e.ex)) return ''; const bv = Math.max(bestRankVal(e.ex, null, A.profile), ...e.sets.filter(o => o.done && working(o)).map(o => rankVal(e.ex, o))); const R = exRank(e.ex, bv, A.profile, num((it.rmin)) || 8); return R ? `<button class="rkp" data-tip="${esc(R.next ? 'Do ' + R.next + ': ' + R.nextTxt + ' (prema tvojoj tjelesnoj težini)' : 'Najviši rang. Svaka čast!')}" style="--rc:${R.col}">${R.ico} ${esc(R.name)}${R.next ? ' · do ' + esc(R.next) + ': ' + esc(R.nextTxt) : ''}</button>` : ''; })()}
    ${note ? `<div class="note">${ico('pen', 14)} ${esc(note)}</div>` : ''}
    ${A.editing || A.partner ? setTable(e, i, 'a') + (A.partner && e.sets2 ? setTable(e, i, 'b') : '') : focusBlock(e, i)}
    <div class="ft"><button class="btn sm addb" data-add="${i}">+ Serija</button><button class="btn sm" data-rmset="${i}">− Serija</button>${it.warm || x.eq === 'bb' ? `<button class="btn sm" data-warm="${i}">Zagrijavanje</button>` : ''}${x.eq === 'bb' ? `<button class="btn sm" data-plate="${i}">Pločice</button>` : ''}${e.sets.some(s => s.done) ? '' : `<button class="btn sm busyb" data-busy="${i}">Sprava zauzeta</button>`}</div></div>`;
  }).join('');
  const doneN = A.entries.reduce((n, e) => n + e.sets.filter(s => s.done).length + (e.sets2 || []).filter(s => s.done).length, 0);
  $('#app').innerHTML = `<div class="wohd"><button class="btn sm" id="wmin" aria-label="Smanji">↓</button><div class="tt"><b>${esc(A.name)}</b><span class="xs mut">${A.backfill ? 'Upis odrađenog treninga' : A.editing ? 'Uređivanje spremljenog treninga' : el + ' min · ' + doneN + ' serija gotovo' + (A.partner ? ' · s ' + esc(pname(A.partner)) : '')}</span></div>${A.editing ? '' : '<button class="btn sm" id="wrest" aria-label="Pokreni odmor">⏱</button>'}<button class="btn g" id="wfin">${A.editing ? 'Spremi' : 'Završi'}</button></div>
  <div class="wrap">${A.backfill && A.entries.some(e => e.cardio ? !e.cardio.done : (e.sets || []).some(x => !x.done)) ? '<div class="card"><div class="row" style="flex-wrap:nowrap;gap:10px"><span class="sm" style="flex:1">Brzo: označi sve serije kao odrađene prema planu, pa ispravi samo ono što je bilo drugačije.</span><button class="btn sm p" id="bfall">Sve odrađeno</button></div></div>' : ''}${!A.editing && !ls.get('tl_tip_wo', 0) && A.entries.length && myW().filter(w => !w.challenge && !w.cardio).length < 3 ? `<div class="card tipc"><b>Kako upisuješ</b><div class="sm" style="margin-top:4px"><b>Fokus</b> pokazuje jednu seriju s velikim tipkama, <b>Tablica</b> sve serije odjednom. Oznake: <b>W</b> zagrijavanje, <b>F</b> do otkaza, <b>D</b> drop set. Dodir na oznaku mijenja vrstu serije.</div><button class="btn sm w" id="tipok" style="margin-top:8px">Jasno</button></div>` : ''}${warmupCard(A)}${A.editing ? `<div class="card"><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px"><div><label class="xs mut">Datum</label><input class="in" id="ed_d" type="date" value="${dstr(new Date(A.start))}"></div><div><label class="xs mut">Početak</label><input class="in" id="ed_t" type="time" value="${pad(new Date(A.start).getHours())}:${pad(new Date(A.start).getMinutes())}"></div><div><label class="xs mut">Trajanje (min)</label><input class="in" id="ed_m" inputmode="numeric" value="${Math.max(1, Math.round(((A.end || A.start) - A.start) / 60000))}"></div></div>${A.backfill ? '<p class="xs mut" style="margin:8px 0 0">Upiši težine i ponavljanja. Serije s upisanim ponavljanjima spremaju se kao odrađene, ne trebaš tapkati kvačice. Prazne serije se preskaču.</p>' : ''}</div>` : ''}${A.editing ? '' : `<div class="seg vseg"><button class="${TV ? 'on' : ''}" data-view="tab">Tablica</button><button class="${TV ? '' : 'on'}" data-view="det">Fokus</button></div>`}${cards || `<div class="card" style="text-align:center;padding:20px 16px"><b style="font-size:18px">Prazan trening</b><div class="sm mut" style="margin:4px 0 14px">Dodaj vježbe jednu po jednu. Za svaku upisuješ težinu i ponavljanja.</div><button class="btn p w" id="wadd1">+ Dodaj prvu vježbu</button>${A.editing || A.backfill ? '' : '<button class="btn w" id="wready" style="margin-top:8px">Ili uzmi gotov trening</button>'}</div>`}${cards ? '<button class="btn w" id="wadd">+ Dodaj vježbu</button>' : '<button id="wadd" hidden></button>'}<div style="height:10px"></div><button class="btn d w" id="wdisc">${A.editing ? 'Odustani od izmjena' : 'Odbaci trening'}</button></div>`;
  bindActive();
  if (!A.editing && !A.backfill && A.entries.some(e => !e.cardio)) tipMaybe('wo', 700);
}
function idx(s) { const [who, a, b] = s.split('.'); const i = +a, j = +b; const e = S.active.entries[i]; return [e, i, j, who, SETS(e, who)]; }
function bindActive() {
  const A = S.active;
  $('#wmin').onclick = () => { if (A.editing) { toast('Spremi ili odustani od izmjena'); return; } A.open = false; render(); };
  $('#wfin').onclick = finishWorkout; { const bfa = $('#bfall'); if (bfa) bfa.onclick = bfAll; }
  const tk = $('#tipok'); if (tk) tk.onclick = () => { ls.set('tl_tip_wo', 1); render(); };
  const wr = $('#wrest'); if (wr) wr.onclick = () => { if (T) { T.mini = false; restDraw(); tick(); return; } const e = A.entries.find(x => allSetsOf(x).some(o => !o.done)) || A.entries[A.entries.length - 1]; const it = (e && e.item) || {}; startTimer(it.rest || 90, e ? 'Sljedeće: ' + exName(e.ex) : 'Odmor', true); };
  document.querySelectorAll('[data-wu]').forEach(x => x.onclick = () => { A.wu = Object.assign({}, A.wu || {}); A.wu[x.dataset.wu] = !A.wu[x.dataset.wu]; saveDraft(); render(); if (WU.every(([k]) => A.wu[k])) toast('Zagrijavanje gotovo, kreni s prvom vježbom'); });
  const wo = $('#wuopen'); if (wo) wo.onclick = () => { if (WU.every(([k]) => (A.wu || {})[k])) A.wu = {}; A.wuOpen = true; saveDraft(); render(); };
  if (A.editing) { const upd = () => { const d = $('#ed_d').value, t = $('#ed_t').value || '00:00', m = Math.max(1, parseInt($('#ed_m').value) || 60); if (!d) return; const st = pdate(d); const [hh, mm] = t.split(':').map(Number); st.setHours(hh || 0, mm || 0, 0, 0); A.start = st.getTime(); A.end = A.start + m * 60000; }; ['#ed_d', '#ed_t', '#ed_m'].forEach(q => $(q).onchange = upd); }
  $('#wdisc').onclick = () => confirmBox(A.editing ? 'Odustati?' : 'Odbaci trening?', A.editing ? 'Izmjene neće biti spremljene.' : 'Ništa iz ovog treninga neće biti spremljeno.', A.editing ? 'Odustani' : 'Odbaci', discardActive, true);
  { const a1 = $('#wadd1'); if (a1) a1.onclick = () => $('#wadd').onclick(); const wr2 = $('#wready'); if (wr2) wr2.onclick = () => startChooser(true); }
  $('#wadd').onclick = () => pickExercise(id => { A.entries.push(Object.assign(mkEntry(null, id), {open: true})); saveDraft(); render(); setTimeout(() => { const el = $('#ex' + (A.entries.length - 1)); if (el) el.scrollIntoView({behavior: 'smooth'}); }, 50); });
  document.querySelectorAll('[data-as]').forEach(x => x.onchange = () => { const [, , j, , ss] = idx(x.dataset.as); const v = num(x.value); ss[j].as = v > 0 ? v : ''; if (v > 0) for (let q = j + 1; q < ss.length; q++) if (!ss[q].done && !(num(ss[q].as) > 0)) ss[q].as = v; saveDraft(); });
  document.querySelectorAll('[data-band]').forEach(x => x.onclick = () => { const p = x.dataset.band.split(':'); const b = +p.pop(); const [, , j, , ss] = idx(p.join(':')); for (let q = j; q < ss.length; q++) if (q === j || !ss[q].done) ss[q].band = b; saveDraft(); render(); });
  document.querySelectorAll('[data-bsel]').forEach(x => x.onchange = () => { const [, , j, , ss] = idx(x.dataset.bsel); const b = +x.value; for (let q = j; q < ss.length; q++) if (q === j || !ss[q].done) ss[q].band = b; saveDraft(); });
  document.querySelectorAll('[data-kg]').forEach(x => x.onchange = () => { const [, , j, , ss] = idx(x.dataset.kg); const v = num(x.value); ss[j].kg = v > 0 ? v : ''; if (v > 0) for (let q = j + 1; q < ss.length; q++) if (!ss[q].done && !(num(ss[q].kg) > 0)) ss[q].kg = v; saveDraft(); });
  document.querySelectorAll('[data-w]').forEach(x => x.onchange = () => { const [e0, i, j, who, ss] = idx(x.dataset.w); { const nw = fromU(e0.ex, num(x.value) ?? '', PIDW(who)); const er = limErr(e0.ex, nw, '', PIDW(who)); x.classList.toggle('bad', !!er); if (er) { toast(er); return; } } ss[j].w = fromU(e0.ex, num(x.value) ?? '', PIDW(who)); if (ss[j].t !== 'w') for (let k = j + 1; k < ss.length; k++) if (!ss[k].done && ss[k].t !== 'w') { ss[k].w = ss[j].w; const el = document.querySelector(`[data-w="${who}.${i}.${k}"]`); if (el && el !== document.activeElement) el.value = toU(e0.ex, ss[j].w, PIDW(who)); } if (ss[j].t !== 'w' && j === ss.findIndex(o => o.t !== 'w')) recalcWarm(e0, i, who); saveDraft(); });
  document.querySelectorAll('[data-r]').forEach(x => x.onchange = () => { const [e0, , j, who, ss] = idx(x.dataset.r); const er = limErr(e0.ex, '', num(x.value), PIDW(who)); x.classList.toggle('bad', !!er); if (er) { toast(er); return; } ss[j].r = num(x.value) ?? ''; saveDraft(); });
  bindSetLong(); document.querySelectorAll('[data-ty]').forEach(x => x.onclick = () => { if (x._long) { x._long = false; return; } const key = x.dataset.ty;
    if (S.tyT && S.tyK === key) { clearTimeout(S.tyT); S.tyT = null; return delAsk(key); }
    clearTimeout(S.tyT); S.tyK = key; S.tyT = setTimeout(() => { S.tyT = null; const [, , j, , ss] = idx(key); const s = ss[j]; if (!s) return; s.t = s.t === 'n' ? 'w' : s.t === 'w' ? 'f' : s.t === 'f' ? 'd' : 'n'; saveDraft(); render(); }, 280); });
  const wl = $('#wlegend'); if (wl) wl.onclick = legendModal;
  document.querySelectorAll('[data-ck]').forEach(x => x.onclick = () => checkSet(x.dataset.ck));
  bindCardio();
  document.querySelectorAll('[data-drop]').forEach(x => x.onclick = () => { const [i, j] = x.dataset.drop.split(':').map(Number); addDropAfter(i, j); });
  document.querySelectorAll('[data-frpe]').forEach(x => x.onclick = () => { const [i, j, v] = x.dataset.frpe.split(':').map(Number); const s = S.active.entries[i] && S.active.entries[i].sets[j]; if (!s) return; s.rpe = s.rpe === v ? undefined : v; saveDraft(); renderActive(); });
  document.querySelectorAll('[data-fj]').forEach(x => { let t = null; x._long = false; const key = () => { const [i, j] = x.dataset.fj.split(':'); return `a.${i}.${j}`; };
    const start = () => { x._long = false; t = setTimeout(() => { x._long = true; const k = key(), [, , j, , ss] = idx(k); if (ss[j]) (ss[j].done ? doneEditor : setMenu)(k); }, 480); }, stop = () => clearTimeout(t);
    x.addEventListener('pointerdown', start); x.addEventListener('pointerup', stop); x.addEventListener('pointerleave', stop); x.addEventListener('pointercancel', stop); x.addEventListener('contextmenu', ev => ev.preventDefault());
    x.onclick = () => { if (x._long) { x._long = false; return; } const [i, j] = x.dataset.fj.split(':').map(Number); const s = A.entries[i] && A.entries[i].sets[j]; if (s && s.done) return doneEditor(key()); A.fj = A.fj || {}; A.fj[i] = j; render(); }; });
  document.querySelectorAll('[data-pswap]').forEach(x => x.onclick = () => { const [ga, sel] = x.dataset.pswap.split(':').map(Number); swapInGroup(ga, sel); });
  document.querySelectorAll('[data-fs]').forEach(x => x.onclick = () => { const [key, f, d] = x.dataset.fs.split(':'); const [e0, , j, who, ss] = idx(key); const pid = PIDW(who); const inp = document.querySelector(`[data-${f}="${key}"]`); if (!inp) return;
    if (f === 'w') { const cur = num(inp.value) != null ? fromU(e0.ex, num(inp.value), pid) : (num(ss[j].w) || 0); let nw; const L = dbList(e0.ex, pid); if (L) nw = +d > 0 ? (dbUp(e0.ex, cur, pid) || cur) : (cur > L[0] + 1e-6 ? dbDown(e0.ex, cur - 1e-3, pid) : 0); else nw = Math.max(0, Math.round((cur + +d * (inc(e0.ex, pid) || 1)) * 1000) / 1000); inp.value = nw ? toU(e0.ex, nw, pid) : ''; }
    else { const cur = num(inp.value) ?? num(inp.placeholder) ?? 0; inp.value = Math.max(0, cur + +d * (isTime(e0.ex) ? 5 : 1)); }
    inp.dispatchEvent(new Event('change')); });
  document.querySelectorAll('[data-view]').forEach(x => x.onclick = () => { A.view = x.dataset.view; ls.set('tl_view', A.view); saveDraft(); render(); });
  document.querySelectorAll('[data-tsel]').forEach(x => x.onclick = () => { const [ga, k] = x.dataset.tsel.split(':').map(Number); A.tsel = A.tsel || {}; A.tsel[ga] = k; render(); });
  document.querySelectorAll('[data-pc]').forEach(x => bindPairCell(x));
  document.querySelectorAll('[data-pcgo]').forEach(x => x.onclick = () => { const el = document.querySelector(`[data-pc="${x.dataset.pcgo}"]`); if (el) el.click(); });
  document.querySelectorAll('[data-sw]').forEach(x => x.onclick = () => stopwatch(x.dataset.sw));
  const addSet = ss => { const last = ss[ss.length - 1]; ss.push({t: 'n', w: last ? last.w : '', r: '', done: false}); };
  document.querySelectorAll('[data-add]').forEach(x => x.onclick = () => { const e = A.entries[+x.dataset.add]; addSet(e.sets); if (e.sets2) addSet(e.sets2); saveDraft(); render(); });
  document.querySelectorAll('[data-dset]').forEach(x => x.onclick = () => delSet(x.dataset.dset));
  document.querySelectorAll('[data-rmset]').forEach(x => x.onclick = () => { const e = A.entries[+x.dataset.rmset]; if (e.sets.length) e.sets.pop(); if (e.sets2 && e.sets2.length) e.sets2.pop(); saveDraft(); render(); });
  document.querySelectorAll('[data-warm]').forEach(x => x.onclick = () => addWarmup(+x.dataset.warm));
  document.querySelectorAll('[data-busy]').forEach(x => x.onclick = () => busyModal(+x.dataset.busy));
  document.querySelectorAll('[data-plate]').forEach(x => x.onclick = () => { const e = A.entries[+x.dataset.plate]; const s = e.sets.find(s => s.t !== 'w' && s.w) || {}; toolsModal(s.w || 60); });
  document.querySelectorAll('[data-info]').forEach(x => x.onclick = () => exInfo(A.entries[+x.dataset.info].ex));
  document.querySelectorAll('[data-menu]').forEach(x => x.onclick = () => entryMenu(+x.dataset.menu));
  document.querySelectorAll('[data-tog]').forEach(x => x.onclick = () => { const i = +x.dataset.tog; setGrpOpen(i, !A.entries[i].open); saveDraft(); render(); if (A.entries[i].open) setTimeout(() => { const el = $('#ex' + grpOf(i)[0]); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 40); });
}
function allSetsOf(e) { return e.sets.concat(e.sets2 || []); }
function checkSet(key, ov) {
  const A = S.active; const [e, i, j, who, ss] = idx(key); const s = ss[j]; const pid = PIDW(who);
  if (s.done) { s.done = false; delete s.pr; saveDraft(); render(); return; }
  const rIn = document.querySelector(`[data-r="${key}"]`), wIn = document.querySelector(`[data-w="${key}"]`);
  if (ov) { if (ov.w !== undefined) s.w = ov.w; s.r = ov.r ?? ''; } else {
  if (wIn) s.w = fromU(e.ex, num(wIn.value) ?? '', pid);
  s.r = rIn ? (num(rIn.value) ?? num(rIn.placeholder) ?? '') : ''; }
  { const [ga] = grpOf(i); if (A.tsel) delete A.tsel[ga]; if (A.fj) delete A.fj[i]; }
  Last = {key, A};
  if (s.r === '' || s.r == null) { toast(s.t === 'f' ? 'Upiši koliko si ponavljanja napravio do otkaza' : 'Upiši broj ponavljanja'); return; }
  { const q = (EX[e.ex] || {}).eq; if (q && !['bw', 'cardio'].includes(q) && !isTime(e.ex) && !(num(s.w) > 0)) { toast('Upiši težinu za ovu seriju'); const el = document.querySelector(`[data-w="${key}"]`); if (el) { el.classList.add('bad'); el.focus(); } return; } }
  { const er = limErr(e.ex, s.w, s.r, pid); if (er) { toast(er); const el = document.querySelector(`[data-w="${key}"]`); if (el && num(s.w) > wMax(e.ex)) el.classList.add('bad'); return; } }
  if (num(s.w) > 0 && s.t !== 'w' && !(ov && ov.okBig)) { const okK = e.ex + '|' + pid; A.okW = A.okW || {}; const bw0 = bestOf(e.ex, A.id, pid).w; const lim = Math.max(bw0 * 1.5, A.okW[okK] || 0);
    if (bw0 > 0 && num(s.w) > lim + 1e-6) { const w0 = s.w, r0 = s.r; confirmBox(wt(e.ex, w0, pid) + '?', 'Tvoj najbolji na ovoj vježbi je ' + wt(e.ex, bw0, pid) + '. Je li težina točno upisana?', 'Da, točno', () => { A.okW[okK] = w0; checkSet(key, {w: w0, r: r0, okBig: 1}); }); return; } }
  if (e.ex === 'band_pu' && s.band == null) s.band = lastAid(e.ex, 'band', ss, j, pid);
  if (e.ex === 'assist_pu' && !(num(s.as) > 0)) { const a0 = lastAid(e.ex, 'as', ss, j, pid); if (a0 > 0) s.as = a0; }
  s.done = true; s.at = Date.now(); S.justDone = key; if (navigator.vibrate) try { navigator.vibrate(12); } catch (e2) {}
  { const nx = ss.find((o, k) => k > j && !o.done); if (nx && nx.t === 'd' && !num(nx.w) && num(s.w)) nx.w = dropW(e.ex, s.w, pid); }
  if (!A.editing && working(s) && AIDX(e.ex) && bwAt(Date.now(), pid) > 0) {
    const b = bestEff(e.ex, A.id, pid), cur = e1s(e.ex, s, Date.now(), pid);
    const sessionBest = Math.max(0, ...ss.filter((o, k) => k !== j && o.done && working(o)).map(o => e1s(e.ex, o, Date.now(), pid)));
    if (b > 0 && cur > b + .01 && cur > sessionBest && calibrated(e.ex, pid)) { s.pr = true; prBan(pid, exName(e.ex) + ' · najbolje dosad: ' + (num(s.r) || 0) + ' pon. · ' + aidTxt(e.ex, s)); }
  } else if (!A.editing && working(s) && (isTime(e.ex) || !(num(s.w) > 0))) {
    const b = bestBW(e.ex, A.id, pid); const cur = num(s.r) || 0;
    const sessionBest = Math.max(0, ...ss.filter((o, k) => k !== j && o.done && working(o) && (isTime(e.ex) || !(num(o.w) > 0))).map(o => num(o.r) || 0));
    if (b > 0 && cur > b && cur > sessionBest && calibrated(e.ex, pid) && cur >= calibFloor(e.ex, pid, true)) { s.pr = true; prBan(pid, exName(e.ex) + ' · ' + prTxt(e.ex, 0, cur) + ' (prije ' + prTxt(e.ex, 0, b) + ')'); }
  } else if (!A.editing && working(s) && !isTime(e.ex)) {
    const b = bestOf(e.ex, A.id, pid); const cur = e1(s.w, s.r);
    const sessionBest = Math.max(0, ...ss.filter((o, k) => k !== j && o.done && working(o)).map(o => e1(o.w, o.r)));
    if (b.e1 > 0 && cur > b.e1 + .01 && cur > sessionBest && calibrated(e.ex, pid) && cur >= calibFloor(e.ex, pid, false) - .01) { s.pr = true; prBan(pid, exName(e.ex) + ' · procijenjeni max ' + sk(cur, pid)); }
  }
  if (!A.editing && !s.pr && working(s) && !isTime(e.ex)) { A.beat = A.beat || {}; const bk = e.ex + '|' + pid; if (!A.beat[bk]) { const pe = (histFor(e.ex, A.id, true, pid)[0] || {}).e; const bt = beatTxt(e.ex, ss.filter((o, k) => o.done && working(o)), pe, pid); if (bt) { A.beat[bk] = 1; setTimeout(() => toast((A.partner ? pname(pid) + ': ' : '') + bt + ' od prošlog puta 🔥 ' + exName(e.ex), true), 50); } } }
  if (!A.editing && working(s) && hasRank(e.ex) && lastBw(pid)) { const v = rankVal(e.ex, s), prev = Math.max(bestRankVal(e.ex, A.id, pid), ...ss.filter((o, k) => k !== j && o.done && working(o)).map(o => rankVal(e.ex, o))); const R1 = exRank(e.ex, v, pid), R0 = exRank(e.ex, prev, pid);
    if (R1 && R1.k >= 0 && (!R0 || R1.k > R0.k) && prev > 0) { A.rkUp = A.rkUp || []; A.rkUp.push({ex: e.ex, k: R1.k, pid}); setTimeout(() => FxBan.show({k: 'rank', col: RANKS[R1.k][1], ico: R1.ico, t: 'Novi rang: ' + R1.name, s: exName(e.ex) + (A.partner ? ' · ' + pname(pid) : ''), vib: [20, 40, 20, 40, 60]}), 600); } }
  let nextOpen = -1;
  if (!A.editing && grpDone(i)) { setGrpOpen(i, false); nextOpen = openNextFrom(i); }
  saveDraft(); render();
  if (nextOpen >= 0) setTimeout(() => { const el = $('#ex' + nextOpen); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 80);
  if (A.editing) return;
  { const nx = ss.find(o => !o.done); if (nx && nx.t === 'd') { toast('Drop set: odmah smanji težinu i nastavi bez odmora'); return; } }
  if (A.partner && who === 'a' && e.sets2 && e.sets2.some(o => !o.done)) { startTimer(e.item && e.item.rest || 90, 'Sad ' + pname(A.partner) + ': ' + exName(e.ex)); return; }
  const it = e.item || {}; const next = A.entries[i + 1];
  const moreHere = allSetsOf(e).some(o => !o.done);
  if (it.g && next && next.item && next.item.g === it.g && allSetsOf(next).some(o => !o.done)) { if (!s.pr) toast((it.g === 'Krug' ? 'Sljedeće: ' : 'Superset: sad ') + exName(next.ex)); setTimeout(() => { const el = $('#ex' + (i + 1)); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 60); return; }
  let first = i; while (it.g && first > 0 && A.entries[first - 1].item && A.entries[first - 1].item.g === it.g) first--;
  if (first !== i && allSetsOf(A.entries[first]).some(o => !o.done)) { startTimer(it.rest || 90, 'Odmor, pa ' + exName(A.entries[first].ex)); setTimeout(() => { const el = $('#ex' + first); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 60); return; }
  startTimer(s.t === 'w' ? 60 : (it.rest || 90), moreHere ? 'Sljedeća serija: ' + exName(e.ex) : (next ? 'Sljedeće: ' + exName(next.ex) : 'Zadnja vježba gotova'));
}
function warmFor(e, ss, i) {
  const ws = ss.find(s => s.t !== 'w' && num(s.w)); const W = ws ? num(ws.w) : null; if (!W) return null;
  const bb = (EX[e.ex] || {}).eq === 'bb'; const lbm = unitOf(e.ex, PIDW(ss === e.sets2 ? 'b' : 'a')) === 'lb'; const rnd = v => lbm ? Math.max(5, Math.round(v / LB / 5) * 5) * LB : bb ? Math.max(20, Math.round(v / 2.5) * 2.5) : Math.max(1, Math.round(v));
  const firstOfDay = S.active.entries.findIndex(x => (x.item || {}).warm) === i;
  let plan = bb ? [[20, 10], [W * .5, 8], [W * .7, 5]].concat(firstOfDay ? [[W * .85, 2]] : []) : [[W * .5, 10], [W * .75, 5]];
  if (!firstOfDay) plan = plan.slice(-2);
  const wsets = plan.filter(([w]) => w < W).map(([w, r]) => ({t: 'w', w: rnd(w), r: '', pr0: r, done: false}));
  const done = ss.filter(s => s.t === 'w' && s.done);
  return done.concat(wsets, ss.filter(s => s.t !== 'w'));
}
function warmPlan(e, i) {
  const q = (EX[e.ex] || {}).eq;
  return q === 'bb' ? [[.5, 8], [.75, 4]] : [[.5, 10], [.75, 5]];
}
function warmW(e, pct, W, who) {
  if (!W) return '';
  const bb = (EX[e.ex] || {}).eq === 'bb'; const lbm = unitOf(e.ex, PIDW(who)) === 'lb';
  const v = pct === 'bar' ? 20 : W * pct;
  let r = lbm ? Math.max(5, Math.round(v / LB / 5) * 5) * LB : bb ? Math.max(20, Math.round(v / 2.5) * 2.5) : Math.max(1, Math.round(v));
  { const sd = dbList(e.ex, PIDW(who)) ? dbDown(e.ex, v, PIDW(who)) : null; if (sd) r = sd; }
  return r < W - 1e-6 ? r : '';
}
function autoWarm(e, ss, i, who) {
  const ws = ss.find(s => s.t !== 'w'); const W = ws ? num(ws.w) : null;
  if (!W) return [{t: 'w', w: '', r: '', pr0: 10, auto: true, easy: true, done: false}].concat(ss.filter(s => s.t !== 'w'));
  return warmPlan(e, i).map(([pct, r]) => ({t: 'w', w: warmW(e, pct, W, who), r: '', pr0: r, pct, auto: true, done: false})).concat(ss.filter(s => s.t !== 'w'));
}
function recalcWarm(e, i, who) {
  const ss = SETS(e, who); const ws = ss.find(s => s.t !== 'w'); const W = ws ? num(ws.w) : null;
  ss.forEach((s, k) => { if (s.t === 'w' && s.auto && !s.done) { s.w = warmW(e, s.pct, W, who); const el = document.querySelector(`[data-w="${who}.${i}.${k}"]`); if (el && el !== document.activeElement) el.value = toU(e.ex, s.w, PIDW(who)); } });
}
function addWarmup(i) {
  const e = S.active.entries[i]; const ws = e.sets.find(s => s.t !== 'w'); if (!ws || !num(ws.w)) { toast('Prvo upiši radnu težinu'); return; }
  e.sets = autoWarm(e, e.sets, i, 'a'); if (e.sets2) e.sets2 = autoWarm(e, e.sets2, i, 'b');
  saveDraft(); render(); toast('Dodane 2 serije zagrijavanja');
}

function entryMenu(i) {
  const A = S.active; const e = A.entries[i];
  modal(exName(e.ex), `<div class="menu"><button id="m0">Sprava zauzeta: brza zamjena</button><button id="m6">Bilješka za ovu vježbu</button>${inc(e.ex) && unitOf(e.ex) === 'kg' ? `<button id="m7">Korak kile: ${kgStep(inc(e.ex))} kg</button>` : ''}<button id="m1">Kako se izvodi</button>${(() => { const [ga, gb] = grpOf(i); return gb > ga ? `<button id="m8">${e.item.g === 'Krug' ? 'Razdvoji krug' : 'Razdvoji superset'}</button>` : ''; })()}<button id="m2">Zamijeni vježbu</button><button id="m3">Pomakni gore</button><button id="m4">Pomakni dolje</button><button id="m5" style="color:var(--bad)">Ukloni iz treninga</button></div>`, b => {
    b.querySelector('#m0').onclick = () => busyModal(i);
    b.querySelector('#m1').onclick = () => exInfo(e.ex);
    { const m8 = b.querySelector('#m8'); if (m8) m8.onclick = () => { const [ga, gb] = grpOf(i); const kr = e.item.g === 'Krug'; for (let k = ga; k <= gb; k++) { const it = Object.assign({}, A.entries[k].item); delete it.g; A.entries[k].item = it; } closeModal(); saveDraft(); render(); toast((kr ? 'Krug razdvojen' : 'Superset razdvojen') + ': ' + (gb - ga + 1) + ' zasebne vježbe'); }; }
    { const m7 = b.querySelector('#m7'); if (m7) m7.onclick = () => stepModal(e.ex); }
    b.querySelector('#m6').onclick = () => { const p = prof(); const cur = (p.notes || {})[e.ex] || ''; modal('Bilješka · ' + exName(e.ex), `<p class="sm mut" style="margin-top:-4px">Pokazuje se uvijek kad radiš ovu vježbu, u svakom treningu.</p><textarea class="in" id="nt2" rows="3" maxlength="300" placeholder="npr. sjedalo na 4, hvat malo širi">${esc(cur)}</textarea><button class="btn p w" id="nts2" style="margin-top:10px">Spremi</button>`, c => { const t = c.querySelector('#nt2'); setTimeout(() => t.focus(), 100); c.querySelector('#nts2').onclick = async () => { const v = t.value.trim(); p.notes = Object.assign({}, p.notes || {}); if (v) p.notes[e.ex] = v; else delete p.notes[e.ex]; await saveProf(p); closeModal(); render(); toast(v ? 'Bilješka spremljena' : 'Bilješka obrisana'); }; }); };
    b.querySelector('#m2').onclick = () => pickExercise(id => { const n = mkEntry(e.item ? Object.assign({}, e.item, {ex: id}) : null, id); n.open = e.open; A.entries[i] = n; saveDraft(); render(); }, null, e.ex);
    b.querySelector('#m3').onclick = () => { if (i > 0) [A.entries[i - 1], A.entries[i]] = [A.entries[i], A.entries[i - 1]]; closeModal(); saveDraft(); render(); };
    b.querySelector('#m4').onclick = () => { if (i < A.entries.length - 1) [A.entries[i + 1], A.entries[i]] = [A.entries[i], A.entries[i + 1]]; closeModal(); saveDraft(); render(); };
    b.querySelector('#m5').onclick = () => { A.entries.splice(i, 1); closeModal(); saveDraft(); render(); };
  });
}
const toEntries = (A, who) => A.entries.map(e => e.cardio ? (who === 'a' && e.cardio.done && num(e.cardio.min) ? {ex: e.ex, sets: [], cardio: Object.fromEntries(Object.entries({min: num(e.cardio.min), km: num(e.cardio.km), int: e.cardio.int || 2}).filter(([, v]) => v != null && v !== ''))} : {ex: e.ex, sets: []}) : ({ex: e.ex, sets: (SETS(e, who) || []).filter(s => s.done || (A.backfill && num(s.r) != null)).map(s => { const o = {w: num(s.w) || 0, r: num(s.r) || 0, t: s.t}; if (num(s.kg) > 0) o.kg = num(s.kg); if (s.pr) o.pr = true; return o; })})).filter(e => e.sets.length || e.cardio);
/* napredak vježbe u odnosu na prošli put: '+2,5 kg' ili '+2 pon.' (ista ili veća kila) */
function beatTxt(ex, cur, prevE, pid) {
  if (!prevE || isTime(ex)) return ''; const pw = (prevE.sets || []).filter(working); if (!pw.length || !cur.length) return '';
  const topW = a => Math.max(0, ...a.map(s => num(s.w) || 0)), cw = topW(cur), pw0 = topW(pw);
  if (cw > pw0 + 1e-6 && pw0 > 0) return '+' + fmt(toU(ex, cw - pw0, pid)) + ' ' + unitOf(ex, pid);
  const rAt = (a, w) => Math.max(0, ...a.filter(s => Math.abs((num(s.w) || 0) - w) < 1e-6).map(s => num(s.r) || 0));
  const d = rAt(cur, cw) - rAt(pw, cw); if (Math.abs(cw - pw0) < 1e-6 && d > 0) return '+' + d + ' pon.';
  return '';
}
async function finishWorkout() {
  Usage.hit('finish_workout'); setTimeout(() => Push.sync(), 3000);
  const A = S.active;
  if (document.querySelector('.wohd')) document.querySelectorAll('[data-w],[data-r]').forEach(x => { const [e0, , j, who, ss] = idx(x.dataset.w || x.dataset.r); if (x.dataset.w) ss[j].w = fromU(e0.ex, num(x.value) ?? '', PIDW(who)); else ss[j].r = num(x.value) ?? ''; });
  if (A.editing && $('#ed_d')) { const d = $('#ed_d').value, t = $('#ed_t').value || '00:00', m = Math.max(1, parseInt($('#ed_m').value) || 60); if (d) { const st = pdate(d); const [hh, mm] = t.split(':').map(Number); st.setHours(hh || 0, mm || 0, 0, 0); A.start = st.getTime(); A.end = A.start + m * 60000; } }
  const entries = toEntries(A, 'a'); const entries2 = A.partner ? toEntries(A, 'b') : [];
  { const realW = x => x.some(e => e.cardio || (e.sets || []).some(working)); if ((entries.length || entries2.length) && !realW(entries) && !realW(entries2) && !A.editing && !A.backfill) { confirmBox('Još nema radnih serija', 'Označio si samo zagrijavanje. Nastavi s radnim serijama, ili odbaci trening ako danas ne stigneš.', 'Odbaci trening', discardActive, true); return; } }
  if (!entries.length && !entries2.length) { confirmBox('Nema gotovih serija', 'Označi serije kvačicom kad ih odradiš. Želiš li odbaciti ovaj trening?', 'Odbaci', discardActive, true); return; }
  if (A.backfill) entries.forEach(e => { if (!calibrated(e.ex, A.profile)) return; let bb = bestBW(e.ex, A.id); e.sets.filter(working).forEach(s => { if ((isTime(e.ex) || !(s.w > 0)) && bb > 0 && s.r > bb) { s.pr = true; bb = s.r; } }); if (isTime(e.ex)) return; let b = bestOf(e.ex, A.id).e1; e.sets.filter(working).forEach(s => { const c = e1(s.w, s.r); if (b > 0 && c > b + .01) { s.pr = true; b = c; } }); });
  const end = A.editing ? A.end : (A.autoEnd || Date.now());
  const w = {profile: A.profile, routine: A.routine, name: A.name, date: dstr(new Date(A.start)), start: A.start, end, entries}; if (!A.editing && !A.backfill && (A.routine || A.quick) && !A.challenge) { const pn = A.entries.filter(e => !e.cardio).reduce((n, e) => n + (e.sets || []).filter(s => s.t !== 'w' && s.t !== 'd').length, 0); if (pn) w.plan = pn; } if (A.partner) w.partnerWith = A.partner; if (A.challenge) w.challenge = true; if (A.deload) w.deload = true; if (A.wu && WU.every(([k]) => A.wu[k])) w.warmup = true; if (A.autoEnd && !A.editing) w.auto = true;
  const before = xpTotals(myW().filter(x => x.id !== A.id)); const badgesBefore = earnedBadges(S.pid);
  if (entries.length) { const i = S.workouts.findIndex(x => x.id === A.id); if (i >= 0) S.workouts[i] = {id: A.id, ...w}; else S.workouts.push({id: A.id, ...w}); await Store.put('workouts', A.id, w); }
  let w2ref = null;
  if (A.partner && entries2.length) { const w2 = {profile: A.partner, routine: null, name: A.name, date: w.date, start: A.start, end, entries: entries2, partnerWith: A.profile}; if (A.deload) w2.deload = true; S.workouts.push({id: A.id2, ...w2}); w2ref = {id: A.id2, ...w2}; await Store.put('workouts', A.id2, w2); }
  const editing = A.editing; const routine = S.routines.find(r => r.id === A.routine); const structure = A.entries.map(e => ({ex: e.ex, n: e.cardio ? (e.cardio.done ? 1 : 0) : e.sets.filter(s => s.done && s.t !== 'w').length, item: e.item}));
  S.active = null; stopTimer(); if (!editing) clearDraft();
  if (editing) { const nPr = entries.reduce((a, e) => a + e.sets.filter(s => s.pr).length, 0); toast(A.backfill ? 'Trening upisan' + (nPr ? ', rekorda: ' + nPr : '') : 'Trening ažuriran', nPr > 0); S.tab = 'hist'; render(); return; }
  const after = xpTotals(myW());
  const ups = Object.keys(MUS).filter(m => lvlFrom(after[m], 1) > lvlFrom(before[m], 1)).map(m => `<span class="lvup">${MUS[m]} <b>${lvlFrom(after[m], 1)}</b></span>`).join('');
  const newB = earnedBadges(S.pid).filter(b => !badgesBefore.some(x => x.id === b.id));
  const xpGain = Object.keys(MUS).map(m => [m, Math.round(after[m] - before[m])]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const vol = entries.reduce((n, e) => n + e.sets.filter(working).reduce((a, s) => a + setKg(e.ex, s, A.start, A.profile) * (s.r || 0), 0), 0);
  const nsets = entries.reduce((n, e) => n + e.sets.filter(working).length, 0);
  const prList = []; entries.forEach(e => e.sets.forEach(s => { if (s.pr) prList.push({ex: e.ex, w: s.w, r: s.r, pid: A.profile}); }));
  entries2.forEach(e => e.sets.forEach(s => { if (s.pr) prList.push({ex: e.ex, w: s.w, r: s.r, pid: A.partner}); }));
  const cur = A.entries.map(e => [e.ex, planN(e)]), base = A.base || null;
  const changed = routine && !canEditR(routine) ? false : routine ? !!base && JSON.stringify(cur) !== JSON.stringify(base) : !A.quick && !A.challenge;
  const firstEver = !myW(A.profile).some(x => x.id !== A.id && !x.challenge) && !A.challenge;
  const prevOf = {}; entries.forEach(e => { if (!e.cardio) prevOf[e.ex] = (histFor(e.ex, A.id, true, A.profile)[0] || {}).e; });
  S.finFlow = true; S.tab = 'train'; render();
  let fHero = '', fGoal = '', fBig = false;
  { const mn = Math.round((w.end - w.start) / 60000), chs = A.challenge ? chHist().streak : 0;
    const ttl = A.challenge ? 'Izazov odrađen!' : prList.length ? (prList.length > 1 ? prList.length + ' nova rekorda!' : 'Novi rekord!') : 'Bravo!';
    const ln = A.challenge && chs ? chs + (chs % 10 === 1 && chs % 100 !== 11 ? ' izazov' : ' izazova') + ' zaredom' : (A.name || 'Trening').replace(/ \(.*\)$/, '') + ' · ' + mn + ' min' + (prList.length ? ' · ' + plural(prList.length, 'rekord', 'rekorda', 'rekorda') : '');
    fBig = !!(A.challenge || prList.length || (A.rkUp || []).length);
    fHero = `<div class="fhero"><svg class="fok" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30"/><path d="M19 33l9 9 17-19"/></svg><div><b>${esc(ttl)}</b><span>${esc(ln)}</span></div></div>`;
    const gwk = weekStart(new Date()).getTime();
    if (!A.challenge && !A.cardio && A.profile === S.pid && w.start >= gwk) { const gN = myW(A.profile).filter(x => x.start >= gwk && !x.challenge).length, gG = weekGoal(gwk, A.profile);
      if (gN > 0 && gG > 0) { const st = gymHist().streak; const sub = gN > gG ? 'Cilj već ispunjen. Ovo je bonus 💪' : gN === gG ? 'Cilj ispunjen!' + (st > 0 ? ' Niz: ' + plural(st, 'tjedan', 'tjedna', 'tjedana') + ' zaredom' : '') : 'Još ' + plural(gG - gN, 'trening', 'treninga', 'treninga') + ' do cilja';
        fGoal = `<div class="card fgoal" data-a="${Math.min(1, (gN - 1) / gG)}" data-b="${Math.min(1, gN / gG)}" data-full="${gN === gG ? 1 : 0}"><svg viewBox="0 0 56 56" aria-hidden="true"><circle class="bgc" cx="28" cy="28" r="22"/><circle class="fg" cx="28" cy="28" r="22"/></svg><div><b>Tjedni cilj ${Math.min(gN, gG)}/${gG}${gN >= gG ? ' ✓' : ''}</b><span>${esc(sub)}</span></div><span class="fl">🔥</span></div>`; } } }
  let fMus = ''; if (!A.cardio && entries.some(e => !e.cardio && (e.sets || []).some(working))) { const f = fracSets([{entries}]), mx = Math.max(0, ...Object.values(f));
    if (mx > 0) { const top = Object.keys(f).sort((a, b) => f[b] - f[a])[0], col = m => f[m] > 0 ? `color-mix(in srgb, var(--acc) ${Math.round(30 + 70 * f[m] / mx)}%, var(--card2))` : 'color-mix(in srgb, var(--ink) 8%, var(--card2))', fo = {w: 40, base: 'color-mix(in srgb, var(--ink) 5%, var(--card2))', line: 'var(--card)'}, g = silGroup(entries.filter(e => !e.cardio).map(e => ({ex: e.ex, n: e.sets.filter(working).length})));
      fMus = `<div class="card fmus"><div class="ff" aria-hidden="true">${figSvg('front', col, fo)}${figSvg('back', col, fo)}</div><div><b>Mišići danas</b><span>${esc(g && SIL_N[g] ? SIL_N[g] : MUS[top])}</span><div class="sm" style="margin-top:4px;font-weight:800">Najviše: ${esc(MUS[top].toLowerCase())}, ${plural(Math.round(f[top]), 'serija', 'serije', 'serija')}</div></div></div>`; } }
  let fRings = ''; { const ri = []; const pr = prof() || {};
    if (!A.challenge && A.profile === S.pid) { const gwk = weekStart(new Date()).getTime(); if (w.start >= gwk) { const v = myW(A.profile).filter(x => x.start >= gwk && !x.challenge).length; ri.push(['Tjedni cilj', v, weekGoal(gwk, A.profile), 'var(--acc)', v + '/' + weekGoal(gwk, A.profile)]); }
      const ma = monthStart().getTime(); if (w.start >= ma) { const v = myW(A.profile).filter(x => x.start >= ma && !x.challenge && !x.cardio).length, g = monthGoal(pr); ri.push(['Mjesečni cilj', v, g, 'var(--c-ch)', v + '/' + g]); } }
    const plan = A.entries.filter(e => !e.cardio).reduce((n, e) => n + planN(e), 0); if (nsets > 0) ri.push(['serija', nsets, Math.max(nsets, plan), '#e0a21e', String(nsets)]);
    if (ri.length) fRings = `<div class="frings">${ri.map(([lb, v, g, col, t]) => { const L = 238.8, f = Math.min(1, g ? v / g : 0); return `<div class="frg${f >= 1 ? ' full' : ''}"><svg width="92" height="92" viewBox="0 0 92 92" aria-hidden="true"><g transform="rotate(-90 46 46)" fill="none" stroke-linecap="round"><circle cx="46" cy="46" r="38" stroke="${col}" stroke-opacity=".18" stroke-width="11"/>${f > 0 ? `<circle class="fg" cx="46" cy="46" r="38" stroke="${col}" stroke-width="11" stroke-dasharray="${(f * L).toFixed(1)} ${L}"/>` : ''}${g > 0 && v > g ? (() => { const d = `stroke-dasharray="${(Math.min(.98, v / g - 1) * L).toFixed(1)} ${L}"`; return `<circle class="rg2s" cx="46" cy="46" r="38" stroke="#000" stroke-opacity=".45" stroke-width="11" ${d} transform="rotate(4 46 46)"/><circle class="rg2" cx="46" cy="46" r="38" stroke="${col}" stroke-width="11" ${d}/><circle class="rg2g" cx="46" cy="46" r="38" stroke="#fff" stroke-opacity=".28" stroke-width="4" ${d}/>`; })() : ''}</g><text x="46" y="52" text-anchor="middle" font-family="Nunito,system-ui,sans-serif" font-weight="900" font-size="${t.length > 4 ? 17 : 20}" fill="currentColor">${esc(t)}</text></svg><span>${esc(lb)}</span>${g > 0 && v > g && lb !== 'serija' ? `<i class="rover" style="--rc:${col}">+${v - g} iznad cilja</i>` : ''}</div>`; }).join('')}</div>`; }
  try { await Promise.race([badgeCheck(true), new Promise(r => setTimeout(r, 1500))]); } catch (e) { ErrLog.soft(e, 'badgeCheck'); }
  const newBs = (S.bQueue || []).splice(0); S.finFlow = false;
  const beats = A.challenge ? [] : entries.filter(e => !e.cardio).map(e => [e.ex, beatTxt(e.ex, e.sets.filter(working), prevOf[e.ex], A.profile)]).filter(x => x[1]);
  const nexts = A.challenge ? [] : entries.filter(e => !e.cardio && e.sets.some(working)).map(e => { const it = (A.entries.find(x => x.ex === e.ex) || {}).item || {}; const sg = suggest(e.ex, it, A.profile); return sg ? [e.ex, sg] : null; }).filter(Boolean);
  const NP = !A.challenge && !A.partner ? todayPick() : null; const nextR = NP && NP.r && NP.r.id !== A.routine ? NP : null;
  const saved = Outbox.count() ? `<p class="xs" style="margin:-4px 0 10px;color:var(--warm)">⟳ Spremljeno na mobitelu · poslat će se samo čim bude signala</p>` : `<p class="xs" style="margin:-4px 0 10px;color:var(--ok);font-weight:700">✓ Spremljeno</p>`;
  const pushBtn = typeof Push !== 'undefined' && Push.ok() && !Push.on();
  modal(firstEver ? 'Prvi trening je upisan!' : A.challenge ? 'Izazov spremljen' : 'Trening #' + myW(A.profile).filter(x => !x.challenge && !x.cardio && !x.wod).length + ' spremljen', `${fHero}${saved}${firstEver ? '<div class="card" style="border:1.5px solid var(--acc);margin-bottom:12px"><b>Od sad Spotter prati tvoj napredak</b><div class="sm mut" style="margin-top:4px">Za svaku seriju idući put dobiješ prijedlog kile. Svaki put kad digneš malo više ili napraviš ponavljanje više, vidjet ćeš to ovdje.</div></div>' : ''}${fRings || `<div class="stats"><div class="stat"><b>${Math.round((w.end - w.start) / 60000)}</b><span>minuta</span></div><div class="stat"><b>${nsets}</b><span>radnih serija</span></div><div class="stat"><b>${prList.length}</b><span>rekorda</span></div></div>`}${fMus}
  ${prList.length ? `<div class="banner fsp"><b class="fht">${hic('trophy', '#d99a12')}Rekordi</b>${prList.map((p, k) => `<div class="row" style="margin-top:6px"><span style="flex:1">${A.partner ? esc(pname(p.pid)) + ': ' : ''}${esc(exName(p.ex))} ${esc(prTxt(p.ex, p.w, p.r))}</span><button class="btn sm p" data-share="${k}">Podijeli</button></div>`).join('')}</div>` : ''}
  ${(A.rkUp || []).length ? `<div class="banner fsp"><b class="fht">${hic('medal', '#d99a12')}Novi rang</b>${(() => { const best = {}; A.rkUp.forEach(r => { const k = r.ex + r.pid; if (!best[k] || r.k > best[k].k) best[k] = r; }); return Object.values(best).map(r => `<div class="row" style="margin-top:6px;flex-wrap:nowrap"><span style="flex:1">${A.partner ? esc(pname(r.pid)) + ': ' : ''}${esc(exName(r.ex))}</span><b style="color:${RANKS[r.k][1]}">${RANKS[r.k][2]} ${RANKS[r.k][0]}</b></div>`).join(''); })()}</div>` : ''}
  ${newBs.length ? `<div class="card fsum fsp"><b class="fht">${hic('medal', 'var(--c-ch)')}Nove značke</b><div class="finb">${newBs.map(b0 => b0.secret ? `<div>${medal('gift', 56, 'one', 1)}<span>Tajna značka</span></div>` : `<div>${bMedal(b0, 56)}<span>${esc(b0.d[1])}</span></div>`).join('')}</div></div>` : ''}
  ${ups ? `<div class="banner fsp"><b class="fht">${hic('bolt', 'var(--c-prog)')}Nova razina</b><div class="lvups">${ups}</div></div>` : ''}
  ${nexts.length ? `<div class="card fsum"><b class="fht">${hic('target', 'var(--acc)')}Plan za idući put</b><div class="xs mut" style="margin:2px 0 4px">Spotter ti ovo predloži u seriji, samo prati.</div>${nexts.slice(0, 8).map(([ex, sg]) => `<div class="fsr2"><span>${esc(exName(ex))}</span><b${sg.up ? ' style="color:var(--acc)"' : ''}>${sg.up ? '↑ ' : ''}${num(sg.w) > 0 ? esc(wt(ex, sg.w, A.profile)) + ' × ' : ''}${esc(String(sg.r))}${isTime(ex) ? ' s' : ''}</b></div>`).join('')}${nexts.length > 8 ? `<div class="xs mut">+ još ${nexts.length - 8}</div>` : ''}</div>` : ''}
  ${changed && !A.challenge && !A.autoEnd ? `<div style="height:14px"></div><div class="card"><b>${routine ? 'Trening se razlikuje od spremljenog' : 'Spremi ovaj trening?'}</b><p class="sm mut" style="margin:4px 0 10px">${routine ? 'Dodao, maknuo ili zamijenio si vježbe ili serije. Želiš li da trening "' + esc(routine.name) + '" ubuduće izgleda ovako? Vježbe koje danas nisi stigao ostaju u planu.' : 'Možeš ga spremiti i ponavljati ga.'}</p><button class="btn p w" id="upd">${routine ? 'Ažuriraj trening' : 'Spremi kao novi trening'}</button></div>` : ''}
  <div class="row" style="margin:4px 0 10px">${entries.length ? `<button class="btn p" id="wc1" style="flex:1">${A.challenge ? 'Slika za kuma: tvoj red' : ico('camera', 18) + ' Slika treninga'}</button>` : ''}${w2ref ? `<button class="btn" id="wc2" style="flex:1">Slika: ${esc(pname(A.partner))}</button>` : ''}</div>
  ${beats.length || nextR || xpGain.length ? `<details class="card fmore"><summary>Više detalja</summary>` : ''}
  ${beats.length ? `<div class="fsec"><b class="fht">${hic('trend', 'var(--ok)')}Bolje nego prošli put</b>${beats.map(([ex, t]) => `<div class="fsr2"><span>${esc(exName(ex))}</span><b style="color:var(--ok)">${esc(t)}</b></div>`).join('')}</div>` : ''}
  ${nextR ? `<div class="fsec"><b class="fht">${hic('cal', 'var(--c-prog)')}${esc(nextR.k)}</b><div class="sm" style="margin:2px 0 ${pushBtn ? '10px' : '0'}">${esc(nextR.r.name)}${nextR.r.sub ? ' · <span class="mut">' + esc(nextR.r.sub) + '</span>' : ''}</div>${pushBtn ? '<button class="btn sm w" id="finpush">🔔 Podsjeti me na trening</button>' : ''}</div>` : ''}
  ${xpGain.length ? `<div class="fsec"><b class="fht">${hic('body', 'var(--c-body)')}Bodovi po mišićima</b>${xpGain.map(([m, v]) => `<div class="mrow"><span class="n">${MUS[m]}</span><span class="bar"><i style="width:${Math.min(100, v / xpGain[0][1] * 100)}%"></i></span><span class="v">+${v}</span></div>`).join('')}</div>` : ''}
  <p class="sm mut fvol">Ukupni volumen: <b>${skR(vol)}</b>${cardioMin(w) ? ' · kardio <b>' + cardioMin(w) + ' min</b>' : ''}${kcalOn() && wKcal(w) ? ' · <b>' + fmtK(wKcal(w)) + '</b>' : ''}${A.partner ? ` · Trening za ${esc(pname(A.partner))} je spremljen u njegov profil.` : ''}</p>
  ${beats.length || nextR || xpGain.length ? '</details>' : ''}
  <button class="btn w" id="findone" style="margin-top:12px">Gotovo</button>`, b => {
    finAnim(b, fBig);
    b.querySelector('#findone').onclick = () => { closeModal(); render(); };
    { const fp = b.querySelector('#finpush'); if (fp) fp.onclick = async () => { const ok = await Push.enable(); if (ok) { fp.textContent = '✓ Podsjetnik je uključen'; fp.disabled = true; } }; }
    const c1 = b.querySelector('#wc1'); if (c1) c1.onclick = () => workoutCard({id: A.id, ...w}); const c2 = b.querySelector('#wc2'); if (c2) c2.onclick = () => workoutCard(w2ref);
    b.querySelectorAll('[data-share]').forEach(x => x.onclick = () => { const p = prList[+x.dataset.share]; shareCard(p.ex, p.w, p.r, p.pid); });
    const u = b.querySelector('#upd'); if (u) u.onclick = async () => {
      const R = routine ? JSON.parse(JSON.stringify(routine)) : {id: 'r_' + uid(), profile: S.pid, name: (A.name || 'Moj trening').replace(/ \(.*\)$/, ''), sub: '', order: myR().length, items: []};
      const bN = ex => { const q = (base || []).find(x => x[0] === ex); return q ? q[1] : null; };
      R.items = A.entries.map((e, k) => { const n = planN(e); const old = (routine ? routine.items : []).find(it => it.ex === e.ex) || e.item || {}; const b0 = bN(e.ex); const sets = routine && old.sets && b0 != null ? Math.max(1, old.sets + (n - b0)) : Math.max(1, n || old.sets || 3); return Object.assign({rmin: isTime(e.ex) ? 30 : 8, rmax: isTime(e.ex) ? 60 : 12, rest: 90}, old, {ex: e.ex, sets}); }).filter(it => it.ex);
      const prev = routine ? JSON.parse(JSON.stringify(routine)) : null;
      const {id, ...d} = R; const k = S.routines.findIndex(x => x.id === id); if (k >= 0) S.routines[k] = R; else S.routines.push(R);
      await Store.put('routines', id, d); closeModal(); render();
      undoToast(routine ? 'Trening ažuriran' : 'Trening spremljen', async () => { if (prev) { const {id: pid0, ...pd} = prev; const q = S.routines.findIndex(x => x.id === pid0); if (q >= 0) S.routines[q] = prev; await Store.put('routines', pid0, pd); } else { S.routines = S.routines.filter(x => x.id !== id); await Store.del('routines', id); } render(); });
    };
  });
}

/* ---------- rest timer ---------- */
let T = null, tInt = null, actx = null, Last = null;
function tick1(f) { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume && actx.resume(); const os = actx.createOscillator(), g = actx.createGain(); os.frequency.value = f || 660; os.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(.25, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + .18); os.start(); os.stop(actx.currentTime + .2); } catch (e) {} }
/* ekran ostaje upaljen dok radi štoperica, odmor ili WOD (Screen Wake Lock; gdje ga preglednik nema, ništa se ne mijenja) */
const Wake = {why: new Set(), lock: null,
  async on(k) { this.why.add(k); if (this.lock || !('wakeLock' in navigator)) return; try { this.lock = await navigator.wakeLock.request('screen'); this.lock.addEventListener('release', () => { this.lock = null; }); } catch (e) { this.lock = null; } },
  off(k) { this.why.delete(k); if (!this.why.size && this.lock) { try { this.lock.release(); } catch (e) {} this.lock = null; } }};
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Wake.why.size && !Wake.lock) Wake.on([...Wake.why][0]); });
function stopwatch(key, tgt) {
  const [e] = idx(key); const rIn = document.querySelector(`[data-r="${key}"]`); const target = num(rIn && (rIn.value || rIn.placeholder)) || tgt || 0;
  const sides = /po strani/i.test(exName(e.ex)); const res = []; let t0 = 0, iv = null, phase = 'pre';
  stopTimer && stopTimer();
  const ov = document.createElement('div'); ov.className = 'swov'; document.body.appendChild(ov); Wake.on('sw');
  const close = () => { clearInterval(iv); ov.remove(); Wake.off('sw'); };
  const draw = (big, sub, btn, cls) => { ov.innerHTML = `<div class="swin"><div class="swn">${esc(exName(e.ex))}</div><div class="swt ${cls || ''}">${big}</div><div class="sws">${sub}</div><button class="btn p swgo" id="swgo">${btn}</button><button class="btn swx" id="swx">Odustani</button></div>`; ov.querySelector('#swx').onclick = close; ov.querySelector('#swgo').onclick = act; };
  const side = () => sides ? (res.length ? 'Druga strana · ' : 'Prva strana · ') : '';
  function countdown() {
    phase = 'cd'; let n = 3; draw(n, side() + 'pripremi se', 'Stop', 'cd'); tick1(520);
    clearInterval(iv); iv = setInterval(() => { n--; if (n > 0) { draw(n, side() + 'pripremi se', 'Stop', 'cd'); tick1(520); } else { clearInterval(iv); run(); } }, 1000);
  }
  let hit = false;
  function run() {
    phase = 'run'; t0 = Date.now(); hit = false; tick1(990);
    const upd = () => { const sec = Math.floor((Date.now() - t0) / 1000); if (!hit && target && sec >= target) { hit = true; beep(); } draw(sec + ' s', side() + (target ? (hit ? 'cilj ' + target + ' s ✓ · drži koliko možeš' : 'cilj ' + target + ' s') : 'drži koliko možeš'), 'Stop', hit ? 'ok' : ''); };
    upd(); clearInterval(iv); iv = setInterval(upd, 250);
  }
  function act() {
    if (phase === 'pre') return countdown();
    if (phase === 'cd') { clearInterval(iv); phase = 'pre'; return draw('▶', side() + (target ? 'cilj ' + target + ' s' : ''), 'Kreni'); }
    if (phase === 'run') {
      clearInterval(iv); const sec = Math.max(1, Math.round((Date.now() - t0) / 1000)); res.push(sec);
      if (sides && res.length === 1) { phase = 'pre'; return draw(sec + ' s', 'Prva strana gotova. Sad druga strana.', 'Kreni drugu stranu'); }
      const val = sides ? Math.min(...res) : sec; close();
      if (rIn) rIn.value = val; checkSet(key, {r: val});
      if (sides) toast('Lijevo/desno: ' + res.join(' s / ') + ' s · upisano ' + val + ' s (slabija strana)');
    }
  }
  draw('▶', (sides ? 'Prva strana · ' : '') + (target ? 'cilj ' + target + ' s' : 'drži koliko možeš'), 'Kreni');
}
function beep() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); [0, .25, .5].forEach(o => { const os = actx.createOscillator(), g = actx.createGain(); os.frequency.value = 880; os.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(.25, actx.currentTime + o); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + o + .2); os.start(actx.currentTime + o); os.stop(actx.currentTime + o + .22); }); } catch (e) {} try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} }
function startTimer(sec, label, manual) { if (!manual && (prof() || {}).restOff) { Last = null; return; } try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume && actx.resume(); } catch (e) {} Wake.on('rest'); T = {end: Date.now() + sec * 1000, total: sec, label, rang: false, mini: !!ls.get('tl_rest_mini', true, false), last: Last && Last.key}; restDraw(); tick(); clearInterval(tInt); tInt = setInterval(tick, 250); }
function stopTimer() { Wake.off('rest'); T = null; Native.restSync(null); clearInterval(tInt); $('#timer').className = 'timer'; const r = document.getElementById('rest'); if (r) r.remove(); }
/* ---------- D: odmor preko cijelog ekrana ---------- */
function restSet() { if (!T || !T.last || !S.active) return null; try { const [, , j, , ss] = idx(T.last); return ss[j] || null; } catch (e) { return null; } }
function restDraw() {
  let r = document.getElementById('rest'); if (!T || T.mini) { if (r) r.remove(); return; }
  if (!r) { r = document.createElement('div'); r.id = 'rest'; r.className = 'rest'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'Odmor'); document.body.appendChild(r); }
  const st = restSet(); const rp = st ? st.rpe : null;
  r.innerHTML = `<div class="rin"><div class="rk">ODMOR</div><div class="rring"><svg viewBox="0 0 250 250" aria-hidden="true"><circle cx="125" cy="125" r="110" class="rb"/><circle cx="125" cy="125" r="110" class="rv" id="rv" stroke-dasharray="0 691" transform="rotate(-90 125 125)"/></svg><div class="rt"><b id="rT">0:00</b><span id="rTot"></span></div></div>
  <div class="rbtns"><button id="rM">−15 s</button><button id="rP">+15 s</button><button class="go" id="rS">Preskoči</button></div>
  ${st && st.done && st.t !== 'w' ? `<div class="rbox"><div class="rlab">KAKO JE IŠLA SERIJA? ${gq('rpe')}</div><div class="rpe">${[[1, 'Lako'], [2, 'Taman'], [3, 'Teško']].map(([v, l]) => `<button data-rpe="${v}" class="${rp === v ? 'on' : ''}">${l}</button>`).join('')}</div><div class="rh">Bilježi se uz seriju i pomaže kasnijim prijedlozima.</div></div>` : ''}
  <div class="rbox"><div class="rlab">SLJEDEĆE</div><div class="rnx">${esc(T.label || '')}</div></div>
  <button class="rmin" id="rMin">Smanji na traku</button><button class="rmin" id="rOff" style="margin-top:0">Isključi automatski odmor</button></div>`;
  r.querySelector('#rM').onclick = () => { if (T) { T.end -= 15000; tick(); } };
  r.querySelector('#rP').onclick = () => { if (T) { T.end += 15000; T.total += 15; T.rang = false; tick(); } };
  r.querySelector('#rS').onclick = stopTimer;
  r.querySelector('#rMin').onclick = () => { if (T) { T.mini = true; ls.set('tl_rest_mini', true); restDraw(); tick(); toast('Odmor je sad na traci dolje. Dodirni je za veliki prikaz.'); } };
  r.querySelector('#rOff').onclick = async () => { const p = prof(); p.restOff = true; await saveProf(p); stopTimer(); toast('Automatski odmor je isključen. Pokrećeš ga tipkom ⏱ gore, a vraćaš u Postavkama.'); render(); };
  r.querySelectorAll('[data-rpe]').forEach(b => b.onclick = () => { const s2 = restSet(); if (!s2) return; s2.rpe = +b.dataset.rpe; saveDraft(); r.querySelectorAll('[data-rpe]').forEach(y => y.classList.toggle('on', y === b)); });
}
function tick() {
  if (!T) return; const left = (T.end - Date.now()) / 1000; const el = $('#timer'); Native.restSync(left < 1.5 && document.visibilityState === 'visible' ? null : T);
  el.className = 'timer on' + (left <= 0 ? ' done' : '');
  $('#tT').textContent = left > 0 ? fmtT(left) : 'Kreni!';
  $('#tL').textContent = T.label; $('#tB').style.width = Math.max(0, Math.min(100, (1 - left / T.total) * 100)) + '%';
  { const rt = document.getElementById('rT'); if (rt) { rt.textContent = left > 0 ? fmtT(left) : 'Kreni!'; document.getElementById('rTot').textContent = left > 0 ? 'od ' + fmtT(T.total) : 'odmor gotov'; document.getElementById('rv').setAttribute('stroke-dasharray', (Math.max(0, Math.min(1, left / T.total)) * 691).toFixed(0) + ' 691'); document.getElementById('rest').classList.toggle('over', left <= 0); } }
  if (left <= 0 && !T.rang) { T.rang = true; beep(); }
  if (left < -20) stopTimer();
}
$('#tM').onclick = () => { if (T) { T.end -= 15000; tick(); } };
$('#tP').onclick = () => { if (T) { T.end += 15000; T.total += 15; T.rang = false; tick(); } };
$('#tS').onclick = stopTimer;
$('#tL').onclick = () => { if (T) { T.mini = false; ls.set('tl_rest_mini', false); restDraw(); tick(); } };

/* ---------- tools ---------- */
function platesFor(total, bar, list) { let side = (total - bar) / 2; const out = []; (list || [25, 20, 15, 10, 5, 2.5, 1.25]).slice().sort((a, b) => b - a).forEach(p => { while (side >= p - 1e-9) { out.push(p); side -= p; } }); return {out, rest: Math.round(side * 100) / 100}; }
const PC = {25: '#d33', 20: '#2a6fdb', 15: '#e0b000', 10: '#2fa35a', 5: '#666', 2.5: '#999', 1.25: '#bbb', 0.5: '#ccc'};
function toolsModal(w0) {
  modal('Pločice i zagrijavanje', `<div class="row"><div style="flex:1"><label class="sm mut">Radna težina (kg)</label><input class="in" id="tw" inputmode="decimal" value="${esc(w0 || 60)}"></div><div style="width:110px"><label class="sm mut">Šipka (kg)</label><input class="in" id="tb" inputmode="decimal" value="${esc(fmt((activeGym() || {}).bar || 20))}"></div></div><div id="tout" style="margin-top:12px"></div>`, b => {
    const go = () => { const W = num(b.querySelector('#tw').value) || 0, B = num(b.querySelector('#tb').value) || 20; const PL = (activeGym() || {}).plates; const p = platesFor(W, B, PL);
      const steps = [[W * .5, 8], [W * .75, 4]].filter(([w]) => w < W).map(([w, r]) => [Math.max(B, Math.round(w / 2.5) * 2.5), r]);
      b.querySelector('#tout').innerHTML = `<div class="card"><b>Na svaku stranu šipke:</b><div class="plates">${p.out.map(x => `<span style="background:${PC[x]};height:${22 + x * 1.6}px">${fmt(x)}</span>`).join('') || '<span class="mut" style="color:var(--mut)">samo šipka</span>'}</div>${p.rest > 0 ? `<p class="xs mut">Ostatak ${fmt(p.rest)} kg po strani ne može se složiti standardnim pločicama.</p>` : ''}</div>
      <div class="card"><b>Zagrijavanje</b><table class="ptab"><tr><th>Težina</th><th class="r">Pon.</th><th class="r">Po strani</th></tr>${steps.map(([w, r]) => `<tr><td>${fmt(w)} kg</td><td class="r">${r}</td><td class="r">${platesFor(w, B, PL).out.map(fmt).join(' + ') || '–'}</td></tr>`).join('')}<tr><td><b>${fmt(W)} kg</b></td><td class="r">radne</td><td class="r">${p.out.map(fmt).join(' + ') || '–'}</td></tr></table><p class="xs mut">Dvije serije su dovoljne. Ako je radna težina velika, dodaj još jednu oko 85 % s 1–2 ponavljanja.</p></div>`; };
    b.querySelector('#tw').oninput = go; b.querySelector('#tb').oninput = go; go();
  });
}

/* ---------- exercise info / notes ---------- */
function zoomImg(id, k) {
  const ov = document.createElement('div'); ov.className = 'zov'; document.body.appendChild(ov);
  const draw = () => { ov.innerHTML = `<button class="zx" aria-label="Zatvori">✕</button><img src="img/${esc(id)}_${k}L.jpg" alt="" onerror="this.onerror=null;this.src='img/${esc(id)}_${k}.jpg'"><div class="zseg"><button class="${k === 0 ? 'on' : ''}" data-zk="0">Početni</button><button class="${k === 1 ? 'on' : ''}" data-zk="1">Završni</button></div><div class="zn">${esc(exName(id))}</div>`;
    ov.querySelector('.zx').onclick = e => { e.stopPropagation(); ov.remove(); };
    ov.querySelectorAll('[data-zk]').forEach(x => x.onclick = e => { e.stopPropagation(); k = +x.dataset.zk; draw(); });
    ov.querySelector('img').onclick = e => { e.stopPropagation(); k = 1 - k; draw(); }; };
  ov.onclick = () => ov.remove(); draw();
}
function exInfo(id) {
  const x = EX[id]; if (!x) return; const xb = S.exBack || null; S.exBack = null; const p = prof(); const note = (p.notes || {})[id] || '';
  modal(x.n, `${x.en ? `<p class="sm mut" style="margin:-8px 0 10px">${esc(x.en)}</p>` : ''}${x.img ? `<div class="anim2 big" data-zoom="0" role="img" aria-label="Pokret: početni i završni položaj"><img src="img/${esc(id)}_0L.jpg" alt="" onerror="this.onerror=null;this.src='img/${esc(id)}_0.jpg'"><img src="img/${esc(id)}_1L.jpg" alt="" onerror="this.onerror=null;this.src='img/${esc(id)}_1.jpg'"><span class="anl">▶ pokret</span></div><details class="xs mut" style="margin:4px 0 8px"><summary>Obje slike odvojeno</summary><div class="pics" style="margin-top:6px"><img src="img/${esc(id)}_0.jpg" alt="Početni položaj" data-zoom="0"><img src="img/${esc(id)}_1.jpg" alt="Završni položaj" data-zoom="1"></div></details>` : ''}${x.cue ? `<p>${esc(x.cue)}</p>` : ''}
  <p class="sm mut">Glavni: ${esc(x.p.map(m => MUS[m]).join(', '))}${x.s.length ? ' · Pomoćni: ' + esc(x.s.map(m => MUS[m]).join(', ')) : ''}</p>
  ${x.eq !== 'time' && x.eq !== 'bw' ? `<div class="row" style="margin-bottom:10px"><span class="sm" style="flex:1">Jedinica za ovu vježbu</span><div class="seg" style="margin:0;width:180px">${['auto', 'kg', 'lb'].map(u => `<button data-un="${u}" class="${((p.exUnit || {})[id] || 'auto') === u ? 'on' : ''}">${u === 'auto' ? 'Auto' : u}</button>`).join('')}</div></div>` : ''}
  <label class="sm mut" for="nt">Moja bilješka (npr. sjedalo na 4)</label><textarea class="in" id="nt" rows="3" maxlength="300">${esc(note)}</textarea><div style="height:8px"></div><button class="btn p w" id="ns">Spremi bilješku</button>${S.eqBack ? '<button class="btn w" id="exeqb" style="margin-top:8px">Natrag na spravu</button>' : ''}${xb ? '<button class="btn w" id="exedb" style="margin-top:8px">Natrag na uređivanje</button>' : ''}`, b => {
    if (xb) { const go = () => { S.exBack = null; xb(); }; b.querySelector('#exedb').onclick = go; $('#mx').onclick = go; }
    const eb = b.querySelector('#exeqb'); if (eb) { const [ei, eq] = S.eqBack; eb.onclick = () => { S.eqBack = null; eqDetail(ei, eq); }; } else S.eqBack = null;
    b.querySelectorAll('[data-zoom]').forEach(x => x.onclick = () => zoomImg(id, +x.dataset.zoom));
    b.querySelectorAll('[data-un]').forEach(x => x.onclick = async () => { p.exUnit = Object.assign({}, p.exUnit || {}); if (x.dataset.un === 'auto') delete p.exUnit[id]; else p.exUnit[id] = x.dataset.un; const {id: pid0, ...d} = p; await Store.put('profiles', pid0, d); toast('Jedinica: ' + unitOf(id)); exInfo(id); if (S.active && S.active.open) render(); });
    b.querySelector('#ns').onclick = async () => { const v = b.querySelector('#nt').value.trim(); p.notes = Object.assign({}, p.notes || {}); if (v) p.notes[id] = v; else delete p.notes[id]; const {id: pid, ...d} = p; await Store.put('profiles', pid, d); closeModal(); toast('Bilješka spremljena'); if (xb) xb(); render(); };
  });
}


/* korak kile za jednu vježbu (npr. sprava ide po 1 kg); vrijedi u svim treninzima, inače korak iz Mog gyma */
function stepModal(id) {
  const p = prof(), own = (p.exStep || {})[id], cur = inc(id);
  const opts = [0.5, 1, 1.25, 2, 2.5, 5];
  modal('Korak kile · ' + exName(id), `<p class="sm mut" style="margin-top:-4px">Za koliko se kila mijenja na − / + i u prijedlogu kile za ovu vježbu, u svakom treningu.</p><div class="seg" style="flex-wrap:wrap">${opts.map(v => `<button data-st="${v}" class="${cur === v ? 'on' : ''}">${kgStep(v)} kg</button>`).join('')}</div>${own ? '<button class="btn w" id="stdef" style="margin-top:12px">Kao u Mom gymu</button>' : ''}`, c => {
    const set = async v => { p.exStep = Object.assign({}, p.exStep || {}); if (v) p.exStep[id] = v; else delete p.exStep[id]; await saveProf(p); closeModal(); render(); toast('Korak za ' + exName(id) + ': ' + kgStep(inc(id)) + ' kg'); };
    c.querySelectorAll('[data-st]').forEach(x => x.onclick = () => set(+x.dataset.st));
    const d = c.querySelector('#stdef'); if (d) d.onclick = () => set(0);
  });
}
const kgStep = v => String(Math.round(v * 100) / 100).replace('.', ',');
/* ---------- Povijest ---------- */
/* prazni ekrani za novog korisnika (18. 12.) */
function emptyCard(ic, t, d, items, btn) {
  return `<div class="card emc"><span class="emi">${ico(ic, 26)}</span><b class="emt">${t}</b><p class="sm mut" style="margin:6px 0 12px">${d}</p>${items && items.length ? `<div class="eml">${items.map(x => `<div><i>${ico('check', 13)}</i><span>${x}</span></div>`).join('')}</div>` : ''}<button class="btn p w" data-gotrain style="margin-top:14px">${btn || 'Kreni s prvim treningom'}</button></div>`;
}
function bindEmpty() { document.querySelectorAll('[data-gotrain]').forEach(b => b.onclick = () => setTab('train')); }
function renderHist() {
  const ws = myW(); const today = new Date(); const ws0 = weekStart(today); const start = new Date(ws0); start.setDate(start.getDate() - 7 * 15);
  const days = new Set(ws.map(w => w.date));
  let cells = ''; for (let i = 0; i < 16 * 7; i++) { const d = new Date(start); d.setDate(d.getDate() + i); const s = dstr(d); cells += `<i class="${days.has(s) ? 'on' : ''} ${s === dstr(today) ? 'tod' : ''} ${d > today ? 'fut' : ''}" title="${s}"></i>`; }
  const month = ws.filter(w => { const d = new Date(w.start); return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear(); });
  const list = ws.slice(0, 60).map(w => { const d = new Date(w.start); const n = w.entries.reduce((a, e) => a + e.sets.filter(working).length, 0); const v = w.entries.reduce((a, e) => a + e.sets.filter(working).reduce((b, s) => b + s.w * s.r, 0), 0); const pr = w.entries.reduce((a, e) => a + e.sets.filter(s => s.pr).length, 0);
    const mine = Cloud.isMine('workouts', w.id, w); return `${mine ? `<div class="swp wlw"><button class="swdel" data-wx="${esc(w.id)}" tabindex="-1">Obriši</button>` : ''}<button class="wl${mine ? ' swr' : ''}" data-w="${esc(w.id)}"><span class="d"><b>${d.getDate()}</b><span>${MON[d.getMonth()]} · ${DAYS[d.getDay()]}</span></span><span style="flex:1"><b>${esc(w.name)}</b>${w.test ? ' <span class="badge b-f">TEST</span>' : ''}${w.partnerWith ? ` <span class="badge b-g">s ${esc(pname(w.partnerWith))}</span>` : ''}<br><span class="xs mut">${w.cardio ? esc(cardioLine(w.entries[0] || {})) : Math.round(((w.end || w.start) - w.start) / 60000) + ' min · ' + (w.wod ? esc(wodRes(w.wod)) : n + ' serija · ' + skR(v))}${cardioMin(w) && !w.cardio ? ' · kardio ' + cardioMin(w) + ' min' : ''}${kcalOn() && wKcal(w) ? ' · ' + fmtK(wKcal(w)) : ''}${pr ? ` · <span style="color:var(--acct);font-weight:700">${pr} rekord${pr > 1 ? 'a' : ''}</span>` : ''}</span></span></button>${mine ? '</div>' : ''}`; }).join('');
  if (!ws.length) { $('#app').innerHTML = topBar(S.pid && Food.on() ? 'Napredak' : 'Povijest', S.pid && Food.on() ? 'prog' : null) + `<div class="wrap">${emptyCard('cal', 'Tvoja povijest počinje danas', 'Svaki trening koji završiš spremi se ovdje, zauvijek.', ['Kalendar zadnjih 16 tjedana i niz tjedana zaredom', 'Svaki trening sa serijama, težinama i rekordima', 'Mjesečni izvještaj i slika treninga za Instagram'])}</div>`; bindEmpty(); return; }
  $('#app').innerHTML = topBar(S.pid && Food.on() ? 'Napredak' : 'Povijest', S.pid && Food.on() ? 'prog' : null) + `<div class="wrap"><div class="card shc"><div class="shh">${hic('camera', 'var(--acc)', 22)}<div><b>Podijeli svoj napredak</b><div class="xs mut">Slika za Instagram story s brojkama i mišićima</div></div></div><div class="row" style="margin-top:10px"><button class="btn p" id="pcw" style="flex:1">Slika tjedna</button><button class="btn p" id="pcm" style="flex:1">Slika mjeseca</button></div></div><div class="stats"><div class="stat"><b>${ws.length}</b><span>treninga ukupno</span></div><div class="stat"><b>${month.length}</b><span>ovaj mjesec</span></div><div class="stat"><b>${weekStreak()}</b><span>tjedana zaredom</span></div></div>
  <div class="card"><b>Zadnjih 16 tjedana</b><div class="cal">${cells}</div><p class="xs mut" style="margin:6px 0 0">Svaki stupac je jedan tjedan, od ponedjeljka (gore) do nedjelje (dolje).</p></div>
  <h2>Treninzi</h2>${list || '<div class="empty">Još nema spremljenih treninga. Kreni s prvim na kartici Trening.</div>'}<h2>Mjesečni izvještaj</h2><button class="card wrapc" id="wraph" style="margin-bottom:10px"><span class="wre" style="font-size:26px">🎁</span><span style="flex:1;text-align:left"><b>Pogledaj mjesec kao priču</b><span class="xs" style="display:block;opacity:.85">rekordi, napredak, omiljena vježba</span></span></button>${monthReport()}</div>`;
  document.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { if (swGuard(b)) return; workoutDetail(S.workouts.find(w => w.id === b.dataset.w)); });
  document.querySelectorAll('[data-wx]').forEach(b => b.onclick = async () => { const w = S.workouts.find(x => x.id === b.dataset.wx); if (!w) return; S.workouts = S.workouts.filter(x => x.id !== w.id); await Store.del('workouts', w.id); render(); undoToast((w.cardio ? 'Kardio' : 'Trening') + ' obrisan', async () => { const {id, ...d} = w; S.workouts.push(w); S.workouts.sort((a, b) => b.start - a.start); await Store.put('workouts', id, d); render(); }); });
  swipeRows();
  bindMonth();
  $('#pcw').onclick = () => periodCard('week', 0); $('#pcm').onclick = () => periodCard('month', S.repMonth); { const wh = $('#wraph'); if (wh) wh.onclick = () => wrapModal(S.repMonth || 0); }
}
function workoutDetail(w) {
  const d = new Date(w.start);
  modal(w.name, `<p class="sm mut">${d.toLocaleDateString('hr-HR', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})} · ${Math.round(((w.end || w.start) - w.start) / 60000)} min${kcalOn() && wKcal(w) ? ' · ' + fmtK(wKcal(w)) : ''}</p>
  <button class="btn p w" id="wcard" style="margin-bottom:12px">${ico('camera', 18)} Slika treninga za dijeljenje</button>${Cloud.user && rxFor(Cloud.user.id, w.start).length ? `<div class="card"><b>Reakcije tima</b>${rxBar(Cloud.user.id, w.start)}</div>` : ''}
  ${wodBox(w)}${(w.wod ? [] : w.entries).map(e => `<div class="card"><b>${esc(exName(e.ex))}</b><div class="sm" style="margin-top:4px">${e.cardio ? esc(cardioLine(e)) : ''}${e.sets.map(s => `<span style="display:inline-block;margin:2px 8px 2px 0;${s.t === 'w' ? 'color:var(--mut)' : s.t === 'f' ? 'color:var(--fail);font-weight:700' : ''}">${s.t === 'w' ? 'W ' : s.t === 'f' ? 'F ' : ''}${isTime(e.ex) ? tTxt(s) : (s.w ? fmt(s.w) + ' kg × ' : '') + s.r}${s.pr ? ' <b style="color:var(--acct)">PR</b>' : ''}</span>`).join('')}</div></div>`).join('')}
  <div class="row"><button class="btn" id="wed" style="flex:1">Uredi</button>${Cloud.isMine('workouts', w.id, w) ? '<button class="btn d" id="wdl" style="flex:1">Obriši</button>' : ''}</div>`, b => {
    b.querySelector('#wcard').onclick = () => workoutCard(w);
    b.querySelector('#wed').onclick = () => { if (w.cardio) { closeModal(); cardioModal(w); return; } if (w.wod) { toast('WOD se ne uređuje. Možeš ga obrisati i upisati ponovno.'); return; } if (S.active) { toast('Prvo završi trening u tijeku'); return; } closeModal(); S.active = {id: w.id, profile: w.profile, routine: w.routine, name: w.name, start: w.start, end: w.end, open: true, editing: true, entries: w.entries.map(e => e.cardio ? {ex: e.ex, item: {sets: 1}, sets: [], cardio: Object.assign({}, e.cardio, {done: true})} : ({ex: e.ex, item: null, sets: e.sets.map(s => Object.assign({}, s, {done: true}))}))}; render(); window.scrollTo(0, 0); };
    if (b.querySelector('#wdl')) b.querySelector('#wdl').onclick = () => confirmBox('Obriši trening?', 'Odmah nakon brisanja možeš ga vratiti tipkom Poništi.', 'Obriši', async () => { S.workouts = S.workouts.filter(x => x.id !== w.id); await Store.del('workouts', w.id); render(); undoToast('Trening obrisan', async () => { const {id, ...d} = w; S.workouts.push(w); S.workouts.sort((a, b) => b.start - a.start); await Store.put('workouts', id, d); render(); }); }, true);
  });
}

/* ---------- Tijelo ---------- */
/* ---------- figura tijela (nova, 17. 12.): ista osnova poslužit će i za avatar ---------- */
const FIG_F = {traps: 'M100 52 C94 54 86 58 78 64 C86 66 94 66 100 64 Z', frontDelt: 'M76 66 C66 68 59 76 58 88 C60 96 64 98 68 94 C72 86 76 78 80 72 Z', sideDelt: 'M58 88 C54 96 54 104 57 110 C61 106 64 100 66 96 C63 96 60 94 58 88 Z', chest: 'M99 70 C92 68 86 70 80 74 C74 82 70 92 72 102 C80 110 92 110 99 104 Z', biceps: 'M57 112 C53 122 52 136 55 146 C60 150 65 144 66 132 C67 122 64 114 60 110 Z', forearms: 'M54 150 C49 164 47 180 48 194 C52 198 56 196 58 190 C62 176 64 160 63 150 Z', abs: 'M98 110 L90 112 C88 130 88 152 90 170 C94 174 97 174 99 172 Z', obliques: 'M88 112 L78 108 C74 124 76 150 82 172 L89 172 C87 152 86 130 88 112 Z', quads: 'M98 188 L82 184 C74 200 70 228 73 258 C78 268 88 270 94 262 C98 242 100 214 98 188 Z', calves: 'M78 290 C74 306 73 330 77 352 C82 358 87 354 89 346 C91 326 90 304 87 290 Z'};
const FIG_B = {traps: 'M100 50 C93 52 84 58 76 66 C84 72 94 82 100 100 Z', rearDelt: 'M76 68 C66 70 59 78 58 90 C60 98 64 100 68 96 C72 88 76 80 80 74 Z', sideDelt: 'M58 90 C54 98 54 106 57 112 C61 108 64 102 66 98 C63 98 60 96 58 90 Z', midBack: 'M99 102 C95 96 88 88 81 82 C80 90 84 100 92 108 Z', lats: 'M98 112 C90 108 82 100 78 90 C72 104 72 124 80 150 C88 148 95 140 98 130 Z', lowerBack: 'M98 134 C94 140 92 152 92 170 L99 172 Z', triceps: 'M57 112 C52 124 52 138 56 148 C62 148 66 138 66 126 C66 118 63 112 60 110 Z', forearms: 'M54 152 C49 166 47 182 48 196 C52 200 56 198 58 192 C62 178 64 162 63 152 Z', glutes: 'M99 176 C88 174 79 180 77 194 C78 210 90 216 99 212 Z', hamstrings: 'M97 218 C86 218 78 224 76 238 C76 254 80 268 88 272 C94 266 98 250 98 232 Z', calves: 'M78 286 C72 298 71 318 76 336 C82 342 89 336 91 322 C93 306 92 294 88 286 Z'};
const FIG_BASE = '<ellipse cx="100" cy="28" rx="15" ry="19"/><path d="M93 44 L107 44 L108 56 L92 56 Z"/><path d="M100 52 C82 54 70 60 64 68 C56 72 54 86 54 104 C50 124 48 150 46 196 C44 206 46 214 50 216 C56 216 58 206 58 198 C62 170 66 150 70 128 C72 148 74 164 76 178 C72 214 70 250 74 280 C70 310 70 340 74 366 C72 378 74 386 82 386 C90 386 92 376 90 366 C94 338 94 310 92 282 C96 254 98 226 100 200 C102 226 104 254 108 282 C106 310 106 338 110 366 C108 376 110 386 118 386 C126 386 128 378 126 366 C130 340 130 310 126 280 C130 250 128 214 124 178 C126 164 128 148 130 128 C134 150 138 170 142 198 C142 206 144 216 150 216 C154 214 156 206 154 196 C152 150 150 124 146 104 C146 86 144 72 136 68 C130 60 118 54 100 52 Z"/>';
/* fill: m => boja; opts: {base, line, tag (data-m), sel} */
function figSvg(side, fill, o) {
  o = o || {}; const L = side === 'back' ? FIG_B : FIG_F;
  const g = Object.entries(L).map(([m, d]) => `<path ${o.tag ? `data-m="${m}" ` : ''}d="${d}" fill="${fill(m)}"${o.sel === m ? ` stroke="${o.selCol || 'var(--ink)'}" stroke-width="2.4"` : ''}/>`).join('');
  return `<svg${o.xmlns ? ' xmlns="http://www.w3.org/2000/svg"' : ''} viewBox="0 0 200 420"${o.w ? ` width="${o.w}" height="${Math.round(o.w * 2.1)}"` : ''} role="img" aria-label="${side === 'back' ? 'Tijelo straga' : 'Tijelo sprijeda'}"><g fill="${o.base || 'var(--card2)'}">${FIG_BASE}</g><g stroke="${o.line || 'var(--bg)'}" stroke-width="1.6" stroke-linejoin="round">${g}<g transform="translate(200,0) scale(-1,1)">${g}</g></g>${side === 'back' ? '' : `<path d="M90 130 L110 130 M89 149 L111 149" stroke="${o.line || 'var(--bg)'}" stroke-width="1.4"/>`}</svg>`;
}
const volHeat = v => v <= 0 ? 'color-mix(in srgb, var(--ink) 11%, var(--card2))' : `color-mix(in srgb, var(--acc) ${Math.round(Math.min(100, 28 + v / 16 * 72))}%, var(--card2))`;
const BC = {get g() { return document.documentElement.dataset.theme === 'dark' ? '#3a3c42' : '#ddd0c3'; }, y: '#f0b232', o: '#ff8a2a', gr: '#3fae64', r: '#e5574b', p: '#b06cff', ro: '#ff5a3a'};
const recCol = v => v >= 90 ? BC.gr : v >= 50 ? BC.y : BC.r;
const GROUPS = [['Prsa', ['chest']], ['Leđa', ['lats', 'midBack', 'traps', 'lowerBack']], ['Ramena', ['frontDelt', 'sideDelt', 'rearDelt']], ['Ruke', ['biceps', 'triceps', 'forearms']], ['Noge', ['quads', 'hamstrings', 'glutes', 'calves']], ['Core', ['abs', 'obliques']]];
const BODY_TGT = {forearms: 6, traps: 6, calves: 8, obliques: 4, lowerBack: 4, abs: 8};
function weekSets(back) { const a = weekStart(new Date()); a.setDate(a.getDate() - 7 * (back || 0)); const b = new Date(a); b.setDate(b.getDate() + 7); return fracSets(myW().filter(w => w.start >= a.getTime() && w.start < b.getTime())); }
function bodyInsights(f, fp) {
  const S2 = ks => ks.reduce((a, k) => a + (f[k] || 0), 0), P2 = ks => ks.reduce((a, k) => a + (fp[k] || 0), 0); const out = [];
  const push = S2(['chest', 'frontDelt']), pull = S2(['lats', 'midBack', 'rearDelt']);
  if (push + pull >= 6) { if (push > pull * 1.4) out.push(['bad', 'Leđa zaostaju za prsima', fmt(pull) + ' : ' + fmt(push) + ' serija. Dodaj seriju-dvije veslanja ili povlačenja.']); else if (pull > push * 1.4) out.push(['bad', 'Prsa zaostaju za leđima', fmt(push) + ' : ' + fmt(pull) + ' serija. Dodaj potisak za prsa.']); else out.push(['ok', 'Guranje i povlačenje su u balansu', 'Prsa i prednje rame ' + fmt(push) + ', leđa ' + fmt(pull) + ' serija.']); }
  const legs = S2(['quads', 'hamstrings', 'glutes']), legsP = P2(['quads', 'hamstrings', 'glutes']);
  if (legsP >= 8 && legs < legsP * .5) out.push(['warn', 'Noge su ovaj tjedan slabije', fmt(legs) + ' serija, prošli tjedan ' + fmt(legsP) + '.']);
  const up = S2(['chest', 'lats', 'midBack', 'frontDelt', 'sideDelt', 'rearDelt', 'biceps', 'triceps']); if (up >= 15 && legs < up * .3 && !out.some(x => x[1].startsWith('Noge'))) out.push(['warn', 'Gornji dio puno više od nogu', 'Gornji dio ' + fmt(up) + ', noge ' + fmt(legs) + ' serija.']);
  const sh = ['frontDelt', 'sideDelt', 'rearDelt'].map(k => f[k] || 0); if (sh[0] >= 4 && sh[2] < sh[0] * .4) out.push(['warn', 'Stražnje rame je zapostavljeno', 'Prednje ' + fmt(sh[0]) + ', stražnje ' + fmt(sh[2]) + ' serija. Povlačenje užeta prema licu pomaže.']);
  const zero = Object.keys(MUS).filter(k => !(f[k] > 0) && (fp[k] || 0) >= 3); if (zero.length && out.length < 3) out.push(['warn', zero.slice(0, 2).map(k => MUS[k]).join(' i ') + ': 0 serija ovaj tjedan', 'Prošli tjedan si ih trenirao.']);
  return out.slice(0, 3);
}
function muscleStats(m) {
  const ws = myW(); const f = weekSets(0); const r = recovery(); const xp = xpTotals(ws);
  const last = ws.find(w => (w.entries || []).some(e => EX[e.ex] && EX[e.ex].p.includes(m)));
  const cut = Date.now() - 28 * 864e5; const exs = {}; ws.filter(w => w.start >= cut).forEach(w => w.entries.forEach(e => { if (EX[e.ex] && EX[e.ex].p.includes(m)) exs[e.ex] = (exs[e.ex] || 0) + e.sets.filter(working).length; }));
  const top = Object.keys(exs).sort((a, b) => exs[b] - exs[a]).slice(0, 2);
  let gain = null; if (top[0] && !isTime(top[0])) { let before = 0, now = 0; ws.forEach(w => w.entries.forEach(e => { if (e.ex !== top[0]) return; const v = Math.max(0, ...e.sets.filter(working).map(s => e1s(e.ex, s, w.start, w.profile))); if (w.start < cut) before = Math.max(before, v); else now = Math.max(now, v); })); if (before && now) gain = Math.round((now - before) / before * 100); }
  return {sets: f[m] || 0, rec: r[m], lvl: lvlFrom(xp[m] || 0, 1), last, top, gain, tgt: BODY_TGT[m] || 10};
}
function muscleCard(m) {
  const s = muscleStats(m); const tg = s.tgt === 10 ? '10–20' : s.tgt + '+';
  return `<div class="card" id="mcard"><div class="row" style="flex-wrap:nowrap"><div style="flex:1"><div class="cond" style="font-size:22px">${MUS[m]}</div><div class="xs mut">${s.last ? 'zadnji put ' + relDay(s.last.start) : 'još nije treniran'} · razina ${s.lvl}</div></div><span class="num" style="font-size:28px;color:var(--acct)">${fmt(s.sets)}</span></div>
  <div class="stats" style="margin:10px 0"><div class="stat"><b>${fmt(s.sets)}</b><span>serija · cilj ${tg}</span></div><div class="stat"><b>${s.rec} %</b><span>oporavljeno</span></div><div class="stat"><b>${s.gain == null ? '–' : (s.gain >= 0 ? '+' : '') + s.gain + ' %'}</b><span>snaga, 4 tj.</span></div></div>
  ${s.top.length ? `<p class="xs mut" style="margin:0 0 10px">Najviše: ${s.top.map(exName).map(esc).join(' · ')}</p>` : ''}<button class="btn p w" id="mtrain">Treniraj ovo</button></div>`;
}
function trainMuscle(m) {
  const rs = myR(); const inR = new Set(rs.flatMap(r => r.items.map(i => i.ex))); const g = activeGym(); const have = g && (g.eq || []).length ? new Set(g.eq) : null;
  const c = Object.values(EX).filter(e => e.p[0] === m && e.eq !== 'time' && (!have || needIn(e.id, have))).map(e => ({e, v: (inR.has(e.id) ? 2 : 0) + (e.img ? 1 : 0) + (e.eq === 'bw' ? -1 : 0)})).sort((a, b) => b.v - a.v).slice(0, 3).map(o => o.e);
  if (!c.length) { toast('Nema vježbi za ' + MUS[m]); return; }
  const small = !BIG.includes(m); const items = c.map(e => ({ex: e.id, sets: 3, rmin: small ? 10 : 8, rmax: small ? 15 : 12, rest: small ? 60 : 90}));
  modal('Treniraj: ' + MUS[m], `<p class="sm mut" style="margin-top:0">Kratki trening za ${MUS[m].toLowerCase()}: ${items.length} vježbe po 3 serije.</p>${items.map(it => `<div class="mrow"><span class="n" style="flex:1;width:auto">${esc(exName(it.ex))}</span><span class="v" style="width:auto">3 × ${it.rmin}–${it.rmax}</span></div>`).join('')}<div style="height:12px"></div><div class="row"><button class="btn p" id="tmgo" style="flex:1">Započni</button>${S.profiles.length > 1 ? `<button class="btn" id="tmgo2" style="flex:1">${esc(partnerLabel())}</button>` : ''}</div>`, b => {
    b.querySelector('#tmgo').onclick = () => { closeModal(); startWorkout(null, {items, name: MUS[m], quick: true}); };
    const g2 = b.querySelector('#tmgo2'); if (g2) g2.onclick = () => pickPartner(pp => { closeModal(); startWorkout(null, {items, name: MUS[m], quick: true, partner: pp}); });
  });
}
function gBars(f) {
  return GROUPS.map(([gn, ks]) => (ks.length > 1 ? `<div class="sec" style="margin:14px 0 4px">${gn}</div>` : '<div style="height:8px"></div>') + ks.map(k => { const v = f[k] || 0, T = BODY_TGT[k] || 10, hi = T === 10 ? 20 : T * 2, mx = hi * 1.2; return `<button class="gbar" data-mm="${k}"><span class="n">${MUS[k]}</span><span class="tr"><i class="z" style="left:${T / mx * 100}%;width:${(hi - T) / mx * 100}%"></i><i class="f" style="width:${Math.min(100, v / mx * 100)}%;${v >= T ? '' : 'opacity:.55'}"></i></span><span class="v">${fmt(v)}</span></button>`; }).join('')).join('');
}
function renderBody() {
  const m = S.bodyMode; const ws = myW(); let body = '';
  const side = S.bodySide || 'front'; const sel = S.bodySel || null;
  if (m === 'vol') {
    const f = weekSets(0), fp = weekSets(1); const ins = bodyInsights(f, fp);
    const fill = k => volHeat(f[k] || 0);
    body = `<div class="card" style="padding:12px"><div style="position:relative"><div class="bfig">${figSvg(side, fill, {tag: 1, sel})}</div>
      <div class="bside"><button data-side="front" class="${side === 'front' ? 'on' : ''}">Sprijeda</button><button data-side="back" class="${side === 'back' ? 'on' : ''}">Straga</button></div></div>
      <div class="hleg"><span>0</span><i></i><span>20+ serija</span></div><p class="xs mut" style="margin:6px 0 0;text-align:center">Dodirni mišić za detalje. Pomoćni mišić broji se kao pola serije.</p></div>
      ${sel ? muscleCard(sel) : ''}
      ${ins.length ? '<h2>Uvidi</h2>' + ins.map(([t, a, d]) => `<div class="card ins"><i class="${t}"></i><div><b>${esc(a)}</b><div class="xs mut">${esc(d)}</div></div></div>`).join('') : ''}
      ${!ws.length ? emptyCard('body', 'Mišići će ovdje zasvijetliti', 'Nakon treninga figura pokaže koje si mišiće radio ovaj tjedan i koliko serija.', ['Koliko serija tjedno dobiva svaki mišić', 'Uvidi: što zaostaje, a što radiš previše', 'Oporavak: koji su mišići spremni za sljedeći trening']) : `<h2>Serije ovaj tjedan</h2><div class="card" style="padding:4px 14px 12px">${gBars(f)}<p class="xs mut" style="margin:10px 0 0">Zeleno polje je cilj za rast mišića (10–20 serija tjedno, manji mišići manje).</p></div>`}`;
  } else if (m === 'rec') {
    const r = recovery(); const tom = new Date(); tom.setDate(tom.getDate() + 1);
    const gr = GROUPS.map(([gn, ks]) => [gn, Math.round(ks.reduce((a, k) => a + r[k], 0) / ks.length)]);
    const ready = gr.filter(x => x[1] >= 90).map(x => x[0]), tired = gr.filter(x => x[1] < 70).map(x => x[0]);
    const nx = ownR().find(x => routineDay(x) === tom.getDay());
    const part = gr.filter(x => x[1] >= 70 && x[1] < 90).map(x => x[0]); const allOk = !tired.length && !part.length && Object.keys(MUS).every(k => r[k] >= 70);
    const head = allOk ? 'Sve je odmorno, možeš punom snagom.' : ready.length ? 'Spremno: ' + ready.join(', ').toLowerCase() + '.' : 'Većina mišića se još oporavlja.';
    const sub = (tired.length ? tired.join(', ') + (tired.length === 1 ? ' treba' : ' trebaju') + ' još malo odmora. ' : '') + (part.length ? part.join(', ') + (part.length === 1 ? ' se još malo oporavlja' : ' se još malo oporavljaju') + '. ' : '') + (nx ? 'Sutra ti je ' + nx.name + '.' : '');
    const fill = k => recCol(r[k]);
    body = `<div class="card" style="background:color-mix(in srgb,var(--ok) 12%,var(--card))"><b class="cond" style="font-size:19px">${esc(head)}</b>${sub ? `<div class="sm mut" style="margin-top:4px">${esc(sub)}</div>` : ''}</div>
      <div class="card"><div class="bodies2">${figSvg('front', fill, {tag: 1})}${figSvg('back', fill, {tag: 1})}</div>
      <div class="legend" style="justify-content:center"><span><i style="background:${BC.gr}"></i>spreman</span><span><i style="background:${BC.y}"></i>djelomično</span><span><i style="background:${BC.r}"></i>umoran</span></div></div>
      <div class="card" style="padding:8px 14px">${gr.map(([gn, v]) => `<div class="batt"><span class="n">${gn}</span><span class="cells">${[1, 2, 3, 4, 5].map(i => `<i style="${i * 20 <= v + 5 ? 'background:' + recCol(v) : ''}"></i>`).join('')}</span><span class="v">${v} %</span></div>`).join('')}</div>
      <p class="xs mut">Procjena: mišić se oporavlja 1–4 dana, ovisno o broju serija.</p>`;
  } else {
    const xp = xpTotals(ws); const weeks = [3, 2, 1, 0].map(b => { const a = weekStart(new Date()); a.setDate(a.getDate() - 7 * b); const e = new Date(a); e.setDate(e.getDate() + 6); return [weekSets(b), a.getDate() + '. ' + (a.getMonth() + 1) + '.']; });
    const weak = Object.keys(MUS).filter(k => !BODY_TGT[k] && weeks.filter(([f]) => (f[k] || 0) < 5).length >= 3).map(k => MUS[k]);
    body = !ws.length ? emptyCard('trend', 'Razine rastu sa svakom serijom', 'Svaka radna serija daje bodove mišićima koje radi. Već nakon prvog treninga bit ćeš razina 2 ili 3.', ['Razina za svaki mišić, do 100', 'Stupnjevi od Početnika do Legende', 'Pregled zadnja 4 tjedna: što zaostaje']) : `<h2 style="margin-top:4px">Zadnja 4 tjedna</h2><div class="card" style="padding:12px 8px"><div class="wk4">${weeks.map(([f, d]) => `<div>${figSvg('front', k => volHeat(f[k] || 0))}<span>od ${d}</span></div>`).join('')}</div></div>
      ${weak.length ? `<p class="sm mut" style="margin-top:-4px">Malo rada u 3 od 4 tjedna: <b style="color:var(--ink)">${weak.slice(0, 4).join(', ')}</b>. Tu je mjesto za napredak.</p>` : ''}
      <h2>Razine mišića</h2><div class="lvg">${GROUPS.map(([gn, ks]) => { const t = ks.reduce((a, k) => a + (xp[k] || 0), 0) / ks.length; const L = lvlFrom(t, 1); const base = lvlBase(L, 1), nx = lvlNext(L, 1); return `<div class="card" data-tip="${esc(gn + ': razina ' + L + ' od ' + LV_MAX + ' · ' + lvlTier(L))}"><span class="lb t${lvlTierI(L)}">${L}</span><b>${gn}</b><span class="pb"><i style="width:${Math.min(100, (t - base) / (nx - base) * 100)}%"></i></span></div>`; }).join('')}</div>
      <details class="card"><summary class="sm" style="font-weight:700">Svi mišići</summary>${Object.keys(MUS).sort((a, b) => xp[b] - xp[a]).map(k => { const L = lvlFrom(xp[k], 1); return `<div class="mrow"><span class="n">${MUS[k]}</span><span class="lvl" data-tip="R = razina mišića (najviše 100). Raste s bodovima iz radnih serija za taj mišić.">R${L}</span><span class="v" style="width:auto;flex:1">${Math.round(xp[k])} b.</span></div>`; }).join('')}</details>
      <p class="xs mut">Svaka radna serija daje 10 bodova glavnim i 5 bodova pomoćnim mišićima. Novi rekord donosi +25 bodova (jednom po vježbi u treningu). Po treningu se za svaki mišić broji najviše 20 serija. Kardio daje 6, 8 ili 11 bodova po minuti (lagano, umjereno, jako), najviše 120 minuta po treningu. Najviša razina je 100.</p>`;
  }
  $('#app').innerHTML = topBar('Tijelo') + `<div class="wrap"><div class="seg"><button data-bm="vol" class="${m === 'vol' ? 'on' : ''}">Ovaj tjedan</button><button data-bm="rec" class="${m === 'rec' ? 'on' : ''}">Oporavak</button><button data-bm="lvl" class="${m === 'lvl' ? 'on' : ''}">Razine</button></div>${body}<h2>Vaga i mjerenja</h2>${bwCard()}</div>`;
  bindBw();
  const pick = k => { S.bodySel = S.bodySel === k ? null : k; if (k && FIG_B[k] && !FIG_F[k]) S.bodySide = 'back'; else if (k && FIG_F[k] && !FIG_B[k]) S.bodySide = 'front'; render(); const c = $('#mcard'); if (c && S.bodySel) c.scrollIntoView({behavior: 'smooth', block: 'nearest'}); };
  document.querySelectorAll('.bfig [data-m]').forEach(el => { el.style.cursor = 'pointer'; el.addEventListener('click', () => pick(el.dataset.m)); });
  document.querySelectorAll('.bodies2 [data-m]').forEach(el => { el.style.cursor = 'pointer'; el.addEventListener('click', () => toast(MUS[el.dataset.m] + ' · ' + recovery()[el.dataset.m] + ' % oporavljen')); });
  document.querySelectorAll('[data-mm]').forEach(b => b.onclick = () => { S.bodySel = b.dataset.mm; S.bodySide = FIG_F[b.dataset.mm] ? 'front' : 'back'; render(); window.scrollTo({top: 0, behavior: 'smooth'}); });
  document.querySelectorAll('[data-side]').forEach(b => b.onclick = () => { S.bodySide = b.dataset.side; render(); });
  const mt = $('#mtrain'); if (mt) mt.onclick = () => trainMuscle(S.bodySel);
  document.querySelectorAll('[data-bm]').forEach(b => b.onclick = () => { S.bodyMode = b.dataset.bm; ls.set('tl_bm', S.bodyMode); render(); });
}

/* ---------- Napredak ---------- */
function renderProg() {
  const ws = myW(); const done = {};
  ws.forEach(w => w.entries.forEach(e => { if (!done[e.ex]) done[e.ex] = {last: w.start, n: 0}; done[e.ex].n++; }));
  const ids = S.progAll ? Object.keys(EX) : Object.keys(done);
  const q = S.progQ.toLowerCase();
  const list = ids.filter(id => !q || exName(id).toLowerCase().includes(q) || ((EX[id] || {}).en || '').toLowerCase().includes(q)).sort((a, b) => (done[b] ? done[b].last : 0) - (done[a] ? done[a].last : 0) || exName(a).localeCompare(exName(b))).map(id => { const b = bestOf(id); return `<button class="pick" data-x="${esc(id)}">${EX[id] && EX[id].img ? `<span class="thumb"><img src="img/${esc(id)}_1.jpg" alt="" loading="lazy"></span>` : '<span class="thumb"></span>'}<span style="flex:1"><b>${esc(exName(id))}</b>${EX[id] && EX[id].en ? `<span class="exen">${esc(EX[id].en)}</span>` : ''}<span class="xs mut">${done[id] ? done[id].n + '× odrađeno · zadnje ' + relDay(done[id].last) : 'još nije odrađeno'}</span></span><span class="num" style="font-size:20px">${b.e1 ? fmt(b.e1) : ''}<span class="xs mut" style="display:block;font-family:Nunito,sans-serif;font-weight:400">${b.e1 ? 'proc. max' : ''}</span></span></button>`; }).join('');
  const modeSeg = progSeg(S.progMode);
  if (S.progMode === 'ai') S.progMode = 'mine';
  if (false) { $('#app').innerHTML = topBar('Napredak', 'prog') + `<div class="wrap">${modeSeg}${aiCard()}</div>`; bindPm(); bindAi(); return; }
  if (S.progMode === 'cardio' && !(prof().cardioGoal ?? 150)) S.progMode = 'mine';
  if (S.progMode === 'cardio') { $('#app').innerHTML = topBar('Napredak', 'prog') + `<div class="wrap">${modeSeg}${cardioProg()}</div>`; bindPm(); bindCardioProg(); return; }
  if (S.progMode === 'cmp') { $('#app').innerHTML = topBar('Napredak', 'prog') + `<div class="wrap">${modeSeg}${compareCard()}</div>`; bindPm(); return; }
  if (!ws.length && !S.progAll && !S.progQ) { $('#app').innerHTML = topBar('Napredak', 'prog') + `<div class="wrap">${modeSeg}${emptyCard('trend', 'Ovdje se vidi koliko jačaš', 'Nakon prvih treninga Spotter crta tvoj napredak za svaku vježbu.', ['Graf procijenjenog maksimuma i rekordi po vježbi', 'Spotter skor 0–100 i usporedba s prosjekom', 'Usporedba s partnerom'])}<button class="btn w" data-pa="1" style="margin-top:4px">Pogledaj sve vježbe</button></div>`; bindPm(); bindEmpty(); document.querySelectorAll('[data-pa]').forEach(b => b.onclick = () => { S.progAll = true; render(); }); return; }
  $('#app').innerHTML = topBar('Napredak', 'prog') + `<div class="wrap">${modeSeg}${progHero()}${scoreCard()}${strengthCard()}<input class="in" id="pq2" placeholder="Traži vježbu" value="${esc(S.progQ)}"><div class="seg" style="margin-top:10px"><button data-pa="0" class="${!S.progAll ? 'on' : ''}">Moje vježbe</button><button data-pa="1" class="${S.progAll ? 'on' : ''}">Sve vježbe</button></div>${list || '<div class="empty">Ovdje će se pojaviti vježbe nakon prvog treninga.</div>'}</div>`;
  bindPm();
  { const rb = $('#rkbw'); if (rb) rb.onclick = () => { S.tab = 'body'; render(); setTimeout(() => { const m = $('#bwman'); if (m) m.click(); }, 300); }; }
  const inp = $('#pq2'); inp.oninput = () => { S.progQ = inp.value; const p = inp.selectionStart; render(); const n = $('#pq2'); n.focus(); n.setSelectionRange(p, p); };
  document.querySelectorAll('[data-pa]').forEach(b => b.onclick = () => { S.progAll = b.dataset.pa === '1'; render(); });
  document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => exDetail(b.dataset.x));
  { const pa = $('#prall'); if (pa) pa.onclick = () => prListModal(); }
}
function bestSet(id) { let best = null; histFor(id).forEach(({e}) => e.sets.filter(working).forEach(s => { if (!best || e1(s.w, s.r) > e1(best.w, best.r)) best = s; })); return best && best.w ? best : null; }
function exDetail(id) {
  const h = histFor(id).slice().reverse(); const x = EX[id] || {n: 'Vježba', p: [], s: []};
  const pts = h.map(({w, e}) => { const ws = e.sets.filter(working); return {t: w.start, e1: Math.max(0, ...ws.map(s => e1(s.w, s.r))), w: Math.max(0, ...ws.map(s => s.w || 0)), r: Math.max(0, ...ws.map(s => s.r || 0)), v: ws.reduce((a, s) => a + s.w * s.r, 0)}; });
  const b = bestOf(id); const time = isTime(id);
  const repPR = {}; h.forEach(({e}) => e.sets.filter(working).forEach(s => { if (!time && s.r >= 1 && s.r <= 15) repPR[s.r] = Math.max(repPR[s.r] || 0, s.w || 0); }));
  const est = b.e1 ? [1, 3, 5, 8, 10, 12].map(r => [r, b.e1 / (1 + r / 30)]) : [];
  modal(x.n, `${x.img ? `<div class="pics"><img src="img/${esc(id)}_0.jpg" alt=""><img src="img/${esc(id)}_1.jpg" alt=""></div><div style="height:8px"></div>` : ''}
  <div class="stats"><div class="stat"><b>${time ? b.r + 's' : fmt(b.w)}</b><span>${time ? 'najdulje' : 'najveća težina (kg)'}</span></div><div class="stat"><b>${time ? '–' : fmt(b.e1)}</b><span data-tip="Procijenjeni max (1RM): koliko bi otprilike digao za jedno ponavljanje, izračunato iz tvojih serija. Ne moraš ga nikad dizati.">proc. max (1RM)</span></div><div class="stat"><b>${h.length}</b><span>treninga</span></div></div>
  ${pts.length > 1 ? `<div class="card"><b>${time ? 'Najdulje držanje' : 'Procijenjeni max i najveća težina'}</b>${(() => { const k = time ? 'r' : 'e1', a = pts[0][k], z = pts[pts.length - 1][k], d = a > 0 ? Math.round((z - a) / a * 100) : 0; return `<div class="exbig"><b>${time ? z + ' s' : fmt(Math.round(z * 10) / 10) + ' kg'}</b>${d ? `<span style="color:${d > 0 ? 'var(--ok)' : 'var(--fail)'}">${d > 0 ? '▲ ' : '▼ '}${Math.abs(d)} % od prvog treninga</span>` : ''}</div>`; })()}<div class="fig" id="chart" style="height:240px"></div><div class="legend"><span><i style="background:var(--acc)"></i>${time ? 'sekunde' : 'proc. max'}</span>${time ? '' : '<span><i style="background:var(--ss)"></i>najveća težina</span>'}<span><i style="background:#f2b134"></i>rekord</span></div></div>` : '<p class="sm mut">Graf se pojavljuje nakon dva treninga s ovom vježbom.</p>'}
  ${est.length ? `<div class="card"><b>Koliko bi mogao dići</b><p class="xs mut" style="margin:2px 0 6px">Procjena iz najbolje serije (Epleyjeva formula). Vrijedi za 1–12 ponavljanja do otkaza.</p><table class="ptab"><tr><th>Ponavljanja</th><th class="r">Težina</th><th class="r">Tvoj rekord</th></tr>${est.map(([r, w]) => `<tr><td>${r}</td><td class="r">${wt(id, w)}</td><td class="r">${repPR[r] ? fmt(repPR[r]) + ' kg' : '–'}</td></tr>`).join('')}</table></div>` : ''}
  <div class="card"><b>Zadnji treninzi</b><table class="ptab">${h.slice(-10).reverse().map(({w, e}) => `<tr><td>${new Date(w.start).getDate()}. ${MON[new Date(w.start).getMonth()]}</td><td class="r">${e.sets.filter(working).map(s => time ? s.r + 's' : (s.w ? fmt(s.w) + '×' : '') + s.r).join(', ')}</td></tr>`).join('') || '<tr><td class="mut">Nema podataka</td></tr>'}</table></div>
  ${(() => { const L = levelFor(id, b.e1, lastBw()); return L ? `<div class="card"><b>Razina snage: ${L.name}</b><div class="mrow" style="border:0"><span class="bar"><i style="width:${L.pct}%"></i></span></div><p class="xs mut" style="margin:0">${L.next > 0 ? 'Do razine ' + L.nextName + ' fali ' + fmt(Math.ceil(L.next)) + ' kg procijenjenog maksimuma (' + fmt(Math.round(L.th[L.k + 1])) + ' kg).' : 'Najviša razina.'} Prema standardima StrengthLevel za muškarce tvoje težine.</p></div>` : ''; })()}
  ${bestSet(id) ? '<button class="btn p w" id="xs2">Kartica najboljeg rezultata</button><div style="height:8px"></div>' : ''}
  <button class="btn w" id="xi">Kako se izvodi i bilješka</button>`, bm => {
    bm.querySelector('#xi').onclick = () => exInfo(id);
    const x2 = bm.querySelector('#xs2'); if (x2) x2.onclick = () => { const bs = bestSet(id); shareCard(id, bs.w, bs.r); };
    const c = bm.querySelector('#chart'); if (!c) return;
    const draw = () => { const W = c.clientWidth, H = c.clientHeight, P = {l: 34, r: 8, t: 10, b: 22}; const k1 = time ? 'r' : 'e1';
      const ys = pts.flatMap(p => time ? [p.r] : [p.e1, p.w]); let lo = Math.min(...ys), hi = Math.max(...ys); if (hi === lo) { hi += 5; lo -= 5; } lo = Math.max(0, lo - (hi - lo) * .15); hi += (hi - lo) * .1;
      const X = i => P.l + (pts.length === 1 ? 0 : i / (pts.length - 1)) * (W - P.l - P.r), Y = v => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
      const line = (k, col) => `<polyline fill="none" stroke="${col}" stroke-width="2.5" points="${pts.map((p, i) => X(i).toFixed(1) + ',' + Y(p[k]).toFixed(1)).join(' ')}"/>` + pts.map((p, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(p[k]).toFixed(1)}" r="3" fill="${col}"/>`).join('');
      const ticks = [lo, (lo + hi) / 2, hi].map(v => `<text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mut)">${Math.round(v)}</text><line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/>`).join('');
      const d0 = new Date(pts[0].t), d1 = new Date(pts[pts.length - 1].t);
      const area = `<defs><linearGradient id="exg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".32"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs><path d="M${X(0).toFixed(1)} ${Y(lo).toFixed(1)} ${pts.map((p, i) => 'L' + X(i).toFixed(1) + ' ' + Y(p[k1]).toFixed(1)).join(' ')} L${X(pts.length - 1).toFixed(1)} ${Y(lo).toFixed(1)}Z" fill="url(#exg)"/>`;
      let best = 0; const prs = pts.map((p, i) => { const v = p[k1], is = i > 0 && v > best + .01; best = Math.max(best, v); return is ? `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="5.5" fill="#f2b134" stroke="var(--card)" stroke-width="2"><title>Rekord</title></circle>` : ''; }).join('');
      c.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${ticks}${area}${time ? '' : line('w', 'var(--ss)')}${line(k1, 'var(--acc)')}${prs}<text x="${P.l}" y="${H - 4}" font-size="11" fill="var(--mut)">${d0.getDate()}. ${MON[d0.getMonth()]}</text><text x="${W - P.r}" y="${H - 4}" font-size="11" text-anchor="end" fill="var(--mut)">${d1.getDate()}. ${MON[d1.getMonth()]}</text></svg>`; };
    const ro = new ResizeObserver(draw); ro.observe(c);
  });
}

/* ---------- phase 2: profile save helper ---------- */
async function saveProf(p) { const {id, ...d} = p; await Store.put('profiles', id, d); }
const fmtD = t => { const d = new Date(t); return d.getDate() + '. ' + MON[d.getMonth()]; };

/* ---------- deload & coaching ---------- */
function inDeload(pid) { const p = prof(pid || S.pid); return !!(p && p.deload && p.deload.end > Date.now()); }
function weeksSinceDeload() {
  const p = prof(); const from = p.deloadEnd || 0;
  const wk = new Set(myW().filter(w => !w.test && w.start > from).map(w => weekStart(new Date(w.start)).getTime()));
  return wk.size;
}
function fatigueSigns() {
  const now = Date.now(); const out = [];
  const ids = new Set(); myW().filter(w => !w.test && now - w.start < 14 * 864e5).forEach(w => w.entries.forEach(e => ids.add(e.ex)));
  ids.forEach(id => { if (isTime(id)) return; const h = histFor(id, null, true); if (h.length < 3) return;
    const sess = h.map(({e}) => Math.max(0, ...e.sets.filter(working).map(s => e1(s.w, s.r))));
    const prevBest = Math.max(...sess.slice(1)); if (sess[0] > 0 && sess[0] < prevBest * .95) out.push(id); });
  return out;
}
function stalls() {
  const p = prof(); const sn = p.stallSnooze || {}; const out = [];
  const ids = [...new Set(myR().flatMap(r => r.items.filter(i => !i.opt).map(i => i.ex)))];
  ids.forEach(id => { if (isTime(id)) return; if (sn[id] && Date.now() - sn[id] < 21 * 864e5) return; const h = histFor(id, null, true); if (h.length < 4) return;
    const sess = h.map(({e}) => Math.max(0, ...e.sets.filter(working).map(s => e1(s.w, s.r))));
    const recent = Math.max(...sess.slice(0, 3)), older = Math.max(...sess.slice(3));
    if (older > 0 && recent <= older + .01) out.push(id); });
  return out;
}
function lastTest() { const t = myW().filter(w => w.test); return t.length ? t[0].start : 0; }
function coachBanners() { return coachParts().join(''); }
function coachParts() {
  const p = prof(); const H = [planModeBanner(), intenseBanner()].filter(Boolean);
  if (inDeload()) H.push(`<div class="banner"><b>Lakši tjedan (deload) do ${fmtD(p.deload.end)}</b><div class="sm" style="margin-top:4px">Iste vježbe i težine, pola serija, 3–4 ponavljanja daleko od otkaza. Treninzi se sami skrate kad ih pokreneš.</div><div class="row" style="margin-top:8px"><button class="btn sm" id="dlend">Završi lakši tjedan</button></div></div>`);
  else {
    const wks = weeksSinceDeload(), fat = fatigueSigns();
    if ((wks >= 7 || fat.length >= 3) && Date.now() > (p.deloadRemind || 0)) H.push(`<div class="banner"><b>Vrijeme je za deload</b><div class="sm" style="margin-top:4px">${wks >= 7 ? 'Treniraš ' + wks + ' tjedana bez lakšeg tjedna. ' : ''}${fat.length >= 3 ? 'Snaga ti je pala na ' + fat.length + ' vježbe u zadnja 2 tjedna. ' : ''}Jedan lakši tjedan smanji umor, a nakon njega težine obično opet krenu gore.</div><div class="row" style="margin-top:8px"><button class="btn p sm" id="dlgo">Započni deload tjedan</button><button class="btn sm" id="dlsn">Podsjeti me za tjedan</button></div></div>`);
    if (p.deloadEnd && Date.now() - p.deloadEnd < 10 * 864e5 && lastTest() < p.deloadEnd) H.push(`<div class="banner"><b>Deload je gotov</b><div class="sm" style="margin-top:4px">Sad je dobar trenutak za test dan: izmjeriš maksimum i dobiješ nove radne težine.</div><div class="row" style="margin-top:8px"><button class="btn p sm" id="tdgo">Otvori test dan</button></div></div>`);
  }
  const st = stalls();
  if (st.length) H.push(`<div class="card"><b>Zapelo je</b><p class="sm mut" style="margin:4px 0 8px">Na ovim vježbama nema napretka u zadnja 3 treninga. Možeš ih zamijeniti sličnom vježbom za isti mišić.</p>${st.map(id => `<div class="row" style="padding:6px 0;border-top:1px solid var(--line)"><span style="flex:1;font-weight:600">${esc(exName(id))}</span><button class="btn sm p" data-swap="${esc(id)}">Zamijeni</button><button class="btn sm" data-keep="${esc(id)}">Zadrži</button></div>`).join('')}</div>`);
  return H.filter(Boolean);
}
function bindCoach() {
  bindIntense(); bindPlanMode();
  const p = prof(); const g = id => document.getElementById(id);
  if (g('dlgo')) g('dlgo').onclick = async () => { p.deload = {start: Date.now(), end: Date.now() + 7 * 864e5}; await saveProf(p); toast('Deload tjedan je počeo'); render(); };
  if (g('dlsn')) g('dlsn').onclick = async () => { p.deloadRemind = Date.now() + 7 * 864e5; await saveProf(p); toast('Podsjetit ću te za tjedan dana'); render(); };
  if (g('dlend')) g('dlend').onclick = async () => { p.deloadEnd = Date.now(); delete p.deload; await saveProf(p); render(); };
  if (g('tdgo')) g('tdgo').onclick = () => testDay();
  document.querySelectorAll('[data-swap]').forEach(b => b.onclick = () => swapModal(b.dataset.swap));
  document.querySelectorAll('[data-keep]').forEach(b => b.onclick = async () => { p.stallSnooze = Object.assign({}, p.stallSnooze || {}, {[b.dataset.keep]: Date.now()}); await saveProf(p); toast('U redu, pratim je još 3 tjedna'); render(); });
}
/* ---------- sprava zauzeta (#27) ---------- */
const NEED = {bench_bb: 'bench', bench_db: 'bench', fly_db: 'bench', incline_bb: 'incline', incline_db: 'incline', fly_inc_lh: 'incline', row_inc: 'incline', rev_fly: 'incline', inc_curl: 'incline', squat: 'rack', ohp_bb: 'rack', hip_thrust: ['bench', 'htbench'], pallof_band: 'bands', band_glute_bridge: 'bands', clamshell: 'bands', suitcase_carry: 'kb', kb_walk_lunge: 'kb', tk_kb_hold: 'kb', nordic_curl: ['nordic', 'ghd'], sled_push: 'sled', battle_rope: 'battle', iso_row_m: 'isorow', back_ext_m: 'backext', pendulum_sq: 'pendulum', vsquat_m: 'vsquat', sissy_sq: 'sissy', rev_hyper: 'revhyper', ab_wheel: 'abwheel', torso_rot_m: 'torso', c_rope: 'jrope', preacher: 'preacher', skull: 'bench', ohp_db: 'bench', lat_pd: 'latpd', cg_pd: 'latpd', leg_press: 'legpress', calf_press: 'legpress', leg_ext: 'legext', leg_curl: 'legcurl', chest_press_m: 'chestm', calf_stand: 'calf', pullup: 'pullup', band_pu: 'pullup', hlr: 'pullup', dips: 'dips', pec_deck: 'pecdeck', chest_press_inc_m: 'chestinc', decline_bb: 'decline', smith_bench: 'smith', smith_incline: 'smith', row_m: 'rowm', high_row_m: 'rowm', tbar: 'tbar', cs_row: 'csrow', assist_pu: 'assist', pullover_m: 'pullm', hyperext: 'hyper', sh_press_m: 'shpress', lat_raise_m: 'latraise', rev_pec: 'revpec', smith_ohp: 'smith', landmine_press: 'landmine', curl_m: 'bicm', preacher_m: 'bicm', tri_ext_m: 'trim', dip_m: 'trim', ez_curl: 'ez', ez_skull: 'ez', hack_sq: 'hack', belt_sq: 'belt', smith_squat: 'smith', smith_decline: 'smith', smith_cg: 'smith', smith_pushup: 'smith', seated_curl: 'legcurls', abductor: 'abd', adductor: 'add', hip_thrust_m: 'hipm', kickback_m: 'kickm', seated_calf: 'calfs', ghr: 'ghd', trap_dl: 'trapbar', ab_crunch_m: 'abm', captain: 'captain', decline_crunch: 'abbench', mb_slam: 'medball', c_stairs: 'stairs', c_airbike: 'airbike', c_ski: 'ski', wall_ball: 'medball', box_jump: 'box', kb_swing: 'kb', band_row: 'bands', band_pull: 'bands', c_row: 'rower', c_ellip: 'ellip'};
const needOf = id => NEED[id] || (EX[id] && EX[id].eq === 'cable' ? 'cable' : null);
const needIn = (id, have) => { const n = needOf(id); return !n || [].concat(n).some(x => have.has(x)); };
function busyAlts(id, used) {
  const x = EX[id]; if (!x) return []; const g = activeGym(); const have = g && (g.eq || []).length ? new Set(g.eq) : null; const mine = needOf(id);
  return Object.values(EX).filter(e => e.id !== id && !used.has(e.id) && e.p[0] === x.p[0] && e.eq !== 'time')
    .filter(e => !have || needIn(e.id, have))
    .map(e => ({e, v: (String(needOf(e.id)) !== String(mine) ? 3 : 0) + (e.eq !== x.eq ? 1 : 0) + e.s.filter(m => x.s.includes(m) || x.p.includes(m)).length * .5 + (e.img ? 1 : 0) + (e.p.length === x.p.length ? .5 : 0) - (e.eq === 'bw' && x.eq !== 'bw' ? 2 : 0)}))
    .sort((a, b) => b.v - a.v).slice(0, 3).map(o => o.e);
}
function busyModal(i) {
  Usage.hit('busy');
  const A = S.active; const e = A.entries[i]; if (!e) return; const used = new Set(A.entries.map(x => x.ex));
  const alts = busyAlts(e.ex, used); const g = activeGym();
  modal('Sprava zauzeta', `<p class="sm mut" style="margin-top:0">Umjesto <b>${esc(exName(e.ex))}</b> odaberi vježbu za iste mišiće${g && (g.eq || []).length ? ', s opremom koju ' + esc(g.name) + ' ima' : ''}. Serije, ponavljanja i odmor ostaju isti, a spremljeni trening se ne mijenja.</p>
  ${alts.map(a => `<button class="pick" data-bz="${esc(a.id)}">${a.img ? `<span class="thumb"><img src="img/${esc(a.id)}_1.jpg" alt=""></span>` : '<span class="thumb"></span>'}<span style="flex:1"><b>${esc(a.n)}</b>${a.en ? `<span class="exen">${esc(a.en)}</span>` : ''}<span class="xs mut">${esc(EQ[a.eq] || '')} · ${esc(a.p.map(m => MUS[m]).join(', '))}</span></span></button>`).join('') || '<p class="mut">Nema dobre zamjene u bazi.</p>'}
  <div style="height:10px"></div><button class="btn w" id="bzmv">Odradi je kasnije (pomakni na kraj)</button><div style="height:8px"></div><button class="btn w" id="bzall">Sve vježbe za te mišiće</button>`, b => {
    const swap = id => { const n = mkEntry(e.item ? Object.assign({}, e.item, {ex: id}) : null, id); n.open = true; A.entries[i] = n; closeModal(); saveDraft(); toast(exName(e.ex) + ' → ' + exName(id)); render(); };
    b.querySelectorAll('[data-bz]').forEach(x => x.onclick = () => swap(x.dataset.bz));
    b.querySelector('#bzmv').onclick = () => { A.entries.push(A.entries.splice(i, 1)[0]); closeModal(); saveDraft(); toast('Pomaknuto na kraj'); render(); };
    b.querySelector('#bzall').onclick = () => pickExercise(swap, null, e.ex);
  });
}
function alternatives(id) {
  const x = EX[id]; if (!x) return [];
  const inR = new Set(myR().flatMap(r => r.items.map(i => i.ex)));
  return Object.values(EX).filter(e => e.id !== id && e.p[0] === x.p[0] && e.eq !== 'time').sort((a, b) => (inR.has(a.id) - inR.has(b.id)) || (b.p.length === x.p.length) - (a.p.length === x.p.length)).slice(0, 5);
}
function swapModal(id) {
  const alts = alternatives(id);
  modal('Zamijeni: ' + exName(id), `<p class="sm mut">Slične vježbe za ${esc((EX[id].p || []).map(m => MUS[m]).join(', '))}. Zamjena se upisuje u spremljene treninge koje smiješ uređivati, a serije, ponavljanja i odmor ostaju isti.</p>${alts.map(e => `<button class="pick" data-alt="${esc(e.id)}">${e.img ? `<span class="thumb"><img src="img/${esc(e.id)}_1.jpg" alt=""></span>` : '<span class="thumb"></span>'}<span><b>${esc(e.n)}</b><br><span class="xs mut">${esc(EQ[e.eq] || '')}</span></span></button>`).join('') || '<p>Nema sličnih vježbi u bazi.</p>'}<div style="height:8px"></div><button class="btn w" id="altall">Odaberi bilo koju vježbu</button>`, b => {
    const go = async nid => { for (const r of myR()) { if (!canEditR(r) || !r.items.some(i => i.ex === id)) continue; const R = JSON.parse(JSON.stringify(r)); R.items.forEach(i => { if (i.ex === id) i.ex = nid; }); const k = S.routines.findIndex(x => x.id === R.id); S.routines[k] = R; const {id: rid, ...d} = R; await Store.put('routines', rid, d); } closeModal(); toast(exName(id) + ' → ' + exName(nid)); render(); };
    b.querySelectorAll('[data-alt]').forEach(x => x.onclick = () => go(x.dataset.alt));
    b.querySelector('#altall').onclick = () => pickExercise(go, null, id);
  });
}

/* ---------- test day ---------- */
const repsAt = (E, w) => w >= E ? 1 : Math.max(1, Math.floor(30 * (E / w - 1)));
function testDay() {
  Usage.hit('test_day');
  const rows = [];
  const all = myR().flatMap(r => r.items.filter(i => !i.opt));
  const defaults = [...new Set(all.filter(i => i.warm).map(i => i.ex))];
  ['biceps', 'triceps'].forEach(m => { const it = all.find(i => EX[i.ex] && EX[i.ex].p[0] === m && !isTime(i.ex)); if (it && !defaults.includes(it.ex)) defaults.push(it.ex); });
  defaults.forEach(id => rows.push({ex: id, w: '', r: ''}));
  const draw = () => modal('Test dan', `<p class="sm">Upiši rezultat za vježbe koje testiraš. <b>1 ponavljanje</b> znači pravi maksimum (samo s čuvarom). Sigurnija opcija je težina s kojom možeš 3–8 ponavljanja do otkaza: iz toga se procijeni maksimum. Za biceps i triceps radi samo test ponavljanja (8–12 do otkaza), ne pravi maksimum.</p>
  <p class="xs mut">Prije testa se dobro zagrij. Prazna polja se preskaču.</p>
  ${rows.map((r, i) => { const E = e1(fromU(r.ex, num(r.w)), num(r.r)); return `<div class="ed"><div class="row"><b style="flex:1">${esc(exName(r.ex))}</b><button class="btn sm d" data-trm="${i}" aria-label="Ukloni">×</button></div><div class="g" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div><label>Težina (${unitOf(r.ex)})</label><input data-tw="${i}" inputmode="decimal" value="${esc(r.w)}"></div><div><label>Ponavljanja</label><input data-tr="${i}" inputmode="numeric" value="${esc(r.r)}"></div><div><label>Proc. max</label><div class="num" data-te="${i}" style="font-size:22px;padding-top:6px">${E ? fmt(E) + ' kg' : '–'}</div></div></div></div>`; }).join('')}
  <button class="btn w" id="tadd">+ Dodaj vježbu</button>
  <div class="card" style="margin-top:12px"><b>Kalkulator</b><p class="xs mut" style="margin:2px 0 8px">Ako digneš X kg N puta, koliko puta digneš Y kg?</p><div class="g" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px"><input class="in" id="cx" inputmode="decimal" placeholder="X kg" value="50"><input class="in" id="cn" inputmode="numeric" placeholder="N puta" value="10"><input class="in" id="cy" inputmode="decimal" placeholder="Y kg" value="60"></div><p id="cout" style="margin:8px 0 0;font-weight:600"></p></div>
  <button class="btn p w" id="tsave">Spremi test i izračunaj nove težine</button>`, b => {
    const sync = () => { b.querySelectorAll('[data-tw]').forEach(x => rows[+x.dataset.tw].w = x.value); b.querySelectorAll('[data-tr]').forEach(x => rows[+x.dataset.tr].r = x.value); };
    b.querySelectorAll('[data-tw],[data-tr]').forEach(x => x.oninput = () => { sync(); const i = +(x.dataset.tw ?? x.dataset.tr); const E = e1(fromU(rows[i].ex, num(rows[i].w)), num(rows[i].r)); const o = b.querySelector(`[data-te="${i}"]`); if (o) o.textContent = E ? fmt(E) + ' kg' : '–'; });
    b.querySelectorAll('[data-trm]').forEach(x => x.onclick = () => { sync(); rows.splice(+x.dataset.trm, 1); draw(); });
    b.querySelector('#tadd').onclick = () => { sync(); pickExercise(id => { rows.push({ex: id, w: '', r: ''}); draw(); }, draw); };
    const calc = () => { const X = num(b.querySelector('#cx').value), N = num(b.querySelector('#cn').value), Y = num(b.querySelector('#cy').value); const o = b.querySelector('#cout'); if (!X || !N || !Y) { o.textContent = ''; return; } const E = e1(X, N); const rr = 30 * (E / Y - 1); o.textContent = 'Procijenjeni max ' + fmt(E) + ' kg. S ' + fmt(Y) + ' kg otprilike ' + (Y >= E ? '1 ili nijedno' : rr < 1.5 ? '1' : Math.floor(rr) + '–' + Math.ceil(rr)) + ' ponavljanja.'; };
    ['#cx', '#cn', '#cy'].forEach(s => b.querySelector(s).oninput = calc); calc();
    b.querySelector('#tsave').onclick = async () => {
      sync(); const done = rows.filter(r => num(r.w) && num(r.r)); if (!done.length) { toast('Upiši barem jedan rezultat'); return; } for (const r of done) { const er = limErr(r.ex, fromU(r.ex, num(r.w)), num(r.r)); if (er) { toast(exName(r.ex) + ': ' + er); return; } }
      const id = 'w_' + uid(); const entries = done.map(r => { const w = fromU(r.ex, num(r.w)), rr = num(r.r); const b0 = bestOf(r.ex); const s = {w, r: rr, t: 'f'}; if (b0.e1 && e1(w, rr) > b0.e1) s.pr = true; return {ex: r.ex, sets: [s]}; });
      const W = {profile: S.pid, routine: null, name: 'Test dan', test: true, date: dstr(new Date()), start: Date.now(), end: Date.now(), entries};
      S.workouts.push({id, ...W}); await Store.put('workouts', id, W);
      testResult(done.map(r => ({ex: r.ex, E: e1(fromU(r.ex, num(r.w)), num(r.r))})));
    };
  });
  draw();
}
function testResult(res) {
  const rows = []; const items = myR().flatMap(r => r.items.map(i => ({r, i})));
  res.forEach(({ex, E}) => { const it = (items.find(x => x.i.ex === ex) || {}).i || {rmin: 8, rmax: 12}; const step = inc(ex) || 1; const target = Math.floor(E / (1 + (it.rmin + 2) / 30) / step + 1e-6) * step; rows.push({ex, E, it, w: target}); });
  modal('Nove radne težine', `<p class="sm">Radna težina je postavljena tako da u donjem rasponu ponavljanja ostanu otprilike 2 ponavljanja u rezervi. Odatle nastavljaš s dvostrukom progresijom.</p>
  <table class="ptab"><tr><th>Vježba</th><th class="r">Max</th><th class="r">Radna</th></tr>${rows.map(r => `<tr><td>${esc(exName(r.ex))}<br><span class="xs mut">${r.it.rmin}–${r.it.rmax} pon.</span></td><td class="r">${sk(r.E)}</td><td class="r"><b>${wt(r.ex, r.w)}</b></td></tr>`).join('')}</table>
  <div style="height:12px"></div><button class="btn p w" id="tap">Primijeni nove težine</button><div style="height:8px"></div><button class="btn w" id="tno">Zadrži dosadašnje težine</button>`, b => {
    b.querySelector('#tap').onclick = async () => { const p = prof(); p.targets = Object.assign({}, p.targets || {}); rows.forEach(r => { if (r.w > 0) p.targets[r.ex] = {w: r.w, d: Date.now()}; }); await saveProf(p); closeModal(); toast('Nove težine su postavljene za sljedeći trening'); render(); };
    b.querySelector('#tno').onclick = () => { closeModal(); render(); };
  });
}

/* ---------- monthly report ---------- */
function monthStats(y, m) {
  const ws = myW().filter(w => { const d = new Date(w.start); return d.getFullYear() === y && d.getMonth() === m && !w.test; });
  const sets = ws.reduce((a, w) => a + w.entries.reduce((b, e) => b + e.sets.filter(working).length, 0), 0);
  const vol = ws.reduce((a, w) => a + w.entries.reduce((b, e) => b + e.sets.filter(working).reduce((c, s) => c + setKg(e.ex, s, w.start, w.profile) * (s.r || 0), 0), 0), 0);
  const prs = myW().filter(w => { const d = new Date(w.start); return d.getFullYear() === y && d.getMonth() === m; }).reduce((a, w) => a + w.entries.reduce((b, e) => b + e.sets.filter(s => s.pr).length, 0), 0);
  return {ws, n: ws.length, sets, vol, prs};
}
function monthReport() {
  const now = new Date(); const d = new Date(now.getFullYear(), now.getMonth() - S.repMonth, 1);
  const y = d.getFullYear(), m = d.getMonth(); const a = monthStats(y, m); const pd = new Date(y, m - 1, 1); const b = monthStats(pd.getFullYear(), pd.getMonth());
  const delta = (x, y2) => y2 ? `<span class="xs" style="color:${x >= y2 ? 'var(--ok)' : 'var(--bad)'}">${x >= y2 ? '+' : ''}${Math.round((x - y2) / y2 * 100)}%</span>` : '';
  const startT = d.getTime(), endT = new Date(y, m + 1, 1).getTime();
  const gains = []; const ids = new Set(a.ws.flatMap(w => w.entries.map(e => e.ex)));
  ids.forEach(id => { if (isTime(id)) return; let before = 0, during = 0; myW().forEach(w => w.entries.forEach(e => { if (e.ex !== id) return; const v = Math.max(0, ...e.sets.filter(working).map(s => e1s(e.ex, s, w.start, w.profile))); if (w.start < startT) before = Math.max(before, v); else if (w.start < endT) during = Math.max(during, v); })); if (before && during > before) gains.push([id, (during - before) / before * 100]); });
  gains.sort((p, q) => q[1] - p[1]);
  const f = fracSets(a.ws); const topM = Object.keys(f).sort((p, q) => f[q] - f[p]).filter(k => f[k] > 0).slice(0, 3);
  return `<div class="card"><div class="row"><button class="btn sm" id="mprev" aria-label="Prethodni mjesec">‹</button><b style="flex:1;text-align:center">${['Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj', 'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac'][m]} ${y}</b><button class="btn sm" id="mnext" aria-label="Sljedeći mjesec" ${S.repMonth === 0 ? 'disabled' : ''}>›</button></div>
  <div class="stats" style="margin:10px 0 6px"><div class="stat"><b>${a.n}</b><span>treninga ${delta(a.n, b.n)}</span></div><div class="stat"><b>${a.sets}</b><span>serija ${delta(a.sets, b.sets)}</span></div><div class="stat"><b>${a.prs}</b><span>rekorda</span></div></div>
  <p class="sm" style="margin:4px 0">Volumen: <b>${skR(a.vol)}</b> ${delta(a.vol, b.vol)}</p>
  ${gains.length ? `<p class="sm" style="margin:4px 0">Najveći napredak: ${gains.slice(0, 3).map(([id, g]) => `<b>${esc(exName(id))}</b> +${Math.round(g)}%`).join(', ')}</p>` : ''}
  ${topM.length ? `<p class="sm" style="margin:4px 0">Najviše rada: ${topM.map(k => MUS[k] + ' (' + fmt(f[k]) + ')').join(', ')}</p>` : ''}
  ${!a.n ? '<p class="sm mut">U ovom mjesecu nema treninga.</p>' : ''}</div>`;
}
function bindMonth() { const p = document.getElementById('mprev'), n = document.getElementById('mnext'); if (p) p.onclick = () => { S.repMonth++; render(); }; if (n) n.onclick = () => { if (S.repMonth > 0) { S.repMonth--; render(); } }; }

/* ---------- body composition ---------- */
const BM = [['kg', 'Težina', 'kg', 0], ['fatPct', 'Mast', '%', -1], ['fatKg', 'Masna masa', 'kg', -1], ['skeletalKg', 'Skeletni mišići', 'kg', 1], ['muscleKg', 'Mišićna masa', 'kg', 1], ['visceral', 'Visceralna mast', '', -1]];
function myBw() { return S.bw.filter(b => b.profile === S.pid).sort((a, b) => a.t - b.t); }
function bwCard() {
  const l = myBw(); const last = l[l.length - 1]; const met = S.bwMetric || 'kg';
  const ref = k => { const old = l.filter(b => b.t < (last ? last.t : 0) - 25 * 864e5 && b[k] != null).pop() || l.filter(b => b !== last && b[k] != null)[0]; return old; };
  const tiles = last ? BM.filter(([k]) => last[k] != null).map(([k, n, u, dir]) => { const o = ref(k); const d = o ? last[k] - o[k] : null; const good = d == null || dir === 0 ? 'var(--mut)' : (d * dir > 0 ? 'var(--ok)' : d * dir < 0 ? 'var(--bad)' : 'var(--mut)');
    return `<button class="stat" data-bm2="${k}" style="text-align:left;${met === k ? 'outline:2px solid var(--acc)' : ''}"><b>${fmt(last[k])}<small style="font-size:14px;font-weight:600"> ${u}</small></b><span>${n}</span>${d != null && Math.abs(d) >= .05 ? `<span style="display:block;color:${good};font-weight:700">${d > 0 ? '+' : ''}${fmt(d)} ${u}</span>` : ''}</button>`; }).join('') : '';
  const series = l.filter(b => b[met] != null);
  const metN = (BM.find(x => x[0] === met) || BM[0])[1];
  return `<div class="card"><div class="row"><b style="flex:1">Tijelo i vaga</b>${last ? `<span class="xs mut">zadnje: ${fmtD(last.t)}</span>` : ''}</div>
  ${tiles ? `<div class="stats" style="margin-top:10px">${tiles}</div><p class="xs mut" style="margin:-4px 0 8px">Promjena u odnosu na mjerenje od prije otprilike mjesec dana. Tapni vrijednost za graf.</p>` : '<p class="sm mut">Još nema mjerenja.</p>'}
  ${series.length > 1 ? `<b class="sm">${esc(metN)}</b><div class="fig" id="bwc" style="height:160px;margin-top:4px"></div>` : ''}
  <div class="row" style="margin-top:10px"><button class="btn p" id="bwman" style="flex:1">Upiši mjerenje</button></div>
  <p class="xs mut" style="margin:8px 0 0">Kućne vage s mjerenjem masti nisu precizne u apsolutnim brojevima, ali dobro pokazuju trend. Važi se ujutro, natašte, na isti način.</p>
  ${l.length ? `<details style="margin-top:6px"><summary class="sm mut">Sva mjerenja (${l.length})</summary>${l.slice().reverse().map(b => `<div class="swp bww"><button class="swdel" data-bwx="${esc(b.id)}" tabindex="-1">Obriši</button><button class="row swr bwr" data-bwe="${esc(b.id)}" aria-label="Uredi mjerenje"><span style="flex:1;text-align:left">${fmtD(b.t)} ${new Date(b.t).getFullYear()}<br><span class="xs mut">${[b.fatPct != null ? fmt(b.fatPct) + '% masti' : '', b.muscleKg != null ? fmt(b.muscleKg) + ' kg mišića' : ''].filter(Boolean).join(' · ')}</span></span><b>${b.kg != null ? fmt(b.kg) + ' kg' : ''}</b><span class="xs mut" style="margin-left:8px">›</span></button></div>`).join('')}<p class="xs mut" style="margin:6px 0 0">Dodir na mjerenje ga uređuje, povuci ulijevo za brisanje.</p></details>` : ''}</div>`;
}
function bwForm(pre, editId) {
  const v = pre || {};
  const d = new Date(v.t || Date.now()); const dv = dstr(d);
  modal(editId ? 'Uredi mjerenje' : 'Novo mjerenje', `${pre && pre._ai ? '<div class="banner sm">Vrijednosti je pročitao Claude sa slike. Provjeri ih prije spremanja.</div>' : ''}
  <label class="sm mut">Datum</label><input class="in" id="bwdt" type="date" value="${dv}"><div style="height:8px"></div>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${BM.map(([k, n, u]) => `<div><label class="xs mut">${n}${u ? ' (' + u + ')' : ''}</label><input class="in" data-bk="${k}" inputmode="decimal" value="${v[k] != null ? esc(String(v[k]).replace('.', ',')) : ''}"></div>`).join('')}</div>
  <div style="height:12px"></div><button class="btn p w" id="bwsave">Spremi</button>`, b => {
    b.querySelector('#bwsave').onclick = async () => {
      const o = {profile: S.pid}; b.querySelectorAll('[data-bk]').forEach(x => { const n = num(x.value); if (n != null) o[x.dataset.bk] = n; });
      if (o.kg == null) { toast('Upiši barem težinu'); return; }
      if (!(o.kg > 0) || o.kg > 300) { toast('Tjelesna težina mora biti između 0 i 300 kg'); return; }
      const dt = b.querySelector('#bwdt').value; const now = new Date(); const pd = dt ? pdate(dt) : now; pd.setHours(now.getHours(), now.getMinutes()); o.t = dt === dstr(now) ? now.getTime() : pd.getTime();
      const id = editId || 'b_' + uid(); const k = S.bw.findIndex(x => x.id === id); if (k >= 0) S.bw[k] = {id, ...o}; else S.bw.push({id, ...o});
      await Store.put('bodyweight', id, o); closeModal(); toast('Mjerenje spremljeno'); render();
    };
  });
}
async function shrink(file) {
  try { const bmp = await createImageBitmap(file); const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return await new Promise(r => c.toBlob(b => r(b || file), 'image/jpeg', .85)); } catch (e) { return file; }
}
async function readScale(files) {
  let sample = null; try { sample = window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) {}
  const lim = sample ? await sample.limits().catch(() => null) : null;
  if (!sample || !lim || !lim.images) { toast('Čitanje slike ovdje nije dostupno. Upiši vrijednosti ručno.'); bwForm(null); return; }
  const list = [...files].slice(0, lim.images.maxCount || 3);
  modal('Čitam sliku…', '<p class="mut">Claude čita vrijednosti s vage. Obično traje 10–30 sekundi.</p>');
  try {
    const imgs = []; for (const f of list) imgs.push(await shrink(f));
    const keys = BM.map(([k, n, u]) => `"${k}": ${n}${u ? ' u ' + u : ''}`).join('\n');
    const r = await sample.json(`Na slikama su screenshotovi izvještaja pametne vage (npr. Xiaomi Mi Fitness, "Weight report"), možda na engleskom. Pročitaj vrijednosti i vrati SAMO jedan JSON objekt s ovim ključevima (broj ili null ako vrijednost ne postoji na slikama):\n${keys}\n"date": datum mjerenja kao "YYYY-MM-DD" ako se vidi, inače null.\nMapiranje: Weight → kg, Body fat percentage → fatPct, Fat mass → fatKg, Skeletal muscle mass → skeletalKg, Muscle mass → muscleKg, Visceral fat rating → visceral. Sve ostale vrijednosti zanemari. Ne izmišljaj vrijednosti i ne računaj ih. Primjer: {"kg":84.1,"fatPct":22.9,"visceral":10,"date":null}`, {images: imgs, modelTier: 'default', cache: false});
    if (!r || typeof r !== 'object') throw {code: 'invalid_json'};
    const pre = {_ai: true}; BM.forEach(([k]) => { const n = num(r[k]); if (n != null) pre[k] = n; });
    if (typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) pre.t = pdate(r.date).getTime();
    if (pre.kg == null) toast('Nisam našao težinu na slici. Upiši je ručno.');
    bwForm(pre);
  } catch (e) {
    closeModal();
    toast(e && e.code === 'not_granted' ? 'Čitanje slike nije odobreno' : e && e.code === 'rate_limited' ? 'Previše zahtjeva, probaj za minutu' : e && e.code === 'image_rejected' ? 'Ta slika ne može se pročitati' : 'Čitanje nije uspjelo. Probaj ponovno ili upiši ručno.');
  }
}
function bindBw() {
  const g = id => document.getElementById(id); if (!g('bwman')) return;
  g('bwman').onclick = () => bwForm(null);
  document.querySelectorAll('[data-bm2]').forEach(b => b.onclick = () => { S.bwMetric = b.dataset.bm2; render(); });
  document.querySelectorAll('[data-bwx]').forEach(b => b.onclick = async () => { const id0 = b.dataset.bwx, o = S.bw.find(x => x.id === id0); S.bw = S.bw.filter(x => x.id !== id0); await Store.del('bodyweight', id0); render(); if (o) undoToast('Mjerenje obrisano', async () => { const {id, ...d} = o; S.bw.push(o); await Store.put('bodyweight', id, d); render(); }); });
  swipeRows();
  document.querySelectorAll('[data-bwe]').forEach(b => b.onclick = () => { if (swGuard(b)) return; const x = S.bw.find(y => y.id === b.dataset.bwe); if (x) bwForm(x, x.id); });
  const c = g('bwc'); const met = S.bwMetric || 'kg'; if (c) lineChart(c, myBw().filter(b => b[met] != null).map(b => ({t: b.t, v: b[met]})), 'var(--acc)');
}

function lineChart(c, pts, col) {
  const draw = () => { const W = c.clientWidth, H = c.clientHeight, P = {l: 34, r: 8, t: 10, b: 22}; let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v)); if (hi - lo < 2) { hi += 1; lo -= 1; }
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1; const X = t => P.l + (t1 === t0 ? 0 : (t - t0) / (t1 - t0)) * (W - P.l - P.r), Y = v => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
    c.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${[lo, (lo + hi) / 2, hi].map(v => `<text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mut)">${fmt(Math.round(v * 10) / 10)}</text><line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/>`).join('')}<polyline fill="none" stroke="${col}" stroke-width="2.5" points="${pts.map(p => X(p.t).toFixed(1) + ',' + Y(p.v).toFixed(1)).join(' ')}"/>${pts.map(p => `<circle cx="${X(p.t).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="3" fill="${col}"/>`).join('')}<text x="${P.l}" y="${H - 4}" font-size="11" fill="var(--mut)">${fmtD(t0)}</text><text x="${W - P.r}" y="${H - 4}" font-size="11" text-anchor="end" fill="var(--mut)">${fmtD(t1)}</text></svg>`; };
  const ro = new ResizeObserver(draw); ro.observe(c);
}

/* ---------- Napredak modes ---------- */
function progSeg(on) { const h = S.pid && Food.on(); return `<div class="seg seg4">${[['mine', 'Snaga'], (prof().cardioGoal ?? 150) ? ['cardio', 'Kardio'] : null, h ? ['hist', 'Povijest'] : null, ['cmp', 'Usporedba']].filter(Boolean).map(([k, l]) => `<button data-pm="${k}" class="${on === k ? 'on' : ''}">${l}</button>`).join('')}</div>`; }
function bindPm() { document.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { const k = b.dataset.pm; if (k === 'hist') { if (S.tab !== 'hist') setTab('hist'); return; } S.progMode = k; if (S.tab !== 'prog') setTab('prog'); else render(); }); }
function compareCard() {
  const ps = S.profiles.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  if (ps.length < 2) return '<div class="empty">Dodaj drugi profil (npr. kuma) preko gumba s imenom gore desno, pa ćete se ovdje moći uspoređivati.</div>';
  const now = new Date(); const ms = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const W = pid => S.workouts.filter(w => w.profile === pid);
  const best = (pid, id) => { let b = 0; W(pid).forEach(w => w.entries.forEach(e => { if (e.ex === id) e.sets.filter(working).forEach(s => b = Math.max(b, e1(s.w, s.r))); })); return b; };
  const ids = [...new Set(S.workouts.flatMap(w => w.entries.map(e => e.ex)))].filter(id => !isTime(id) && ps.filter(p => best(p.id, id) > 0).length >= 2);
  const head = `<tr><th>Vježba</th>${ps.map(p => `<th class="r"><span class="dot" style="display:inline-block;background:${esc(p.color)};margin-right:4px"></span>${esc(p.name)}</th>`).join('')}</tr>`;
  const mrow = (lab, fn) => `<tr><td>${lab}</td>${ps.map(p => `<td class="r"><b>${fn(p.id)}</b></td>`).join('')}</tr>`;
  const monthW = pid => W(pid).filter(w => w.start >= ms && !w.test);
  return `<div class="card"><b>Ovaj mjesec</b><table class="ptab" style="margin-top:6px">${head.replace('Vježba', '')}${mrow('Treninga', pid => monthW(pid).length)}${mrow('Radnih serija', pid => monthW(pid).reduce((a, w) => a + w.entries.reduce((b, e) => b + e.sets.filter(working).length, 0), 0))}${mrow('Volumen (kg)', pid => fmt(Math.round(monthW(pid).reduce((a, w) => a + w.entries.reduce((b, e) => b + e.sets.filter(working).reduce((c, s) => c + s.w * s.r, 0), 0), 0))))}${mrow('Rekorda', pid => W(pid).filter(w => w.start >= ms).reduce((a, w) => a + w.entries.reduce((b, e) => b + e.sets.filter(s => s.pr).length, 0), 0))}</table></div>
  <div class="card"><b data-tip="Procijenjeni max (1RM): koliko bi otprilike digao za jedno ponavljanje, izračunato iz tvojih serija. Ne moraš ga nikad dizati.">Procijenjeni max (kg)</b>${ids.length ? `<table class="ptab" style="margin-top:6px">${head}${ids.map(id => { const v = ps.map(p => best(p.id, id)); const mx = Math.max(...v); return `<tr><td>${esc(exName(id))}</td>${v.map(x => `<td class="r" style="${x === mx && x > 0 ? 'color:var(--acct);font-weight:700' : ''}">${x ? fmt(x) : '–'}</td>`).join('')}</tr>`; }).join('')}</table>` : '<p class="sm mut">Pojavit će se kad oboje odradite istu vježbu.</p>'}</div>`;
}
function aiCard() {
  return `<div class="card"><b>Pitaj Claudea</b><p class="sm mut" style="margin:4px 0 8px">Claude dobije tvoje spremljene i odrađene treninge iz zadnjih 8 tjedana i odgovori na pitanje. Podaci se šalju samo kad tapneš gumb.</p>
  <div class="mchips" id="aiq">${['Analiziraj moj napredak i predloži promjene', 'Koje vježbe da zamijenim i čime?', 'Koji mišić mi zaostaje?', 'Trebam li deload?'].map(q => `<button data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
  <textarea class="in" id="aiin" rows="3" maxlength="500" placeholder="Ili napiši svoje pitanje"></textarea><div style="height:8px"></div><button class="btn p w" id="aigo">Pitaj</button>
  <div id="aiout" style="white-space:pre-wrap;margin-top:12px;line-height:1.5"></div></div>`;
}
function aiData() {
  const p = prof(); const since = Date.now() - 56 * 864e5;
  const ws = myW().filter(w => w.start >= since).slice().reverse();
  const lines = ws.map(w => `${w.date} ${w.name}${w.test ? ' [TEST]' : ''}: ` + w.entries.map(e => `${exName(e.ex)} ${e.sets.filter(working).map(s => isTime(e.ex) ? s.r + 's' : (s.w ? s.w + 'x' : '') + s.r + (s.t === 'f' ? '(F)' : '')).join(',')}`).join('; '));
  const rout = myR().map(r => `${r.name}: ` + r.items.map(i => `${exName(i.ex)} ${i.sets}${i.max ? '-' + i.max : ''}x${i.rmin}-${i.rmax}${i.g ? ' superset ' + i.g : ''}${i.opt ? ' (neobavezno)' : ''}`).join('; ')).join('\n');
  const f = fracSets(myW().filter(w => w.start >= Date.now() - 28 * 864e5 && !w.test)); const vol = Object.keys(MUS).map(k => `${MUS[k]} ${fmt(f[k] / 4)}`).join(', ');
  const bw = myBw(); const st = stalls().map(exName).join(', '); const lb = bw[bw.length - 1];
  return `Profil: ${p.name}\nCilj: mišićna masa gornjeg dijela tijela, noge u održavanju. Trenira 3 dana tjedno s partnerom.\n\nRUTINE:\n${rout}\n\nPROSJEČNO SERIJA TJEDNO PO MIŠIĆU (zadnja 4 tjedna, pomoćni mišić = pola serije):\n${vol}\n\nZAPELE VJEŽBE: ${st || 'nema'}\nDELOAD: ${inDeload() ? 'u tijeku' : 'tjedana bez deloada ' + weeksSinceDeload()}\nTJELESNA TEŽINA: ${bw.length ? bw.slice(-4).map(b => b.kg).join(' → ') + ' kg' : 'nije upisana'}\nZADNJE MJERENJE VAGE: ${lb ? BM.filter(([k]) => lb[k] != null).map(([k, n, u]) => n + ' ' + lb[k] + (u ? ' ' + u : '')).join(', ') : 'nema'}\n\nTRENINZI (zadnjih 8 tjedana, kg x ponavljanja, F = do otkaza):\n${lines.join('\n') || 'nema treninga'}`;
}
let aiBusy = false;
function bindAi() {
  const out = document.getElementById('aiout'), inp = document.getElementById('aiin');
  document.querySelectorAll('#aiq [data-q]').forEach(b => b.onclick = () => { inp.value = b.dataset.q; });
  document.getElementById('aigo').onclick = async () => {
    if (aiBusy) return; const q = inp.value.trim() || 'Analiziraj moj napredak i predloži promjene';
    let sample = null; try { sample = window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) {}
    if (!sample) { out.textContent = 'Pitanje Claudeu ovdje trenutno nije dostupno. Otvori aplikaciju u Claudeu dok si prijavljen.'; return; }
    aiBusy = true; out.textContent = 'Claude razmišlja…';
    const prompt = `Ti si iskusan trener snage i hipertrofije. Odgovaraš na hrvatskom, kratko i konkretno (najviše 250 riječi), bez markdown oznaka (bez zvjezdica i ljestvi), u kratkim odlomcima ili crticama. Oslanjaj se na prihvaćene smjernice: 10–20 teških serija tjedno po mišiću, oko 11 serija po mišiću po treningu kao gornja razumna granica, 1–2 ponavljanja do otkaza na velikim vježbama, dvostruka progresija, deload svakih 6–8 tjedana. Navedi konkretne vježbe i brojeve iz podataka. Ako podataka nema dovoljno, reci što treba pratiti.\n\nPITANJE: ${q}\n\nPODACI:\n${aiData()}`;
    try { const r = await sample(prompt, {modelTier: 'default', onText: ({text}) => { out.textContent = text; }}); out.textContent = r.text + (r.truncated ? '\n…' : ''); }
    catch (e) { out.textContent = e && e.code === 'rate_limited' ? 'Previše pitanja zaredom. Pokušaj za minutu.' : e && e.code === 'not_granted' ? 'Pitanje Claudeu nije odobreno.' : 'Nešto nije uspjelo. Pokušaj ponovno.'; }
    aiBusy = false;
  };
}

/* ---------- backfill ---------- */
function backfillModal(preId) {
  Usage.hit('backfill');
  if (S.active) { toast('Prvo završi trening u tijeku'); return; }
  const rs = myR(); const now = new Date(); const t0 = pad(Math.max(0, now.getHours() - 1)) + ':00';
  modal('Upiši odrađen trening', `<p class="sm mut">Za trening koji si odradio bez aplikacije. Odaberi trening, datum i vrijeme, pa upiši težine i ponavljanja.</p>
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px"><div><label class="xs mut">Datum</label><input class="in" id="bfd" type="date" value="${dstr(now)}"></div><div><label class="xs mut">Početak</label><input class="in" id="bft" type="time" value="${t0}"></div><div><label class="xs mut">Trajanje (min)</label><input class="in" id="bfm" inputmode="numeric" value="60"></div></div>
  <h2>Trening</h2>${preId && rs.find(r => r.id === preId) ? (() => { const r = rs.find(x => x.id === preId); return `<div class="menu"><button data-bfr="${esc(r.id)}">Upiši: ${esc(r.name)}<span class="xs mut" style="display:block;font-weight:400">${esc(r.sub || '')}</span></button></div><button class="btn sm w" id="bfother" style="margin-top:8px">Odaberi drugi trening</button>`; })() : ''}${preId ? '' : (() => { const btn = r => `<button data-bfr="${esc(r.id)}">${esc(r.name)}<span class="xs mut" style="display:block;font-weight:400">${esc(r.sub || '')}</span></button>`;
    const pf = prof().planFolder || '', mine = rs.filter(r => Cloud.isMine('routines', r.id, r) && !r.until), part = rs.filter(r => !Cloud.isMine('routines', r.id, r) && !r.priv && !r.until && !ownFolder(r).startsWith(READY_P));
    const ord = L => L.slice().sort((a, c) => (a.order || 0) - (c.order || 0)); const grp = L => { const g = {}; L.forEach(r => { const f = ownFolder(r); (g[f] = g[f] || []).push(r); }); return g; };
    const own = grp(mine.filter(r => !ownFolder(r).startsWith(READY_P))), ready = grp(mine.filter(r => ownFolder(r).startsWith(READY_P)));
    const ok = Object.keys(own).sort((a, c) => (a === pf ? -1 : c === pf ? 1 : a.localeCompare(c, 'hr')));
    return ok.map(k => `<div class="sec" style="margin:10px 0 4px">${esc(k)}${k === pf ? ' · tjedni plan' : ''}</div><div class="menu">${ord(own[k]).map(btn).join('')}</div>`).join('')
      + (part.length ? `<div class="sec" style="margin:10px 0 4px">${esc((partnerProf() || {}).name || 'Partner')}</div><div class="menu">${ord(part).map(btn).join('')}</div>` : '')
      + `<div class="menu" style="margin-top:10px"><button data-bfr="">Bez spremljenog treninga (dodajem vježbe sam)</button></div>`
      + (Object.keys(ready).length ? `<details class="bmore"><summary>Gotovi planovi</summary>${Object.keys(ready).sort((a, c) => readyOrd(a) - readyOrd(c)).map(k => `<div class="sec" style="margin:8px 0 4px">${esc(k.slice(READY_P.length))}</div><div class="menu">${ord(ready[k]).map(btn).join('')}</div>`).join('')}</details>` : ''); })()}`, b => {
    const bo = b.querySelector('#bfother'); if (bo) bo.onclick = () => backfillModal();
    b.querySelectorAll('[data-bfr]').forEach(x => x.onclick = () => {
      const d = b.querySelector('#bfd').value, t = b.querySelector('#bft').value || '18:00', m = Math.max(5, parseInt(b.querySelector('#bfm').value) || 60);
      const st = pdate(d || dstr(now)); const [hh, mm] = t.split(':').map(Number); st.setHours(hh || 0, mm || 0, 0, 0);
      if (st.getTime() > Date.now()) { toast('Datum i vrijeme ne mogu biti u budućnosti'); return; }
      const r = S.routines.find(y => y.id === x.dataset.bfr);
      closeModal();
      S.active = {id: 'w_' + uid(), profile: S.pid, routine: r ? r.id : null, name: r ? r.name : 'Trening', start: st.getTime(), end: st.getTime() + m * 60000, open: true, editing: true, backfill: true, entries: []};
      S.active.entries = r ? r.items.filter(it => !it.opt).map(it => mkEntry(it, null, null)) : [];
      render(); window.scrollTo(0, 0);
    });
  });
}

/* ---------- značke 2.0 (#46): medalje sa stupnjevima, sramotne, skrivene, tajna značka mjeseca ---------- */
const B_TIER = ['Bronca', 'Srebro', 'Zlato', 'Dijamant'];
const B_COL = [['#f0b783', '#b06b34'], ['#eef2f6', '#8e9aa6'], ['#ffe08a', '#cf960f'], ['#c8f6ff', '#2fa8cc']], B_ONE = ['#8fe9e0', '#1f9e93'], B_SHAME = ['#b3a35a', '#6d5f2a'];
const B_ICO = {
  dumb: '<path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12"/>', flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 3 2 0-2-1-4 0-6z"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>', shoe: '<path d="M3 16h16a2 2 0 0 0 2-2l-5-2-3-5H8v4l-5 1z"/><path d="M3 19h18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', moon: '<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4"/>', kb: '<path d="M9 8a3 3 0 1 1 6 0"/><path d="M7 9h10l2 10H5z"/>',
  bar: '<path d="M3 12h18M7 7v10M17 7v10M5 9v6M19 9v6"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
  pillow: '<path d="M4 9c3-2 13-2 16 0v6c-3 2-13 2-16 0z"/><path d="M9 12h3l-3 3h3"/>', scale: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 10a4 4 0 0 1 8 0M12 10l2-2"/>',
  leg: '<path d="M10 3h5v8l1 9h-7l2-6-1-5z"/><path d="M9 20h8"/>', mix: '<path d="M4 7h4l8 10h4M4 17h4l2-2.5M14 9.5L16 7h4M18 5l2 2-2 2M18 15l2 2-2 2"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 5.5-7 10-7 10z"/>', bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z"/>', users: '<circle cx="9" cy="9" r="3"/><path d="M3 19c0-3 3-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c3 0 5 2 5 5"/>',
  crown: '<path d="M4 17l2-9 4 4 2-6 2 6 4-4 2 9z"/><path d="M4 20h16"/>', mega: '<path d="M4 10v4h3l7 4V6l-7 4z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
  up: '<path d="M12 20V6M6 12l6-6 6 6M6 21h12"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  potato: '<path d="M6 9c1-4 9-6 12-2 3 4 1 10-4 11-6 1-10-4-8-9z" fill="#c9a86a"/><circle cx="10" cy="11" r="1" fill="#2a1f1d"/><circle cx="14.5" cy="10.5" r="1" fill="#2a1f1d"/><path d="M10 15c1.5-1 3-1 4.5 0"/><circle cx="16" cy="15" r=".6" fill="#2a1f1d"/><circle cx="8" cy="14" r=".6" fill="#2a1f1d"/>',
  chick: '<path d="M12 4v9l-3 7M12 13l3 7"/><circle cx="12" cy="13" r="1.6"/><path d="M8 20h2M14 20h2"/>', ghost: '<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-2-2 2-2-2-2 2-2-2z"/><circle cx="10" cy="10" r=".8"/><circle cx="14" cy="10" r=".8"/>',
  quest: '<path d="M8 8a4 4 0 1 1 6 3.5c-1.4.8-2 1.5-2 3M12 19v.5"/>', tree: '<path d="M12 3l6 8h-3l4 6H5l4-6H6z"/><path d="M12 17v4"/>',
  fire: '<path d="M12 12V4M12 12l6-6M12 12h8M12 12l6 6M12 12v8M12 12l-6 6M12 12H4M12 12L6 6"/>', cat: '<path d="M5 20v-8L4 5l4 3h8l4-3-1 7v8z"/><circle cx="9.5" cy="13" r=".8"/><circle cx="14.5" cy="13" r=".8"/>',
  ten: '<text x="12" y="15.5" text-anchor="middle" font-size="8.5" font-weight="900" fill="#fff" stroke="none" font-family="Nunito, system-ui, sans-serif">10×10</text>',
  gift: '<rect x="4" y="10" width="16" height="10"/><path d="M3 7h18v3H3zM12 7v13M12 7c-2-4-6-3-4 0M12 7c2-4 6-3 4 0"/>', lock: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
/* [id, naziv, kategorija, ikona, ključ statistike, pragovi, opis(prag), dodatno] */
const BDEF = [
  ['w1', 'Prvi korak', 'Redovitost', 'shoe', 'n', [1], () => 'Prvi spremljeni trening'],
  ['tr', 'Treninzi', 'Redovitost', 'dumb', 'n', [10, 50, 100, 250], t => t + ' treninga'],
  ['niz', 'Niz', 'Redovitost', 'flame', 'streak', [4, 12, 26, 52], t => t + ' tjedana zaredom ispunjen tjedni cilj'],
  ['tj', 'Pun tjedan', 'Redovitost', 'cal', 'wkMax', [3, 4, 5, 6], t => t + ' treninga u istom tjednu'],
  ['vik', 'Vikend ratnik', 'Redovitost', 'sun', 'weekend', [5, 20, 50, 100], t => t + ' treninga vikendom'],
  ['pr', 'Lovac na rekorde', 'Snaga', 'trophy', 'prs', [1, 10, 50, 150], t => t === 1 ? 'Prvi osobni rekord' : t + ' osobnih rekorda'],
  ['ton', 'Tone', 'Snaga', 'kb', 'vol', [10, 100, 500, 1000], t => t + ' tona ukupno dignuto'],
  ['bwb', 'Svoja težina na benchu', 'Snaga', 'bar', 'benchP', [100], () => 'Radna serija na benchu s tvojom tjelesnom težinom (žene 60 %)', {bw: 1}],
  ['sq15', 'Čučanj 1,5×', 'Snaga', 'bar', 'sqP', [100], () => 'Radna serija čučnja s 1,5× tvoje težine (žene 1×)', {bw: 1}],
  ['dl2', 'Mrtvo dizanje 2×', 'Snaga', 'bar', 'dlP', [100], () => 'Radna serija mrtvog dizanja s 2× tvoje težine (žene 1,25×)', {bw: 1}],
  ['k100', 'Klub 100', 'Snaga', 'crown', 'bench', [100], () => '100 kg na benchu. Čisto za hvalisanje.'],
  ['rano', 'Ranoranilac', 'Navike', 'sun', 'early', [1, 5, 20, 50], t => t + (t === 1 ? ' trening' : ' treninga') + ' započet prije 7 h'],
  ['noc', 'Noćna ptica', 'Navike', 'moon', 'late', [1, 5, 20, 50], t => t + (t === 1 ? ' trening' : ' treninga') + ' započet od 21 h'],
  ['brzo', 'Kratko i jako', 'Navike', 'clock', 'quick', [3, 10, 25, 50], t => t + ' treninga do 35 min s barem 10 radnih serija'],
  ['test', 'Izmjeren', 'Navike', 'target', 'tests', [1], () => 'Odrađen test dan'],
  ['del', 'Pametan odmor', 'Navike', 'pillow', 'del', [1], () => 'Odrađen lakši tjedan'],
  ['vaga', 'Na vagi', 'Navike', 'scale', 'bw', [5, 20, 50, 100], t => t + ' mjerenja tijela'],
  ['noge', 'Ne preskačem noge', 'Raznolikost', 'leg', 'legs', [10, 40, 100, 200], t => t + ' treninga s nogama'],
  ['var', 'Svestrani', 'Raznolikost', 'mix', 'variety', [15, 30, 50, 80], t => t + ' različitih vježbi'],
  ['kar', 'Kardio', 'Raznolikost', 'heart', 'cardio', [300, 1500, 5000, 15000], t => t + ' minuta kardija'],
  ['wod', 'Cross', 'Raznolikost', 'bolt', 'wods', [1, 10, 30, 75], t => t === 1 ? 'Prvi WOD' : t + ' WOD-ova'],
  ['izz', 'Izazovi', 'Raznolikost', 'star', 'chDays', [5, 30, 100, 250], t => t + ' dana dnevnog izazova'],
  ['duo', 'Dvojac', 'Društveno', 'users', 'duo', [5, 20, 50, 100], t => t + ' zajedničkih treninga'],
  ['twin', 'Pobjednik tjedna', 'Društveno', 'crown', 'teamWins', [1, 5, 15, 40], t => t + (t === 1 ? ' pobjeda' : ' pobjeda') + ' u tjednom poretku tima'],
  ['reg', 'Regruter', 'Društveno', 'mega', 'recruits', [1, 3, 5, 10], t => 'Doveo ' + t + (t === 1 ? ' prijatelja' : ' prijatelja') + ' u Spotter ili tim'],
  ['lvl', 'Razina', 'Napredak', 'star', 'lvl', [10, 25, 65, 100], t => 'Razina ' + t],
  ['povr', 'Povratnik', 'Napredak', 'up', 'comeback', [1], () => 'Vratio se nakon 10+ dana pauze i odradio pun tjedan (3 treninga)'],
  ['krumpir', 'Kauč-krumpir', 'Sramotne', 'potato', 'gap', [10], () => '10 dana zaredom bez treninga (godišnji odmor se ne računa)', {shame: 'Iskupljenje: vrati se i odradi pun tjedan.'}],
  ['nonoge', 'Preskočio noge', 'Sramotne', 'chick', 'legSkip', [4], () => '4 tjedna zaredom trening bez ijedne vježbe za noge', {shame: 'Iskupljenje: 4 treninga nogu.'}],
  ['duh', 'Duh', 'Sramotne', 'ghost', 'disc', [3], () => '3 puta započet pa odbačen trening', {shame: 'Iskupljenje: 10 odrađenih treninga.'}],
  ['zab', 'Zaboravko', 'Sramotne', 'quest', 'auto', [3], () => '3 puta zaboravio završiti trening', {shame: 'Iskupljenje: 10 odrađenih treninga.'}],
  ['ponoc', 'Ponoćni dizač', 'Skrivene', 'moon', 'midnight', [1], () => 'Trening koji je prešao ponoć', {hint: 'Kad sat otkuca…'}],
  ['bozic', 'Božićni dizač', 'Skrivene', 'tree', 'xmas', [1], () => 'Trening na Božić', {hint: 'Jedan dan u godini kad su svi za stolom.'}],
  ['novag', 'Novogodišnja odluka', 'Skrivene', 'fire', 'ny', [1], () => 'Trening 1. siječnja', {hint: 'Dok drugi spavaju nakon slavlja…'}],
  ['p13', 'Petak 13.', 'Skrivene', 'cat', 'f13', [1], () => 'Trening u petak 13.', {hint: 'Praznovjerni ne bi došli.'}],
  ['gvt', 'Njemački recept', 'Skrivene', 'ten', 'gvt', [1], () => '10 serija po 10 ponavljanja iste vježbe u jednom treningu', {hint: 'Deset puta deset.'}]
];
const B_CATS = ['Redovitost', 'Snaga', 'Navike', 'Raznolikost', 'Društveno', 'Napredak', 'Sramotne', 'Skrivene'];
const BMAP = Object.fromEntries(BDEF.map(d => [d[0], d]));
/* tajna značka mjeseca: uvjet se izvlači iz zbirke prema mjesecu, isti za sve */
const B_SECRET = [
  ['Dvostruki dan', 'Dva treninga u istom danu', ws => { const c = {}; return ws.some(w => (c[wDate(w)] = (c[wDate(w)] || 0) + 1) >= 2); }],
  ['Rekordna trojka', '3 rekorda u jednom treningu', ws => ws.some(w => (w.entries || []).reduce((a, e) => a + (e.sets || []).filter(s => s.pr).length, 0) >= 3)],
  ['Sat i sekunda', 'Trening koji traje 59 do 61 minutu', ws => ws.some(w => w.end && Math.abs((w.end - w.start) / 60000 - 60) <= 1)],
  ['Brzi prsti', 'Trening kraći od 30 minuta s barem 12 radnih serija', ws => ws.some(w => w.end && w.end - w.start < 30 * 60000 && wSets(w) >= 12)],
  ['Točna stotka', 'Točno 100 ponavljanja u jednom treningu', ws => ws.some(w => (w.entries || []).reduce((a, e) => a + (e.sets || []).filter(working).reduce((b, s) => b + (s.r || 0), 0), 0) === 100)],
  ['Pun krug', 'Jedan trening za prsa, leđa, ramena, ruke, noge i core', ws => ws.some(w => { const f = fracSets([w]); return GROUPS.every(([, ks]) => ks.some(k => f[k] > 0)); })],
  ['Okrugla stotka', 'Radna serija s točno 100 kg', ws => ws.some(w => (w.entries || []).some(e => (e.sets || []).some(s => working(s) && s.w === 100)))],
  ['Ista minuta', 'Dva treninga započeta u istu minutu (sat i minuta)', ws => { const c = new Set(); return ws.some(w => { const d = new Date(w.start), k = d.getHours() * 60 + d.getMinutes(); if (c.has(k)) return true; c.add(k); return false; }); }],
  ['Desetka vježbi', '10 različitih vježbi u jednom treningu', ws => ws.some(w => new Set((w.entries || []).filter(e => (e.sets || []).some(working)).map(e => e.ex)).size >= 10)],
  ['Petica', '5 treninga u 7 dana', ws => { const t = ws.map(w => w.start).sort((a, b) => a - b); return t.some((x, i) => i + 4 < t.length && t[i + 4] - x < 7 * 864e5); }],
  ['Zrcalo', 'Dva treninga zaredom s istim brojem radnih serija', ws => { const n = ws.slice().sort((a, b) => a.start - b.start).map(wSets); return n.some((x, i) => i && x > 0 && x === n[i - 1]); }]
];
const wDate = w => w.date || dstr(new Date(w.start));
const wSets = w => (w.entries || []).reduce((a, e) => a + (e.sets || []).filter(working).length, 0);
function bSecret(ym) { let h = 7; for (const c of ym) h = (h * 31 + c.charCodeAt(0)) % 100003; return B_SECRET[h % B_SECRET.length]; }
const bYm = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
const bYmName = ym => MONN[+ym.slice(5) - 1].toLowerCase() + ' ' + ym.slice(0, 4);
function bStats(pid) {
  const all = myW(pid), p = prof(pid) || {}, real = all.filter(w => !w.test && !w.challenge);
  const byWeek = {}; real.forEach(w => { const k = weekStart(new Date(w.start)).getTime(); byWeek[k] = (byWeek[k] || 0) + 1; });
  const maxW = id => Math.max(0, ...real.flatMap(w => (w.entries || []).filter(e => e.ex === id).flatMap(e => (e.sets || []).filter(working).map(s => s.w || 0))));
  const hr = w => new Date(w.start).getHours(), dow = w => new Date(w.start).getDay();
  const LEG = ['quads', 'hamstrings', 'glutes', 'calves'], hasLegs = w => (w.entries || []).some(e => EX[e.ex] && EX[e.ex].p.some(m => LEG.includes(m)) && (e.sets || []).some(working));
  const st = {n: real.length, streak: weekStreak(pid), wkMax: Math.max(0, ...Object.values(byWeek)), weekend: real.filter(w => dow(w) === 0 || dow(w) === 6).length,
    prs: all.reduce((a, w) => a + (w.entries || []).reduce((b, e) => b + (e.sets || []).filter(s => s.pr).length, 0), 0),
    vol: real.reduce((a, w) => a + (w.entries || []).reduce((b, e) => b + (e.sets || []).filter(working).reduce((c, s) => c + (s.w || 0) * (s.r || 0), 0), 0), 0) / 1000,
    bench: maxW('bench_bb'), early: real.filter(w => hr(w) < 7).length, late: real.filter(w => hr(w) >= 21).length,
    quick: real.filter(w => w.end && w.end - w.start <= 35 * 60000 && wSets(w) >= 10).length, tests: all.filter(w => w.test).length, del: p.deloadEnd || all.some(w => w.deload) ? 1 : 0,
    bw: (S.bw || []).filter(b => b.profile === pid).length, legs: real.filter(hasLegs).length,
    variety: new Set(real.flatMap(w => (w.entries || []).filter(e => !isCardio(e.ex) && (e.sets || []).some(working)).map(e => e.ex))).size,
    cardio: Math.round(all.reduce((a, w) => a + (w.entries || []).reduce((b, e) => b + (e.cardio ? num(e.cardio.min) || 0 : 0), 0), 0)),
    wods: all.filter(w => w.wod).length, chDays: new Set(all.filter(w => w.challenge).map(wDate)).size, duo: real.filter(w => w.partnerWith).length,
    lvl: lvlFrom(Object.values(xpTotals(all)).reduce((a, b) => a + b, 0) / 5), disc: p.discN || 0, auto: all.filter(w => w.auto).length,
    midnight: real.filter(w => w.end && new Date(w.end).getDate() !== new Date(w.start).getDate()).length, xmas: real.filter(w => wDate(w).slice(5) === '12-25').length,
    ny: real.filter(w => wDate(w).slice(5) === '01-01').length, f13: real.filter(w => wDate(w).slice(8) === '13' && dow(w) === 5).length,
    gvt: real.filter(w => (w.entries || []).some(e => (e.sets || []).filter(s => working(s) && (s.r || 0) >= 10).length >= 10)).length, teamWins: 0, recruits: 0};
  /* snaga prema tjelesnoj težini */
  const bw = lastBw(pid), f = (pid === S.pid ? (S.basics || {}).sex : null) === 'f';
  const pct = (id, rm, rf) => bw ? Math.min(100, Math.floor(maxW(id) / (bw * (f ? rf : rm)) * 100)) : 0;
  st.benchP = pct('bench_bb', 1, .6); st.sqP = pct('squat', 1.5, 1); st.dlP = pct('deadlift', 2, 1.25); st.noBw = !bw;
  /* pauze (bez dana godišnjeg), povratak i preskakanje nogu */
  const days = [...new Set(real.map(wDate))].sort(), gapDays = (a, b) => { let n = 0; const d = pdate(a); d.setDate(d.getDate() + 1); while (dstr(d) < b) { if (!onVac(d, pid)) n++; d.setDate(d.getDate() + 1); } return n; };
  let gap = 0, lastGapEnd = null; for (let i = 1; i < days.length; i++) { const g = gapDays(days[i - 1], days[i]); if (g >= 10) lastGapEnd = days[i]; gap = Math.max(gap, g); }
  if (days.length) { const g = gapDays(days[days.length - 1], dstr(new Date(Date.now() + 864e5))); if (g >= 10) lastGapEnd = '9999'; gap = Math.max(gap, g); }
  st.gap = gap; st.comeback = 0; st.krumpirOk = false;
  if (lastGapEnd && lastGapEnd !== '9999') { const wk = {}; real.filter(w => wDate(w) >= lastGapEnd).forEach(w => { const k = weekStart(new Date(w.start)).getTime(); wk[k] = (wk[k] || 0) + 1; }); if (Object.values(wk).some(x => x >= 3)) { st.comeback = 1; st.krumpirOk = true; } }
  const wkL = {}; real.filter(w => !(w.entries || []).every(e => isCardio(e.ex))).forEach(w => { const k = weekStart(new Date(w.start)).getTime(); wkL[k] = wkL[k] || hasLegs(w); });
  let run = 0, skip = 0, skipEnd = 0; Object.keys(wkL).map(Number).sort((a, b) => a - b).forEach((k, i, a) => { if (i && k - a[i - 1] > 8 * 864e5) run = 0; if (wkL[k]) run = 0; else { run++; if (run >= 4) skipEnd = k; } skip = Math.max(skip, run); });
  st.legSkip = skip; st.nonogeOk = skip >= 4 && real.filter(w => w.start > skipEnd + 7 * 864e5 && hasLegs(w)).length >= 4;
  /* tim: pobjede u tjednom poretku (zadnjih 12 tjedana) i dovedeni članovi */
  if (pid === S.pid && Team.data && Team.st && Team.st.team) { for (let k = 1; k <= 12; k++) { const P = tmBoard('w', -k); if (P[0] && P[0].pts && P[0].m.uid === Cloud.user.id && (!P[1] || P[0].pts > P[1].pts)) st.teamWins++; }
    st.recruits = (Team.st.members || []).filter(m => m.status === 'member' && m.uid !== Cloud.user.id && m.by && (m.by === Cloud.user.id || m.by === p.name)).length; }
  if (pid === S.pid) st.recruits = Math.max(st.recruits, S.invN != null ? S.invN : (ls.get('tl_invN', 0) || 0));
  /* tajna značka ovog mjeseca */
  const ym = bYm(new Date()); st.secretYm = ym; st.secret = bSecret(ym)[2](real.filter(w => wDate(w).slice(0, 7) === ym)) ? 1 : 0;
  return st;
}
/* stupanj: 0 = nije osvojena; sramotne i skrivene imaju jedan stupanj. Osvojeno se pamti (p.bdg), pa se ne gubi kad npr. pukne niz */
function bTierOf(d, st) { const v = st[d[4]] || 0; let t = 0; d[5].forEach((x, i) => { if (v >= x) t = i + 1; }); return t; }
function allBadges(pid) {
  pid = pid || S.pid; const st = bStats(pid), p = prof(pid) || {}, saved = p.bdg || {};
  return BDEF.map(d => { const ex = d[7] || {}, tc = bTierOf(d, st), tier = Math.max(tc, saved[d[0]] || 0), n = d[5].length, nxt = d[5][Math.min(tier, n - 1)];
    let ok = false; if (ex.shame) ok = d[0] === 'krumpir' ? st.krumpirOk : d[0] === 'nonoge' ? st.nonogeOk : (p.bdgN && p.bdgN[d[0]] != null && st.n >= p.bdgN[d[0]] + 10);
    return {id: d[0], d, tier, n, cur: st[d[4]] || 0, next: tier < n ? nxt : null, shame: !!ex.shame, hid: !!ex.hint, redeemed: ok, noBw: ex.bw && st.noBw}; });
}
function earnedBadges(pid) { return allBadges(pid).filter(b => b.tier > 0).map(b => ({id: b.id + ':' + b.tier, n: b.d[1] + (b.n > 1 ? ' · ' + B_TIER[b.tier - 1] : ''), d: b.d[6](b.d[5][b.tier - 1])})); }
function bTierName(b) { return b.shame ? (b.redeemed ? 'Iskupljeno' : 'Sramotna') : b.hid ? 'Otkrivena' : b.n > 1 ? B_TIER[b.tier - 1] : 'Osvojena'; }
/* medalja: SVG s vrpcom i sličicom; stanja: osvojena, zaključana, skrivena, sramotna */
function medal(icon, size, kind, tier) {
  const id = 'md' + (++avN); let c = kind === 'shame' ? B_SHAME : kind === 'one' ? B_ONE : kind === 'tier' ? B_COL[Math.max(0, tier - 1)] : ['#efebe6', '#cdc6bd'];
  const locked = kind === 'lock' || kind === 'hidden', g = locked ? (kind === 'hidden' ? 'quest' : icon) : icon;
  const disc = kind === 'shame' ? `<path d="M24 9c8-1 15 5 15 13 1 9-6 16-15 16-9 1-16-7-15-15 0-8 6-14 15-14z" fill="url(#${id}g)" stroke="${c[1]}" stroke-width="2.5"/><path d="M30 12l-3 6 3 3-4 5" fill="none" stroke="${c[1]}" stroke-width="1.4"/>`
    : `<circle cx="24" cy="26" r="16" fill="url(#${id}g)" stroke="${c[1]}" stroke-width="2.5"/><circle cx="24" cy="26" r="12.2" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1"/>`;
  const rib = kind === 'shame' ? ['#7a6a33', '#5e512a'] : locked ? ['#c9c3bb', '#b5aea6'] : ['#e0483e', '#2c6fb7'];
  const pips = kind === 'tier' && tier > 1 ? Array.from({length: tier}, (_, i) => `<circle cx="${24 - (tier - 1) * 3 + i * 6}" cy="45" r="1.8" fill="${c[1]}"/>`).join('') : '';
  return `<svg width="${size}" height="${Math.round(size * 50 / 48)}" viewBox="0 0 48 50" class="mdl${locked ? ' lk' : ''}" aria-hidden="true"><defs><radialGradient id="${id}g" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${avDk(c[0], .86)}"/></radialGradient></defs>
<path d="M15 2h7l3 10h-7z" fill="${rib[0]}"/><path d="M33 2h-7l-3 10h7z" fill="${rib[1]}"/>${disc}
<g transform="translate(14.4 ${kind === 'shame' ? 13.4 : 16.4}) scale(.8)" fill="none" stroke="${kind === 'shame' ? '#3d3418' : locked ? '#b3aba2' : '#fff'}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 1px 0 rgba(0,0,0,.25))">${B_ICO[g] || B_ICO.star}</g>${pips}</svg>`;
}
function bMedal(b, size) { return medal(b.d[3], size, b.tier ? (b.shame ? 'shame' : b.n > 1 ? 'tier' : 'one') : (b.hid ? 'hidden' : 'lock'), b.tier); }
function bMedalById(key, size) { if (key.startsWith('m:')) return medal('gift', size, 'one', 1); const d = BMAP[key.split(':')[0]]; if (!d) return ''; const t = +key.split(':')[1] || 1; return medal(d[3], size, d[7] && d[7].shame ? 'shame' : d[5].length > 1 ? 'tier' : 'one', t); }
function badgeCard() {
  const bs = allBadges(S.pid), p = prof(), saved = p.bdg || {}, ym = bYm(new Date());
  const secs = Object.keys(saved).filter(k => k.startsWith('m:')).sort().reverse();
  const got = bs.filter(b => b.tier), feat = p.featB || [];
  const item = (b, big) => `<button class="bdg2${big ? '' : ' sm'}" data-bd="${b.id}">${bMedal(b, big ? 58 : 44)}${feat.includes(b.id) ? '<i class="bpin" aria-label="istaknuta">★</i>' : ''}<b>${esc(b.hid && !b.tier ? '???' : b.d[1])}</b><span>${b.tier ? esc(bTierName(b)) : b.hid ? 'skrivena' : b.noBw ? 'treba težina' : Math.min(99, Math.floor(b.cur / b.next * 100)) + ' %'}</span></button>`;
  const secItem = k => `<button class="bdg2" data-bs="${esc(k)}">${medal('gift', 58, 'one', 1)}${feat.includes(k) ? '<i class="bpin">★</i>' : ''}<b>Tajna · ${esc(bYmName(k.slice(2)))}</b><span>${esc(bSecret(k.slice(2))[0])}</span></button>`;
  const total = bs.length + secs.length + (saved['m:' + ym] ? 0 : 1);
  const tmDisc = (Team.data || []).filter(m => m.uid !== (Cloud.user || {}).id && m.bdg && m.bdg['m:' + ym]).map(m => m.name);
  return `<div class="card"><div class="row"><b style="flex:1">Značke</b><span class="sm mut">${got.length + secs.length} / ${total}</span></div>
  ${got.length || secs.length ? `<div class="bgrid2">${got.filter(b => !b.shame).map(b => item(b, 1)).join('')}${secs.map(secItem).join('')}</div>` : '<p class="sm mut" style="margin:8px 0 0">Još nemaš značaka. Prva stiže s prvim treningom.</p>'}
  ${got.some(b => b.shame) ? `<div class="sec" style="margin:12px 0 6px">Sramotne</div><div class="bgrid2">${got.filter(b => b.shame).map(b => item(b, 1)).join('')}</div>` : ''}
  <p class="xs mut" style="margin:10px 0 0">Dodirni značku za detalje. Do 3 značke možeš istaknuti: vidi ih tvoj tim.</p>
  <details class="bmore"><summary>Sve značke</summary>
  ${saved['m:' + ym] ? '' : `<div class="sec" style="margin:12px 0 6px">Tajna značka · ${esc(bYmName(ym))}</div><div class="brow">${medal('gift', 44, 'lock', 0)}<div><b>???</b><span>Uvjet se mijenja svaki mjesec i nitko ga ne zna. Ispuni ga slučajno i otkrij ga.${tmDisc.length ? ' Već ju je otkrio: ' + esc(tmDisc.join(', ')) + '.' : ''}</span></div></div>`}
  ${B_CATS.map(cat => { const L = bs.filter(b => b.d[2] === cat && (b.tier < b.n)); if (!L.length) return ''; return `<div class="sec" style="margin:12px 0 6px">${cat}</div>${L.map(b => `<button class="brow" data-bd="${b.id}">${bMedal(b, 44)}<div><b>${esc(b.hid && !b.tier ? '???' : b.d[1])}${b.tier ? ' <span class="mut xs">' + esc(bTierName(b)) + '</span>' : ''}</b><span>${esc(b.hid && !b.tier ? b.d[7].hint : (b.n > 1 ? B_TIER[b.tier] + ': ' : '') + b.d[6](b.next))}</span>${b.hid && !b.tier ? '' : `<i class="bbar"><i style="width:${b.noBw ? 0 : Math.min(100, Math.floor(b.cur / b.next * 100))}%"></i></i><span class="xs mut">${b.noBw ? 'Upiši težinu na vagi u Tijelo' : fmtB(b.cur, b.d[4]) + ' / ' + fmtB(b.next, b.d[4])}</span>`}</div></button>`).join('')}`; }).join('')}
  </details></div>`;
}
const fmtB = (v, k) => k.endsWith('P') ? Math.floor(v) + ' %' : k === 'vol' ? (Math.round(v * 10) / 10).toString().replace('.', ',') : String(Math.floor(v));
function bindBadges(root, back) {
  root.querySelectorAll('[data-bd]').forEach(x => x.onclick = () => badgeModal(x.dataset.bd, back));
  root.querySelectorAll('[data-bs]').forEach(x => x.onclick = () => badgeModal(x.dataset.bs, back));
}
function badgeModal(id, back) {
  const p = prof(), feat = p.featB || [];
  let head, body, can;
  if (id.startsWith('m:')) { const [nm, ds] = bSecret(id.slice(2)); head = medal('gift', 110, 'one', 1); body = `<h2 style="margin:8px 0 2px;text-align:center">Tajna značka · ${esc(bYmName(id.slice(2)))}</h2><p class="sm" style="text-align:center;margin:0 0 6px"><b>${esc(nm)}</b>: ${esc(ds)}</p><p class="xs mut" style="text-align:center;margin:0">Svaki mjesec je uvjet drugi i tajan. Ovu si otkrio!</p>`; can = true; }
  else { const b = allBadges(S.pid).find(x => x.id === id); if (!b) return; const d = b.d, hidden = b.hid && !b.tier;
    head = bMedal(b, 110); can = b.tier > 0;
    body = `<h2 style="margin:8px 0 2px;text-align:center">${esc(hidden ? '???' : d[1])}</h2><p class="xs mut" style="text-align:center;margin:0 0 10px;font-weight:800">${b.tier ? esc(bTierName(b)) + (b.n > 1 ? ' · stupanj ' + b.tier + ' od ' + b.n : '') : hidden ? 'Skrivena značka' : 'Još nije osvojena'}</p>
    <p class="sm" style="text-align:center;margin:0 0 10px">${esc(hidden ? 'Trag: ' + d[7].hint : b.tier ? d[6](d[5][b.tier - 1]) : d[6](d[5][0]))}</p>
    ${b.shame && b.tier ? `<p class="sm mut" style="text-align:center;margin:0 0 10px">${b.redeemed ? 'Iskupljeno! Značka ostaje kao uspomena s pečatom.' : esc(d[7].shame)}</p>` : ''}
    ${b.n > 1 ? `<div class="btiers">${d[5].map((t, i) => `<div class="${i < b.tier ? 'on' : ''}">${medal(d[3], 34, i < b.tier ? 'tier' : 'lock', i + 1)}<span>${B_TIER[i]}</span><span class="xs mut">${esc(fmtB(t, d[4]))}</span></div>`).join('')}</div>` : ''}
    ${b.next && !hidden && !b.shame ? `<i class="bbar" style="margin-top:10px"><i style="width:${b.noBw ? 0 : Math.min(100, Math.floor(b.cur / b.next * 100))}%"></i></i><p class="xs mut" style="text-align:center;margin:6px 0 0">${b.noBw ? 'Za ovu značku treba tvoja težina: upiši je na vagi u Tijelo.' : 'Sad: ' + fmtB(b.cur, d[4]) + ' / ' + fmtB(b.next, d[4])}</p>` : ''}`; }
  const on = feat.includes(id);
  modal('Značka', `<div style="display:flex;justify-content:center;margin-top:-6px" class="bpop">${head}</div>${body}
  ${can ? `<button class="btn w${on ? '' : ' p'}" id="bfeat" style="margin-top:14px">${on ? 'Makni s istaknutih' : 'Istakni u timu'}</button><p class="xs mut" style="text-align:center;margin:6px 0 0">Istaknuto: ${feat.length} / 3</p>` : ''}
  <button class="btn w" id="bback" style="margin-top:10px">Natrag</button>`, b => {
    const f = b.querySelector('#bfeat'); if (f) f.onclick = async () => { let L = (p.featB || []).slice(); if (on) L = L.filter(x => x !== id); else { if (L.length >= 3) { toast('Najviše 3 istaknute značke. Prvo makni jednu.'); return; } L.push(id); } p.featB = L; await saveProf(p); toast(on ? 'Maknuto s istaknutih' : 'Istaknuto: vidi je tvoj tim'); badgeModal(id, back); };
    b.querySelector('#bback').onclick = () => back === 'me' ? myProfileModal() : closeModal();
  });
}
/* obrisan trening ili mjerenje: značke koje više nisu zaslužene se vraćaju (osim niza, pobjeda u timu, regrutera i sramotnih) */
async function badgeRevoke() {
  const p = prof(); if (!p || !p.bdg) return;
  const KEEP = new Set(['streak', 'teamWins', 'recruits']), st = bStats(S.pid), sv = Object.assign({}, p.bdg); let ch = false; S.bRev = S.bRev || {};
  BDEF.forEach(d => { const ex = d[7] || {}; if (ex.shame || KEEP.has(d[4])) return; const tc = bTierOf(d, st); if ((sv[d[0]] || 0) > tc) { S.bRev[d[0]] = sv[d[0]]; if (tc) sv[d[0]] = tc; else delete sv[d[0]]; ch = true; } });
  const sk = 'm:' + st.secretYm; if (sv[sk] && !st.secret) { S.bRev[sk] = 1; delete sv[sk]; ch = true; }
  if (!ch) return;
  p.bdg = sv; if (p.featB) p.featB = p.featB.filter(id => sv[id]); await saveProf(p); bChkSig = ''; toast('Značke su usklađene s treninzima'); render();
}
/* nova značka: pamti se najviši stupanj (p.bdg); slavlje s avatarom. Prvi put se sve postojeće zapamti tiho. */
let bChkSig = '';
async function badgeCheck(force) {
  const p = prof(); if (!p || !Cloud.user || S.offline || (S.active && S.active.open)) return;
  const sig = S.workouts.length + '|' + (S.bw || []).length + '|' + (Team.at || 0) + '|' + (p.discN || 0) + '|' + dstr(new Date()); if (!force && sig === bChkSig) return; bChkSig = sig;
  const bs = allBadges(S.pid), st = bStats(S.pid), sv = Object.assign({}, p.bdg || {}), first = !p.bdg, nw = [];
  bs.forEach(b => { if (b.tier > (sv[b.id] || 0)) { sv[b.id] = b.tier; nw.push(b); if (b.shame) { p.bdgN = p.bdgN || {}; if (p.bdgN[b.id] == null) p.bdgN[b.id] = st.n; } } });
  const sk = 'm:' + st.secretYm; if (st.secret && !sv[sk]) { sv[sk] = 1; nw.push({secret: sk}); }
  const quiet = nw.filter(b => S.bRev && S.bRev[b.secret || b.id] >= (b.tier || 1)); quiet.forEach(b => { delete S.bRev[b.secret || b.id]; }); const loud = nw.filter(b => !quiet.includes(b));
  if (!nw.length && !first) return;
  if (!first && loud.length) { p.bdgAt = Object.assign({}, p.bdgAt || {}); loud.forEach(b => { p.bdgAt[b.secret || b.id] = Date.now(); }); }
  p.bdg = sv; await saveProf(p);
  if (first) { if (Object.keys(sv).length && myW(S.pid).some(w => !w.challenge)) toast('Značke su obnovljene: pogledaj ih na svom profilu', false, true); return; }
  if (!loud.length) return; S.bQueue = (S.bQueue || []).concat(loud); badgeShow();
}
function badgeShow() {
  if (S.finFlow || !S.bQueue || !S.bQueue.length || document.querySelector('#bcel') || document.querySelector('#mod .sheet') || (S.active && S.active.open)) return;
  const b = S.bQueue.shift(), more = S.bQueue.length; const av = avState(myW(), prof());
  let m, t, d, k;
  if (b.secret) { const [nm, ds] = bSecret(b.secret.slice(2)); m = medal('gift', 120, 'one', 1); t = 'Otkrio si tajnu značku!'; d = nm + ': ' + ds; k = 'Tajna · ' + bYmName(b.secret.slice(2)); }
  else { m = bMedal(b, 120); t = b.shame ? 'Ups… sramotna značka!' : 'Nova značka!'; k = b.d[1] + (b.n > 1 ? ' · ' + B_TIER[b.tier - 1] : ''); d = b.d[6](b.d[5][b.tier - 1]) + (b.shame ? '. ' + b.d[7].shame : ''); }
  const el = document.createElement('div'); el.id = 'bcel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', t);
  el.innerHTML = `<div class="bcel"><div class="bcl-row"><div class="bcm">${m}</div><button class="avb" id="bcav" aria-label="Avatar">${avSvg(Object.assign({}, av, {mood: b.shame ? 'umoran' : 'slavi'}), 96)}</button></div><div class="bct">${esc(t)}</div><div class="bck">${esc(k)}</div><div class="bcd">${esc(d)}</div><button class="btn p w" id="bcok">${more ? 'Dalje (još ' + more + ')' : 'Super!'}</button></div>`;
  document.body.appendChild(el); if (!b.shame) { vib([20, 40, 20]); setTimeout(() => { Fx.at(el.querySelector('.bcm'), 40, ['#f2b134', '#ffffff', getAcc()]); Fx.confetti(40); }, 700); }
  const av2 = el.querySelector('#bcav'); AvAnim.bind(av2, Object.assign({}, av, {mood: b.shame ? 'umoran' : 'slavi'}), 96); if (!b.shame) setTimeout(() => AvAnim.play(av2, 'flex'), 350); av2.onclick = () => AvAnim.tap(av2);
  el.querySelector('#bcok').onclick = () => { el.remove(); badgeShow(); };
}
setInterval(() => { if (!document.hidden) { badgeCheck(); badgeShow(); } }, 2500);
/* tim: istaknute značke člana */
function tmBadges(m, size) { const f = (m.fb || m.featB || []).filter(k => k.startsWith('m:') ? m.bdg && m.bdg[k] : m.bdg && m.bdg[k]); return f.length ? `<span class="tmb">${f.slice(0, 3).map(k => bMedalById(k.startsWith('m:') ? k : k + ':' + m.bdg[k], size)).join('')}</span>` : ''; }
function tmBadgeCard(m) {
  const B = m.bdg || {}, keys = Object.keys(B).filter(k => B[k] && (k.startsWith('m:') || BMAP[k])), f = (m.fb || m.featB || []).filter(k => B[k]);
  if (!keys.length) return '';
  const nm = k => k.startsWith('m:') ? 'Tajna · ' + bYmName(k.slice(2)) : BMAP[k][1] + (BMAP[k][5].length > 1 ? ' · ' + B_TIER[B[k] - 1] : '');
  const show = f.length ? f : keys.filter(k => !(BMAP[k] && BMAP[k][7] && BMAP[k][7].shame)).sort((a, b) => (B[b] || 0) - (B[a] || 0)).slice(0, 3);
  return `<div class="card"><div class="row"><b style="flex:1">${f.length ? 'Istaknute značke' : 'Značke'}</b><span class="sm mut">${keys.length} osvojeno</span></div><div class="bgrid2" style="margin-top:8px">${show.map(k => `<div class="bdg2">${bMedalById(k.startsWith('m:') ? k : k + ':' + B[k], 58)}<b>${esc(nm(k).split(' · ')[0])}</b><span>${esc(nm(k).split(' · ')[1] || 'Osvojena')}</span></div>`).join('')}</div>
  ${keys.some(k => BMAP[k] && BMAP[k][7] && BMAP[k][7].shame) ? `<div class="row" style="gap:6px;margin-top:8px;align-items:center"><span class="xs mut">Sramotne:</span>${keys.filter(k => BMAP[k] && BMAP[k][7] && BMAP[k][7].shame).map(k => bMedalById(k + ':1', 26)).join('')}</div>` : ''}</div>`;
}

/* ---------- strength standards (StrengthLevel, muškarci, kg kod ~79 kg tjelesne težine) ---------- */
const STD = {bench_bb: [47, 70, 98, 132, 169], incline_bb: [43, 63, 86, 114, 144], bench_db: [17, 26, 38, 53, 69], incline_db: [19, 27, 38, 50, 64], squat: [66, 95, 131, 173, 219], deadlift: [80, 113, 154, 202, 253], ohp_bb: [29, 44, 62, 84, 107], ohp_db: [13, 20, 30, 42, 55], row_bb: [41, 60, 85, 115, 147], lat_pd: [39, 58, 82, 110, 142], row_cable: [40, 60, 86, 115, 147], leg_press: [96, 153, 227, 316, 414], rdl: [55, 84, 120, 164, 211], chest_press_m: [34, 56, 86, 121, 161], leg_curl: [23, 40, 64, 93, 126]};
const TIERS = ['Početnik', 'Novak', 'Srednji', 'Napredni', 'Elitni'];
const lastBw = pid => { const l = S.bw.filter(b => b.profile === (pid || S.pid) && b.kg).sort((a, b) => a.t - b.t); return l.length ? l[l.length - 1].kg : null; };
function levelFor(id, E, bw) {
  const s = STD[id]; if (!s || !E || !bw) return null;
  const th = s.map(v => v / 79 * bw); let k = -1; th.forEach((v, i) => { if (E >= v) k = i; });
  const next = th[k + 1]; const lo = k >= 0 ? th[k] : 0;
  return {k, name: k < 0 ? 'Ispod početnika' : TIERS[k], next: next ? next - E : 0, nextName: TIERS[k + 1] || '', pct: next ? Math.max(0, Math.min(100, (E - lo) / (next - lo) * 100)) : 100, th};
}
function strengthCard() {
  const ids = [...new Set(Object.keys(STD).concat(Object.keys(STD2), Object.keys(STD_REPS)))].filter(id => bestRankVal(id) > 0);
  if (!ids.length) return '';
  if (!lastBw()) return `<div class="card"><b class="fht">${hic('medal', '#d99a12')}Rangovi po vježbama</b><p class="sm mut" style="margin:4px 0 10px">Upiši tjelesnu težinu pa ćeš za glavne vježbe dobiti rang od Bronce do Dijamanta i koliko ti fali do sljedećeg.</p><button class="btn sm w" id="rkbw">Upiši težinu</button></div>`;
  const L = ids.map(id => { const lw = histFor(id, null, true)[0]; const r = lw ? (lw.e.sets || []).filter(working).map(x => num(x.r) || 0).sort((a, b) => b - a)[0] : 8; return [id, exRank(id, bestRankVal(id), S.pid, r)]; }).filter(x => x[1]).sort((a, b) => b[1].k - a[1].k || b[1].pct - a[1].pct);
  return `<div class="card"><b class="fht">${hic('medal', '#d99a12')}Rangovi po vježbama</b><p class="xs mut" style="margin:2px 0 8px">Prema tvojoj tjelesnoj težini (${fmt(lastBw())} kg)${(S.basics && S.basics.sex) === 'f' ? ' i standardima za žene' : ''}. Bronca · Srebro · Zlato · Platina · Dijamant.</p>
  ${L.map(([id, R]) => `<div class="rkrow"><div class="row" style="flex-wrap:nowrap;gap:8px"><span style="flex:1;min-width:0" class="sm"><b>${esc(exName(id))}</b></span><span class="rkp" style="--rc:${R.col};margin:0">${R.ico} ${esc(R.name)}</span></div><span class="bar" style="display:block;margin-top:6px"><i style="width:${R.pct}%;background:${R.col}"></i></span><span class="xs mut">${R.next ? 'Do ' + esc(R.next) + ': ' + esc(R.nextTxt) : 'Najviši rang 💎'}</span></div>`).join('')}</div>`;
}

/* ---------- share card ---------- */
async function shareCard(exId, w, r, pid) {
  Usage.hit('img_record');
  pid = pid || S.pid; const p = prof(pid) || {}; const AC = p.color || '#ff5a1f'; const E = e1(w, r);
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d');
  try { await document.fonts.ready; } catch (e) {}
  g.fillStyle = '#141517'; g.fillRect(0, 0, 1080, 1350);
  const im = new Image(); const ok = EX[exId] && EX[exId].img ? await new Promise(res => { im.onload = () => res(true); im.onerror = () => res(false); im.src = 'img/' + exId + '_1.jpg'; }) : false;
  if (ok) { const sc = Math.max(1080 / im.width, 640 / im.height); const iw = im.width * sc, ih = im.height * sc; g.save(); g.beginPath(); g.rect(0, 0, 1080, 640); g.clip(); g.globalAlpha = .85; g.drawImage(im, (1080 - iw) / 2, (640 - ih) / 2, iw, ih); g.restore(); const gr = g.createLinearGradient(0, 380, 0, 660); gr.addColorStop(0, 'rgba(20,21,23,0)'); gr.addColorStop(1, '#141517'); g.fillStyle = gr; g.fillRect(0, 380, 1080, 280); }
  g.fillStyle = AC; g.fillRect(0, 0, 1080, 16);
  const F = (wgt, sz, fam) => `${wgt} ${sz}px ${fam === 'c' ? 'Nunito, "Arial Narrow", sans-serif' : 'Nunito, Helvetica, Arial, sans-serif'}`;
  g.fillStyle = AC; g.fillRect(72, 690, 300, 64); g.fillStyle = '#fff'; g.font = F(700, 36, 'b'); g.fillText('NOVI REKORD', 96, 735);
  g.fillStyle = '#ecebe6'; g.font = F(700, 66, 'c'); const words = exName(exId).split(' '); let line = '', y = 840; words.forEach(wd => { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > 930) { g.fillText(line, 72, y); y += 72; line = wd; } else line = t; }); g.fillText(line, 72, y);
  g.fillStyle = AC; g.font = F(700, 190, 'c'); const big = w ? wt(exId, w, pid) + ' × ' + r : r + (isTime(exId) ? ' s' : ' pon.'); g.fillText(big, 64, y + 200);
  g.fillStyle = '#9a9ca3'; g.font = F(500, 40, 'b'); if (w) g.fillText('Procijenjeni maksimum: ' + sk(E, pid), 72, y + 280);
  g.fillStyle = '#ecebe6'; g.font = F(600, 40, 'b'); g.fillText((p.name || '') + ' · ' + new Date().toLocaleDateString('hr-HR', {day: 'numeric', month: 'long', year: 'numeric'}), 72, 1260);
  g.fillStyle = AC; g.font = F(700, 44, 'c'); g.textAlign = 'right'; g.fillText('SPOTTER', 1008, 1260); g.textAlign = 'left';
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  const url = URL.createObjectURL(blob);
  let dl = null; try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) {}
  modal('Kartica rekorda', `<img src="${url}" alt="Kartica rekorda" style="width:100%;border-radius:12px;display:block"><p class="xs mut">Na iPhoneu dugo pritisni sliku pa odaberi Spremi ili Podijeli.</p>${dl ? '<button class="btn p w" id="sdl">Spremi sliku</button>' : ''}`, b => {
    const s = b.querySelector('#sdl'); if (s) s.onclick = async () => { try { await dl.save({filename: 'rekord-' + exId + '.png', data: blob}); toast('Slika spremljena'); } catch (e) { toast('Spremanje nije uspjelo, dugo pritisni sliku'); } };
  });
}

/* ---------- workout summary card (story 9:16) ---------- */
const FUN = [[4.5, ['mačku', 'mačke', 'mačaka']], [70, ['perilicu rublja', 'perilice rublja', 'perilica rublja']], [250, ['pianino', 'pianina', 'pianina']], [600, ['Fiću', 'Fiće', 'Fića']], [650, ['kravu', 'krave', 'krava']], [1250, ['Golfa', 'Golfa', 'Golfova']], [2300, ['nosoroga', 'nosoroga', 'nosoroga']], [5000, ['slona', 'slona', 'slonova']], [30000, ['tramvaj', 'tramvaja', 'tramvaja']]];
const plHr = (n, f) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? f[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? f[1] : f[2]; };
function funFor(vol, seed) {
  const ok = FUN.map(([kg, f]) => [Math.round(vol / kg), f]).filter(([n]) => n >= 2 && n <= 60);
  if (!ok.length) return null;
  let h = 0; String(seed).split('').forEach(ch => h = (h * 31 + ch.charCodeAt(0)) >>> 0);
  const [n, f] = ok[h % ok.length]; return n + ' ' + plHr(n, f);
}
/* istaknuti red na slikama (rekord > značka > rečenica o vježbi / usporedba s nečim malim) */
const FUN_S = [[1, ['litru mlijeka', 'litre mlijeka', 'litara mlijeka']], [2.5, ['ciglu', 'cigle', 'cigli']], [8, ['lubenicu', 'lubenice', 'lubenica']], [12, ['gajbu piva', 'gajbe piva', 'gajbi piva']], [25, ['vreću cementa', 'vreće cementa', 'vreća cementa']], [0.6, ['nogometnu loptu', 'nogometne lopte', 'nogometnih lopti']], [4, ['kanticu boje', 'kantice boje', 'kantica boje']]];
function funSmall(vol, seed) {
  let h = 0; String(seed).split('').forEach(ch => h = (h * 31 + ch.charCodeAt(0)) >>> 0);
  if (h % 6 === 0) { const f = funFor(vol, seed); if (f) return 'Kao da si dignuo ' + f + '.'; }
  const ok = FUN_S.map(([kg, f]) => [Math.round(vol / kg), f]).filter(([n]) => n >= 100);
  if (!ok.length) return null; const [n, f] = ok[(h >>> 3) % ok.length]; return 'Kao da si dignuo ' + n.toLocaleString('hr-HR') + ' ' + plHr(n, f) + '.';
}
const EX_LINE = [[['quads', 'glutes'], n => 'kao da si ' + n + ' puta ustao sa stolca'], [['chest', 'triceps'], n => 'kao da si ' + n + ' puta odgurnuo auto koji ne pali'], [['lats', 'midBack'], n => 'kao da si ' + n + ' puta povukao uže za čamac'], [['biceps'], n => 'kao da si ' + n + ' puta podigao vrećicu iz dućana'], [['calves'], n => 'kao da si ' + n + ' puta stao na prste za gornju policu'], [['abs'], n => 'kao da si ' + n + ' puta sjeo iz kreveta bez ruku'], [['frontDelt', 'sideDelt'], n => 'kao da si ' + n + ' puta stavio kofer na ormar']];
function exLine(ws) {
  const R = {}; ws.forEach(w => (w.entries || []).forEach(e => { if (isTime(e.ex) || isCardio(e.ex)) return; R[e.ex] = (R[e.ex] || 0) + e.sets.filter(working).reduce((a, s) => a + (s.r || 0), 0); }));
  const top = Object.entries(R).sort((a, b) => b[1] - a[1])[0]; if (!top || top[1] < 20) return null;
  const ex = EX[top[0]], m = ex && ex.p && ex.p[0], L = EX_LINE.find(([ms]) => ms.includes(m));
  return exName(top[0]) + ': ' + top[1] + ' ponavljanja' + (L ? ', ' + L[1](top[1]) : '') + '.';
}
function cardHighlight(ws, a, b, vol, seed) {
  let best = null; ws.forEach(w => (w.entries || []).forEach(e => e.sets.forEach(s => { if (s.pr && !isTime(e.ex)) { const v = e1(s.w, s.r); if (!best || v > best[0]) best = [v, e.ex, s]; } })));
  if (best) return '🏆 Novi rekord: ' + exName(best[1]) + ' ' + fmt(best[2].w) + ' kg × ' + best[2].r;
  const p = prof() || {}, at = p.bdgAt || {}, got = Object.keys(at).filter(k => at[k] >= a && at[k] < b && !k.startsWith('m:')).sort((x, y) => at[y] - at[x]);
  if (got.length) { const bd = allBadges().find(x => x.id === got[0]); if (bd && bd.tier) return '🎖 Nova značka: ' + bd.d[1] + (bd.n > 1 ? ' · ' + B_TIER[bd.tier - 1] : ''); }
  let h = 0; String(seed).split('').forEach(ch => h = (h * 31 + ch.charCodeAt(0)) >>> 0);
  const opts = [exLine(ws), vol ? funSmall(vol, seed) : null].filter(Boolean); if (!opts.length) return null;
  return opts[h % opts.length];
}
function wrapTxt(g, t, maxW) { const w = t.split(' '), out = []; let cur = ''; w.forEach(x => { const n = cur ? cur + ' ' + x : x; if (g.measureText(n).width > maxW && cur) { out.push(cur); cur = x; } else cur = n; }); if (cur) out.push(cur); return out.slice(0, 2); }
const hexRgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const v = parseInt(h, 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };
const mixHex = (a, b, t) => { const A = hexRgb(a), B = hexRgb(b); return 'rgb(' + A.map((x, i) => Math.round(x * t + B[i] * (1 - t))).join(',') + ')'; };
/* slike za dijeljenje: tri jasno različite boje za jačinu rada mišića */
const HEAT = [['#ffd84a', 'lagano'], ['#ff8a1f', 'solidno'], ['#e5322b', 'maksimalno']];
function heatLegend(g, F, W, y) { g.font = F(500, 30, 'b'); const wd = HEAT.map(([, t]) => 44 + g.measureText(t).width); const tot = wd.reduce((a, b) => a + b, 0) + 36 * (HEAT.length - 1); let x = (W - tot) / 2; HEAT.forEach(([c, t], i) => { g.fillStyle = c; g.beginPath(); g.roundRect ? g.roundRect(x, y - 24, 28, 28, 6) : g.rect(x, y - 24, 28, 28); g.fill(); g.fillStyle = '#b9bbc1'; g.fillText(t, x + 40, y); x += wd[i] + 36; }); }
function bodyImg(side, f, mx, AC) {
  const col = m => { const v = f[m] || 0; if (v <= 0) return '#3a3c42'; const t = v / (mx || 1); return HEAT[t < .4 ? 0 : t < .75 ? 1 : 2][0]; };
  const svg = figSvg(side, col, {xmlns: 1, w: 400, base: '#262a31', line: '#0f1216'});
  return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
}
/* više slika u jednom prozoru (Sažetak / Detalji) */
async function showImages(list, title, hint) {
  let dl = null; try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) {}
  const urls = list.map(x => URL.createObjectURL(x.blob)); let cur = 0;
  const body = () => `${list.length > 1 ? `<div class="seg" style="margin:-4px 0 10px" role="group" aria-label="Slika">${list.map((x, i) => `<button data-simg="${i}" class="${i === cur ? 'on' : ''}" aria-pressed="${i === cur}">${esc(x.label)}</button>`).join('')}</div>` : ''}<img src="${urls[cur]}" alt="${esc(title + ' · ' + list[cur].label)}" style="width:100%;border-radius:12px;display:block"><p class="xs mut">${hint || 'Na iPhoneu dugo pritisni sliku pa odaberi Spremi ili Podijeli.'}</p>${dl ? '<button class="btn p w" id="sdl">Spremi ovu sliku</button>' : ''}`;
  modal(title, body(), b => { const mount = () => {
    b.querySelectorAll('[data-simg]').forEach(x => x.onclick = () => { cur = +x.dataset.simg; $('#mb').innerHTML = body(); mount(); });
    const sv = b.querySelector('#sdl'); if (sv) sv.onclick = async () => { try { await dl.save({filename: list[cur].filename, data: list[cur].blob}); toast('Slika spremljena'); } catch (e) { toast('Spremanje nije uspjelo, dugo pritisni sliku'); } }; }; mount(); });
}
/* detaljna slika: popis vježbi i serija (trening, tjedan, mjesec) */
function setStr(e, s, pid) { if (isTime(e.ex)) return (num(s.r) || 0) + ' s' + (num(s.w) > 0 ? ' +' + fmt(toU(e.ex, s.w, pid)) : ''); const r = num(s.r) || 0; const w = num(s.w) > 0 ? fmt(toU(e.ex, s.w, pid)) : (num(s.kg) > 0 ? fmt(s.kg) : ''); return (w ? w + '×' : '') + r + (s.t === 'd' ? 'd' : '') + (s.pr ? ' 🏆' : ''); }
async function detailCanvas(o) {
  /* o: {AC, kicker, who, title, stats, rows:[{t:'h'|'ex'|'s', a, b}]} */
  const W = 1080, H = 1920; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  try { await document.fonts.ready; } catch (e) {}
  const F = (wgt, sz, fam) => `${wgt} ${sz}px ${fam === 'c' ? 'Nunito, "Arial Narrow", sans-serif' : 'Nunito, Helvetica, Arial, sans-serif'}`;
  const AC = o.AC; const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#16171a'); bg.addColorStop(1, '#0c0d0f'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = AC; g.fillRect(0, 0, W, 14);
  const L = 80; let y = 200;
  g.fillStyle = AC; g.font = F(700, 44, 'c'); g.fillText(o.kicker, L, y);
  g.fillStyle = '#9a9ca3'; g.font = F(500, 36, 'b'); g.textAlign = 'right'; g.fillText(o.who || '', W - L, y); g.textAlign = 'left';
  y += 110; g.fillStyle = '#f1efe9'; { const tt = o.title.toUpperCase(); let fs = 96; g.font = F(700, fs, 'c'); while (fs > 52 && g.measureText(tt).width > W - 2 * L) { fs -= 4; g.font = F(700, fs, 'c'); } g.fillText(tt, L, y); }
  if (o.stats) { y += 64; g.fillStyle = '#b9bbc1'; g.font = F(500, 40, 'b'); g.fillText(o.stats, L, y); }
  y += 50; g.fillStyle = '#2a2c31'; g.fillRect(L, y, W - 2 * L, 3); y += 30;
  const top = y, bottom = H - 110;
  /* raspored: smanjuj slova dok sve ne stane, po potrebi dva stupca */
  const lay = (sc, cols) => { const cw = (W - 2 * L - (cols - 1) * 50) / cols; const out = []; let col = 0, yy = top, cut = 0;
    const lh = {h: 64 * sc, ex: 52 * sc, s: 46 * sc}, gap = {h: 18 * sc, ex: 4 * sc, s: 14 * sc};
    for (let i = 0; i < o.rows.length; i++) { const r = o.rows[i]; let lines = [r.b || r.a];
      if (r.t === 's') { g.font = F(600, 38 * sc, 'b'); lines = wrapTxt(g, r.a, cw); }
      const hh = lines.length * lh[r.t] + gap[r.t] + (r.t === 'h' && i ? 20 * sc : 0);
      if (yy + hh > bottom) { if (col < cols - 1) { col++; yy = top; } else { cut = o.rows.slice(i).filter(z => z.t === 'ex').length; break; } }
      out.push({r, lines, x: L + col * (cw + 50), y: yy + (r.t === 'h' && i && yy !== top ? 20 * sc : 0), cw}); yy += hh; }
    return {out, cut, sc}; };
  let P = null; for (const cols of [1, 2]) { for (let sc = cols === 1 ? (o.rows.some(z => z.t === 'h') ? 1 : 1.3) : .9; sc >= .62; sc -= .04) { P = lay(sc, cols); if (!P.cut) break; } if (!P.cut) break; }
  P.out.forEach(({r, lines, x, y: yy, cw}) => { const sc = P.sc;
    if (r.t === 'h') { g.fillStyle = AC; g.font = F(700, 40 * sc, 'b'); g.fillText(r.a, x, yy + 44 * sc); if (r.b) { g.fillStyle = '#9a9ca3'; g.font = F(500, 34 * sc, 'b'); g.textAlign = 'right'; g.fillText(r.b, x + cw, yy + 44 * sc); g.textAlign = 'left'; } return; }
    if (r.t === 'ex') { g.fillStyle = '#f1efe9'; g.font = F(700, 40 * sc, 'b'); let n = r.a; const rw = r.b ? (g.font = F(600, 36 * sc, 'b'), g.measureText(r.b).width + 24) : 0; g.font = F(700, 40 * sc, 'b'); while (g.measureText(n).width > cw - rw - (n === r.a ? 0 : 34) && n.length > 6) n = n.slice(0, -2); if (n !== r.a) n = n.trimEnd() + '…'; g.fillText(n, x, yy + 40 * sc);
      if (r.b) { g.fillStyle = /🏆|\+/.test(r.b) ? AC : '#9a9ca3'; g.font = F(600, 36 * sc, 'b'); g.textAlign = 'right'; g.fillText(r.b, x + cw, yy + 40 * sc); g.textAlign = 'left'; } return; }
    g.fillStyle = '#b9bbc1'; g.font = F(600, 38 * sc, 'b'); lines.forEach((ln, k) => g.fillText(ln, x, yy + 36 * sc + k * 46 * sc)); });
  if (P.cut) { g.fillStyle = '#9a9ca3'; g.font = F(500, 34, 'b'); g.fillText('+ još ' + P.cut + ' ' + (P.cut === 1 ? 'vježba' : P.cut < 5 ? 'vježbe' : 'vježbi'), L, H - 90); }
  g.fillStyle = '#5d6068'; g.font = F(600, 30, 'b'); g.textAlign = 'center'; g.fillText('spotter-gym.github.io', W / 2, H - 40); g.textAlign = 'left';
  return new Promise(res => c.toBlob(res, 'image/png'));
}
function wDetailRows(w, compact) {
  const pid = w.profile, rows = [];
  w.entries.forEach(e => { if (e.cardio) { if (num(e.cardio.min)) rows.push({t: 'ex', a: exName(e.ex), b: Math.round(num(e.cardio.min)) + ' min' + (num(e.cardio.km) ? ' · ' + fmt(num(e.cardio.km)) + ' km' : '')}); return; }
    const ss = e.sets.filter(s => s.done !== false && s.t !== 'w'); if (!ss.length) return; const u = isTime(e.ex) ? '' : (ss.some(s => num(s.w) > 0) ? unitOf(e.ex, pid) : (ss.some(s => num(s.kg) > 0) ? 'kg' : 'pon.'));
    if (compact) { const best = ss.slice().sort((a, b) => (isTime(e.ex) ? num(b.r) - num(a.r) : e1(b.w, b.r) - e1(a.w, a.r)))[0]; rows.push({t: 'ex', a: exName(e.ex).replace(/\s*\(.*\)/, ''), b: ss.length + ' × · ' + setStr(e, best, pid) + (u && u !== 'pon.' ? ' ' + u : '') + (ss.some(s => s.pr) && !best.pr ? ' 🏆' : '')}); return; }
    rows.push({t: 'ex', a: exName(e.ex), b: u}); rows.push({t: 's', a: ss.map(s => setStr(e, s, pid)).join('  ·  ')}); });
  return rows;
}
async function workoutDetailImg(w) {
  const p = prof(w.profile) || {}; const ws = w.entries.flatMap(e => e.sets.filter(s => s.done !== false && working(s)));
  const vol = w.entries.reduce((a, e) => a + e.sets.filter(s => s.done !== false && working(s)).reduce((b, s) => b + setKg(e.ex, s, w.start, w.profile) * (num(s.r) || 0), 0), 0), mins = Math.max(1, Math.round(((w.end || w.start) - w.start) / 60000)), prs = ws.filter(s => s.pr).length;
  return detailCanvas({AC: p.color || '#ff5a1f', kicker: 'SPOTTER · DETALJI', who: (p.name ? p.name + ' · ' : '') + new Date(w.start).toLocaleDateString('hr-HR', {day: 'numeric', month: 'long'}), title: w.name || 'Trening',
    stats: [mins + ' min', ws.length + ' serija', vol >= 100 ? skR(vol, w.profile) : '', prs ? prs + ' 🏆' : ''].filter(Boolean).join(' · '), rows: wDetailRows(w)});
}
async function periodDetail(kind, a, b, A) {
  const p = prof() || {}; const rows = [];
  if (kind === 'week') A.ws.slice().sort((x, z) => x.start - z.start).forEach(w => { const d = new Date(w.start); rows.push({t: 'h', a: DAYS[d.getDay()] + ' ' + d.getDate() + '. ' + (d.getMonth() + 1) + '. · ' + (w.name || 'Trening'), b: Math.max(1, Math.round(((w.end || w.start) - w.start) / 60000)) + ' min'}); rows.push(...wDetailRows(w, true)); });
  else { const M = {}; A.ws.forEach(w => w.entries.forEach(e => { if (e.cardio) return; const ss = e.sets.filter(s => s.done !== false && working(s)); if (!ss.length) return; const m = M[e.ex] = M[e.ex] || {n: 0, best: null, bv: 0, e, pid: w.profile, pr: 0}; m.n += ss.length; ss.forEach(s => { const v = isTime(e.ex) ? num(s.r) : e1(s.w, s.r) || num(s.r); if (v > m.bv) { m.bv = v; m.best = s; m.e = e; } if (s.pr) m.pr++; }); }));
    const gn = Object.fromEntries(A.gains); rows.push({t: 'h', a: 'Vježbe mjeseca', b: 'serija · najbolja'});
    Object.entries(M).sort((x, z) => z[1].n - x[1].n).forEach(([id, m]) => rows.push({t: 'ex', a: exName(id), b: m.n + ' · ' + setStr(m.e, Object.assign({}, m.best, {pr: false}), m.pid) + (gn[id] ? '  +' + Math.round(gn[id]) + ' %' : '') + (m.pr ? ' 🏆' : '')})); }
  const end = new Date(b); end.setDate(end.getDate() - 1);
  return detailCanvas({AC: p.color || COLORS[0], kicker: 'SPOTTER · ' + (kind === 'week' ? 'TJEDAN U DETALJE' : 'MJESEC U DETALJE'), who: p.name || '', title: kind === 'week' ? a.getDate() + '. ' + (a.getMonth() + 1) + '. – ' + end.getDate() + '. ' + (end.getMonth() + 1) + '.' : MONN[a.getMonth()] + ' ' + a.getFullYear(),
    stats: [A.n + ' ' + (A.n === 1 ? 'trening' : 'treninga'), A.sets + ' serija', Math.round(A.mins / 60 * 10) / 10 + ' h'].join(' · ').replace('.', ','), rows});
}
async function showImage(blob, title, filename, hint) {
  const url = URL.createObjectURL(blob);
  let dl = null; try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) {}
  modal(title, `<img src="${url}" alt="${esc(title)}" style="width:100%;border-radius:12px;display:block"><p class="xs mut">${hint || 'Na iPhoneu dugo pritisni sliku pa odaberi Spremi ili Podijeli.'}</p>${dl ? '<button class="btn p w" id="sdl">Spremi sliku</button>' : ''}`, b => {
    const s = b.querySelector('#sdl'); if (s) s.onclick = async () => { try { await dl.save({filename, data: blob}); toast('Slika spremljena'); } catch (e) { toast('Spremanje nije uspjelo, dugo pritisni sliku'); } };
  });
}
async function challengeCard(w) {
  const p = prof(w.profile) || {}; const AC = p.color || '#ff5a1f'; const other = S.profiles.find(x => x.id !== w.profile);
  const W = 1080, H = 1350; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  try { await document.fonts.ready; } catch (e) {}
  const F = (wgt, sz, fam) => `${wgt} ${sz}px ${fam === 'c' ? 'Nunito, "Arial Narrow", sans-serif' : 'Nunito, Helvetica, Arial, sans-serif'}`;
  const rr = (x, y, w2, h2, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w2, h2, r) : g.rect(x, y, w2, h2); };
  const mins = Math.max(1, Math.round(((w.end || w.start) - w.start) / 60000));
  const rounds = Math.max(0, ...w.entries.map(e => e.sets.filter(s => s.done !== false && s.t !== 'w').length));
  const streak = w.profile === S.pid ? chStreak() : 0;
  const day = (CH_DAYS[new Date(w.start).getDay()] || '');
  g.fillStyle = '#0c0d0f'; g.fillRect(0, 0, W, H);
  const gl = g.createRadialGradient(W * .78, 330, 30, W * .78, 330, 640); gl.addColorStop(0, 'rgba(51,184,100,.40)'); gl.addColorStop(1, 'rgba(12,13,15,0)'); g.fillStyle = gl; g.fillRect(0, 0, W, H);
  g.fillStyle = '#33b864'; g.fillRect(0, 0, W, 16);
  const L = 80;
  g.fillStyle = AC; g.font = F(700, 46, 'c'); g.fillText('SPOTTER', L, 110);
  g.fillStyle = '#9a9ca3'; g.font = F(500, 34, 'b'); g.textAlign = 'right'; g.fillText((p.name ? p.name + ' · ' : '') + new Date(w.start).toLocaleDateString('hr-HR', {day: 'numeric', month: 'long'}), W - L, 110); g.textAlign = 'left';
  g.fillStyle = '#b9bbc1'; g.font = F(700, 40, 'b'); g.fillText(('Dnevni izazov' + (day ? ' · ' + day : '')).toUpperCase(), L, 230);
  { let fs = 200; g.font = F(700, fs, 'c'); while (g.measureText('ODRAĐENO').width > W - 2 * L - 190 && fs > 90) { fs -= 6; g.font = F(700, fs, 'c'); } g.fillStyle = '#33b864'; g.fillText('ODRAĐENO', L - 6, 420); }
  { const cx = W - L - 75, cy = 345, r = 75; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = '#33b864'; g.fill(); g.strokeStyle = '#0c0d0f'; g.lineWidth = 18; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(cx - 34, cy + 2); g.lineTo(cx - 9, cy + 28); g.lineTo(cx + 38, cy - 30); g.stroke(); }
  const tiles = [[mins + ' min', 'i gotovo'], [rounds + '×', 'krugova'], [streak ? '🔥 ' + streak : '🔥 1', 'zaredom']]; const tw = (W - 2 * L - 40) / 3;
  tiles.forEach(([v, l], i) => { const x = L + i * (tw + 20); rr(x, 500, tw, 190, 28); g.fillStyle = '#16171a'; g.fill(); g.fillStyle = '#f1efe9'; g.font = F(700, 84, 'c'); g.fillText(v, x + 30, 610); g.fillStyle = '#9a9ca3'; g.font = F(500, 32, 'b'); g.fillText(l, x + 30, 660); });
  rr(L, 760, W - 2 * L, 330, 40); const gr = g.createLinearGradient(L, 760, W - L, 1090); gr.addColorStop(0, '#ff6a2f'); gr.addColorStop(1, '#b8360a'); g.fillStyle = gr; g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.font = F(700, 36, 'b'); g.fillText('A SAD…', L + 50, 840);
  g.fillStyle = '#fff'; g.font = F(700, 132, 'c'); const nm = other ? other.name : 'ti'; let t = 'TVOJ RED, ' + nm.toUpperCase() + '!'; let fs = 132; while (g.measureText(t).width > W - 2 * L - 100 && fs > 70) { fs -= 6; g.font = F(700, fs, 'c'); } g.fillText(t, L + 46, 975);
  g.fillStyle = 'rgba(255,255,255,.9)'; g.font = F(500, 36, 'b'); g.fillText('Otvori Spotter i izvuci svoj izazov.', L + 50, 1045);
  g.fillStyle = '#f1efe9'; g.font = F(700, 42, 'b'); g.fillText('Što izvučeš – to odradiš.', L, 1180);
  g.fillStyle = '#9a9ca3'; g.font = F(500, 32, 'b'); g.fillText('12–15 min · doma · bez opreme', L, 1232);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  showImage(blob, 'Slika za kuma', 'izazov-' + (w.date || dstr(new Date(w.start))) + '.png', 'Bez spojlera: ne piše koje vježbe si dobio. Na iPhoneu dugo pritisni sliku pa odaberi Spremi ili Podijeli.');
}
async function workoutCard(w) {
  Usage.hit('img_workout');
  if (w.challenge) return challengeCard(w);
  const p = prof(w.profile) || {}; const AC = p.color || '#ff5a1f';
  const W = 1080, H = 1920; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  try { await document.fonts.ready; } catch (e) {}
  const F = (wgt, sz, fam) => `${wgt} ${sz}px ${fam === 'c' ? 'Nunito, "Arial Narrow", sans-serif' : 'Nunito, Helvetica, Arial, sans-serif'}`;
  const ws = w.entries.flatMap(e => e.sets.filter(working).map(s => ({e, s})));
  const vol = ws.reduce((a, {e, s}) => a + setKg(e.ex, s, w.start, w.profile) * (s.r || 0), 0);
  const mins = Math.max(1, Math.round(((w.end || w.start) - w.start) / 60000));
  const prs = w.entries.reduce((a, e) => a + e.sets.filter(s => s.pr).length, 0);
  const f = fracSets([w]); const mx = Math.max(.01, ...Object.values(f));
  const top = Object.keys(f).filter(k => f[k] > 0).sort((a, b) => f[b] - f[a]).slice(0, 3).map(k => MUS[k]);
  const r = S.routines.find(x => x.id === w.routine);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#16171a'); bg.addColorStop(1, '#0c0d0f'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * .8, 520, 40, W * .8, 520, 700); glow.addColorStop(0, mixHex(AC, '#0c0d0f', .28)); glow.addColorStop(1, 'rgba(12,13,15,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  try { const sg = silOfW(w), S0 = sg && SIL[sg]; if (S0) { const [vx, vy, vw, vh] = S0.vb.split(' ').map(Number), sz = 660, sc = sz / Math.max(vw, vh); g.save(); g.translate(W - sz + 40 + (sz - vw * sc) / 2 - vx * sc, 300 - vy * sc); g.scale(sc, sc); S0.p.forEach(([k, d]) => { g.globalAlpha = [.06, .1, .32][k]; g.fillStyle = k === 2 ? AC : '#ffffff'; g.fill(new Path2D(d)); }); g.restore(); } } catch (e) { ErrLog.soft(e, 'silCard'); }
  g.fillStyle = AC; g.fillRect(0, 0, W, 14);
  const L = 80; let y = 250;
  g.fillStyle = AC; g.font = F(700, 46, 'c'); g.fillText('SPOTTER', L, y);
  g.fillStyle = '#9a9ca3'; g.font = F(500, 38, 'b'); g.textAlign = 'right'; g.fillText((p.name ? p.name + ' · ' : '') + new Date(w.start).toLocaleDateString('hr-HR', {day: 'numeric', month: 'long', year: 'numeric'}), W - L, y); g.textAlign = 'left';
  y += 120; g.fillStyle = '#f1efe9'; { const tt = (w.name || 'Trening').toUpperCase(); let fs = 108; g.font = F(700, fs, 'c'); while (fs > 56 && g.measureText(tt).width > W - 2 * L) { fs -= 4; g.font = F(700, fs, 'c'); } g.fillText(tt, L, y); }
  const sub = r && r.sub ? r.sub : top.join(' · ');
  if (sub) { y += 62; g.fillStyle = '#b9bbc1'; g.font = F(500, 42, 'b'); g.fillText(sub, L, y); }
  /* kondicijski trening (vlastita težina, vježbe na vrijeme, kardio, girje): umjesto kila ističe minute, serije, ponavljanja i vrijeme rada */
  const heavy = ws.filter(({e, s}) => !isTime(e.ex) && (s.w || 0) > 0).length, cmin = w.entries.reduce((a, e) => a + (e.cardio ? num(e.cardio.min) || 0 : 0), 0);
  const fit = ws.length > 0 && (vol < 1500 || heavy < ws.length * .4);
  const reps = ws.filter(({e}) => !isTime(e.ex)).reduce((a, {s}) => a + (s.r || 0), 0), secs = ws.filter(({e}) => isTime(e.ex)).reduce((a, {s}) => a + (s.r || 0), 0);
  const maxKg = Math.max(0, ...ws.map(({s}) => Math.max(num(s.kg) || 0, s.w || 0)));
  let tiles;
  if (fit) {
    y += 210; g.fillStyle = AC; g.font = F(700, 210, 'c'); g.fillText(String(mins), L - 6, y);
    y += 62; g.fillStyle = '#f1efe9'; g.font = F(600, 44, 'b'); g.fillText('minuta kondicijskog treninga', L, y);
    const extra = [cmin ? Math.round(cmin) + ' min kardija' : '', maxKg ? 'uteg do ' + fmt(maxKg) + ' kg' : '', new Set(w.entries.map(e => e.ex)).size + ' vježbi'].filter(Boolean).join(' · ');
    y += 70; g.fillStyle = '#b9bbc1'; g.font = F(500, 44, 'b'); g.fillText(extra, L, y);
    const mmss = t => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    y += 70; tiles = [[ws.length + '', 'serija'], [reps + '', 'ponavljanja'], secs ? [mmss(secs), 'na vrijeme'] : [prs + '', prs === 1 ? 'rekord' : 'rekorda']];
  } else {
  y += 210; g.fillStyle = AC; g.font = F(700, 210, 'c'); const vt = skR(vol, w.profile); g.fillText(vt, L - 6, y);
  y += 62; g.fillStyle = '#f1efe9'; g.font = F(600, 44, 'b'); g.fillText('ukupno dignuto', L, y);
  { const d0 = new Date(w.start); d0.setHours(0, 0, 0, 0); const hl = cardHighlight([w], d0.getTime(), d0.getTime() + 864e5, vol, w.id || w.start);
  if (hl) { g.font = F(700, 42, 'b'); g.fillStyle = /^(🏆|🎖)/.test(hl) ? AC : '#f1efe9'; wrapTxt(g, hl, W - 2 * L).forEach((ln, i) => { y += i ? 54 : 70; g.fillText(ln, L, y); }); } }
  y += 70; tiles = [[mins + '', 'minuta'], [ws.length + '', 'radnih serija'], [prs + '', prs === 1 ? 'rekord' : 'rekorda']]; }
  const tileHi = i => fit ? false : i === 2 && prs; const tw = (W - 2 * L - 40) / 3;
  tiles.forEach(([v, l], i) => { const x = L + i * (tw + 20); g.fillStyle = '#1b1c20'; g.beginPath(); g.roundRect ? g.roundRect(x, y, tw, 190, 28) : g.rect(x, y, tw, 190); g.fill(); g.fillStyle = tileHi(i) ? AC : '#f1efe9'; g.font = F(700, 96, 'c'); g.fillText(v, x + 32, y + 108); g.fillStyle = '#9a9ca3'; g.font = F(500, 34, 'b'); g.fillText(l, x + 32, y + 158); });
  y += 250;
  const [fr, bk] = await Promise.all([bodyImg('front', f, mx, AC), bodyImg('back', f, mx, AC)]);
  const bh = 500, bw = bh * 200 / 420; const cx = W / 2;
  if (fr) g.drawImage(fr, cx - bw - 50, y, bw, bh); if (bk) g.drawImage(bk, cx + 50, y, bw, bh);
  g.fillStyle = '#7d8088'; g.font = F(500, 30, 'b'); g.textAlign = 'center'; g.fillText('naprijed', cx - bw / 2 - 50, y + bh + 44); g.fillText('straga', cx + bw / 2 + 50, y + bh + 44); g.textAlign = 'left';
  y += bh + 96; heatLegend(g, F, W, y);
  y += 74;
  if (top.length) { g.fillStyle = '#9a9ca3'; g.font = F(500, 38, 'b'); const pre = 'Najviše rada: '; g.fillText(pre, L, y); g.fillStyle = '#f1efe9'; g.font = F(700, 38, 'b'); g.fillText(top.join(', '), L + g.measureText(pre).width, y); }
  const blob = await new Promise(res => c.toBlob(res, 'image/png')); const dt = w.date || dstr(new Date(w.start));
  let det = null; try { det = await workoutDetailImg(w); } catch (e) { ErrLog.soft(e, 'workoutDetailImg'); }
  showImages([{blob, label: 'Sažetak', filename: 'trening-' + dt + '.png'}].concat(det ? [{blob: det, label: 'Detalji', filename: 'trening-detalji-' + dt + '.png'}] : []), 'Slika treninga', 'Format za Instagram story. Gore biraš Sažetak ili Detalji (sve vježbe i serije). Na iPhoneu dugo pritisni sliku pa odaberi Spremi ili Podijeli.');
}
/* ---------- slika tjednog / mjesečnog sažetka (#10) ---------- */
function periodRange(kind, back) {
  const now = new Date();
  if (kind === 'week') { const a = weekStart(now); a.setDate(a.getDate() - 7 * back); const b = new Date(a); b.setDate(b.getDate() + 7); return [a, b]; }
  const a = new Date(now.getFullYear(), now.getMonth() - back, 1); return [a, new Date(a.getFullYear(), a.getMonth() + 1, 1)];
}
function periodStats(a, b) {
  const all = myW(); const ws = all.filter(w => w.start >= a.getTime() && w.start < b.getTime() && !w.test && !w.challenge);
  const sets = ws.reduce((x, w) => x + w.entries.reduce((y, e) => y + e.sets.filter(working).length, 0), 0);
  const vol = ws.reduce((x, w) => x + w.entries.reduce((y, e) => y + e.sets.filter(working).reduce((z, s) => z + setKg(e.ex, s, w.start, w.profile) * (s.r || 0), 0), 0), 0);
  const prs = ws.reduce((x, w) => x + w.entries.reduce((y, e) => y + e.sets.filter(s => s.pr).length, 0), 0);
  const mins = ws.reduce((x, w) => x + Math.max(0, Math.round(((w.end || w.start) - w.start) / 60000)), 0);
  const gains = []; new Set(ws.flatMap(w => w.entries.map(e => e.ex))).forEach(id => { if (isTime(id)) return; let before = 0, during = 0; all.forEach(w => w.entries.forEach(e => { if (e.ex !== id) return; const v = Math.max(0, ...e.sets.filter(working).map(s => e1s(e.ex, s, w.start, w.profile))); if (w.start < a.getTime()) before = Math.max(before, v); else if (w.start < b.getTime()) during = Math.max(during, v); })); if (before && during > before) gains.push([id, (during - before) / before * 100]); });
  gains.sort((p, q) => q[1] - p[1]);
  return {ws, n: ws.length, sets, vol, prs, mins, gains, f: fracSets(ws)};
}
const MONN = ['Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj', 'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac'];
async function periodCard(kind, back) {
  Usage.hit('img_' + kind);
  const [a, b] = periodRange(kind, back || 0); const pa = periodRange(kind, (back || 0) + 1);
  const A = periodStats(a, b), P = periodStats(pa[0], pa[1]); if (!A.n) { toast(kind === 'week' ? 'Ovaj tjedan još nema treninga' : 'Ovaj mjesec još nema treninga'); return; }
  const p = prof() || {}; const AC = p.color || COLORS[0];
  const W = 1080, H = 1920; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  try { await document.fonts.ready; } catch (e) {}
  const F = (wgt, sz, fam) => `${wgt} ${sz}px ${fam === 'c' ? 'Nunito, "Arial Narrow", sans-serif' : fam === 'm' ? 'Nunito, monospace' : 'Nunito, Helvetica, Arial, sans-serif'}`;
  g.fillStyle = '#0f1216'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 2; for (let x = 0; x <= W; x += 90) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y <= H; y += 90) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = AC; g.fillRect(0, 0, W, 14);
  const L = 80; let y = 230;
  g.fillStyle = AC; g.font = F(700, 46, 'c'); g.fillText('SPOTTER · ' + (kind === 'week' ? 'TJEDNI SAŽETAK' : 'MJESEČNI SAŽETAK'), L, y);
  y += 60; g.fillStyle = '#8b96a3'; g.font = F(500, 38, 'b'); g.fillText(p.name || '', L, y);
  const end = new Date(b); end.setDate(end.getDate() - 1);
  const title = kind === 'week' ? a.getDate() + '. ' + (a.getMonth() + 1) + '. – ' + end.getDate() + '. ' + (end.getMonth() + 1) + '.' : MONN[a.getMonth()].toUpperCase() + ' ' + a.getFullYear();
  y += 130; g.fillStyle = '#e8edf2'; g.font = F(700, 110, 'c'); g.fillText(title, L, y);
  y += 220; g.fillStyle = AC; { let fs = 170; g.font = F(600, fs, 'm'); while (fs > 90 && g.measureText(skR(A.vol)).width > W - 2 * L + 6) { fs -= 6; g.font = F(600, fs, 'm'); } } g.fillText(skR(A.vol), L - 6, y);
  y += 64; g.fillStyle = '#e8edf2'; g.font = F(600, 42, 'b'); g.fillText('ukupno dignuto', L, y);
  if (P.vol) { const d = Math.round((A.vol - P.vol) / P.vol * 100); g.fillStyle = d >= 0 ? '#33b864' : '#ff5c61'; g.font = F(600, 42, 'b'); g.textAlign = 'right'; g.fillText((d >= 0 ? '+' : '') + d + ' % od ' + (kind === 'week' ? 'prošlog tjedna' : 'prošlog mjeseca'), W - L, y); g.textAlign = 'left'; }
  { const hl = cardHighlight(A.ws, a.getTime(), b.getTime(), A.vol, kind + a.getTime()); if (hl) { g.font = F(700, 40, 'b'); g.fillStyle = /^(🏆|🎖)/.test(hl) ? AC : '#e8edf2'; wrapTxt(g, hl, W - 2 * L).forEach((ln, i) => { y += i ? 52 : 66; g.fillText(ln, L, y); }); } }
  y += 70; const GH = gymHist(); const tiles = [[A.n + '', 'treninga'], [A.sets + '', 'radnih serija'], [A.prs + '', A.prs === 1 ? 'rekord' : 'rekorda'], [Math.round(A.mins / 60 * 10) / 10 + '', 'sati'], [GH.streak + '', 'tjedana zaredom'], [lvlFrom(Object.values(xpTotals(myW())).reduce((x, z) => x + z, 0) / 5) + '', 'razina']];
  const tw = (W - 2 * L - 40) / 3;
  tiles.forEach(([v, l], i) => { const x = L + (i % 3) * (tw + 20), yy = y + Math.floor(i / 3) * 156; g.fillStyle = '#141920'; g.fillRect(x, yy, tw, 140); g.strokeStyle = '#2a323c'; g.lineWidth = 2; g.strokeRect(x, yy, tw, 140); g.fillStyle = i === 2 && A.prs ? AC : '#e8edf2'; g.font = F(600, 72, 'm'); g.fillText(v.replace('.', ','), x + 26, yy + 80); g.fillStyle = '#8b96a3'; g.font = F(500, 30, 'b'); g.fillText(l, x + 26, yy + 122); });
  y += 340;
  const top = Object.keys(A.f).filter(k => A.f[k] > 0).sort((x, z) => A.f[z] - A.f[x]).slice(0, 3).map(k => MUS[k]);
  const gN = Math.min(3, A.gains.length), need = 66 + (gN ? 36 + 54 * gN + 64 : 0) + (top.length ? 50 : 0) + 50;
  const mx = Math.max(.01, ...Object.values(A.f)); const [fr, bk] = await Promise.all([bodyImg('front', A.f, mx, AC), bodyImg('back', A.f, mx, AC)]);
  const bh = Math.max(300, Math.min(480, H - y - need)), bw = bh * 200 / 420, cx = W / 2; if (fr) g.drawImage(fr, cx - bw - 50, y, bw, bh); if (bk) g.drawImage(bk, cx + 50, y, bw, bh);
  y += bh + 66; heatLegend(g, F, W, y); y += 80;
  if (A.gains.length) { g.fillStyle = '#8b96a3'; g.font = F(500, 36, 'b'); g.fillText('Najveći napredak', L, y); A.gains.slice(0, 3).forEach(([id, gn]) => { y += 54; g.fillStyle = '#e8edf2'; g.font = F(600, 38, 'b'); let n = exName(id); while (g.measureText(n).width > W - 2 * L - 200 && n.length > 8) n = n.slice(0, -2); if (n !== exName(id)) n += '…'; g.fillText(n, L, y); g.fillStyle = AC; g.font = F(600, 38, 'm'); g.textAlign = 'right'; g.fillText('+' + Math.round(gn) + ' %', W - L, y); g.textAlign = 'left'; }); y += 70; }
  if (top.length && y < H - 30) { g.fillStyle = '#8b96a3'; g.font = F(500, 36, 'b'); const pre = 'Najviše rada: '; g.fillText(pre, L, y); g.fillStyle = '#e8edf2'; g.font = F(700, 36, 'b'); g.fillText(top.join(', '), L + g.measureText(pre).width, y); }
  const blob = await new Promise(res => c.toBlob(res, 'image/png')); const fn = 'spotter-' + (kind === 'week' ? 'tjedan-' : 'mjesec-') + dstr(a);
  let det = null; try { det = await periodDetail(kind, a, b, A); } catch (e) { ErrLog.soft(e, 'periodDetail'); }
  showImages([{blob, label: 'Sažetak', filename: fn + '.png'}].concat(det ? [{blob: det, label: 'Detalji', filename: fn + '-detalji.png'}] : []), kind === 'week' ? 'Slika tjedna' : 'Slika mjeseca', 'Format za Instagram story. Gore biraš Sažetak ili Detalji. Na iPhoneu dugo pritisni sliku pa odaberi Spremi ili Podijeli.');
}
/* ---------- avatar na cijelom zaslonu: otkrivanje izazova i kraj treninga ---------- */
const CH_IC = {legs: '🦵', core: '🧘', upper: '💪', mix: '⚡'};
const CH_EMO = {legs: {A: '🦵', B: '🦩', C: '🧱'}, core: {A: '🪲', B: '🐕', C: '🚴'}, upper: {A: '🧗', B: '⭐', C: '🥊'}};
const chEmo = (th, v) => (CH_EMO[th] || {})[v] || CH_IC[th] || '⚡';
function chDeck(kind, txt, sub) {
  const card = (x, y, r, cls, inner) => `<g transform="translate(${x} ${y}) rotate(${r} 34 46)" class="${cls}"><rect x="0" y="0" width="68" height="92" rx="12" fill="var(--acc)"/><rect x="0" y="0" width="68" height="92" rx="12" fill="url(#chg)"/><rect x="5" y="5" width="58" height="82" rx="9" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.5"/>${inner || ''}</g>`;
  const big = (t, sz) => `<text x="34" y="${sz > 30 ? 60 : 56}" text-anchor="middle" font-family="Nunito,system-ui,sans-serif" font-weight="900" font-size="${sz}" fill="#fff">${t}</text>`;
  const spark = '<g class="chsp" fill="#ffb020"><rect x="8" y="10" width="4" height="12" rx="2" transform="rotate(-30 10 16)"/><rect x="104" y="18" width="4" height="12" rx="2" transform="rotate(35 106 24)"/><rect x="112" y="80" width="12" height="4" rx="2"/><rect x="2" y="78" width="10" height="4" rx="2" transform="rotate(20 7 80)"/></g>';
  const defs = '<defs><linearGradient id="chg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient></defs>';
  let body;
  if (kind === 'q') body = card(14, 14, -14, 'c1') + card(30, 8, -4, 'c2') + card(46, 4, 8, 'c3', big('?', 44)) + spark;
  else if (kind === 'done') body = `<g transform="translate(30 6)"><rect width="68" height="92" rx="12" fill="var(--ok)"/><path d="M18 47 l11 11 l22 -24" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>` + spark;
  else body = `<g transform="translate(30 6)" class="c3">${card(0, 0, 0, '', `<text x="34" y="60" text-anchor="middle" font-size="40">${txt}</text>`)}</g>` + spark;
  return `<svg class="chdk" viewBox="0 0 128 104" width="128" height="104" aria-hidden="true">${defs}${body}</svg>`;
}
function avStage(build) {
  return new Promise(res => {
    const ov = document.createElement('div'); ov.className = 'avov' + (animRed() ? ' rm' : ''); ov.setAttribute('role', 'status');
    document.body.appendChild(ov); const home = null;
    let done = false; const end = () => { if (done) return; done = true; ov.classList.add('out'); setTimeout(() => { ov.remove(); if (home && home.isConnected) home.classList.remove('avaway'); res(); }, 220); };
    ov.onclick = end; build(ov, end);
  });
}
function chReveal(letter, theme) {
  return avStage((ov, end) => {
    const rm = animRed(), nm = (CH_FOCUS.find(f => f[0] === theme) || CH_FOCUS[0])[1], em = chEmo(theme, letter);
    ov.classList.add('crv');
    ov.innerHTML = `<div class="crv-t"><span>DNEVNI IZAZOV</span><b>${rm ? esc(nm) : 'Miješam karte…'}</b></div><div class="crv-d">${[0, 1, 2].map(i => `<div class="crv-c" style="z-index:${i}"><div class="b"><span>?</span></div><div class="f"><div class="e">${em}</div><b>${esc(nm)}</b><small>Tvoj današnji izazov</small></div><div class="sh"></div></div>`).join('')}</div><div class="crv-h">Dodirni za nastavak</div>`;
    const cs = [...ov.querySelectorAll('.crv-c')], tt = ov.querySelector('.crv-t b'); let k = 0; const T = [], at = (ms, f) => T.push(setTimeout(() => { if (ov.isConnected) f(); }, ms));
    const pick = 2, P = cs[pick];
    const flip = () => { P.style.transform = 'scale(1.25) rotateY(180deg)'; vib([20, 40, 30]); setTimeout(() => { P.classList.add('pop'); tt.textContent = nm; const r = P.getBoundingClientRect(); Fx.sparks(r.left + r.width / 2, r.top + r.height / 2, 46, [getAcc(), '#ffffff', '#f2b134']); ov.classList.add('chok'); }, rm ? 0 : 360); };
    if (rm) { cs.forEach((c, i) => { if (i !== pick) c.style.opacity = '0'; }); P.style.transition = 'none'; flip(); at(1800, end); return; }
    for (k = 0; k < 4; k++) { const kk = k; at(60 + kk * 170, () => { cs.forEach((c, i) => { const d = (kk % 2 ? 1 : -1) * (i - 1); c.style.transform = `translateX(${d * 38}px) rotate(${d * 6}deg) translateY(${-Math.abs(d) * 6}px)`; }); vib(12); }); }
    at(740, () => cs.forEach(c => { c.style.transform = ''; }));
    at(960, () => { tt.textContent = 'Tvoja karta je…'; cs.forEach((c, i) => { c.style.transform = `translateX(${(i - 1) * 92}px) translateY(${Math.abs(i - 1) * 14}px) rotate(${(i - 1) * 12}deg) scale(.82)`; }); });
    at(1660, () => { cs.forEach((c, i) => { if (i !== pick) { c.style.transition = 'transform .5s, opacity .4s'; c.style.opacity = '0'; c.style.transform += ' translateY(60px)'; } }); P.style.transform = 'translateY(-10px) scale(1.15)'; });
    at(2110, () => { P.style.transition = 'transform .75s cubic-bezier(.3,1.35,.4,1)'; flip(); });
    at(4600, end);
  });
}
/* ---------- dnevni izazov (uto/čet/sub, doma) ---------- */
const CH_DAYS = ['Nedjelja', 'Ponedjeljak', 'Utorak', 'Srijeda', 'Četvrtak', 'Petak', 'Subota'];
const CI = (ex, rmin, rmax) => ({ex, sets: 3, rmin, rmax, rest: 40, g: 'Krug'});
const CHT = {
  legs: [['A', [CI('bw_squat', 15, 25), CI('bw_rev_lunge', 8, 12), CI('glute_bridge', 12, 20), CI('plank', 30, 60)]],
      ['B', [CI('bw_split_squat', 8, 12), CI('sl_glute_bridge', 10, 15), CI('bw_calf', 15, 25), CI('dead_bug', 8, 12)]],
      ['C', [CI('wall_sit', 30, 60), CI('side_lunge', 8, 12), CI('hollow_hold', 20, 40), CI('sl_calf', 10, 15)]]],
  core: [['A', [CI('dead_bug', 8, 12), CI('side_plank', 20, 40), CI('ytw', 6, 10), CI('wgs', 5, 5)]],
      ['B', [CI('bird_dog', 8, 10), CI('hollow_hold', 20, 40), CI('wall_slide', 10, 15), CI('catcow', 60, 60)]],
      ['C', [CI('bicycle', 20, 30), CI('plank_tap', 10, 16), CI('superman', 10, 12), CI('hip9090', 5, 8)]]],
  upper: [['A', [CI('pushup', 8, 15), CI('superman', 10, 12), CI('crunch', 15, 20), CI('mclimb', 30, 30)]],
      ['B', [CI('pushup_close', 6, 12), CI('leg_raise_lying', 10, 15), CI('ytw', 6, 10), CI('jjacks', 40, 40)]],
      ['C', [CI('pushup_slow', 5, 10), CI('side_plank', 20, 40), CI('rev_crunch', 10, 15), CI('shadowbox', 45, 45)]]]
};
const chOn = () => { const p = prof(); return !!(p && p.chOn); };
const isChDay = d => chCfg().days.includes((d || new Date()).getDay());
function chTheme(dow) { const c = chCfg(); if (c.focus !== 'mix') return c.focus; const ds = c.days.slice().sort((a, b) => (a + 6) % 7 - (b + 6) % 7); const i = ds.indexOf(dow); return ['legs', 'core', 'upper'][(i < 0 ? 0 : i) % 3]; }
const chRounds = () => ({5: 1, 10: 2, 15: 3})[chCfg().min] || 3;
function dayWorkouts(d, pid) { const ds = dstr(d); return myW(pid).filter(w => (w.date || dstr(new Date(w.start))) === ds); }
function chStatus(d) { const ws = dayWorkouts(d); if (ws.some(w => w.challenge)) return 'ch'; if (ws.length) return 'gym'; return ''; }
const HOL_FIX = {'01-01': 'Nova godina', '01-06': 'Sveta tri kralja', '05-01': 'Praznik rada', '05-30': 'Dan državnosti', '06-22': 'Dan antifašističke borbe', '08-05': 'Dan pobjede', '08-15': 'Velika Gospa', '11-01': 'Svi sveti', '11-18': 'Dan sjećanja', '12-25': 'Božić', '12-26': 'Sveti Stjepan'};
function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da, 12); }
function holiday(d) {
  const k = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); if (HOL_FIX[k]) return HOL_FIX[k];
  const E = easter(d.getFullYear()); const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12) - E) / 864e5);
  return diff === 0 ? 'Uskrs' : diff === 1 ? 'Uskrsni ponedjeljak' : diff === 60 ? 'Tijelovo' : '';
}
const JOKERS = 2;
function chHist() {
  const p = prof() || {}; const out = {streak: 0, used: {}, days: []};
  if (!p.chStart) return out;
  const d = new Date(p.chStart); d.setHours(12, 0, 0, 0); const today = new Date(); today.setHours(12, 0, 0, 0);
  for (let i = 0; i < 800 && d <= today; i++, d.setDate(d.getDate() + 1)) {
    if (!isChDay(d)) continue;
    const st = chStatus(d); const isToday = d.getTime() === today.getTime(); const mk = d.getFullYear() + '-' + d.getMonth();
    if (st) { out.streak++; out.days.push([dstr(d), st]); continue; }
    if (isToday) continue;
    if (holiday(d) || onVac(d)) { out.days.push([dstr(d), 'hol']); continue; }
    if ((out.used[mk] || 0) < JOKERS) { out.used[mk] = (out.used[mk] || 0) + 1; out.days.push([dstr(d), 'joker']); continue; }
    out.streak = 0; out.days.push([dstr(d), 'miss']);
  }
  const now = new Date(); out.left = JOKERS - (out.used[now.getFullYear() + '-' + now.getMonth()] || 0);
  return out;
}
function chStreak() { return chHist().streak; }
function nextGymMuscles() {
  const t = new Date(); t.setDate(t.getDate() + 1);
  const r = planR().find(x => routineDay(x) === t.getDay());
  const m = new Set(); if (r) r.items.forEach(i => { const x = EX[i.ex]; if (x) x.p.forEach(k => m.add(k)); }); return m;
}
function chDraw() {
  const dow = new Date().getDay(); if (!isChDay()) return null; const vs = CHT[chTheme(dow)];
  const rec = recovery(); const nxt = nextGymMuscles(); const small = new Set(['abs', 'obliques', 'calves']);
  const score = items => items.reduce((a, it) => { const x = EX[it.ex]; if (!x) return a; return a + x.p.filter(m => !small.has(m)).reduce((b, m) => b + (100 - (rec[m] ?? 100)) + (nxt.has(m) ? 60 : 0), 0); }, 0);
  const sc = vs.map(([k, items]) => [k, score(items)]); const min = Math.min(...sc.map(x => x[1]));
  const ok = sc.filter(x => x[1] <= min + 15); return ok[Math.floor(Math.random() * ok.length)][0];
}
function chItems(dow, k) { const v = (CHT[chTheme(dow)] || []).find(x => x[0] === k); const n = chRounds(); return v ? v[1].map(i => Object.assign({}, i, {sets: n})) : []; }
function chNextDay() { const d = new Date(); for (let i = 1; i <= 7; i++) { d.setDate(d.getDate() + 1); if (isChDay(d)) return i === 1 ? 'sutra' : CH_DAYS[d.getDay()].toLowerCase(); } return ''; }
function chCardOld() {
  if (!chOn() || !isChDay()) return '';
  const p = prof(); const today = dstr(new Date()); const dow = new Date().getDay(); const st = chStatus(new Date()); const vac = onVac(new Date());
  const drawn = p.ch && p.ch.d === today ? p.ch.v : null; const H = chHist(); const streak = H.streak; const hol = holiday(new Date());
  const sk = `<span class="chs" data-tip="Izazova zaredom: odrađeni dani izazova bez prekida. Dan treninga u teretani također se računa.">${ico('flame', 14)} ${streak ? streak + ' ' + (streak % 10 === 1 && streak % 100 !== 11 ? 'izazov' : 'izazova') + ' zaredom' : 'Kreni u niz'}</span> <span class="chs" data-tip="${esc('Džokeri za izazov: ' + JOKERS + ' na mjesec. Ako propustiš dan izazova, džoker spasi niz. Ovaj mjesec ti je ostalo ' + H.left + '.')}">${ico('joker', 14)} ${H.left} ${H.left === 1 ? 'džoker' : 'džokera'}</span>`;
  const holTxt = hol ? `<p><b style="display:inline;font:inherit">${esc(hol)}</b> – danas se ne računa i niz je siguran. Ako ipak odradiš izazov, dobiješ bonus.</p>` : '';
  if (st) return `<div class="chc done"><div class="cht">Dnevni izazov · ${CH_DAYS[dow]}</div><b>✓ ${st === 'gym' ? 'Odrađeno u teretani' : 'Odrađeno'}</b>${sk}</div>`;
  if (S.active && S.active.challenge) return '';
  if (!drawn) return `<div class="chc"><div class="cht">Dnevni izazov · ${CH_DAYS[dow]}</div><b>${hol ? 'Sretan praznik!' : 'Jesi spreman?'}</b>${holTxt || (vac ? '<p>Na godišnjem si, danas se ne računa. Ako ipak želiš, izvuci izazov.</p>' : '<p>' + chCfg().min + ' min · doma · bez opreme · ' + esc((CH_FOCUS.find(f => f[0] === chTheme(dow)) || CH_FOCUS[0])[1].toLowerCase()) + '. Što izvučeš, to odradiš.</p>')}${sk}<button class="btn chb" id="chgo">Otkrij izazov</button></div>`;
  return `<div class="chc"><div class="cht">Dnevni izazov · ${CH_DAYS[dow]}</div><b>Izvučen je trening ${esc(drawn)}</b><p>${esc(chItems(dow, drawn).map(i => exName(i.ex)).join(' · '))}</p>${sk}<button class="btn chb" id="chstart">Započni izazov</button></div>`;
}
/* privremeno: nova kartica izazova i animacije samo za testere (Manuel), dok ne potvrdi */
function chCard() { return chCardNew(); }
function chCardNew() {
  if (!chOn() || !isChDay()) return '';
  const p = prof(); const today = dstr(new Date()); const dow = new Date().getDay(); const st = chStatus(new Date()); const vac = onVac(new Date());
  const drawn = p.ch && p.ch.d === today ? p.ch.v : null; const H = chHist(); const streak = H.streak; const hol = holiday(new Date()); const th = chTheme(dow), thN = (CH_FOCUS.find(f => f[0] === th) || CH_FOCUS[0])[1];
  const zar = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'izazov' : 'izazova') + ' zaredom';
  const sk = `<div class="chpl"><span class="chs fl" data-tip="Izazova zaredom: odrađeni dani izazova bez prekida. Dan treninga u teretani također se računa.">${ico('flame', 14)} ${streak ? zar(streak) : 'Započni niz'}</span><span class="chs" data-tip="${esc('Džokeri za izazov: ' + JOKERS + ' na mjesec. Ako propustiš dan izazova, džoker spasi niz. Ovaj mjesec ti je ostalo ' + H.left + '.')}">${ico('joker', 14)} ${H.left}</span></div>`;
  const head = (title, meta, deck) => `<div class="chx"><div class="chxl"><div class="cht">Dnevni izazov · ${CH_DAYS[dow]}</div><b>${title}</b>${meta ? `<p>${meta}</p>` : ''}</div>${deck}</div>`;
  if (st) { const nx = chNextDay(); return `<div class="chc chv done">${head(st === 'gym' ? 'Odrađeno u teretani!' : 'Odrađeno!', (streak ? zar(streak) + ' 🔥' : '') + (nx ? (streak ? ' · ' : '') + 'Sljedeći: ' + nx : ''), chDeck('done'))}</div>`; }
  if (S.active && S.active.challenge) return '';
  if (!drawn) {
    const meta = hol ? `<b style="display:inline;font:inherit;color:var(--ink)">${esc(hol)}</b>: danas se ne računa, niz je siguran. Odradiš li ipak, dobiješ bonus.` : vac ? 'Na godišnjem si, danas se ne računa. Ako ipak želiš, izvuci izazov.' : chCfg().min + ' min · Doma · Bez opreme · ' + esc(thN);
    return `<div class="chc chv">${head(hol ? 'Sretan praznik!' : 'Što te čeka danas?', meta, hol || vac ? `<div class="chhol" aria-hidden="true">${hol ? '🎁' : '☀️'}</div>` : chDeck('q'))}${sk}<button class="btn chb" id="chgo">Otkrij izazov <span aria-hidden="true">→</span></button></div>`;
  }
  const items = chItems(dow, drawn);
  return `<div class="chc chv">${head('Izazov: ' + esc(thN), chCfg().min + ' min · ' + chRounds() + (chRounds() === 1 ? ' krug' : ' kruga'), chDeck('l', chEmo(th, drawn)))}<div class="chex">${items.map(i => `<span>${esc(exName(i.ex))} <b>${i.rmin === i.rmax ? i.rmin : i.rmin + '–' + i.rmax}${isTime(i.ex) ? ' s' : ''}</b></span>`).join('')}</div>${sk}<button class="btn chb" id="chstart">Započni izazov <span aria-hidden="true">→</span></button></div>`;
}
function chStart() {
  const p = prof(); const dow = new Date().getDay(); if (!p.ch || p.ch.d !== dstr(new Date())) return;
  startWorkout(null, {items: chItems(dow, p.ch.v).map(i => Object.assign({}, i)), name: 'Dnevni izazov · ' + CH_DAYS[dow], challenge: true});
}
function bindCh() {
  const g = $('#chgo'); if (g) g.onclick = async () => {
    const p = prof(); const v = chDraw(); if (!v) return; const dow = new Date().getDay();
    p.ch = {d: dstr(new Date()), v}; await saveProf(p); render(); await chReveal(v, chTheme(dow));
    modal('Tvoj izazov · ' + ((CH_FOCUS.find(f => f[0] === chTheme(dow)) || CH_FOCUS[0])[1]), `<p class="sm mut" style="margin-top:0">${chRounds()} ${chRounds() === 1 ? 'krug' : 'kruga'}: sve 4 vježbe jedna za drugom, pa 40 s odmora. Sve serije 2–3 ponavljanja prije otkaza.</p>${chItems(dow, v).map(it => `<div class="mrow"><span class="n" style="flex:1;width:auto">${esc(exName(it.ex))}</span><span class="v" style="width:auto">${it.rmin === it.rmax ? it.rmin : it.rmin + '–' + it.rmax}${isTime(it.ex) ? ' s' : ''}</span></div>`).join('')}<div style="height:12px"></div><button class="btn p w" id="chgo2">Započni sad</button><p class="xs mut" style="text-align:center">Možeš i kasnije danas, izazov ostaje isti.</p>`, b => { b.querySelector('#chgo2').onclick = () => { closeModal(); chStart(); }; });
    render();
  };
  const s = $('#chstart'); if (s) s.onclick = chStart;
  const rs = $('#chreset'); if (rs) rs.onclick = async () => { const p = prof(); delete p.ch; await saveProf(p); toast('Izazov poništen, izvuci ga ponovno'); render(); };
}
/* ---------- partner start ---------- */
function pickPartner(cb) {
  const others = S.profiles.filter(p => p.id !== S.pid);
  if (!others.length) { toast('Prvo poveži partnera (tapni svoje ime gore desno)'); return; }
  if (others.length === 1) { cb(others[0].id); return; }
  modal('S kim treniraš?', `<div class="menu">${others.map(p => `<button data-pp="${esc(p.id)}"><span class="dot" style="display:inline-block;margin-right:8px;background:${esc(p.color)}"></span>${esc(p.name)}</button>`).join('')}</div>`, b => b.querySelectorAll('[data-pp]').forEach(x => x.onclick = () => { closeModal(); cb(x.dataset.pp); }));
}
function partnerLabel() { const o = S.profiles.filter(p => p.id !== S.pid); return o.length === 1 ? 'Zajedno (' + (o[0].name.length > 10 ? o[0].name.slice(0, 10) + '…' : o[0].name) + ')' : 'Zajednički trening'; }

/* ---------- quick 30 min ---------- */
function quickItems(r) {
  const units = []; const seen = new Set();
  r.items.forEach((it, i) => { if (it.opt || seen.has(i)) return; if (it.g) { const grp = r.items.map((x, k) => [x, k]).filter(([x]) => x.g === it.g && !x.opt); grp.forEach(([, k]) => seen.add(k)); units.push(grp.map(([x]) => x)); } else { seen.add(i); units.push([it]); } });
  const prio = units.map((u, i) => [u, i]).sort((a, b) => (b[0].some(x => x.warm) - a[0].some(x => x.warm)) || a[1] - b[1]);
  let tot = 0; const pick = [];
  prio.forEach(([u, i]) => { const comp = u.some(x => x.warm); const rest = comp ? 120 : 60; for (const sets of comp ? [Math.min(3, u[0].sets), 2] : [2]) { const cost = sets * (45 * u.length + rest); if (tot + cost <= 26 * 60) { tot += cost; pick.push([i, u.map(x => { const o = Object.assign({}, x, {sets: x.warm ? sets : Math.min(2, sets), rest}); delete o.max; return o; })]); break; } } });
  return pick.sort((a, b) => a[0] - b[0]).flatMap(([, u]) => u);
}

/* ---------- redizajn 17. 12. 2026: početni ekran, profil, postavke, Moj gym, ciljevi, odmor, izazov ---------- */
const COLN = ['Tirkizna', 'Narančasta', 'Plava', 'Ljubičasta', 'Limeta', 'Ružičasta', 'Žuta', 'Crvena'];
/* tekst u boji naglaska: u svijetloj temi potamni boju dok kontrast prema podlozi nije barem 4,6 : 1 (WCAG AA) */
function accText(hex) {
  if (document.documentElement.dataset.theme === 'dark') return hex;
  const rgb = h => [0, 2, 4].map(i => parseInt(h.replace('#', '').slice(i, i + 2), 16)), lum = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const a = rgb(hex), bg = lum(rgb('#f6ebdf')); let t = .72, c;
  for (; t > .2; t -= .03) { c = a.map(v => Math.round(v * t)); if ((bg + .05) / (lum(c) + .05) >= 4.6) break; }
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
const onCol = hex => { const h = String(hex || '').replace('#', ''); if (h.length !== 6) return '#0b0f12'; const c = [0, 2, 4].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); const L = .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; return L > .18 ? '#0b0f12' : '#ffffff'; };
const DAYF = ['Nedjelja', 'Ponedjeljak', 'Utorak', 'Srijeda', 'Četvrtak', 'Petak', 'Subota'];
const MONG = ['siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja', 'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca'];
const GOALS = [['mass', 'Mišićna masa'], ['str', 'Snaga'], ['cut', 'Gubitak masnoće'], ['fit', 'Kondicija i zdravlje'], ['keep', 'Održavanje']];
const goalsOf = p => p ? (p.goals && p.goals.length ? p.goals : p.goal ? [p.goal] : []) : [];
const IC = {share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.9l7.6-4.4M8.2 13.1l7.6 4.4"/>', 
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c.8-3.5 3.5-5 7-5s6.2 1.5 7 5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3.4 2.2 4 5"/>',
  id: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2.5"/><path d="M14 10h4M14 14h4"/>',
  msg: '<path d="M4 5h16v11H9l-5 4z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  out: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  body: '<circle cx="12" cy="4.5" r="2.2"/><path d="M6 8.5h12M12 8.5v6M9 21l3-6.5 3 6.5"/>',
  joker: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 8l3 3 3-3M12 11v6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  pen2: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
  home: '<path d="M3 11l9-7 9 7v9H3z"/><path d="M10 20v-5h4v5"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  wod: '<path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
  dumb: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
  disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/>',
  dl: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  flame: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.5-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'
};
Object.assign(IC, {x: '<path d="M6 6l12 12M18 6L6 18"/>', food: '<path d="M7 3v8a3 3 0 0 0 6 0V3M10 3v18M17 3c-2 2-2 6 0 8v10"/>', target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>', medal: '<path d="M8 3l2.5 6M16 3l-2.5 6"/><circle cx="12" cy="15" r="6"/><path d="M12 12.5v5"/>', camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', gift: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S10 9 12 9zM12 9c2-4 6-4 6-1.5S14 9 12 9z"/>'});
/* ikona u obojenom krugu (novi izgled 23. 12.: umjesto emojija u naslovima) */
const hic = (n, col, s) => `<span class="hic" style="--hc:${col}" aria-hidden="true">${IC[n] ? `<svg width="${s || 16}" height="${s || 16}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${IC[n]}</svg>` : ''}</span>`;
const medSvg = c => `<svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:-.15em"><path d="M7 1.5h3.5l1.5 6-3.5 1.2zM17 1.5h-3.5l-1.5 6 3.5 1.2z" fill="${c}" opacity=".55"/><circle cx="12" cy="15" r="7.2" fill="${c}"/><circle cx="12" cy="15" r="4.4" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1.6"/></svg>`;
const ico = (n, s) => `<svg width="${s || 18}" height="${s || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const mis = (id, icon, label, sub, cls) => `<button class="mi ${cls || ''}" id="${id}"><span class="ic">${ico(icon)}</span><span class="l">${label}${sub ? `<span class="exen">${sub}</span>` : ''}</span><span class="mut">${ico('chev', 16)}</span></button>`;
const mi = (id, icon, label, right, cls) => `<button class="mi ${cls || ''}" id="${id}"><span class="ic">${ico(icon)}</span><span class="l">${label}</span>${right ? `<span class="r">${right}</span>` : ''}<span class="mut">${ico('chev', 16)}</span></button>`;
/* veličina teksta: cijelo sučelje se poveća kao zoom preglednika (sve je u px), pamti se i lokalno za brzo pokretanje */
const TXT_Z = {n: 1, v: 1.12, x: 1.25};
function applyText(k) { k = k || ls.get('tl_txt', 'n'); ls.set('tl_txt', k); document.documentElement.style.zoom = TXT_Z[k] && TXT_Z[k] !== 1 ? TXT_Z[k] : ''; document.documentElement.classList.toggle('txt-v', k === 'v'); document.documentElement.classList.toggle('txt-x', k === 'x'); }
applyText();
function applyTheme(t) {
  t = t || ls.get('tl_theme', 'light'); ls.set('tl_theme', t);
  const d = t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
  document.documentElement.dataset.theme = d; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = d === 'dark' ? '#15171c' : '#fbf4ec';
}
/* pozadina iza kartica: Meke mrlje (zadano), Sjaj odozgo ili Crna; boja prati područje (--acc) */
const BG_OPT = [['mrlje', 'Meke mrlje'], ['sjaj', 'Sjaj odozgo'], ['crna', 'Čista']];
function applyBg(v) { const p = typeof prof === 'function' ? prof() : null; v = v || (p && p.bgs) || ls.get('tl_bg', 'mrlje'); if (!BG_OPT.some(o => o[0] === v)) v = 'mrlje'; ls.set('tl_bg', v); document.documentElement.dataset.bg = v; if (document.body && !document.getElementById('bgfx')) { const d = document.createElement('div'); d.id = 'bgfx'; d.setAttribute('aria-hidden', 'true'); document.body.prepend(d); } }
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { const p = prof(); if ((p && p.theme || ls.get('tl_theme', 'light')) === 'auto') applyTheme('auto'); }); } catch (e) {}
const okPhoto = v => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
function avatar(p, cls, id, badge) {
  const ini = ((p && p.name) || '?').trim().charAt(0).toUpperCase();
  return `<button class="${cls || 'av'}"${id ? ` id="${id}"` : ''} aria-label="Profil" style="border-color:${esc((p && p.color) || 'var(--acc)')}${p && !okPhoto(p.photo) && (cls || '').includes('avl') ? ';background:' + esc(p.color) + ';color:' + onCol(p.color) : ''}">${p && okPhoto(p.photo) ? `<img src="${p.photo}" alt="">` : esc(ini)}${badge ? `<span class="bd">${badge}</span>` : ''}</button>`;
}
const relShort = t => { const d = Math.round((new Date(new Date().toDateString()) - new Date(new Date(t).toDateString())) / 864e5); return d === 0 ? 'danas' : d === 1 ? 'jučer' : 'prije ' + d + ' d'; };
const ownR = () => myR().filter(r => Cloud.isMine('routines', r.id, r));
const estMin = r => Math.max(10, Math.round(r.items.filter(i => !i.opt).reduce((a, i) => a + (i.sets || 3) * (45 + (i.rest || 90)), 0) / 60 / 5) * 5);

/* ---------- vrijeme odmora (#13) ---------- */
function onVac(d, pid) { const p = prof(pid || S.pid) || {}; const s = dstr(d); return (p.vac || []).some(v => v.f <= s && s <= v.t); }
function vacWeek(k, pid) { let n = 0; const d = new Date(k); for (let i = 0; i < 7; i++) { const x = new Date(d); x.setDate(d.getDate() + i); if (onVac(x, pid)) n++; } return n >= 3; }

/* ---------- što je danas na redu ---------- */
function todayPick() {
  const ws = myW(); let own = ownR(); const now = new Date(); const dow = now.getDay(); const ord = d => (d + 6) % 7;
  const pf = (prof() || {}).planFolder;
  const today = dstr(now);
  /* privremeni plan (npr. Božićni tjedan) vrijedi tek od tjedna u kojem završava, ili od svog datuma 'from' */
  const tmpFrom = r => r.from || dstr(weekStart(pdate(r.until)));
  const tmp = tmpPlan(today);
  if (tmp.length) own = tmp; else { if (!pf) return {none: true}; own = pf.startsWith('partner:') ? myR().filter(r => !Cloud.isMine('routines', r.id, r) && !r.priv && !r.until && ownFolder(r) === pf.slice(8)) : own.filter(r => !r.until && ownFolder(r) === pf); if (!own.length) return {none: true, missing: planLabel(pf)}; }
  const wk = weekStart(now).getTime();
  const doneToday = ws.filter(w => (w.date || dstr(new Date(w.start))) === today && !w.challenge);
  const doneWeek = new Set(ws.filter(w => w.start >= wk).map(w => w.routine));
  const dated = own.filter(r => routineDay(r) != null);
  if (dated.length) {
    const t = dated.find(r => routineDay(r) === dow && !doneWeek.has(r.id));
    if (t && !doneToday.length) return {r: t, k: 'Danas na redu'};
    const nx = dated.filter(r => ord(routineDay(r)) > ord(dow) && !doneWeek.has(r.id)).sort((a, b) => ord(routineDay(a)) - ord(routineDay(b)))[0];
    if (nx) return {r: nx, k: 'Sljedeći trening · ' + DAYF[routineDay(nx)], done: doneToday.length > 0};
    { const nm = new Date(wk + 7 * 864e5), nt = tmpPlan(dstr(nm)).filter(r => !own.includes(r)); if (nt.length) { const f = nt.slice().sort((a, b) => (routineDay(a) == null ? 9 : ord(routineDay(a))) - (routineDay(b) == null ? 9 : ord(routineDay(b))) || (a.order || 0) - (b.order || 0))[0]; return {r: f, k: 'Sljedeći tjedan · ' + (routineDay(f) != null ? DAYF[routineDay(f)] : ownFolder(f)), done: doneToday.length > 0}; } }
    const first = dated.slice().sort((a, b) => ord(routineDay(a)) - ord(routineDay(b)))[0];
    return {r: first, k: 'Sljedeći tjedan · ' + DAYF[routineDay(first)], done: doneToday.length > 0};
  }
  const pool = own; if (!pool.length) return null;
  const last = r => (ws.find(w => w.routine === r.id) || {}).start || 0;
  return {r: pool.slice().sort((a, b) => last(a) - last(b))[0], k: 'Na redu', done: doneToday.length > 0};
}

/* ---------- početni ekran ---------- */
function renderTrain() {
  const rs = myR(), ws = myW(), p = prof();
  const wk = weekStart(new Date()).getTime(); const thisWeek = ws.filter(w => w.start >= wk && !w.challenge).length; const goal = weekGoal(wk, S.pid); const GH = gymHist();
  const lvl = lvlFrom(Object.values(xpTotals(ws)).reduce((a, b) => a + b, 0) / 5);
  const now = new Date();
  const resume = false && S.active && !S.active.open ? `<div class="banner"><b>Trening u tijeku: ${esc(S.active.name)}</b><div class="xs mut">Započet ${new Date(S.active.start).toLocaleTimeString('hr-HR', {hour: '2-digit', minute: '2-digit'})}</div><div class="row" style="margin-top:8px"><button class="btn p sm" id="resume">Nastavi</button><button class="btn sm d" id="discard">Odbaci</button></div></div>` : '';
  const TP = !S.active ? todayPick() : null;
  let today = '';
  if (TP && TP.none && isNewU() && !TP.missing) today = `<div class="card nustart"><b style="font-size:20px">Kako želiš krenuti?</b><div class="sm mut" style="margin:4px 0 12px">Odaberi plan pa ti ovdje svaki dan predložim trening na redu i koliko kila staviti.</div><button class="btn p w" id="nu_cat">Odaberi gotov plan <span style="font-weight:600;opacity:.85">· preporučeno</span></button><div class="row" style="margin-top:8px;flex-wrap:nowrap"><button class="btn sm" id="nu_own" style="flex:1">Složi svoj plan</button>${ownR().some(r => !r.until) ? '<button class="btn sm" id="pickplan" style="flex:1">Već imam plan</button>' : ''}</div><button class="tbf" id="nu_free">Samo želim krenuti s treningom</button></div>`;
  else if (TP && TP.none) today = `<div class="card"><b>Odaberi svoj tjedni plan</b><div class="sm mut" style="margin:4px 0 10px">${TP.missing ? 'Plan „' + esc(TP.missing) + '” više nema treninga. ' : ''}Označi plan koji pratiš pa ti ovdje svaki dan predložim trening na redu.</div><button class="btn p w" id="pickplan">Odaberi plan</button></div>`;
  else if (TP) { const r = TP.r; const last = ws.find(w => w.routine === r.id);
    const sg = silGroup(r.items.filter(i => !i.opt)); const sr = sg && sg !== 'cijelo' && !TP.done ? silRec(sg) : 100; const tired = sr < 70;
    today = `${TP.done ? '<div class="sm" style="margin:0 0 8px;color:var(--ok);font-weight:700">✓ Danas si odradio trening</div>' : ''}<div class="today${sg ? ' hsil' : ''}${tired ? ' tired' : ''}">${sg ? silSvg(sg, 'sbig') : ''}<button class="tq" data-rinfo="${esc(r.id)}" aria-label="Vježbe današnjeg treninga">?</button><div class="k">${esc(TP.k)}</div><div class="n">${esc(r.name)}</div>${r.sub ? `<div class="tpills">${r.sub.split(/\s*[·,]\s*/).filter(Boolean).slice(0, 5).map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}${(() => { const ps = progFolderOf(r); return ps ? `<div class="tprog">${esc('Tjedan ' + ps.wk + ' · ' + PH[ps.ph][0] + ': ' + PH[ps.ph][2])}</div>` : ''; })()}${tired ? `<div class="ttired" data-tip="${esc('Oporavak glavnih mišića ovog treninga prema zadnjim treninzima. Možeš trenirati, ali lakše ili s manje serija.')}">${esc(SIL_GEN[sg])} · ${Math.round(sr)} %</div>` : ''}
    <div class="m"><span>${(n => n + (n % 10 === 1 && n % 100 !== 11 ? ' vježba' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? ' vježbe' : ' vježbi'))(r.items.filter(i => !i.opt).length)}</span><i aria-hidden="true">·</i><span>≈ ${estMin(r)} min</span><i aria-hidden="true">·</i><span>${last ? 'zadnji put ' + relDay(last.start) : 'još nije odrađen'}</span></div>
    <button class="btn p w" data-start="${esc(r.id)}">Kreni</button>
    <div class="row" style="margin-top:8px">${S.profiles.length > 1 ? `<button class="btn sm" data-duo="${esc(r.id)}" style="flex:1">${esc(partnerLabel())}</button>` : `<button class="btn sm" data-bfill="${esc(r.id)}" style="flex:1">Upiši odrađen</button>`}<button class="btn sm" data-quick="${esc(r.id)}" style="flex:1">Imam 30 min</button></div>${S.profiles.length > 1 ? `<button class="tbf" data-bfill="${esc(r.id)}">Već odrađen? Upiši odrađen trening</button>` : ''}</div>`; }
  const strip = ringsCard(GH, lvl);
  const row = r => { if (S.editPlans && Cloud.isMine('routines', r.id, r)) return `<div class="rl"><span class="t"><b>${esc(r.name)}</b><span>${esc(r.sub || '')}</span></span><span class="ectl"><button class="btn sm" data-rmv="${esc(r.id)}" data-d="-1" aria-label="Trening gore">↑</button><button class="btn sm" data-rmv="${esc(r.id)}" data-d="1" aria-label="Trening dolje">↓</button><button class="btn sm" data-rmvf="${esc(r.id)}" aria-label="Premjesti u mapu">${ico('folder', 16)}</button><button class="btn sm" data-red="${esc(r.id)}" aria-label="Uredi trening">${ico('pen2', 16)}</button><button class="btn sm d" data-rdel="${esc(r.id)}" aria-label="Obriši trening">${ico('trash', 16)}</button></span></div>`;
    const last = ws.find(w => w.routine === r.id); const fav = (p.fav || []).includes(r.id); const isT = TP && TP.r && TP.r.id === r.id;
    return `<button class="rl" data-r="${esc(r.id)}"><span class="t"><b>${fav ? '<span style="color:var(--warm)">★</span> ' : ''}${esc(r.name)}</b><span>${esc(r.sub || r.items.filter(i => !i.opt).slice(0, 3).map(i => exName(i.ex)).join(', '))}</span></span><span class="w${isT ? ' on' : ''}">${last ? relShort(last.start) : ''}</span><span class="mut">${ico('chev', 16)}</span></button>`; };
  const lists = folderView(rs, row);
  const pend = ((S.pendingN || 0) + (S.fbN || 0)) || '';
  $('#app').innerHTML = `<div class="hello"><div style="flex:1"><div class="dt">${DAYF[now.getDay()]}, ${now.getDate()}. ${MONG[now.getMonth()]}</div><h1>Bok, ${esc(p.name)} <button class="betab" data-beta aria-label="Aplikacija je u razvoju: pošalji dojam ili grešku">BETA</button></h1></div><span id="obx" class="xs" data-tip="Promjene su spremljene na mobitelu i čekaju signal. Pošalju se same čim se veza vrati." style="${Outbox.count() ? '' : 'display:none;'}color:var(--mut)">⟳ ${Outbox.count()}</span>${S.offline ? '<span class="xs mut">offline</span>' : ''}${teamChip()}${gearBtn('train')}${avatar(p, 'av', 'pbtn', pend)}</div>
  <div class="wrap${S.homeEdit ? ' hedit' : ''}" style="padding-top:4px">${S.plansView ? '' : homeWidgets({strip, TP, today: resume + tmpOffer() + progCard() + today})}
  ${S.plansView || !lists ? `<div class="row" style="flex-wrap:nowrap;gap:10px;margin:${S.plansView ? '2px 0 10px' : '22px 0 4px'}">${S.plansView ? `<button class="btn sm" id="plback" aria-label="Natrag na početnu" style="min-width:44px">${ico('chev', 16).replace('<svg', '<svg style="transform:rotate(180deg)"')}</button>` : ''}<h2 style="margin:0;flex:1">${S.plansView ? 'Moji treninzi' : 'Moji planovi'}</h2>${lists ? `<button class="btn sm${S.editPlans ? ' p' : ''}" id="editplans">${S.editPlans ? 'Gotovo' : 'Uredi'}</button>` : ''}</div>${S.editPlans ? '<p class="xs mut" style="margin:0 0 8px">Strelicama mijenjaš redoslijed, mapa premješta trening, koš briše, zupčanik otvara postavke plana. Kvačica uz plan označava plan koji pratiš.</p><button class="btn w" id="newmap" style="margin:0 0 12px;display:flex;align-items:center;justify-content:center;gap:8px">' + ico('folder', 18) + ' Nova mapa</button>' : ''}${S.plansView && !S.editPlans && progOn() ? (progState() ? progCard() : '<button class="card prgc" id="prgnew"><span class="lbl2" style="color:#e0a21e">NOVO · PROGRAMI S TJEDNIMA</span><b class="prgt">Složi program od 6, 8 ili 12 tjedana</b><span class="xs mut">Za masu, snagu, gubitak masnoće ili kondiciju, 3, 4 ili 5 dana tjedno. Može i od tvog plana.</span></button>') : ''}${lists || '<div class="empty">Još nemaš spremljenih treninga. Dodirni + dolje za novi.</div>'}` : ''}</div>`;
  document.querySelectorAll('[data-r]').forEach(b => b.onclick = () => routineSheet(S.routines.find(r => r.id === b.dataset.r)));
  tilesBind();
  { const po = $('#prgo'); if (po) po.onclick = () => progDetail(); const pn = $('#prgnew'); if (pn) pn.onclick = () => progModal(); }
  document.querySelectorAll('[data-rinfo]').forEach(b => b.onclick = e => { e.stopPropagation(); routineSheet(S.routines.find(r => r.id === b.dataset.rinfo)); });
  { const pb = $('#plback'); if (pb) pb.onclick = () => { S.plansView = false; S.editPlans = false; render(); window.scrollTo(0, 0); }; }
  document.querySelectorAll('[data-rmvf]').forEach(b => b.onclick = () => moveModal(S.routines.find(r => r.id === b.dataset.rmvf)));
  { const nm = $('#newmap'); if (nm) nm.onclick = () => mapModal(); }
  document.querySelectorAll('[data-start]').forEach(b => b.onclick = () => { const r = S.routines.find(x => x.id === b.dataset.start), card = b.closest('.today'); if (!card || animRed() || b.dataset.go) return startWorkout(r); b.dataset.go = 1; card.classList.add('tgo'); vib(15); setTimeout(() => startWorkout(r), 420); });
  document.querySelectorAll('[data-duo]').forEach(b => b.onclick = () => { const r = S.routines.find(x => x.id === b.dataset.duo); pickPartner(pp => startWorkout(r, {partner: pp})); });
  document.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => quickModal(S.routines.find(x => x.id === b.dataset.quick)));
  document.querySelectorAll('[data-bfill]').forEach(b => b.onclick = () => backfillModal(b.dataset.bfill));
  teamBind(); bindFood(); bindHome(); { const wg = $('#wrapgo'); if (wg) wg.onclick = () => wrapModal(1); } { const gg = $('#gaingo'); if (gg) gg.onclick = () => { S.tab = 'prog'; render(); window.scrollTo(0, 0); }; }
  document.querySelectorAll('[data-fold]').forEach(b => b.onclick = () => { const st = ls.get('tl_fold', {}) || {}; const k = b.dataset.fold; st[k] = !foldOpen(k, st); ls.set('tl_fold', st); render(); });
  bindCoach(); bindCh();
  const pk = $('#pickplan'); if (pk) pk.onclick = planPicker;
  { const a = $('#nu_cat'); if (a) a.onclick = () => catalogModal(); const o = $('#nu_own'); if (o) o.onclick = () => groupModal(); const f = $('#nu_free'); if (f) f.onclick = () => startChooser(); }
  const ep = $('#editplans'); if (ep) ep.onclick = () => { S.editPlans = !S.editPlans; render(); };
  document.querySelectorAll('[data-plan]').forEach(b => b.onclick = async () => { const p = prof(); const k = b.dataset.plan; p.planFolder = p.planFolder === k ? null : k; await saveProf(p); toast(p.planFolder ? (k.startsWith('partner:') ? 'Pratiš plan „' + planLabel(k) + '”. Ako ga partner promijeni, mijenja se i tebi.' : k + ' je sad tvoj tjedni plan') : 'Nijedan plan nije označen'); render(); });
  document.querySelectorAll('[data-pmv]').forEach(b => b.onclick = async () => { const p = prof(); const keys = [...document.querySelectorAll('[data-plan]')].map(x => x.dataset.plan); const i = keys.indexOf(b.dataset.pmv), j = i + +b.dataset.d; if (i < 0 || j < 0 || j >= keys.length) return; [keys[i], keys[j]] = [keys[j], keys[i]]; p.planOrder = keys; await saveProf(p); render(); });
  document.querySelectorAll('[data-pdel]').forEach(b => b.onclick = () => { const k = b.dataset.pdel; const list = ownR().filter(r => ownFolder(r) === k).concat(S.routines.filter(r => canEditR(r) && r.until && ownFolder(r) === k)); const ids = [...new Set(list.map(r => r.id))];
    confirmBox('Obrisati plan „' + k + '”?', 'Briše se ' + ids.length + (ids.length === 1 ? ' trening' : ' treninga') + ' iz ovog plana. Odrađeni treninzi i povijest ostaju.', 'Obriši plan', async () => { const p = prof(); const old = S.routines.filter(x => ids.includes(x.id)), bk = {fav: (p.fav || []).slice(), planOrder: (p.planOrder || []).slice(), planFolder: p.planFolder}; for (const id of ids) { S.routines = S.routines.filter(x => x.id !== id); await Store.del('routines', id); } p.fav = (p.fav || []).filter(x => !ids.includes(x)); p.planOrder = (p.planOrder || []).filter(x => x !== k); if (p.planFolder === k) p.planFolder = null; await saveProf(p); render(); undoToast('Plan obrisan', async () => { for (const r of old) { const {id, ...d} = r; S.routines.push(r); await Store.put('routines', id, d); } Object.assign(p, bk); await saveProf(p); render(); }); }, true); });
  document.querySelectorAll('[data-rdel]').forEach(b => b.onclick = () => { const r = S.routines.find(x => x.id === b.dataset.rdel); if (!r) return; confirmBox('Obrisati trening „' + r.name + '”?', 'Odrađeni treninzi i povijest ostaju.', 'Obriši', async () => { S.routines = S.routines.filter(x => x.id !== r.id); await Store.del('routines', r.id); const p = prof(); const wasFav = (p.fav || []).includes(r.id); if (wasFav) { p.fav = p.fav.filter(x => x !== r.id); await saveProf(p); } render(); undoToast('Trening obrisan', async () => { const {id, ...d} = r; S.routines.push(r); await Store.put('routines', id, d); if (wasFav) { p.fav = [...(p.fav || []), id]; await saveProf(p); } render(); }); }, true); });
  document.querySelectorAll('[data-red]').forEach(b => b.onclick = () => editRoutine(S.routines.find(x => x.id === b.dataset.red)));
  document.querySelectorAll('[data-rmv]').forEach(b => b.onclick = async () => { const r = S.routines.find(x => x.id === b.dataset.rmv); if (!r) return; const sib = S.routines.filter(x => canEditR(x) && ownFolder(x) === ownFolder(r)).sort((a, c) => (a.order || 0) - (c.order || 0)); sib.forEach((x, n) => x.order = n); const i = sib.indexOf(r), j = i + +b.dataset.d; if (j < 0 || j >= sib.length) return; const o = sib[j]; [r.order, o.order] = [o.order, r.order]; for (const x of sib) { const {id, ...d} = x; await Store.put('routines', id, d); } render(); });
  bindAv();
  const gd = $('#guideok'); if (gd) gd.onclick = () => { ls.set('tl_guide_done', 1); render(); };
  const ci = $('#chintro'); if (ci) ci.onclick = () => chSettingsModal(true); const cn = $('#chno'); if (cn) cn.onclick = async () => { const p = prof(); p.chNo = true; await saveProf(p); toast('U redu. Izazov možeš uključiti u Postavkama.'); render(); };
  bindPushAsk(); const ig = $('#instgo'); if (ig) ig.onclick = installModal; const ino = $('#instno'); if (ino) ino.onclick = () => { ls.set('tl_inst_hide', Date.now() + 14 * 864e5); render(); };
  const rb = $('#resume'); if (rb) rb.onclick = () => { S.active.open = true; render(); window.scrollTo(0, 0); };
  const db2 = $('#discard'); if (db2) db2.onclick = () => confirmBox('Odbaci trening?', 'Ništa iz ovog treninga neće biti spremljeno.', 'Odbaci', discardActive, true);
}
function planPicker() {
  const p = prof(); const fs = [...new Set(ownR().filter(r => !r.until).map(ownFolder))].sort((a, b) => (a === MAIN_F ? -1 : b === MAIN_F ? 1 : a.localeCompare(b, 'hr')));
  modal('Moj tjedni plan', `<p class="sm mut" style="margin-top:0">Iz označenog plana kartica na početnoj predlaže trening na redu. Ako trening u nazivu ima dan (npr. „Ponedjeljak” ili „(pon)”), prijedlog prati dane; inače predlaže onaj koji najdulje nisi radio.</p>
  ${fs.map(f => `<button class="mi" data-pf="${esc(f)}"><span class="ic" style="${p.planFolder === f ? 'background:var(--acc);color:var(--on)' : ''}">${ico('list')}</span><span class="l">${esc(f)}<span class="exen">${ownR().filter(r => ownFolder(r) === f).length} treninga</span></span>${p.planFolder === f ? '<span class="r">odabran</span>' : ''}</button>`).join('') || '<p class="mut">Još nemaš spremljenih treninga.</p>'}
  ${(() => { const pf2 = [...new Set(myR().filter(r => !Cloud.isMine('routines', r.id, r) && !r.priv && !r.until && !ownFolder(r).startsWith(READY_P)).map(ownFolder))]; return pf2.map(f => { const k = 'partner:' + f; return `<button class="mi" data-pf="${esc(k)}"><span class="ic" style="${p.planFolder === k ? 'background:var(--acc);color:var(--on)' : ''}">${ico('users')}</span><span class="l">${esc(planLabel(k))}<span class="exen">partnerov plan · ${myR().filter(r => !Cloud.isMine('routines', r.id, r) && ownFolder(r) === f).length} treninga</span></span>${p.planFolder === k ? '<span class="r">odabran</span>' : ''}</button>`; }).join(''); })()}
  <button class="mi" data-pf=""><span class="ic">${ico('chev')}</span><span class="l">Bez plana<span class="exen">ne predlaži ništa</span></span>${!p.planFolder ? '<span class="r">odabrano</span>' : ''}</button>
  ${Cloud.partner ? `<label class="row sm" style="gap:10px;margin-top:14px;align-items:center;flex-wrap:nowrap"><input type="checkbox" id="pfsync" ${p.planSync ? 'checked' : ''} style="width:20px;height:20px"> Automatski preuzmi partnerove planove za praznike i posebne tjedne (npr. Božićni tjedan)</label>` : ''}`, b => {
    { const sy = b.querySelector('#pfsync'); if (sy) sy.onchange = async () => { p.planSync = sy.checked; await saveProf(p); toast(sy.checked ? 'Partnerovi posebni planovi preuzimat će se sami' : 'Za partnerove posebne planove pitat ću te na početnoj'); render(); }; }
    b.querySelectorAll('[data-pf]').forEach(x => x.onclick = async () => { p.planFolder = x.dataset.pf || null; await saveProf(p); closeModal(); toast(p.planFolder ? planLabel(p.planFolder) + ' je sad tvoj tjedni plan' : 'Bez plana: kartica neće predlagati trening'); render(); });
  });
}
/* početna: najviše jedna dodatna kartica, po važnosti (dogovor 18. 12.) */
function homeExtra() {
  const cands = [() => wrapCard(), () => chCard(), () => coachParts()[0] || '', () => weekReportCard(), () => introCard() ? '' : chIntroCard()];
  for (const f of cands) { const h = f(); if (h) return h; }
  return '';
}
function betaCard() { const p = prof(); if (!p || p.betaSeen || myW().filter(w => !w.challenge).length >= 4) return ''; /* 23. 12.: nakon 4 treninga se više ne prikazuje (rasterećenje početne) */ return `<div class="card" style="border:1.5px dashed var(--acc)"><div class="row" style="flex-wrap:nowrap;gap:8px"><span class="betab" style="pointer-events:none">BETA</span><b style="flex:1">Spotter je još u razvoju</b></div><div class="sm mut" style="margin:6px 0 10px">Svaka greška koju nađeš i svaka ideja stvarno se čita i često je u aplikaciji već sutra. Tipka <b>BETA</b> gore uvijek otvara slanje dojma.</div><div class="row"><button class="btn p sm" id="betago" style="flex:1">Pošalji dojam</button><button class="btn sm" id="betaok" style="flex:1">U redu</button></div></div>`; }
function introCard() { for (const f of [pushAskCard, guideCard, betaCard, installCard]) { const h = f(); if (h) return h; } return ''; }
function guideCard() {
  if (ls.get('tl_guide_done', 0)) return '';
  const p = prof() || {}; const ws = myW(); const st = [[!!p.planFolder, 'Imaš tjedni plan', 'Kartica gore predlaže trening na redu.'], [ws.some(w => !w.challenge && !w.cardio), 'Odradi prvi trening', 'Dodirni Kreni, za svaku seriju upiši težinu i ponavljanja pa ✓.'], [ws.filter(w => !w.challenge).length >= 2, 'Drugi trening: prati prijedlog', 'Spotter ti sad predlaže težinu za svaku seriju.']];
  if (st.every(x => x[0])) return '';
  return `<div class="card guide"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b>Prvi koraci</b><button class="xs mut gskip" id="guideok">Sakrij</button></div>${st.map(([d, a, b]) => `<div class="gst${d ? ' on' : ''}"><span class="ckc${d ? ' on' : ''}">${d ? '✓' : ''}</span><span><b>${a}</b>${d ? '' : `<span class="xs mut" style="display:block">${b}</span>`}</span></div>`).join('')}</div>`;
}
function guideCardOld() {
  if (ls.get('tl_guide_done', 0) || myW().length) return '';
  return `<div class="card"><b>Kako radi Spotter</b><ol style="padding-left:20px;margin:8px 0 10px">
  <li class="sm" style="margin-bottom:6px"><b>Plan</b> je grupa treninga za tjedan. Dobio si <b>${esc(MAIN_F)}</b>, a možeš složiti i svoj (+ › Novi tjedni plan).</li>
  <li class="sm" style="margin-bottom:6px">Dodirni trening pa <b>Započni</b>. Ili kreni bez plana preko +.</li>
  <li class="sm">Za svaku seriju upiši težinu i ponavljanja pa dodirni ✓. Sljedeći put Spotter predloži težinu.</li></ol><button class="btn sm w" id="guideok">Jasno</button></div>`;
}
function chIntroCard() {
  const p = prof(); if (!p || p.chOn || p.chNo) return '';
  return `<div class="chc"><div class="cht">Novo · Dnevni izazov</div><b>Kratki trening doma</b><p>5–15 minuta, bez opreme, u dane kad ne ideš u teretanu. Drži te u ritmu, a vježbe se biraju prema oporavku mišića.</p><div class="row"><button class="btn chb" id="chintro" style="flex:1;margin-top:4px">Uključi</button><button class="btn sm" id="chno" style="background:transparent;border:0;margin-top:4px">Ne zanima me</button></div></div>`;
}
function quickModal(r) {
  Usage.hit('quick30');
  const items = quickItems(r);
  modal('Imam 30 min', `<p class="sm">Iz treninga <b>${esc(r.name)}</b> zadržavam najvažnije vježbe: velike vježbe s 3 serije, ostale s 2 serije, uz kraći odmor. Neobavezne vježbe preskačem.</p>${items.map(it => `<div class="mrow"><span class="n" style="flex:1;width:auto">${esc(exName(it.ex))}</span><span class="v" style="width:auto">${it.sets} × ${it.rmin}–${it.rmax}</span></div>`).join('')}<div style="height:12px"></div><div class="row"><button class="btn p" id="qgo" style="flex:1">Započni</button>${S.profiles.length > 1 ? `<button class="btn" id="qgo2" style="flex:1">${esc(partnerLabel())}</button>` : ''}</div>`, m => { m.querySelector('#qgo').onclick = () => { closeModal(); startWorkout(r, {items, name: r.name + ' (30 min)', quick: true}); }; const q2 = m.querySelector('#qgo2'); if (q2) q2.onclick = () => pickPartner(pp => { closeModal(); startWorkout(r, {items, name: r.name + ' (30 min)', quick: true, partner: pp}); }); });
}
function routineSheet(r) {
  if (!r) return; Usage.hit('routine_sheet'); const p = prof(); const last = myW().find(w => w.routine === r.id); const fav = (p.fav || []).includes(r.id);
  const owner = !Cloud.isMine('routines', r.id, r) ? ((partnerProf() || {}).name || 'partner') : '';
  const fd = ownFolder(r); const isPlan = (p.planFolder || '') === fd;
  modal(r.name, `<p class="sm mut" style="margin-top:-6px">${esc(r.sub || '')}${owner ? ' · trening od: ' + esc(owner) : ''}</p><p class="xs mut" style="margin:-4px 0 10px">Trening iz plana <b>${esc(fd)}</b>${isPlan ? ' (tvoj tjedni plan)' : ''}</p>
  <div class="row xs mut" style="gap:14px;margin:0 0 10px"><span>${r.items.filter(i => !i.opt).length} vježbi</span><span>≈ ${estMin(r)} min</span><span>${last ? 'zadnji put ' + relDay(last.start) : 'još nije odrađen'}</span></div>
  <div class="card" style="padding:4px 12px">${r.items.map(i => `<div class="mrow" style="flex-wrap:wrap"><span class="n" style="flex:1;width:auto">${i.g ? `<span class="ssl">${esc(i.g)}</span>` : ''}${esc(exName(i.ex))}${i.opt ? ' <span class="xs mut">(neobavezno)</span>' : ''}</span><span class="v num" style="width:auto;font-size:13px">${i.sets} × ${i.rmin}–${i.rmax}${isTime(i.ex) ? ' s' : ''}</span></div>`).join('')}</div>
  <button class="btn p w" id="rsgo">Započni</button>
  ${r.wod ? '' : `<div class="row" style="margin-top:8px">${S.profiles.length > 1 ? `<button class="btn sm" id="rsduo" style="flex:1">${esc(partnerLabel())}</button>` : ''}<button class="btn sm" id="rsq" style="flex:1">Imam 30 min</button></div>`}`, b => {
    const hd = document.querySelector('#mod .hd'), mx = $('#mx');
    if (hd && mx) { const mk = (id, lab, html) => { const t = document.createElement('button'); t.className = 'x bk'; t.id = id; t.setAttribute('aria-label', lab); t.innerHTML = html; mx.before(t); return t; };
      mk('rsfav', fav ? 'Makni iz favorita' : 'Dodaj u favorite', `<span style="font-size:19px;line-height:1;color:${fav ? 'var(--warm)' : 'inherit'}">${fav ? '★' : '☆'}</span>`).onclick = async () => { const f = (p.fav || []).slice(); const i = f.indexOf(r.id); if (i >= 0) f.splice(i, 1); else f.push(r.id); p.fav = f; await saveProf(p); toast(i >= 0 ? 'Maknuto iz favorita' : 'Dodano u favorite ★'); render(); routineSheet(r); };
      mk('rsmore', 'Više mogućnosti', '<span style="font-size:20px;line-height:1;font-weight:900">⋯</span>').onclick = () => routineMore(r); }
    b.querySelector('#rsgo').onclick = () => { closeModal(); startWorkout(r); };
    const d = b.querySelector('#rsduo'); if (d) d.onclick = () => pickPartner(pp => { closeModal(); startWorkout(r, {partner: pp}); });
    const rq = b.querySelector('#rsq'); if (rq) rq.onclick = () => quickModal(r);
  });
}
/* ⋯ uz trening: sve rjeđe radnje na jednom mjestu */
function routineMore(r) {
  const p = prof(); const owner = !Cloud.isMine('routines', r.id, r); const fd = ownFolder(r); const isPlan = (p.planFolder || '') === fd;
  modal(r.name, `<div class="sgrp">${mis('rm_bf', 'check', 'Upiši kao odrađen', 'za trening odrađen bez aplikacije')}${canEditR(r) ? mis('rm_ed', 'list', 'Uredi trening', 'vježbe, serije, odmori') : ''}${!owner && !isPlan && !r.until ? mis('rm_plan', 'cal', 'Postavi kao moj tjedni plan', fd) : ''}${!owner ? mis('rm_ps', 'gear', 'Postavke plana', 'drop, jači ili lakši tjedan') : ''}${mis('rm_sh1', 'share', 'Podijeli trening', 'poveznica, primatelj dobije kopiju')}${mis('rm_sh2', 'share', 'Podijeli cijeli plan', fd.startsWith(READY_P) ? fd.slice(READY_P.length) : fd)}</div>
  <button class="btn w" id="rm_bk" style="margin-top:12px">Natrag na trening</button>`, b => {
    b.querySelector('#rm_bf').onclick = () => backfillModal(r.id);
    const e = b.querySelector('#rm_ed'); if (e) e.onclick = () => editRoutine(r);
    const sp = b.querySelector('#rm_plan'); if (sp) sp.onclick = async () => { p.planFolder = fd; await saveProf(p); closeModal(); toast(fd + ' je sad tvoj tjedni plan'); render(); };
    const ps = b.querySelector('#rm_ps'); if (ps) ps.onclick = () => planSettings(fd);
    b.querySelector('#rm_sh1').onclick = () => shareRoutines([r], r.name, 'routine');
    b.querySelector('#rm_sh2').onclick = () => { const list = S.routines.filter(x => x.profile === r.profile && ownFolder(x) === fd).sort((a, c) => (a.order || 0) - (c.order || 0)); shareRoutines(list, fd.startsWith(READY_P) ? fd.slice(READY_P.length) : fd, 'plan'); };
    b.querySelector('#rm_bk').onclick = () => routineSheet(r);
  });
}
function plusMenu() {
  const TP = !S.active ? todayPick() : null, tr = TP && TP.r && !TP.done ? TP.r : null;
  const tile = (id, ic, l, sub) => `<button class="pmt" id="${id}"><span class="ic">${ico(ic, 22)}</span><b>${l}</b><span class="xs mut">${sub}</span></button>`;
  modal('Dodaj', `<div class="pmg">${tile('pmk', 'play', S.active ? 'Nastavi trening' : 'Kreni trening', S.active ? esc(S.active.name) : tr ? esc(tr.name) : 'odaberi kako')}${Food.on() ? tile('pmf', 'list', 'Hrana', 'obrok ili barkod') : ''}${tile('pm7', 'heart', 'Kardio', 'trčanje, bicikl…')}</div>
  <button class="btn w" id="pmmore" style="margin-top:12px">${S.pmMore ? 'Manje' : 'Više'}</button>
  <div id="pmrest" style="${S.pmMore ? '' : 'display:none'}">${tr || S.active ? mis('pm1', 'play', 'Prazan trening', 'kreni i dodaj vježbe usput') : ''}${mis('pm5', 'pen', 'Upiši odrađen trening', 'zaboravio si upisati')}${mis('pm8', 'wod', 'Cross trening (WOD)', 'AMRAP, EMOM, na vrijeme')}${mis('pm2', 'list', 'Novi trening', 'složi trening koji ćeš ponavljati')}${mis('pm3', 'folder', 'Novi tjedni plan', 'grupa treninga')}${mis('pm9', 'book', 'Gotovi planovi', 'za svaki cilj i kod kuće')}${progOn() ? mis('pm10', 'target', 'Programi s tjednima', '6, 8 ili 12 tjedana do cilja') : ''}${mis('pm4', 'bolt', 'Dodatni dan', 'trening za najodmornije mišiće')}${mis('pm6', 'gauge', 'Test dan', 'izmjeri koliko najviše dižeš')}</div>`, b => {
    b.querySelector('#pmk').onclick = () => { if (S.active) { closeModal(); S.active.open = true; render(); return; } if (!tr) { startChooser(); return; } closeModal(); startWorkout(tr); };
    b.querySelector('#pmmore').onclick = () => { S.pmMore = !S.pmMore; b.querySelector('#pmrest').style.display = S.pmMore ? '' : 'none'; b.querySelector('#pmmore').textContent = S.pmMore ? 'Manje' : 'Više'; };
    const p1 = b.querySelector('#pm1'); if (p1) p1.onclick = () => { closeModal(); startWorkout(null); };
    b.querySelector('#pm2').onclick = () => editRoutine(null);
    b.querySelector('#pm3').onclick = () => groupModal();
    b.querySelector('#pm4').onclick = () => extraDayModal();
    b.querySelector('#pm7').onclick = () => cardioModal();
    const pf = b.querySelector('#pmf'); if (pf) pf.onclick = async () => { if (!Food.ok) { try { await Food.load(); } catch (e) { toast('Nije se učitalo, provjeri signal'); return; } } foodAdd(dstr(new Date()), mealNow()); };
    b.querySelector('#pm8').onclick = () => wodModal();
    b.querySelector('#pm9').onclick = () => catalogModal();
    { const x = b.querySelector('#pm10'); if (x) x.onclick = () => progModal(); }
    b.querySelector('#pm5').onclick = () => backfillModal();
    b.querySelector('#pm6').onclick = () => { closeModal(); testDay(); };
  });
}

/* ---------- izbornik profila (#36) ---------- */
function socSub() { const pp = partnerProf(), T = Team.st; const a = []; a.push(Cloud.partner ? 'partner ' + (pp ? pp.name : 'povezan') : 'partner'); a.push(T && T.team ? 'tim ' + T.team.name : 'tim'); if (T && T.invites && T.invites.length) return '<span style="color:var(--fail)">poziv u tim</span>'; return esc(a.join(' · ') + ' · pozovi'); }
function socialModal() {
  const pp = partnerProf(), T = Team.st;
  modal('Društvo', `<p class="xs mut" style="margin-top:0">Ljudi s kojima treniraš i natječeš se.</p><div>${mis('so_ptn', 'users', 'Partner', Cloud.partner ? 'povezan: ' + esc(pp ? pp.name : '') + ' · zajednički treninzi i upis za oboje' : 'poveži nekoga s kim treniraš: jedan mobitel upisuje za oboje')}${mis('so_team', 'trophy', 'Tim', T && T.team ? esc(T.team.name) + ' · tjedni poredak' : (T && T.invites && T.invites.length ? '<span style="color:var(--fail)">imaš poziv u tim</span>' : 'natjecanje u bodovima, do 10 ljudi'))}${mis('so_inv', 'share', 'Pozovi prijatelja', 'poveznica na Spotter, ulazi bez čekanja')}</div>
  <button class="btn w" id="so_bk" style="margin-top:12px">Natrag</button>`, b => {
    b.querySelector('#so_ptn').onclick = () => partnerModal(); b.querySelector('#so_team').onclick = () => teamModal(); b.querySelector('#so_inv').onclick = () => inviteModal(); b.querySelector('#so_bk').onclick = () => profileMenu();
  });
}
/* ---------- vodič kroz aplikaciju (5 koraka, istaknuti dio + oblačić) ---------- */
const TOUR_BETA = ['910fe0cf-6abf-432e-8308-c2585e813054'];
const tourOn = () => true; // 20. 12. 23:15 Manuel: svima (TOUR_BETA ostaje za buduće probe)
const TOUR = [
  ['.today', 'Ovo je tvoj današnji trening', 'Spotter ga bira iz tvog tjednog plana. Stisni <b>Kreni</b> i za svaku seriju dobiješ prijedlog kile. Ako si već trenirao bez mobitela, <b>Upiši odrađen</b>.'],
  ['#navplus', 'Tipka + je za sve novo', '<b>Kreni trening</b>, upiši <b>hranu</b> ili <b>kardio</b>. Pod <b>Više</b> su gotovi planovi, cross trening (WOD), novi plan i upis treninga koji si već odradio.'],
  ['#nav', 'Prehrana, Tijelo i Napredak', '<b>Prehrana</b>: kalorije, proteini i skeniranje barkoda. <b>Tijelo</b>: mišići u bojama i koliko su se oporavili. <b>Napredak</b>: grafovi, rekordi, razine i povijest treninga.'],
  ['#avcard, .chc', 'Avatar i dnevni izazov', 'Tvoj <b>avatar</b> raste s treninzima, hvali te i daje savjete (dodirni ga). <b>Dnevni izazov</b> je 10 minuta doma za dane bez teretane, uključuješ ga u Postavkama.'],
  ['#pbtn', 'Profil i postavke', 'Ovdje su <b>Moj gym</b> (tvoja oprema i kile), <b>obavijesti</b>, <b>tim i partner</b>, <b>pozovi prijatelja</b> i <b>Pomoć i vodič</b>, gdje ovaj vodič možeš pokrenuti ponovno.']
];
/* opći vodič: zatamni ekran, istakni dio, oblačić s koracima (koristi ga i vodič kroz aplikaciju i savjeti za prvi put) */
function coachRun(steps, o) {
  o = o || {}; if (document.querySelector('.tour')) return; let i = 0;
  const ov = document.createElement('div'); ov.className = 'tour'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); document.body.appendChild(ov);
  const vis = el => el && el.getClientRects().length && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
  const done = async skipped => { ov.remove(); window.removeEventListener('resize', draw); if (o.onDone) await o.onDone(skipped); };
  const draw = () => {
    const st = steps[i]; let el = null; for (const sel of st[0].split(',')) { el = [...document.querySelectorAll(sel.trim())].find(vis) || null; if (el) break; }
    if (!el) { if (i < steps.length - 1) { i++; return draw(); } return done(false); }
    const r0 = el.getBoundingClientRect(); if ((r0.top < 70 || r0.bottom > innerHeight - 90) && getComputedStyle(el).position !== 'fixed' && !el.closest('#nav,.timer')) { el.scrollIntoView({block: r0.height > innerHeight * .5 ? 'start' : 'center'}); }
    const r = el.getBoundingClientRect(), pad = 6, br = Math.min(28, parseFloat(getComputedStyle(el).borderRadius) + pad || 18);
    const n = steps.length, last = i === n - 1, dots = n > 1 ? steps.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'pa' : ''}"></i>`).join('') : '';
    ov.innerHTML = `<div class="tour-hole" style="left:${r.left - pad}px;top:${Math.max(0, r.top - pad)}px;width:${r.width + pad * 2}px;height:${Math.min(r.height + pad * 2, innerHeight)}px;border-radius:${br}px"></div>
      <div class="tour-tip"><div class="tour-d">${dots}<span>${n > 1 ? (i + 1) + ' od ' + n : (o.kicker || 'Savjet')}</span></div><h2>${st[1]}</h2><p>${st[2]}</p>
      <div class="row" style="gap:10px;flex-wrap:nowrap">${last ? '' : '<button class="btn" id="tr_skip" style="flex:1">Preskoči</button>'}<button class="btn p" id="tr_next" style="flex:1">${last ? (o.lastLabel ? o.lastLabel() : 'Jasno') : 'Dalje'}</button></div></div>`;
    const tip = ov.querySelector('.tour-tip'), th = tip.offsetHeight, below = r.bottom + pad + 16, above = r.top - pad - 16 - th;
    const top = (innerHeight - below >= th + 12) && r.top < innerHeight / 2 ? below : above >= 12 ? above : (innerHeight - below >= th + 12 ? below : Math.max(12, Math.min(innerHeight - th - 12, below)));
    tip.style.top = top + 'px'; tip.classList.add(top > r.top ? 'dn' : 'up'); if (top < r.bottom && top + th > r.top) tip.classList.add('noar'); tip.style.setProperty('--ax', Math.max(28, Math.min(innerWidth - 44, r.left + r.width / 2) - tip.getBoundingClientRect().left) + 'px');
    const nx = ov.querySelector('#tr_next'); nx.focus(); nx.onclick = () => { if (last) return done(false); i++; draw(); };
    const sk = ov.querySelector('#tr_skip'); if (sk) sk.onclick = () => done(true);
  };
  window.addEventListener('resize', draw); setTimeout(draw, 60);
}
function tourStart(force) {
  if (document.querySelector('.tour')) return; if (S.tab !== 'train') { S.tab = 'train'; render(); }
  closeModal(); window.scrollTo(0, 0); Usage.hit('tour');
  coachRun(TOUR, {lastLabel: () => myW().length ? 'Gotovo' : 'Kreni s prvim treningom', onDone: async () => { const p = prof(); if (p && !p.tourDone) { p.tourDone = Date.now(); await saveProf(p); } }});
}
/* savjeti za prvi put: svaki se pokaže jednom (p.tips), mogu se isključiti (p.tipsOff) i vratiti u Pomoći */
const TIPS = {
  wo: [['.fsteps, .pgrid', 'Upiši težinu i ponavljanja', 'Tipkama − i + mijenjaš kilu i ponavljanja. <b>Prvi put</b> uzmi kilu s kojom možeš 10–12 ponavljanja, a zadnja 2 su teška. Idući put Spotter sam predloži kilu.'],
    ['.fgo', 'Serija gotova', 'Kad odradiš seriju, dodirni ovdje. Odmor se pokrene sam, a onda ideš na sljedeću seriju.'],
    ['.schips', 'Sve serije vježbe', 'Ovdje su sve serije. <b>Dodir</b> na odrađenu seriju je ispravlja, <b>dugi pritisak</b> mijenja vrstu (zagrijavanje, do otkaza…) ili je briše.'],
    ['[data-view]', 'Fokus ili Tablica', '<b>Fokus</b> pokazuje jednu seriju s velikim tipkama, <b>Tablica</b> sve serije odjednom. Biraj kako ti je lakše.'],
    ['#wfin', 'Kraj treninga', 'Kad sve odradiš, dodirni <b>Završi</b>. Trening se sprema, a dobiješ sažetak, rekorde i bodove.']],
  red: [['.ed .g', 'Ponavljanja i odmor', 'Raspon ponavljanja (npr. 8–12) i odmor između serija u sekundama. Spotter prema tome predlaže kilu.'],
    ['.sets2', 'Serije', 'Svaki red je jedna serija. Dodir na „Radna” mijenja vrstu: do otkaza ili drop set. „+ Serija” dodaje novu.'],
    ['.ed [data-sw]', 'Zamijeni vježbu', '⇄ mijenja vježbu za drugu koja radi iste mišiće, npr. kad nemaš tu spravu.'],
    ['#radd', 'Dodaj vježbu', 'Dodaj još vježbi. Superset (dvije vježbe jedna za drugom) složiš tako da im daš isto slovo, npr. A.'],
    ['#rsave', 'Spremi', 'Na kraju spremi. Trening se pojavljuje u planu i možeš ga pokrenuti s početne.']],
  food: [['.fsc', 'Koliko je ostalo', 'Krug pokazuje koliko si pojeo i koliko je ostalo do cilja. Crveno su kalorije potrošene treningom.'],
    ['.fmplus', 'Dodaj hranu', 'Plus uz obrok otvara tražilicu i <b>skener barkoda</b>. Porcije su već izračunate, npr. 1 jabuka ili 1 kriška.'],
    ['.fmc', 'Ispravi ili obriši', 'Dodir na obrok otvara popis. Stavku <b>dodirni</b> za ispravak, a <b>povuci ulijevo</b> za brisanje.'],
    ['#fdgoal', 'Ciljevi', 'Ovdje upisuješ cilj kalorija i proteina. Spotter ti okvirno predloži koliko, prema tvom cilju.']],
  body: [['#app .seg', 'Tri pogleda', '<b>Ovaj tjedan</b>: koliko si koji mišić radio. <b>Oporavak</b>: koji su mišići spremni. <b>Razine</b>: napredak po skupinama.'],
    ['.bfig', 'Mišići u bojama', 'Što je mišić tamniji, to je više radio. Dodirni mišić za detalje i prijedlog vježbi.']],
  prog: [['.seg4', 'Napredak', '<b>Snaga</b> po vježbama, <b>Kardio</b>, <b>Povijest</b> svih treninga i <b>Usporedba</b> s partnerom.'],
    ['.scc', 'Spotter skor', 'Jedan broj od 0 do 100 za tvoju snagu u odnosu na tjelesnu težinu. Raste kako jačaš.'],
    ['#pq2, .pick', 'Svaka vježba', 'Dodirni vježbu za graf napretka, rekorde i procijenjeni maksimum.']],
  wod: [['.wfg', 'Format', '<b>AMRAP</b>: što više krugova u zadanom vremenu. <b>EMOM</b>: na početku svake minute. <b>For Time</b>: što brže. Dodirni „?” za više.'],
    ['[data-wl]', 'Ponavljanja po krugu', 'Kod AMRAP-a i krugova ponavljanja mogu i <b>rasti</b> svaki krug (+početno ili ×2).'],
    ['#wd_go', 'Kreni', 'Sat odbrojava, a „+1 krug” broji krugove. Na kraju upišeš rezultat.']],
  gym: [['#mb .sgrp, #mb .card', 'Tvoja oprema', 'Označi što tvoj gym ima. Spotter onda predlaže samo vježbe za koje imaš opremu, a kod „Sprava zauzeta” nudi zamjene.']]
};
const tipsOn = () => { const p = prof(); return !!p && !p.tipsOff; };
const tipSeen = id => { const p = prof() || {}; return !!((p.tips || {})[id] || (ls.get('tl_tips', {}) || {})[id]); };
async function tipMark(id) { const l = ls.get('tl_tips', {}) || {}; l[id] = 1; ls.set('tl_tips', l); const p = prof(); if (p) { p.tips = Object.assign({}, p.tips || {}); p.tips[id] = Date.now(); await saveProf(p); } }
function tipMaybe(id, delay, inModal) {
  const p = prof(); if (!p || !tipsOn() || tipSeen(id) || !p.tourDone && tourOn() && !S.active || !TIPS[id]) return;
  clearTimeout(S.tipT); S.tipT = setTimeout(() => { if (!tipsOn() || tipSeen(id) || document.querySelector('.tour, .avov, #rest') || (!inModal && document.querySelector('#mod .sheet'))) return; tipMark(id); if (id === 'wo') ls.set('tl_tip_wo', 1); Usage.hit('tip_' + id); coachRun(TIPS[id], {kicker: 'Prvi put'}); }, delay || 700);
}
function tourMaybe() {
  const p = prof(); if (!p || p.tourDone || !tourOn() || S.active || S.tab !== 'train' || document.querySelector('#mod .sheet, .tour, .avov')) return;
  clearTimeout(S.tourT); S.tourT = setTimeout(() => { const q = prof(); if (q && !q.tourDone && S.tab === 'train' && !S.active && !document.querySelector('#mod .sheet, .tour, .avov')) tourStart(); }, 900);
}
function helpModal() {
  modal('Pomoć i vodič', `<div>${mis('hp_eq', 'dumb', 'Sprave i vježbe', 'kako se namješta, mišići, česte greške')}${mis('hp_gl', 'book', 'Rječnik pojmova', 'serija, drop set, RPE, deload, AMRAP…')}${mis('hp_new', 'star', 'Što je novo', 'zadnje promjene u aplikaciji')}${tourOn() ? mis('hp_tour', 'play', 'Prođi vodič ponovno', '5 koraka kroz aplikaciju') : ''}<div class="mi" style="cursor:default"><span class="ic">${ico('bolt')}</span><span class="l">Savjeti za prvi put<span class="exen">kratki vodič kad prvi put otvoriš trening, prehranu, WOD…</span></span><button class="tgl${tipsOn() ? ' on' : ''}" id="hp_tips" aria-pressed="${tipsOn()}" aria-label="Savjeti za prvi put"></button></div>${tipsOn() ? mis('hp_tipr', 'play', 'Ponovi sve savjete', 'opet ih pokaži, jedan po jedan') : ''}${mis('hp_tip', 'bolt', 'Savjeti', 'kratki popis korisnih funkcija')}${mis('hp_fb', 'msg', 'Prijedlozi i prijave grešaka')}${isStandalone() ? '' : mis('hp_inst', 'dl', 'Dodaj na početni zaslon', 'Spotter kao aplikacija na mobitelu')}<a class="mi" href="privatnost.html" target="_blank" style="text-decoration:none"><span class="ic">${ico('doc')}</span><span class="l">Pravila privatnosti</span><span class="mut">${ico('chev', 16)}</span></a></div>
  <button class="btn w" id="hp_bk" style="margin-top:12px">Natrag</button>`, b => {
    b.querySelector('#hp_eq').onclick = () => equipModal(); b.querySelector('#hp_gl').onclick = () => glossaryModal(); b.querySelector('#hp_fb').onclick = () => feedbackModal(); b.querySelector('#hp_bk').onclick = () => profileMenu();
    b.querySelector('#hp_new').onclick = () => modal('Što je novo', `<ul style="margin:0;padding-left:18px">${WHATS_NEW.slice(0, 25).map(([v, t]) => `<li class="sm" style="margin-bottom:8px">${esc(t)}</li>`).join('')}</ul><button class="btn w" id="wn_bk" style="margin-top:10px">Natrag</button>`, c => { c.querySelector('#wn_bk').onclick = () => helpModal(); });
    b.querySelector('#hp_tip').onclick = () => modal('Savjeti', `<div>${AV_APP.filter(t => !(t[4] && !t[4]())).map((t, i) => `<div class="mi" style="cursor:default;align-items:flex-start"><span class="l sm" style="white-space:normal">${esc(t[1])}</span>${t[3] ? `<button class="btn sm" data-tipgo="${i}">${esc(t[2])}</button>` : ''}</div>`).join('')}</div><button class="btn w" id="tp_bk" style="margin-top:10px">Natrag</button>`, c => { const L = AV_APP.filter(t => !(t[4] && !t[4]())); c.querySelectorAll('[data-tipgo]').forEach(x => x.onclick = () => { const t = L[+x.dataset.tipgo]; Usage.hit(t[0]); t[3](); }); c.querySelector('#tp_bk').onclick = () => helpModal(); });
    const pi = b.querySelector('#hp_inst'); if (pi) pi.onclick = () => installModal();
    { const t = b.querySelector('#hp_tour'); if (t) t.onclick = () => { closeModal(); tourStart(true); }; }
    b.querySelector('#hp_tips').onclick = async () => { const p = prof(); p.tipsOff = tipsOn(); await saveProf(p); toast(p.tipsOff ? 'Savjeti za prvi put su isključeni' : 'Savjeti za prvi put su uključeni'); helpModal(); };
    { const r = b.querySelector('#hp_tipr'); if (r) r.onclick = async () => { const p = prof(); p.tips = {}; ls.set('tl_tips', {}); await saveProf(p); toast('Savjeti će se opet pokazati kad otvoriš trening, prehranu, Tijelo, Napredak, WOD…'); helpModal(); }; }
  });
}
function profileMenu() {
  const p = prof(), pp = partnerProf(); const GH = gymHist(); const lvl = lvlFrom(Object.values(xpTotals(myW())).reduce((a, b) => a + b, 0) / 5);
  modal('Profil', `<div class="row" style="gap:14px;margin:0 0 12px;flex-wrap:nowrap">${avatar(p, 'av avl', 'pav')}<div style="flex:1"><div class="cond" style="font-size:22px;text-transform:uppercase">${esc(p.name)}</div><div class="xs mut">Razina ${lvl} · ${lvlTier(lvl)} · niz ${GH.streak} ${GH.streak === 1 ? 'tjedan' : 'tjedana'}</div><div class="xs mut" style="word-break:break-all">${esc(Cloud.user.email || '')}</div></div></div>
  <div>${mi('pm_me', 'user', 'Moj profil', 'avatar, značke, razina')}${mi('pm_soc', 'users', 'Društvo', socSub())}${mi('pm_set', 'gear', 'Postavke')}${mi('pm_help', 'book', 'Pomoć i vodič', 'sprave, savjeti')}${mi('pm_fb', 'msg', 'Pošalji dojam ili grešku', 'aplikacija je u razvoju')}${S.pendingN != null ? mi('pm_usr', 'shield', 'Korisnici', S.pendingN ? `<span style="color:var(--fail)">${S.pendingN} čeka</span>` : '') + mi('pm_fbs', 'msg', 'Prijave korisnika', S.fbN ? `<span style="color:var(--fail)">${S.fbN} ${S.fbN === 1 ? 'nova' : 'nove'}</span>` : '') : ''}
  <button class="mi dg" id="pm_out"><span class="ic">${ico('out')}</span><span class="l">Odjava</span></button></div>
  <p class="xs" style="text-align:center;margin-top:14px"><a href="privatnost.html" target="_blank" class="mut">Pravila privatnosti</a> · <span class="mut">verzija ${APP_VERSION}</span></p>`, b => {
    b.querySelector('#pav').onclick = () => myProfileModal();
    b.querySelector('#pm_me').onclick = () => myProfileModal();
    b.querySelector('#pm_soc').onclick = () => socialModal();
    b.querySelector('#pm_set').onclick = () => settingsModal();
    b.querySelector('#pm_help').onclick = () => helpModal();
    b.querySelector('#pm_fb').onclick = () => feedbackModal();
    const u = b.querySelector('#pm_usr'); if (u) u.onclick = () => usersModal();
    const fs = b.querySelector('#pm_fbs'); if (fs) fs.onclick = () => feedbackModal('all');
    b.querySelector('#pm_out').onclick = () => confirmBox('Odjaviti se?', 'Podaci ostaju spremljeni na tvom računu.', 'Odjava', () => Cloud.signOut());
  });
}
async function photoFrom(file) {
  const bmp = await createImageBitmap(file); const s = Math.min(bmp.width, bmp.height); const c = document.createElement('canvas'); c.width = c.height = 192;
  c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 192, 192); return c.toDataURL('image/jpeg', .82);
}
function myProfileModal() {
  Usage.hit('my_profile');
  const p = prof(); const ws = myW(); const GH = gymHist(); const lvl = lvlFrom(Object.values(xpTotals(ws)).reduce((a, b) => a + b, 0) / 5);
  const AVST = avState(ws, p);
  const mo = new Date(); mo.setDate(1); mo.setHours(0, 0, 0, 0); const thisM = ws.filter(w => w.start >= mo.getTime() && !w.challenge).length;
  modal('Moj profil', `<div style="display:flex;flex-direction:column;align-items:center;gap:10px;margin-bottom:14px">${avatar(p, 'av avl avxl', 'mpav')}
  <div class="row"><label class="btn sm" for="mpf" style="display:inline-flex;align-items:center">${okPhoto(p.photo) ? 'Promijeni sliku' : 'Dodaj sliku'}</label><input type="file" id="mpf" accept="image/*" style="display:none">${okPhoto(p.photo) ? '<button class="btn sm d" id="mprm">Ukloni sliku</button>' : ''}</div>
  <p class="xs mut" style="margin:0;text-align:center">Bez slike krug je u tvojoj boji s inicijalom. Sliku vidi i partner.</p></div>
  <label class="sm mut" for="mpn">Nadimak</label><div class="row"><input class="in" id="mpn" maxlength="30" value="${esc(p.name)}" style="flex:1"><button class="btn p" id="mps">Spremi</button></div>
  <div class="card" style="position:relative;display:flex;justify-content:center;margin-top:14px;padding:16px 12px 10px"><button class="btn sm avg" id="mpave" aria-label="Postavke avatara">${ico('gear', 18)}</button><button class="avb" id="mpavt" aria-label="Avatar: dodirni">${avSvg(AVST, 170)}</button></div>
  <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-top:14px"><div class="stat" data-tip="${esc('Razina ' + lvl + ' od ' + LV_MAX + ' · ' + lvlTier(lvl) + '. Raste s bodovima iz radnih serija. Razine po mišićima su u Tijelo › Razine.')}"><b>${lvl}</b><span>${lvlTier(lvl).toLowerCase()}</span></div><div class="stat" data-tip="Niz: tjedni zaredom u kojima si ispunio tjedni cilj treninga. Jedan propušteni trening mjesečno pokriva džoker."><b>${GH.streak}</b><span>tjedana zaredom</span></div><div class="stat"><b>${ws.filter(w => !w.challenge).length}</b><span>treninga ukupno</span></div><div class="stat"><b>${thisM}</b><span>ovaj mjesec</span></div>${(() => { const sc = lastBw() ? spotterScore().score : null; return sc != null ? `<div class="stat" style="grid-column:1/-1"><b>${Math.round(sc)}</b><span>Spotter skor · ${scTier(sc)}</span></div>` : ''; })()}</div>
  ${typeof badgeCard === 'function' ? badgeCard() : ''}`, b => {
    b.querySelector('#mpave').onclick = () => avatarModal('me'); { const pe = b.querySelector('#mpavt'); AvAnim.bind(pe, AVST, 170); pe.onclick = () => AvAnim.tap(pe); }
    bindBadges(b, 'me');
    b.querySelector('#mps').onclick = async () => { p.name = b.querySelector('#mpn').value.trim() || p.name; await saveProf(p); toast('Spremljeno'); render(); myProfileModal(); };
    b.querySelector('#mpf').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { p.photo = await photoFrom(f); await saveProf(p); toast('Slika spremljena'); render(); myProfileModal(); } catch (er) { toast('Ne mogu učitati sliku'); } };
    const rm = b.querySelector('#mprm'); if (rm) rm.onclick = async () => { delete p.photo; await saveProf(p); toast('Slika uklonjena'); render(); myProfileModal(); };
  });
}

/* ---------- siluete mišića (23. 12.): velika silueta skupine dana na kartici treninga, mini siluete u tjednoj traci i planovima ---------- */
const SIL = {"biceps":{"vb":"0 0 230 200","p":[[0,"M20 190 C14 150 20 118 40 104 C60 92 80 70 108 72 C132 74 146 92 156 98 C158 84 156 62 162 46 C164 34 160 24 168 16 C180 8 200 10 208 20 C214 30 212 44 206 54 C202 76 204 104 198 128 C194 150 184 164 166 170 C140 178 110 180 84 182 C62 184 40 192 20 190 Z"],[1,"M26 158 C24 128 34 110 52 104 C48 122 44 142 40 164 Z"],[1,"M166 62 C172 48 194 44 200 58 C202 82 196 112 188 132 C178 118 168 98 166 62 Z"],[2,"M58 108 C74 84 100 76 120 82 C138 88 150 100 152 112 C136 126 104 132 80 130 C64 128 54 120 58 108 Z"]]},"triceps":{"vb":"0 0 200 240","p":[[0,"M70 10 C100 0 130 4 140 22 C150 50 148 90 142 120 C140 140 132 150 130 160 C134 190 132 220 124 238 L84 238 C80 210 78 188 80 166 C70 140 60 100 60 60 C60 36 62 20 70 10 Z"],[1,"M68 14 C92 2 126 6 138 22 C130 40 110 46 90 44 C76 42 66 30 68 14 Z"],[2,"M70 56 C72 90 80 120 96 146 C104 130 106 100 102 58 C92 50 78 50 70 56 Z"],[2,"M108 56 C112 90 112 120 104 146 C124 132 138 104 140 70 C132 56 118 52 108 56 Z"],[1,"M86 170 C96 162 118 162 128 172 C128 200 124 222 118 236 L90 236 C86 216 84 192 86 170 Z"]]},"prsa":{"vb":"0 0 240 200","p":[[0,"M14 200 C10 160 12 120 22 96 C30 74 54 58 84 52 C94 50 104 46 108 40 L132 40 C136 46 146 50 156 52 C186 58 210 74 218 96 C228 120 230 160 226 200 Z"],[0,"M106 42 C106 20 134 20 134 42 Z"],[1,"M30 92 C34 72 52 60 76 58 C66 70 58 86 54 104 C44 106 34 102 30 92 Z"],[1,"M210 92 C206 72 188 60 164 58 C174 70 182 86 186 104 C196 106 206 102 210 92 Z"],[2,"M117 62 L86 60 C72 64 62 74 58 90 L64 112 C80 124 102 128 117 122 Z"],[2,"M123 62 L154 60 C168 64 178 74 182 90 L176 112 C160 124 138 128 123 122 Z"],[1,"M101 134 h17 v24 h-17 Z"],[1,"M122 134 h17 v24 h-17 Z"]]},"ramena":{"vb":"0 0 240 200","p":[[0,"M14 200 C10 160 12 120 22 96 C30 74 54 58 84 52 C94 50 104 46 108 40 L132 40 C136 46 146 50 156 52 C186 58 210 74 218 96 C228 120 230 160 226 200 Z"],[0,"M106 42 C106 20 134 20 134 42 Z"],[1,"M117 62 L86 60 C72 64 62 74 58 90 L64 112 C80 124 102 128 117 122 Z"],[1,"M123 62 L154 60 C168 64 178 74 182 90 L176 112 C160 124 138 128 123 122 Z"],[2,"M22 98 C24 70 50 54 82 54 C68 70 58 92 54 118 C36 118 24 110 22 98 Z"],[2,"M218 98 C216 70 190 54 158 54 C172 70 182 92 186 118 C204 118 216 110 218 98 Z"],[1,"M120 42 C112 46 100 50 90 54 C100 56 110 58 120 60 C130 58 140 56 150 54 C140 50 128 46 120 42 Z"]]},"leda":{"vb":"0 0 240 222","p":[[0,"M30 90 C40 62 74 50 100 46 L140 46 C166 50 200 62 210 90 C214 120 196 150 172 176 C164 196 160 210 158 222 L82 222 C80 210 76 196 68 176 C44 150 26 120 30 90 Z"],[0,"M106 42 C106 20 134 20 134 42 Z"],[1,"M44 88 C50 72 64 64 76 66 C66 80 58 96 54 112 C44 106 40 98 44 88 Z"],[1,"M196 88 C190 72 176 64 164 66 C174 80 182 96 186 112 C196 106 200 98 196 88 Z"],[2,"M120 46 C108 52 92 58 78 66 C94 76 108 86 120 102 C132 86 146 76 162 66 C148 58 132 52 120 46 Z"],[2,"M116 106 C100 94 80 84 64 82 C56 106 62 138 86 168 C100 162 112 148 116 132 Z"],[2,"M124 106 C140 94 160 84 176 82 C184 106 178 138 154 168 C140 162 128 148 124 132 Z"],[1,"M100 172 C110 182 130 182 140 172 L148 218 L92 218 Z"]]},"noge":{"vb":"0 0 200 262","p":[[0,"M40 8 L160 8 C170 60 168 110 156 150 C152 190 150 220 146 258 L112 258 C110 220 106 190 102 160 L98 160 C94 190 90 220 88 258 L54 258 C50 220 48 190 44 150 C32 110 30 60 40 8 Z"],[2,"M52 30 C64 24 86 28 94 40 C98 80 96 120 88 146 C74 150 60 140 54 120 C46 90 46 56 52 30 Z"],[2,"M148 30 C136 24 114 28 106 40 C102 80 104 120 112 146 C126 150 140 140 146 120 C154 90 154 56 148 30 Z"],[1,"M58 172 C66 160 84 162 90 174 C90 200 86 224 82 244 L66 244 C60 222 56 196 58 172 Z"],[1,"M142 172 C134 160 116 162 110 174 C110 200 114 224 118 244 L134 244 C140 222 144 196 142 172 Z"]]},"trbuh":{"vb":"0 0 200 240","p":[[0,"M40 0 L160 0 C168 60 162 120 156 160 C152 190 156 220 160 240 L40 240 C44 220 48 190 44 160 C38 120 32 60 40 0 Z"],[1,"M46 56 C58 70 64 110 62 166 C52 150 46 108 46 56 Z"],[1,"M154 56 C142 70 136 110 138 166 C148 150 154 108 154 56 Z"],[2,"M70 40 q0 -6 6 -6 h16 q6 0 6 6 v26 q0 6 -6 6 h-16 q-6 0 -6 -6 Z"],[2,"M102 40 q0 -6 6 -6 h16 q6 0 6 6 v26 q0 6 -6 6 h-16 q-6 0 -6 -6 Z"],[2,"M70 84 q0 -6 6 -6 h16 q6 0 6 6 v28 q0 6 -6 6 h-16 q-6 0 -6 -6 Z"],[2,"M102 84 q0 -6 6 -6 h16 q6 0 6 6 v28 q0 6 -6 6 h-16 q-6 0 -6 -6 Z"],[2,"M72 130 q0 -6 6 -6 h14 q6 0 6 6 v28 q0 6 -6 6 h-14 q-6 0 -6 -6 Z"],[2,"M102 130 q0 -6 6 -6 h14 q6 0 6 6 v28 q0 6 -6 6 h-14 q-6 0 -6 -6 Z"],[2,"M74 178 C86 176 96 178 98 180 L100 226 C92 222 80 204 74 178 Z"],[2,"M126 178 C114 176 104 178 102 180 L100 226 C108 222 120 204 126 178 Z"]]},"cijelo":{"vb":"0 0 200 300","p":[[0,"M100 4 C114 4 122 16 122 30 C122 44 114 54 100 54 C86 54 78 44 78 30 C78 16 86 4 100 4 Z"],[0,"M60 62 C76 56 90 56 100 58 C110 56 124 56 140 62 C156 68 166 80 170 100 C176 130 178 158 176 180 L164 180 C162 158 158 136 152 118 C150 140 148 160 146 176 C150 220 148 260 142 296 L112 296 C110 260 106 226 102 196 L98 196 C94 226 90 260 88 296 L58 296 C52 260 50 220 54 176 C52 160 50 140 48 118 C42 136 38 158 36 180 L24 180 C22 158 24 130 30 100 C34 80 44 68 60 62 Z"],[2,"M98 72 C84 70 70 74 62 86 C60 100 66 112 80 116 C92 118 98 110 98 100 Z"],[2,"M102 72 C116 70 130 74 138 86 C140 100 134 112 120 116 C108 118 102 110 102 100 Z"],[1,"M50 74 C56 66 64 64 70 66 C60 76 54 90 50 104 C44 96 44 84 50 74 Z"],[1,"M150 74 C144 66 136 64 130 66 C140 76 146 90 150 104 C156 96 156 84 150 74 Z"],[1,"M84 124 h32 v44 q-16 8 -32 0 Z"],[2,"M60 190 C70 182 90 184 96 196 C96 226 92 246 86 262 C74 260 64 250 60 230 Z"],[2,"M140 190 C130 182 110 184 104 196 C104 226 108 246 114 262 C126 260 136 250 140 230 Z"]]}};
const SIL_G = {prsa: ['chest'], leda: ['lats', 'midBack', 'traps', 'lowerBack'], ramena: ['frontDelt', 'sideDelt', 'rearDelt'], biceps: ['biceps', 'forearms'], triceps: ['triceps'], noge: ['quads', 'hamstrings', 'glutes', 'calves'], trbuh: ['abs', 'obliques']};
const SIL_N = {prsa: 'Prsa', leda: 'Leđa', ramena: 'Ramena', biceps: 'Ruke', triceps: 'Triceps', noge: 'Noge', trbuh: 'Trbuh', cijelo: 'Cijelo tijelo'};
const SIL_GEN = {prsa: 'Prsa još nisu skroz odmorna', leda: 'Leđa još nisu skroz odmorna', ramena: 'Ramena još nisu skroz odmorna', biceps: 'Ruke još nisu skroz odmorne', triceps: 'Triceps još nije skroz odmoran', noge: 'Noge još nisu skroz odmorne', trbuh: 'Trbuh još nije skroz odmoran'};
/* items: [{ex, sets}] iz plana ili [{ex, n}] iz odrađenog treninga → skupina s najviše serija (ili cijelo tijelo) */
function silGroup(items) {
  const t = {}; Object.keys(SIL_G).forEach(g => { t[g] = 0; });
  (items || []).forEach(it => { const x = EX[it.ex]; if (!x || isCardio(it.ex)) return; const n = it.n != null ? it.n : (num(it.sets) || 3); const add = (m, f) => { for (const g in SIL_G) if (SIL_G[g].includes(m)) t[g] += n * f; }; (x.p || []).forEach(m => add(m, 1)); (x.s || []).forEach(m => add(m, .5)); });
  const tot = Object.values(t).reduce((a, b) => a + b, 0); if (!tot) return null;
  const o = Object.keys(t).sort((a, b) => t[b] - t[a]); let g = o[0];
  if (t[g] / tot < .27 && t[o[3]] / tot > .1) return 'cijelo';
  if (g === 'triceps' && t.biceps >= t.triceps * .7) g = 'biceps';
  return g;
}
const silOfW = w => silGroup((w.entries || []).filter(e => !e.cardio).map(e => ({ex: e.ex, n: (e.sets || []).filter(working).length})));
/* boje dolaze iz CSS varijabli (--sb tijelo, --sm sporedno, --sh glavni mišić), osim kad se crta na sliku (cols) */
function silSvg(g, cls, cols) {
  const S0 = SIL[g]; if (!S0) return '';
  const c = cols || ['var(--sb)', 'var(--sm)', 'var(--sh)'], ln = cols ? cols[3] || 'rgba(0,0,0,.1)' : 'var(--sl)';
  const svg = `<svg${cols ? ' xmlns="http://www.w3.org/2000/svg"' : ''} viewBox="${S0.vb}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" aria-hidden="true" focusable="false">${S0.p.map(([k, d]) => `<path d="${d}" fill="${c[k]}" stroke="${ln}" stroke-width="1.5" stroke-linejoin="round"/>`).join('')}</svg>`;
  return cols ? svg : `<span class="sil ${cls || ''}" aria-hidden="true">${svg}</span>`;
}
/* oporavak skupine: najslabiji glavni mišić skupine, u postocima */
function silRec(g, rec) { if (!SIL_G[g]) return 100; rec = rec || recovery(); return Math.min(...SIL_G[g].map(m => rec[m] == null ? 100 : rec[m])); }
/* mala figura s mišićima vježbe (glavni u boji naglaska, sporedni blaže), strana prema glavnim mišićima */
const FIG_BACKM = ['lats', 'midBack', 'traps', 'lowerBack', 'rearDelt', 'triceps', 'hamstrings', 'glutes', 'calves'];
function exFig(id, w) {
  const x = EX[id]; if (!x || isCardio(id) || !(x.p || []).length) return '';
  const back = x.p.filter(m => FIG_BACKM.includes(m)).length > x.p.length / 2;
  return `<span class="mfig" aria-hidden="true">${figSvg(back ? 'back' : 'front', m => x.p.includes(m) ? 'var(--acc)' : (x.s || []).includes(m) ? 'color-mix(in srgb, var(--acc) 45%, var(--card2))' : 'color-mix(in srgb, var(--ink) 10%, var(--card2))', {w: w || 20, base: 'color-mix(in srgb, var(--ink) 6%, var(--card2))', line: 'var(--card)'}).replace(/role="img" aria-label="[^"]*"/, 'aria-hidden="true"')}</span>`;
}
/* ---------- krugovi dana, pločice po područjima, napredak na prvi pogled (prijedlog D, 23. 12.) ---------- */
const RING_OPT = {week: ['Tjedni cilj', 'var(--acc)'], month: ['Mjesečni cilj', 'var(--c-ch)'], kcal: ['Kalorije', 'var(--c-food)'], prot: ['Proteini', 'var(--c-prog)'], cardio: ['Kardio', 'var(--c-body)'], beat: ['Dignuto ovaj tjedan', 'var(--c-team)'], sets: ['Radne serije', '#5b9dff'], prog: ['Program', '#e0a21e']};
const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); };
const monthGoalAuto = p => { const d = new Date(), dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return Math.max(1, Math.round((p.days || 3) * dim / 7)); };
const monthGoal = p => p.monthGoal > 0 ? p.monthGoal : monthGoalAuto(p);
/* vrijednost kruga: {v, g, val, unit} ili null ako krug nema smisla (npr. bez cilja) */
function ringVal(k) {
  const p = prof() || {}, ws = myW().filter(w => !w.challenge);
  if (k === 'week') { const wk = weekStart(new Date()).getTime(); return {v: ws.filter(w => w.start >= wk).length, g: weekGoal(wk, S.pid), unit: 'ovaj tjedan'}; }
  if (k === 'month') { const a = monthStart().getTime(); return {v: ws.filter(w => w.start >= a && !w.cardio).length, g: monthGoal(p), unit: 'ovaj mjesec'}; }
  if (k === 'kcal' || k === 'prot') { if (!Food.on()) return null; const G = p.foodG || {}, g = k === 'kcal' ? G.kcal : G.prot; if (!g) return null; const t = Food.ok ? Food.sum(Food.day(dstr(new Date())).items) : null; return {v: t ? Math.round(k === 'kcal' ? t.k : t.p) : 0, g: +g, unit: k === 'kcal' ? 'kcal' : 'g'}; }
  if (k === 'prog') { const st = progState(); if (!st || st.fin) return null; return {v: st.done, g: st.total, unit: 'treninga'}; }
  if (k === 'beat' || k === 'sets') { const wk = weekStart(new Date()).getTime(), pw = wk - 7 * 864e5, mine = myW().filter(w => !w.challenge && !w.cardio);
    const volOf = L => L.reduce((x, w) => x + (w.entries || []).reduce((y, e) => y + (e.sets || []).filter(working).reduce((z, q) => z + setKg(e.ex, q, w.start, w.profile) * (num(q.r) || 0), 0), 0), 0);
    const setsOf = w => (w.entries || []).reduce((y, e) => y + (isCardio(e.ex) ? 0 : (e.sets || []).filter(working).length), 0);
    const cur = mine.filter(w => w.start >= wk);
    if (k === 'beat') { const g = volOf(mine.filter(w => w.start >= pw && w.start < wk)); if (!(g > 0)) return null; const t = v => Math.round(v / 100) / 10; return {v: t(volOf(cur)), g: Math.max(.1, t(g)), unit: 't'}; }
    const last = mine.filter(w => w.start < wk).slice(0, 6); if (last.length < 2) return null; const avg = last.reduce((a, w) => a + setsOf(w), 0) / last.length;
    return {v: cur.reduce((a, w) => a + setsOf(w), 0), g: Math.max(1, Math.round(avg * weekGoal(wk, S.pid))), unit: 'serija'}; }
  if (k === 'cardio') { const g = p.cardioGoal ?? 150; if (!g) return null; const wk = weekStart(new Date()).getTime(); return {v: Math.round(myW().filter(w => w.start >= wk).reduce((a, w) => a + cardioMin(w), 0)), g, unit: 'min'}; }
  return null;
}
const ringKeys = p => (p.rings || (Food.on() && (p.foodG || {}).kcal ? ['week', 'month', 'kcal'] : ['week', 'month', 'beat'])).filter(k => RING_OPT[k] && ringVal(k)).slice(0, 3);
/* premašen cilj: drugi krug preko prvoga (kao na satu), samo gdje je više = bolje (ne kalorije) */
const RING_OVER = it => it.k !== 'kcal' && it.g > 0 && it.v > it.g;
function ringsSvg(items, size) {
  size = size || 118; const n = items.length, sw = n === 1 ? 16 : 13, step = sw + 3, c = size / 2;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(items.map(it => it.name + ' ' + it.v + ' od ' + it.g).join(', '))}"><g transform="rotate(-90 ${c} ${c})" fill="none" stroke-linecap="round">${items.map((it, i) => { const r = c - sw / 2 - 1 - i * step, L = 2 * Math.PI * r, f = Math.min(1, it.g ? it.v / it.g : 0); return `<circle cx="${c}" cy="${c}" r="${r.toFixed(1)}" stroke="${it.col}" stroke-opacity=".18" stroke-width="${sw}"/>${f > 0 ? `<circle class="rg" cx="${c}" cy="${c}" r="${r.toFixed(1)}" stroke="${it.col}" stroke-width="${sw}" stroke-dasharray="${(f * L).toFixed(1)} ${L.toFixed(1)}"${f >= 1 ? ' data-full="1"' : ''}/>` : ''}${(() => { const f2 = RING_OVER(it) ? Math.min(.98, it.v / it.g - 1) : 0; if (!(f2 > 0)) return ''; const d = `stroke-dasharray="${(f2 * L).toFixed(1)} ${L.toFixed(1)}"`; return `<circle class="rg2s" cx="${c}" cy="${c}" r="${r.toFixed(1)}" stroke="#000" stroke-opacity=".45" stroke-width="${sw}" ${d} transform="rotate(4 ${c} ${c})"/><circle class="rg2" cx="${c}" cy="${c}" r="${r.toFixed(1)}" stroke="${it.col}" stroke-width="${sw}" ${d}/><circle class="rg2g" cx="${c}" cy="${c}" r="${r.toFixed(1)}" stroke="#fff" stroke-opacity=".28" stroke-width="${(sw * .35).toFixed(1)}" ${d}/>`; })()}`; }).join('')}</g></svg>`;
}
function ringsCard(GH, lvl) {
  const p = prof() || {}; const ks = ringKeys(p); if (!ks.length) return '';
  const items = ks.map(k => Object.assign({k, name: RING_OPT[k][0], col: RING_OPT[k][1]}, ringVal(k)));
  const fmtN = v => Number(v).toLocaleString('hr-HR');
  return `<button class="card rings" id="ringsc" aria-label="Krugovi dana, dodirni za postavke">${ringsSvg(items, items.length === 1 ? 96 : 118)}<span class="rleg">${items.map(it => `<span><span class="rl1" style="color:${it.col}">${esc(it.name.toUpperCase())}${it.v >= it.g ? ' ✓' : ''}</span><b>${fmtN(it.v)}<span class="mut">${it.k === 'week' || it.k === 'month' ? '/' + it.g + ' ' : ' / ' + fmtN(it.g) + ' '}${esc(it.k === 'week' || it.k === 'month' ? '' : it.unit)}</span></b>${RING_OVER(it) ? `<i class="rover" style="--rc:${it.col}">${ico('flame', 11)} +${fmtN(Math.round((it.v - it.g) * 10) / 10)}${it.k === 'week' || it.k === 'month' ? '' : ' ' + esc(it.unit)} iznad cilja</i>` : ''}</span>`).join('')}${GH ? `<span class="rstk">${ico('flame', 14)} ${GH.streak} tj. zaredom · razina ${lvl}</span>` : ''}</span></button>`;
}
function ringsModal() {
  const p = prof(); let sel = ringKeys(p).slice(); const can = k => k === 'week' || k === 'month' || !!ringVal(k);
  const draw = () => modal('Krugovi na početnoj', `<p class="sm mut" style="margin-top:0">Odaberi do tri kruga. Prvi je vanjski, najveći.</p><div class="menu">${Object.keys(RING_OPT).filter(k => k !== 'prog' || progOn()).map(k => { const on = sel.includes(k), ok = can(k); return `<button data-rk="${k}"${ok ? '' : ' disabled style="opacity:.5"'}><span class="row" style="flex-wrap:nowrap;gap:10px"><span class="rdot2" style="background:${RING_OPT[k][1]}"></span><span style="flex:1;text-align:left">${RING_OPT[k][0]}${ok ? '' : '<span class="xs mut" style="display:block">' + (k === 'cardio' ? 'Prvo postavi tjedni cilj kardija' : k === 'beat' ? 'Pojavi se kad imaš treninge iz prošlog tjedna' : k === 'sets' ? 'Pojavi se nakon 2 treninga' : k === 'prog' ? 'Pojavi se kad kreneš program (+ › Programi s tjednima)' : 'Prvo postavi cilj u Prehrani') + '</span>'}${on || k === 'beat' ? '<span class="xs mut" style="display:block">' + [k === 'beat' && ok ? 'cilj: prošli tjedan' : '', on ? (sel.indexOf(k) + 1) + '. krug' : ''].filter(Boolean).join(' · ') + '</span>' : ''}</span><span class="ckc${on ? ' on' : ''}">${on ? '✓' : ''}</span></span></button>`; }).join('')}</div>
    <div class="sec">Mjesečni cilj</div><div class="stp"><button class="btn" id="mg_m" aria-label="Manje">−</button><div><b class="num">${monthGoal(p)}</b><div class="xs mut">treninga ovaj mjesec${p.monthGoal > 0 ? '' : ' · automatski iz tvog plana'}</div></div><button class="btn" id="mg_p" aria-label="Više">+</button></div>${p.monthGoal > 0 ? '<button class="tbf" id="mg_a">Vrati na automatski</button>' : ''}`, b => {
    b.querySelectorAll('[data-rk]').forEach(x => x.onclick = async () => { const k = x.dataset.rk; if (sel.includes(k)) sel = sel.filter(y => y !== k); else { if (sel.length >= 3) { toast('Najviše tri kruga. Prvo makni jedan.'); return; } sel.push(k); } if (!sel.length) { toast('Ostavi barem jedan krug'); sel = [k]; return; } p.rings = sel.slice(); await saveProf(p); render(); draw(); });
    const st = async d => { p.monthGoal = Math.max(1, Math.min(31, monthGoal(p) + d)); await saveProf(p); render(); draw(); };
    b.querySelector('#mg_m').onclick = () => st(-1); b.querySelector('#mg_p').onclick = () => st(1);
    const a = b.querySelector('#mg_a'); if (a) a.onclick = async () => { delete p.monthGoal; await saveProf(p); render(); draw(); };
  });
  draw();
}
/* pločice: svako područje u svojoj boji, jedan velik broj, dodir vodi tamo */
function tilesCard(TP) {
  const p = prof() || {}; const T = [];
  if (Food.on()) { const G = p.foodG || {}, t = Food.ok ? Food.sum(Food.day(dstr(new Date())).items) : null, k = t ? Math.round(t.k) : 0;
    T.push(['food', 'var(--c-food)', 'food', G.kcal && k < G.kcal ? (G.kcal - k).toLocaleString('hr-HR') + ' kcal' : k.toLocaleString('hr-HR') + ' kcal', G.kcal && k < G.kcal ? 'Prehrana · još do cilja' : 'Prehrana · danas']); }
  { const rec = recovery(), g = TP && TP.r ? silGroup(TP.r.items.filter(i => !i.opt)) : null; let txt, sub;
    if (g && SIL_G[g]) { txt = (SIL_N[g] || '') + ' ' + Math.round(silRec(g, rec)) + ' %'; sub = 'Tijelo · oporavak'; }
    else { const v = Math.round(Object.values(rec).reduce((a, b) => a + b, 0) / Math.max(1, Object.keys(rec).length)); txt = v + ' %'; sub = 'Tijelo · oporavljeno'; }
    T.push(['body', 'var(--c-body)', 'body', txt, sub]); }
  { const G = progGain(), prs = G.ws.reduce((x, w) => x + (w.entries || []).reduce((y, e) => y + (e.sets || []).filter(q => q.pr).length, 0), 0);
    T.push(['prog', 'var(--c-prog)', 'trend', G.avg > 0 ? '+' + G.avg + ' %' : plural(prs, 'rekord', 'rekorda', 'rekorda'), G.avg > 0 ? 'Napredak · snaga ' + G.lab.toLowerCase() : 'Napredak · ovaj mjesec']); }
  if (Team.st && Team.st.team && Team.data) { const B = tmBoard('w'), i = B.findIndex(x => x.m.uid === Cloud.user.id); if (i >= 0) { const N = typeof rxNew === 'function' ? rxNew() : []; T.push(['team', 'var(--c-team)', 'trophy', (i + 1) + '. mjesto', N.length ? (N[0].emoji || '') + ' ' + (N[0].name || 'Netko') + ' reagira na tvoj trening' : 'Tim · ' + plural(B[i].pts, 'bod', 'boda', 'bodova')]); } }
  const rs = myR(); if (rs.length) { const pf = p.planFolder; T.unshift(['plans', 'var(--acc)', 'dumb', 'Moji treninzi', plural(rs.length, 'trening', 'treninga', 'treninga') + (pf ? ' · ' + planLabel(pf) : '')]); }
  const inv = Team.st && (Team.st.invites || []).length ? teamCard() : '';
  return inv + `<div class="tiles">${T.map(([k, col, ic, big, sub]) => `<button class="tile${k === 'plans' ? ' twide' : ''}" data-tile="${k}"${k === 'team' ? ' id="tmopen"' : ''} style="--tc:${col}"><span class="tic">${IC[ic] ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[ic]}</svg>` : ''}</span><span class="tbig">${esc(big)}</span><span class="tsub">${esc(sub)}</span></button>`).join('')}</div>`;
}
function tilesBind() {
  document.querySelectorAll('[data-tile]').forEach(b => b.onclick = () => { const k = b.dataset.tile; if (k === 'team') { teamModal(); return; } if (k === 'plans') { S.plansView = true; render(); window.scrollTo(0, 0); return; } setTab(k); render(); window.scrollTo(0, 0); });
  const r = $('#ringsc'); if (r) r.onclick = () => ringsModal();
}
/* Napredak: koliko si jači ovaj mjesec, odmah na vrhu */
/* napredak snage: ovaj mjesec, a ako tu još nema rasta, zadnjih 30 pa 90 dana */
function progGain() {
  const all = myW().filter(w => !w.challenge), now = Date.now(), ms = monthStart().getTime();
  const calc = a => { const ws = all.filter(w => w.start >= a); const rows = []; new Set(ws.flatMap(w => (w.entries || []).map(e => e.ex))).forEach(id => { if (isTime(id) || isCardio(id)) return; let b = 0, d = 0; all.forEach(w => (w.entries || []).forEach(e => { if (e.ex !== id) return; const v = Math.max(0, ...(e.sets || []).filter(working).map(s => e1s(e.ex, s, w.start, w.profile))); if (w.start < a) b = Math.max(b, v); else d = Math.max(d, v); })); if (b > 0 && d > b + .01) rows.push([id, b, d, (d - b) / b * 100]); }); rows.sort((x, y) => y[3] - x[3]); return {ws, rows}; };
  let lab = 'OVAJ MJESEC', R = calc(ms);
  if (!R.rows.length) { const R2 = calc(now - 30 * 864e5); if (R2.rows.length) { lab = 'ZADNJIH 30 DANA'; R = R2; } else { const R3 = calc(now - 90 * 864e5); if (R3.rows.length) { lab = 'ZADNJA 3 MJESECA'; R = R3; } } }
  const top = R.rows.slice(0, 5), avg = top.length ? Math.round(top.reduce((x, y) => x + y[3], 0) / top.length) : 0;
  return {all, ws: R.ws, rows: R.rows, top, avg, lab};
}
function progHero() {
  const G = progGain(), all = G.all; let lab = G.lab; const R = {ws: G.ws, rows: G.rows};
  const ws = R.ws, top = G.top, avg = G.avg, mx = top.length ? top[0][3] : 1;
  const prs = ws.reduce((x, w) => x + (w.entries || []).reduce((y, e) => y + (e.sets || []).filter(s => s.pr).length, 0), 0);
  const vol = ws.reduce((x, w) => x + (w.entries || []).reduce((y, e) => y + (e.sets || []).filter(working).reduce((z, s) => z + setKg(e.ex, s, w.start, w.profile) * (s.r || 0), 0), 0), 0);
  const big = avg > 0 ? '+' + avg + ' %' : String(ws.filter(w => !w.cardio).length); if (avg <= 0) lab = 'TRENINZI OVAJ MJESEC';
  return `<div class="card phero"><div class="lb2">${avg > 0 ? 'SNAGA · ' + lab : lab}</div><div class="pbig">${big}</div><div class="sm" style="opacity:.85;font-weight:700">${avg > 0 ? 'prosječno na vježbama na kojima si jači nego prije' : all.length ? 'Napredak se pokaže čim digneš više ili napraviš ponavljanje više' : 'Kreni s prvim treninzima i ovdje ćeš vidjeti koliko jačaš'}</div></div>
  <div class="pstats"><div><b style="color:#d99a12">${prs}</b><span>${prs === 1 ? 'rekord' : 'rekorda'}</span></div><div><b style="color:var(--c-food)">${ws.filter(w => !w.cardio).length}</b><span>treninga</span></div><div><b style="color:var(--acc)">${vol >= 1000 ? fmt(Math.round(vol / 100) / 10) + ' t' : Math.round(vol) + ' kg'}</b><span>dignuto</span></div></div>
  ${top.length ? `<div class="card"><b class="fht">${hic('trend', 'var(--ok)')}Najveći napredak</b>${top.map(([id, b, d, pc]) => `<button class="pgr" data-x="${esc(id)}"><span class="pgn">${esc(exName(id))}</span><span class="pgv">${fmt(Math.round(b * 10) / 10)} → ${fmt(Math.round(d * 10) / 10)} kg</span><b>+${Math.round(pc)} %</b><span class="pgb"><i style="width:${Math.max(8, pc / mx * 100)}%"></i></span></button>`).join('')}<p class="xs mut" style="margin:6px 0 0">Procijenjeni max (1RM) prije → sada. Dodirni vježbu za graf.</p></div>` : ''}
  ${all.some(w => (w.entries || []).some(e => (e.sets || []).some(s => s.pr))) ? `<button class="btn w" id="prall" style="margin-bottom:12px;display:flex;align-items:center;justify-content:center;gap:8px">${ico('trophy', 18)} Svi moji rekordi</button>` : ''}`;
}
/* svi rekordi: najbolja serija po vježbi (procijenjeni max), najnoviji prvi */
function prListModal() {
  const best = {}; myW().filter(w => !w.challenge).forEach(w => (w.entries || []).forEach(e => { if (isCardio(e.ex)) return; (e.sets || []).filter(working).forEach(s => { const v = isTime(e.ex) ? num(s.r) : e1(s.w, s.r); if (!v) return; const b = best[e.ex]; if (!b || v > b.v + .01) best[e.ex] = {v, s, t: w.start}; }); }));
  const L = Object.entries(best).sort((x, y) => y[1].t - x[1].t);
  modal('Moji rekordi', `<p class="sm mut" style="margin-top:0">Najbolja serija na svakoj vježbi. Dodirni za graf napretka.</p>${L.map(([id, b]) => `<button class="pgr" data-x="${esc(id)}"><span class="pgn">${esc(exName(id))}</span><span class="pgv">${new Date(b.t).getDate()}. ${MON[new Date(b.t).getMonth()]}</span><b style="color:var(--ink)">${esc(isTime(id) ? b.s.r + ' s' : prTxt(id, b.s.w, b.s.r))}</b></button>`).join('') || '<p class="sm mut">Još nema rekorda.</p>'}`, bm => {
    bm.querySelectorAll('[data-x]').forEach(x => x.onclick = () => exDetail(x.dataset.x));
  });
}
/* ---------- programi s tjednima (23. 12.): gotov ili vlastiti plan + raspored tjedana ---------- */
const PROG_G = {mass: 'Masa', str: 'Snaga', cut: 'Gubitak masnoće', fit: 'Kondicija'};
/* faza: [naziv, boja, što se mijenja, način plana] */
const PH = {
  intro: ['Uvod', '#5fd0c4', 'iste serije · 3 ponavljanja u rezervi · upoznaj kile', null],
  base: ['Gradnja', '#3dd6c6', 'kila ili ponavljanje više nego prošli put · 2 u rezervi', null],
  plus: ['Gradnja +', '#2fc3b4', '+1 serija na glavnim vježbama · 2 u rezervi', 'plus'],
  hard: ['Jače', '#25a99c', '+1 serija na glavnim, zadnja do otkaza', 'hard'],
  deload: ['Lakši tjedan', '#8592a6', 'pola serija, iste kile · oporavak', 'deload'],
  peak: ['Vrh', '#f0a23a', 'najteži tjedan: +1 serija i drop set na izolacijama', 'peak'],
  test: ['Test', '#ffd166', 'zadnja serija glavnih vježbi do otkaza → novi rekordi', 'test']
};
const PROG_W = {6: ['intro', 'base', 'hard', 'deload', 'peak', 'test'], 8: ['intro', 'base', 'plus', 'hard', 'deload', 'plus', 'peak', 'test'], 12: ['intro', 'base', 'plus', 'hard', 'deload', 'base', 'plus', 'hard', 'deload', 'plus', 'peak', 'test']};
const PROG_TIP = {mass: 'Ponavljanja u gornjem dijelu raspona, kad ih stigneš, kile idu gore.', str: 'Na glavnim vježbama drži se donjeg dijela raspona ponavljanja i diži teže.', cut: 'Snagu drži, a kardio tjedno malo produži (npr. +10 min).', fit: 'Snaga i kardio podjednako, bez žurbe s kilama.'};
const PROG_C = '#e0a21e';
/* zasad samo za admina (Manuel) dok se ne isproba; tko već ima program, i dalje ga vidi */
const progOn = () => !!(S.isAdmin || (prof() || {}).prog);
/* stanje programa: tjedan se broji samo kad u njemu ima treninga iz programa (propušten tjedan čeka) */
function progState(pid) {
  const p = prof(pid || S.pid) || {}; const P = p.prog; if (!P || !P.folder) return null;
  const list = PROG_W[P.weeks] || PROG_W[8], wk0 = weekStart(new Date()).getTime();
  const inF = w => { const r = w.routine && S.routines.find(x => x.id === w.routine); return w.start >= P.start && !w.challenge && !w.cardio && ((r && ownFolder(r) === P.folder) || w.prog === P.id); };
  const ws = myW(pid).filter(inF); const past = new Set(ws.filter(w => w.start < wk0).map(w => weekStart(new Date(w.start)).getTime()));
  const wk = past.size + 1, nowW = ws.filter(w => w.start >= wk0).length;
  const fin = wk > list.length || (wk === list.length && nowW >= (P.days || 3) && false);
  const k = list[Math.min(wk, list.length) - 1];
  return {P, list, wk: Math.min(wk, list.length), n: list.length, ph: k, done: ws.length, total: list.length * (P.days || 3), nowW, fin: wk > list.length, ws};
}
const progFolderOf = r => { const st = progState(); return st && !st.fin && r && ownFolder(r) === st.P.folder ? st : null; };
/* način plana iz programa (koristi ga planMode kad nema ručno postavljenog) */
function progMode(folder, pid) { const st = progState(pid); if (!st || st.fin || folder !== st.P.folder) return null; const m = PH[st.ph][3]; return m ? {mode: m, prog: true, wk: st.wk, end: Date.now() + 864e5} : null; }
function progLabel(st) { return 'Tjedan ' + st.wk + ' od ' + st.n + ' · ' + PH[st.ph][0]; }
function progBar(st, h) { return `<div class="pgw" style="height:${h || 10}px">${st.list.map((k, i) => `<i style="background:${i < st.wk - 1 ? PH[k][1] : i === st.wk - 1 ? `linear-gradient(90deg,${PH[k][1]} ${Math.min(100, Math.round(st.nowW / (st.P.days || 3) * 100))}%,var(--line) 0)` : 'var(--line)'}" title="${esc(PH[k][0])}"></i>`).join('')}</div>`; }
/* kartica na početnoj */
function progCard() {
  const st = progState(); if (!st) return '';
  const P = st.P, nm = PROG_G[P.goal] || 'Program';
  if (st.fin) return `<button class="card prgc fin" id="prgo"><span class="lbl2" style="color:${PROG_C}">PROGRAM ZAVRŠEN · ${esc(nm.toUpperCase())}</span><b class="prgt">Svih ${st.n} tjedana je odrađeno 🏁</b><span class="sm mut">Dodirni za sažetak i što dalje</span></button>`;
  const pct = Math.round(st.done / st.total * 100);
  return `<button class="card prgc" id="prgo" aria-label="Program, ${esc(progLabel(st))}"><span class="prgr"><span style="flex:1;min-width:0"><span class="lbl2" style="color:${PROG_C}">PROGRAM · ${esc(nm.toUpperCase())} ${P.days} DANA</span><b class="prgt">${esc(progLabel(st))}</b><span class="xs mut">${st.nowW} / ${P.days} treninga ovaj tjedan · ${esc(PH[st.ph][2])}</span></span><b class="prgp">${pct}%</b></span>${progBar(st)}</button>`;
}
/* izbor programa */
function progModal(o) {
  const p = prof(); o = o || {goal: (PROG_G[p.goal] ? p.goal : 'mass'), days: [3, 4, 5].includes(p.days) ? p.days : 4, weeks: 8, src: 'cat'};
  const st = progState(); if (st && !o.force) { progDetail(); return; }
  const folders = [...new Set(ownR().filter(r => !r.until).map(r => ownFolder(r)).filter(f => f && !f.startsWith(READY_P)))];
  const list = PROG_W[o.weeks];
  const seg = (key, vals, lab) => `<div class="seg" style="margin:4px 0 12px">${vals.map(v => `<button data-pg="${key}:${v}" class="${o[key] == v ? 'on' : ''}">${lab ? lab(v) : v}</button>`).join('')}</div>`;
  modal('Programi s tjednima', `<p class="sm mut" style="margin-top:-4px">Program te vodi tjedan po tjedan: kad ide lakše, kad jače, a na kraju test i sažetak napretka. Propušten tjedan ne preskače, nego čeka.</p>
  <div class="sec">Cilj</div><div class="chips2">${Object.entries(PROG_G).map(([k, l]) => `<button data-pg="goal:${k}" class="${o.goal === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div class="sec">Dana tjedno</div>${seg('days', [3, 4, 5])}
  <div class="sec">Trajanje</div>${seg('weeks', [6, 8, 12], v => v + ' tj.')}
  <div class="sec">Treninzi</div><div class="menu">${[['cat', 'Gotov plan: ' + PROG_G[o.goal] + ' · ' + o.days + ' dana', 'Spotter složi treninge za tvoj cilj']].concat(folders.map(f => ['f:' + f, f, 'tvoj plan iz Mojih treninga'])).map(([k, l, d]) => `<button data-pg="src:${esc(k)}"><span class="row" style="flex-wrap:nowrap;gap:10px;width:100%"><span style="flex:1;text-align:left"><b>${esc(l)}</b><span class="xs mut" style="display:block">${esc(d)}</span></span><span class="ckc${o.src === k ? ' on' : ''}">${o.src === k ? ico('check', 14) : ''}</span></span></button>`).join('')}</div>
  <div class="card" style="margin-top:12px"><b>${PROG_G[o.goal]} · ${o.days} dana · ${o.weeks} tjedana</b>${progBar({list, wk: 0, nowW: 0, P: {days: 1}})}<div class="xs mut">${list.map((k, i) => (i + 1) + '. ' + PH[k][0]).join(' · ')}</div><div class="xs mut" style="margin-top:6px">${esc(PROG_TIP[o.goal])}</div></div>
  <button class="btn p w" id="pgst" style="margin-top:12px">Kreni${new Date().getDay() === 1 ? ' danas' : ' ovaj tjedan'}</button>`, b => {
    b.querySelectorAll('[data-pg]').forEach(x => x.onclick = () => { const i = x.dataset.pg.indexOf(':'), k = x.dataset.pg.slice(0, i), v = x.dataset.pg.slice(i + 1); o[k] = k === 'days' || k === 'weeks' ? +v : v; o.force = true; progModal(o); });
    b.querySelector('#pgst').onclick = () => progStart(o);
  });
}
async function progStart(o) {
  const p = prof(); let folder;
  if (o.src === 'cat') {
    if (!(CATALOG[o.goal] && CATALOG[o.goal][o.days])) { toast('Za ovaj cilj i broj dana još nema plana'); return; }
    folder = await addPlanGroup(buildPlan(o.days, p.exp, o.goal), 'Program · ' + PROG_G[o.goal] + ' ' + o.days + ' dana', true);
  } else { folder = o.src.slice(2); p.planFolder = folder; }
  const q = prof(); q.prog = {id: 'pg_' + uid(), goal: o.goal, days: o.days, weeks: o.weeks, folder, start: weekStart(new Date()).getTime(), at: Date.now()};
  q.planFolder = folder; q.days = o.days; await saveProf(q); Usage.hit('prog_start'); closeModal(); S.tab = 'train'; S.plansView = false; render(); window.scrollTo(0, 0);
  toast('Program je krenuo: tjedan 1 · ' + PH[PROG_W[o.weeks][0]][0]);
}
/* pregled programa u tijeku */
function progDetail() {
  const st = progState(); if (!st) { progModal(); return; } if (st.fin) { progEnd(); return; }
  const P = st.P;
  modal((PROG_G[P.goal] || 'Program') + ' · ' + P.weeks + ' tjedana', `<p class="sm mut" style="margin-top:-4px">${P.days} dana tjedno · plan „${esc(P.folder.startsWith(READY_P) ? P.folder.slice(READY_P.length) : P.folder)}” · ${st.done} / ${st.total} treninga</p>${progBar(st, 12)}
  <div class="card" style="padding:4px 14px;margin-top:12px">${st.list.map((k, i) => `<div class="pgwk${i === st.wk - 1 ? ' cur' : ''}${i < st.wk - 1 ? ' dn' : ''}"><span class="pgn" style="background:${PH[k][1]}">${i < st.wk - 1 ? ico('check', 14) : i + 1}</span><span style="flex:1"><b>${esc(PH[k][0])}</b>${i === st.wk - 1 ? ' <span class="xs" style="color:' + PROG_C + ';font-weight:900">· OVAJ TJEDAN</span>' : ''}<span class="xs mut" style="display:block">${esc(PH[k][2])}</span></span></div>`).join('')}</div>
  <p class="xs mut">${esc(PROG_TIP[P.goal] || '')} „U rezervi” znači koliko si još ponavljanja mogao napraviti.</p>
  <div class="row" style="flex-wrap:nowrap;gap:8px"><button class="btn sm" id="pgdays" style="flex:1">Promijeni broj dana</button><button class="btn sm" id="pgstop" style="flex:1;color:var(--bad)">Prekini program</button></div>`, b => {
    b.querySelector('#pgstop').onclick = () => confirmBox('Prekinuti program?', 'Treninzi i plan ostaju u Mojim treninzima, samo se više ne prate tjedni programa.', 'Prekini', async () => { const q = prof(); q.progDone = (q.progDone || []).concat([Object.assign({}, q.prog, {end: Date.now(), stopped: st.wk})]).slice(-10); q.prog = null; await saveProf(q); closeModal(); render(); toast('Program je prekinut'); }, true);
    b.querySelector('#pgdays').onclick = () => modal('Broj dana', `<p class="sm mut" style="margin-top:-4px">Tjedan programa ostaje isti, mijenja se samo tjedni cilj.</p><div class="seg">${[3, 4, 5].map(d => `<button data-pd="${d}" class="${P.days === d ? 'on' : ''}">${d}</button>`).join('')}</div>`, c => c.querySelectorAll('[data-pd]').forEach(x => x.onclick = async () => { const q = prof(); q.prog.days = +x.dataset.pd; q.days = +x.dataset.pd; await saveProf(q); closeModal(); render(); toast('Program: ' + q.prog.days + ' dana tjedno'); }));
  });
}
/* kraj programa: sažetak i što dalje */
function progEnd() {
  const st = progState(); if (!st) return; const P = st.P;
  const ids = new Set(st.ws.flatMap(w => (w.entries || []).map(e => e.ex))); const rows = [];
  ids.forEach(id => { if (isTime(id) || isCardio(id)) return; const L = st.ws.filter(w => (w.entries || []).some(e => e.ex === id)).sort((a, b) => a.start - b.start); if (L.length < 2) return;
    const best = w => Math.max(0, ...w.entries.filter(e => e.ex === id).flatMap(e => e.sets.filter(working).map(s => e1s(id, s, w.start, w.profile))));
    const a = best(L[0]), b = Math.max(...L.slice(1).map(best)); if (a > 0 && b > a) rows.push([id, a, b, (b - a) / a * 100]); });
  rows.sort((x, y) => y[3] - x[3]); const top = rows.slice(0, 3), avg = top.length ? Math.round(top.reduce((x, y) => x + y[3], 0) / top.length) : 0, mx = top.length ? top[0][3] : 1;
  const prs = st.ws.reduce((n, w) => n + (w.entries || []).reduce((q, e) => q + (e.sets || []).filter(s => s.pr).length, 0), 0);
  const vol = st.ws.reduce((x, w) => x + (w.entries || []).reduce((y, e) => y + (e.sets || []).filter(working).reduce((z, s) => z + setKg(e.ex, s, w.start, w.profile) * (num(s.r) || 0), 0), 0), 0);
  modal('Program završen! 🏁', `<p class="sm mut" style="margin-top:-4px;text-align:center">${esc(PROG_G[P.goal] || '')} · ${P.days} dana · ${P.weeks} tjedana · ${st.ws.length} treninga</p>
  <div class="card" style="text-align:center"><div class="lbl2" style="color:var(--c-prog)">SNAGA OD PRVOG TJEDNA</div><div style="font-size:46px;font-weight:900;color:var(--c-prog);line-height:1.1">${avg > 0 ? '+' + avg + ' %' : '—'}</div><div class="xs mut">${plural(prs, 'novi rekord', 'nova rekorda', 'novih rekorda')} · ${Math.round(vol / 100) / 10} t dignuto</div></div>
  ${top.length ? `<div class="card"><div class="lbl2">NAJVEĆI NAPREDAK</div>${top.map(r => `<div class="pgr"><span class="pgn">${esc(exName(r[0]))}</span><span class="pgb"><i style="width:${Math.max(8, r[3] / mx * 100)}%"></i></span><b class="pgv">+${Math.round(r[3])} %</b></div>`).join('')}</div>` : ''}
  <div class="card"><div class="lbl2">ŠTO DALJE?</div><div class="sm" style="margin-top:6px">Najbolje: tjedan lakše, pa isti program ispočetka s novim kilama. Ili probaj drugi cilj.</div></div>
  <button class="btn p w" id="pgagain">Kreni ispočetka (krug 2)</button><div class="row" style="flex-wrap:nowrap;gap:8px;margin-top:8px"><button class="btn sm" id="pgnew" style="flex:1">Drugi program</button><button class="btn sm" id="pgclose" style="flex:1">Završi</button></div>`, b => {
    const arch = q => { q.progDone = (q.progDone || []).concat([Object.assign({}, q.prog, {end: Date.now(), gain: avg})]).slice(-10); };
    b.querySelector('#pgagain').onclick = async () => { const q = prof(); arch(q); q.prog = Object.assign({}, P, {id: 'pg_' + uid(), start: weekStart(new Date(Date.now() + 7 * 864e5)).getTime(), at: Date.now(), round: (P.round || 1) + 1}); q.planMode = q.planMode || {}; q.planMode[P.folder] = {mode: 'deload', weeks: 1, start: Date.now(), end: weekStart(new Date(Date.now() + 7 * 864e5)).getTime()}; await saveProf(q); closeModal(); render(); toast('Ovaj tjedan lakše, krug 2 kreće od ponedjeljka'); };
    b.querySelector('#pgnew').onclick = async () => { const q = prof(); arch(q); q.prog = null; await saveProf(q); progModal(); };
    b.querySelector('#pgclose').onclick = async () => { const q = prof(); arch(q); q.prog = null; await saveProf(q); closeModal(); render(); };
  });
}
/* ---------- postavke (#37) ---------- */
function settingsModal(focus) {
  S.fromGear = false;
  Usage.hit('settings');
  const p = prof(); const gyms = p.gyms || [];
  const vac = (p.vac || []).filter(v => v.t >= dstr(new Date()));
  const unitTxt = (p.unit === 'lb' ? 'lb' : 'kg') + (p.smallStep ? ' · mali korak' : '');
  const ag = gyms.find(g => g.id === p.gym);
  const cg = p.cardioGoal ?? 150;
  const tgl = (id, on, l, d) => `<div class="mi" style="cursor:default"><span class="l">${l}<span class="exen">${d}</span></span><button class="tgl${on ? ' on' : ''}" id="${id}" aria-pressed="${!!on}" aria-label="${l}"></button></div>`;
  modal('Postavke', `<input class="in" id="stq" placeholder="Traži postavku, npr. odmor, kg, obavijesti" autocomplete="off" style="width:100%;margin-bottom:6px"><div class="sec" style="margin-top:6px">Profil</div><div class="sgrp">${mis('st_bas', 'id', 'Osnovni podaci', 'cilj, iskustvo, dani, visina')}</div><div class="sec">Trening</div><div class="sgrp">
  ${mis('st_plan', 'list', 'Moj tjedni plan', esc(planLabel(p.planFolder) || 'nije odabran'))}
  ${mis('st_gyms', 'dumb', 'Moj gym i oprema', ag ? esc(ag.name) + ' · ' + (ag.eq || []).length + ' opreme' : 'nije upisan')}
  ${mi('st_u', 'gauge', 'Jedinice i povećanje težine', unitTxt)}
  ${mi('st_pl', 'disc', 'Pločice i zagrijavanje')}
  ${tgl('st_rest', !p.restOff, 'Automatski odmor', 'Nakon serije se sam pokrene odmor')}</div>
  <div class="sec">Motivacija</div><div class="sgrp">
  ${mis('st_ntf', 'bell', 'Obavijesti', Push.on() ? 'uključene' : 'isključene')}
  ${mis('st_av', 'user', 'Avatar', p.av && p.av.hide ? 'samo na profilu' : 'na početnoj i profilu')}
  ${mis('st_ch', 'bolt', 'Dnevni izazov', p.chOn ? 'uključen' : 'isključen')}
  ${mis('st_vac', 'sun', 'Godišnji odmor', vac.length ? 'od ' + fmtDs(vac[0].f) : 'čuva niz dok si na odmoru')}</div>
  <div class="sec">Kardio, kalorije i prehrana</div><div class="sgrp">
  ${mis('st_cardio', 'heart', 'Tjedni cilj kardija i kalorije', (cg ? cg + ' min tjedno' : 'bez cilja') + ' · kalorije ' + (p.kcalOn ? 'uključene' : 'isključene'))}
  ${mis('st_food', 'list', 'Prehrana', Food.on() ? 'uključena · upis hrane i barkod' : 'isključena · upis hrane i barkod')}</div>
  <div class="sec">Izgled i jezik</div><div class="sgrp">
  ${mis('st_look', 'palette', 'Izgled: tema, boja, veličina teksta', ({light: 'Svijetla', dark: 'Tamna', auto: 'Automatska'})[p.theme || 'light'] + ' · ' + (COLN[COLORS.indexOf(p.color)] || 'Tirkizna') + ' · Hrvatski')}</div>
  <div class="sec">Privatnost i podaci</div><div class="sgrp">
  ${Cloud.partner ? tgl('st_shb', p.shareBasics, 'Partner vidi moje osnovne podatke', 'Spol, dob i visina') : ''}
  ${mi('st_bak', 'dl', 'Preuzmi sigurnosnu kopiju', 'JSON')}<a class="mi" href="privatnost.html" target="_blank" style="text-decoration:none"><span class="ic">${ico('doc')}</span><span class="l">Pravila privatnosti</span><span class="mut">${ico('chev', 16)}</span></a>
  ${mi('st_del', 'trash', 'Obriši račun', '', 'dg')}</div>`, b => {
    b.querySelector('#st_bas').onclick = () => basicsModal();
    if (focus) { const sec = [...b.querySelectorAll('.sec')].find(x => x.textContent.trim() === focus); if (sec) setTimeout(() => { sec.scrollIntoView({block: 'start'}); sec.style.color = 'var(--acct, var(--acc))'; }, 60); }
    const sq = b.querySelector('#stq'); sq.oninput = () => { const q = fNorm(sq.value.trim()); let cur = null, any = false; [...b.querySelector('#mb') ? b.querySelector('#mb').children : b.children].forEach(el => { if (el === sq) return; if (el.classList.contains('sec')) { cur = el; el._n = 0; el.style.display = q ? 'none' : ''; return; } if (el.classList.contains('sgrp')) { let n = 0; el.querySelectorAll('.mi').forEach(m => { const v = !q || fNorm(m.textContent).includes(q); m.style.display = v ? '' : 'none'; if (v) n++; }); el.style.display = n ? '' : 'none'; if (cur && n && q) cur.style.display = ''; if (n) any = true; } }); let e = b.querySelector('#stnone'); if (!e) { e = document.createElement('p'); e.id = 'stnone'; e.className = 'sm mut'; e.textContent = 'Nema takve postavke. Pokušaj drugu riječ.'; sq.after(e); } e.style.display = q && !any ? '' : 'none'; };
    b.querySelector('#st_plan').onclick = () => planPicker();
    b.querySelector('#st_gyms').onclick = () => gymsModal();
    b.querySelector('#st_u').onclick = () => unitsModal(false);
    b.querySelector('#st_pl').onclick = () => toolsModal();
    b.querySelector('#st_rest').onclick = async () => { p.restOff = !p.restOff; await saveProf(p); toast(p.restOff ? 'Automatski odmor isključen' : 'Automatski odmor uključen'); settingsModal(); };
    b.querySelector('#st_ntf').onclick = () => notifModal();
    b.querySelector('#st_av').onclick = () => avatarModal();
    b.querySelector('#st_ch').onclick = () => chSettingsModal();
    b.querySelector('#st_vac').onclick = () => vacationModal();
    b.querySelector('#st_cardio').onclick = () => cardioSetModal();
    b.querySelector('#st_food').onclick = () => foodSetModal();
    b.querySelector('#st_look').onclick = () => lookModal();
    const shb = b.querySelector('#st_shb'); if (shb) shb.onclick = async () => { p.shareBasics = !p.shareBasics; await saveProf(p); toast(p.shareBasics ? 'Partner sad vidi osnovne podatke' : 'Osnovni podaci su sad samo tvoji'); settingsModal(); };
    b.querySelector('#st_bak').onclick = async () => { if (Food.on() || Food.ok) { try { await Food.load(); } catch (e) {} } const mine = (c, x) => Cloud.isMine(c, x.id, x); const data = JSON.stringify({exported: new Date().toISOString(), profiles: S.profiles.filter(x => mine('profiles', x)), basics: S.basics, routines: S.routines.filter(x => mine('routines', x)), custom: S.custom.filter(x => mine('exercises', x)), workouts: S.workouts.filter(x => mine('workouts', x)), bodyweight: S.bw, food: Food.ok ? Object.values(Food.days) : undefined, foods: Food.ok ? Food.mine : undefined}, null, 1); Downloads.save({filename: 'spotter-kopija-' + dstr(new Date()) + '.json', data: new Blob([data], {type: 'application/json'})}); };
    b.querySelector('#st_del').onclick = () => confirmBox('Obrisati račun?', 'Trajno se brišu tvoj račun, profil, planovi, treninzi, vaga i prijave. Ovo se ne može poništiti. Prije toga možeš preuzeti sigurnosnu kopiju.', 'Obriši sve', async () => { const {error} = await Cloud.sb.rpc('delete_my_account'); if (error) { toast('Brisanje nije uspjelo'); return; } ls.set('tl_draft_' + S.pid, null); await Cloud.sb.auth.signOut(); location.reload(); }, true);
  });
}
function lookModal() {
  const p = prof();
  modal('Izgled, tekst i jezik', `<div class="sec" style="margin-top:0">Tema</div><div class="seg" style="margin:0 0 8px">${[['light', 'Svijetla'], ['dark', 'Tamna'], ['auto', 'Automatski']].map(([k, l]) => `<button data-thm="${k}" class="${(p.theme || 'light') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <p class="xs mut" style="margin:0 0 12px">Automatski prati postavku mobitela.</p>
  <div class="sec">Veličina teksta</div><div class="seg" style="margin:0 0 8px">${[['n', 'Normalno'], ['v', 'Veće'], ['x', 'Najveće']].map(([k, l]) => `<button data-txt="${k}" class="${(p.txt || ls.get('tl_txt', 'n')) === k ? 'on' : ''}" style="font-size:${k === 'n' ? 14 : k === 'v' ? 16 : 18}px">${l}</button>`).join('')}</div>
  <p class="xs mut" style="margin:0 0 12px">Povećava tekst i tipke u cijeloj aplikaciji.</p>
  <div class="sec">Boja</div><div class="swa">${COLORS.map((c, i) => `<button data-col="${c}" class="${p.color === c ? 'on' : ''}" aria-label="${COLN[i]}"><i style="background:${c}">${p.color === c ? '✓' : ''}</i>${COLN[i]}</button>`).join('')}</div>
  <div class="sec">Jezik aplikacije</div><div class="seg" style="margin:0"><button class="${LANG.cur() === 'hr' ? 'on' : ''}" id="lhr" aria-pressed="${LANG.cur() === 'hr'}">Hrvatski</button><button id="len" class="${LANG.cur() === 'en' ? 'on' : ''}"${S.isAdmin || LANG.cur() === 'en' ? '' : ' aria-disabled="true" style="opacity:.5"'}>English${S.isAdmin || LANG.cur() === 'en' ? ' · beta' : ' · uskoro'}</button></div>
  <p class="xs mut" style="margin:6px 0 12px">${LANG.cur() === 'en' ? 'Engleski je u probi: dio teksta još je na hrvatskom.' : 'Zasad je aplikacija samo na hrvatskom.'}</p>
  <div class="sec">Nazivi vježbi</div><div class="seg vseg" style="margin:0" role="group" aria-label="Nazivi vježbi">${[['hr', 'Hrvatski'], ['hren', 'Hrvatski i engleski'], ['en', 'Engleski']].map(([k, l]) => `<button data-exl="${k}" class="${exLang() === k ? 'on' : ''}" aria-pressed="${exLang() === k}">${l}</button>`).join('')}</div>
  <p class="xs mut" style="margin:6px 0 0">${{hr: 'Npr. „Potisak s ravne klupe (šipka)”.', hren: 'Npr. „Potisak s ravne klupe (šipka)”, a ispod sitnije „Bench Press (Barbell)”.', en: 'Npr. „Bench Press (Barbell)”.'}[exLang()]} Tražilica uvijek prepoznaje oba jezika.</p>
  <div class="sec">Pozadina</div><div class="seg" style="margin:0">${BG_OPT.map(([k, l]) => `<button data-bgs="${k}" class="${(document.documentElement.dataset.bg || 'mrlje') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <div class="sec">Animacije</div><div class="seg" style="margin:0">${[['full', 'Pune'], ['red', 'Smanjene']].map(([k, l]) => `<button data-anim="${k}" class="${(p.anim || 'full') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <p class="xs mut" style="margin:6px 0 0">${AV_RM() ? 'Na mobitelu je uključeno smanjeno kretanje, pa su animacije smanjene.' : 'Smanjene: bez konfeta, iskrica i miješanja karata. Sve se samo mirno pojavi.'}</p>
  <button class="btn w" id="lk_back" style="margin-top:16px">Natrag na postavke</button>`, b => {
    b.querySelectorAll('[data-bgs]').forEach(x => x.onclick = async () => { p.bgs = x.dataset.bgs; applyBg(p.bgs); await saveProf(p); Usage.hit('bg_' + p.bgs); lookModal(); });
    b.querySelectorAll('[data-anim]').forEach(x => x.onclick = async () => { p.anim = x.dataset.anim; await saveProf(p); Usage.hit('anim_' + p.anim); lookModal(); });
    b.querySelector('#len').onclick = () => { if (!S.isAdmin && LANG.cur() !== 'en') { toast('English is coming soon. Za sada je sve na hrvatskom.'); return; } if (LANG.cur() === 'en') return; ls.set('tl_lang', 'en'); location.reload(); };
    { const h = b.querySelector('#lhr'); if (h) h.onclick = () => { if (LANG.cur() === 'hr') return; ls.set('tl_lang', 'hr'); location.reload(); }; }
    b.querySelectorAll('[data-exl]').forEach(x => x.onclick = async () => { const L = x.dataset.exl; ls.set('tl_exlang', L); rebuildEx(); p.exLang = L; await saveProf(p); Usage.hit('exlang_' + L); render(); lookModal(); });
    b.querySelectorAll('[data-col]').forEach(x => x.onclick = async () => { p.color = x.dataset.col; await saveProf(p); render(); lookModal(); });
    b.querySelectorAll('[data-txt]').forEach(x => x.onclick = async () => { p.txt = x.dataset.txt; applyText(p.txt); await saveProf(p); render(); lookModal(); });
    b.querySelectorAll('[data-thm]').forEach(x => x.onclick = async () => { p.theme = x.dataset.thm; applyTheme(p.theme); await saveProf(p); render(); lookModal(); });
    b.querySelector('#lk_back').onclick = () => settingsModal();
  });
}
function gymsModal() {
  const p = prof(); const gyms = p.gyms || [];
  modal('Moj gym i oprema', `<p class="sm mut" style="margin:0 0 10px">Upiši koje bučice, pločice i sprave tvoja teretana ima. Prijedlozi težine tada idu samo na težine koje stvarno postoje, a zamjene i „Samo moj gym” na sprave koje imaš.</p>
  <div class="sgrp"${gyms.length ? '' : ' hidden'}>${gyms.map(g => `<button class="mi" data-gym="${esc(g.id)}"><span class="ic" style="${p.gym === g.id ? 'background:var(--acc);color:var(--on)' : ''}">${ico('dumb')}</span><span class="l">${esc(g.name)}<span class="exen">${p.gym === g.id ? 'aktivan · ' : ''}${(g.eq || []).length} opreme · ${(g.db || []).length ? 'bučice ' + g.db.length + ' težina u ' + g.dbUnit : 'bučice nisu upisane'}</span></span><span class="mut">${ico('chev', 16)}</span></button>`).join('')}</div>
  <button class="btn w" id="st_gadd" style="border-style:dashed;color:var(--acct);margin-top:8px">+ Dodaj gym</button>
  <button class="btn w" id="gy_back" style="margin-top:8px">Natrag na postavke</button>`, b => {
    b.querySelectorAll('[data-gym]').forEach(x => x.onclick = () => gymModal(gyms.find(g => g.id === x.dataset.gym)));
    b.querySelector('#st_gadd').onclick = () => gymModal(null);
    b.querySelector('#gy_back').onclick = () => settingsModal();
  });
}
function cardioSetModal() {
  const p = prof(); const cg = p.cardioGoal ?? 150;
  modal('Kardio i kalorije', `<div class="sec" style="margin-top:0">Tjedni cilj kardija</div><p class="xs mut" style="margin:0 0 8px">Minute umjerene aktivnosti tjedno (jaki kardio broji se dvostruko). Bez cilja se kartica Kardio u Napretku skriva.</p>
  <div class="mchips" style="flex-wrap:wrap;overflow:visible">${[0, 15, 30, 60, 90, 120, 150, 200, 300].map(v => `<button data-cg=""${v}" class="${cg === v ? 'on' : ''}">${v ? v + ' min' : 'Bez cilja'}</button>`).join('')}</div>
  <div class="sec">Procjena kalorija</div>
  <div class="mi" style="cursor:default"><span class="l">Prikaži okvirnu potrošnju<span class="exen">Iz vrste, trajanja i tvoje tjelesne težine; može odstupati 20–30 %</span></span><button class="tgl${p.kcalOn ? ' on' : ''}" id="st_kcal" aria-pressed="${!!p.kcalOn}" aria-label="Procjena kalorija"></button></div>
  ${p.kcalOn && !(S.bw || []).some(x => x.profile === S.pid && x.kg) ? `<div class="row" style="flex-wrap:nowrap;padding:8px 2px"><span style="flex:1" class="sm">Tvoja tjelesna težina (nema je na vagi)</span><input class="in" id="st_kg" inputmode="decimal" style="width:90px" value="${esc(p.kcalKg || '')}" placeholder="kg"></div>` : ''}
  <button class="btn w" id="cs_back" style="margin-top:16px">${S.fromGear ? 'Zatvori' : 'Natrag na postavke'}</button>`, b => {
    b.querySelectorAll('[data-cg]').forEach(x => x.onclick = async () => { p.cardioGoal = +x.dataset.cg; await saveProf(p); render(); cardioSetModal(); });
    b.querySelector('#st_kcal').onclick = async () => { p.kcalOn = !p.kcalOn; await saveProf(p); toast(p.kcalOn ? 'Procjena kalorija uključena' : 'Procjena kalorija isključena'); cardioSetModal(); };
    const skg = b.querySelector('#st_kg'); if (skg) skg.onchange = async () => { const v = num(skg.value); if (v != null && (v <= 0 || v > 300)) { toast('Tjelesna težina mora biti između 0 i 300 kg'); return; } p.kcalKg = v || undefined; await saveProf(p); toast('Spremljeno'); };
    b.querySelector('#cs_back').onclick = () => S.fromGear ? closeModal() : settingsModal();
  });
}
const fmtDs = s => { const [y, m, d] = s.split('-'); return +d + '. ' + +m + '.'; };

/* ---------- Moj gym ---------- */
const DB_KG = [1, 2, 2.5, 3, 4, 5, 6, 7, 7.5, 8, 9, 10, 12, 12.5, 14, 15, 16, 17.5, 18, 20, 22, 22.5, 24, 25, 26, 27.5, 28, 30, 32, 32.5, 34, 35, 36, 37.5, 40, 42.5, 45, 47.5, 50];
const DB_LB = [2.5, 3, 5, 8, 10, 12, 15, 17.5, 20, 22.5, 25, 27.5, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120];
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5];
const GYM_GROUPS = [
  ['Klupe i slobodni utezi', [['bench', 'Ravna klupa'], ['incline', 'Kosa klupa'], ['decline', 'Negativna klupa'], ['rack', 'Stalak za čučanj'], ['smith', 'Smith sprava'], ['ez', 'EZ šipka'], ['trapbar', 'Trap šipka'], ['landmine', 'Landmine'], ['kb', 'Kettlebell'], ['medball', 'Medicinka'], ['box', 'Kutija za skokove'], ['bands', 'Elastične gume'], ['trx', 'TRX / prstenovi'], ['cable', 'Sajla / kabel'], ['htbench', 'Klupa za hip thrust'], ['nordic', 'Oslonac za nordijski pregib'], ['sled', 'Sanjke za guranje'], ['battle', 'Konopci (battle ropes)']]],
  ['Prsa', [['chestm', 'Sprava za prsa'], ['chestinc', 'Kosa sprava za prsa'], ['pecdeck', 'Butterfly (pec deck)'], ['dips', 'Razboj']]],
  ['Leđa', [['latpd', 'Lat sprava'], ['rowm', 'Veslanje u sjedu (sprava)'], ['tbar', 'T-bar veslanje'], ['csrow', 'Veslanje s osloncem na prsa'], ['pullup', 'Šipka za zgibove'], ['assist', 'Potpomognuti zgibovi'], ['pullm', 'Pullover sprava'], ['hyper', 'Klupa za hiperekstenziju'], ['isorow', 'Iso-lateral veslanje (Hammer)'], ['backext', 'Sprava za ekstenziju leđa']]],
  ['Ramena', [['shpress', 'Sprava za potisak ramena'], ['latraise', 'Sprava za odručenje'], ['revpec', 'Obrnuti butterfly']]],
  ['Ruke', [['preacher', 'Scott klupa'], ['bicm', 'Sprava za biceps'], ['trim', 'Sprava za triceps']]],
  ['Noge i gluteus', [['legpress', 'Nožni potisak'], ['hack', 'Hack čučanj'], ['pendulum', 'Pendulum čučanj'], ['vsquat', 'V-squat'], ['belt', 'Belt squat'], ['sissy', 'Klupa za sissy čučanj'], ['legext', 'Ekstenzija nogu'], ['legcurl', 'Pregib nogu ležeći'], ['legcurls', 'Pregib nogu u sjedu'], ['abd', 'Abduktor'], ['add', 'Aduktor'], ['hipm', 'Sprava za potisak kukom'], ['kickm', 'Sprava za zabacivanje noge'], ['calf', 'Listovi stojeći'], ['calfs', 'Listovi u sjedu'], ['ghd', 'GHD'], ['revhyper', 'Reverse hyper']]],
  ['Trbuh', [['abm', 'Sprava za trbušnjake'], ['captain', 'Kapetanova stolica'], ['abbench', 'Klupa za trbušnjake'], ['abwheel', 'Kotačić za trbuh'], ['torso', 'Sprava za rotaciju trupa']]],
  ['Kardio', [['tread', 'Traka za trčanje'], ['bike', 'Sobni bicikl'], ['rower', 'Veslački ergometar'], ['ellip', 'Eliptični trenažer'], ['stairs', 'Stepenice'], ['airbike', 'Air bike'], ['ski', 'Ski erg'], ['jrope', 'Uže za preskakanje']]]];
const GYM_EQ = GYM_GROUPS.flatMap(g => g[1]);
/* kardio vrsta → sprava u gymu */
const CARDIO_EQ = {c_rope: 'jrope', c_walk: 'tread', c_run: 'tread', c_bike: 'bike', c_row: 'rower', c_ellip: 'ellip', c_stairs: 'stairs', c_airbike: 'airbike', c_ski: 'ski'};
const gymHas = (id, pid) => { const g = activeGym(pid); if (!g || !(g.eq || []).length) return true; return needIn(id, new Set(g.eq)); };
const activeGym = pid => { const p = prof(pid || S.pid) || {}; return (p.gyms || []).find(g => g.id === p.gym) || null; };
function gymModal(g0) {
  Usage.hit('gym');
  const p = prof(); const isNew = !g0;
  const G = Object.assign({id: 'g_' + uid(), name: '', dbUnit: 'kg', db: [], bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25], cable: 5, eq: []}, g0 ? JSON.parse(JSON.stringify(g0)) : {});
  let active = isNew ? !(p.gyms || []).length || true : p.gym === G.id; const openG = new Set(G.eq.length ? [] : [0]);
  const draw = () => {
    const cand = [...new Set((G.dbUnit === 'lb' ? DB_LB : DB_KG).concat(G.db))].sort((a, b) => a - b);
    modal(isNew ? 'Novi gym' : G.name || 'Gym', `<label class="sm mut" for="gnm2">Naziv</label><input class="in" id="gnm2" maxlength="40" value="${esc(G.name)}" placeholder="npr. Fitness Plus Ožujska">
    <div class="row" style="flex-wrap:nowrap;margin:12px 0 0"><span style="flex:1;font-weight:600">Ovo je moj trenutni gym</span><button class="tgl${active ? ' on' : ''}" id="gact" aria-pressed="${active}" aria-label="Trenutni gym"></button></div>
    <div class="sec">Bučice</div><div class="row" style="flex-wrap:nowrap;margin-bottom:10px"><span style="flex:1" class="sm">Jedinica na bučicama</span><div class="seg" style="margin:0;width:140px"><button data-du="kg" class="${G.dbUnit === 'kg' ? 'on' : ''}">kg</button><button data-du="lb" class="${G.dbUnit === 'lb' ? 'on' : ''}">lb</button></div></div>
    <p class="xs mut" style="margin:0 0 8px">Označi težine koje postoje (${G.db.length} označeno).</p>
    <div class="dbl">${cand.map(w => `<button data-db="${w}" class="${G.db.includes(w) ? 'on' : ''}">${String(w).replace('.', ',')}</button>`).join('')}</div>
    <div class="row" style="margin-top:8px"><input class="in" id="gdbx" inputmode="decimal" placeholder="druga težina" style="flex:1"><button class="btn sm" id="gdbadd">Dodaj</button></div>
    <div class="sec">Šipka i pločice (kg)</div><div class="row" style="flex-wrap:nowrap"><span style="flex:1" class="sm">Težina šipke</span><input class="in" id="gbar" inputmode="decimal" value="${esc(fmt(G.bar))}" style="width:90px;text-align:center"></div>
    <div class="dbl" style="margin-top:10px">${PLATES.map(w => `<button data-pl="${w}" class="${G.plates.includes(w) ? 'on' : ''}">${String(w).replace('.', ',')}</button>`).join('')}</div>
    <div class="sec">Sajla / sprave</div><div class="row" style="flex-wrap:nowrap"><span style="flex:1" class="sm">Korak utega</span><div class="seg" style="margin:0;width:200px">${[1, 2.5, 5].map(v => `<button data-cs="${v}" class="${G.cable === v ? 'on' : ''}">${fmt(v)} kg</button>`).join('')}</div></div>
    <div class="sec">Oprema <span class="xs mut" style="font-weight:600">· ${G.eq.length} označeno</span></div>
    <p class="xs mut" style="margin:-2px 0 8px">Označi što tvoj gym ima. Koristi se za „Sprava zauzeta”, zamjene, „Samo moj gym” kod dodavanja vježbi i kardio.</p>
    ${GYM_GROUPS.map(([gn, ks], gi) => { const n = ks.filter(([k]) => G.eq.includes(k)).length; const all = n === ks.length; return `<details class="geg"${openG.has(gi) ? ' open' : ''} data-gg="${gi}"><summary><span style="flex:1">${gn}</span><span class="xs mut">${n}/${ks.length}</span></summary><div class="gch">${ks.map(([k, l]) => `<button data-eq2="${k}" class="${G.eq.includes(k) ? 'on' : ''}">${G.eq.includes(k) ? '✓ ' : ''}${l}</button>`).join('')}</div><button class="btn sm" data-gall="${gi}" style="margin-top:8px">${all ? 'Odznači sve' : 'Označi sve'}</button></details>`; }).join('')}
    <button class="btn p w" id="gsv2">Spremi</button>${isNew ? '' : '<div style="height:8px"></div><button class="btn d w" id="gdel">Obriši gym</button>'}`, b => {
      tipMaybe('gym', 700, true);
      const sync = () => { G.name = b.querySelector('#gnm2').value.trim(); const br = num(b.querySelector('#gbar').value); if (br != null) G.bar = br; };
      const tog = (arr, v) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); arr.sort((a, c) => typeof a === 'number' ? a - c : 0); };
      b.querySelector('#gact').onclick = () => { sync(); active = !active; draw(); };
      b.querySelectorAll('[data-du]').forEach(x => x.onclick = () => { sync(); if (G.dbUnit !== x.dataset.du) { G.dbUnit = x.dataset.du; G.db = []; } draw(); });
      b.querySelectorAll('[data-db]').forEach(x => x.onclick = () => { sync(); tog(G.db, +x.dataset.db); draw(); });
      b.querySelector('#gdbadd').onclick = () => { sync(); const v = num(b.querySelector('#gdbx').value); if (v > 0 && v < 200 && !G.db.includes(v)) { G.db.push(v); G.db.sort((a, c) => a - c); } draw(); };
      b.querySelectorAll('[data-pl]').forEach(x => x.onclick = () => { sync(); tog(G.plates, +x.dataset.pl); G.plates.sort((a, c) => c - a); draw(); });
      b.querySelectorAll('[data-cs]').forEach(x => x.onclick = () => { sync(); G.cable = +x.dataset.cs; draw(); });
      b.querySelectorAll('[data-eq2]').forEach(x => x.onclick = () => { sync(); const i = G.eq.indexOf(x.dataset.eq2); if (i >= 0) G.eq.splice(i, 1); else G.eq.push(x.dataset.eq2); draw(); });
      b.querySelectorAll('details[data-gg]').forEach(d => d.ontoggle = () => { if (d.open) openG.add(+d.dataset.gg); else openG.delete(+d.dataset.gg); });
      b.querySelectorAll('[data-gall]').forEach(x => x.onclick = () => { sync(); const ks = GYM_GROUPS[+x.dataset.gall][1].map(k => k[0]); const all = ks.every(k => G.eq.includes(k)); G.eq = G.eq.filter(k => !ks.includes(k)); if (!all) G.eq.push(...ks); openG.add(+x.dataset.gall); draw(); });
      b.querySelector('#gsv2').onclick = async () => { sync(); if (!G.name) { toast('Upiši naziv'); return; } const gs = (p.gyms || []).filter(x => x.id !== G.id); gs.push(G); p.gyms = gs; if (active) p.gym = G.id; else if (p.gym === G.id) delete p.gym; await saveProf(p); toast('Gym spremljen'); render(); gymsModal(); };
      const del = b.querySelector('#gdel'); if (del) del.onclick = () => confirmBox('Obrisati gym?', 'Brišu se samo postavke opreme za ' + (G.name || 'ovaj gym') + '. Treninzi ostaju.', 'Obriši', async () => { p.gyms = (p.gyms || []).filter(x => x.id !== G.id); if (p.gym === G.id) delete p.gym; await saveProf(p); render(); gymsModal(); }, true);
    });
  };
  draw();
}
/* raspoložive težine bučica aktivnog gyma u kg */
function dbList(exId, pid) { if (!EX[exId] || EX[exId].eq !== 'db') return null; const g = activeGym(pid); if (!g || !(g.db || []).length) return null; if (((prof(pid || S.pid) || {}).exUnit || {})[exId]) return null; return g.db.map(w => g.dbUnit === 'lb' ? w * LB : w).sort((a, b) => a - b); }
function dbUp(exId, kg, pid) { const L = dbList(exId, pid); if (!L) return null; return L.find(w => w > kg + 1e-6) || null; }
function dbDown(exId, kg, pid) { const L = dbList(exId, pid); if (!L) return null; const c = L.filter(w => w <= kg + 1e-6); return c.length ? c[c.length - 1] : L[0]; }

/* ---------- godišnji odmor (#13) ---------- */
function vacationModal() {
  Usage.hit('vacation');
  const p = prof(); const t = dstr(new Date());
  const list = (p.vac || []).slice().sort((a, b) => a.f < b.f ? -1 : 1);
  modal('Godišnji odmor', `<p class="sm mut" style="margin-top:0">Upiši kad si na odmoru. Tjedni u kojima si na odmoru barem 3 dana ne prekidaju niz, a ni dnevni izazov se tih dana ne računa.</p>
  <div class="row"><div style="flex:1"><label class="sm mut" for="vf">Od</label><input class="in" type="date" id="vf" min="${t}"></div><div style="flex:1"><label class="sm mut" for="vt">Do</label><input class="in" type="date" id="vt" min="${t}"></div></div><div style="height:10px"></div><button class="btn p w" id="vadd">Dodaj odmor</button>
  ${list.length ? '<div class="sec">Upisani odmori</div>' + list.map((v, i) => `<div class="mrow"><span class="n" style="flex:1;width:auto">${fmtDs(v.f)} – ${fmtDs(v.t)} ${v.t.slice(0, 4)}.${v.t < t ? ' <span class="xs mut">(prošao)</span>' : ''}</span><button class="btn sm d" data-vrm="${esc(v.f + '|' + v.t)}">Ukloni</button></div>`).join('') : ''}`, b => {
    b.querySelector('#vadd').onclick = async () => { const f = b.querySelector('#vf').value, to = b.querySelector('#vt').value; if (!f || !to) { toast('Upiši oba datuma'); return; } if (to < f) { toast('Kraj je prije početka'); return; } if ((pdate(to) - pdate(f)) / 864e5 > 60) { toast('Najviše 60 dana odjednom'); return; } p.vac = (p.vac || []).concat([{f, t: to}]); await saveProf(p); toast('Odmor upisan. Uživaj!'); render(); vacationModal(); };
    b.querySelectorAll('[data-vrm]').forEach(x => x.onclick = async () => { const [f, to] = x.dataset.vrm.split('|'); p.vac = (p.vac || []).filter(v => !(v.f === f && v.t === to)); await saveProf(p); render(); vacationModal(); });
  });
}

/* ---------- dnevni izazov po izboru (#29) ---------- */
const CH_FOCUS = [['mix', 'Mješovito'], ['legs', 'Noge'], ['core', 'Core i mobilnost'], ['upper', 'Gornji dio']];
/* privremeni plan (s datumom 'until'): vlastiti, ili partnerov ako pratiš partnerov plan; vrijedi od tjedna u kojem završava (ili od 'from') */
function tmpNote(list) { const r = list[0], f = pdate(r.from || dstr(weekStart(pdate(r.until)))), d = x => x.getDate() + '. ' + (x.getMonth() + 1) + '.', u = pdate(r.until), on = dstr(new Date()) >= dstr(f); const who = Cloud.isMine('routines', r.id, r) ? (Cloud.partner ? 'za tebe i partnera' : '') : 'od partnera'; return (on ? 'aktivan do ' + d(u) : 'automatski od ' + DAYS[f.getDay()].toLowerCase() + ' ' + d(f) + ' do ' + d(u)) + (who ? ' · ' + who : ''); }
/* partnerov privremeni plan: vrijedi i tebi ako pratiš njegov plan, ako si uključio automatsko preuzimanje (p.planSync) ili ako si ga prihvatio (p.tmpAcc[folder] = 1) */
const tmpTake = (p, f) => { const pf = p.planFolder || ''; return pf.startsWith('partner:') || p.planSync === true || ((p.tmpAcc || {})[f] === 1); };
const partnerTmp = () => myR().filter(r => r.until && !r.priv && !Cloud.isMine('routines', r.id, r));
function tmpPlan(today) { const p = prof() || {}, from = r => r.from || dstr(weekStart(pdate(r.until))); const own = ownR().filter(r => r.until && today >= from(r)); if (own.length) return own; return partnerTmp().filter(r => today >= from(r) && tmpTake(p, ownFolder(r))); }
/* kartica na početnoj: partner je složio privremeni plan → želiš li ga i ti? */
function tmpOffer() {
  const p = prof() || {}; if (!Cloud.partner) return ''; const acc = p.tmpAcc || {};
  const fs = [...new Set(partnerTmp().map(ownFolder))].filter(f => !tmpTake(p, f) && acc[f] == null); if (!fs.length) return '';
  const f = fs[0], list = partnerTmp().filter(r => ownFolder(r) === f), pp = partnerProf(), nm = (pp && pp.name) || 'Partner';
  return `<div class="card tmpo"><b>${esc(nm)} je složio plan „${esc(f)}”</b><div class="sm mut" style="margin:4px 0 10px">${list.length} ${list.length === 1 ? 'trening' : list.length < 5 ? 'treninga' : 'treninga'} · ${esc(tmpNote(list).replace(/ · .*$/, '').replace(/\.$/, ''))}. Želiš li ga i ti, pa da ti Spotter taj tjedan predlaže iste treninge?</div>
  <div class="row" style="gap:8px"><button class="btn p" data-tmpok="${esc(f)}" style="flex:1">Da, i meni</button><button class="btn" data-tmpno="${esc(f)}" style="flex:1">Ne, hvala</button></div>
  <label class="row sm" style="gap:8px;margin-top:10px;align-items:center;flex-wrap:nowrap"><input type="checkbox" id="tmpsync" style="width:20px;height:20px"> Ubuduće automatski preuzmi planove za praznike i posebne tjedne koje složi ${esc(nm)}</label></div>`;
}
function bindTmpOffer() {
  const go = async (f, v) => { const p = prof(); p.tmpAcc = Object.assign({}, p.tmpAcc || {}, {[f]: v}); const sy = $('#tmpsync'); if (sy && sy.checked) p.planSync = true; await saveProf(p); toast(v ? 'Plan „' + f + '” je i tvoj' + (p.planSync ? ', a sljedeći će se preuzimati sami' : '') : 'U redu, ostaješ na svom planu'); render(); };
  document.querySelectorAll('[data-tmpok]').forEach(b => b.onclick = () => go(b.dataset.tmpok, 1));
  document.querySelectorAll('[data-tmpno]').forEach(b => b.onclick = () => go(b.dataset.tmpno, 0));
}
function planR() { const p = prof() || {}; const today = dstr(new Date()); const own = ownR(); const tmp = tmpPlan(today); if (tmp.length) return tmp; return p.planFolder ? own.filter(r => !r.until && ownFolder(r) === p.planFolder) : []; }
function autoChDays(n) {
  const gym = new Set(planR().map(routineDay).filter(d => d != null)); const wk = [1, 2, 3, 4, 5, 6, 0];
  const rest = gym.size ? wk.filter(d => !gym.has(d)) : [2, 4, 6, 1, 3, 5, 0]; const pick = [];
  if (gym.size) { for (let i = 0; i < Math.min(n, rest.length); i++) pick.push(rest[Math.floor(i * rest.length / Math.min(n, rest.length))]); wk.filter(d => gym.has(d)).forEach(d => { if (pick.length < n) pick.push(d); }); }
  else rest.slice(0, n).forEach(d => pick.push(d));
  return [...new Set(pick)].sort((a, b) => (a + 6) % 7 - (b + 6) % 7);
}
const chCfg = pid => { const p = prof(pid || S.pid) || {}; const c = p.chCfg || {}; const mode = c.mode || (c.days && c.days.length ? 'days' : p.chOn ? 'days' : 'auto'); const manual = c.days && c.days.length ? c.days : [2, 4, 6]; const n = c.n || manual.length; return {mode, n, manual, days: mode === 'auto' ? autoChDays(n) : manual, focus: c.focus || 'mix', min: c.min || 15}; };
function chSettingsModal(turnOn) {
  Usage.hit('challenge_settings');
  const p = prof(); const C0 = chCfg(); const C = {mode: C0.mode, n: C0.n, days: C0.manual.slice(), focus: C0.focus, min: C0.min}; let on = turnOn ? true : !!p.chOn;
  const draw = () => { const preview = C.mode === 'auto' ? autoChDays(C.n) : C.days;
    modal('Dnevni izazov', `<div class="row" style="flex-wrap:nowrap"><span style="flex:1;font-weight:600">Dnevni izazov</span><button class="tgl${on ? ' on' : ''}" id="cho" aria-pressed="${on}" aria-label="Dnevni izazov"></button></div>
  <p class="sm mut">Kratki trening doma bez opreme. Vježbe se biraju prema oporavku: preskaču se umorni mišići i oni koje sutra treniraš u teretani.</p>
  <div class="sec">Kada</div><div class="seg"><button data-chmode="auto" class="${C.mode === 'auto' ? 'on' : ''}">Dane bez teretane</button><button data-chmode="days" class="${C.mode === 'days' ? 'on' : ''}">Biram dane sam</button></div>
  ${C.mode === 'auto' ? `<label class="sm mut">Koliko puta tjedno</label><div class="gch" style="margin-top:6px">${[1, 2, 3, 4, 5, 6, 7].map(k => `<button data-chn="${k}" class="${C.n === k ? 'on' : ''}">${k}×</button>`).join('')}</div>
  <p class="xs mut">Spotter bira dane bez treninga iz tvog tjednog plana${planR().some(r => routineDay(r) != null) ? '' : ' (plan nema dane u nazivima pa uzimam uto, čet, sub…)'}. Ako želiš više puta nego što imaš slobodnih dana, dodaje i dane s teretanom.</p>` : `<div class="gch">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button data-chd="${d}" class="${C.days.includes(d) ? 'on' : ''}">${DAYS[d]}</button>`).join('')}</div>`}
  <p class="sm" style="margin:8px 0 0">Dani izazova: <b>${preview.map(d => DAYS[d]).join(', ')}</b></p>
  <div class="sec">Što želim</div><div class="gch">${CH_FOCUS.map(([k, l]) => `<button data-chf="${k}" class="${C.focus === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <p class="xs mut">Mješovito: izmjenjuju se noge, core i mobilnost te gornji dio.</p>
  <div class="sec">Trajanje</div><div class="seg">${[5, 10, 15].map(m => `<button data-chm="${m}" class="${C.min === m ? 'on' : ''}">${m} min</button>`).join('')}</div>
  <p class="xs mut">Mjesto: doma, bez opreme. Izazovi s bučicama i gumama dolaze s novim vježbama.</p>
  <button class="btn p w" id="chsv">Spremi</button>`, b => {
    b.querySelector('#cho').onclick = () => { on = !on; draw(); };
    b.querySelectorAll('[data-chmode]').forEach(x => x.onclick = () => { C.mode = x.dataset.chmode; draw(); });
    b.querySelectorAll('[data-chn]').forEach(x => x.onclick = () => { C.n = +x.dataset.chn; draw(); });
    b.querySelectorAll('[data-chd]').forEach(x => x.onclick = () => { const d = +x.dataset.chd; const i = C.days.indexOf(d); if (i >= 0) { if (C.days.length > 1) C.days.splice(i, 1); } else C.days.push(d); draw(); });
    b.querySelectorAll('[data-chf]').forEach(x => x.onclick = () => { C.focus = x.dataset.chf; draw(); });
    b.querySelectorAll('[data-chm]').forEach(x => x.onclick = () => { C.min = +x.dataset.chm; draw(); });
    b.querySelector('#chsv').onclick = async () => { p.chOn = on; if (on) delete p.chNo; if (on && !p.chStart) p.chStart = new Date(new Date().toDateString()).getTime(); p.chCfg = {mode: C.mode, n: C.n, days: C.days.slice().sort((a, c) => (a + 6) % 7 - (c + 6) % 7), focus: C.focus, min: C.min}; if (p.ch && p.ch.d === dstr(new Date())) delete p.ch; await saveProf(p); toast(on ? 'Dnevni izazov spremljen' : 'Dnevni izazov isključen'); closeModal(); render(); };
  }); };
  draw();
}

/* ---------- osnovni podaci + ciljevi (#39) ---------- */
function goalChips(sel) { return `<div class="gch">${GOALS.map(([k, l]) => { const i = sel.indexOf(k); return `<button type="button" data-goal="${k}" class="${i >= 0 ? 'on' : ''}">${i >= 0 ? '✓ ' : ''}${l}${i === 0 && sel.length > 1 ? ' <small>GLAVNI</small>' : ''}</button>`; }).join('')}</div><p class="xs mut" style="margin:8px 0 0">Odaberi jedan ili više. Prvi odabrani je glavni i prema njemu se slaže plan.</p>`; }
function basicsModal() {
  const p = prof(); const b0 = S.basics || {};
  Object.assign(OB, {sex: b0.sex || '', birth: b0.birth || '', height: b0.height != null ? String(b0.height).replace('.', ',') : '', weight: ''});
  const T = {goals: goalsOf(p).slice(), days: [3, 4, 5].includes(p.days) ? p.days : 3, exp: p.exp || 'mid'}; const orig = JSON.stringify([T.goals[0], T.days, T.exp]);
  const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" data-tk="${k}" data-v="${v}" class="${String(T[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const body = () => `<div class="sec" style="margin-top:0">Tijelo</div>${basicsFields(OB).replace(/<div style="flex:1"><label class="sm mut" for="obw">[\s\S]*?<\/div><\/div>$/, '</div>')}<p class="xs mut">Tjelesnu težinu upisuješ u kartici Tijelo kao mjerenje.</p>
  <div class="sec">Ciljevi</div>${goalChips(T.goals)}
  <div class="sec">Plan</div><label class="sm mut">Dana treninga tjedno</label>${seg('days', [[3, '3'], [4, '4'], [5, '5']])}<label class="sm mut">Iskustvo</label>${seg('exp', [['beg', 'Početnik'], ['mid', 'Srednje'], ['adv', 'Napredno']])}
  <button class="btn p w" id="bsv">Spremi</button>`;
  const mount = () => {
    document.querySelectorAll('[data-ob]').forEach(x => x.onclick = () => { readBasics(); OB[x.dataset.ob] = x.dataset.v; $('#mb').innerHTML = body(); mount(); });
    document.querySelectorAll('[data-goal]').forEach(x => x.onclick = () => { readBasics(); const k = x.dataset.goal; const i = T.goals.indexOf(k); if (i >= 0) T.goals.splice(i, 1); else T.goals.push(k); $('#mb').innerHTML = body(); mount(); });
    document.querySelectorAll('[data-tk]').forEach(x => x.onclick = () => { readBasics(); const k = x.dataset.tk; T[k] = k === 'days' ? +x.dataset.v : x.dataset.v; $('#mb').innerHTML = body(); mount(); });
    $('#bsv').onclick = async () => {
      const er = readBasics(); if (er) { toast(er); return; } if (!T.goals.length) { toast('Odaberi barem jedan cilj'); return; }
      S.basics = basicsObj(OB); await Store.put('private', S.pid, S.basics);
      p.goals = T.goals.slice(); p.goal = T.goals[0]; p.days = T.days; p.exp = T.exp; await saveProf(p);
      closeModal(); toast('Spremljeno'); render();
      if (JSON.stringify([T.goals[0], T.days, T.exp]) !== orig) confirmBox('Napraviti novi plan?', 'Promijenio si cilj, broj dana ili iskustvo. Mogu ti složiti novi plan kao zasebnu grupu treninga. Sadašnji treninzi i povijest ostaju.', 'Napravi plan', () => newPlanGroup(T.days, T.exp, T.goals[0]));
    };
  };
  modal('Osnovni podaci', body(), mount);
}
async function newPlanGroup(days, exp, goal) {
  Usage.hit('new_plan');
  const gl = (GOALS.find(g => g[0] === goal) || [0, ''])[1]; const folder = 'Plan · ' + gl + ' · ' + days + ' dana';
  const plan = buildPlan(days, exp, goal); const base = myR().length;
  for (let i = 0; i < plan.length; i++) { const t = plan[i], rid = 'r_' + uid(); const r = {profile: S.pid, name: t.name, sub: t.sub, order: base + i, items: t.items, folder}; S.routines.push({id: rid, ...r}); await Store.put('routines', rid, r); }
  const p = prof(); p.planFolder = folder; await saveProf(p);
  const st = ls.get('tl_fold', {}) || {}; st[folder] = true; ls.set('tl_fold', st); toast('Novi plan ' + folder + ' je spremljen i označen kao tvoj tjedni plan.'); render();
}

/* ---------- Kardio, kalorije, cross (WOD), gotovi planovi, kod kuće (17. 12.) ---------- */
const isCardio = id => !!(EX[id] && EX[id].eq === 'cardio');
const INT_L = {1: 'Lagano', 2: 'Umjereno', 3: 'Jako'};
const MET = {c_rope: [8.8, 11.8, 12.3], c_run: [7, 9.5, 11.5], c_walk: [3.5, 5, 7], c_bike: [5, 7, 10], c_row: [5, 7, 9.5], c_ellip: [4.5, 6, 8], c_swim: [5, 7, 9.5], c_hiit: [6, 8, 10], c_sport: [5, 7, 9], c_stairs: [6, 8, 9.5], c_airbike: [6, 8.5, 11], c_ski: [5, 7, 10]};
const CARDIO_ALL = ['c_run', 'c_walk', 'c_bike', 'c_row', 'c_ellip', 'c_stairs', 'c_rope', 'c_airbike', 'c_ski', 'c_swim', 'c_hiit', 'c_sport'];
const cardioIds = () => { const g = activeGym(); const have = g && (g.eq || []).length ? g.eq : []; const mine = CARDIO_ALL.filter(id => CARDIO_EQ[id] && have.includes(CARDIO_EQ[id])); return mine.concat(CARDIO_ALL.filter(id => !mine.includes(id))); };
const CICO_B = '<circle cx="6" cy="17" r="3.5"/><circle cx="18" cy="17" r="3.5"/><path d="M6 17l4-8h5l3 8M10 9l-1-3H7"/>';
const CICO = {c_rope: '<path d="M6 4v5M18 4v5"/><path d="M6 9c0 9 12 9 12 0"/><circle cx="12" cy="6" r="1.6"/>', c_run: '<circle cx="14" cy="4" r="2"/><path d="M8 21l3-6 3 2v5M6 12l3-3 4 1 3 4h4M11 15l-2-4"/>', c_walk: '<circle cx="13" cy="4" r="2"/><path d="M10 21l2-6-2-3 1-5 4 3 3 1M12 15l3 6"/>', c_bike: '<circle cx="6" cy="17" r="3.5"/><circle cx="18" cy="17" r="3.5"/><path d="M6 17l4-8h5l3 8M10 9l3 8M14 6h3"/>', c_row: '<path d="M3 18h18M6 18l4-7h5M15 11l3-4M8 8h4"/>', c_ellip: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8M12 8v8"/>', c_swim: '<path d="M2 18c2 0 2-1.5 4-1.5S8 18 10 18s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M8 13l4-4 3 3"/><circle cx="16" cy="7" r="2"/>', c_hiit: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', c_sport: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/>', c_stairs: '<path d="M3 20h5v-5h5v-5h5V5h3"/>', c_airbike: CICO_B, c_ski: '<path d="M7 3l3 14M17 3l-3 14M4 21h16"/>'};
const cIco = (id, s) => `<svg aria-hidden="true" width="${s || 24}" height="${s || 24}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${CICO[id] || CICO.c_hiit}</svg>`;
const CSHORT = {c_rope: 'Uže', c_run: 'Trčanje', c_walk: 'Hodanje', c_bike: 'Bicikl', c_row: 'Veslanje', c_ellip: 'Eliptični', c_swim: 'Plivanje', c_hiit: 'Intervali', c_sport: 'Sport', c_stairs: 'Stepenice', c_airbike: 'Air bike', c_ski: 'Ski erg'};
function myKg(pid) { pid = pid || S.pid; const b = (S.bw || []).filter(x => x.profile === pid && x.kg).sort((a, c) => c.t - a.t)[0]; return b ? b.kg : (prof(pid) || {}).kcalKg || null; }
function myAge() { const a = ageOf(S.basics && S.basics.birth); return a > 10 && a < 100 ? a : null; }
function cardioKcal(c, ex, kg) {
  const mn = num(c && c.min) || 0; if (!kg || !mn) return 0; const a = myAge(), sx = S.basics && S.basics.sex;
  if (num(c.hr) > 60 && a && (sx === 'm' || sx === 'f')) { const v = sx === 'm' ? (-55.0969 + 0.6309 * c.hr + 0.1988 * kg + 0.2017 * a) / 4.184 : (-20.4022 + 0.4472 * c.hr - 0.1263 * kg + 0.074 * a) / 4.184; if (v > 1) return v * mn; }
  return (MET[ex] || [5, 7, 9])[(c.int || 2) - 1] * kg * mn / 60;
}
const cardioMin = w => (w.entries || []).reduce((n, e) => n + (e.cardio ? num(e.cardio.min) || 0 : 0), 0);
function wKcal(w, kg) {
  kg = kg || myKg(w.profile); if (!kg) return 0; let k = 0; const cm = cardioMin(w);
  (w.entries || []).forEach(e => { if (e.cardio) k += cardioKcal(e.cardio, e.ex, kg); });
  const tot = Math.max(0, ((w.end || w.start) - w.start) / 60000 - (w.cardio ? 0 : cm));
  if (w.wod) k += 8 * kg * Math.max(5, Math.min(tot || w.wod.min || 15, 120)) / 60;
  else if (w.challenge) k += 4 * kg * Math.min(tot, 30) / 60;
  else if (!w.cardio) { const ns = (w.entries || []).reduce((n, e) => n + (e.sets || []).filter(working).length, 0); if (ns) k += (ns / Math.max(.25, tot / 60) > 25 ? 5 : 4) * kg * Math.min(tot || ns * 2.5, 150) / 60; }
  return Math.round(k);
}
const kcalOn = () => !!(prof() || {}).kcalOn;
const fmtK = k => '≈ ' + Math.round(k).toLocaleString('hr-HR') + ' kcal';
const cardioLine = e => { const c = e.cardio || {}; const km = num(c.km); const mn = num(c.min); return [mn ? mn + ' min' : '', km ? String(km).replace('.', ',') + ' km' : '', km && mn && ['c_run', 'c_walk'].includes(e.ex) ? pace(mn, km) + ' min/km' : '', INT_L[c.int] ? INT_L[c.int].toLowerCase() : '', num(c.hr) ? c.hr + ' bpm' : ''].filter(Boolean).join(' · '); };
const pace = (mn, km) => { const p = mn / km; const m = Math.floor(p), s = Math.round((p - m) * 60); return m + ':' + pad(s === 60 ? 0 : s); };
function cardioModal(w0) {
  const p = prof(); const e0 = w0 && w0.entries && w0.entries[0];
  const C = e0 ? Object.assign({ex: e0.ex}, e0.cardio) : {ex: ls.get('tl_cex', null) || cardioIds()[0], int: 2};
  C.date = w0 ? w0.date : dstr(new Date());
  const paceTxt = () => num(C.min) && num(C.km) && ['c_run', 'c_walk'].includes(C.ex) ? 'Tempo ' + pace(num(C.min), num(C.km)) + ' min/km' : '';
  const read = b => { ['min', 'km', 'hr', 'incl'].forEach(k => { const v = b.querySelector('#cd_' + k); if (v) C[k] = num(v.value) ?? ''; }); const d = b.querySelector('#cd_date'); if (d) C.date = d.value || C.date; };
  const draw = () => {
    const kg = myKg(); const kc = kcalOn() && kg ? cardioKcal(C, C.ex, kg) : 0;
    modal(w0 ? 'Uredi kardio' : 'Novi kardio', `<div class="cgrid">${cardioIds().map(id => `<button class="cty${C.ex === id ? ' on' : ''}" data-cty="${id}">${cIco(id)}<span>${CSHORT[id]}</span></button>`).join('')}</div>
    <div class="row" style="flex-wrap:nowrap;gap:10px;margin-top:12px"><label class="cfl"><span>TRAJANJE · min</span><input class="in" id="cd_min" inputmode="numeric" value="${esc(C.min ?? '')}" placeholder="30"></label><label class="cfl"><span>UDALJENOST · km</span><input class="in" id="cd_km" inputmode="decimal" value="${esc(C.km != null && C.km !== '' ? String(C.km).replace('.', ',') : '')}" placeholder="—"></label></div>
    <p class="xs mut" id="cd_pace" style="margin:6px 0 0;font-weight:700">${paceTxt()}</p>
    <div class="xs mut" style="font-weight:900;margin:14px 0 6px">KOLIKO JE BILO NAPORNO?</div><div class="seg">${[1, 2, 3].map(v => `<button data-cint="${v}" class="${C.int === v ? 'on' : ''}">${INT_L[v]}</button>`).join('')}</div><p class="xs mut" style="margin:-4px 0 10px">Umjereno = možeš pričati, ali ne pjevati.</p>
    <div class="row" style="flex-wrap:nowrap;gap:10px"><label class="cfl"><span>PROSJ. PULS · nije obavezno</span><input class="in" id="cd_hr" inputmode="numeric" value="${esc(C.hr ?? '')}" placeholder="—"></label><label class="cfl"><span>DATUM</span><input class="in" id="cd_date" type="date" style="font-size:15px;padding-left:10px;padding-right:6px" value="${esc(C.date)}"></label></div>
    ${kcalOn() ? `<div class="card" style="margin-top:12px;background:color-mix(in srgb,#c2410c 8%,var(--card))"><b id="cd_k">${kc ? fmtK(kc) : 'Kalorije'}</b><div class="xs mut">${kg ? 'Procjena iz trajanja, intenziteta, tjelesne težine' + (num(C.hr) ? ' i pulsa' : '') + '.' : 'Za procjenu treba tvoja tjelesna težina: upiši je na vagi (Tijelo) ili u Postavkama › Kalorije.'}</div></div>` : ''}
    <button class="btn p w" id="cd_sv" style="margin-top:12px">${w0 ? 'Spremi izmjene' : 'Spremi kardio'}</button>${w0 ? '<button class="btn d w" id="cd_dl" style="margin-top:8px">Obriši</button>' : ''}`, b => {
      b.querySelectorAll('[data-cty]').forEach(x => x.onclick = () => { read(b); C.ex = x.dataset.cty; draw(); });
      b.querySelectorAll('[data-cint]').forEach(x => x.onclick = () => { read(b); C.int = +x.dataset.cint; draw(); });
      ['#cd_min', '#cd_km', '#cd_hr'].forEach(q => b.querySelector(q).oninput = () => { read(b); const pc = b.querySelector('#cd_pace'); if (pc) pc.textContent = paceTxt(); const k = b.querySelector('#cd_k'); const kg = myKg(); if (k && kg) { const v = cardioKcal(C, C.ex, kg); k.textContent = v ? fmtK(v) : 'Kalorije'; } });
      b.querySelector('#cd_sv').onclick = async () => {
        read(b); const mn = num(C.min); if (!mn) { toast('Upiši trajanje'); return; } if (mn > 600) { toast('Najviše 600 minuta. Provjeri upis.'); return; } if (num(C.km) > 300) { toast('Najviše 300 km. Provjeri upis.'); return; }
        const id = w0 ? w0.id : 'w_' + uid(); const dd = pdate(C.date) || new Date(); const now = new Date();
        let st; if (w0 && w0.date === C.date) st = w0.start; else if (C.date === dstr(now)) st = now.getTime() - mn * 60000; else { dd.setHours(18, 0, 0, 0); st = dd.getTime(); }
        const c = {min: mn, int: C.int || 2}; if (num(C.km)) c.km = num(C.km); if (num(C.hr)) c.hr = num(C.hr);
        const w = {profile: S.pid, routine: null, name: 'Kardio · ' + CSHORT[C.ex], date: dstr(new Date(st)), start: st, end: st + mn * 60000, cardio: true, entries: [{ex: C.ex, sets: [], cardio: c}]};
        const k = S.workouts.findIndex(x => x.id === id); if (k >= 0) S.workouts[k] = {id, ...w}; else S.workouts.push({id, ...w});
        await Store.put('workouts', id, w); ls.set('tl_cex', C.ex); Usage.hit('cardio'); closeModal(); toast(w0 ? 'Kardio spremljen' : 'Kardio spremljen' + (kcalOn() && wKcal(w) ? ' · ' + fmtK(wKcal(w)) : '')); render();
      };
      const dl = b.querySelector('#cd_dl'); if (dl) dl.onclick = () => confirmBox('Obrisati kardio?', 'Odmah nakon brisanja možeš ga vratiti tipkom Poništi.', 'Obriši', async () => { S.workouts = S.workouts.filter(x => x.id !== w0.id); await Store.del('workouts', w0.id); render(); undoToast('Kardio obrisan', async () => { const {id, ...d} = w0; S.workouts.push(w0); S.workouts.sort((a, b) => b.start - a.start); await Store.put('workouts', id, d); render(); }); }, true);
    });
  };
  draw();
}
function cardioBlock(e, i) {
  const c = e.cardio, it = e.item || {};
  return `<div class="info"><span class="xs" style="font-weight:800;color:var(--acct)">VJEŽBA ${i + 1} OD ${S.active.entries.length} · KARDIO</span>${it.note || it.cmin ? `<br>Cilj: <b>${esc(it.note || it.cmin + ' min')}</b>` : ''}</div>
  <div class="fblock"><div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">${cardioIds().map(id => `<button class="btn sm${e.ex === id ? ' p' : ''}" data-ctyp="${i}:${id}">${CSHORT[id]}</button>`).join('')}</div><div class="row" style="flex-wrap:nowrap;gap:10px"><label class="cfl"><span>MINUTE</span><input class="in" data-cmin="${i}" inputmode="numeric" value="${esc(c.min ?? '')}" placeholder="${esc(it.cmin || '')}"></label><label class="cfl"><span>KM</span><input class="in" data-ckm="${i}" inputmode="decimal" value="${esc(c.km ?? '')}" placeholder="—"></label></div>
  <div class="seg" style="margin:10px 0">${[1, 2, 3].map(v => `<button data-cint2="${i}:${v}" class="${(c.int || 2) === v ? 'on' : ''}">${INT_L[v]}</button>`).join('')}</div>
  ${c.done ? `<button class="btn w" data-cdone="${i}">Poništi</button>` : `<button class="btn p w fgo" data-cdone="${i}">✓ Gotovo</button>`}</div></div>`;
}
function bindCardio() {
  const A = S.active; if (!A) return;
  document.querySelectorAll('[data-cmin]').forEach(x => x.onchange = () => { if (num(x.value) > 600 || num(x.value) < 0) { x.classList.add('bad'); toast('Najviše 600 minuta. Provjeri upis.'); return; } x.classList.remove('bad'); A.entries[+x.dataset.cmin].cardio.min = num(x.value) ?? ''; saveDraft(); });
  document.querySelectorAll('[data-ckm]').forEach(x => x.onchange = () => { if (num(x.value) > 300 || num(x.value) < 0) { x.classList.add('bad'); toast('Najviše 300 km. Provjeri upis.'); return; } x.classList.remove('bad'); A.entries[+x.dataset.ckm].cardio.km = num(x.value) ?? ''; saveDraft(); });
  document.querySelectorAll('[data-ctyp]').forEach(x => x.onclick = () => { const [i, id] = x.dataset.ctyp.split(':'); A.entries[+i].ex = id; saveDraft(); render(); });
  document.querySelectorAll('[data-cint2]').forEach(x => x.onclick = () => { const [i, v] = x.dataset.cint2.split(':').map(Number); A.entries[i].cardio.int = v; saveDraft(); render(); });
  document.querySelectorAll('[data-cdone]').forEach(x => x.onclick = () => { const e = A.entries[+x.dataset.cdone]; const inp = document.querySelector(`[data-cmin="${x.dataset.cdone}"]`); if (inp) e.cardio.min = num(inp.value) ?? ''; if (!e.cardio.done && !num(e.cardio.min)) e.cardio.min = num((e.item || {}).cmin) || ''; if (!e.cardio.done && !num(e.cardio.min)) { toast('Upiši minute'); return; } if (!e.cardio.done && (num(e.cardio.min) > 600 || num(e.cardio.km) > 300)) { toast('Provjeri minute i kilometre (najviše 600 min, 300 km).'); return; } e.cardio.done = !e.cardio.done; saveDraft(); render(); });
}
function cardioWeek(ws, from, to) { let m = 0; ws.filter(w => w.start >= from && w.start < to).forEach(w => (w.entries || []).forEach(e => { if (e.cardio) m += (num(e.cardio.min) || 0) * (e.cardio.int === 3 ? 2 : 1); })); return m; }
function cardioProg() {
  const ws = myW(); const p = prof(); const goal = p.cardioGoal ?? 150; const G = goal || 1; const wk = weekStart(new Date()).getTime();
  const weeks = []; for (let k = 5; k >= 0; k--) { const a = wk - k * 7 * 864e5; weeks.push([a, cardioWeek(ws, a, a + 7 * 864e5)]); }
  const cur = weeks[5][1]; const mx = Math.max(goal * 1.2, 30, ...weeks.map(x => x[1]));
  const cs = []; ws.forEach(w => (w.entries || []).forEach(e => { if (e.cardio) cs.push({w, e}); }));
  const runs = cs.filter(x => x.e.ex === 'c_run' && num(x.e.cardio.km));
  const longest = runs.slice().sort((a, b) => num(b.e.cardio.km) - num(a.e.cardio.km))[0];
  const fastest = runs.filter(x => num(x.e.cardio.km) >= 5 && num(x.e.cardio.min)).sort((a, b) => a.e.cardio.min / a.e.cardio.km - b.e.cardio.min / b.e.cardio.km)[0];
  const bestW = weeks.slice().sort((a, b) => b[1] - a[1])[0];
  let kc = ''; if (kcalOn()) { const kg = myKg(); const wsw = ws.filter(w => w.start >= wk); const tot = wsw.reduce((n, w) => n + wKcal(w, kg), 0); const cd = wsw.reduce((n, w) => n + (w.entries || []).reduce((q, e) => q + (e.cardio ? cardioKcal(e.cardio, e.ex, kg) : 0), 0), 0); kc = kg ? `<div class="card"><div class="row" style="justify-content:space-between"><b>Kalorije ovaj tjedan</b><span class="xs mut" style="font-weight:800">≈ procjena</span></div><div style="font-size:28px;font-weight:900;margin-top:4px">${fmtK(tot)}</div><div class="row sm" style="justify-content:space-between;margin-top:6px"><span>od toga kardio</span><b>${fmtK(cd)}</b></div><p class="xs mut" style="margin:8px 0 0">Procjene mogu odstupati 20–30 %.</p></div>` : `<div class="card"><b>Kalorije</b><p class="sm mut" style="margin:4px 0 0">Za procjenu treba tvoja tjelesna težina: upiši je na vagi (Tijelo) ili u Postavkama › Kalorije.</p></div>`; }
  return `<button class="btn p w" id="cdnew" style="margin-bottom:12px">+ Upiši kardio</button>
  <div class="card"><div class="row" style="justify-content:space-between"><b>Ovaj tjedan</b><span class="xs mut" style="font-weight:800">${goal ? 'cilj ' + goal + ' min' : 'bez cilja'}</span></div><div style="display:flex;align-items:baseline;gap:6px;margin-top:4px"><span style="font-size:34px;font-weight:900">${cur}</span><span class="mut" style="font-weight:800">${goal ? '/ ' + goal + ' min' : 'min'}</span></div>${goal ? `<div class="tbar" style="height:10px;margin-top:6px"><i style="width:${Math.min(100, cur / G * 100)}%;height:10px;background:var(--acc)"></i></div>` : ''}<p class="xs mut" style="margin:8px 0 0">${goal ? 'Jaki kardio broji se dvostruko. Cilj mijenjaš u Postavkama.' : 'Nemaš tjedni cilj kardija. Možeš ga postaviti u Postavkama (od 15 min naviše).'}</p></div>
  <div class="card"><b>Minute po tjednima</b><div class="cbars">${weeks.map(([a, v]) => `<div class="cbc"><span>${v || ''}</span><i style="height:${Math.round(v / mx * 110)}px;background:${goal && v >= goal ? 'var(--acc)' : 'color-mix(in srgb,var(--acc) 40%,var(--card2))'}"></i><em>${new Date(a).getDate()}.${new Date(a).getMonth() + 1}.</em></div>`).join('')}${goal ? `<div class="cgoal" style="bottom:${Math.round(goal / mx * 110) + 22}px"></div>` : ''}</div></div>
  ${cs.length ? `<div class="card"><b>Rekordi</b>${longest ? `<div class="row sm" style="justify-content:space-between;margin-top:6px"><span>Najduže trčanje</span><b>${String(longest.e.cardio.km).replace('.', ',')} km</b></div>` : ''}${fastest ? `<div class="row sm" style="justify-content:space-between;margin-top:6px"><span>Najbrži tempo (5 km+)</span><b>${pace(fastest.e.cardio.min, fastest.e.cardio.km)} min/km</b></div>` : ''}<div class="row sm" style="justify-content:space-between;margin-top:6px"><span>Najviše minuta u tjednu (zadnjih 6)</span><b>${bestW[1]} min</b></div></div>
  <div class="card"><b>Zadnji kardio</b>${cs.slice(0, 8).map(x => `<button class="row sm crow" data-cw="${esc(x.w.id)}"><span style="color:var(--acct)">${cIco(x.e.ex, 20)}</span><span style="flex:1;text-align:left"><b>${esc(CSHORT[x.e.ex] || exName(x.e.ex))}</b> · ${esc(cardioLine(x.e))}</span><span class="xs mut">${relShort(x.w.start)}</span></button>`).join('')}</div>` : '<div class="empty">Još nema kardija. Upiši prvi tipkom gore ili dodaj kardio na kraj treninga.</div>'}${kc}`;
}
function bindCardioProg() {
  const n = $('#cdnew'); if (n) n.onclick = () => cardioModal();
  document.querySelectorAll('[data-cw]').forEach(x => x.onclick = () => { const w = S.workouts.find(y => y.id === x.dataset.cw); if (w) workoutDetail(w); });
}
/* ---------- Cross trening (WOD) ---------- */
const WOD_F = [['amrap', 'AMRAP', 'Što više krugova u X min'], ['emom', 'EMOM', 'Na početku svake minute'], ['time', 'For Time', 'Što brže'], ['tabata', 'Tabata', '20 s rada / 10 s odmora'], ['rounds', 'Krugovi', 'N krugova na vrijeme'], ['chipper', 'Chipper', 'Dugi niz, jednom']];
const WOD_B = [
  {name: 'Cindy', fmt: 'amrap', min: 20, moves: [{ex: 'pullup', reps: 5}, {ex: 'pushup', reps: 10}, {ex: 'bw_squat', reps: 15}]},
  {name: 'Fran', fmt: 'time', scheme: '21-15-9', moves: [{ex: 'thruster_bb', reps: 0, w: 43}, {ex: 'pullup', reps: 0}]},
  {name: 'Helen', fmt: 'rounds', rounds: 3, moves: [{ex: 'c_run', reps: 400, unit: 'm'}, {ex: 'kb_swing', reps: 21, w: 24}, {ex: 'pullup', reps: 12}]},
  {name: 'Grace', fmt: 'time', moves: [{ex: 'clean_jerk', reps: 30, w: 61}]},
  {name: 'Annie', fmt: 'time', scheme: '50-40-30-20-10', moves: [{ex: 'du', reps: 0}, {ex: 'situp', reps: 0}]},
  {name: 'Murph', fmt: 'time', moves: [{ex: 'c_run', reps: 1600, unit: 'm'}, {ex: 'pullup', reps: 100}, {ex: 'pushup', reps: 200}, {ex: 'bw_squat', reps: 300}, {ex: 'c_run', reps: 1600, unit: 'm'}]}
];
const wodFmt = f => (WOD_F.find(x => x[0] === f) || [0, f])[1];
const wodTitle = W => W.name || (wodFmt(W.fmt) + (W.min ? ' ' + W.min + ' min' : W.rounds ? ' · ' + W.rounds + ' kruga' : '') + (W.ladder ? ' · ljestve' : ''));
/* ljestve: ponavljanja rastu svaki krug (+početno ili ×2); fiksni pokreti (npr. 1200 m bicikla) ostaju isti */
const wodFix = m => m.fix != null ? m.fix : !!(m.unit || isCardio(m.ex));
const wodRepsAt = (m, W, k) => !W.ladder || wodFix(m) ? m.reps : W.ladder === 'x2' ? m.reps * Math.pow(2, Math.min(k, 20)) : m.reps * (k + 1);
const wodRoundTxt = (W, k) => W.moves.map(m => (wodRepsAt(m, W, k) || '') + (m.unit ? ' ' + m.unit : '') + ' ' + (EX[m.ex] ? EX[m.ex].n : m.ex)).join(' · ');
function wodTotals(W) { const r = W.res || {}; const n = W.fmt === 'amrap' ? r.r || 0 : W.fmt === 'rounds' ? W.rounds || 0 : 0; if (!W.ladder || !n) return '';
  return W.moves.map(m => { let t = 0; for (let k = 0; k < n; k++) t += wodRepsAt(m, W, k) || 0; const nm = EX[m.ex] ? EX[m.ex].n.replace(/\s*\(.*\)/, '') : m.ex; return m.unit === 'm' && t >= 1000 ? fmt(t / 1000) + ' km ' + nm : t + (m.unit ? ' ' + m.unit : '') + ' ' + nm; }).join(' · ') + (r.reps ? ' + ' + r.reps + ' pon. u zadnjem krugu' : ''); }
const wodScore = w => { const r = w.wod && w.wod.res; if (!r) return null; return w.wod.fmt === 'amrap' ? (r.r || 0) * 1000 + (r.reps || 0) : ['time', 'rounds', 'chipper'].includes(w.wod.fmt) && r.t ? -r.t : null; };
const wodRes = W => { const r = W.res || {}; return W.fmt === 'amrap' ? (r.r || 0) + ' ' + (r.r === 1 ? 'krug' : r.r >= 2 && r.r <= 4 ? 'kruga' : 'krugova') + (r.reps ? ' + ' + r.reps : '') : r.t ? fmtT(r.t) : 'odrađeno'; };
const moveTxt = (m, W) => (W && W.scheme && !m.reps ? W.scheme + ' ' : m.reps ? m.reps + (m.unit ? ' ' + m.unit : '') + ' ' : '') + (EX[m.ex] ? EX[m.ex].n : m.ex) + (m.w ? ' · ' + m.w + ' kg' : '') + (W && W.ladder && m.reps && !wodFix(m) ? (W.ladder === 'x2' ? ' (×2 svaki krug)' : ' (+' + m.reps + ' svaki krug)') : '');
function wodModal(W) {
  W = W || ls.get('tl_wod', null) || {fmt: 'amrap', min: 15, moves: []}; W = JSON.parse(JSON.stringify(W));
  const draw = () => {
    const read = b => { const m = b.querySelector('#wd_min'); if (m) W.min = num(m.value) || W.min; const r = b.querySelector('#wd_rnd'); if (r) W.rounds = num(r.value) || W.rounds; b.querySelectorAll('[data-wr]').forEach(x => { W.moves[+x.dataset.wr].reps = num(x.value) || 0; }); b.querySelectorAll('[data-ww]').forEach(x => { W.moves[+x.dataset.ww].w = num(x.value) || 0; }); };
    modal('Cross trening (WOD)', `<p class="xs mut" style="margin:-6px 0 10px;font-weight:700">WOD je uvijek zaseban trening.</p><div class="xs mut" style="font-weight:900;margin-bottom:6px">GOTOVI WOD-OVI</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">${WOD_B.map((x, i) => `<button class="btn sm${W.name === x.name ? ' p' : ''}" data-wb="${i}">${x.name}</button>`).join('')}</div>
    <div class="xs mut" style="font-weight:900;margin-bottom:6px">FORMAT ${gq('wod')}</div><div class="wfg">${WOD_F.map(([k, a, d]) => `<button class="wf${W.fmt === k ? ' on' : ''}" data-wf="${k}"><b>${a}</b><span>${d}</span></button>`).join('')}</div>
    <div class="row" style="flex-wrap:nowrap;gap:10px;margin-top:12px">${['amrap', 'emom'].includes(W.fmt) ? `<label class="cfl"><span>MINUTA</span><input class="in" id="wd_min" inputmode="numeric" value="${esc(W.min || 15)}"></label>` : ''}${W.fmt === 'rounds' ? `<label class="cfl"><span>KRUGOVA</span><input class="in" id="wd_rnd" inputmode="numeric" value="${esc(W.rounds || 3)}"></label>` : ''}${W.fmt === 'tabata' ? '<p class="xs mut" style="margin:0">8 krugova po 20 s rada i 10 s odmora za svaki pokret.</p>' : ''}${W.scheme ? `<p class="sm" style="margin:0"><b>Ponavljanja po krugu: ${esc(W.scheme)}</b></p>` : ''}</div>
    ${['amrap', 'rounds'].includes(W.fmt) && !W.scheme ? `<div class="xs mut" style="font-weight:900;margin:12px 0 6px">PONAVLJANJA PO KRUGU</div><div class="seg" style="margin:0" role="group" aria-label="Ponavljanja po krugu">${[['', 'Ista'], ['add', 'Rastu (+početno)'], ['x2', 'Duplo (×2)']].map(([k, l]) => `<button data-wl="${k}" class="${(W.ladder || '') === k ? 'on' : ''}" aria-pressed="${(W.ladder || '') === k}">${l}</button>`).join('')}</div>${W.ladder && W.moves.length ? `<p class="xs mut" style="margin:6px 0 0">1. krug: ${esc(wodRoundTxt(W, 0))}<br>2. krug: ${esc(wodRoundTxt(W, 1))}<br>3. krug: ${esc(wodRoundTxt(W, 2))}</p>` : W.ladder ? '<p class="xs mut" style="margin:6px 0 0">Upiši početna ponavljanja (1. krug). Pokreti označeni „isto” (npr. metri na biciklu) ne rastu.</p>' : ''}` : ''}
    <div class="card" style="margin-top:12px"><b>${esc(W.name || 'Pokreti')}</b>${W.moves.map((m, i) => `<div class="row" style="flex-wrap:nowrap;gap:8px;margin-top:8px;align-items:center"><input class="in wmi" data-wr="${i}" inputmode="numeric" value="${esc(m.reps || '')}" placeholder="${W.scheme ? '–' : 'pon.'}" aria-label="Ponavljanja"><span style="flex:1;font-weight:800">${esc(EX[m.ex] ? EX[m.ex].n : m.ex)}${m.unit ? ' <span class="xs mut">(' + m.unit + ')</span>' : ''}</span>${EX[m.ex] && !['bw', 'time', 'cardio'].includes(EX[m.ex].eq) ? `<input class="in wmi" data-ww="${i}" inputmode="decimal" value="${esc(m.w || '')}" placeholder="kg" aria-label="Težina">` : ''}${W.ladder ? `<button class="btn sm${wodFix(m) ? ' p' : ''}" data-wfx="${i}" aria-pressed="${wodFix(m)}" title="Ne raste po krugu">isto</button>` : ''}<button class="btn sm" data-wx="${i}" aria-label="Makni">×</button></div>`).join('')}<button class="btn sm w" id="wd_add" style="margin-top:10px">+ Dodaj pokret</button></div>
    <button class="btn p w" id="wd_go">▶ Kreni</button>${myWods().length ? '<button class="btn w" id="wd_hist" style="margin-top:8px">Moji WOD rekordi</button>' : ''}`, b => {
      b.querySelectorAll('[data-wb]').forEach(x => x.onclick = () => { W = JSON.parse(JSON.stringify(WOD_B[+x.dataset.wb])); draw(); });
      tipMaybe('wod', 700, true);
      b.querySelectorAll('[data-wf]').forEach(x => x.onclick = () => { read(b); W.fmt = x.dataset.wf; delete W.name; delete W.scheme; if (!['amrap', 'rounds'].includes(W.fmt)) delete W.ladder; draw(); });
      b.querySelectorAll('[data-wx]').forEach(x => x.onclick = () => { read(b); W.moves.splice(+x.dataset.wx, 1); delete W.name; draw(); });
      b.querySelectorAll('[data-wl]').forEach(x => x.onclick = () => { read(b); W.ladder = x.dataset.wl || undefined; if (!W.ladder) delete W.ladder; delete W.name; draw(); });
      b.querySelectorAll('[data-wfx]').forEach(x => x.onclick = () => { read(b); const m = W.moves[+x.dataset.wfx]; m.fix = !wodFix(m); draw(); });
      b.querySelector('#wd_add').onclick = () => { read(b); pickExercise(id => { W.moves.push(isCardio(id) ? {ex: id, reps: 1000, unit: 'm'} : {ex: id, reps: 10}); delete W.name; wodModal(W); }); };
      const h = b.querySelector('#wd_hist'); if (h) h.onclick = wodRecords;
      b.querySelector('#wd_go').onclick = () => { read(b); if (!W.moves.length) { toast('Dodaj barem jedan pokret'); return; } if (S.active) { toast('Prvo završi trening u tijeku'); return; } ls.set('tl_wod', W); closeModal(); Usage.hit('wod'); wodRun(W); };
    });
  };
  draw();
}
const myWods = () => myW().filter(w => w.wod);
function wodRun(W) {
  const ov = document.createElement('div'); ov.className = 'wodov'; document.body.appendChild(ov);
  Wake.on('wod');
  const st = {t0: Date.now(), paused: 0, pAt: 0, r: 0, cd: 10};
  const dur = W.fmt === 'amrap' || W.fmt === 'emom' ? (W.min || 15) * 60 : W.fmt === 'tabata' ? W.moves.length * 8 * 30 : 0;
  let iv = null, lastBeep = -1;
  const el = () => ((st.pAt || Date.now()) - st.t0 - st.paused) / 1000;
  const close = () => { clearInterval(iv); ov.remove(); Wake.off('wod'); };
  const finish = () => { const t = Math.round(el()); close(); wodResult(W, {t: dur ? Math.min(t, dur) : t, r: st.r}); };
  const draw = () => {
    const e = el(); let big, lab, sub = '';
    if (st.cd > 0) { big = st.cd; lab = 'PRIPREMI SE'; }
    else if (W.fmt === 'tabata') { const k = Math.floor(e / 30), ph = e % 30; const mv = W.moves[Math.floor(k / 8)]; big = ph < 20 ? Math.ceil(20 - ph) : Math.ceil(30 - ph); lab = ph < 20 ? 'RADI' : 'ODMOR'; sub = (mv ? moveTxt(mv) : '') + ' · krug ' + (k % 8 + 1) + '/8'; }
    else if (W.fmt === 'emom') { big = fmtT(60 - (e % 60)); lab = (Math.floor(e / 60) + 1) + '. MINUTA OD ' + W.min; }
    else if (dur) { big = fmtT(Math.max(0, dur - e)); lab = 'PREOSTALO'; }
    else { big = fmtT(e); lab = 'VRIJEME' + (W.fmt === 'rounds' ? ' · ' + W.rounds + ' KRUGA' : ''); }
    const showR = ['amrap', 'rounds', 'time', 'chipper'].includes(W.fmt) && st.cd <= 0;
    ov.innerHTML = `<div class="wodin"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b style="letter-spacing:.5px">${esc(wodTitle(W).toUpperCase())}</b><button class="wodb sm" id="wo_p">${st.pAt ? 'Nastavi' : 'Pauza'}</button></div>
    <div class="wodt"><span>${lab}</span><b class="${st.cd > 0 ? 'cd' : ''}">${big}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</div>
    ${showR ? `<div class="wodr"><span>KRUGOVI</span><b>${st.r}</b></div><button class="wodgo" id="wo_r">+1 krug</button>` : ''}
    ${W.ladder && st.cd <= 0 ? `<div class="wodm"><div style="font-weight:900;opacity:.75;font-size:.85em">${st.r + 1}. KRUG</div>${W.moves.map(m => `<div style="font-size:1.25em;font-weight:900">${wodRepsAt(m, W, st.r)}${m.unit ? ' ' + esc(m.unit) : ''} ${esc(EX[m.ex] ? EX[m.ex].n : m.ex)}${m.w ? ' · ' + m.w + ' kg' : ''}</div>`).join('')}<div style="margin-top:6px;opacity:.7;font-size:.85em">Idući krug: ${esc(wodRoundTxt(W, st.r + 1))}</div></div>` : `<div class="wodm">${W.moves.map(m => `<div>${esc(moveTxt(m, W))}</div>`).join('')}</div>`}
    <div class="row" style="gap:8px;flex-wrap:nowrap"><button class="wodb" id="wo_x" style="flex:1">Odustani</button><button class="wodb on" id="wo_f" style="flex:1">${dur ? 'Završi ranije' : 'Gotovo'}</button></div></div>`;
    ov.querySelector('#wo_p').onclick = () => { if (st.pAt) { st.paused += Date.now() - st.pAt; st.pAt = 0; } else st.pAt = Date.now(); draw(); };
    const rb = ov.querySelector('#wo_r'); if (rb) rb.onclick = () => { st.r++; tick1(880); draw(); };
    ov.querySelector('#wo_x').onclick = e => { const bt = e.currentTarget; if (bt.dataset.sure) return close(); bt.dataset.sure = 1; bt.textContent = 'Stvarno odustati?'; bt.style.background = 'var(--fail)'; bt.style.color = '#fff'; setTimeout(() => { if (bt.isConnected) { delete bt.dataset.sure; bt.textContent = 'Odustani'; bt.style.background = ''; bt.style.color = ''; } }, 3500); };
    ov.querySelector('#wo_f').onclick = finish;
  };
  st.t0 = Date.now() + 10000; draw();
  iv = setInterval(() => {
    if (st.cd > 0) { st.cd = Math.ceil((st.t0 - Date.now()) / 1000); if (st.cd <= 3 && st.cd > 0) tick1(520); if (st.cd <= 0) { st.cd = 0; tick1(990); } draw(); return; }
    if (st.pAt) return; const e = el();
    const mark = W.fmt === 'emom' ? Math.floor(e / 60) : W.fmt === 'tabata' ? Math.floor(e / 10) : -1; if (mark !== lastBeep && mark > 0 && (W.fmt === 'emom' || (W.fmt === 'tabata' && (Math.floor(e) % 30 === 0 || Math.floor(e) % 30 === 20)))) { tick1(990); lastBeep = mark; }
    if (dur && e >= dur) { tick1(990); finish(); return; }
    const t = ov.querySelector('.wodt b'); if (t) draw();
  }, 500);
}
function wodResult(W, R) {
  const prevBest = myWods().filter(w => wodTitle(w.wod) === wodTitle(W) && wodScore(w) != null).sort((a, b) => wodScore(b) - wodScore(a))[0];
  let rx = true;
  const draw = () => modal('WOD gotov', `<p class="sm mut" style="margin-top:-4px">${esc(wodTitle(W))}</p>
  ${W.fmt === 'amrap' ? `<div class="row" style="flex-wrap:nowrap;gap:10px"><label class="cfl"><span>KRUGOVA</span><input class="in" id="wr_r" inputmode="numeric" value="${R.r}"></label><label class="cfl"><span>+ PONAVLJANJA</span><input class="in" id="wr_p" inputmode="numeric" value="" placeholder="0"></label></div>` : ['time', 'rounds', 'chipper'].includes(W.fmt) ? `<div class="row" style="flex-wrap:nowrap;gap:10px"><label class="cfl"><span>MINUTE</span><input class="in" id="wr_m" inputmode="numeric" value="${Math.floor(R.t / 60)}"></label><label class="cfl"><span>SEKUNDE</span><input class="in" id="wr_s" inputmode="numeric" value="${R.t % 60}"></label></div>` : `<p class="sm">Odrađeno ${fmtT(R.t)}.</p>`}
  <div class="seg" style="margin-top:12px"><button data-rx="1" class="${rx ? 'on' : ''}">Rx</button><button data-rx="0" class="${rx ? '' : 'on'}">Skalirano</button></div><p class="xs mut" style="margin:-4px 0 10px">Rx = propisane težine i pokreti. Skalirano = lakša verzija.</p>
  ${W.ladder ? `<p class="xs mut" id="wr_tot" style="margin:-2px 0 10px"></p>` : ''}${prevBest ? `<p class="sm">Prošli najbolji: <b>${esc(wodRes(prevBest.wod))}</b> (${relDay(prevBest.start)})</p>` : ''}
  <button class="btn p w" id="wr_sv">Spremi</button>`, b => {
    b.querySelectorAll('[data-rx]').forEach(x => x.onclick = () => { rx = x.dataset.rx === '1'; b.querySelectorAll('[data-rx]').forEach(y => y.classList.toggle('on', y === x)); });
    const tot = b.querySelector('#wr_tot'); if (tot) { const up = () => { const rr = b.querySelector('#wr_r'); const res = {r: rr ? num(rr.value) || 0 : 0, reps: num((b.querySelector('#wr_p') || {}).value) || 0}; const t = wodTotals(Object.assign({}, W, {res})); tot.textContent = t ? 'Ukupno: ' + t : ''; }; b.querySelectorAll('#wr_r,#wr_p').forEach(i => i.oninput = up); up(); }
    b.querySelector('#wr_sv').onclick = async () => {
      const res = {}; if (W.fmt === 'amrap') { res.r = num(b.querySelector('#wr_r').value) || 0; res.reps = num(b.querySelector('#wr_p').value) || 0; } else if (b.querySelector('#wr_m')) res.t = (num(b.querySelector('#wr_m').value) || 0) * 60 + (num(b.querySelector('#wr_s').value) || 0); else res.t = R.t;
      const wod = Object.assign({}, W, {res, rx}); const n = W.fmt === 'tabata' ? 8 : W.fmt === 'amrap' ? Math.max(1, res.r) : W.fmt === 'rounds' ? W.rounds || 1 : W.scheme ? W.scheme.split('-').length : 1; const sch = W.scheme ? W.scheme.split('-').map(Number) : null;
      const entries = W.moves.filter(m => EX[m.ex] && !isCardio(m.ex)).map(m => ({ex: m.ex, sets: Array.from({length: Math.min(W.ladder ? 20 : 10, n)}, (_, k) => ({t: 'n', w: m.w || 0, r: sch ? sch[k] || sch[sch.length - 1] : W.ladder ? wodRepsAt(m, W, k) || 10 : m.reps || 10}))}));
      const end = Date.now(), start = end - Math.max(60, R.t || (W.min || 15) * 60) * 1000;
      const w = {profile: S.pid, routine: null, name: 'WOD · ' + wodTitle(W), date: dstr(new Date(start)), start, end, wod, entries};
      const sc = wodScore(w); if (prevBest && sc != null && sc > wodScore(prevBest)) wod.pr = true;
      const id = 'w_' + uid(); S.workouts.push({id, ...w}); await Store.put('workouts', id, w);
      closeModal(); render(); toast(wod.pr ? 'Novi osobni rekord na ovom WOD-u!' : 'WOD spremljen', !!wod.pr);
    };
  });
  draw();
}
function wodRecords() {
  const by = {}; myWods().forEach(w => { const k = wodTitle(w.wod); (by[k] = by[k] || []).push(w); });
  modal('Moji WOD-ovi', Object.entries(by).map(([k, ws]) => { ws.sort((a, b) => b.start - a.start); const best = ws.filter(w => wodScore(w) != null).sort((a, b) => wodScore(b) - wodScore(a))[0]; return `<div class="card"><div class="row" style="justify-content:space-between"><b>${esc(k)}</b>${best ? `<span class="pill">Rekord: ${esc(wodRes(best.wod))}</span>` : ''}</div>${ws.slice(0, 5).map(w => `<div class="row sm" style="justify-content:space-between;margin-top:6px"><span>${relDay(w.start)}</span><b>${esc(wodRes(w.wod))} · ${w.wod.rx ? 'Rx' : 'skalirano'}</b></div>`).join('')}</div>`; }).join('') + '<button class="btn w" id="wbk">Natrag</button>', b => b.querySelector('#wbk').onclick = () => wodModal());
}
function wodBox(w) { if (!w.wod) return ''; const W = w.wod; return `<div class="card"><div class="row" style="justify-content:space-between"><b>${esc(wodFmt(W.fmt))}${W.min ? ' ' + W.min + ' min' : ''}</b><span class="pill">${W.rx ? 'Rx' : 'Skalirano'}</span></div><div style="font-size:28px;font-weight:900;margin:6px 0">${esc(wodRes(W))}${W.pr ? ' <b class="prb">PR</b>' : ''}</div>${(W.moves || []).map(m => `<div class="sm">${esc(moveTxt(m, W))}</div>`).join('')}${wodTotals(W) ? `<div class="sm" style="margin-top:6px"><b>Ukupno:</b> ${esc(wodTotals(W))}</div>` : ''}</div>`; }
/* ---------- Gotovi planovi i kod kuće ---------- */
const GOAL_S = {mass: 'Masa', str: 'Snaga', cut: 'Gubitak masnoće', keep: 'Održavanje', fit: 'Kondicija'};
/* objašnjenje gotovih planova (18. 12.) */
const PLAN_INFO = 'Kako su složeni gotovi planovi\nPlanovi prate znanstvene smjernice, a ne nečije osobno mišljenje:\n• rast mišića: 10–20 serija tjedno po mišiću (meta-analiza Schoenfeld i sur., 2017), svaki mišić barem 2× tjedno (Schoenfeld i sur., 2016)\n• snaga: teže serije 3–6 ponavljanja i duži odmori (ACSM, 2009)\n• održavanje: dovoljna je otprilike trećina volumena (Bickel i sur., 2011)\n• kondicija i zdravlje: 150–300 min kardija i snaga 2× tjedno (WHO, 2020)\nVažno: plan je polazna točka, a ne čarobna formula. Prilagodi ga svom tijelu, iskustvu i eventualnim ozljedama. Za rezultate su jednako važni prehrana (dovoljno proteina), san i redovitost, a napredak se vidi kroz mjesece. Ako imaš zdravstvenih tegoba, prvo se posavjetuj s liječnikom.';
function catalogModal(g) {
  g = g || S.catG || (prof().goal && CATALOG[prof().goal] ? prof().goal : 'mass'); S.catG = g;
  const C = CATALOG[g];
  modal('Gotovi planovi', `<p class="xs mut" style="margin:-6px 0 10px;font-weight:700;display:flex;align-items:center;gap:8px">15 planova za teretanu i plan za kod kuće <span class="qtip" data-tip="${esc(PLAN_INFO)}" aria-label="Kako su složeni planovi">?</span></p><div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">${Object.keys(GOAL_S).map(k => `<button class="btn sm${k === g ? ' p' : ''}" data-cg="${k}">${GOAL_S[k]}</button>`).join('')}</div>
  <div class="card"><b>${esc(C[3].title.split(' · ')[0])}</b>${[3, 4, 5].map(d => `<button class="catc" data-cp="${d}"><span class="row" style="justify-content:space-between;flex-wrap:nowrap"><b>${esc(planKind(C[d]))}</b><span class="pill">${d} dana</span></span><span class="xs mut">${esc(C[d].desc)}</span><span class="xs mut" style="font-weight:800">${C[d].days.map(x => x.name.slice(0, 3)).join(' · ')}</span></button>`).join('')}</div>
  <button class="catc" id="cphome"><span class="row" style="flex-wrap:nowrap;gap:12px"><span style="color:var(--acct)">${ico('home', 26)}</span><span style="flex:1;text-align:left"><b>Kod kuće</b><span class="xs mut" style="display:block">Prema opremi koju imaš doma</span></span><span class="mut">${ico('chev', 16)}</span></span></button>`, b => {
    b.querySelectorAll('[data-cg]').forEach(x => x.onclick = () => catalogModal(x.dataset.cg));
    b.querySelectorAll('[data-cp]').forEach(x => x.onclick = () => catalogPlan(g, +x.dataset.cp));
    b.querySelector('#cphome').onclick = () => homeModal();
  });
  Usage.hit('catalog');
}
function planKind(P) { const s = P.days.map(d => d.sub).join(' '); return /Push/.test(s) ? 'Push / Pull / Noge + Gornji / Donji' : /Gornji/.test(s) ? 'Gornji / donji dio' : /Snaga A|Kardio|Mobilnost|Intervali/.test(s) ? 'Snaga + kardio' : /Čučanj|Mrtvo|Potisak|Iznad/.test(s) ? 'Glavne vježbe po danima' : 'Cijelo tijelo'; }
function catalogPlan(g, d) {
  const P = CATALOG[g][d]; let follow = true;
  const est = it => (it.cmin ? it.cmin * 60 : (it.sets || 3) * ((it.rest || 90) + 40));
  modal(P.title, `<p class="sm mut" style="margin-top:-4px">${esc(P.desc)}</p><p class="xs mut">Početnicima ide jedna serija manje i bez serija do otkaza (prema iskustvu iz osnovnih podataka).</p>
  ${P.days.map(x => `<details class="twk"><summary><b>${esc(x.name)}${x.sub ? ' · ' + esc(x.sub) : ''}</b><span class="xs mut">${plural(x.items.length, 'vježba', 'vježbe', 'vježbi')} · ≈ ${Math.round(x.items.reduce((n, it) => n + est(it), 0) / 60 / 5) * 5} min</span></summary>${x.items.map(it => `<div class="row sm" style="justify-content:space-between;gap:10px;flex-wrap:nowrap;border-top:1px solid var(--line);padding-top:6px;margin-top:6px"><span>${it.g ? `<span class="ssl">${esc(it.g === 'Krug' ? 'K' : it.g)}</span> ` : ''}${esc(exName(it.ex))}</span><span class="mut" style="text-align:right;font-weight:700;white-space:nowrap">${it.cmin ? esc(it.note || it.cmin + ' min') : it.sets + ' × ' + (isTime(it.ex) ? it.rmin + '–' + it.rmax + ' s' : it.rmin + '–' + it.rmax) + (it.note ? ' ' + esc(it.note) : '')}</span></div>`).join('')}</details>`).join('')}
  <div class="row" style="flex-wrap:nowrap;margin:12px 0"><span style="flex:1"><b>Postavi kao moj tjedni plan</b><span class="exen">Kartica Danas predlaže iz ovog plana</span></span><button class="tgl on" id="cpf" aria-pressed="true" aria-label="Postavi kao tjedni plan"></button></div>
  <button class="btn p w" id="cpadd">Dodaj u moje planove</button><button class="btn w" id="cpbk" style="margin-top:8px">Natrag</button>`, b => {
    b.querySelector('#cpf').onclick = e => { follow = !follow; e.currentTarget.classList.toggle('on', follow); e.currentTarget.setAttribute('aria-pressed', follow); };
    b.querySelector('#cpbk').onclick = () => catalogModal(g);
    b.querySelector('#cpadd').onclick = async () => { await addPlanGroup(buildPlan(d, prof().exp, g), P.title, follow); closeModal(); };
  });
}
async function addPlanGroup(plan, title, follow) {
  let folder = title; let k = 2; while (S.routines.some(r => r.profile === S.pid && ownFolder(r) === folder)) folder = title + ' (' + k++ + ')';
  const base = myR().length;
  for (let i = 0; i < plan.length; i++) { const t = plan[i], rid = 'r_' + uid(); const r = {profile: S.pid, name: t.name, sub: t.sub || '', order: base + i, items: t.items, folder}; S.routines.push({id: rid, ...r}); await Store.put('routines', rid, r); }
  const p = prof(); if (follow) { p.planFolder = folder; } p.planOrder = [folder].concat((p.planOrder || []).filter(x => x !== folder)); await saveProf(p);
  const st = ls.get('tl_fold', {}) || {}; st[folder] = true; ls.set('tl_fold', st); S.tab = 'train'; toast('Plan „' + folder + '” dodan' + (follow ? ' i označen kao tvoj tjedni plan' : '')); render();
  return folder;
}
const HOME_EQ = [['db', 'Bučice'], ['bench', 'Klupa'], ['bar', 'Šipka za zgibove'], ['band', 'Elastične gume'], ['kb', 'Kettlebell'], ['trx', 'TRX / prstenovi'], ['bb', 'Šipka i utezi']];
function homePick(slot, E, g) {
  const h = k => E.has(k);
  const T = {
    legs: g === 'fit' ? (h('db') || h('kb') ? 'goblet' : 'jump_sq') : h('bb') ? 'squat' : h('db') || h('kb') ? 'goblet' : 'bw_squat',
    push: h('bb') && h('bench') ? 'bench_bb' : h('db') ? (h('bench') ? 'bench_db' : 'db_floor') : 'pushup',
    pull: h('bar') ? 'pullup' : h('db') ? 'db_row2' : h('trx') ? 'inv_row' : h('band') ? 'band_row' : 'inv_row',
    hinge: h('bb') ? 'rdl' : h('db') ? 'db_rdl' : h('kb') ? 'kb_swing' : 'sl_glute_bridge',
    single: h('db') ? 'lunge' : 'bw_split_squat',
    shoulders: h('db') ? 'db_ohp_st' : h('band') ? 'band_pull' : 'pike',
    pull2: h('band') ? 'band_pull' : h('db') ? 'rev_fly' : 'ytw',
    arms: h('db') ? 'curl_db' : 'chair_dip',
    tri: h('db') || h('bench') ? 'chair_dip' : 'pushup_close',
    core: 'plank', core2: 'dead_bug', core3: 'side_plank', cond: h('kb') ? 'kb_swing' : 'burpee'
  };
  return T[slot];
}
function buildHome(E, g, days) {
  const L = [['A', ['legs', 'push', 'pull', 'hinge', 'core']], ['B', ['single', 'shoulders', 'pull', 'push', 'core2']], ['C', ['hinge', 'push', 'pull2', 'legs', 'arms', 'core3']], ['D', ['single', 'shoulders', 'pull', 'tri', 'cond', 'core']]].slice(0, days);
  return L.map(([n, slots]) => {
    const seen = new Set(); const items = slots.map(s => homePick(s, E, g)).filter(x => x && EX[x] && !seen.has(x) && seen.add(x)).map(ex => {
      const t = isTime(ex); const bw = ['bw', 'time'].includes(EX[ex].eq);
      if (g === 'fit') return t ? {ex, sets: 3, rmin: 30, rmax: 45, rest: 45, g: 'Krug'} : {ex, sets: 3, rmin: 12, rmax: 15, rest: 45, g: 'Krug'};
      if (t) return {ex, sets: 3, rmin: 30, rmax: 45, rest: 60};
      if (g === 'str') return bw ? {ex, sets: 4, rmin: 6, rmax: 10, rest: 120, note: 'sporo: 3 s dolje'} : {ex, sets: 4, rmin: 5, rmax: 8, rest: 150};
      return bw ? {ex, sets: 3, rmin: 12, rmax: 20, rest: 75} : {ex, sets: 3, rmin: 8, rmax: 12, rest: 90};
    });
    return {name: 'Kod kuće ' + n, sub: g === 'fit' ? 'Kružni trening' : 'Cijelo tijelo', items};
  });
}
function homeModal() {
  const p = prof(); const H = Object.assign({eq: [], g: 'mass', d: 3}, p.home || {}); const E = () => new Set(H.eq);
  const draw = () => { const plan = buildHome(E(), H.g, H.d);
    modal('Kod kuće', `<div class="xs mut" style="font-weight:900;margin-bottom:6px">OPREMA KOJU IMAŠ DOMA</div><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm${!H.eq.length ? ' p' : ''}" data-he="none">Ništa</button>${HOME_EQ.map(([k, l]) => `<button class="btn sm${H.eq.includes(k) ? ' p' : ''}" data-he="${k}">${H.eq.includes(k) ? '✓ ' : ''}${l}</button>`).join('')}</div><p class="xs mut">Vježbe se biraju samo od onoga što imaš. Bez opreme sve je s vlastitom težinom.</p>
    <div class="xs mut" style="font-weight:900;margin:12px 0 6px">CILJ</div><div class="seg">${[['mass', 'Masa'], ['str', 'Snaga'], ['fit', 'Kondicija']].map(([k, l]) => `<button data-hg="${k}" class="${H.g === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="xs mut" style="font-weight:900;margin:4px 0 6px">DANA TJEDNO DOMA</div><div class="seg">${[2, 3, 4].map(k => `<button data-hd="${k}" class="${H.d === k ? 'on' : ''}">${k}</button>`).join('')}</div>
    ${plan.map(d => `<details class="twk"><summary><b>${esc(d.name)} · ${esc(d.sub)}</b><span class="xs mut">${plural(d.items.length, 'vježba', 'vježbe', 'vježbi')}</span></summary>${d.items.map(it => `<div class="row sm" style="justify-content:space-between;gap:10px;flex-wrap:nowrap;border-top:1px solid var(--line);padding-top:6px;margin-top:6px"><span>${esc(exName(it.ex))}</span><span class="mut" style="white-space:nowrap;font-weight:700">${it.sets} × ${it.rmin}–${it.rmax}${isTime(it.ex) ? ' s' : ''}</span></div>`).join('')}</details>`).join('')}
    <p class="xs mut">Napredak kod kuće ide preko ponavljanja, sporijeg tempa i težih varijanti. Postavke kućnog plana pamtimo.</p><button class="btn p w" id="hmk">Napravi kućni plan</button><button class="btn w" id="hbk" style="margin-top:8px">Natrag</button>`, b => {
      b.querySelectorAll('[data-he]').forEach(x => x.onclick = () => { const k = x.dataset.he; if (k === 'none') H.eq = []; else H.eq = H.eq.includes(k) ? H.eq.filter(y => y !== k) : H.eq.concat(k); draw(); });
      b.querySelectorAll('[data-hg]').forEach(x => x.onclick = () => { H.g = x.dataset.hg; draw(); });
      b.querySelectorAll('[data-hd]').forEach(x => x.onclick = () => { H.d = +x.dataset.hd; draw(); });
      b.querySelector('#hbk').onclick = () => catalogModal();
      b.querySelector('#hmk').onclick = async () => { const pp = prof(); pp.home = H; await saveProf(pp); await addPlanGroup(buildHome(E(), H.g, H.d), 'Kod kuće · ' + ({mass: 'Masa', str: 'Snaga', fit: 'Kondicija'})[H.g], false); closeModal(); };
    });
  };
  draw();
}
/* ---------- Gotovi planovi u Mojim planovima (17. 12.): jedna grupa s podplanovima, svaki korisnik ima svoju kopiju ---------- */
const READY_P = 'Gotovi planovi › ';
const READY_V = 2;
const RD_CARDIO = [
  {name: 'Zona 2', sub: 'Lagani kardio · 35 min', items: [{ex: 'c_run', sets: 1, cmin: 35, int: 1, note: '35 min lagano: možeš pričati u punim rečenicama'}]},
  {name: 'Intervali', sub: 'Kardio · 20 min', items: [{ex: 'c_bike', sets: 1, cmin: 20, int: 3, note: '5 min lagano, pa 8 × 30 s jako / 90 s lagano, pa 3 min lagano'}]},
  {name: 'Duži kardio', sub: 'Umjereno · 45 min', items: [{ex: 'c_run', sets: 1, cmin: 45, int: 2, note: '45 min umjereno (trčanje, bicikl vani, veslanje…)'}, {ex: 'wgs', sets: 2, rmin: 5, rmax: 5, rest: 30, note: 'po strani'}]}
];
const RD_CROSS = [
  {name: 'WOD A · AMRAP 15', sub: 'Cross · Zamah · Burpee · Skok na kutiju', wod: {name: 'WOD A · AMRAP 15', fmt: 'amrap', min: 15, moves: [{ex: 'kb_swing', reps: 12, w: 16}, {ex: 'burpee', reps: 9}, {ex: 'box_jump', reps: 12}]}},
  {name: 'WOD B · EMOM 12', sub: 'Cross · neparne min medicinka, parne zgibovi', wod: {name: 'WOD B · EMOM 12', fmt: 'emom', min: 12, moves: [{ex: 'wall_ball', reps: 12}, {ex: 'pullup', reps: 8}]}},
  {name: 'WOD C · 21-15-9', sub: 'Cross · na vrijeme', wod: {name: 'WOD C · 21-15-9', fmt: 'time', scheme: '21-15-9', moves: [{ex: 'kb_swing', reps: 0, w: 16}, {ex: 'burpee', reps: 0}, {ex: 'situp', reps: 0}]}}
];
function readyPlans() {
  const C = typeof CATALOG !== 'undefined' ? CATALOG : {}; const exp = (prof() || {}).exp;
  const cat = (g, d, n) => C[g] && C[g][d] ? buildPlan(d, exp, g).slice(0, n || 9) : [];
  const wodItems = W => W.moves.map(m => ({ex: m.ex, sets: 1, rmin: m.reps || 10, rmax: m.reps || 10, rest: 0, g: 'Krug'}));
  return [
    ['Full body', cat('mass', 3)], ['Gornji / donji dio', cat('mass', 4)], ['Push / Pull / Noge', cat('mass', 5, 3)], ['Snaga', cat('str', 3)],
    ['Gubitak masnoće', cat('cut', 3)], ['Kondicija', cat('fit', 3)], ['Održavanje', cat('keep', 3)],
    ['Kardio', JSON.parse(JSON.stringify(RD_CARDIO))], ['Cross', RD_CROSS.map(x => ({name: x.name, sub: x.sub, wod: x.wod, items: wodItems(x.wod)}))],
    ['Kod kuće bez opreme', buildHome(new Set(), 'mass', 3)]
  ].filter(x => x[1].length);
}
async function seedReady() {
  const p = prof(); if (!p || S.offline || (p.readyV || 0) >= READY_V) return;
  // 1) „Predloženi plan” → „3 day split”
  if (p.planFolder === 'Predloženi plan') p.planFolder = MAIN_F;
  if (p.planOrder) p.planOrder = p.planOrder.map(x => x === 'Predloženi plan' ? MAIN_F : x);
  for (const r of S.routines.filter(r => r.profile === S.pid && r.folder === 'Predloženi plan' && Cloud.isMine('routines', r.id, r))) { r.folder = MAIN_F; const {id, ...d} = r; await Store.put('routines', id, d); }
  { const st = ls.get('tl_fold', {}) || {}; if ('Predloženi plan' in st) { st[MAIN_F] = st['Predloženi plan']; delete st['Predloženi plan']; ls.set('tl_fold', st); } }
  // 1b) dopuna 18. 12. (provjera po literaturi): u kopije Full body i Gornji / donji dio dodaj nove vježbe kojih nema, ništa ne briši
  if ((p.readyV || 0) < 2) { for (const [name, days] of readyPlans().filter(x => ['Full body', 'Gornji / donji dio'].includes(x[0]))) for (const t of days) {
    const r = S.routines.find(x => x.profile === S.pid && x.folder === READY_P + name && (x.sub || '') === (t.sub || '') && Cloud.isMine('routines', x.id, x)); if (!r) continue;
    let ch = false; (t.items || []).forEach((it, k) => { if (!(r.items || []).some(x => x.ex === it.ex)) { const prev = k > 0 ? (r.items || []).findIndex(x => x.ex === t.items[k - 1].ex) : -1; r.items.splice(prev >= 0 ? prev + 1 : r.items.length, 0, JSON.parse(JSON.stringify(it))); ch = true; } });
    if (ch) { const {id, ...d} = r; await Store.put('routines', id, d); } } }
  // 2) gotovi planovi, zatvoreni
  let base = myR().length;
  /* obrisani gotovi planovi se ne vraćaju: pamti se koji su već bili dodani (p.readyAdded) */
  if (!p.readyAdded && (p.readyV || 0) >= 1) p.readyAdded = readyPlans().map(x => x[0]);
  p.readyAdded = p.readyAdded || [];
  for (const [name, days] of readyPlans()) {
    const folder = READY_P + name; if (p.readyAdded.includes(name)) continue; p.readyAdded.push(name); if (S.routines.some(r => r.profile === S.pid && r.folder === folder)) continue;
    for (const t of days) { const rid = 'r_' + uid(); const r = {profile: S.pid, name: t.name, sub: t.sub || '', order: base++, items: t.items || [], folder}; if (t.wod) r.wod = t.wod; S.routines.push({id: rid, ...r}); await Store.put('routines', rid, r); }
  }
  p.readyV = READY_V; await saveProf(p);
  if (S.tab === 'train' && !(S.active && S.active.open) && !document.querySelector('#mod .sheet')) render();
}
/* ---------- Drop set, intenzivni tjedan, automatski kraj treninga, dijeljenje plana (17. 12.) ---------- */
function dropW(ex, w, pid) { w = num(w) || 0; if (!w) return ''; const L = dbList(ex, pid); if (L) return dbDown(ex, w * .8, pid) || L[0]; const st = inc(ex, pid) || 1; return Math.max(st, Math.round(w * .8 / st) * st); }
const dropOk = ex => { const x = EX[ex]; return !!(x && ['db', 'cable', 'machine', 'bb'].includes(x.eq)); };
function inIntense(pid) { const p = prof(pid || S.pid); return !!(p && p.intense && p.intense.end > Date.now()); }
function addDrops(entries) { entries.forEach(e => { const it = e.item || {}; if (it.warm || !dropOk(e.ex) || e.cardio) return; [e.sets, e.sets2].forEach(ss => { if (ss && ss.length && !ss.some(s => s.t === 'd')) ss.push({t: 'd', w: '', r: '', done: false}); }); }); }
function addDropAfter(i, j) {
  const A = S.active; const e = A.entries[i]; const ss = e.sets; if (j < 0) { j = -1; ss.forEach((o, k) => { if (o.done && o.t !== 'w') j = k; }); } if (j < 0) { toast('Prvo odradi seriju'); return; }
  ss.splice(j + 1, 0, {t: 'd', w: dropW(e.ex, ss[j].w, A.profile), r: '', done: false}); stopTimer && stopTimer(); A.fj = A.fj || {}; A.fj[i] = j + 1; saveDraft(); render();
}
function intenseModal() {
  const p = prof(); const on = inIntense();
  modal('Intenzivni tjedan', `<p class="sm">Sedam dana u kojima izolacijske vježbe na kraju dobiju <b>drop set</b>: nakon zadnje serije odmah smanjiš težinu za oko 20 % i radiš do otkaza, bez odmora.</p><p class="sm mut">Istraživanja pokazuju da drop setovi daju sličan rast mišića kao obične serije, ali u kraćem vremenu i uz više umora. Zato se rade 1–2 tjedna, a nakon toga Spotter predloži lakši tjedan (deload).</p>
  ${on ? `<p class="sm"><b>Traje do ${fmtD(p.intense.end)}.</b></p><button class="btn d w" id="inoff">Završi intenzivni tjedan</button>` : '<button class="btn p w" id="inon">Kreni s intenzivnim tjednom</button>'}`, b => {
    const a = b.querySelector('#inon'); if (a) a.onclick = async () => { p.intense = {start: Date.now(), end: Date.now() + 7 * 864e5}; await saveProf(p); closeModal(); toast('Intenzivni tjedan je počeo'); render(); };
    const o = b.querySelector('#inoff'); if (o) o.onclick = async () => { p.intense.end = Date.now(); await saveProf(p); closeModal(); render(); };
  });
}
function intenseBanner() {
  const p = prof(); if (!p || !p.intense) return '';
  if (inIntense()) return `<div class="banner"><b>Intenzivni tjedan do ${fmtD(p.intense.end)}</b><div class="sm" style="margin-top:4px">Izolacijske vježbe na kraju imaju drop set (D): odmah nakon zadnje serije ~20 % lakše, do otkaza.</div><div class="row" style="margin-top:8px"><button class="btn sm" id="intinfo">Detalji</button></div></div>`;
  if (!inDeload() && Date.now() - p.intense.end < 10 * 864e5 && !(p.deloadEnd > p.intense.end) && !p.intense.ack) return `<div class="banner"><b>Intenzivni tjedan je gotov</b><div class="sm" style="margin-top:4px">Nakon tjedna drop setova tijelu treba odmor. Predlažem lakši tjedan (deload): iste vježbe, pola serija, daleko od otkaza.</div><div class="row" style="margin-top:8px"><button class="btn sm p" id="intdl">Započni deload</button><button class="btn sm" id="intno">Ne sad</button></div></div>`;
  return '';
}
function bindIntense() {
  const p = prof(); const g = id => document.getElementById(id);
  if (g('intinfo')) g('intinfo').onclick = intenseModal;
  if (g('intdl')) g('intdl').onclick = async () => { p.deload = {start: Date.now(), end: Date.now() + 7 * 864e5}; p.intense.ack = true; await saveProf(p); toast('Deload tjedan je počeo'); render(); };
  if (g('intno')) g('intno').onclick = async () => { p.intense.ack = true; await saveProf(p); render(); };
}
/* automatski kraj: trening traje 2 h dulje od procjene i sat vremena nema nove serije */
function autoFinishCheck() {
  const A = S.active; if (!A || A.editing || A.backfill || A.partnerView) return false;
  const r = S.routines.find(x => x.id === A.routine); const est = r ? estMin(r) : 60; const now = Date.now();
  let last = A.start; A.entries.forEach(e => allSetsOf(e).forEach(s => { if (s.done && s.at) last = Math.max(last, s.at); }));
  if (now - A.start < (est + 120) * 60000 || now - last < 60 * 60000) return false;
  const any = A.entries.some(e => allSetsOf(e).some(s => s.done) || (e.cardio && e.cardio.done));
  if (!any) { S.active = null; clearDraft(); toast('Zaboravljeni trening bez odrađenih serija je odbačen'); render(); return true; }
  A.autoEnd = Math.min(now, last + 5 * 60000); A.open = true; ls.set('tl_autofin', A.name);
  finishWorkout().then(() => toast('Trening „' + A.name + '” je sam završen: dugo nije bilo nove serije')); return true;
}
/* dijeljenje plana ili treninga poveznicom */
async function shareRoutines(list, title, kind) {
  const days = list.map(r => { const o = {name: r.name, sub: r.sub || '', items: JSON.parse(JSON.stringify(r.items || []))}; if (r.wod) o.wod = r.wod; return o; });
  const ids = new Set(days.flatMap(d => d.items.map(i => i.ex))); const custom = S.custom.filter(c => ids.has(c.id));
  const data = {v: 1, kind, name: title, from: (prof() || {}).name || '', days, custom};
  try { const {data: code, error} = await Cloud.sb.rpc('share_create', {p_data: data}); if (error) throw error;
    const url = APP_URL + '?sp=' + code; const txt = (kind === 'plan' ? 'Šaljem ti plan „' : 'Šaljem ti trening „') + title + '” iz Spottera: ' + url;
    Usage.hit('share_plan');
    if (navigator.share) { try { await navigator.share({title: 'Spotter', text: txt}); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(txt); toast('Poveznica kopirana'); } catch (e) { copyBox(url, txt); }
  } catch (e) { toast(/too_big/.test((e && e.message) || '') ? 'Plan je prevelik za dijeljenje' : 'Dijeljenje nije uspjelo, pokušaj ponovno'); }
}
function shareLinkCheck() {
  const c = ls.get('tl_sp', null); if (!c || !S.pid) return false; ls.set('tl_sp', null);
  (async () => {
    let d; try { const {data, error} = await Cloud.sb.rpc('share_get', {p_code: c}); if (error) throw error; d = data; } catch (e) { toast('Poveznica je istekla ili ne vrijedi'); return; }
    if (!d || !Array.isArray(d.days)) return;
    (d.custom || []).forEach(c2 => { if (!EX[c2.id]) { const {id, ...rest} = c2; S.custom.push({id, ...rest}); Store.put('exercises', id, rest).catch(() => {}); } }); rebuildEx();
    let follow = false;
    modal(d.kind === 'plan' ? 'Plan za tebe' : 'Trening za tebe', `<p class="sm">${d.from ? '<b>' + esc(d.from) + '</b> ti šalje ' : 'Dobio si '}${d.kind === 'plan' ? 'plan' : 'trening'} <b>„${esc(d.name)}”</b>.</p>${d.days.map(x => `<details class="twk"><summary><b>${esc(x.name)}</b><span class="xs mut">${esc(x.sub || '')}${x.sub ? ' · ' : ''}${plural((x.items || []).length, 'vježba', 'vježbe', 'vježbi')}</span></summary>${(x.items || []).map(it => `<div class="row sm" style="justify-content:space-between;gap:10px;flex-wrap:nowrap;border-top:1px solid var(--line);padding-top:6px;margin-top:6px"><span>${esc(exName(it.ex))}</span><span class="mut" style="white-space:nowrap;font-weight:700">${it.cmin ? esc(it.note || it.cmin + ' min') : (it.sets || 0) + ' × ' + (it.rmin || '') + (it.rmax && it.rmax !== it.rmin ? '–' + it.rmax : '')}</span></div>`).join('')}</details>`).join('')}
    <p class="xs mut">Dobit ćeš svoju kopiju: možeš je mijenjati i brisati, a pošiljatelju se ništa ne mijenja.</p>${d.kind === 'plan' ? '<div class="row" style="flex-wrap:nowrap;margin:10px 0"><span style="flex:1"><b>Postavi kao moj tjedni plan</b></span><button class="tgl" id="spf" aria-pressed="false" aria-label="Postavi kao tjedni plan"></button></div>' : ''}<button class="btn p w" id="spadd">Dodaj u moje planove</button><button class="btn w" id="spno" style="margin-top:8px">Ne, hvala</button>`, b => {
      const f = b.querySelector('#spf'); if (f) f.onclick = () => { follow = !follow; f.classList.toggle('on', follow); f.setAttribute('aria-pressed', follow); };
      b.querySelector('#spno').onclick = closeModal;
      b.querySelector('#spadd').onclick = async () => { await addPlanGroup(d.days, d.kind === 'plan' ? d.name : 'Podijeljeni treninzi', follow); closeModal(); };
    });
  })();
  return true;
}
/* ---------- Postavke plana: način tjedna (drop / jači / lakši), odabir vježbi za drop, serije po mišiću (17. 12.) ---------- */
const PM_TIP = {drop: 'Drop tjedan: na odabranim vježbama nakon zadnje serije odmah radiš lakšu seriju (~20 % manje) bez odmora.', hard: 'Jači tjedan: više serija i zadnja serija do otkaza. Nakon njega Spotter predloži lakši tjedan.', deload: 'Lakši tjedan (deload): manje serija i lakše težine da se tijelo oporavi. Snaga se poslije obično vrati jača.'};
const PM_L = {drop: 'drop tjedan', hard: 'jači tjedan', deload: 'lakši tjedan', plus: 'gradnja +', peak: 'vrh', test: 'test'};
function planMode(folder, pid) { const p = prof(pid || S.pid) || {}; const m = (p.planMode || {})[folder]; return m && m.end > Date.now() ? m : progMode(folder, pid); }
function planDropSet(folder) { const p = prof() || {}; return (p.planDrop || {})[folder] || {sel: 'auto', ex: []}; }
const isoAuto = it => !it.warm && dropOk(it.ex);
function applyPlanMode(r, entries) {
  const fd = ownFolder(r); const m = planMode(fd); if (!m) return null;
  if (m.mode === 'drop') { const D = planDropSet(fd); const pick = it => D.sel === 'manual' ? (D.ex || []).includes(it.ex) : isoAuto(it); entries.forEach(e => { if (e.cardio || !pick(e.item || {ex: e.ex}) || !dropOk(e.ex)) return; [e.sets, e.sets2].forEach(ss => { if (ss && ss.length && !ss.some(s => s.t === 'd')) ss.push({t: 'd', w: '', r: '', done: false}); }); }); }
  const addSet = () => entries.forEach(e => { if (e.cardio || !(e.item || {}).warm) return; [e.sets, e.sets2].forEach(ss => { if (!ss || !ss.length) return; const wk = ss.filter(s => s.t !== 'w'); if (wk.length) { const l = wk[wk.length - 1]; ss.push({t: 'n', w: l.w, r: '', done: false}); } }); });
  const lastFail = main => entries.forEach(e => { if (e.cardio || isTime(e.ex) || (main && !(e.item || {}).warm)) return; [e.sets, e.sets2].forEach(ss => { const w2 = (ss || []).filter(s => s.t !== 'w' && s.t !== 'd'); if (w2.length) w2[w2.length - 1].t = 'f'; }); });
  if (m.mode === 'plus') addSet();
  if (m.mode === 'test') lastFail(true);
  if (m.mode === 'peak') { addSet(); entries.forEach(e => { if (e.cardio || !isoAuto(e.item || {ex: e.ex})) return; [e.sets, e.sets2].forEach(ss => { if (ss && ss.length && !ss.some(s => s.t === 'd')) ss.push({t: 'd', w: '', r: '', done: false}); }); }); }
  if (m.mode === 'hard') entries.forEach(e => { if (e.cardio) return; [e.sets, e.sets2].forEach(ss => { if (!ss || !ss.length) return; const wk = ss.filter(s => s.t !== 'w'); if ((e.item || {}).warm && wk.length) { const l = wk[wk.length - 1]; ss.push({t: 'n', w: l.w, r: '', done: false}); } const w2 = ss.filter(s => s.t !== 'w'); if (w2.length && !isTime(e.ex)) w2[w2.length - 1].t = 'f'; }); });
  return m;
}
function planMuscleSets(list) { const t = {}; Object.keys(MUS).forEach(m => t[m] = 0); list.forEach(r => (r.items || []).forEach(it => { const x = EX[it.ex]; if (!x || isCardio(it.ex)) return; const n = it.sets || 0; x.p.forEach(m => t[m] += n); x.s.forEach(m => t[m] += n * .5); })); return t; }
function planSettings(folder) {
  const p = prof(); const list = S.routines.filter(r => r.profile === S.pid && ownFolder(r) === folder);
  const cur = (p.planMode || {})[folder]; const act = planMode(folder);
  const st = {mode: act ? act.mode : 'normal', weeks: act && act.weeks || 1}; const D = JSON.parse(JSON.stringify(planDropSet(folder)));
  const exs = []; const seen = new Set(); list.forEach(r => (r.items || []).forEach(it => { if (dropOk(it.ex) && !seen.has(it.ex)) { seen.add(it.ex); exs.push(it); } }));
  if (!D.ex || !D.ex.length) D.ex = exs.filter(isoAuto).map(it => it.ex);
  const label = folder.startsWith(READY_P) ? folder.slice(READY_P.length) : folder;
  const draw = () => {
    const ms = planMuscleSets(list);
    const mrow = Object.entries(ms).filter(([, v]) => v > 0 || true).map(([m, v]) => { const c = v < 6 ? 'var(--fail)' : v < 10 ? 'var(--warm)' : v <= 20 ? 'var(--ok)' : 'var(--ss)'; return `<div class="mrow"><span class="n">${MUS[m]}</span><span class="bar"><i style="width:${Math.min(100, v / 24 * 100)}%;background:${c}"></i></span><span class="v">${Math.round(v * 2) / 2}</span></div>`; }).join('');
    modal('Postavke plana', `<p class="sm mut" style="margin-top:-6px"><b>${esc(label)}</b> · ${plural(list.length, 'trening', 'treninga', 'treninga')}</p>
    <div class="xs mut" style="font-weight:900;margin:6px 0">KAKAV JE OVAJ TJEDAN</div>
    <div class="pmg">${[['normal', 'Normalan', 'kao i inače'], ['drop', 'Drop tjedan', 'drop set na odabranim vježbama'], ['hard', 'Jači tjedan', '+1 serija na glavnim, zadnja do otkaza'], ['deload', 'Lakši tjedan', 'pola serija, daleko od otkaza']].map(([k, a, b]) => `<button class="wf${st.mode === k ? ' on' : ''}" data-pmm="${k}"><b>${a}</b><span>${b}</span></button>`).join('')}</div>
    ${st.mode !== 'normal' ? `<div class="xs mut" style="font-weight:900;margin:12px 0 6px">TRAJANJE</div><div class="seg">${[1, 2].map(w => `<button data-pmw="${w}" class="${st.weeks === w ? 'on' : ''}">${w === 1 ? '1 tjedan' : '2 tjedna'}</button>`).join('')}</div>` : ''}
    ${st.mode === 'drop' ? `<div class="xs mut" style="font-weight:900;margin:6px 0">KOJE VJEŽBE DOBIJU DROP SET</div><div class="seg"><button data-pms="auto" class="${D.sel === 'auto' ? 'on' : ''}">Automatski</button><button data-pms="manual" class="${D.sel === 'manual' ? 'on' : ''}">Ručno</button></div>
      ${D.sel === 'auto' ? `<p class="xs mut" style="margin:-4px 0 8px">Izolacijske vježbe (bučice, sajla, sprave), bez glavnih višezglobnih: ${esc(exs.filter(isoAuto).map(it => exName(it.ex)).join(', ') || 'nema ih u ovom planu')}.</p>` : `<div class="card" style="padding:8px 12px">${exs.map(it => `<label class="row" style="flex-wrap:nowrap;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)"><input type="checkbox" data-pme="${esc(it.ex)}"${D.ex.includes(it.ex) ? ' checked' : ''}><span style="flex:1">${esc(exName(it.ex))}</span>${it.warm ? '<span class="xs mut">glavna</span>' : ''}</label>`).join('') || '<p class="sm mut">Nema vježbi za drop set.</p>'}</div><p class="xs mut">Izbor se pamti za sljedeći drop tjedan.</p>`}` : ''}
    ${st.mode === 'drop' || st.mode === 'hard' ? '<p class="xs mut">Nakon ovog tjedna Spotter predloži lakši tjedan.</p>' : ''}
    <button class="btn p w" id="pmsv" style="margin-top:6px">Spremi</button>
    <div class="card" style="margin-top:14px"><b>Serije po mišiću tjedno</b> ${gq('tjedneserije')}<p class="xs mut" style="margin:4px 0 8px">Koliko radnih serija ovaj plan daje svakom mišiću u tjednu (pomoćni mišić broji se kao pola serije). Za rast se obično preporučuje 10–20.</p>${mrow}<div class="row xs" style="gap:12px;margin-top:8px;font-weight:800"><span style="color:var(--fail)">● ispod 6</span><span style="color:var(--warm)">● 6–9</span><span style="color:var(--ok)">● 10–20</span><span style="color:var(--ss)">● više</span></div></div>`, b => {
      b.querySelectorAll('[data-pmm]').forEach(x => x.onclick = () => { st.mode = x.dataset.pmm; draw(); });
      b.querySelectorAll('[data-pmw]').forEach(x => x.onclick = () => { st.weeks = +x.dataset.pmw; draw(); });
      b.querySelectorAll('[data-pms]').forEach(x => x.onclick = () => { D.sel = x.dataset.pms; draw(); });
      b.querySelectorAll('[data-pme]').forEach(x => x.onchange = () => { const e = x.dataset.pme; D.ex = x.checked ? D.ex.concat(e) : D.ex.filter(y => y !== e); });
      b.querySelector('#pmsv').onclick = async () => {
        p.planMode = p.planMode || {}; p.planDrop = p.planDrop || {};
        if (st.mode === 'normal') { if (p.planMode[folder]) { p.planMode[folder].end = Math.min(p.planMode[folder].end, Date.now()); p.planMode[folder].ack = true; } }
        else p.planMode[folder] = {mode: st.mode, weeks: st.weeks, start: Date.now(), end: Date.now() + st.weeks * 7 * 864e5};
        if (st.mode === 'drop') p.planDrop[folder] = D;
        await saveProf(p); closeModal(); Usage.hit('plan_settings'); toast(st.mode === 'normal' ? 'Plan je opet normalan' : label + ': ' + PM_L[st.mode] + ' do ' + fmtD(p.planMode[folder].end)); render();
      };
    });
  };
  draw();
}
function planModeBanner() {
  const p = prof(); if (!p || !p.planMode) return ''; let h = '';
  Object.entries(p.planMode).forEach(([f, m]) => { const lab = f.startsWith(READY_P) ? f.slice(READY_P.length) : f;
    if (m.end > Date.now()) h += `<div class="banner"><b>${esc(lab)}: ${PM_L[m.mode]} do ${fmtD(m.end)}</b><div class="sm" style="margin-top:4px">${m.mode === 'drop' ? 'Odabrane vježbe imaju drop set (D): odmah nakon zadnje serije ~20 % lakše, do otkaza.' : m.mode === 'hard' ? 'Glavne vježbe imaju seriju više, a zadnja serija svake vježbe ide do otkaza.' : 'Pola serija, 3–4 ponavljanja daleko od otkaza.'}</div><div class="row" style="margin-top:8px"><button class="btn sm" data-pmset="${esc(f)}">Postavke plana</button></div></div>`;
    else if ((m.mode === 'drop' || m.mode === 'hard') && !m.ack && Date.now() - m.end < 10 * 864e5) h += `<div class="banner"><b>${esc(lab)}: ${PM_L[m.mode]} je gotov</b><div class="sm" style="margin-top:4px">Tijelu sad treba odmor. Predlažem lakši tjedan: iste vježbe, pola serija, daleko od otkaza.</div><div class="row" style="margin-top:8px"><button class="btn sm p" data-pmdl="${esc(f)}">Započni lakši tjedan</button><button class="btn sm" data-pmno="${esc(f)}">Ne sad</button></div></div>`; });
  return h;
}
function bindPlanMode() {
  const p = prof();
  document.querySelectorAll('[data-pmset]').forEach(x => x.onclick = () => planSettings(x.dataset.pmset));
  document.querySelectorAll('[data-pmdl]').forEach(x => x.onclick = async () => { const f = x.dataset.pmdl; p.planMode[f].ack = true; p.planMode[f] = {mode: 'deload', weeks: 1, start: Date.now(), end: Date.now() + 7 * 864e5}; await saveProf(p); toast('Lakši tjedan je počeo'); render(); });
  document.querySelectorAll('[data-pmno]').forEach(x => x.onclick = async () => { p.planMode[x.dataset.pmno].ack = true; await saveProf(p); render(); });
}
/* ---------- tjedni izvještaj (nedjelja: ovaj tjedan, ponedjeljak: prošli) ---------- */
/* mjesečni izvještaj u stilu „Wrapped”: kartice koje se listaju dodirom */
function wrapData(back) {
  const [a, b] = periodRange('month', back), P = periodRange('month', back + 1); const A = periodStats(a, b), B = periodStats(P[0], P[1]);
  if (A.n < 2) return null;
  const sets = {}; A.ws.forEach(w => (w.entries || []).forEach(e => { if (!e.cardio) sets[e.ex] = (sets[e.ex] || 0) + (e.sets || []).filter(working).length; }));
  const fav = Object.entries(sets).sort((x, y) => y[1] - x[1])[0];
  const prs = []; A.ws.forEach(w => (w.entries || []).forEach(e => (e.sets || []).forEach(s => { if (s.pr) prs.push({ex: e.ex, s, t: w.start}); })));
  const topPr = prs.sort((x, y) => e1(y.s.w, y.s.r) - e1(x.s.w, x.s.r))[0];
  const days = new Set(A.ws.map(w => w.date || dstr(new Date(w.start)))).size;
  const mus = Object.keys(A.f).filter(k => A.f[k] > 0).sort((x, y) => A.f[y] - A.f[x]).slice(0, 3).map(k => MUS[k]);
  const dowC = [0, 0, 0, 0, 0, 0, 0]; A.ws.forEach(w => dowC[new Date(w.start).getDay()]++); const fdow = dowC.indexOf(Math.max(...dowC));
  return {a, A, B, fav, topPr, nPr: prs.length, gain: A.gains[0], days, mus, fdow, name: MONN[a.getMonth()]};
}
function wrapModal(back) {
  back = back || 0; const D = wrapData(back); if (!D) { toast('Za izvještaj trebaju barem 2 treninga u mjesecu'); return; }
  Usage.hit('wrap'); const p = prof() || {}; const pc = (x, y) => y ? Math.round((x - y) / y * 100) : null; const dv = pc(D.A.vol, D.B.vol), dn = D.A.n - D.B.n;
  const C = [
    ['🗓️', D.name.toUpperCase(), `<b class="wrb">${D.A.n}</b><span>${D.A.n === 1 ? 'trening' : 'treninga'}</span><p>${D.days} ${D.days === 1 ? 'dan' : 'dana'} u teretani · ${fmt(Math.round(D.A.mins / 60 * 10) / 10)} h treninga · ${D.A.sets} radnih serija</p>`],
    ['🏋️', 'UKUPNO DIGNUTO', `<b class="wrb">${skR(D.A.vol)}</b><p>${dv != null ? (dv >= 0 ? '▲ ' + dv + ' % više nego prošli mjesec' : '▼ ' + Math.abs(dv) + ' % manje nego prošli mjesec') : 'Prvi mjesec u Spotteru. Odličan početak!'}</p>${funFor(D.A.vol, D.a.getTime()) ? `<p class="wrs">${esc(funFor(D.A.vol, D.a.getTime()))}</p>` : ''}`],
    D.topPr ? ['🏆', 'NAJJAČI TRENUTAK', `<p class="wrs">${esc(exName(D.topPr.ex))}</p><b class="wrb">${esc(prTxt(D.topPr.ex, D.topPr.s.w, D.topPr.s.r))}</b><p>${D.nPr > 1 ? 'i još ' + (D.nPr - 1) + ' ' + (D.nPr - 1 === 1 ? 'rekord' : 'rekorda') + ' ovaj mjesec' : 'novi osobni rekord'}</p>`] : null,
    D.gain ? ['📈', 'NAJVEĆI NAPREDAK', `<p class="wrs">${esc(exName(D.gain[0]))}</p><b class="wrb">+${Math.round(D.gain[1])} %</b><p>procijenjeni maksimum u odnosu na prije</p>`] : null,
    D.fav ? ['❤️', 'OMILJENA VJEŽBA', `<p class="wrs">${esc(exName(D.fav[0]))}</p><b class="wrb">${D.fav[1]}</b><span>serija</span><p>Najviše rada: ${esc(D.mus.join(', '))}</p>`] : null,
    ['📅', 'TVOJ DAN', `<b class="wrb" style="font-size:44px">${esc(DAYF[D.fdow])}</b><p>${dn > 0 ? dn + ' ' + (dn === 1 ? 'trening više' : 'treninga više') + ' nego prošli mjesec 💪' : dn < 0 ? 'Prošli mjesec je bio jači za ' + Math.abs(dn) + '. Idući je tvoj!' : 'Isto kao prošli mjesec. Stabilno!'}</p>`],
    ['✨', 'BRAVO, ' + esc((p.name || '').toUpperCase()), `<p class="wrs">${D.A.n >= 12 ? 'Mjesec za pamćenje.' : D.A.n >= 8 ? 'Odličan ritam, samo tako.' : 'Svaki trening se broji.'}</p><button class="btn w wrshare" id="wrsh">📸 Slika mjeseca za dijeljenje</button><button class="btn w" id="wrend" style="margin-top:8px;background:transparent;color:#fff;border-color:rgba(255,255,255,.5)">Zatvori</button>`]
  ].filter(Boolean);
  let i = 0; const ov = document.createElement('div'); ov.className = 'wrov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Mjesečni izvještaj'); document.body.appendChild(ov);
  const close = () => { clearTimeout(ov._t); ov.remove(); }; const draw = () => { const c = C[i];
    ov.innerHTML = `<div class="wrbar">${C.map((_, k) => `<i class="${k < i ? 'pa' : k === i ? 'on' : ''}"></i>`).join('')}</div><button class="wrx" aria-label="Zatvori">✕</button><div class="wrc" style="--h:${(i * 47) % 360}deg"><div class="wre">${({'🗓️': hic('cal', '#7ea2ff', 34), '🏋️': hic('dumb', '#35d6c8', 34), '🏆': hic('trophy', '#f2b134', 34), '📈': hic('trend', '#5fd48f', 34), '❤️': hic('heart', '#ff8a9a', 34), '📅': hic('cal', '#a78bfa', 34), '✨': hic('star', '#f2b134', 34)})[c[0]] || c[0]}</div><div class="wrk">${c[1]}</div><div class="wrt">${c[2]}</div></div><div class="wrnav"><button class="wrp" aria-label="Prethodna"></button><button class="wrn" aria-label="Sljedeća"></button></div><p class="wrh">Dodirni desno za dalje</p>`;
    ov.querySelector('.wrx').onclick = close; ov.querySelector('.wrp').onclick = () => { if (i > 0) { i--; draw(); } }; ov.querySelector('.wrn').onclick = () => { if (i < C.length - 1) { i++; draw(); } };
    const sh = ov.querySelector('#wrsh'); if (sh) sh.onclick = () => { close(); periodCard('month', back); }; const en = ov.querySelector('#wrend'); if (en) en.onclick = close;
    clearTimeout(ov._t); if (!animRed()) { ov.querySelectorAll('.wrb').forEach(el => { const m = el.textContent.match(/^([+]?)(\d+)(.*)$/); if (!m || +m[2] < 2 || /^[.,]\d/.test(m[3])) return; const n = +m[2], t0 = performance.now(); const f = now => { if (!el.isConnected) return; const q = Math.min(1, (now - t0) / 900); el.textContent = m[1] + Math.round(n * (1 - Math.pow(1 - q, 3))) + m[3]; if (q < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }); if (i < C.length - 1) { ov.classList.add('auto'); ov._t = setTimeout(() => { if (ov.isConnected && i < C.length - 1) { i++; draw(); } }, 5000); } else ov.classList.remove('auto'); } };
  draw(); const p2 = prof(); if (p2 && back >= 1) { const k = dstr(D.a); if (p2.wrapSeen !== k) { p2.wrapSeen = k; saveProf(p2); } }
}
function wrapCard() { const d = new Date(); if (d.getDate() > 7) return ''; const p = prof(); if (!p) return ''; const D = wrapData(1); if (!D || p.wrapSeen === dstr(D.a)) return '';
  return `<button class="card wrapc" id="wrapgo">${hic('gift', 'var(--c-ch)', 22)}<span style="flex:1;text-align:left"><b>Tvoj ${esc(D.name.toLowerCase())} u Spotteru</b><span class="xs" style="display:block;opacity:.85">${D.A.n} treninga · rekordi · napredak. Pogledaj!</span></span><span>${ico('chev', 16)}</span></button>`; }
function weekReportCard() {
  const p = prof(); if (!p) return ''; const d = new Date().getDay(); if (d !== 0 && d !== 1) return '';
  const off = d === 0 ? 0 : -1; const ws0 = weekStart(new Date()); ws0.setDate(ws0.getDate() + 7 * off); const a = ws0.getTime(), b = a + 7 * 864e5; const key = dstr(ws0);
  if (p.wrSeen === key) return '';
  const all = myW(); const W = all.filter(w => w.start >= a && w.start < b), P = all.filter(w => w.start >= a - 7 * 864e5 && w.start < a);
  if (!W.length) return '';
  const st = ws => { const tr = ws.filter(w => !w.challenge && !w.cardio).length; const sets = ws.reduce((n, w) => n + (w.entries || []).reduce((q, e) => q + (e.sets || []).filter(working).length, 0), 0); const vol = ws.reduce((n, w) => n + (w.entries || []).reduce((q, e) => q + (e.sets || []).filter(working).reduce((z, s) => z + setKg(e.ex, s, w.start, w.profile) * (s.r || 0), 0), 0), 0); const pr = ws.reduce((n, w) => n + (w.entries || []).reduce((q, e) => q + (e.sets || []).filter(s => s.pr).length, 0), 0); return {tr, sets, vol, pr, cm: ws.reduce((n, w) => n + cardioMin(w), 0), ch: ws.filter(w => w.challenge).length}; };
  const A = st(W), B = st(P); const dif = (x, y) => y && Math.round((x - y) / y * 100) === 0 ? '<span>=</span>' : y ? (x >= y ? '<span style="color:var(--ok)">▲ ' : '<span style="color:var(--fail)">▼ ') + Math.abs(Math.round((x - y) / y * 100)) + ' %</span>' : '';
  const fs = fracSets(W.filter(w => !w.cardio)); const grp = GROUPS.map(([g, ms]) => [g, ms.reduce((n, m) => n + (fs[m] || 0), 0)]).sort((x, y) => y[1] - x[1]);
  const low = grp.filter(([, v]) => v < 4).map(([g]) => g);
  let team = ''; if (Team.data && Team.st && Team.st.team) { const TB = tmBoard('w', off); const i = TB.findIndex(x => x.m.uid === Cloud.user.id); if (i >= 0) team = `<div class="row sm" style="justify-content:space-between;margin-top:6px"><span>${esc(Team.st.team.name)}</span><b>${i + 1}. mjesto · ${TB[i].pts} bodova</b></div>`; }
  return `<div class="card wrep"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b>${off ? 'Prošli tjedan' : 'Tvoj tjedan'} · ${ws0.getDate()}.–${new Date(b - 1).getDate()}. ${new Date(b - 1).getMonth() + 1}.</b><button class="x" id="wrx" aria-label="Zatvori">×</button></div>
  <div class="wrg"><div><b>${A.tr}</b><span>treninga ${dif(A.tr, B.tr)}</span></div><div><b>${A.sets}</b><span>serija ${dif(A.sets, B.sets)}</span></div><div><b>${skR(A.vol)}</b><span>volumen ${dif(A.vol, B.vol)}</span></div></div>
  ${A.pr ? `<div class="row sm" style="justify-content:space-between;margin-top:6px"><span>Novi rekordi</span><b>${A.pr}</b></div>` : ''}${A.cm ? `<div class="row sm" style="justify-content:space-between;margin-top:6px"><span>Kardio</span><b>${A.cm} min</b></div>` : ''}${A.ch ? `<div class="row sm" style="justify-content:space-between;margin-top:6px"><span>Dnevni izazov</span><b>${plural(A.ch, 'dan', 'dana', 'dana')}</b></div>` : ''}${team}
  <div class="row sm" style="justify-content:space-between;margin-top:6px"><span>Najviše rada</span><b>${esc(grp.slice(0, 2).map(x => x[0]).join(', '))}</b></div>${low.length ? `<div class="row sm" style="justify-content:space-between;margin-top:6px;gap:10px"><span>Malo ili nimalo</span><b style="color:var(--warm);text-align:right">${esc(low.join(', '))}</b></div>` : ''}
  <button class="btn sm w" id="wrimg" style="margin-top:10px">Slika ${off ? 'prošlog' : 'ovog'} tjedna</button></div>`;
}
function bindWeekReport() {
  const x = $('#wrx'); if (x) x.onclick = async () => { const p = prof(); const d = new Date().getDay(); const ws0 = weekStart(new Date()); if (d === 1) ws0.setDate(ws0.getDate() - 7); p.wrSeen = dstr(ws0); await saveProf(p); render(); };
  const i = $('#wrimg'); if (i) i.onclick = () => periodCard('week', new Date().getDay() === 1 ? 1 : 0);
}
/* ---------- Spotter skor (R1): 0–100 iz najboljih dizanja u zadnjih 16 tjedana, prema tjelesnoj težini i spolu ---------- */
const SC_WEEKS = 16;
const STD2 = {curl_db: [8, 14, 22, 32, 42], pushdown: [22, 36, 56, 80, 107], pushdown_rope: [22, 36, 56, 80, 107], pushdown_v: [22, 36, 56, 80, 107], hip_thrust: [56, 96, 149, 213, 285]};
const STD_F = {curl_db: [4, 7, 12, 18, 24], pushdown: [9, 17, 28, 42, 59], pushdown_rope: [9, 17, 28, 42, 59], pushdown_v: [9, 17, 28, 42, 59], hip_thrust: [35, 63, 100, 147, 199], bench_bb: [19, 31, 47, 66, 88], squat: [32, 49, 72, 99, 129]};
const STD_REPS = {pullup: {m: [1, 7, 13, 21, 28], f: [0, .5, 6, 12, 20]}, pushup: {m: [6, 20, 38, 60, 83], f: [0, 7, 18, 32, 48]}};
const F_RATIO = {upper: [.34, .41, .48, .53, .58], lower: [.43, .49, .55, .59, .63]};
const SC_CAT = [
  ['legs', 'Noge', ['squat', 'leg_press'], 'Dodaj čučanj ili nožni potisak u jedan trening tjedno.'],
  ['hinge', 'Stražnja loža', ['deadlift', 'rdl', 'hip_thrust', 'leg_curl'], 'Dodaj rumunjsko mrtvo dizanje ili potisak kukom.'],
  ['chest', 'Prsa', ['bench_bb', 'incline_bb', 'bench_db', 'incline_db', 'chest_press_m', 'pushup'], 'Dodaj potisak s klupe ili kose klupe.'],
  ['shoulders', 'Ramena', ['ohp_bb', 'ohp_db'], 'Dodaj potisak iznad glave (šipka ili bučice).'],
  ['pull', 'Vučenje', ['row_bb', 'lat_pd', 'row_cable', 'pullup'], 'Dodaj veslanje ili zgibove: leđa drže ramena zdrava.'],
  ['arms', 'Ruke', ['curl_db', 'pushdown', 'pushdown_rope', 'pushdown_v'], 'Dodaj pregib za biceps i potiskivanje sajle za triceps.']
];
const LOWER = new Set(['squat', 'leg_press', 'deadlift', 'rdl', 'leg_curl']);
function stdFor(id, sex, bw) {
  if (STD_REPS[id]) return STD_REPS[id][sex === 'f' ? 'f' : 'm'];
  const m = STD[id] || STD2[id]; if (!m || !bw) return null;
  if (sex === 'f') { const f = STD_F[id] || m.map((v, i) => v * (LOWER.has(id) ? F_RATIO.lower : F_RATIO.upper)[i]); return f.map(v => v / 60 * bw); }
  return m.map(v => v / (STD[id] ? 79 : 80) * bw);
}
function exScore(id, val, sex, bw) {
  const th = stdFor(id, sex, bw); if (!th || !(val > 0)) return null;
  if (val < th[0]) return Math.max(0, val / Math.max(th[0], .5) * 20);
  let k = 0; th.forEach((v, i) => { if (val >= v) k = i; });
  if (k >= 4) return 100; return 20 * (k + 1) + 20 * (val - th[k]) / (th[k + 1] - th[k]);
}
/* rang po vježbi (Bronca → Dijamant) prema standardima za tjelesnu težinu i spol */
const RANKS = [['Bronca', '#c47a3b', '🥉', 'Bronce'], ['Srebro', '#8d97a3', '🥈', 'Srebra'], ['Zlato', '#d9a400', '🥇', 'Zlata'], ['Platina', '#3fb8ad', '💠', 'Platine'], ['Dijamant', '#7b6cff', '💎', 'Dijamanta']];
RANKS.forEach(r => { r[2] = medSvg(r[1]); }); /* 23. 12.: medalja u boji ranga umjesto emojija */
const hasRank = id => !!(STD[id] || STD2[id] || STD_REPS[id]);
function exRank(id, val, pid, repsHint) {
  const sex = (S.basics && S.basics.sex) || 'm', bw = lastBw(pid); const th = stdFor(id, sex, bw); if (!th || !(val > 0)) return null;
  let k = -1; th.forEach((v, i) => { if (val >= v - 1e-6) k = i; });
  const R = k >= 0 ? RANKS[k] : ['Bez ranga', 'var(--mut)', '⚪'], nx = th[k + 1];
  let nextTxt = ''; if (nx) { if (STD_REPS[id]) nextTxt = Math.ceil(nx) + ' pon.'; else { const r = Math.max(1, Math.min(15, repsHint || 8)), st = inc(id, pid) || 2.5; const w = Math.ceil(nx / (1 + r / 30) / st - 1e-6) * st; nextTxt = wt(id, w, pid) + ' × ' + r; } }
  const lo = k >= 0 ? th[k] : 0; return {k, name: R[0], col: R[1], ico: R[2], next: nx ? RANKS[k + 1][3] : '', nextTxt, pct: nx ? Math.max(0, Math.min(100, (val - lo) / (nx - lo) * 100)) : 100};
}
const rankVal = (id, s) => STD_REPS[id] ? (!(num(s.w) > 0) ? num(s.r) || 0 : 0) : e1(s.w, s.r);
function bestRankVal(id, excludeId, pid) { let b = 0; myW(pid).forEach(w => { if (w.id === excludeId) return; (w.entries || []).forEach(e => { if (e.ex === id) (e.sets || []).filter(working).forEach(s => { const v = rankVal(id, s); if (v > b) b = v; }); }); }); return b; }
function bestIn(id, from, to, pid) {
  let b = 0; myW(pid).filter(w => w.start >= from && w.start < to).forEach(w => (w.entries || []).forEach(e => { if (e.ex !== id) return; (e.sets || []).filter(working).forEach(s => { const v = STD_REPS[id] ? (!(s.w > 0) ? s.r || 0 : 0) : e1(s.w, s.r); if (v > b) b = v; }); }));
  return b;
}
function spotterScore(at, pid) {
  pid = pid || S.pid; at = at || Date.now(); const from = at - SC_WEEKS * 7 * 864e5;
  const sex = (S.basics && S.basics.sex) || 'm'; const bw = lastBw(pid);
  const cats = SC_CAT.map(([k, name, ids, tip]) => { let best = null, bid = null; ids.forEach(id => { const v = bestIn(id, from, at, pid); const sc = exScore(id, v, sex, bw); if (sc != null && (best == null || sc > best)) { best = sc; bid = id; } }); return {k, name, tip, score: best, ex: bid}; });
  const have = cats.filter(c => c.score != null); const score = have.length ? have.reduce((n, c) => n + c.score, 0) / have.length : null;
  return {score, cats, full: have.length >= 4, have: have.length, bw, sex};
}
const scTier = v => v == null ? '' : v < 20 ? 'Ispod početnika' : TIERS[Math.min(4, Math.floor(v / 20) - 1)] || 'Elitni';
function radarSvg(cats) {
  const n = cats.length, R = 80, cx = 160, cy = 108; const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const ring = f => cats.map((_, i) => pt(i, R * f).map(v => v.toFixed(1)).join(',')).join(' ');
  const poly = cats.map((c, i) => pt(i, R * Math.max(.04, (c.score || 0) / 100)).map(v => v.toFixed(1)).join(',')).join(' ');
  return `<svg viewBox="0 0 320 220" width="100%" style="max-width:380px;display:block;margin:0 auto" role="img" aria-label="Radar ravnoteže snage">${[.2, .4, .6, .8, 1].map(f => `<polygon points="${ring(f)}" fill="none" stroke="var(--line)" stroke-width="1"/>`).join('')}${cats.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--line)"/>`; }).join('')}<polygon points="${poly}" fill="color-mix(in srgb,var(--acc) 30%,transparent)" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round"/>${cats.map((c, i) => { const [x, y] = pt(i, R + 16); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="${c.score == null ? 'var(--mut)' : 'var(--ink)'}">${esc(c.name)}${c.score != null ? ' ' + Math.round(c.score) : ''}</text>`; }).join('')}</svg>`;
}
function scoreCard() {
  const bw = lastBw(); if (!bw) return `<div class="card"><b>Spotter skor</b><p class="sm mut" style="margin:4px 0 0">Upiši tjelesnu težinu na kartici Tijelo pa ćeš ovdje dobiti skor snage od 0 do 100.</p></div>`;
  const S0 = spotterScore(); if (S0.score == null) return '';
  const wk = weekStart(new Date()).getTime(); const hist = []; for (let k = 11; k >= 0; k--) { const t = k ? wk - (k - 1) * 7 * 864e5 : Date.now(); const v = spotterScore(t).score; hist.push(v); }
  /* promjena u 4 tjedna samo kad su ocijenjene iste skupine; inače bi nova skupina (npr. prvi put noge) prikazala lažni pad */
  const P0 = spotterScore(Date.now() - 28 * 864e5), cov = x => x.cats.filter(c => c.score != null).map(c => c.k || c.n || c.name).join('|'); const d = P0.score != null && cov(P0) === cov(S0) ? S0.score - P0.score : null;
  const vals = hist.filter(v => v != null); const mn = Math.min(...vals) - 3, mx = Math.max(...vals) + 3;
  const line = hist.map((v, i) => v == null ? null : [10 + i * (280 / 11), 70 - (v - mn) / Math.max(1, mx - mn) * 60]).filter(Boolean);
  const weak = S0.cats.filter(c => c.score != null).sort((a, b) => a.score - b.score)[0]; const miss = S0.cats.filter(c => c.score == null);
  return `<div class="card scc"><div class="row" style="justify-content:space-between;flex-wrap:nowrap;align-items:flex-start"><div><div class="xs mut" style="font-weight:900;letter-spacing:.4px">SPOTTER SKOR ${gq('skor')}</div><div class="scn">${Math.round(S0.score)}<span>/100</span></div><div class="sm" style="font-weight:800">${scTier(S0.score)}${S0.full ? '' : ' · djelomičan'}</div></div>${d != null && Math.abs(d) >= .5 ? `<span class="pill" style="${d < 0 ? 'color:var(--fail);background:color-mix(in srgb,var(--fail) 12%,var(--card))' : ''}">${d > 0 ? '▲ +' : '▼ −'}${fmt(Math.abs(d))} u 4 tjedna</span>` : ''}</div>
  ${radarSvg(S0.cats)}
  ${weak && S0.have > 1 ? `<div class="sm" style="margin-top:4px"><b>Najslabija karika: ${esc(weak.name)}</b> (${Math.round(weak.score)}). ${esc(weak.tip)}</div>` : ''}${miss.length ? `<div class="xs mut" style="margin-top:6px">Bez podataka: ${esc(miss.map(c => c.name).join(', '))}. Odradi vježbu iz te skupine pa ulazi u skor.</div>` : ''}
  ${line.length > 2 ? `<div class="xs mut" style="font-weight:800;margin-top:10px">ZADNJIH 12 TJEDANA</div><svg viewBox="0 0 300 80" width="100%" height="80" aria-hidden="true"><polyline points="${line.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${line.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="var(--acc)"/>`).join('')}</svg>` : ''}

  <details class="twk" style="margin-top:8px"><summary><b>Kako se računa i odakle su podaci</b></summary><p class="xs mut" style="margin:6px 0 0">Za svaku od 6 skupina (noge, stražnja loža, prsa, ramena, vučenje, ruke) uzima se tvoja najbolja vježba: procijenjeni maksimum iz najbolje serije u zadnjih ${SC_WEEKS} tjedana. Taj broj uspoređuje se s razinama za tvoju tjelesnu težinu (${fmt(bw)} kg) i spol${S.basics && S.basics.sex ? '' : ' (nije upisan, računa se kao muško)'}: početnik 20, novak 40, srednji 60, napredni 80, elitni 100. Skor je prosjek skupina; ako nemaš podataka za neku skupinu, ona se ne računa.</p><p class="xs mut" style="margin:6px 0 0">Razine su prema javnim standardima stranice Strength Level (strengthlevel.com), sastavljenima iz više od 190 milijuna dizanja koja su upisali njihovi korisnici. Za žene su dio razina procijenjen iz omjera muških i ženskih standarda. Ovo je okvirna usporedba, ne točna ocjena; nakon duže pauze skor polako pada jer gleda zadnjih ${SC_WEEKS} tjedana.</p></details></div>`;
}

/* ---------- oblačić s objašnjenjem (data-tip) ---------- */
const Tip = {el: null, src: null};
function tipHide() { if (Tip.el) { Tip.el.remove(); Tip.el = null; Tip.src = null; } }
function tipShow(src) {
  tipHide(); const t = document.createElement('div'); t.className = 'tipb'; t.setAttribute('role', 'tooltip'); t.textContent = src.dataset.tip; document.body.appendChild(t);
  const r = src.getBoundingClientRect(), W = innerWidth, w = Math.min(src.dataset.tip.length > 300 ? 340 : 280, W - 24); t.style.maxWidth = w + 'px';
  const tw = t.offsetWidth, th = t.offsetHeight; let x = Math.max(12, Math.min(W - tw - 12, r.left + r.width / 2 - tw / 2)); const below = r.bottom + th + 14 < innerHeight;
  const above = r.top - th - 14 > 0; t.style.left = x + 'px'; if (!below && !above) { t.style.top = Math.max(12, (innerHeight - th) / 2) + 'px'; } else { t.style.top = (below ? r.bottom + 8 : r.top - th - 8) + 'px'; t.classList.add(below ? 'dn' : 'up'); } t.style.setProperty('--ax', Math.max(14, Math.min(tw - 14, r.left + r.width / 2 - x)) + 'px');
  Tip.el = t; Tip.src = src;
}
document.addEventListener('click', e => {
  const src = e.target.closest && e.target.closest('[data-tip]');
  if (src) { e.preventDefault(); e.stopPropagation(); if (Tip.src === src) tipHide(); else tipShow(src); return; }
  tipHide();
}, true);
addEventListener('scroll', tipHide, true); addEventListener('resize', tipHide);
/* ---------- obavijesti (web push, 18. 12.) ---------- */
const PUSH_PUB = 'BJChXjTrTWPI8lOFdhKB5ZU6q9P5mVU03NkYzwIPInQ7KbOxTJ0NCXkbYlOhO_-d7jEyEAl937SQVMVZqX9PGiw';
const PUSH_K = [['first', 'Prvi i drugi trening', 'Dok još nemaš nijedan trening: najviše 3 puta u prvih 10 dana. Nakon prvog treninga jednom podsjetnik za drugi, 2–10 dana poslije. U 18:00.'], ['remind', 'Podsjetnik na trening', 'Na dane iz tvog plana, sat prije nego obično kreneš. Ne dolazi ako si taj dan već trenirao.'], ['food', 'Prehrana', 'U 20:30, ako danas još ništa nisi upisao (najviše 3 puta tjedno, samo ako koristiš Prehranu).'], ['back', 'Povratak nakon pauze', 'Jednom, kad prođe 7 dana bez treninga.'], ['streak', 'Niz u opasnosti', 'Nedjelja u 18:00, ako ti za tjedni cilj fali jedan trening.'], ['chal', 'Dnevni izazov', 'U podne na dane izazova, ako ga imaš uključenog.'], ['team', 'Partner i tim', 'Kad kum ili netko iz tima završi trening (najviše 2 dnevno).'], ['week', 'Tjedni izvještaj', 'Nedjelja u 20:00: treninzi, rekordi i vrijeme u tjednu.']];
const Push = {
  ok: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  ios: () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  st: () => ls.get('tl_push', null),
  on() { const s = this.st(); return !!(s && s.endpoint && this.ok() && Notification.permission === 'granted'); },
  b64(s) { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); },
  tz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Zagreb'; } catch (e) { return 'Europe/Zagreb'; } },
  autoTime() { // sat prije uobičajenog početka (medijan zadnjih 12 treninga)
    const st = myW().filter(w => w.start && !w.challenge).slice(0, 12).map(w => { const d = new Date(w.start); return d.getHours() * 60 + d.getMinutes(); }).sort((a, b) => a - b);
    if (st.length < 3) return {t: '17:00', auto: false};
    const med = st[Math.floor(st.length / 2)]; let m = Math.round((med - 60) / 15) * 15; m = Math.max(8 * 60, Math.min(21 * 60 + 45, m));
    return {t: String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), auto: true, usual: String(Math.floor(med / 60)).padStart(2, '0') + ':' + String(Math.round(med % 60 / 5) * 5 % 60).padStart(2, '0')};
  },
  lastTop(exId) { for (const w of myW()) { const e = (w.entries || []).find(x => x.ex === exId); if (!e) continue; const s = (e.sets || []).filter(x => working(x) && num(x.w) > 0).sort((a, b) => b.w - a.w)[0]; if (s) return s; } return null; },
  prefs() {
    const s = this.st() || {}; const plan = {}, hints = {}; let days = [];
    try { planR().forEach(r => { const d = routineDay(r); if (d == null) return; days.push(d); plan[d] = r.name.replace(/^[^–-]*[–-]\s*/, '').slice(0, 40) || r.name;
      const it = (r.items || []).find(i => EX[i.ex] && !isCardio(i.ex)); const top = it && this.lastTop(it.ex); if (top) hints[d] = 'Prošli put ' + exName(it.ex).toLowerCase() + ' ' + wt(it.ex, top.w) + ' × ' + top.r + '. Danas malo više?'; }); } catch (e) {}
    if (!days.length) { const cnt = {}; const lim = Date.now() - 42 * 864e5; myW().filter(w => w.start > lim && !w.challenge).forEach(w => { const d = new Date(w.start).getDay(); cnt[d] = (cnt[d] || 0) + 1; }); days = Object.keys(cnt).filter(d => cnt[d] >= 2).map(Number); }
    if (!days.length) days = [1, 3, 5];
    let level = 0, streak = 0, goal = 3; try { level = lvlFrom(Object.values(xpTotals(myW())).reduce((a, b) => a + b, 0) / 5); streak = gymHist().streak; goal = weekGoal(weekStart(new Date())); } catch (e) { ErrLog.soft(e, 'pushPrefs'); }
    let chDays = [], chMin = 10; try { if (chOn()) { const c = chCfg(); chDays = c.days; chMin = c.min; } } catch (e) { ErrLog.soft(e, 'pushPrefs'); }
    const at = this.autoTime();
    let nW = 0, lastW = null, hasPlan = false, foodUsed = false, created = null; try { const ws = myW().filter(w => !w.challenge); nW = ws.length; lastW = ws.length ? (ws[0].date || dstr(new Date(Math.max(...ws.map(w => w.start))))) : null; if (ws.length) lastW = dstr(new Date(Math.max(...ws.map(w => w.start)))); hasPlan = !!((prof() || {}).planFolder) || planR().length > 0; foodUsed = Food.on() && (Object.values(Food.days || {}).some(d => (d.items || []).length) || (Food.mine || []).length > 0); created = (prof() || {}).created || null; } catch (e) { ErrLog.soft(e, 'pushPrefs'); }
    return {on: true, k: Object.assign({first: true, remind: true, food: true, back: true, streak: true, chal: true, team: true, week: true}, s.k || {}), nW, lastW, hasPlan, foodUsed, created, timeMode: s.timeMode || 'auto', time: s.time || at.t, autoTime: at.t, days: [...new Set(days)], plan, hints, goal, streak, level, chDays, chMin};
  },
  async enable() {
    if (this.ios() && !isStandalone()) { modal('Obavijesti na iPhoneu', `<p class="sm">Na iPhoneu obavijesti rade tek kad je Spotter dodan na početni zaslon (iOS 16.4 ili noviji).</p><ol class="sm" style="padding-left:20px;line-height:1.6"><li>U Safariju dodirni <b>Dijeli</b> (kvadrat sa strelicom).</li><li>Odaberi <b>Dodaj na početni zaslon</b>.</li><li>Otvori Spotter s početnog zaslona pa ovdje uključi obavijesti.</li></ol>`, ''); return false; }
    if (!this.ok()) { toast('Ovaj preglednik ne podržava obavijesti'); return false; }
    if (!Cloud.user) { toast('Za obavijesti treba biti prijavljen'); return false; }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast(perm === 'denied' ? 'Obavijesti su blokirane u postavkama mobitela za ovu stranicu' : 'Obavijesti nisu uključene'); return false; }
    try {
      const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: this.b64(PUSH_PUB)});
      const j = sub.toJSON(); const prefs = this.prefs();
      const {error} = await Cloud.sb.rpc('push_save', {p_sub: j, p_pid: S.pid, p_prefs: prefs, p_tz: this.tz()}); if (error) throw error;
      ls.set('tl_push', Object.assign({}, this.st() || {}, {endpoint: j.endpoint, k: prefs.k, timeMode: prefs.timeMode, time: prefs.time, h: JSON.stringify(prefs)}));
      Usage.hit('push_on'); toast('Obavijesti uključene'); return true;
    } catch (e) { console.warn(e); toast('Uključivanje nije uspjelo. Pokušaj ponovno.'); return false; }
  },
  async disable() {
    const s = this.st(); try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) {}
    try { await Cloud.sb.rpc('push_delete', {p_endpoint: s && s.endpoint || null}); } catch (e) {}
    ls.set('tl_push', Object.assign({}, s || {}, {endpoint: null})); toast('Obavijesti isključene');
  },
  async sync(force) {
    if (!this.on() || !Cloud.user || !navigator.onLine) return; const s = this.st(); const prefs = this.prefs(); const h = JSON.stringify(prefs);
    if (!force && s.h === h) return;
    try { const {data, error} = await Cloud.sb.rpc('push_prefs', {p_endpoint: s.endpoint, p_pid: S.pid, p_prefs: prefs, p_tz: this.tz()}); if (error) throw error;
      if (data === false) { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) await Cloud.sb.rpc('push_save', {p_sub: sub.toJSON(), p_pid: S.pid, p_prefs: prefs, p_tz: this.tz()}); }
      ls.set('tl_push', Object.assign({}, s, {h})); } catch (e) {}
  },
  set(patch) { ls.set('tl_push', Object.assign({}, this.st() || {}, patch)); this.sync(true); },
  async test() {
    try { const {data: {session}} = await Cloud.sb.auth.getSession(); const r = await fetch(SB_URL + '/functions/v1/push-tick', {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token}, body: JSON.stringify({test: true})}); const j = await r.json(); toast(j.sent ? 'Probna obavijest poslana' : 'Nije poslano. Isključi pa uključi obavijesti.'); } catch (e) { toast('Slanje nije uspjelo'); }
  }
};
function notifModal() {
  Usage.hit('push_settings');
  const draw = () => {
    const on = Push.on(); const s = Push.st() || {}; const k = Object.assign({remind: true, streak: true, chal: true, team: true, week: true}, s.k || {}); const at = Push.autoTime(); const manual = s.timeMode === 'manual';
    const blocked = Push.ok() && Notification.permission === 'denied';
    modal('Obavijesti', `<div class="row" style="flex-wrap:nowrap;padding:4px 2px 10px"><span style="flex:1"><b>Obavijesti</b><span class="exen">${on ? 'uključene na ovom uređaju' : 'isključene'}</span></span><button class="tgl${on ? ' on' : ''}" id="nt_on" aria-pressed="${on}" aria-label="Obavijesti"></button></div>
      ${blocked ? '<p class="xs" style="color:var(--bad,#e5484d);margin:0 0 10px">Obavijesti su blokirane za ovu stranicu. Uključi ih u postavkama preglednika ili mobitela pa pokušaj ponovno.</p>' : ''}
      ${Push.ios() && !isStandalone() ? '<p class="xs mut" style="margin:0 0 10px">Na iPhoneu obavijesti rade samo kad je Spotter dodan na početni zaslon.</p>' : ''}
      <div style="${on ? '' : 'opacity:.45;pointer-events:none'}">
      <div class="sec" style="margin-top:4px">Što želiš primati</div>
      ${PUSH_K.map(([id, l, d]) => `<div class="row" style="flex-wrap:nowrap;padding:8px 2px;border-top:1px solid var(--line)"><span style="flex:1"><b class="sm">${l}</b><span class="exen">${d}</span></span><button class="tgl${k[id] ? ' on' : ''}" data-nk="${id}" aria-pressed="${!!k[id]}" aria-label="${l}"></button></div>`).join('')}
      <div class="sec">Vrijeme podsjetnika</div>
      <div class="seg" style="margin:0 0 8px"><button id="nt_auto" class="${manual ? '' : 'on'}">Automatski</button><button id="nt_man" class="${manual ? 'on' : ''}">Ručno</button></div>
      ${manual ? `<input type="time" id="nt_time" class="in" value="${esc(s.time || at.t)}" step="900" style="max-width:160px">` : `<p class="sm" style="margin:0"><b>${at.t}</b> <span class="mut">${at.auto ? '· obično kreneš oko ' + at.usual + ', pa javimo sat ranije' : '· zadano, dok ne skupimo nekoliko treninga'}</span></p>`}
      <p class="xs mut" style="margin-top:10px">Najviše jedna obavijest dnevno (osim partnera i tima) i ništa između 22:00 i 8:00.</p>
      <button class="btn w" id="nt_test" style="margin-top:6px">Pošalji probnu obavijest</button></div>`, '');
    const b = document.querySelector('#mb');
    b.querySelector('#nt_on').onclick = async () => { if (Push.on()) await Push.disable(); else await Push.enable(); draw(); };
    b.querySelectorAll('[data-nk]').forEach(x => x.onclick = () => { const kk = Object.assign({}, k, {[x.dataset.nk]: !k[x.dataset.nk]}); Push.set({k: kk}); draw(); });
    b.querySelector('#nt_auto').onclick = () => { Push.set({timeMode: 'auto'}); draw(); };
    b.querySelector('#nt_man').onclick = () => { Push.set({timeMode: 'manual', time: s.time || at.t}); draw(); };
    const ti = b.querySelector('#nt_time'); if (ti) ti.onchange = () => { if (/^\d{2}:\d{2}$/.test(ti.value)) Push.set({time: ti.value}); };
    b.querySelector('#nt_test').onclick = () => Push.test();
  };
  draw();
}
function pushAskCard() {
  if (Push.on() || ls.get('tl_push_no', 0)) return ''; const first = !myW().length;
  if (!Push.ok() && !(Push.ios() && !isStandalone())) return '';
  const at = Push.autoTime();
  return `<div class="card" style="display:flex;gap:12px;align-items:center;background:var(--accs)"><span style="flex:none;width:40px;height:40px;border-radius:20px;background:var(--acc);color:var(--on);display:flex;align-items:center;justify-content:center">${ico('bell', 20)}</span><div style="flex:1"><b>${first ? 'Želiš da te podsjetim na prvi trening?' : 'Želiš podsjetnik na trening?'}</b><div class="xs mut">${first ? 'Javim ti se najviše 3 puta u prvih 10 dana. Kasnije podsjetnik prati tvoje dane treninga.' : at.auto ? 'Javimo ti se sat prije nego obično kreneš (oko ' + at.t + ').' : 'Javimo ti se na dane treninga. Vrijeme se prilagodi tvojim navikama.'}</div></div><div style="display:flex;flex-direction:column;gap:6px"><button class="btn p sm" id="pushgo">Uključi</button><button class="btn sm" id="pushno" style="background:transparent">Ne hvala</button></div></div>`;
}
function bindPushAsk() {
  const g = $('#pushgo'); if (g) g.onclick = async () => { const ok = await Push.enable(); if (ok) render(); };
  const n = $('#pushno'); if (n) n.onclick = () => { ls.set('tl_push_no', 1); toast('U redu. Obavijesti možeš uključiti u Postavkama.'); render(); };
}

/* ---------- avatar (#7): chibi lik koji raste s treningom ---------- */
const AV_SKIN = {svijetla: '#f6d3b3', srednja: '#dca577', tamnija: '#a86b45', tamna: '#6b4227'};
const AV_HAIR = {crna: '#26201e', 'smeđa': '#6b4226', plava: '#e9c46a', crvena: '#b8462e', tirkizna: '#38d0c4'};
const AV_HS = [['siljasta', 'Šiljasta'], ['kratka', 'Kratka'], ['duga', 'Duga'], ['rep', 'Rep']];
const AV_INK = '#2a1f1d', AV_T = '#38d0c4', AV_GOLD = '#f2c14e';
const avHx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const avRgb = v => '#' + v.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
const avDk = (c, f) => avRgb(avHx(c).map(x => x * (f || .78)));
const avM = L => Math.pow(Math.min(1, Math.max(0, (L - 1) / 99)), .8);
const f1 = n => (Math.round(n * 10) / 10).toString();
function avLook(src) {
  const a = (src && src.av) || {}; const g = a.g === 'f' ? 'f' : 'm';
  return {g, skin: AV_SKIN[a.skin] ? a.skin : 'svijetla', hair: AV_HAIR[a.hair] ? a.hair : 'smeđa', hs: AV_HS.some(x => x[0] === a.hs) ? a.hs : (g === 'f' ? 'rep' : 'siljasta')};
}
function avOutfit(L) {
  const t = lvlTierI(L);
  if (t === 0) return {top: 'tee', top_c: '#b9b3ab', bot_c: '#4a4f57', shoe: '#ffffff', sole: '#8d877f'};
  if (t === 1) return {top: 'tee', top_c: AV_T, bot_c: '#4a4f57', shoe: '#ffffff', sole: AV_T};
  if (t === 2) return {top: 'tank', top_c: AV_T, bot_c: '#1d1a17', shoe: AV_T, sole: '#ffffff', wrist: AV_T};
  if (t === 3) return {top: 'tank', top_c: '#2c6fb7', bot_c: '#1d1a17', shoe: '#2c6fb7', sole: '#ffffff', wrist: '#ffffff', belt: '#1d1a17'};
  if (t === 4) return {top: 'tank', top_c: '#1d1a17', bot_c: AV_T, shoe: '#1d1a17', sole: AV_T, belt: '#7a4b2a', glove: '#1d1a17'};
  return {top: 'tank', top_c: '#ffffff', bot_c: '#1d1a17', shoe: '#ffffff', sole: AV_GOLD, belt: AV_GOLD, wrist: AV_GOLD, band: '#e0483e', aura: true};
}
/* geometrija lika u prostoru 200 × 320 */
/* blagdani: 1. 12. – 6. 1., svima uključeno, gasi se u Postavkama › Avatar (av.xmas = false) */
function avXmasDate(d) { d = d || new Date(); const m = d.getMonth(), dd = d.getDate(); return m === 11 || (m === 0 && dd <= 6); }
function avNY(d) { d = d || new Date(); return (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() === 1); }
const AV_XM = () => { if (!avXmasDate()) return false; const p = typeof prof === 'function' ? prof() : null; return !(p && p.av && p.av.xmas === false); };
function avFig(o) {
  const f = Object.assign({}, o); const lk = avLook({av: o});
  Object.assign(f, lk, {skinC: AV_SKIN[lk.skin], hairC: AV_HAIR[lk.hair], out: avOutfit(o.lvl || 1)});
  const hh = 112, top = 76; f.hh = hh; f.hw = hh / 2; f.cy = top + hh * .52 + 6; f.yn = top + hh + 4;
  const B = 304 - f.yn; f.B = B; const u = Math.max(B / 236, .62) * 1.45; f.u = u;
  const F = f.g === 'f', mA = o.mA, mT = o.mT, mS = (o.mS + o.mT) / 2, mL = o.mL;
  f.sw = (F ? 25 + 12 * mS : 28 + 24 * mS) * u; f.at = (F ? 10 + 5 * mA : 11 + 11 * mA) * u;
  f.wh = (F ? 16 + 3 * mT : 19 + 6 * mT) * u; f.hph = (F ? 23 + 4 * mL : 21 + 6 * mL) * u;
  f.lt = (F ? 17 + 6 * mL : 17 + 10 * mL) * u; f.lc = (F ? 12.5 + 4 * mL : 12.5 + 7 * mL) * u; f.nw = (F ? 7.5 + 3 * mT : 8.5 + 8 * mT) * u;
  f.ysh = f.yn + B * .06; f.yw = f.yn + B * .37; f.yh = f.yn + B * .47; f.yk = f.yn + B * .73; f.ya = 296; f.lx = f.hph * .52; f.upper = B * .21;
  const A0 = 8 + 10 * mA, D = o.mood === 'slavi' ? [95, 165] : [A0, 5];
  f.aL = o.aL || D; f.aR = o.aR || D; f.dy = o.dy || 0; f.sq = o.sq || 0; f.hx = o.hx || 0; f.ht = o.ht || 0; f.lk = o.lk || 0; f.shx = o.shx || 0; f.face = o.face || null; f.props = o.props || []; f.cold = o.cold || 0; f.bt = o.bt || 0; f.ft = o.ft || 0; f.xm = o.xm != null ? o.xm : AV_XM();
  f.tilt = {pospan: 9, umoran: 3}[o.mood] || 0; f.mm = Math.max(mA, mT);
  return f;
}
function avArm(f, s) {
  const x0 = 100 + s * (f.sw - f.at * .38), y0 = f.ysh + f.at * .42, up = f.upper, fa = up * .92, A = s < 0 ? f.aL : f.aR, r = Math.PI / 180;
  const e = [x0 + s * up * Math.sin(A[0] * r), y0 + up * Math.cos(A[0] * r)];
  return [[x0, y0], e, [e[0] + s * fa * Math.sin(A[1] * r), e[1] + fa * Math.cos(A[1] * r)]];
}
function avTorso(f) {
  const c = 100, {sw, wh, hph, nw, yn, ysh, yw, yh, B} = f, lat = sw - f.at * .25;
  return `M${f1(c - nw)},${f1(yn - 2)} Q${f1(c - nw)},${f1(ysh)} ${f1(c - sw)},${f1(ysh + 3)} Q${f1(c - sw - 3)},${f1(ysh + B * .07)} ${f1(c - lat)},${f1(ysh + B * .14)} Q${f1(c - wh - 2)},${f1(yw - B * .08)} ${f1(c - wh)},${f1(yw)} L${f1(c - hph)},${f1(yh + 4)} L${f1(c + hph)},${f1(yh + 4)} L${f1(c + wh)},${f1(yw)} Q${f1(c + wh + 2)},${f1(yw - B * .08)} ${f1(c + lat)},${f1(ysh + B * .14)} Q${f1(c + sw + 3)},${f1(ysh + B * .07)} ${f1(c + sw)},${f1(ysh + 3)} Q${f1(c + nw)},${f1(ysh)} ${f1(c + nw)},${f1(yn - 2)} Z`;
}
function avTank(f) {
  const c = 100, {sw, wh, hph, nw, B, ysh, yw, yh, u} = f, ax = sw - f.at * .85;
  const bot = f.g === 'f' ? ysh + B * .24 : yh + 4, wb = f.g === 'f' ? sw - (sw - wh) * .7 : wh + 1, lo = Math.min(yw, bot), hb = bot > yw ? hph : wb;
  return `M${f1(c - nw - 1.5)},${f1(f.yn + 1)} L${f1(c - nw - 7 * u)},${f1(f.yn + 1)} Q${f1(c - ax - 2)},${f1(ysh + B * .05)} ${f1(c - ax)},${f1(ysh + B * .15)} Q${f1(c - wh - 1)},${f1(yw - B * .06)} ${f1(c - wb)},${f1(lo)} L${f1(c - hb)},${f1(bot)} L${f1(c + hb)},${f1(bot)} L${f1(c + wb)},${f1(lo)} Q${f1(c + wh + 1)},${f1(yw - B * .06)} ${f1(c + ax)},${f1(ysh + B * .15)} Q${f1(c + ax + 2)},${f1(ysh + B * .05)} ${f1(c + nw + 7 * u)},${f1(f.yn + 1)} L${f1(c + nw + 1.5)},${f1(f.yn + 1)} Q${c},${f1(f.yn + B * .085)} ${f1(c - nw - 1.5)},${f1(f.yn + 1)} Z`;
}
function avShorts(f) {
  const c = 100, {wh, hph, lx, lt, B} = f, yb = f.yh + B * (f.g === 'f' ? .30 : .17);
  return `M${f1(c - wh - 1)},${f1(f.yw)} L${f1(c - hph - 1.5)},${f1(f.yh + 4)} L${f1(c - lx - lt * .62)},${f1(yb)} L${c - 2},${f1(yb - 2)} L${c},${f1(f.yh + B * .08)} L${c + 2},${f1(yb - 2)} L${f1(c + lx + lt * .62)},${f1(yb)} L${f1(c + hph + 1.5)},${f1(f.yh + 4)} L${f1(c + wh + 1)},${f1(f.yw)} Z`;
}
function avHead(f) {
  const cx = 100, {cy, hw, hh} = f;
  return `M${cx - hw},${f1(cy - hh * .05)} C${cx - hw},${f1(cy - hh * .64)} ${cx + hw},${f1(cy - hh * .64)} ${cx + hw},${f1(cy - hh * .05)} C${cx + hw},${f1(cy + hh * .26)} ${f1(cx + hw * .75)},${f1(cy + hh * .405)} ${cx},${f1(cy + hh * .44)} C${f1(cx - hw * .75)},${f1(cy + hh * .405)} ${cx - hw},${f1(cy + hh * .26)} ${cx - hw},${f1(cy - hh * .05)} Z`;
}
function avHairF(f) {
  const cx = 100, {cy, hw, hh} = f, sp = f.hs === 'siljasta', n = sp ? 9 : 7, R = hw * 1.08, pts = [[cx - hw * 1.04, cy + hh * .06]];
  for (let i = 0; i <= n; i++) { const a = (196 + 152 * i / n) * Math.PI / 180, r = R * (sp && i % 2 ? 1.32 : 1.04); pts.push([cx + Math.cos(a) * r, cy - hh * .08 + Math.sin(a) * r * (hh / hw) * .62]); }
  pts.push([cx + hw * 1.04, cy + hh * .06]);
  const bt = cy - hh * .22, tip = cy - hh * .02;
  for (let i = 0; i <= 10; i++) { const x = cx + hw * .98 - hw * 1.96 * i / 10; let y = i % 2 ? tip : bt; if (i % 2 && !sp) y = (tip + bt) / 2 + (tip - bt) * .25; pts.push([x, y]); }
  return 'M' + pts.map(p => f1(p[0]) + ',' + f1(p[1])).join(' L') + ' Z';
}
function avHairB(f) {
  const cx = 100, {cy, hw, hh} = f;
  if (f.hs === 'duga') { const yb = cy + hh * 1.05; return `M${f1(cx - hw * 1.1)},${f1(cy - hh * .1)} Q${f1(cx - hw * 1.25)},${f1(yb - hh * .2)} ${f1(cx - hw * .95)},${f1(yb)} L${f1(cx + hw * .95)},${f1(yb)} Q${f1(cx + hw * 1.25)},${f1(yb - hh * .2)} ${f1(cx + hw * 1.1)},${f1(cy - hh * .1)} Z`; }
  if (f.hs === 'rep') { const x0 = cx + hw * .7, y0 = cy - hh * .42; return `M${f1(x0)},${f1(y0)} Q${f1(x0 + hw * .95)},${f1(y0 + hh * .1)} ${f1(x0 + hw * .55)},${f1(y0 + hh * .95)} Q${f1(x0 + hw * .35)},${f1(y0 + hh * .5)} ${f1(x0 - hw * .1)},${f1(y0 + hh * .25)} Z`; }
  return null;
}
const AV_FACE = {odmoran: ['open', 'open', 'smile'], umoran: ['tired', 'tired', 'wavy'], pospan: ['closed', 'closed', 'o'], slavi: ['happy', 'happy', 'big'], happy: ['happy', 'happy', 'big'],
  cold: ['wide', 'wide', 'grit'], strain: ['chev', 'chev', 'grit'], wink: ['open', 'happy', 'smile'], yawn: ['closed', 'closed', 'yawn'], startle: ['wide', 'wide', 'o'], wince: ['closed', 'tired', 'wavy'], meh: ['open', 'open', 'flat']};
function avFace(f) {
  const cx = 100, {cy, hw, hh} = f, ink = AV_INK, out = [], ey = cy + hh * .12, ex = hw * .40, ew = hw * .36, eh = hh * .2, iris = '#2c7a8c', fm = f.face || f.mood, T = AV_FACE[fm] || AV_FACE.odmoran;
  const lkx = f.lk * ew * .3, lky = fm === 'meh' ? eh * .18 : 0, eyes = [];
  [-1, 1].forEach((s, i) => {
    const x = cx + s * ex, t = T[i];
    if (t === 'closed') out.push(`<path d="M${f1(x - ew)},${f1(ey)} Q${f1(x)},${f1(ey + eh * .55)} ${f1(x + ew)},${f1(ey)}" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`);
    else if (t === 'happy') out.push(`<path d="M${f1(x - ew)},${f1(ey + eh * .25)} Q${f1(x)},${f1(ey - eh * .75)} ${f1(x + ew)},${f1(ey + eh * .25)}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`);
    else if (t === 'chev') out.push(`<path d="M${f1(x - s * ew * .7)},${f1(ey - eh * .45)} L${f1(x + s * ew * .5)},${f1(ey)} L${f1(x - s * ew * .7)},${f1(ey + eh * .45)}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`);
    else {
      const ix = x + s * ew * .08 + lkx, iy = ey + lky, wide = t === 'wide', ir = wide ? .34 : .56;
      const E = [`<ellipse cx="${f1(x)}" cy="${f1(ey)}" rx="${f1(ew)}" ry="${f1(eh * (wide ? .72 : .62))}" fill="#fff" stroke="${ink}" stroke-width=".8"/><ellipse cx="${f1(ix)}" cy="${f1(iy + eh * .06)}" rx="${f1(ew * ir)}" ry="${f1(eh * ir)}" fill="${iris}"/><ellipse cx="${f1(ix)}" cy="${f1(iy + eh * .12)}" rx="${f1(ew * ir * .48)}" ry="${f1(eh * ir * .54)}" fill="${ink}"/><circle cx="${f1(ix - ew * .22)}" cy="${f1(iy - eh * .16)}" r="${f1(ew * .2 * ir / .56)}" fill="#fff"/>`];
      if (t === 'tired') E.push(`<path d="M${f1(x - ew * 1.1)},${f1(ey - eh * .75)} L${f1(x + ew * 1.1)},${f1(ey - eh * .75)} L${f1(x + ew * 1.1)},${f1(ey - eh * .05)} Q${f1(x)},${f1(ey + eh * .12)} ${f1(x - ew * 1.1)},${f1(ey - eh * .05)} Z" fill="${f.skinC}"/><path d="M${f1(x - ew * 1.05)},${f1(ey - eh * .05)} Q${f1(x)},${f1(ey + eh * .12)} ${f1(x + ew * 1.05)},${f1(ey - eh * .05)}" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`);
      else if (!wide) E.push(`<path d="M${f1(x - ew * 1.08)},${f1(ey - eh * .28)} Q${f1(x - ew * .1)},${f1(ey - eh * .95)} ${f1(x + ew * 1.05)},${f1(ey - eh * .42)}" fill="none" stroke="${ink}" stroke-width="3.1" stroke-linecap="round"/>`);
      (t === 'open' ? eyes : out).push(E.join(''));
    }
    const by = ey - eh * 1.05 - (T[0] === 'wide' ? 4 : 0), slant = T[0] === 'tired' || fm === 'wince' || fm === 'strain';
    out.push(slant ? `<path d="M${f1(x - s * ew * .9)},${f1(by + (fm === 'strain' ? 3.2 : 1))} L${f1(x + s * ew * .9)},${f1(by + (fm === 'strain' ? 0 : 3.2))}" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>` : `<path d="M${f1(x - ew * .95)},${f1(by + .6)} Q${f1(x)},${f1(by - 2.2)} ${f1(x + ew * .95)},${f1(by + .6)}" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`);
  });
  if (eyes.length) out.push(`<g class="ave">${eyes.join('')}</g>`);
  const my = cy + hh * .3, mw = hw * .14, M = T[2];
  if (M === 'big') out.push(`<path d="M${f1(cx - mw * 1.5)},${f1(my - 2)} Q${cx},${f1(my - 4)} ${f1(cx + mw * 1.5)},${f1(my - 2)} Q${f1(cx + mw)},${f1(my + mw * 1.6)} ${cx},${f1(my + mw * 1.6)} Q${f1(cx - mw)},${f1(my + mw * 1.6)} ${f1(cx - mw * 1.5)},${f1(my - 2)} Z" fill="#7a2630" stroke="${ink}" stroke-width="1.2"/><path d="M${f1(cx - mw * .7)},${f1(my + mw * 1.35)} Q${cx},${f1(my + mw * .6)} ${f1(cx + mw * .7)},${f1(my + mw * 1.35)} Z" fill="#e8737f"/>`);
  else if (M === 'o') out.push(`<ellipse cx="${cx}" cy="${f1(my + 1)}" rx="${f1(mw * .6)}" ry="${f1(mw * .75)}" fill="#7a2630" stroke="${ink}" stroke-width="1.1"/>`);
  else if (M === 'yawn') out.push(`<ellipse cx="${cx}" cy="${f1(my + 3)}" rx="${f1(mw * .95)}" ry="${f1(mw * 1.5)}" fill="#7a2630" stroke="${ink}" stroke-width="1.2"/><ellipse cx="${cx}" cy="${f1(my + 3 + mw * .9)}" rx="${f1(mw * .55)}" ry="${f1(mw * .4)}" fill="#e8737f"/>`);
  else if (M === 'wavy') out.push(`<path d="M${f1(cx - mw)},${f1(my + 1)} Q${f1(cx - mw * .5)},${f1(my - 1)} ${cx},${f1(my + 1)} Q${f1(cx + mw * .5)},${f1(my + 3)} ${f1(cx + mw)},${f1(my + 1)}" fill="none" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>`);
  else if (M === 'grit') out.push(`<rect x="${f1(cx - mw * 1.3)}" y="${f1(my - 3)}" width="${f1(mw * 2.6)}" height="7" rx="2.5" fill="#fff" stroke="${ink}" stroke-width="1.3"/><path d="M${f1(cx - mw * 1.3)},${f1(my + .5)} L${f1(cx + mw * 1.3)},${f1(my + .5)} M${f1(cx - mw * .45)},${f1(my - 3)} L${f1(cx - mw * .45)},${f1(my + 4)} M${f1(cx + mw * .45)},${f1(my - 3)} L${f1(cx + mw * .45)},${f1(my + 4)}" stroke="${ink}" stroke-width=".9"/>`);
  else if (M === 'flat') out.push(`<path d="M${f1(cx - mw * .9)},${f1(my + 1)} L${f1(cx + mw * .9)},${f1(my + 1)}" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>`);
  else out.push(`<path d="M${f1(cx - mw)},${f1(my)} Q${cx},${f1(my + mw * .9)} ${f1(cx + mw)},${f1(my)}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>`);
  if (T[0] !== 'tired') for (const s of [-1, 1]) out.push(`<ellipse cx="${f1(cx + s * hw * .62)}" cy="${f1(cy + hh * .24)}" rx="${f1(hw * .15)}" ry="${f1(hh * .05)}" fill="${fm === 'strain' ? '#ff5a5a' : '#ff8a8a'}" opacity="${fm === 'strain' ? .75 : .45}"/>`);
  return out.join('');
}
function avExtras(f) {
  const cx = 100, {cy, hw, hh} = f, o = [], fm = f.face || f.mood;
  if (fm === 'umoran' || fm === 'strain' || fm === 'wince') { const x = cx + hw * 1.05, y = cy - hh * .2; o.push(`<path d="M${f1(x)},${f1(y)} Q${f1(x + 5)},${f1(y + 9)} ${f1(x)},${f1(y + 11)} Q${f1(x - 5)},${f1(y + 9)} ${f1(x)},${f1(y)} Z" fill="#8fd3f4" stroke="#3a8fb7" stroke-width="1.2"/>`); }
  if (fm === 'pospan') [[1.15, -.18, 11], [1.5, -.36, 14], [1.9, -.56, 18]].forEach(([dx, dy, fs], i) => o.push(`<text class="avz" style="animation-delay:${i * .5}s" x="${f1(Math.min(178, cx + hw * dx * .82))}" y="${f1(cy + hh * dy)}" font-family="Nunito, system-ui, sans-serif" font-weight="900" font-size="${fs}" fill="${AV_INK}">Z</text>`));
  if (fm === 'startle') o.push(`<text x="${f1(cx + hw * .95)}" y="${f1(cy - hh * .45)}" font-family="Nunito, system-ui, sans-serif" font-weight="900" font-size="26" fill="#e0483e">!</text>`);
  if (fm === 'slavi' || fm === 'happy') [[cx - hw * 1.55, cy - hh * .1, 7], [cx + hw * 1.6, cy - hh * .35, 9], [cx + hw * 1.4, cy + hh * .8, 5], [cx - hw * 1.45, cy + hh * .95, 6]].forEach(([x, y, r]) => o.push(`<path d="M${f1(x)},${f1(y - r)} Q${f1(x)},${f1(y)} ${f1(x + r)},${f1(y)} Q${f1(x)},${f1(y)} ${f1(x)},${f1(y + r)} Q${f1(x)},${f1(y)} ${f1(x - r)},${f1(y)} Q${f1(x)},${f1(y)} ${f1(x)},${f1(y - r)} Z" fill="${AV_GOLD}"/>`));
  return o.join('');
}
/* rekviziti: bučice, ogledalce, iskrica, šipka (šipka stoji na podu) */
function avProps(f, fid) {
  const o = [], P = f.props;
  if (P.includes('db')) [-1, 1].forEach(s => { const h = avArm(f, s)[2]; o.push(`<g filter="url(#${fid})"><rect x="${f1(h[0] - 12)}" y="${f1(h[1] - 2)}" width="24" height="4" rx="2" fill="#5b616b"/><rect x="${f1(h[0] - 15)}" y="${f1(h[1] - 8)}" width="6" height="16" rx="2" fill="#2a2f36"/><rect x="${f1(h[0] + 9)}" y="${f1(h[1] - 8)}" width="6" height="16" rx="2" fill="#2a2f36"/></g>`); });
  if (P.includes('mirror')) { const h = avArm(f, -1)[2]; o.push(`<g filter="url(#${fid})"><rect x="${f1(h[0] - 2.2)}" y="${f1(h[1] - 16)}" width="4.4" height="16" rx="2" fill="#7a4b2a"/><circle cx="${f1(h[0])}" cy="${f1(h[1] - 27)}" r="13" fill="${AV_GOLD}"/><circle cx="${f1(h[0])}" cy="${f1(h[1] - 27)}" r="10" fill="#cfe9f2"/><path d="M${f1(h[0] - 5)},${f1(h[1] - 30)} L${f1(h[0] + 1)},${f1(h[1] - 36)}" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/></g>`);
    if (P.includes('spark')) o.push(`<path d="M${f1(h[0] + 16)},${f1(h[1] - 50)} l3,7 7,3 -7,3 -3,7 -3,-7 -7,-3 7,-3 Z" fill="${AV_GOLD}"/>`); }
  return o.join('');
}
function avBar(fid) {
  return `<g filter="url(#${fid})"><rect x="12" y="259" width="176" height="6" rx="3" fill="#8d939c"/><rect x="18" y="232" width="14" height="60" rx="4" fill="#e0483e"/><rect x="34" y="240" width="9" height="44" rx="3" fill="#2c6fb7"/><rect x="168" y="232" width="14" height="60" rx="4" fill="#e0483e"/><rect x="157" y="240" width="9" height="44" rx="3" fill="#2c6fb7"/></g>`;
}
function avLayers(f) {
  const o = f.out, L = [];
  const hb = avHairB(f); if (hb) L.push(['kosa_iza', [['path', hb, 'hair']]]);
  for (const s of [-1, 1]) {
    const x = 100 + s * f.lx, h = [x, f.yh + 6 + f.dy], k = [x + s * (1 + f.sq * 9), f.yk + f.dy * .45], a = [x + s * .5, f.ya - 4];
    L.push(['noga', [['seg', [h, k, f.lt], 'skin'], ['seg', [k, a, f.lc], 'skin'], ['ell', [k[0] + s * f.lc * .18, k[1] + (a[1] - k[1]) * .3, f.lc * .62, f.lc * 1.3], 'skin']]]);
    if (f.g === 'f') { const mid = [k[0] + (a[0] - k[0]) * .45, k[1] + (a[1] - k[1]) * .45]; L.push(['tajice', [['seg', [h, k, f.lt + .6], 'bot'], ['seg', [k, mid, f.lc * 1.18], 'bot']]]); }
    L.push(['tenisica', [['ell', [a[0] + s * 2, a[1] + 3, f.lc, f.lc * .55], 'shoe'], ['rect', [a[0] + s * 2 - f.lc, a[1] + 4.5, f.lc * 2, f.lc * .32], 'sole']]]);
  }
  L.push(['trup', [['path', avTorso(f), 'skin'], ['rect', [100 - f.nw * .85, f.yn - f.hh * .2, f.nw * 1.7, f.hh * .2 + 6], 'skin']]]);
  L.push(['majica', [['path', o.top === 'tank' ? avTank(f) : avTorso(f), 'top']]]);
  L.push(['hlace', [['path', avShorts(f), 'bot']]]);
  if (f.xm) L.push(['sal', [['rect', [100 - f.nw * 1.7, f.yn - 5, f.nw * 3.4, 9 * f.u], 'scarf'], ['rect', [100 + f.nw * .5, f.yn + 1, 7 * f.u, 22 * f.u], 'scarf']]]);
  if (o.belt) L.push(['pojas', [['rect', [100 - f.wh - 2.5, f.yw - 3, (f.wh + 2.5) * 2, 10 * f.u], 'belt'], ['rect', [100 - 5.5 * f.u, f.yw - 4, 11 * f.u, 12 * f.u], 'buckle']]]);
  for (const s of [-1, 1]) {
    const [s0, e, h] = avArm(f, s), sh = [['circ', [s0[0], s0[1] - f.at * .05, f.at * .62], 'skin'], ['seg', [s0, e, f.at], 'skin'], ['seg', [e, h, f.at * .86], 'skin']];
    { const A = s < 0 ? f.aL : f.aR, rr = Math.PI / 180, bend = Math.abs(A[1] - A[0]) > 70, off = f.at * (bend ? .3 : .12), nx = s * Math.cos(A[0] * rr), ny = -Math.sin(A[0] * rr);
      sh.push(['ell', [(s0[0] + e[0]) / 2 + nx * off, (s0[1] + e[1]) / 2 + ny * off, bend ? f.at * .66 : f.at * (.52 + .12 * f.mA), bend ? f.at * (.55 + .3 * f.mA) : f.at * .72], 'skin']); }
    sh.push(['ell', [h[0], h[1] + f.at * .05, f.at * .56, f.at * .62], o.glove ? 'glove' : 'skin']);
    sh.push(['circ', [h[0] - s * f.at * .42, h[1] - f.at * .12, f.at * .24], o.glove ? 'glove' : 'skin']);
    L.push(['ruka', sh]);
    const ex = [];
    if (o.top === 'tee') { const p = [s0[0] + (e[0] - s0[0]) * .45, s0[1] + (e[1] - s0[1]) * .45]; ex.push(['seg', [s0, p, f.at + 4], 'top'], ['circ', [s0[0], s0[1] - f.at * .05, f.at * .72], 'top']); }
    if (o.wrist) ex.push(['seg', [[e[0] + (h[0] - e[0]) * .74, e[1] + (h[1] - e[1]) * .74], [e[0] + (h[0] - e[0]) * .8, e[1] + (h[1] - e[1]) * .8], f.at * .86 + 1.2], 'wrist']);
    if (ex.length) L.push(['rukav', ex]);
  }
  L.push(['GLAVA']);
  L.push(['glava', [['ell', [100 - f.hw * .98, f.cy + f.hh * .06, f.hw * .16, f.hh * .12], 'skin'], ['ell', [100 + f.hw * .98, f.cy + f.hh * .06, f.hw * .16, f.hh * .12], 'skin'], ['path', avHead(f), 'skin']]]);
  L.push(['FACE']); L.push(['kosa', [['path', avHairF(f), 'hair']]]);
  if (o.band) L.push(['traka', [['rect', [100 - f.hw * 1.04, f.cy - f.hh * .31, f.hw * 2.08, f.hh * .12], 'band']]]);
  if (f.xm) { const cy = f.cy, hw = f.hw, hh = f.hh, by = cy - hh * .36, tx = 100 + hw * 1.15, ty = cy - hh * .78;
    L.push(['kapa', [['path', `M${f1(100 - hw * .98)},${f1(by + 2)} C${f1(100 - hw * .8)},${f1(cy - hh * .9)} ${f1(100 + hw * .5)},${f1(cy - hh * 1.02)} ${f1(tx)},${f1(ty)} C${f1(100 + hw * .7)},${f1(cy - hh * .62)} ${f1(100 + hw * .95)},${f1(by - 6)} ${f1(100 + hw * .98)},${f1(by + 2)} Z`, 'hatR'], ['rect', [100 - hw * 1.06, by - 4, hw * 2.12, hh * .13], 'hatW'], ['circ', [tx + 2, ty + 2, hh * .085], 'hatW']]]); }
  L.push(['KRAJ']);
  return L;
}
function avShape(k, d, fill) {
  if (k === 'seg') { const [a, b, w] = d; return `<path d="M${f1(a[0])},${f1(a[1])} L${f1(b[0])},${f1(b[1])}" stroke="${fill}" stroke-width="${f1(w)}" stroke-linecap="round" fill="none"/>`; }
  if (k === 'path') return `<path d="${d}" fill="${fill}"/>`;
  if (k === 'ell') return `<ellipse cx="${f1(d[0])}" cy="${f1(d[1])}" rx="${f1(d[2])}" ry="${f1(d[3])}" fill="${fill}"/>`;
  if (k === 'circ') return `<circle cx="${f1(d[0])}" cy="${f1(d[1])}" r="${f1(d[2])}" fill="${fill}"/>`;
  if (k === 'rect') return `<rect x="${f1(d[0])}" y="${f1(d[1])}" width="${f1(d[2])}" height="${f1(d[3])}" rx="${f1(Math.min(d[2], d[3]) * .3)}" fill="${fill}"/>`;
  return '';
}
let avN = 0;
/* o: {g, skin, hair, hs, lvl, mA, mT, mS, mL, mood}; w: širina u px */
function avSvg(o, w, cls) {
  const f = avFig(o), O = f.out, id = 'av' + (++avN);
  const C = {skin: f.skinC, hair: f.hairC, top: O.top_c, bot: O.bot_c, shoe: O.shoe, sole: O.sole, belt: O.belt || '#000000', buckle: O.belt === AV_GOLD ? AV_GOLD : '#c9c3bb', wrist: O.wrist || '#000000', glove: O.glove || f.skinC, band: O.band || '#000000', hatR: '#d62f3a', hatW: '#f4f1ec', scarf: '#c8303a'};
  if (f.cold) { const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join(''); C.skin = mix(f.skinC, '#9fc9ec', Math.min(.7, f.cold * .7)); }
  const defs = [`<filter id="${id}o" filterUnits="userSpaceOnUse" x="-20" y="-20" width="240" height="360"><feMorphology in="SourceAlpha" operator="dilate" radius="1.7" result="d"/><feFlood flood-color="${AV_INK}"/><feComposite in2="d" operator="in" result="o"/><feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`];
  const out = []; const head0 = `<g transform="translate(${f1(f.hx)} 0) rotate(${f1(f.tilt + f.ht)} 100 ${f1(f.yn)})">`; let inB = false;
  avLayers(f).forEach(([nm, sh], li) => {
    const fix = nm === 'noga' || nm === 'tajice' || nm === 'tenisica';
    if (!fix && !inB) { out.push(`<g transform="translate(${f1(f.shx)} ${f1(f.dy)})">`); inB = true; } else if (fix && inB) { out.push('</g>'); inB = false; }
    if (nm === 'GLAVA') { out.push(head0); return; } if (nm === 'KRAJ') { out.push('</g>'); return; } if (nm === 'FACE') { out.push(avFace(f)); return; }
    const inner = sh.map(([k, d, r]) => avShape(k, d, C[r]));
    if (nm === 'ruka' || nm === 'noga') sh.forEach(([k, d, r]) => { if (k !== 'seg') return; const [a, b, w] = d, ox = w * .33; inner.push(`<path d="M${f1(a[0] + ox)},${f1(a[1] + 1)} L${f1(b[0] + ox)},${f1(b[1])}" stroke="${avDk(C[r], .82)}" stroke-width="${f1(w * .34)}" stroke-linecap="round"/>`); });
    else if (['trup', 'majica', 'hlace', 'glava', 'kosa', 'kosa_iza', 'tajice'].includes(nm)) {
      const cnt = {}; sh.forEach(x => cnt[x[2]] = (cnt[x[2]] || 0) + 1); const main = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      defs.push(`<clipPath id="${id}c${li}">${sh.filter(x => x[0] !== 'seg').map(([k, d]) => avShape(k, d, '#000')).join('')}</clipPath>`);
      const x0 = 100 + (nm === 'glava' || nm === 'kosa' ? f.hw * .3 : nm === 'trup' || nm === 'majica' ? f.sw * .28 : 4);
      inner.push(`<g clip-path="url(#${id}c${li})"><rect x="${f1(x0)}" y="0" width="200" height="320" fill="${avDk(C[main], nm === 'kosa' ? .78 : .8)}" opacity=".85"/></g>`);
    }
    if (f.xm && (nm === 'kosa' || nm === 'kosa_iza')) { const by = f.cy - f.hh * .36; const bb = by - 4 + f.hh * .13; defs.push(`<clipPath id="${id}hx${li}"><rect x="${f1(100 - f.hw * 1.05)}" y="${f1(by - 1)}" width="${f1(f.hw * 2.1)}" height="400"/><rect x="-60" y="${f1(bb)}" width="320" height="400"/></clipPath>`); out.push(`<g clip-path="url(#${id}hx${li})"><g filter="url(#${id}o)">${inner.join('')}</g></g>`); } else
    out.push(`<g filter="url(#${id}o)">${inner.join('')}</g>`);
    if (nm === 'trup' && f.mT > .2) { const y = f.ysh + f.B * .02, c = avDk(f.skinC, .62); out.push(`<path d="M${f1(100 - f.nw - 2)},${f1(y)} Q${f1(100 - f.sw * .6)},${f1(y - 1)} ${f1(100 - f.sw + 4)},${f1(y + 4)} M${f1(100 + f.nw + 2)},${f1(y)} Q${f1(100 + f.sw * .6)},${f1(y - 1)} ${f1(100 + f.sw - 4)},${f1(y + 4)}" fill="none" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>`); }
  });
  out.push(avExtras(f)); out.push(avProps(f, id + 'o')); if (inB) out.push('</g>');
  if (f.props.includes('bar')) out.push(avBar(id + 'o'));
  out.push(avXmasProps(f));
  const aura = O.aura ? `<radialGradient id="${id}a" cx=".5" cy=".45" r=".5"><stop offset="0" stop-color="${AV_GOLD}" stop-opacity=".55"/><stop offset=".6" stop-color="${AV_GOLD}" stop-opacity=".18"/><stop offset="1" stop-color="${AV_GOLD}" stop-opacity="0"/></radialGradient>` : '';
  return `<svg class="avs ${cls || ''}" viewBox="0 30 200 284" width="${w}" height="${Math.round(w * 1.42)}" role="img" aria-label="Avatar: ${esc(AV_MOODL[o.mood] || 'odmoran')}, razina ${o.lvl || 1}"><defs>${defs.join('')}${aura}</defs>${O.aura ? `<ellipse cx="100" cy="170" rx="98" ry="150" fill="url(#${id}a)"/>` : ''}<ellipse cx="100" cy="303" rx="${f1(52 + f.mm * 14)}" ry="6" fill="#000" opacity=".13"/>${out.join('')}</svg>`;
}
function avXmasProps(f) {
  const P = f.props, o = [];
  if (P.includes('breath')) { const y = f.cy + f.hh * .32 + f.dy; [0, 1, 2].forEach(i => o.push(`<circle cx="${f1(112 + i * 9 + Math.random() * 3)}" cy="${f1(y - i * 7)}" r="${f1(4 + i * 2)}" fill="#ffffff" opacity="${f1(.75 - i * .2)}"/>`)); }
  if (P.includes('ice') || P.includes('iceCrack')) { o.push(`<rect x="22" y="44" width="156" height="262" rx="10" fill="#bfe3ff" opacity=".55" stroke="#8cc8f0" stroke-width="3"/><path d="M34,60 L60,60 M34,72 L48,72 M150,280 L166,280" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".9"/>`);
    if (P.includes('iceCrack')) o.push(`<path d="M100,44 L92,96 L112,130 L96,182 L116,230 L104,306 M22,150 L64,160 L82,140 M178,120 L140,136 L128,118" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linejoin="round"/>`); }
  if (P.includes('shards')) [[30, 250, 18, 20], [150, 262, 22, 16], [70, 285, 16, 12], [124, 288, 20, 12], [178, 230, 12, 18]].forEach(([x, y, w, h]) => o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#bfe3ff" opacity=".8" stroke="#8cc8f0" stroke-width="2" transform="rotate(${(x * 7) % 40 - 20} ${x} ${y})"/>`));
  if (P.includes('ball')) { const t = f.bt, x = 205 - t * 95, y = 60 + t * (f.cy - 80) - Math.sin(t * Math.PI) * 30; o.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="9" fill="#ffffff" stroke="${AV_INK}" stroke-width="1.8"/>`); }
  if (P.includes('splat')) { const y = f.cy - f.hh * .42; o.push(`<path d="M${f1(84)},${f1(y)} q6,-14 16,-4 q8,-12 18,0 q10,-2 6,10 q-20,8 -40,-6 Z" fill="#ffffff" stroke="${AV_INK}" stroke-width="1.6"/><circle cx="78" cy="${f1(y + 12)}" r="3" fill="#ffffff"/><circle cx="126" cy="${f1(y + 16)}" r="2.5" fill="#ffffff"/>`); }
  if (P.includes('bubble')) o.push(`<g><rect x="0" y="32" width="164" height="38" rx="14" fill="#ffffff" stroke="${AV_INK}" stroke-width="2.2"/><path d="M70,69 L82,82 L86,69" fill="#ffffff" stroke="${AV_INK}" stroke-width="2.2" stroke-linejoin="round"/><text x="82" y="58" text-anchor="middle" font-size="19" font-weight="800" fill="#d62f3a" font-family="Nunito, system-ui, sans-serif">Sretan Božić!</text></g>`);
  if (P.includes('ny')) o.push(`<g><rect x="0" y="32" width="180" height="38" rx="14" fill="#ffffff" stroke="${AV_INK}" stroke-width="2.2"/><text x="90" y="58" text-anchor="middle" font-size="17" font-weight="800" fill="#b8860b" font-family="Nunito, system-ui, sans-serif">Sretna Nova godina!</text></g>`);
  if (P.includes('fw')) { const t = f.ft; [[40, 80, '#f5c542', 0], [160, 70, '#e0483e', .3], [100, 50, '#3d6fe0', .55]].forEach(([x, y, c, d]) => { const k = Math.max(0, Math.min(1, (t - d) / .45)); if (!k || k >= 1) return; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = 6 + k * 26; o.push(`<circle cx="${f1(x + Math.cos(a) * r)}" cy="${f1(y + Math.sin(a) * r)}" r="${f1(2.6 * (1 - k * .6))}" fill="${c}" opacity="${f1(1 - k * .7)}"/>`); } }); }
  return o.join('');
}
const AV_MOODL = {odmoran: 'odmoran', umoran: 'umoran', pospan: 'pospan', slavi: 'slavi'};
/* stanje lika iz treninga: razina, mišići po skupinama, raspoloženje */
function avRec(ws) {
  const now = Date.now(), r = {}; Object.keys(MUS).forEach(m => r[m] = 100);
  ws.filter(w => now - (w.end || w.start) < 8 * 864e5).forEach(w => { const f = fracSets([w]); const hrs = (now - (w.end || w.start)) / 36e5; for (const m in f) if (f[m] > 0) { const T = Math.min(96, 24 + 6 * f[m]); r[m] = Math.min(r[m], Math.round(hrs / T * 100)); } });
  return r;
}
function avState(ws, src) {
  const xp = xpTotals(ws); const lvl = lvlFrom(Object.values(xp).reduce((a, b) => a + b, 0) / 5);
  const g = n => { const ks = (GROUPS.find(x => x[0] === n) || [0, []])[1]; return ks.length ? avM(lvlFrom(ks.reduce((a, k) => a + (xp[k] || 0), 0) / ks.length, 1)) : 0; };
  const st = Object.assign({}, avLook(src), {lvl, mT: (g('Prsa') + g('Leđa')) / 2, mS: g('Ramena'), mA: g('Ruke'), mL: g('Noge')});
  const real = ws.filter(w => !w.challenge).sort((a, b) => (b.end || b.start) - (a.end || a.start)); const last = real[0]; const now = Date.now();
  st.days = last ? Math.floor((new Date(dstr(new Date())) - new Date(last.date || dstr(new Date(last.start)))) / 864e5) : null;
  st.pr = null; if (last && now - (last.end || last.start) < 864e5) (last.entries || []).forEach(e => (e.sets || []).forEach(s => { if (s.pr && working(s) && !st.pr) st.pr = {ex: e.ex, w: s.w, r: s.r}; }));
  const rec = avRec(ws); const lowM = Object.keys(rec).filter(m => rec[m] < 45).sort((a, b) => rec[a] - rec[b]);
  st.low = lowM[0] || null; st.mood = st.pr ? 'slavi' : (st.days != null && st.days >= 5) ? 'pospan' : st.low ? 'umoran' : 'odmoran';
  return st;
}
/* poruke: provjerene zanimljivosti + poruke iz tvojih podataka */
const AV_FACTS = [
  'Gluteus maximus je najveći mišić u tijelu.', 'Mišići ne rastu dok dižeš, nego dok se oporavljaš. Trening daje signal, a hrana i san grade.',
  'Za rast mišića većini ljudi treba otprilike 10–20 serija tjedno po mišiću.', 'Svaki mišić je dobro trenirati barem dvaput tjedno.',
  'Mišići rastu i s lakšim i s težim kilama, ako seriju odradiš blizu otkaza.', 'Za čistu snagu najbolje rade teže serije od 1 do 6 ponavljanja.',
  'Većini ljudi koji treniraju dovoljno je 1,4–2 g proteina po kilogramu tjelesne težine dnevno.', 'Kad spavaš premalo, teže se oporavljaš i sporije napreduješ.',
  'Srce je mišić koji kuca oko sto tisuća puta dnevno.', 'U tijelu imaš više od 600 mišića.', 'Najmanji mišić u tijelu je stapedius u srednjem uhu.',
  'Biceps ima dvije glave, a triceps tri. Zato triceps čini veći dio nadlaktice.', 'Kvadriceps ima četiri glave, otud mu i ime.',
  'Upala mišića je obično najjača dan do tri nakon treninga.', 'Upala mišića nije mjerilo dobrog treninga. Napredak se vidi u kilama i ponavljanjima.',
  'Nekoliko lakših serija za zagrijavanje pripremi mišiće i zglobove za radne serije.', 'Listovi imaju dva glavna mišića. Soleus jače radi kad su koljena savijena, zato postoji podizanje u sjedu.',
  'Mišićna memorija postoji: nakon pauze se brže vratiš nego što si prvi put napredovao.', 'Odmor od 2–3 minute između teških serija pomaže da dizanje ostane jako.',
  'Već 2 % manje vode u tijelu može smanjiti izvedbu. Pij vodu i na treningu.', 'Kreatin je jedan od najistraženijih dodataka. Pomaže kod kratkih, jakih napora.',
  'Umjereni kardio uz trening snage ne sprječava rast mišića.', 'WHO preporučuje 150–300 minuta umjerene aktivnosti tjedno i trening snage barem dva dana.',
  'Da bi mišić napredovao, s vremenom treba malo više kila, ponavljanja ili serija.', 'Lakši tjedan svakih nekoliko tjedana pomaže tijelu da se oporavi.',
  'Latissimus je najširi mišić leđa i jedan od najvećih u gornjem dijelu tijela.', 'Vježbe za trbuh ne tope masnoću s trbuha. Tijelo troši masnoću iz cijelog tijela.',
  'Mišić troši više energije u mirovanju nego masno tkivo.', 'Puni opseg pokreta obično daje bolji rast od kratkih, polovičnih ponavljanja.',
  'Spuštanje kile pod kontrolom dobro radi mišić i čuva zglobove.', 'Skeletni mišići čine otprilike 30–40 % tjelesne mase odrasle osobe.',
  'Jači stisak šake povezan je s boljim zdravljem u starijoj dobi.', 'Čučanj radi kvadriceps, gluteus i aduktore, a trup ga drži stabilnim.',
  'Mrtvo dizanje radi cijeli stražnji lanac: stražnju ložu, gluteus i leđa.', 'Rame ima tri dijela: prednji, bočni i stražnji. Bočni daje širinu.',
  'Kod teških serija udahni i zategni trbuh prije pokreta. Tako je trup stabilniji.', 'Kofein prije treninga može malo povećati snagu i izdržljivost.',
  'Početnicima snaga isprva raste ponajviše zato što živci bolje upravljaju mišićima, a tek onda zbog rasta mišića.', 'Napredak je najbrži na početku pa usporava. To je normalno.',
  'Redovitost je važnija od savršenog plana.', 'Mišić može samo vući, nikad gurati. Zato rade u parovima, kao biceps i triceps.',
  'Većini odraslih treba 7–9 sati sna.', 'Lagana šetnja dan nakon treninga može ublažiti ukočenost.', 'Istezanje prije treninga ne sprječava upalu mišića.',
  'Dugo statičko istezanje odmah prije teških serija može malo smanjiti snagu.', 'Stražnja loža ima tri mišića i radi i u kuku i u koljenu.'
];
const AV_TEASE = {
  blago: [[2, ['Dva dana pauze? Taman da mišići narastu. Samo da ne postane hobi.', 'Odmor je dio treninga. Ali ja sam već odmoran, a ti?']],
    [4, ['{n} dana ništa? Bučice su pitale za tebe.', '{n} dana bez treninga. Ja sam već počeo zijevati.']],
    [7, ['Tjedan dana bez teretane? Šipka je tužna.', 'Već {n} dana… Može makar kratko danas? „Imam 30 min” je tu.']]],
  jace: [[2, ['Dva dana kauča. Mišići su poslali upit gdje si.', 'Odmor je odmor, ali ovo već miriši na lijenost.']],
    [4, ['{n} dana! Mišići su se počeli pakirati za godišnji.', '{n} dana bez treninga. Ja se smanjujem dok ti spavaš.']],
    [7, ['{n} dana. Teretana te prijavila kao nestalu osobu.', 'Ako ni danas ne kreneš, selim se kod nekog drugog u timu.']]]
};
function avMsgs(st, all) {
  const p = prof() || {}, tone = (p.av && p.av.tone) || 'blago', M = [];
  if (S.avSeed == null) { S.avSeed = (ls.get('tl_av_n', 0) || 0) + 1; ls.set('tl_av_n', S.avSeed); }
  const pick = a => a[S.avSeed % a.length];
  if (!p.av) M.push(['Bok!', 'Ja sam tvoj Spotter i rastem s tvojim treninzima. Dodirni me!']);
  if (onVac(new Date())) M.push(['Odmor', 'Uživaj u odmoru! Niz te čeka, a ja čuvam mišiće.']);
  if (st.pr) M.push(['Pohvala', pick(['Novi rekord: ' + exName(st.pr.ex) + ' ' + prTxt(st.pr.ex, st.pr.w, st.pr.r, S.pid) + '! Tko je to trenirao?', 'Rekord na vježbi ' + exName(st.pr.ex) + '! Danas si jači nego jučer.'])]);
  const ws = myW(), today = dstr(new Date()), doneT = ws.some(w => !w.challenge && (w.date || dstr(new Date(w.start))) === today);
  if (doneT && !st.pr) M.push(['Bravo', pick(['Trening odrađen. Sad hrana i san, a ja čuvam mišiće.', 'Odrađeno! Svaki ovakav dan se zbraja.'])]);
  if (!onVac(new Date()) && st.days != null && st.days >= 2) {
    if (tone === 'off') M.push(['Podsjetnik', 'Već ' + st.days + ' dana bez treninga. Kad budeš spreman, tu sam.']);
    else { const lv = AV_TEASE[tone === 'jace' ? 'jace' : 'blago'].filter(x => st.days >= x[0]).pop(), tm = ['Zezancija', pick(lv[1]).replace('{n}', st.days)]; if (st.days >= 4) M.push(tm); else S.avSoftT = tm; }
  }
  const TIPS = avTips(); const dw = new Date().getDay(); if (TIPS.week && (dw === 1 || dw === 2)) M.push(['Savjet', TIPS.week]);
  if (AV_XM()) { const n = new Date(), md = (n.getMonth() + 1) * 100 + n.getDate();
    const DAY = {1224: 'Sretan Badnjak! Bakalar ima dosta proteina, samo kažem.', 1225: 'Sretan Božić! Danas je trening jesti s guštom. Sutra se vidimo.', 1226: 'Sretan Štefanje! Ako stigneš, kratka šetnja nakon ručka radi čuda.', 1231: 'Zadnji dan godine! Pogledaj sliku mjeseca u Povijesti, ponosan sam na tebe.', 101: 'Sretna Nova godina! Prvi trening u godini nosi skrivenu značku.'};
    if (DAY[md]) M.push(['Blagdani', DAY[md]]); }
  const PR = avPraise(); if (PR.length) { M.push(['Bravo', PR[S.avSeed % PR.length]]); }
  const H = M.length; /* do ovdje važne poruke, dalje se izmjenjuju po otvaranju */
  TIPS.all.forEach(t => { M.push(['Savjet', t]); M.push(['Savjet', t]); }); PR.forEach(t => M.push(['Bravo', t])); if (S.avSoftT) { M.push(S.avSoftT); M.push(S.avSoftT); S.avSoftT = null; }
  if (st.low && !doneT) M.push(['Oporavak', (MUS[st.low] || 'Mišić') + ' se još oporavlja. Ako danas treniraš, uzmi nešto drugo ili lakše.']);
  const TP = !doneT && !S.active ? todayPick() : null;
  if (TP && TP.r && TP.k === 'Danas na redu' || TP && TP.r && TP.k === 'Na redu' && (st.days == null || st.days >= 1)) {
    const legs = (TP.r.items || []).filter(i => EX[i.ex] && EX[i.ex].p.some(m => C_LEGS.includes(m))).length > (TP.r.items || []).length / 2;
    M.push(['Prije treninga', legs ? 'Danas su noge na redu. Znam da ih voliš.' : 'Danas je na redu ' + TP.r.name + '. Ja sam spreman, a ti?']);
  }
  const GH = gymHist(); if (GH.streak >= 3) M.push(['Niz', GH.streak + ' tjedana zaredom! Ovako izgleda redovitost.']);
  if (AV_XM()) ['Sarma neće sama sebe potrošiti. Vidimo se u teretani?', 'Između kolača ubaci barem jedan trening. Mišići ti neće zamjeriti.', 'Hladno je vani, a u teretani se brzo zagriješ. Idemo?', 'Ideš na put za blagdane? Uključi Godišnji odmor i niz ti ostaje.', 'Ove godine si odradio ' + myW().filter(w => !w.challenge && new Date(w.start).getFullYear() === new Date().getFullYear()).length + ' treninga. Bravo!'].forEach(t => M.push(['Blagdani', t]));
  const k0 = (S.avSeed * 7) % AV_FACTS.length;
  for (let i = 0; i < 3; i++) M.push(['Zanimljivost', AV_FACTS[(k0 + i * 11) % AV_FACTS.length]]);
  if (all) return M;
  if (H) return M.slice(0, H);
  const AT = avAppTip(ws.length); if (AT) return [['Jesi li znao', AT[1], AT]];
  const soft = M.slice(H); return [soft[S.avSeed % soft.length]];
}
/* savjeti o aplikaciji preko avatara: prvo ono što korisnik još nije koristio (lokalni brojač tl_usage) */
const AV_APP = [
  ['home_edit', 'Jesi li znao da možeš pridržati bilo koju karticu na početnoj i složiti početnu po svom?', 'Pokaži mi', () => { S.homeEdit = true; render(); window.scrollTo(0, 0); }],
  ['busy', 'Sprava zauzeta? U treningu dodirni „Zauzeto” uz vježbu i dam ti zamjenu za isti mišić.'],
  ['quick30', 'Imaš samo pola sata? Uz trening stisni „Imam 30 min” i skratim ga na najvažnije.'],
  ['scan', 'Hranu ne moraš tipkati: skeniraj barkod i sve se upiše samo.', 'Skeniraj', async () => { if (!Food.ok) { try { await Food.load(); } catch (e) { return; } } foodScan(dstr(new Date()), mealNow()); }, () => Food.on()],
  ['set_del', 'Serija viška? U treningu dvaput dodirni oznaku serije i možeš je obrisati.'],
  ['gym', 'U Moj gym upiši bučice i pločice svoje teretane, pa ti predlažem samo kile koje stvarno postoje.', 'Otvori Moj gym', () => gymsModal()],
  ['invite', 'Treniraj u društvu: pozovi prijatelja u Spotter, ulazi odmah bez čekanja.', 'Pozovi', () => inviteModal()],
  ['team', 'Napravi tim s prijateljima i natječite se u bodovima svaki tjedan.', 'Otvori Tim', () => teamModal()],
  ['vacation', 'Ideš na godišnji? Uključi Godišnji odmor i niz ti se neće prekinuti.', 'Godišnji odmor', () => vacationModal()],
  ['equip', 'Ne znaš kako se namješta neka sprava? U Spravama i vježbama piše sve, i česte greške.', 'Otvori', () => equipModal()],
  ['share_plan', 'Plan ili trening možeš poslati prijatelju poveznicom: ⋯ u treningu › Podijeli. Dobije svoju kopiju.'],
  ['backfill', 'Zaboravio upisati trening? Preko + › Upiši odrađeni trening dodaš ga naknadno.', 'Upiši', () => backfillModal()],
  ['catalog', 'Želiš probati nešto novo? U + › Gotovi planovi ima planova za svaki cilj i broj dana.', 'Gotovi planovi', () => catalogModal()],
  ['cardio', 'Kardio se isto broji: trčanje, bicikl ili veslanje upišeš preko +.', 'Upiši kardio', () => cardioModal()],
  ['wod', 'Voliš cross? U + je WOD s odbrojavanjem: AMRAP, EMOM, For Time.', 'Otvori WOD', () => wodModal()],
  ['push_on', 'Uključi obavijesti i podsjetit ću te na trening sat prije tvog uobičajenog vremena.', 'Obavijesti', () => notifModal(), () => !Push.on()],
  ['plan_settings', 'U postavkama plana (⚙) možeš uključiti drop tjedan ili lakši tjedan kad ti treba odmor.'],
  ['img_workout', 'Nakon treninga možeš napraviti sliku s brojkama treninga i podijeliti je.'],
  ['challenge_settings', 'Dnevni izazov je kratki trening kod kuće za dane bez teretane, 5 do 15 minuta.', 'Postavke izazova', () => chSettingsModal(), () => !(prof() || {}).chOn],
  ['partner', 'Treniraš s nekim? Poveži partnera pa jedan mobitel upisuje trening za oboje.', 'Partner', () => partnerModal(), () => !Cloud.partner],
  ['rpe', 'Nakon serije je ocijeni: Lako, Taman ili Teško. Prema tome ti sljedeći put predložim kile.'],
  ['food', 'Uz prehranu vidiš koliko si unio, a koliko potrošio treningom. Graf je u kartici Prehrana.', 'Prehrana', () => setTab('food'), () => Food.on()]
];
function avAppTip(nW) {
  const p = prof() || {}; if (p.av && p.av.appTips === false) return null;
  if (S.avApp !== undefined) return S.avApp;
  const seed = S.avSeed || 0, every = nW < 8 ? 2 : 4; S.avApp = null; if (seed % every) return null;
  const used = Object.assign({}, ls.get('tl_used', {}) || {}), seen = ls.get('tl_avapp', []) || [], W = myW();
  if ((p.gyms || []).length) used.gym = 1; if (Team.st && Team.st.team) used.team = 1; if (W.some(w => w.cardio)) used.cardio = 1; if (W.some(w => w.wod)) used.wod = 1; if (W.some(w => (w.entries || []).some(e => (e.sets || []).some(x => x.rpe)))) used.rpe = 1;
  const ok = t => !(t[4] && !t[4]()) && !(used[t[0]] > 0);
  let c = AV_APP.filter(t => ok(t) && !seen.includes(t[0])); if (!c.length) { const all = AV_APP.filter(ok); if (!all.length) return null; ls.set('tl_avapp', []); c = all; }
  const t = c[0]; ls.set('tl_avapp', [...(c.length === AV_APP.filter(ok).length ? [] : seen), t[0]]); S.avApp = t; return t;
}
/* pohvale za napredak i uspjehe (avatar) */
function avPraise() {
  const out = [], ws = myW().filter(w => !w.test && !w.challenge), now = new Date(), wk = weekStart(now).getTime(), pw = wk - 7 * 864e5, el = Date.now() - wk;
  const vol = a => a.reduce((x, w) => x + (w.entries || []).reduce((y, e) => y + e.sets.filter(working).reduce((z, s) => z + setKg(e.ex, s, w.start, w.profile) * (s.r || 0), 0), 0), 0);
  const cur = ws.filter(w => w.start >= wk), last = ws.filter(w => w.start >= pw && w.start < wk), lastSame = last.filter(w => w.start < pw + el);
  if (cur.length >= 2 && cur.length > last.length && last.length) out.push('Bravo! Ovaj tjedan već ' + cur.length + ' treninga, više nego cijeli prošli tjedan.');
  else if (cur.length >= 2 && cur.length > lastSame.length) out.push('Ovaj tjedan si vrijedniji nego prošli: ' + cur.length + ' treninga do sada. Samo tako!');
  const vc = vol(cur), vl = vol(last); if (vc > 0 && vl > 0 && vc > vl) out.push('Ovaj tjedan si već dignuo više nego cijeli prošli tjedan (' + skR(vc) + '). Zvijer!');
  const prs = cur.reduce((x, w) => x + (w.entries || []).reduce((y, e) => y + e.sets.filter(s => s.pr).length, 0), 0); if (prs >= 2) out.push(prs + ' rekorda ovaj tjedan! Netko je jači nego ikad.');
  try { const a = new Date(Date.now() - 30 * 864e5), st = periodStats(a, new Date(Date.now() + 864e5)); if (st.gains.length && st.gains[0][1] >= 5) out.push(exName(st.gains[0][0]) + ': +' + Math.round(st.gains[0][1]) + ' % u zadnjih mjesec dana. Vidi se rad!'); } catch (e) { ErrLog.soft(e, 'avPraise'); }
  try { if (Team.data && Team.st && Team.st.team && Cloud.user) { const nm = Team.st.team.name || 'timu';
    const P1 = tmBoard('w', -1); if (P1[0] && P1[0].pts && P1[0].m.uid === Cloud.user.id && (!P1[1] || P1[0].pts > P1[1].pts)) out.push('Prošli tjedan si bio prvi u timu „' + nm + '”! 🥇 Svaka čast.');
    const P0 = tmBoard('w', 0); if (P0[0] && P0[0].pts && P0[0].m.uid === Cloud.user.id && P0[1] && P0[0].pts > P0[1].pts) { const dw = new Date().getDay(); out.push(dw === 0 ? 'Tjedan je pri kraju, a ti si prvi u timu „' + nm + '”! 🥇 Pobjednik se proglašava sutra ujutro.' : dw === 6 ? 'Vodiš u timu „' + nm + '”. Još samo vikend do pobjede!' : 'Trenutno vodiš u timu „' + nm + '”. Drži ritam do kraja tjedna!'); } if (P0[0] && P0[0].pts && P0[0].m.uid === Cloud.user.id && P0[1] && P0[0].pts > P0[1].pts) out.push('Trenutno vodiš u timu „' + nm + '”. Drži ritam do nedjelje!'); } } catch (e) { ErrLog.soft(e, 'avPraise'); }
  return out;
}
/* dodir avatara: sljedeća poruka (mješavina poruka i savjeta o aplikaciji), avatar se više ne povećava */
function avTipPool() {
  const p = prof() || {}; if (p.av && p.av.appTips === false) return [];
  const used = Object.assign({}, ls.get('tl_used', {}) || {}), seen = ls.get('tl_avapp', []) || [];
  const ok = AV_APP.filter(t => !(t[4] && !t[4]()) && !(used[t[0]] > 0));
  return ok.filter(t => !seen.includes(t[0])).concat(ok.filter(t => seen.includes(t[0]))).slice(0, 6);
}
function avEndMsg() {
  const d = new Date(), md = (d.getMonth() + 1) * 100 + d.getDate(), x = (S.avSeed || 0);
  if (md >= 1224 && md <= 1226) return ['Kraj', 'Sretan Božić! 🎄 Ja idem na sarmu, vidimo se sutra.'];
  if (md === 1231 || md === 101) return ['Kraj', 'Sretna nova godina! 🎆 Ovo je bilo sve od mene za danas.'];
  const L = ['Stani malo, moram smisliti nešto novo. Dođi sutra!', 'To je sve što znam za danas. Idem po proteinski shake.', 'Ostao sam bez riječi. Bolje da treniramo!', 'Dosta priče, sad su na redu kile.'];
  if (AV_XM()) L.push('Sretni blagdani! ❄ Za danas sam rekao sve.');
  return ['Kraj', L[x % L.length]];
}
function avNextPool(cur) {
  const st = S.avSt, M = avMsgs(st, true), T = avTipPool().filter(t => !(cur && cur[2] && cur[2][0] === t[0])).map(t => ['Jesi li znao', t[1], t]), out = [], had = new Set([cur && cur[1]]);
  const add = m => { if (m && !had.has(m[1])) { had.add(m[1]); out.push(m); } };
  for (let i = 0; i < Math.max(M.length, T.length); i++) { add(T[i]); add(M[i]); }
  return out;
}
/* savjeti iz statistike prošlog tjedna (avatar govori kao partner u treningu) */
function avTips() {
  const ws = myW().filter(w => !w.test && !w.challenge), now = new Date(), wk = weekStart(now).getTime(), pw = wk - 7 * 864e5, ppw = pw - 7 * 864e5;
  const last = ws.filter(w => w.start >= pw && w.start < wk), prev = ws.filter(w => w.start >= ppw && w.start < pw), out = [];
  let week = null;
  if (last.length >= 2) {
    const f = fracSets(last), G = [['noge', ['quads', 'hamstrings', 'glutes', 'calves']], ['prsa', ['chest']], ['leđa', ['lats', 'midBack']], ['ramena', ['frontDelt', 'sideDelt', 'rearDelt']], ['ruke', ['biceps', 'triceps']], ['trbuh', ['abs']]];
    const R = G.map(([n, ks]) => [n, ks.reduce((a, k) => a + Math.min(1, (f[k] || 0) / (BODY_TGT[k] || 10)), 0) / ks.length, ks.reduce((a, k) => a + (f[k] || 0), 0) / ks.length]);
    const avg = R.reduce((a, r) => a + r[1], 0) / R.length, low = R.slice().sort((a, b) => a[1] - b[1])[0];
    if (low[1] < .5 && avg >= .55) week = 'Prošli tjedan smo malo zanemarili ' + low[0] + ': oko ' + Math.round(low[2]) + (Math.round(low[2]) === 1 ? ' serija' : ' serija') + ' po mišiću, a preporuka je 10 i više. Ovaj tjedan ih ubacimo više?';
    const push = (f.chest || 0) + (f.frontDelt || 0) + (f.triceps || 0), pull = (f.lats || 0) + (f.midBack || 0) + (f.rearDelt || 0) + (f.biceps || 0);
    if (push >= 10 && push >= pull * 1.6) out.push('Prošli tjedan je bilo puno guranja, a malo vuče. Dodajmo leđa da ramena ostanu zdrava.');
    const vol = L => L.reduce((a, w) => a + (w.entries || []).reduce((b, e) => b + (e.sets || []).filter(working).reduce((c, x) => c + setKg(e.ex, x, w.start, w.profile) * (x.r || 0), 0), 0), 0);
    const v1 = vol(last), v0 = vol(prev);
    if (v0 > 0 && v1 > 0) { const d = Math.round((v1 - v0) / v0 * 100); if (d >= 10) out.push('Prošli tjedan smo dignuli ' + d + ' % više nego tjedan prije. Tako se napreduje!'); else if (d <= -25 && !last.some(w => w.deload) && !vacWeek(pw)) out.push('Prošli tjedan je bio ' + (-d) + ' % lakši od prethodnog. Ako nije bio namjerni odmor, ovaj tjedan ga vratimo.'); }
  }
  if (week) out.push(week);
  const goal = weekGoal(wk, S.pid), done = ws.filter(w => w.start >= wk).length, dw = (now.getDay() + 6) % 7, left = 7 - dw;
  if (dw >= 3 && done < goal && goal - done <= left) out.push('Do tjednog cilja fali još ' + (goal - done) + (goal - done === 1 ? ' trening' : ' treninga') + '. Stignemo do nedjelje!');
  const cg = (prof() || {}).cardioGoal; if (cg) { const cm = myW().filter(w => w.start >= pw && w.start < wk).reduce((a, w) => a + (w.entries || []).reduce((b, e) => b + (e.cardio ? num(e.cardio.min) || 0 : 0), 0), 0); if (cm < cg * .5) out.push('Prošli tjedan ' + Math.round(cm) + ' od ' + cg + ' minuta kardija. Jedna šetnja ili bicikl i već je bolje.'); }
  return {week, all: out};
}
function avCard() {
  const p = prof(); if (!p || (p.av && p.av.hide)) return '';
  const st = avState(myW(), p); const big = !!(p.av && p.av.big); S.avSt = st; S.avW = S.avQuiet ? 120 : big ? 104 : 68;
  const snow = AV_XM() ? '<div class="avsnow" aria-hidden="true">' + Array.from({length: 14}, (_, i) => `<i style="left:${(i * 37 + 7) % 100}%;animation-delay:-${(i * 1.7) % 9}s;animation-duration:${7 + (i % 5) * 1.3}s;font-size:${8 + (i % 4) * 3}px">❄</i>`).join('') + '</div>' : '';
  if (S.avQuiet) return `<div class="card avc avq" id="avcard">${snow}<button class="avb" id="avtap" aria-label="Avatar: dodirni">${avSvg(st, 120)}</button></div>`;
  const M = S.avIdx > Math.min(4, (S.avPool || []).length) ? [avEndMsg()] : S.avIdx && S.avPool && S.avPool.length ? [S.avPool[(S.avIdx - 1) % S.avPool.length]] : avMsgs(st); const [k, t, at] = M[0]; S.avAct = at && at[3] ? at : null; if (!S.avIdx) S.avCur = M[0];
  if (S.avIdx && at && at[0]) { const sn = ls.get('tl_avapp', []) || []; if (!sn.includes(at[0])) ls.set('tl_avapp', [...sn, at[0]]); }
  return `<div class="card avc${big ? '' : ' avs'}" id="avcard">${snow}<button class="avb" id="avtap" aria-label="Avatar: dodirni za novu poruku">${avSvg(st, big ? 104 : 68)}</button><div class="avm"><div class="avt">${esc(t)}</div>${S.avAct ? `<button class="btn sm" id="avgo" style="margin-top:8px">${esc(S.avAct[2])}</button>` : ''}${!p.av ? '<button class="btn sm" id="avedit" style="margin-top:8px">Uredi avatara</button>' : ''}</div></div>`;
}
function bindAv() {
  const tap = $('#avtap'); if (tap) { AvAnim.bind(tap, S.avSt, S.avW); tap.onclick = () => { if (!S.avQuiet) { if (!S.avPool) S.avPool = avNextPool(S.avCur); if (S.avIdx > Math.min(4, S.avPool.length)) { AvAnim.tap($('#avtap')); return; } { S.avIdx = (S.avIdx || 0) + 1; const c = $('#avcard'); if (c) { c.outerHTML = avCard(); bindAv(); const m = $('#avcard .avm'); if (m) m.classList.add('avfade'); } } } AvAnim.tap($('#avtap')); }; }
  const h = $('#avhide'); if (h) h.onclick = async () => { const p = prof(); p.av = Object.assign(avLook(p), p.av || {}, {hide: true, hidOnce: true}); await saveProf(p); toast('Avatar je sad samo na tvom profilu. Vratiš ga u Postavkama › Avatar.'); render(); };
  const e = $('#avedit'); if (e) e.onclick = () => avatarModal();
  const g = $('#avgo'); if (g && S.avAct) g.onclick = () => { const a = S.avAct; Usage.hit(a[0]); a[3](); };
}
function avatarModal(back) {
  const p = prof(); const a = Object.assign(avLook(p), {tone: 'blago'}, p.av || {}); const st = Object.assign(avState(myW(), {av: a}), {mood: 'odmoran'});
  const set = async ch => { if (ch.g && ch.g !== a.g && a.hs === (a.g === 'f' ? 'rep' : 'siljasta')) ch.hs = ch.g === 'f' ? 'rep' : 'siljasta'; p.av = Object.assign({}, a, ch); await saveProf(p); render(); avatarModal(back); };
  const seg = (k, opts) => `<div class="seg" style="margin:0 0 4px">${opts.map(([v, l]) => `<button data-av="${k}" data-v="${v}" class="${a[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const sw = (k, map) => `<div class="swa" style="grid-template-columns:repeat(5,minmax(0,1fr))">${Object.entries(map).map(([n, c]) => `<button data-av="${k}" data-v="${n}" class="${a[k] === n ? 'on' : ''}" aria-label="${n}"><i style="background:${c}"></i>${n}</button>`).join('')}</div>`;
  modal('Avatar', `<div style="display:flex;justify-content:center;margin:-6px 0 4px"><button class="avb" id="avpv" aria-label="Avatar: dodirni">${avSvg(st, 120)}</button></div>
  <p class="xs mut" style="text-align:center;margin:0 0 6px">Razina ${st.lvl} · ${lvlTier(st.lvl)}. Mišići i odjeća rastu s treninzima, a raspoloženje prati oporavak.</p>
  <div class="sec">Spol</div>${seg('g', [['m', 'Muški'], ['f', 'Ženski']])}
  <div class="sec">Boja kože</div>${sw('skin', AV_SKIN)}
  <div class="sec">Frizura</div>${seg('hs', AV_HS)}
  <div class="sec">Boja kose</div>${sw('hair', AV_HAIR)}
  <div class="sec">Zezancija kad ne treniraš</div>${seg('tone', [['blago', 'Blago'], ['jace', 'Jače'], ['off', 'Bez']])}
  <div class="mi" style="cursor:default;margin-top:8px"><span class="l">Blagdanski izgled<span class="exen">Kapa, šal, snijeg i zimske animacije od 1. 12. do 6. 1.</span></span><button class="tgl${a.xmas === false ? '' : ' on'}" id="avxm" aria-pressed="${a.xmas !== false}" aria-label="Blagdanski izgled"></button></div>
  <div class="mi" style="cursor:default;margin-top:8px"><span class="l">Savjeti o aplikaciji<span class="exen">„Jesi li znao…” za funkcije koje još nisi probao</span></span><button class="tgl${a.appTips === false ? '' : ' on'}" id="avtips" aria-pressed="${a.appTips !== false}" aria-label="Savjeti o aplikaciji"></button></div>
  <div class="mi" style="cursor:default;margin-top:8px"><span class="l">Prikaži na početnoj<span class="exen">Inače je avatar samo na tvom profilu</span></span><button class="tgl${a.hide ? '' : ' on'}" id="avshow" aria-pressed="${!a.hide}" aria-label="Prikaži na početnoj"></button></div>${a.hide ? '' : `<div class="mi" style="cursor:default"><span class="l">Veliki avatar<span class="exen">Inače je na početnoj manji, u jednom redu s porukom</span></span><button class="tgl${a.big ? ' on' : ''}" id="avbig" aria-pressed="${!!a.big}" aria-label="Veliki avatar"></button></div>`}
  <button class="btn w" id="av_back" style="margin-top:12px">${back === 'me' ? 'Natrag na profil' : 'Natrag na postavke'}</button>`, b => {
    b.querySelectorAll('[data-av]').forEach(x => x.onclick = () => set({[x.dataset.av]: x.dataset.v}));
    b.querySelector('#avshow').onclick = () => set({hide: !a.hide, hidOnce: true});
    { const bg = b.querySelector('#avbig'); if (bg) bg.onclick = () => set({big: !a.big}); }
    b.querySelector('#avxm').onclick = () => set({xmas: a.xmas === false});
    b.querySelector('#avtips').onclick = () => { S.avApp = undefined; set({appTips: a.appTips === false}); };
    b.querySelector('#avpv').onclick = () => avPop(b.querySelector('#avpv'), st, 120);
    b.querySelector('#av_back').onclick = () => back === 'me' ? myProfileModal() : settingsModal();
  });
}
/* animacije lika: ključne poze s glatkim prijelazima, ~15 sličica u sekundi; svaka traje 3–6 s */
const AV_RM = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
/* ---------- animacije: iskrice, konfeti, trake; Postavke › Izgled › Animacije (22. 12.) ---------- */
const animRed = () => AV_RM() || ((typeof prof === 'function' ? prof() : null) || {}).anim === 'red';
const vib = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
const getAcc = () => (getComputedStyle(document.documentElement).getPropertyValue('--acc') || '').trim() || '#ef6a4b';
const Fx = (() => {
  let cv = null, g = null, P = [], raf = 0; const R = (a, b) => a + Math.random() * (b - a);
  const fit = () => { if (!cv) { cv = document.createElement('canvas'); cv.id = 'fxc'; cv.setAttribute('aria-hidden', 'true'); g = cv.getContext('2d'); } if (!cv.isConnected) document.body.appendChild(cv); const d = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); } g.setTransform(d, 0, 0, d, 0, 0); };
  const tick = () => { const W = innerWidth, H = innerHeight; g.clearRect(0, 0, W, H); P = P.filter(p => p.life > 0 && p.y < H + 40);
    for (const p of P) { p.vy += p.gr; p.vx *= p.dr; p.vy *= p.dr; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life--;
      if (p.bounce && p.y > H - 6 && p.vy > 0) { p.y = H - 6; p.vy *= -.35; p.vx *= .7; p.vr *= .5; }
      g.save(); g.globalAlpha = Math.min(1, p.life / 25); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c;
      if (p.k === 's') { const z = p.s * (.6 + .4 * Math.sin(p.life * .4)); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? z * .35 : z; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); }
      else { g.scale(1, Math.cos(p.rot * 2.3)); g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); } g.restore(); }
    if (P.length) raf = requestAnimationFrame(tick); else { raf = 0; g.clearRect(0, 0, W, H); cv.remove(); } };
  const add = a => { if (animRed() || document.hidden) return; fit(); P.push(...a); if (P.length > 450) P.splice(0, P.length - 450); if (!raf) raf = requestAnimationFrame(tick); };
  const cols = () => [getAcc(), '#f2b134', '#33b864', '#4d8bff', '#ff5c8a', '#ffffff'];
  return {
    sparks(x, y, n, c) { c = c || cols(); add(Array.from({length: n}, () => { const a = R(0, 6.28), v = R(2, 7); return {k: 's', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gr: .06, dr: .95, s: R(3, 7), rot: 0, vr: R(-.2, .2), life: R(40, 70), c: c[Math.random() * c.length | 0]}; })); },
    at(el, n, c) { if (!el || !el.isConnected) return; const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; this.sparks(r.left + r.width / 2, r.top + r.height / 2, n, c); },
    confetti(n) { const W = innerWidth, c = cols(); add(Array.from({length: n}, (_, i) => { const L = i % 2 === 0; return {k: 'c', x: L ? -5 : W + 5, y: R(innerHeight * .15, innerHeight * .4), vx: (L ? 1 : -1) * R(3, 9), vy: -R(6, 13), gr: .22, dr: .985, s: R(7, 11), rot: R(0, 6), vr: R(-.3, .3), life: R(150, 230), c: c[Math.random() * c.length | 0], bounce: 1}; })); },
    clear() { P = []; }
  };
})();
const TROPHY = '<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/></svg>';
/* zlatna traka za rekord / rang: klizne odozgo, jedna za drugom */
const FxBan = {q: [], on: false,
  show(o) { this.q.push(o); if (!this.on) this.next(); },
  next() { const o = this.q.shift(); if (!o) { this.on = false; return; } this.on = true; const rm = animRed();
    const el = document.createElement('div'); el.className = 'fxban ' + (o.k || 'gold') + (rm ? ' rm' : ''); el.setAttribute('role', 'status'); if (o.col) el.style.setProperty('--bc', o.col);
    el.innerHTML = `<i>${o.ico || TROPHY}</i><div><b>${esc(o.t)}</b><span>${esc(o.s || '')}</span></div>`; document.body.appendChild(el);
    let gone = false; const done = () => { if (gone) return; gone = true; clearTimeout(t); el.classList.remove('in'); el.classList.add('out'); setTimeout(() => { el.remove(); this.next(); }, 320); };
    el.onclick = done; const t = setTimeout(done, 3300);
    requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('in'); if (o.vib) vib(o.vib); setTimeout(() => Fx.at(el.querySelector('i'), 30, o.k === 'rank' ? [o.col || '#f2b134', '#ffffff'] : ['#f6c445', '#ffffff', '#e0a21e']), 380); }));
  }};
const prBan = (pid, sub) => FxBan.show({ico: TROPHY, t: (S.active && S.active.partner ? pname(pid) + ': n' : 'N') + 'ovi rekord!', s: sub, vib: [40, 60, 40, 60, 90]});
/* kraj treninga: kvačica, odbrojavanje, prsten cilja, konfeti, rekordi i značke uskaču redom; dodir preskače */
function finAnim(b, big) {
  const sh = b.closest('.sheet'); if (!sh) return; const rm = animRed(); const T = []; let over = false;
  const at = (ms, f) => T.push(setTimeout(() => { if (!over && sh.isConnected) f(); }, rm ? 0 : ms));
  const hero = b.querySelector('.fhero'), tiles = [...b.querySelectorAll('.stats .stat')], goal = b.querySelector('.fgoal'), pops = [...b.querySelectorAll('.fsp')];
  const C = 138.2, fg = goal && goal.querySelector('.fg');
  const nums = tiles.map(t => { const el = t.querySelector('b'), m = (el.textContent || '').match(/^(\d+)(.*)$/); return m ? {el, n: +m[1], tail: m[2]} : null; }).filter(Boolean);
  const finish = () => { if (over) return; over = true; T.forEach(clearTimeout); sh.classList.add('fan-done'); nums.forEach(o => { o.el.textContent = o.n + o.tail; }); if (fg) fg.style.strokeDashoffset = (C * (1 - +goal.dataset.b)).toFixed(1); if (goal && goal.dataset.full === '1') goal.classList.add('full'); };
  if (fg) fg.style.strokeDashoffset = (C * (1 - +goal.dataset.a)).toFixed(1);
  if (rm) { finish(); return; }
  sh.classList.add('fan'); sh.addEventListener('pointerdown', finish, {capture: true, once: true});
  at(40, () => { if (hero) hero.classList.add('on'); vib(30); });
  at(450, () => Fx.confetti(big ? 80 : 45));
  tiles.forEach((t, i) => at(380 + i * 110, () => { t.classList.add('on'); const o = nums.find(x => x.el.parentNode === t); if (!o || o.n < 2) return; const t0 = performance.now(); const f = now => { if (over) return; const q = Math.min(1, (now - t0) / 850); o.el.textContent = Math.round(o.n * (1 - Math.pow(1 - q, 3))) + o.tail; if (q < 1) requestAnimationFrame(f); }; o.el.textContent = '0' + o.tail; requestAnimationFrame(f); }));
  let tt = 380 + tiles.length * 110 + 500;
  if (goal) { at(tt, () => goal.classList.add('on')); at(tt + 300, () => { fg.style.strokeDashoffset = (C * (1 - +goal.dataset.b)).toFixed(1); }); tt += 1250;
    if (goal.dataset.full === '1') { at(tt - 100, () => { goal.classList.add('full'); vib([25, 50, 25]); Fx.confetti(90); Fx.at(goal.querySelector('svg'), 24); }); tt += 400; } }
  pops.forEach((p, i) => { at(tt + i * 420, () => { p.classList.add('on'); vib(18); Fx.at(p.querySelector('b'), 16, ['#f2b134', '#ffffff', getAcc()]); }); });
  at(tt + pops.length * 420 + 100, finish);
}
const avK = (...a) => a;
const AV_ANIMS = (() => {
  const F = {aL: [95, 165], aR: [95, 165], dy: -3, face: 'happy'}, F2 = {aL: [88, 152], aR: [88, 152], dy: -3, face: 'happy'};
  const Db = {props: ['db']}, Up = {aL: [6, 165], aR: [6, 165], props: ['db']};
  const B = {props: ['bar']}, C = {props: ['bar'], sq: 1, dy: 13, aL: [2, 0], aR: [2, 0], face: 'strain', sh: 1.6}, C2 = Object.assign({}, C, {dy: 10}), Sh = {props: ['bar'], aL: [30, 100], aR: [30, 100], dy: -3, face: 'meh'};
  const M1 = {aL: [60, 150], props: ['mirror'], lk: -1, hx: -3, ht: -6}, M2 = Object.assign({}, M1, {face: 'wink', props: ['mirror', 'spark']}), M3 = Object.assign({}, M2, {face: 'happy', aR: [40, -60]});
  const O = {aL: [40, -45], aR: [40, -45]}, Q = {aL: [40, -45], aR: [40, -45], sq: 1, dy: 16};
  const W1 = {aR: [130, 148], face: 'happy'}, W2 = {aR: [130, 192], face: 'happy'};
  const R1 = {aR: [95, 165], lk: 1, hx: 3, ht: 6, face: 'happy'}, R2 = Object.assign({}, R1, {aR: [88, 152]});
  const S1 = {aL: [115, 128], aR: [115, 128], dy: -5, face: 'yawn'}, H = {aL: [40, -60], aR: [40, -60], face: 'wince', dy: 2};
  return {
    flex: [[0, {}], [.6, F], [1.3, F2], [1.8, F], [2.3, F2], [2.8, F], [3.5, F], [4.1, {}]],
    curls: [[0, Db], [.5, Db], [1.1, Up], [1.7, Db], [2.3, Up], [2.9, Db], [3.5, Up], [4.1, Db], [4.4, {props: ['db'], face: 'happy'}], [5.1, {props: ['db'], face: 'happy'}], [5.4, {}]],
    heavy: [[0, B], [.9, Object.assign({}, C, {face: null, sh: 0})], [1.3, C], [2.0, C2], [2.6, C], [3.2, C2], [3.8, C], [4.4, {props: ['bar'], face: 'meh'}], [4.9, Sh], [5.9, Sh], [6.4, B], [6.6, {}]],
    mirror: [[0, {}], [.7, M1], [1.5, M2], [2.4, M2], [2.9, M3], [4.0, M3], [4.6, {}]],
    squats: [[0, {}], [.6, O], [1.3, Q], [2.0, O], [2.7, Q], [3.4, O], [4.1, Q], [4.8, O], [5.3, Object.assign({}, O, {face: 'happy'})], [5.9, {face: 'happy'}], [6.3, {}]],
    wave: [[0, {}], [.5, W1], [.85, W2], [1.2, W1], [1.55, W2], [1.9, W1], [2.25, W2], [2.6, W1], [3.2, {}]],
    look: [[0, {}], [.7, {lk: -1, hx: -3, ht: -4}], [1.7, {lk: -1, hx: -3, ht: -4}], [2.3, {lk: 1, hx: 3, ht: 4}], [3.3, {lk: 1, hx: 3, ht: 4}], [3.9, {}]],
    stretch: [[0, {}], [1.0, S1], [2.4, S1], [3.4, {}]],
    flexOne: [[0, {}], [.7, R1], [1.3, R2], [1.8, R1], [2.3, R2], [2.8, R1], [3.4, R1], [4.0, {}]],
    wake: [[0, {}], [.15, {face: 'startle', dy: -8}], [.5, {face: 'startle'}], [1.8, {face: 'startle'}], [2.3, {face: 'yawn', aL: [115, 128], aR: [115, 128]}], [3.4, {face: 'yawn', aL: [115, 128], aR: [115, 128]}], [4.2, {}]],
    yawn: [[0, {}], [.6, {face: 'yawn', ht: -4}], [2.2, {face: 'yawn', ht: -4}], [2.8, {}]],
    freeze: (() => { const Hg = {aL: [22, -78], aR: [22, -78]}, C1 = Object.assign({}, Hg, {cold: .5, face: 'cold', sh: 1.3, props: ['breath']}), C2 = Object.assign({}, C1, {cold: 1}), I = Object.assign({}, Hg, {cold: 1, face: 'cold', props: ['ice']});
      return [[0, {}], [.6, C1], [1.4, C2], [1.9, C2], [2.2, I], [3.4, I], [3.6, Object.assign({}, I, {props: ['iceCrack']})], [4.1, Object.assign({}, I, {props: ['iceCrack'], sh: 1})], [4.3, {cold: .6, face: 'startle', props: ['shards'], dy: -6}], [4.9, {cold: .2, face: 'happy', sh: 1.4, props: ['shards']}], [5.6, {}]]; })(),
    snowball: [[0, {}], [.2, {props: ['ball'], bt: 0, lk: 1}], [1.1, {props: ['ball'], bt: 1, lk: 1}], [1.2, {props: ['splat'], face: 'startle', dy: -5, ht: -6}], [2.2, {props: ['splat'], face: 'wince', ht: -4}], [2.8, {props: ['splat'], face: 'happy', aR: [130, 148]}], [3.3, {props: ['splat'], face: 'happy', aR: [130, 192]}], [3.8, {props: ['splat'], face: 'happy', aR: [130, 148]}], [4.4, {face: 'happy'}], [4.8, {}]],
    xmasWave: [[0, {}], [.4, Object.assign({}, W1, {props: ['bubble']})], [.8, Object.assign({}, W2, {props: ['bubble']})], [1.2, Object.assign({}, W1, {props: ['bubble']})], [1.6, Object.assign({}, W2, {props: ['bubble']})], [2.0, Object.assign({}, W1, {props: ['bubble']})], [2.4, Object.assign({}, W2, {props: ['bubble']})], [3.6, {props: ['bubble'], face: 'happy'}], [4.0, {}]],
    fireworks: [[0, {}], [.3, {props: ['fw', 'ny'], ft: 0, aL: [115, 128], aR: [115, 128], face: 'happy'}], [3.2, {props: ['fw', 'ny'], ft: 1, aL: [105, 122], aR: [105, 122], face: 'happy', dy: -4}], [3.8, {props: ['ny'], face: 'happy'}], [4.4, {}]],
    cheer: (() => { const U = {aL: [95, 165], aR: [95, 165], dy: -18, face: 'happy'}, D = {aL: [88, 152], aR: [88, 152], dy: 2, sq: .4, face: 'happy'}; return [[0, {}], [.25, D], [.5, U], [.8, D], [1.05, U], [1.35, D], [1.6, U], [1.9, D], [2.2, U], [2.6, {face: 'happy'}]]; })(),
    shuffle: (() => { const H1 = {aL: [112, 120], aR: [112, 120], face: 'happy', sh: .8}, H2 = Object.assign({}, H1, {aL: [100, 135], aR: [120, 110]}); return [[0, {}], [.2, H1], [.45, H2], [.7, H1], [.95, H2], [1.2, H1], [1.4, {aL: [12, 168], aR: [95, 165], face: 'happy', dy: -6}], [2.2, {aL: [12, 168], aR: [95, 165], face: 'happy'}], [2.6, {}]]; })(),
    backache: [[0, {}], [.7, H], [1.4, Object.assign({}, H, {ht: -5})], [2.1, Object.assign({}, H, {ht: 5})], [2.8, H], [3.4, H], [4.0, {}]]
  };
})();
const AvAnim = {
  play(el, name) {
    if (!el || !el._st || el._an || !AV_ANIMS[name]) return; const st = el._st, w = el._w;
    const A0 = 8 + 10 * st.mA, N = {aL: [A0, 5], aR: [A0, 5], dy: 0, sq: 0, hx: 0, ht: 0, lk: 0, sh: 0, cold: 0, bt: 0, ft: 0, face: null, props: []};
    const K = AV_ANIMS[name].map(([t, p]) => [t, Object.assign({}, N, p)]), T = K[K.length - 1][0];
    const ease = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    const at = t => { let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const [t0, a] = K[i], [t1, b] = K[i + 1], p = ease(Math.min(1, Math.max(0, (t - t0) / ((t1 - t0) || 1)))); const o = {};
      for (const k in N) { const x = a[k], y = b[k]; o[k] = k === 'aL' || k === 'aR' ? x.map((v, j) => v + (y[j] - v) * p) : typeof x === 'number' ? x + (y - x) * p : x; } return o; };
    const draw = o => { el.innerHTML = avSvg(Object.assign({}, st, o, {shx: o.sh ? (Math.random() * 2 - 1) * o.sh : 0}), w, 'anim'); };
    if (AV_RM()) { const mid = K[Math.floor(K.length / 2)][1]; draw(Object.assign({}, mid, {sh: 0})); el._an = setTimeout(() => { el._an = null; el.innerHTML = avSvg(st, w); }, 2000); return; }
    const t0 = performance.now(); let last = 0;
    const step = now => { if (!el.isConnected) { el._an = null; return; } const t = (now - t0) / 1000; if (t >= T) { el._an = null; el.innerHTML = avSvg(st, w); return; } if (now - last >= 66) { last = now; draw(at(t)); } el._an = requestAnimationFrame(step); };
    el._an = requestAnimationFrame(step);
  },
  tap(el) {
    const st = el && el._st; if (!st || el._an) return; let n;
    if (st.mood === 'pospan') n = 'wake'; else if (st.mood === 'slavi') n = 'flex'; else if (st.mood === 'umoran' && Math.random() < .5) n = 'backache';
    else if (AV_XM() && Math.random() < .55) { const L = (avNY() ? ['fireworks', 'fireworks', 'freeze', 'snowball'] : ['freeze', 'snowball', 'xmasWave']).filter(x => x !== el._last); n = L[Math.floor(Math.random() * L.length)]; }
    else { const L = ['flex', 'curls', 'heavy', 'mirror', 'squats', 'wave'].filter(x => x !== el._last); n = L[Math.floor(Math.random() * L.length)]; }
    el._last = n; el._next = Date.now() + 15000; this.play(el, n);
  },
  idle(el) { const L = el._st.mood === 'pospan' ? ['yawn'] : ['look', 'stretch', 'flexOne', 'mirror', 'look', 'wave'].concat(AV_XM() ? ['xmasWave', 'snowball'] : []); this.play(el, L[Math.floor(Math.random() * L.length)]); },
  bind(el, st, w) { if (!el || !st) return; el._st = st; el._w = w; el._next = Date.now() + 7000 + Math.random() * 8000; }
};
/* sam od sebe: svakih 12–20 s jedna kratka radnja, samo dok je lik vidljiv */
setInterval(() => { if (document.hidden || AV_RM()) return; const mod = document.querySelector('#mod .sheet');
  document.querySelectorAll('.avb').forEach(el => { if (!el._st || el._an || Date.now() < (el._next || 0)) return; if (mod && !el.closest('#mod')) return; const r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) return; el._next = Date.now() + 12000 + Math.random() * 8000; AvAnim.idle(el); });
}, 1000);
function avPop(el, st, w) { AvAnim.bind(el, st, w); AvAnim.tap(el); }
if (localStorage.getItem('__cfg')) window.__avDbg = {S: () => S, miss: () => LANG.miss ? [...LANG.miss] : [], inc: id => inc(id), skg: (ex, s, t) => setKg(ex, s, t), bwa: t => bwAt(t || Date.now()), stm: id => stepModal(id), ban: o => FxBan.show(o), chr: (l, t) => chReveal(l, t), rev: () => badgeRevoke(), pf: () => prof(), play: (el, n) => AvAnim.play(el, n), svg: (o, w) => avSvg(o, w), names: () => Object.keys(AV_ANIMS), anims: () => AV_ANIMS, hs: () => AV_HS, st: () => S.avSt, sw: rid => startWorkout(S.routines.find(r => r.id === rid)), wimg: () => workoutCard(myW()[0]), look: () => lookModal(), wrap: b => wrapModal(b || 0), tms: (m, a, b) => tmScore(m, a, b), rec: () => recovery(), rt: id => JSON.parse(JSON.stringify(S.routines.find(r => r.id === id) || null)), exn: id => exName(id), wod: W => wodModal(W), wbox: W => wodBox({wod: W}), pimg: (k, b) => periodCard(k, b || 0)};
/* ---------- Sprave i vježbe: vodič kroz opremu teretane ---------- */
/* [što je i kako se namjesti, česte greške] */
const EQ_INFO = {
  smith: ['Šipka vođena po tračnicama, s kukicama za odlaganje na svakoj visini. Namjesti graničnike malo ispod najniže točke pokreta, a šipku skidaš okretom zapešća.', 'Stopala preblizu ili predaleko od šipke, pa se pokret osjeća „krivo”. Zaboraviti graničnike.'],
  cable: ['Stup sa sajlom i kolotur koji se pomiče gore-dolje, uz razne drške (uže, ravna, D-drška). Visinu kolotura namjesti prema vježbi: gore za potiskivanje, dolje za pregibe.', 'Previše kila pa se tijelo njiše. Puštati da uteg sam vuče ruke natrag umjesto kontroliranog povratka.'],
  chestm: ['Sjedeća sprava za potisak naprijed. Sjedalo namjesti tako da su ručke u visini sredine prsa, a leđa i glava na naslonu.', 'Ručke previsoko, pa rade ramena umjesto prsa. Odvajanje leđa od naslona.'],
  chestinc: ['Kao sprava za prsa, ali potisak ide koso prema gore, više za gornji dio prsa. Ručke na visini ključne kosti ili malo niže.', 'Sjedalo prenisko pa ručke idu iznad ramena. Laktovi skroz u stranu.'],
  pecdeck: ['Butterfly: ruke se spajaju ispred prsa. Sjedalo tako da su ručke u visini ramena ili malo niže, laktovi blago savijeni.', 'Prerano zatvaranje laktova pa radi biceps. Predubok povratak koji napinje rame.'],
  dips: ['Razboj s dvije paralelne ručke za propadanja. Uspravnije tijelo više radi triceps, nagnuto naprijed više prsa.', 'Prenisko spuštanje kad rame boli. Ljuljanje nogama.'],
  latpd: ['Lat sprava: povlačenje šipke odozgo prema prsima. Jastuk za bedra namjesti da te drži čvrsto dolje.', 'Povlačenje iza glave. Zabacivanje tijela unatrag da se pomogne kilama.'],
  rowm: ['Veslanje u sjedu na spravi s osloncem za prsa ili bez njega. Ručke trebaju biti u visini donjeg dijela prsa.', 'Povlačenje rukama umjesto laktovima. Skupljena ramena prema ušima.'],
  tbar: ['Veslanje s jednim krajem šipke učvršćenim u podu ili na spravi s osloncem. Leđa ravna, trup nagnut naprijed.', 'Zaobljena leđa. Trzanje cijelim tijelom.'],
  csrow: ['Veslanje s osloncem na prsa: prsa naslonjena, pa leđa rade bez pomoći tijela. Oslonac namjesti da ručke dohvatiš ispruženih ruku.', 'Odvajanje prsa od oslonca. Prekratak pokret bez skupljanja lopatica.'],
  pullup: ['Šipka za zgibove. Širi hvat više radi širinu leđa, uži i okrenut prema sebi više biceps.', 'Pola pokreta. Ljuljanje i trzanje nogama.'],
  assist: ['Sprava za potpomognute zgibove i propadanja: jastuk pod koljenima te gura gore. Više kila znači više pomoći.', 'Previše pomoći pa nema napretka. Prebrz spust.'],
  pullm: ['Pullover sprava: ruke idu u luku iznad glave prema bokovima. Odlično izolira latissimus.', 'Savijanje laktova pa rade triceps. Pretjerani opseg kod ukočenih ramena.'],
  hyper: ['Klupa za hiperekstenziju (45° ili vodoravna). Jastuk namjesti tik ispod kosti kuka da se možeš slobodno saviti.', 'Prebacivanje preko vodoravnog položaja i trzanje. Jastuk previsoko na trbuhu.'],
  isorow: ['Iso-lateral veslanje (Hammer): svaka ruka ima svoju polugu, pa se može raditi i jednom rukom. Prsa na osloncu.', 'Rotiranje trupa kad se radi jednom rukom. Previše kila na štetu opsega.'],
  backext: ['Sjedeća sprava za ekstenziju leđa: leđa guraju jastuk unatrag. Pojas preko bedara drži te na mjestu.', 'Naglo zabacivanje. Previše kila za donji dio leđa.'],
  shpress: ['Sprava za potisak ramena iznad glave. Sjedalo tako da su ručke u visini ramena na početku.', 'Prevelik luk u donjem dijelu leđa. Ručke prenisko pa se ramena previše opterećuju dolje.'],
  latraise: ['Sprava za odručenje: jastuci na vanjskoj strani nadlaktica dižu ruke u stranu. Rame u ravnini s osi okretanja.', 'Podizanje ramena prema ušima. Dizanje iznad visine ramena.'],
  revpec: ['Obrnuti butterfly za stražnja ramena: lice prema naslonu, ruke idu unatrag u stranu.', 'Skupljanje lopatica umjesto rada stražnjeg ramena. Previše kila.'],
  preacher: ['Scott klupa: nadlaktice na kosom jastuku, pa biceps radi bez varanja. Sjedalo tako da je pazuh na vrhu jastuka.', 'Odbijanje kile s dna. Odizanje laktova s jastuka.'],
  bicm: ['Sprava za biceps s osloncem za nadlaktice. Laktovi trebaju biti u ravnini s osi okretanja sprave.', 'Laktovi izvan osi pa pokret „škripi”. Trzanje tijelom.'],
  trim: ['Sprava za triceps: guraš ručke prema dolje ili naprijed ispruženim laktovima. Laktovi u osi sprave.', 'Laktovi se razilaze u stranu. Pomaganje ramenima.'],
  legpress: ['Nožni potisak: guraš platformu nogama dok leđa leže na naslonu. Više stopala gore radi gluteus i stražnju ložu, niže kvadriceps.', 'Zaključavanje koljena na vrhu. Prenisko spuštanje uz odizanje zdjelice s naslona.'],
  hack: ['Hack čučanj: leđa na kosom naslonu, ramena ispod jastuka. Odličan za kvadriceps uz manje opterećenja leđa.', 'Pete se odižu. Kratak pokret samo do pola.'],
  pendulum: ['Pendulum čučanj: platforma se njiše u luku, pa koljena mogu duboko naprijed uz oslonac leđa. Vrlo jak za kvadriceps.', 'Pete se odižu s platforme. Prebrz spust bez kontrole.'],
  vsquat: ['V-squat: ramena ispod jastuka, stopala na kosoj platformi. Čučanj s osloncem leđa i stabilnom putanjom.', 'Koljena upadaju prema unutra. Pola pokreta.'],
  belt: ['Belt squat: pojas oko kukova nosi teret, pa leđa nisu opterećena. Dobar za noge kad leđa trebaju odmor.', 'Pojas prenisko ili previsoko. Naginjanje trupa naprijed.'],
  sissy: ['Klupa za sissy čučanj drži potkoljenice dok se tijelo naginje unatrag. Jako izolira kvadriceps.', 'Savijanje u kuku umjesto ravnog tijela. Prevelik opseg na početku: koljena trebaju vremena.'],
  legext: ['Ekstenzija nogu: ispružanje koljena protiv jastuka na potkoljenicama. Koljeno u ravnini s osi sprave, jastuk iznad gležnja.', 'Trzanje i zamah. Odizanje stražnjice sa sjedala.'],
  legcurl: ['Ležeći pregib nogu za stražnju ložu. Koljena tik iza ruba klupe, jastuk iznad peta.', 'Odizanje kukova s klupe. Brzo puštanje kile dolje.'],
  legcurls: ['Pregib nogu u sjedu: stražnja loža radi u istegnutijem položaju, što je dobro za rast. Jastuk čvrsto preko bedara.', 'Jastuk na bedrima prelabav. Pola pokreta.'],
  abd: ['Abduktor: koljena guraju jastuke prema van. Radi vanjski dio kuka i gluteus medius.', 'Prebrzo i s trzajem. Naginjanje naprijed bez razloga.'],
  add: ['Aduktor: koljena stišću jastuke prema unutra. Radi unutarnju stranu bedra.', 'Prevelik početni raskorak koji napinje prepone. Puštanje da kila naglo vrati noge.'],
  hipm: ['Sprava za potisak kukom: leđa na jastuku, pojas ili jastuk preko kukova. Gluteus bez namještanja šipke.', 'Zabacivanje donjeg dijela leđa na vrhu umjesto stiska gluteusa.'],
  kickm: ['Sprava za zabacivanje noge unatrag (gluteus). Trup miran, radi samo kuk.', 'Uvijanje donjeg dijela leđa. Zamah umjesto kontrole.'],
  calf: ['Listovi stojeći: jastuci na ramenima, prednji dio stopala na rubu. Koljena ispružena za gastrocnemius.', 'Prekratak pokret. Odbijanje s dna bez zastoja.'],
  calfs: ['Listovi u sjedu: jastuk na koljenima. Savijena koljena više rade soleus.', 'Brzo poskakivanje. Pete se ne spuste do kraja.'],
  ghd: ['GHD (glute-ham developer): stopala zaključana, bedra na jastuku. Za glute-ham podizanje, ekstenziju leđa i trbuh.', 'Prenisko namješten jastuk. Pretjerano zabacivanje kod trbušnjaka.'],
  revhyper: ['Reverse hyper: trup leži na klupi, a noge se dižu unatrag. Gluteus i stražnja loža uz rasterećenje kralježnice.', 'Zamah nogama bez kontrole. Previsoko dizanje uz uvijanje leđa.'],
  abm: ['Sprava za trbušnjake: savijanje trupa protiv otpora. Ručke ili jastuk na prsima, trbuh vodi pokret.', 'Vučenje rukama. Preveliko opterećenje pa radi kuk umjesto trbuha.'],
  captain: ['Kapetanova stolica: podlaktice na osloncima, leđa uz naslon, noge vise. Za podizanje koljena ili nogu.', 'Ljuljanje. Podizanje nogu samo pregibom kuka bez uvijanja zdjelice.'],
  torso: ['Sprava za rotaciju trupa: kukovi mirni, trup se okreće protiv otpora. Radi kose trbušne mišiće.', 'Previše kila i nagli okreti. Okretanje i kukovima.'],
  tread: ['Traka za trčanje i hodanje. Nagib od 1 do 2 % bliži je trčanju vani, veći nagib pretvara hodanje u ozbiljan kardio.', 'Držanje za rukohvat pri hodanju na nagibu. Predugi koraci.'],
  bike: ['Sobni bicikl. Sjedalo namjesti tako da je koljeno u najnižoj točki tek blago savijeno.', 'Sjedalo prenisko pa bole koljena. Preveliki otpor uz poskakivanje.'],
  rower: ['Veslački ergometar. Redoslijed: noge, pa trup, pa ruke, a natrag obrnuto. Otpor 4–6 je za većinu dovoljan.', 'Vučenje rukama prije nogu. Zaobljena leđa.'],
  ellip: ['Eliptični trenažer: kardio bez udaraca za zglobove. Ručke dodaju rad rukama.', 'Oslanjanje cijelim tijelom na ručke. Premali otpor.'],
  stairs: ['Stepenice (stairmaster): penjanje uz zadanu brzinu. Jak za noge i kondiciju.', 'Visiti na rukohvatima. Koraci samo prstima.'],
  airbike: ['Air bike: otpor raste što jače voziš, a ruke rade zajedno s nogama. Odličan za intervale.', 'Prebrz početak pa nestane snage nakon 20 s.'],
  ski: ['Ski erg: povlačenje ručki odozgo prema dolje, kao štapovi na skijanju. Radi leđa, triceps i trbuh.', 'Vučenje samo rukama bez savijanja u kuku.'],
  barbell: ['Olimpijska šipka teži obično 20 kg (ženska 15 kg). Uz pločice je osnova za čučanj, mrtvo dizanje, bench i veslanje.', 'Pločice bez kopči. Neravnomjerno opterećene strane.'],
  dumbbells: ['Bučice: svaka ruka radi sama, pa se vidi i ispravlja razlika među stranama. Kile koje tvoja teretana ima upiši u Moj gym.', 'Prevelike bučice pa trpi opseg pokreta. Bacanje bučica na pod nakon serije.'],
  ez: ['EZ šipka je zakrivljena, pa je hvat ugodniji za zapešća kod pregiba i ekstenzija za triceps.', 'Prevelik zamah tijelom kod pregiba.'],
  trapbar: ['Trap šipka (heksagonalna): staješ unutar šipke, pa je mrtvo dizanje sigurnije za leđa i više radi noge.', 'Zaobljena leđa na startu. Prerano ispružena koljena.'],
  kb: ['Kettlebell: uteg s ručkom, idealan za zamahe, goblet čučanj i nošenje. Težište je izvan ruke.', 'Zamah rukama umjesto snažnog guranja kukovima.'],
  medball: ['Medicinka: lopta s utegom za bacanja (wall ball, slam) i trbuh.', 'Bacanje uz zaobljena leđa. Preteška lopta za brze pokrete.'],
  landmine: ['Landmine: jedan kraj šipke u nosaču na podu. Za potiske, veslanja i rotacije u luku, ugodno za ramena.', 'Nosač bez opterećenja pa šipka klizi. Previše kila za rotacije.'],
  bench: ['Ravna klupa za potiske, veslanja i mnoge vježbe s bučicama.', 'Stopala u zraku ili na klupi kod benča. Odbijanje šipke od prsa.'],
  incline: ['Kosa klupa, obično 30–45°. Za gornji dio prsa i ramena.', 'Prevelik nagib pa rade samo ramena.'],
  decline: ['Negativna klupa s glavom niže od nogu. Za donji dio prsa i trbušnjake.', 'Bez osiguranja noge pod valjcima. Teški potisci bez pomoćnika.'],
  rack: ['Stalak za čučanj (power rack). Kukice namjesti malo ispod visine ramena, a sigurnosne šipke ispod najniže točke čučnja.', 'Sigurnosne šipke nisu namještene. Kukice previsoko pa se šipka skida na prstima.'],
  htbench: ['Klupa za hip thrust s jastukom za leđa i mjestom za šipku. Rub klupe ispod lopatica, stopala stabilna.', 'Gledanje u strop pa se izvija vrat. Guranje prstima umjesto petama.'],
  abbench: ['Klupa za trbušnjake, često podesivog nagiba, s valjcima za stopala.', 'Vučenje glave rukama. Prebrzo spuštanje.'],
  box: ['Kutija za skokove i step-upove. Za početak niža kutija, visina dolazi s vremenom.', 'Doskok ukočenih koljena. Skakanje dolje s visoke kutije umjesto silaska.'],
  nordic: ['Oslonac za nordijski pregib: drži pete dok se tijelo polako spušta naprijed. Jedna od najboljih vježbi za stražnju ložu.', 'Savijanje u kuku umjesto ravnog tijela. Prenaglo padanje bez kontrole.'],
  bands: ['Elastične gume: lagane i prenosive, za zagrijavanje, ramena i vježbe kod kuće. Otpor raste što su više istegnute.', 'Puštanje da guma naglo vrati ruke. Oštećena guma koja može puknuti.'],
  trx: ['TRX ili prstenovi: vježbe vlastitom težinom, a nagib tijela određuje težinu.', 'Opušten trup pa propadaju kukovi.'],
  sled: ['Sanjke za guranje ili vučenje po podu. Snaga i kondicija nogu bez spuštanja kile.', 'Uspravno tijelo pa noge ne guraju. Predugi koraci.'],
  battle: ['Konopci (battle ropes) za kratke, jake intervale. Rade ramena, ruke i trbuh, a brzo podižu puls.', 'Mahanje samo šakama. Ukočena koljena.'],
  abwheel: ['Kotačić za trbuh: kotrljanje naprijed uz čvrst trbuh. Vrlo zahtjevno, počni s koljenima na podu.', 'Propadanje donjeg dijela leđa. Predaleko odmah na početku.'],
  jrope: ['Uže za preskakanje: odličan kardio i koordinacija. Duljina: drške do pazuha kad staneš na sredinu užeta.', 'Preveliki skokovi. Okretanje užeta cijelim rukama umjesto zapešćima.']
};
const EQ_PSEUDO = {barbell: 'Šipka i pločice', dumbbells: 'Bučice'};
const EQ_VIEW = [
  ['Sprave', [['Višenamjenske', ['smith', 'cable']], ['Prsa', ['chestm', 'chestinc', 'pecdeck', 'dips']], ['Leđa', ['latpd', 'rowm', 'tbar', 'csrow', 'isorow', 'pullm', 'pullup', 'assist', 'hyper', 'backext']], ['Ramena', ['shpress', 'latraise', 'revpec']], ['Ruke', ['preacher', 'bicm', 'trim']],
    ['Noge i gluteus', ['legpress', 'hack', 'pendulum', 'vsquat', 'belt', 'sissy', 'legext', 'legcurl', 'legcurls', 'abd', 'add', 'hipm', 'kickm', 'calf', 'calfs', 'ghd', 'revhyper']], ['Trbuh', ['abm', 'captain', 'torso']], ['Kardio', ['tread', 'bike', 'rower', 'ellip', 'stairs', 'airbike', 'ski']]]],
  ['Slobodni utezi i oprema', [['Šipke i utezi', ['barbell', 'dumbbells', 'ez', 'trapbar', 'kb', 'medball', 'landmine']], ['Klupe i stalci', ['bench', 'incline', 'decline', 'rack', 'htbench', 'abbench', 'box', 'nordic']], ['Ostala oprema', ['bands', 'trx', 'sled', 'battle', 'abwheel', 'jrope']]]]
];
const eqName = id => EQ_PSEUDO[id] || (GYM_EQ.find(x => x[0] === id) || [0, id])[1];
function eqExercises(id) {
  if (id === 'barbell') return Object.values(EX).filter(e => e.eq === 'bb' && !NEED[e.id]).concat(Object.values(EX).filter(e => e.eq === 'bb' && NEED[e.id]));
  if (id === 'dumbbells') return Object.values(EX).filter(e => e.eq === 'db');
  return Object.values(EX).filter(e => [].concat(needOf(e.id) || []).includes(id));
}
function eqMuscles(id) {
  const t = {}; const L = eqExercises(id);
  L.forEach(e => { const ms = e.eq === 'cardio' ? (CARDIO_MUS[e.id] || []) : null; if (ms) ms.forEach(m => t[m] = (t[m] || 0) + 1); else { e.p.forEach(m => t[m] = (t[m] || 0) + 1); e.s.forEach(m => t[m] = (t[m] || 0) + .4); } });
  const mx = Math.max(0, ...Object.values(t)); return {t, mx};
}
function eqHave(id) { const g = activeGym(); return g ? (g.eq || []).includes(id) : null; }
function equipModal(q) {
  Usage.hit('equip');
  q = q || ''; const g = activeGym(); const ql = q.toLowerCase();
  const match = id => !ql || eqName(id).toLowerCase().includes(ql) || eqExercises(id).some(e => (e.n + ' ' + (e.en || '') + ' ' + (e._hr || '') + ' ' + (e._en || '')).toLowerCase().includes(ql));
  const row = id => { const have = g && (g.eq || []).includes(id), n = eqExercises(id).length; return `<button class="mi" data-eqi="${id}"><span class="ic"${have ? ' style="background:var(--acc);color:var(--on)"' : ''}>${have ? ico('check') : ico('dumb')}</span><span class="l">${esc(eqName(id))}<span class="exen">${n ? plural(n, 'vježba', 'vježbe', 'vježbi') : 'oprema'}${have ? ' · imam u gymu' : ''}</span></span><span class="mut">${ico('chev', 16)}</span></button>`; };
  const html = EQ_VIEW.map(([top, grs]) => { const G = grs.map(([gn, ids]) => { const L = ids.filter(match); return L.length ? `<div class="sec">${gn}</div><div class="sgrp">${L.map(row).join('')}</div>` : ''; }).join(''); return G ? `<h2 style="margin:16px 0 0">${top}</h2>${G}` : ''; }).join('');
  modal('Sprave i vježbe', `<p class="sm mut" style="margin:-4px 0 10px">Što je koja sprava, kako se namjesti, koje mišiće radi i koje vježbe na njoj možeš raditi.${g ? ' Kvačica znači da je imaš u gymu „' + esc(g.name) + '”.' : ''}</p>
  <input class="in" id="eqq" type="search" placeholder="Traži spravu ili vježbu" value="${esc(q)}" aria-label="Traži spravu ili vježbu">
  ${html || '<p class="mut">Ništa ne odgovara traženju.</p>'}`, b => {
    const inp = b.querySelector('#eqq'); let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(() => { equipModal(inp.value); const i2 = document.querySelector('#eqq'); if (i2) { i2.focus(); i2.setSelectionRange(i2.value.length, i2.value.length); } }, 250); };
    b.querySelectorAll('[data-eqi]').forEach(x => x.onclick = () => { const sh = document.querySelector('#mod .sheet'); S.eqScroll = sh ? sh.scrollTop : 0; eqDetail(x.dataset.eqi, q); });
  });
  if (S.eqScroll) { const sh = document.querySelector('#mod .sheet'); if (sh) sh.scrollTop = S.eqScroll; S.eqScroll = 0; }
}
function eqList(q) { const ql = (q || '').toLowerCase(), out = []; EQ_VIEW.forEach(([, grs]) => grs.forEach(([, ids]) => ids.forEach(i => { if ((!ql || eqName(i).toLowerCase().includes(ql) || eqExercises(i).some(e => (e.n + ' ' + (e.en || '') + ' ' + (e._hr || '') + ' ' + (e._en || '')).toLowerCase().includes(ql))) && !out.includes(i)) out.push(i); }))); return out; }
function eqDetail(id, q) {
  const EL = eqList(q), ix = EL.indexOf(id), prv = ix > 0 ? EL[ix - 1] : null, nxt = ix >= 0 && ix < EL.length - 1 ? EL[ix + 1] : null;
  const info = EQ_INFO[id] || ['', ''], L = eqExercises(id), {t, mx} = eqMuscles(id), g = activeGym(), have = eqHave(id), pseudo = !!EQ_PSEUDO[id];
  const img = L.find(e => e.img); const fill = m => t[m] ? `color-mix(in srgb, var(--acc) ${Math.round(30 + 70 * t[m] / mx)}%, var(--card2))` : 'color-mix(in srgb, var(--ink) 9%, var(--card2))';
  const top = Object.keys(t).sort((a, b) => t[b] - t[a]); const prim = top.filter(m => t[m] >= mx * .5), sec = top.filter(m => t[m] < mx * .5).slice(0, 5);
  modal(eqName(id), `${ix >= 0 ? `<div class="eqnav"><button class="btn sm" id="eqprv" ${prv ? '' : 'disabled'} aria-label="Prethodna sprava">‹ Prethodna</button><span class="xs mut">${ix + 1} / ${EL.length}</span><button class="btn sm" id="eqnxt" ${nxt ? '' : 'disabled'} aria-label="Sljedeća sprava">Sljedeća ›</button></div>` : ''}${img ? `<div class="pics"><img src="img/${esc(img.id)}_0.jpg" alt="${esc(img.n)}"><img src="img/${esc(img.id)}_1.jpg" alt=""></div><p class="xs mut" style="margin:4px 0 8px">Na slici: ${esc(img.n)}</p>` : ''}
  ${info[0] ? `<p style="margin:6px 0">${esc(info[0])}</p>` : ''}${info[1] ? `<p class="sm" style="margin:6px 0 10px"><b>Česte greške:</b> ${esc(info[1])}</p>` : ''}
  ${pseudo ? `<button class="btn w" id="eqgym" style="margin:4px 0 12px">Upiši u Moj gym</button>` : g ? `<button class="btn w${have ? '' : ' p'}" id="eqhave" style="margin:4px 0 12px">${have ? ico('check', 16) + ' Imam u gymu „' + esc(g.name) + '”' : 'Imam ovo u svom gymu'}</button>` : `<button class="btn w" id="eqgym" style="margin:4px 0 12px">Dodaj svoj gym da označiš opremu</button>`}
  ${top.length ? `<div class="card"><b>Mišići</b><div class="row" style="flex-wrap:nowrap;gap:10px;align-items:center;margin-top:6px"><div class="bodies2" style="width:170px;flex:none">${figSvg('front', fill)}${figSvg('back', fill)}</div><div class="sm"><div><b>Najviše:</b> ${esc(prim.map(m => MUS[m]).join(', '))}</div>${sec.length ? `<div class="mut" style="margin-top:4px">Pomaže: ${esc(sec.map(m => MUS[m]).join(', '))}</div>` : ''}</div></div></div>` : ''}
  ${L.length ? `<div class="sec">Vježbe (${L.length})</div><div class="sgrp">${L.map(e => `<button class="mi" data-exi="${esc(e.id)}">${e.img ? `<img src="img/${esc(e.id)}_0.jpg" alt="" class="eqth">` : `<span class="ic">${ico('dumb')}</span>`}<span class="l">${esc(e.n)}<span class="exen">${esc(e.eq === 'cardio' ? 'kardio' : e.p.map(m => MUS[m]).join(', '))}</span></span><span class="mut">${ico('chev', 16)}</span></button>`).join('')}</div>` : ''}
  <button class="btn w" id="eqbk" style="margin-top:12px">Natrag na popis</button>`, b => {
    const hv = b.querySelector('#eqhave'); if (hv) hv.onclick = async () => { const p = prof(), G = (p.gyms || []).find(x => x.id === p.gym); if (!G) return; G.eq = G.eq || []; if (G.eq.includes(id)) G.eq = G.eq.filter(x => x !== id); else G.eq.push(id); await saveProf(p); toast(G.eq.includes(id) ? 'Dodano u ' + G.name : 'Maknuto iz ' + G.name); eqDetail(id, q); };
    const gy = b.querySelector('#eqgym'); if (gy) gy.onclick = () => gymsModal();
    b.querySelectorAll('[data-exi]').forEach(x => x.onclick = () => { const e = EX[x.dataset.exi]; if (e && e.eq === 'cardio') { toast('Kardio upisuješ preko + › Kardio'); return; } S.eqBack = [id, q]; exInfo(x.dataset.exi); });
    b.querySelector('#eqbk').onclick = () => equipModal(q);
    const pv = b.querySelector('#eqprv'), nv = b.querySelector('#eqnxt'); const jump = to => { eqDetail(to, q); const sh = document.querySelector('#mod .sheet'); if (sh) sh.scrollTop = 0; };
    if (pv && prv) pv.onclick = () => jump(prv); if (nv && nxt) nv.onclick = () => jump(nxt);
  });
}

/* ---------- pozovi prijatelja ---------- */
async function inviteModal() {
  Usage.hit('invite');
  const n = S.invN != null ? S.invN : (ls.get('tl_invN', 0) || 0);
  modal('Pozovi prijatelja', `<p class="sm" style="color:var(--mut);margin:0 0 12px">Pošalji poveznicu na Spotter. Prijatelj koji se prijavi preko nje (ili upiše kod) odmah ulazi u aplikaciju, bez čekanja na odobrenje. Ne postaje tvoj partner ni član tima, to možeš dogovoriti kasnije.</p>
  <div class="card" style="text-align:center;padding:14px;margin-bottom:12px"><div class="cond" style="font-size:34px;line-height:1">${n}</div><div class="xs" style="color:var(--mut)">${n === 1 ? 'prijatelj doveden' : 'prijatelja dovedeno'} · značka Regruter</div></div>
  <button class="btn p" id="invgo" style="width:100%">Pošalji poziv</button>
  <div class="xs" id="invc" style="color:var(--mut);text-align:center;margin-top:8px"></div>`);
  const b = $('#mb'); let code = null;
  try { const {data, error} = await Cloud.sb.rpc('invite_code'); if (error) throw error; code = data; b.querySelector('#invc').textContent = 'Tvoj pozivni kod: ' + code; } catch (e) { b.querySelector('#invc').textContent = 'Kod se nije učitao, poziv će ići bez njega.'; }
  b.querySelector('#invgo').onclick = async () => {
    const url = APP_URL + (code ? '?inv=' + code : ''), txt = 'Treniram u Spotteru, besplatnoj aplikaciji za teretanu. Pridruži se: ' + url + (code ? ' (ako zatraži, pozivni kod je ' + code + ')' : '');
    if (navigator.share) { try { await navigator.share({title: 'Spotter', text: txt}); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(txt); toast('Poveznica kopirana'); } catch (e) { toast(url); }
  };
}
/* ---------- prehrana: ručni upis, osnovne namirnice, barkod (Open Food Facts) ---------- */
const MEALS = ['Doručak', 'Ručak', 'Večera', 'Međuobroci'];
const Food = {
  ok: false, days: {}, mine: [],
  on: () => (prof() || {}).foodOn !== false,
  async load(force) {
    if (this.ok && !force) return; if (this.busy) return this.busy;
    this.busy = (async () => { try { const [d, f] = await Promise.all([Store.list('food'), Store.list('foods')]); this.days = {}; d.filter(x => Cloud.isMine('food', x.id, x) && x.profile === S.pid).forEach(x => this.days[x.date] = x); this.mine = f.filter(x => Cloud.isMine('foods', x.id, x) && x.profile === S.pid); this.ok = true; } finally { this.busy = null; } })();
    return this.busy;
  },
  day(date) { return this.days[date] || {id: S.pid + '_' + date, profile: S.pid, date, items: []}; },
  async save(doc) { this.days[doc.date] = doc; const {id, ...rest} = doc; await Store.put('food', id, rest); },
  tot(it) { const m = it.u ? (it.g || 0) : (it.g || 0) / 100; return {k: (it.k || 0) * m, p: (it.p || 0) * m, c: (it.c || 0) * m, f: (it.f || 0) * m}; },
  sum(items) { return (items || []).reduce((a, it) => { const t = Food.tot(it); a.k += t.k; a.p += t.p; a.c += t.c; a.f += t.f; return a; }, {k: 0, p: 0, c: 0, f: 0}); },
  async addMine(o, how) { const id = 'fd_' + uid(), d = {profile: S.pid, t: Date.now(), ...o}; this.mine.push({id, ...d}); await Store.put('foods', id, d); if (o.code && !o.rcp) this.share(o, how); return {id, ...d}; },
  /* zajednička Spotter baza proizvoda s barkodom: samo podaci o proizvodu, bez toga tko ga je upisao ili jeo */
  shared: null, sharedP: null,
  loadShared() { if (this.shared) return Promise.resolve(this.shared); if (!this.sharedP) this.sharedP = (async () => { try { const {data, error} = await Cloud.sb.from('foods_shared').select('code,n,brand,k,p,c,f,pg,pn,uses').order('uses', {ascending: false}).limit(5000); if (error) throw error; this.shared = (data || []).map(x => ({...x, src: 's'})); } catch (e) { this.shared = []; this.sharedP = null; } return this.shared; })(); return this.sharedP; },
  share(o, how) { if (!Cloud.user || S.offline) return; const x = {code: o.code, n: o.n, brand: o.brand || '', k: o.k, p: o.p, c: o.c, f: o.f, pg: o.pg, pn: o.pn, src: how === 'off' ? 'off' : 'user', fix: how === 'fix'}; Cloud.sb.rpc('food_share', {o: x}).then(() => { if (this.shared) { const i = this.shared.findIndex(y => y.code === o.code); const y = {...x, uses: 1, src: 's'}; if (i < 0) this.shared.push(y); else if (how === 'fix') this.shared[i] = {...this.shared[i], ...y}; } }, () => {}); }
};
const fR = x => Math.round(x || 0);
const fx1 = v => v == null ? '?' : (+v).toLocaleString('hr-HR', {maximumFractionDigits: 1});
const fKc = x => fR(x).toLocaleString('hr-HR') + ' kcal';
/* tanki red na početnoj (widget „Prehrana”) */
function foodCard() {
  if (!Food.on() || !S.pid) return '';
  const p = prof(), G = p.foodG || {}, date = dstr(new Date()), t = Food.ok ? Food.sum(Food.day(date).items) : null, tr = Food.ok ? trainKcal(date) : 0;
  const fh0 = !p.foodHint && !isNewU() ? (ls.get('tl_fhint0', 0) || (ls.set('tl_fhint0', Date.now()), Date.now())) : 0;
  const hint = fh0 && Date.now() - fh0 < 5 * 864e5 ? `<div class="row" style="flex-wrap:nowrap;gap:8px;margin-top:8px;padding-top:8px;border-top:1px solid var(--line)"><span class="xs mut" style="flex:1">Novo: prehrana ima svoju karticu dolje. Početnu možeš urediti tako da pridržiš bilo koju karticu.</span><button class="btn sm" id="fdhint">U redu</button></div>` : '';
  const bar = (lb, v, g, u, col) => `<div class="fdb"><div class="lb">${lb}</div><div><b>${v != null ? fR(v).toLocaleString('hr-HR') : '–'}${u}</b>${g ? `<span class="mut"> / ${Number(g).toLocaleString('hr-HR')}</span>` : ''}</div>${g ? `<div class="fdbar" style="--c:${col}"><i style="width:${Math.min(100, (v || 0) / g * 100)}%"></i></div>` : ''}</div>`;
  return `<div class="card fdc"><div class="row" style="flex-wrap:nowrap;gap:10px"><button id="fdopen" style="flex:1;min-width:0;display:flex;align-items:center;gap:10px;background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer;text-align:left">${hic('food', 'var(--c-food)')}<b>Prehrana danas</b></button><button class="fdplus" id="fdq1" aria-label="Dodaj hranu">+</button></div><div class="fdrow">${bar('Kalorije', t ? t.k : null, G.kcal, '', 'var(--c-food)')}${bar('Proteini', t ? t.p : null, G.prot, ' g', 'var(--c-prog)')}</div>${tr ? `<div class="xs mut" style="margin-top:6px;font-weight:700">Potrošeno treningom ≈ ${fR(tr)} kcal</div>` : ''}${hint}</div>`;
}
const FD_IN = '#2fb36d', FD_TR = '#e5484d';
function trainKcal(date, kg) { kg = kg || myKg(); if (!kg) return 0; return myW().filter(w => wDate(w) === date).reduce((a, w) => a + wKcal(w, kg), 0); }
const mealNow = () => { const h = new Date().getHours(); if (h < 11) return 0; if (h < 16) return 1; if (h < 21) return 2; let has = true; try { has = Food.ok && Food.day(dstr(new Date())).items.some(it => (it.m || 0) === 2); } catch (e) {} return has ? 3 : 2; };
function bindFood() {
  const b = $('#fdopen'); if (b) b.onclick = () => foodModal(dstr(new Date()));
  const q = $('#fdq1'); if (q) q.onclick = async () => { if (!Food.ok) { try { await Food.load(); } catch (e) { toast('Nije se učitalo, provjeri signal'); return; } } foodAdd(dstr(new Date()), mealNow()); };
  const h = $('#fdhint'); if (h) h.onclick = async () => { const p = prof(); p.foodHint = true; await saveProf(p); render(); };
  if (Food.on() && !Food.ok && !Food.busy) Food.load().then(() => { if ((S.tab === 'train' || S.tab === 'food') && !$('#mod .sheet') && !(S.active && S.active.open)) render(); }, () => {});
}
/* prozori dodavanja nakon spremanja vraćaju na karticu Prehrana */
function foodModal(date) { S.foodDate = date || S.foodDate || dstr(new Date()); closeModal(); if (S.tab !== 'food') setTab('food'); else { render(); } }
function swGuard(x) { if (x._sw) { x._sw = 0; return true; } const w = x.closest('.swp.on'); if (w) { w.classList.remove('on'); x.style.transform = ''; return true; } return false; }
/* povuci redak ulijevo → tipka Obriši (kao u aplikacijama); dodir drugdje zatvara */
function swipeRows() {
  document.querySelectorAll('.swp').forEach(w => { const r = w.querySelector('.swr'); if (!r || r._swb) return; r._swb = 1; let x0 = 0, y0 = 0, dx = 0, mode = 0, base = 0;
    r.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dx = 0; mode = 0; base = w.classList.contains('on') ? -88 : w.classList.contains('onl') ? 88 : 0; document.querySelectorAll('.swp.on,.swp.onl').forEach(o => { if (o !== w) { o.classList.remove('on', 'onl'); o.querySelector('.swr').style.transform = ''; } }); }, {passive: true});
    r.addEventListener('touchmove', e => { const t = e.touches[0], ddx = t.clientX - x0, ddy = t.clientY - y0; if (!mode) mode = Math.abs(ddx) > 8 && Math.abs(ddx) > Math.abs(ddy) ? 1 : Math.abs(ddy) > 8 ? 2 : 0; if (mode !== 1) return; e.preventDefault(); dx = ddx; r.style.transition = 'none'; r.style.transform = `translateX(${Math.max(-120, Math.min(0, base + dx))}px)`; w.classList.toggle('dl', base + dx < 0); }, {passive: false});
    r.addEventListener('touchend', () => { r.style.transition = ''; if (mode !== 1) return; r._sw = 1; setTimeout(() => { r._sw = 0; }, 400); const v = base + dx, L = v < -44, Rr = false; w.classList.toggle('on', L); w.classList.toggle('onl', Rr); r.style.transform = L ? 'translateX(-88px)' : Rr ? 'translateX(88px)' : ''; if (L || Rr) ls.set('tl_swiped', true); });
  });
}
const MEAL_SH = [.25, .35, .3, .1], MEAL_IC = ['☕', '🍝', '🥗', '🍎'];
function fdMacroG(G) { return {p: G.prot || 0, c: G.carb || 0, f: G.fat || 0}; }
/* samo informativno (EFSA/WHO): ugljikohidrati 45–60 % kalorija, masti 20–35 % (najmanje ~0,6 g/kg); prijedlog: masti 30 %, UH ostatak nakon proteina */
function fdMacroHint(k, pr) { if (!(k >= 800)) return null; const f = Math.round(k * .3 / 9 / 5) * 5, pp = pr > 0 ? pr : 0; let c = pp ? (k - pp * 4 - f * 9) / 4 : k * .5 / 4; c = Math.round(Math.min(k * .6 / 4, Math.max(k * .45 / 4, c)) / 5) * 5; return {c, f, c1: Math.round(k * .45 / 4), c2: Math.round(k * .6 / 4), f1: Math.round(k * .2 / 9), f2: Math.round(k * .35 / 9)}; }
/* samo informativno (Manuel: cilj postavlja korisnik sam): Mifflin-St Jeor × 1,55 (trenira 3–5×), gubitak masnoće −15 %, masa +10 % */
function fdKcalHint(kg) { const B = S.basics || {}, a = ageOf(B.birth), h = num(B.height), p = prof() || {}; if (!kg || !a || !h || !B.sex) return null; const bmr = 10 * kg + 6.25 * h - 5 * a + (B.sex === 'f' || B.sex === 'z' || B.sex === 'ž' ? -161 : 5); const g = p.goal || 'keep', f = g === 'cut' ? .85 : g === 'mass' ? 1.1 : 1; return {k: Math.round(bmr * 1.55 * f / 50) * 50, g: (GOALS.find(x => x[0] === g) || GOALS[4])[1]}; }
function fdSummary(t, tr, G, kg) {
  const goal = G.kcal || 0, T = goal + tr, R = 70, L = 2 * Math.PI * R * .75, arc = (a, b, col, w) => b > a ? `<circle cx="90" cy="90" r="${R}" fill="none" stroke="${col}" stroke-width="${w || 14}" stroke-linecap="round" stroke-dasharray="${((b - a) * L).toFixed(1)} 999" stroke-dashoffset="${(-a * L).toFixed(1)}" transform="rotate(135 90 90)"/>` : '';
  let svg = arc(0, 1, 'var(--line)');
  if (goal) { const gEnd = goal / T, eat = Math.min(1, t.k / T); if (tr) svg += arc(gEnd, 1, FD_TR + '55'); svg += arc(0, eat, FD_IN); if (tr && t.k < T && eat > gEnd) svg += ''; }
  else if (t.k) svg += arc(0, 1, FD_IN);
  const rem = T - t.k, mid = goal ? `<b class="fsn">${fR(Math.abs(rem)).toLocaleString('hr-HR')}</b><span class="fsl">${rem >= 0 ? 'Preostalo' : 'Preko cilja'}</span>${tr && rem > 0 ? `<span class="fss">od toga ${fR(tr)} trening</span>` : ''}` : `<b class="fsn">${fR(t.k).toLocaleString('hr-HR')}</b><span class="fsl">Uneseno</span>`;
  const M = fdMacroG(G), mb = (l, v, g, c) => `<div class="fsm"><span class="xs">${l}</span><div class="fsb"><i style="width:${g ? Math.min(100, v / g * 100) : v > 0 ? 100 : 0}%;background:${c};opacity:${g ? 1 : .45}"></i></div><b class="xs">${fR(v)}${g ? ' / ' + g : ''} g</b></div>`;
  return `<div class="card fsc"><div class="fsr"><div class="fsv"><b>${fR(t.k).toLocaleString('hr-HR')}</b><span>Uneseno</span></div><div class="fsg"><svg viewBox="0 0 180 160" width="180" height="160" aria-hidden="true">${svg}</svg><div class="fsmid">${mid}</div></div><div class="fsv"><b style="color:${FD_TR}">${fR(tr)}</b><span>Trening</span></div></div>
  <div class="fsms">${mb('Ugljikohidrati', t.c, M.c, '#e0a21e')}${mb('Proteini', t.p, M.p, '#8b5cf6')}${mb('Masti', t.f, M.f, '#ef6a4b')}</div>${!goal ? '<p class="xs mut" style="margin:10px 0 0;text-align:center">Postavi cilj kalorija u „Ciljevi prehrane” i ovdje vidiš koliko ti je preostalo.</p>' : tr ? '<p class="xs mut" style="margin:8px 0 0;text-align:center"><i class="fsdot" style="background:' + FD_TR + '"></i> crveni dio luka su kalorije potrošene treningom</p>' : ''}</div>`;
}
function foodWeekSvg(end) {
  const kg = myKg(), D = []; for (let i = 6; i >= 0; i--) { const x = pdate(end); x.setDate(x.getDate() - i); const ds = dstr(x), dd = Food.days[ds]; D.push({ds, d: x, k: dd ? Food.sum(dd.items).k : 0, t: kg ? trainKcal(ds, kg) : 0}); }
  const mx = Math.max(500, ...D.map(x => Math.max(x.k, x.t))) * 1.1, W = 320, H = 150, bw = 14, gap = W / 7;
  const bars = D.map((x, i) => { const cx = gap * i + gap / 2, hk = x.k / mx * (H - 22), ht = x.t / mx * (H - 22);
    const tip = DAYF[x.d.getDay()] + ', ' + x.d.getDate() + '. ' + MONG[x.d.getMonth()] + ': uneseno ' + fKc(x.k) + (kg ? ' · trening ' + fKc(x.t) : '') + (x.k && kg ? ' · razlika ' + (x.k - x.t >= 0 ? '+' : '−') + fR(Math.abs(x.k - x.t)).toLocaleString('hr-HR') + ' kcal' : '');
    return `<g data-tip="${esc(tip)}" style="cursor:pointer"><rect x="${cx - gap / 2 + 2}" y="0" width="${gap - 4}" height="${H}" fill="transparent"/>${x.ds === S.foodDate ? `<rect x="${cx - gap / 2 + 3}" y="2" width="${gap - 6}" height="${H - 4}" rx="6" fill="currentColor" opacity=".05"/>` : ''}<rect x="${cx - bw - 1}" y="${H - 18 - hk}" width="${bw}" height="${hk}" rx="3" fill="${FD_IN}"/><rect x="${cx + 1}" y="${H - 18 - ht}" width="${bw}" height="${ht}" rx="3" fill="${FD_TR}"/><text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="11" fill="currentColor" opacity="${x.ds === S.foodDate ? 1 : .6}" font-weight="${x.ds === S.foodDate ? 700 : 400}">${DAYS[x.d.getDay()]}</text></g>`; }).join('');
  const nk = D.filter(x => x.k > 0);
  return `<div class="card"><div class="row" style="flex-wrap:nowrap"><b style="flex:1">Zadnjih 7 dana</b><span class="xs"><span style="color:${FD_IN}">■</span> uneseno <span style="color:${FD_TR}">■</span> trening</span></div><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;margin-top:8px" role="img" aria-label="Uneseno i potrošeno treningom zadnjih 7 dana">${bars}</svg><div class="xs mut" style="text-align:center;margin-top:2px">Dodirni stupac za brojke tog dana</div>
  ${nk.length ? `<p class="xs mut" style="margin:6px 0 0">Prosjek upisanih dana (${nk.length}): <b>${fKc(nk.reduce((a, x) => a + x.k, 0) / nk.length)}</b> uneseno${kg ? ' · trening u prosjeku ' + fKc(D.reduce((a, x) => a + x.t, 0) / 7) + ' dnevno' : ''}</p>` : ''}</div>`;
}
async function renderFood() {
  const date = S.foodDate = S.foodDate && S.foodDate <= dstr(new Date()) ? S.foodDate : dstr(new Date());
  if (!Food.ok) { $('#app').innerHTML = topBar('Prehrana') + '<div class="wrap"><p class="sm mut">Učitavam…</p></div>'; bindTop(); try { await Food.load(); } catch (e) { $('#app').innerHTML = topBar('Prehrana') + '<div class="wrap"><p class="sm">Prehrana se nije učitala. Provjeri signal.</p></div>'; bindTop(); return; } if (S.tab === 'food') render(); return; }
  const p = prof(), G = p.foodG || {}, doc = Food.day(date), t = Food.sum(doc.items), d = pdate(date), today = dstr(new Date()), kg = myKg(), tr = kg ? trainKcal(date, kg) : 0;
  const lbl = date === today ? 'Danas' : date === dstr(new Date(Date.now() - 864e5)) ? 'Jučer' : DAYF[d.getDay()] + ', ' + d.getDate() + '. ' + MONG[d.getMonth()];
  const bar = (v, g, c) => `<div style="height:8px;border-radius:5px;background:var(--line);overflow:hidden;margin-top:5px"><div style="height:100%;width:${g ? Math.min(100, v / g * 100) : 0}%;background:${c}"></div></div>`;
  const mx = Math.max(t.k, tr, G.kcal || 0, 1);
  const hb = (l, v, c, sub) => `<div style="margin-top:8px"><div class="row" style="flex-wrap:nowrap"><span class="sm" style="flex:1">${l}</span><b class="sm">${fKc(v)}</b></div><div style="height:12px;border-radius:6px;background:var(--line);overflow:hidden;margin-top:4px"><div style="height:100%;width:${v / mx * 100}%;background:${c};border-radius:6px"></div></div>${sub ? `<div class="xs mut" style="margin-top:3px">${sub}</div>` : ''}</div>`;
  S.foodOpen = S.foodOpen || {};
  const meals = MEALS.map((m, mi) => { const its = doc.items.map((it, i) => [it, i]).filter(([it]) => (it.m || 0) === mi); const s = Food.sum(its.map(x => x[0]));
    const ed = S.foodEdit, open = ed || S.foodOpen[mi], tg = 0, pr = its.length ? 1 : 0;
    const ring = `<svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="var(--line)" stroke-width="4"/>${pr ? `<circle cx="24" cy="24" r="21" fill="none" stroke="${FD_IN}" stroke-width="4"/>` : ''}<text x="24" y="31" text-anchor="middle" font-size="20">${MEAL_IC[mi]}</text></svg>`;
    const list = its.length ? `<div class="sgrp fmi">${its.map(([it, i]) => `${ed ? `<div class="mi fded"><button class="fdx" data-fdx="${i}" aria-label="Ukloni ${esc(it.n)}">−</button>` : `<div class="swp"><button class="swdel" data-fdx="${i}" tabindex="-1">Obriši</button><button class="mi swr" data-fit="${i}">`}<span class="l">${esc(it.n)}<span class="exen">${it.q ? '' : (it.u ? fx1(it.g) + (it.r ? ' porc.' : ' kom') : fR(it.g) + ' g') + ' · '}${fR(Food.tot(it).p)} g proteina</span></span><span class="r">${fR(Food.tot(it).k)} kcal</span>${ed ? '</div>' : '</button></div>'}`).join('')}${ed ? `<button class="btn sm" data-fclr="${mi}" style="color:var(--fail);margin:8px 0 2px">Ukloni sve iz obroka</button>` : ''}</div>` : '';
    return `<div class="fmc${open ? ' op' : ''}"><div class="fmh"><button class="fmt" data-fopen="${mi}" aria-expanded="${!!open}">${ring}<span class="fmx"><b>${m} <span aria-hidden="true">›</span></b><span class="fmk">${fR(s.k)}${tg ? ' / ' + tg : ''} kcal</span>${its.length && !open ? `<span class="fmp">${esc(its.map(([it]) => it.n).join(', '))}</span>` : !its.length ? '<span class="fmp">Ništa upisano</span>' : ''}</span></button><button class="fmplus" data-fadd="${mi}" aria-label="Dodaj u ${m.toLowerCase()}">+</button></div>${open ? list : ''}</div>`; }).join('');
  $('#app').innerHTML = topBar('Prehrana', 'food') + `<div class="wrap"><div class="row" style="flex-wrap:nowrap;margin-bottom:10px"><button class="btn sm" id="fdprev" aria-label="Dan prije">‹</button><b style="flex:1;text-align:center">${lbl}</b><button class="btn sm" id="fdnext" aria-label="Dan poslije"${date >= today ? ' disabled' : ''}>›</button></div>
  ${fdSummary(t, tr, G, kg)}
  ${!doc.items.length && Food.day(dstr(new Date(pdate(date).getTime() - 864e5))).items.length ? `<button class="btn w" id="fdcopy" style="margin-top:12px">↻ Kopiraj cijeli jučerašnji dan (${fKc(Food.sum(Food.day(dstr(new Date(pdate(date).getTime() - 864e5))).items).k)})</button>` : ''}
  ${doc.items.length && !ls.get('tl_swiped', false) ? '<p class="xs mut" style="margin:12px 0 -2px;text-align:center">Otvori obrok: dodir na stavku je uređivanje, povuci je ulijevo za brisanje</p>' : ''}
  ${meals}
  <div style="margin-top:16px">${foodWeekSvg(date)}</div>
  <button class="btn" id="fdgoal" style="width:100%;margin-top:4px">Ciljevi prehrane</button>
  <p class="xs mut" style="margin:10px 0 0">Vrijednosti su okvirne. Prehranu vidiš samo ti, ni partner ni tim.</p></div>`;
  bindTop();
  $('#fdprev').onclick = () => { const x = pdate(date); x.setDate(x.getDate() - 1); S.foodDate = dstr(x); S.foodEdit = false; render(); };
  $('#fdnext').onclick = () => { const x = pdate(date); x.setDate(x.getDate() + 1); if (dstr(x) <= today) { S.foodDate = dstr(x); S.foodEdit = false; render(); } };
  document.querySelectorAll('[data-fadd]').forEach(x => x.onclick = () => foodAdd(date, +x.dataset.fadd));
  document.querySelectorAll('[data-fit]').forEach(x => x.onclick = () => { if (x._sw) { x._sw = 0; return; } if (x.closest('.swp.on,.swp.onl')) { x.closest('.swp').classList.remove('on', 'onl'); x.style.transform = ''; return; } const i = +x.dataset.fit; foodAmount(doc.items[i], date, doc.items[i].m || 0, i); });
  document.querySelectorAll('[data-fed]').forEach(x => x.onclick = () => { const i = +x.dataset.fed; foodAmount(doc.items[i], date, doc.items[i].m || 0, i); });
  swipeRows();
  const fe = $('#fdedit'); if (fe) fe.onclick = () => { S.foodEdit = !S.foodEdit; render(); };
  document.querySelectorAll('[data-fopen]').forEach(x => x.onclick = () => { const mi = +x.dataset.fopen; S.foodOpen[mi] = !S.foodOpen[mi]; render(); });
  const fdRm = async (keep, msg) => { const old = Food.day(date).items.slice(); await Food.save({...Food.day(date), items: old.filter(keep)}); if (!Food.day(date).items.length) S.foodEdit = false; render(); undoToast(msg, async () => { await Food.save({...Food.day(date), items: old}); render(); }); };
  document.querySelectorAll('[data-fdx]').forEach(x => x.onclick = () => { const i = +x.dataset.fdx, it = doc.items[i]; fdRm((_, k) => k !== i, 'Uklonjeno: ' + it.n); });
  document.querySelectorAll('[data-fclr]').forEach(x => x.onclick = () => { const mi = +x.dataset.fclr; fdRm(it => (it.m || 0) !== mi, 'Uklonjeno: ' + MEALS[mi].toLowerCase()); });
  $('#fdgoal').onclick = () => foodGoals(true);
  const cp = $('#fdcopy'); if (cp) cp.onclick = async () => { const y = Food.day(dstr(new Date(pdate(date).getTime() - 864e5))).items; await Food.save({...doc, items: y.map(it => ({...it, t: Date.now()}))}); Usage.hit('food_repeat'); toast('Kopiran jučerašnji dan'); render(); };
}
const fNorm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
function foodAdd(date, meal, q) {
  q = q || '';
  const recent = []; const seen = new Set(); const lastOf = {}; Object.values(Food.days).sort((a, b) => b.date < a.date ? -1 : 1).forEach(d => (d.items || []).slice().reverse().forEach(it => { if (!lastOf[it.n]) lastOf[it.n] = it; if (!seen.has(it.n) && recent.length < 8) { seen.add(it.n); recent.push({n: it.n, k: it.k, p: it.p, c: it.c, f: it.f, pg: it.pg, pn: it.pn, u: it.u, src: 'r'}); } }));
  const base = FOODS.map(x => ({n: x[0], k: x[1], p: x[2], c: x[3], f: x[4], pn: x[8] ? '' : x[5], pg: x[8] ? 0 : x[6], a: x[7] || '', u: x[8] ? 1 : 0, px: x[9] || null, src: 'b'})); let off = null, offQ = '';
  const mine = Food.mine.map(x => ({...x, src: 'm'}));
  const favs = ((prof() || {}).foodFav || []).map(x => ({...x, src: 'f'}));
  const list = () => { const ql = fNorm(q.trim()); if (!ql) return [...favs.map(x => [x, '★ Favoriti']), ...recent.filter(x => !favs.some(f => f.n === x.n)).map(x => [x, 'Nedavno']), ...mine.filter(x => x.rcp).slice(-10).reverse().map(x => [x, 'Moja jela']), ...mine.filter(x => !x.rcp).slice(-10).reverse().map(x => [x, 'Moje namirnice'])];
    const words = ql.split(/\s+/); const hit = x => words.every(w => fNorm(x.n + ' ' + (x.brand || '') + ' ' + (x.a || '')).includes(w));
    return [...favs.filter(hit).map(x => [x, '★ Favoriti']), ...mine.filter(hit).map(x => [x, x.rcp ? 'Moja jela' : 'Moje namirnice']), ...base.map(x => [x, hit(x) ? (words.every(w => fNorm(x.n).includes(w)) ? 2 : 1) : 0]).filter(z => z[1]).sort((a, b) => b[1] - a[1]).map(z => [z[0], 'Namirnice i jela']).slice(0, 40), ...(Food.shared || []).filter(x => hit(x) && !mine.some(m => m.code === x.code)).slice(0, 15).map(x => [x, 'Proizvodi (upisali korisnici Spottera)']), ...(off && offQ === q ? off.map(x => [x, 'Proizvodi iz trgovina']) : [])]; };
  const rows = () => { let last = ''; const L = list(); const more = q.trim().length >= 3 && !(off && offQ === q) ? `<button class="btn" id="fdoff" style="width:100%;margin-top:12px">Traži „${esc(q.trim())}” među proizvodima iz trgovina</button>` : (off && offQ === q && !off.length ? '<p class="xs mut">U bazi proizvoda nema rezultata.</p>' : '');
    if (!L.length) return `<p class="sm mut">${q ? 'Nema toga među namirnicama i jelima. Pokušaj drugu riječ ili tipkom „Ručni upis” gore dodaj „' + esc(q.trim()) + '” kao svoje jelo; drugi put će biti u Mojim namirnicama.' : 'Pretraži namirnicu ili jelo, ili skeniraj barkod.'}</p>` + more;
    return L.map(([x, g], i) => { const h = g !== last ? `<div class="sec">${g}</div>` : ''; last = g; const lq = (g === 'Nedavno' || g === '★ Favoriti') && lastOf[x.n]; return h + `<div class="fqr"><button class="mi" data-fpick="${i}"><span class="l">${esc(x.n)}${x.brand || x.pn ? `<span class="exen">${esc([x.brand, x.pn && x.pg ? x.pn + ' = ' + fR(x.pg) + ' g' : ''].filter(Boolean).join(' · '))}</span>` : ''}</span><span class="r">${lq ? fR(Food.tot(lq).k) + ' kcal' : fR(x.k) + ' kcal / ' + (x.u ? 'kom' : '100 g')}</span></button>${lq ? `<button class="fqa" data-fqa="${i}" aria-label="Dodaj ${esc(x.n)}, ${lq.q ? '' : (lq.u ? fx1(lq.g) + ' kom' : fR(lq.g) + ' g')} kao prošli put">+</button>` : ''}</div>`; }).join('') + more; };
  const yd = (() => { const x = pdate(date); x.setDate(x.getDate() - 1); return Food.day(dstr(x)).items.filter(it => (it.m || 0) === meal); })();
  modal('Dodaj hranu', `<div class="seg fdml" role="tablist" aria-label="Obrok">${MEALS.map((m, i) => `<button data-fml="${i}" role="tab" aria-selected="${i === meal}" class="${i === meal ? 'on' : ''}">${m}</button>`).join('')}</div><input id="fdq" placeholder="Traži, npr. piletina, riža, jogurt" value="${esc(q)}" autocomplete="off" style="width:100%">
  <div class="row" style="margin:10px 0 4px;flex-wrap:nowrap"><button class="btn p" id="fdscan" style="flex:1">Skeniraj barkod</button><button class="btn" id="fdman" style="flex:1">Ručni upis</button></div>
  <div class="row" style="margin:6px 0 4px;gap:6px">${yd.length ? `<button class="btn sm" id="fdyd">↻ Kao jučer (${fR(Food.sum(yd).k)} kcal)</button>` : ''}<button class="btn sm" id="fdqk">Brzi unos</button><button class="btn sm" id="fdrc">+ Moje jelo</button></div>
  <div id="fdres">${rows()}</div>`, b => { b.closest('.sheet').classList.add('tall');
    const bindRows = () => { b.querySelectorAll('[data-fqa]').forEach(x => x.onclick = async () => { const it = list()[+x.dataset.fqa][0], L = lastOf[it.n]; if (!L) return; const {m, t, ...rest} = L; const doc = Food.day(date); await Food.save({...doc, items: [...doc.items, {...rest, m: meal, t: Date.now()}]}); Usage.hit('food_quickadd'); x.textContent = '✓'; x.disabled = true; toast('Dodano: ' + it.n + ' · ' + fR(Food.tot(L).k) + ' kcal'); if (S.tab === 'food') renderFood(); }); b.querySelectorAll('[data-fpick]').forEach(x => x.onclick = async () => { let it = list()[+x.dataset.fpick][0]; if (it.src === 'o' || it.src === 's') { const have = Food.mine.find(y => y.code === it.code); it = have || await Food.addMine(Object.fromEntries(Object.entries({n: it.n, brand: it.brand, k: it.k, p: it.p, c: it.c, f: it.f, pg: it.pg, pn: it.pn, code: it.code}).filter(([, v]) => v != null && v !== '')), it.src === 's' ? 'use' : 'off'); } foodAmount({n: it.n, k: it.k, p: it.p, c: it.c, f: it.f, pg: it.pg, pn: it.pn, code: it.code, u: it.u, rcp: it.rcp, src: it.src}, date, meal); });
      const ob = b.querySelector('#fdoff'); if (ob) ob.onclick = async () => { ob.disabled = true; ob.textContent = 'Tražim…'; const qq = q; const r = await offSearch(qq.trim()); if (r === null) { toast('Nema veze s bazom proizvoda'); ob.disabled = false; ob.textContent = 'Pokušaj ponovno'; return; } if (q !== qq) return; off = r; offQ = qq; b.querySelector('#fdres').innerHTML = rows(); bindRows(); }; };
    const inp = b.querySelector('#fdq'); inp.oninput = () => { q = inp.value; b.querySelector('#fdres').innerHTML = rows(); bindRows(); };
    if (!Food.shared) Food.loadShared().then(() => { const r = b.querySelector('#fdres'); if (r && r.isConnected && q.trim()) { r.innerHTML = rows(); bindRows(); } });
    bindRows();
    b.querySelectorAll('[data-fml]').forEach(x => x.onclick = () => { if (+x.dataset.fml !== meal) foodAdd(date, +x.dataset.fml, (b.querySelector('#fdq') || {}).value || ''); });
    b.querySelector('#fdscan').onclick = () => foodScan(date, meal);
    b.querySelector('#fdman').onclick = () => foodManual(date, meal, '', q);
    const y = b.querySelector('#fdyd'); if (y) y.onclick = async () => { const doc = Food.day(date); await Food.save({...doc, items: [...doc.items, ...yd.map(it => ({...it, m: meal, t: Date.now()}))]}); Usage.hit('food_repeat'); toast('Dodano kao jučer: ' + fKc(Food.sum(yd).k)); foodModal(date); };
    b.querySelector('#fdqk').onclick = () => foodQuick(date, meal);
    b.querySelector('#fdrc').onclick = () => recipeModal(date, meal);
  });
}
function foodQuick(date, meal) {
  modal('Brzi unos', `<p class="xs mut" style="margin-top:0">Samo brojke, bez traženja. Naziv nije obavezan.</p>
  <label class="sm">Naziv</label><input id="qkn" placeholder="npr. Ručak u restoranu" style="width:100%">
  <div class="g" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px"><div><label class="xs">Kalorije (kcal)</label><input id="qkk" inputmode="decimal" style="width:100%"></div><div><label class="xs">Proteini (g), nije obavezno</label><input id="qkp" inputmode="decimal" style="width:100%"></div></div>
  <button class="btn p" id="qkok" style="width:100%;margin-top:14px">Dodaj</button><button class="btn" id="qkbk" style="width:100%;margin-top:8px">Natrag</button>`, b => {
    b.querySelector('#qkbk').onclick = () => foodAdd(date, meal);
    b.querySelector('#qkok').onclick = async () => { const k = num(b.querySelector('#qkk').value), p = num(b.querySelector('#qkp').value) || 0; if (k == null || k <= 0 || k > 5000) { toast('Upiši kalorije između 1 i 5000'); return; } if (p < 0 || p > 400) { toast('Proteini između 0 i 400 g'); return; }
      const doc = Food.day(date); await Food.save({...doc, items: [...doc.items, {n: b.querySelector('#qkn').value.trim() || 'Brzi unos', g: 1, u: 1, q: 1, k, p, c: 0, f: 0, m: meal, t: Date.now()}]}); Usage.hit('food_quick'); toast('Dodano: ' + fKc(k)); foodModal(date); };
    setTimeout(() => b.querySelector('#qkk').focus(), 50);
  });
}
/* Moje jelo: recept od sastojaka, sprema se u Moje namirnice kao vrijednost po porciji */
function recipeModal(date, meal, R) {
  R = R || S.rcp || {n: '', por: 2, it: []}; S.rcp = R; let q = '';
  const base = FOODS.map(x => ({n: x[0], k: x[1], p: x[2], c: x[3], f: x[4], pg: x[8] ? 0 : x[6], a: x[7] || '', u: x[8] ? 1 : 0})).concat(Food.mine.filter(x => !x.rcp));
  const tot = () => Food.sum(R.it);
  const hits = () => { const ql = fNorm(q.trim()); if (ql.length < 2) return []; const w = ql.split(/\s+/); return base.filter(x => w.every(v => fNorm(x.n + ' ' + (x.a || '')).includes(v))).slice(0, 8); };
  const draw = () => { const t = tot(), pp = Math.max(1, R.por || 1);
    $('#mb').innerHTML = `<label class="sm">Naziv jela</label><input id="rcn" value="${esc(R.n)}" placeholder="npr. Moj paprikaš" style="width:100%">
    <div class="sec">Sastojci (cijeli lonac ili tava)</div>${R.it.length ? `<div class="sgrp">${R.it.map((x, i) => `<div class="mi" style="cursor:default"><span class="l">${esc(x.n)}<span class="exen">${fR(Food.tot(x).k)} kcal</span></span><input data-rg="${i}" inputmode="decimal" value="${x.u ? fx1(x.g) : fR(x.g)}" style="width:64px;text-align:right"><span class="xs mut" style="margin:0 6px">${x.u ? 'kom' : 'g'}</span><button class="btn sm" data-rx="${i}" aria-label="Ukloni">×</button></div>`).join('')}</div>` : '<p class="xs mut">Dodaj sastojke tražilicom ispod.</p>'}
    <input id="rcq" placeholder="+ Dodaj sastojak, npr. svinjetina, luk, ulje" autocomplete="off" style="width:100%;margin-top:8px"><div id="rch"></div>
    <div class="row" style="flex-wrap:nowrap;margin-top:12px;gap:10px"><span class="sm" style="flex:1">Broj porcija iz ovoga</span><button class="btn sm" id="rcm">−</button><b id="rcpv" style="min-width:24px;text-align:center">${pp}</b><button class="btn sm" id="rcpl">+</button></div>
    <div class="card" style="text-align:center;margin-top:10px"><div class="xs mut">Jedna porcija</div><b style="font-size:24px">${fKc(t.k / pp)}</b><div class="sm mut">${fR(t.p / pp)} g proteina · ${fR(t.c / pp)} g UH · ${fR(t.f / pp)} g masti</div></div>
    <button class="btn p" id="rcok" style="width:100%;margin-top:12px">Spremi jelo</button><button class="btn" id="rcbk" style="width:100%;margin-top:8px">Natrag</button>`;
    const b = $('#mb');
    b.querySelector('#rcn').oninput = e => { R.n = e.target.value; };
    b.querySelectorAll('[data-rg]').forEach(x => x.onchange = () => { const v = num(x.value); if (v > 0) { R.it[+x.dataset.rg].g = v; draw(); } });
    b.querySelectorAll('[data-rx]').forEach(x => x.onclick = () => { R.it.splice(+x.dataset.rx, 1); draw(); });
    const qi = b.querySelector('#rcq'), sh = () => { b.querySelector('#rch').innerHTML = hits().map((x, i) => `<button class="mi" data-rh="${i}"><span class="l">${esc(x.n)}</span><span class="r">+ ${x.u ? '1 kom' : fR(x.pg || 100) + ' g'}</span></button>`).join(''); b.querySelectorAll('[data-rh]').forEach(y => y.onclick = () => { const x = hits()[+y.dataset.rh]; R.it.push({n: x.n, k: x.k, p: x.p, c: x.c, f: x.f, u: x.u, g: x.u ? 1 : (x.pg || 100)}); q = ''; draw(); setTimeout(() => { const z = $('#rcq'); if (z) z.focus(); }, 30); }); };
    qi.oninput = () => { q = qi.value; sh(); };
    b.querySelector('#rcm').onclick = () => { R.por = Math.max(1, (R.por || 1) - 1); draw(); }; b.querySelector('#rcpl').onclick = () => { R.por = Math.min(30, (R.por || 1) + 1); draw(); };
    b.querySelector('#rcbk').onclick = () => { S.rcp = null; foodAdd(date, meal); };
    b.querySelector('#rcok').onclick = async () => { if (!R.n.trim()) { toast('Upiši naziv jela'); return; } if (!R.it.length) { toast('Dodaj barem jedan sastojak'); return; }
      const t = tot(), pp = Math.max(1, R.por || 1), rd = v => Math.round(v / pp * 10) / 10;
      const o = await Food.addMine({n: R.n.trim(), k: rd(t.k), p: rd(t.p), c: rd(t.c), f: rd(t.f), u: 1, rcp: R.it.map(x => ({n: x.n, g: x.g, u: x.u ? 1 : 0})), por: pp}); S.rcp = null; Usage.hit('food_recipe'); toast('Jelo spremljeno u Moja jela'); foodAmount(o, date, meal); };
  };
  modal('Moje jelo', ''); draw();
}
function foodAmount(src, date, meal, edit) {
  const isEd = edit != null, U = !!src.u; let g = isEd ? src.g : U ? 1 : (src.pg || 100), m = meal;
  /* veličina i broj komada / kriški (voće, povrće, narezak) */
  const SZ = !U && typeof FOOD_SIZES !== 'undefined' ? FOOD_SIZES[src.n] : null, SL = SZ ? (SZ[0] === 'kriška' ? ['tanka', 'obična', 'debela'] : ['mala', 'srednja', 'velika']) : null;
  let si = 1, cnt = 1; if (SZ) { if (isEd) { si = 1; cnt = Math.round(g / SZ[1][1] * 4) / 4 || 1; } else { cnt = 1; g = SZ[1][1]; } }
  const szTxt = () => `<b>${fx1(cnt)}</b> × ${SL[si]}${SZ[0] === 'kriška' ? ' kriška' : ''} = ${fR(g)} g`;
  const calc = () => { const t = Food.tot({...src, g}); return `<div class="card" style="text-align:center"><b style="font-size:26px">${fKc(t.k)}</b><div class="sm mut">${fR(t.p)} g proteina · ${fR(t.c)} g UH · ${fR(t.f)} g masti</div></div>`; };
  const myP = (((prof() || {}).foodPort) || {})[src.n], extra = (src.px || (FOODS.find(x => x[0] === src.n) || [])[9] || []);
  const chips = U ? [['1 kom', 1], ['2 kom', 2], ['pola', 0.5]] : [myP ? ['Moja porcija · ' + fR(myP) + ' g', myP] : null, src.pg ? [(src.pn || '1 porcija') + ' · ' + fR(src.pg) + ' g', src.pg] : null, ...extra.map(([l, v]) => [l + ' · ' + fR(v) + ' g', v]), src.pg && !extra.length ? ['2 × ' + (src.pn || 'porcija').replace(/^1 /, ''), src.pg * 2] : null, ['100 g', 100], ['50 g', 50]].filter(Boolean);
  const step = U ? 1 : (src.pg || 0), sNm = U ? (src.rcp ? 'porcija' : 'kom') : (src.pn || 'porcija').replace(/^1 ?(× ?)?/, '');
  const stepTxt = () => { const n = g / step; return U ? `<b>${fx1(n)}</b> ${sNm}` : `<b>${fx1(n)}</b> × ${esc(sNm)} = ${fR(g)} g`; };
  modal(src.n, `<p class="xs mut" style="margin-top:0">${U ? (src.rcp ? 'Za 1 porciju' : 'Za 1 komad') : 'Na 100 g'}: ${fR(src.k)} kcal · ${fx1(src.p)} g proteina · ${fx1(src.c)} g UH · ${fx1(src.f)} g masti${src.src === 'b' && /^(McDonald|Mlinar|Čakovečki)/.test(src.n) ? '<br>Prema podacima proizvođača, prosinac 2026.' : ''}</p>
  <button class="btn sm" id="fdfav" style="margin:-4px 0 10px">${((prof() || {}).foodFav || []).some(x => x.n === src.n) ? '★ U favoritima' : '☆ Dodaj u favorite'}</button><br>
  <label class="sm">Količina (${U ? (src.rcp ? 'porcija' : 'komada') : 'g'})</label><input id="fdg" inputmode="decimal" value="${U ? fx1(g) : fR(g)}" style="width:100%;font-size:20px">
  ${SZ ? `<div class="sm" style="margin:10px 0 4px">Veličina</div><div class="seg">${SZ[1].map((v, i) => `<button class="${i === si ? 'on' : ''}" data-fsz="${i}" style="line-height:1.15">${SL[i]}<br><span class="xs" style="opacity:.75">${v} g</span></button>`).join('')}</div>
  <div class="row" style="flex-wrap:nowrap;align-items:center;gap:10px;margin:10px 0 6px"><button class="btn" id="fzmi" style="min-width:48px;font-size:20px" aria-label="Manje">−</button><span id="fzst" class="sm" style="flex:1;text-align:center">${szTxt()}</span><button class="btn" id="fzpl" style="min-width:48px;font-size:20px" aria-label="Više">+</button></div>
  <div class="row" style="gap:6px;margin:0 0 8px">${(SZ[0] === 'kriška' ? [1, 2, 3, 4, 5] : [0.25, 0.5, 0.75, 1, 2]).map(v => `<button class="btn sm" data-fcn="${v}">${v === 0.25 ? '¼' : v === 0.5 ? '½' : v === 0.75 ? '¾' : v}</button>`).join('')}</div>` : `<div class="row" style="gap:6px;margin:8px 0">${chips.map(([l, v]) => `<button class="btn sm" data-fg="${v}">${esc(l)}</button>`).join('')}</div>`}${U || SZ ? '' : `<button class="btn sm" id="fdmyp" style="margin:-2px 0 8px">${myP ? '↻ Spremi ovu količinu kao moju porciju' : '＋ Spremi ovu količinu kao moju porciju'}</button>`}
  ${step && !SZ ? `<div class="row" style="flex-wrap:nowrap;align-items:center;gap:10px;margin:4px 0 8px"><button class="btn" id="fdmi" style="min-width:48px;font-size:20px" aria-label="Jedna manje">−</button><span id="fdst" class="sm" style="flex:1;text-align:center">${stepTxt()}</span><button class="btn" id="fdpl" style="min-width:48px;font-size:20px" aria-label="Još jedna">+</button></div>` : ''}
  <div class="seg" style="margin:6px 0 10px">${MEALS.map((x, i) => `<button class="${i === m ? 'on' : ''}" data-fm="${i}">${x}</button>`).join('')}</div>
  <div id="fdcalc">${calc()}</div>
  <button class="btn p" id="fdok" style="width:100%;margin-top:12px">${isEd ? 'Spremi' : 'Dodaj'}</button>${isEd ? '<button class="btn" id="fddel" style="width:100%;margin-top:8px;color:var(--fail)">Ukloni</button>' : '<button class="btn" id="fdbk" style="width:100%;margin-top:8px">Natrag</button>'}`, b => {
    { const mp = b.querySelector('#fdmyp'); if (mp) mp.onclick = async () => { const v = num(b.querySelector('#fdg').value); if (!(v > 0)) return toast('Upiši količinu u gramima'); const p = prof(); p.foodPort = Object.assign({}, p.foodPort || {}, {[src.n]: Math.round(v)}); await saveProf(p); toast('Moja porcija za „' + src.n + '”: ' + Math.round(v) + ' g'); mp.textContent = '✓ Spremljeno kao moja porcija'; }; }
    const inp = b.querySelector('#fdg'), up = () => { b.querySelector('#fdcalc').innerHTML = calc(); const st = b.querySelector('#fdst'); if (st) st.innerHTML = stepTxt(); };
    const bump = d => { const max = U ? 50 : 5000, n = Math.round(g / step * 100) / 100; let k = d > 0 ? Math.floor(n + 1e-6) + 1 : Math.ceil(n - 1e-6) - 1; if (k < 1) { if (d < 0 && n > 0.5 + 1e-6 && U) k = 0.5; else return; } const v = Math.round(k * step * 100) / 100; if (v > max) return; g = v; inp.value = U ? fx1(g) : fR(g); up(); };
    const pl = b.querySelector('#fdpl'), mi = b.querySelector('#fdmi'); if (pl) pl.onclick = () => bump(1); if (mi) mi.onclick = () => bump(-1);
    inp.oninput = () => { const v = num(inp.value); g = v != null && v >= 0 ? v : 0; up(); };
    b.querySelectorAll('[data-fg]').forEach(x => x.onclick = () => { g = +x.dataset.fg; inp.value = U ? fx1(g) : fR(g); up(); });
    if (SZ) { const set = () => { g = Math.round(cnt * SZ[1][si] * 10) / 10; inp.value = fR(g); up(); b.querySelector('#fzst').innerHTML = szTxt(); b.querySelectorAll('[data-fsz]').forEach(y => y.classList.toggle('on', +y.dataset.fsz === si)); };
      b.querySelectorAll('[data-fsz]').forEach(x => x.onclick = () => { si = +x.dataset.fsz; set(); });
      b.querySelectorAll('[data-fcn]').forEach(x => x.onclick = () => { cnt = +x.dataset.fcn; set(); });
      const st = SZ[0] === 'kriška' ? 1 : 0.5; b.querySelector('#fzpl').onclick = () => { if (cnt < 40) { cnt = Math.round((cnt < 1 && st === 0.5 ? (cnt < 0.5 ? 0.5 : 1) : cnt + st) * 4) / 4; set(); } };
      b.querySelector('#fzmi').onclick = () => { const n = cnt > 1 ? cnt - st : cnt > 0.5 ? 0.5 : cnt > 0.25 ? 0.25 : cnt; if (n !== cnt) { cnt = Math.round(n * 4) / 4; set(); } };
      inp.addEventListener('input', () => { cnt = Math.round(g / SZ[1][si] * 100) / 100; b.querySelector('#fzst').innerHTML = szTxt(); }); }
    b.querySelectorAll('[data-fm]').forEach(x => x.onclick = () => { m = +x.dataset.fm; b.querySelectorAll('[data-fm]').forEach(y => y.classList.toggle('on', y === x)); });
    b.querySelector('#fdok').onclick = async () => {
      if (!(g > 0) || g > (U ? 50 : 5000)) { toast(U ? 'Upiši broj komada između 0,1 i 50' : 'Upiši količinu između 1 i 5000 g'); return; }
      const doc = Food.day(date), it = {n: src.n, g, k: src.k, p: src.p, c: src.c, f: src.f, m, t: isEd ? src.t : Date.now()}; if (U) it.u = 1; if (src.rcp) it.r = 1; if (src.pg) { it.pg = src.pg; it.pn = src.pn; } if (src.code) it.code = src.code;
      const items = doc.items.slice(); if (isEd) items[edit] = it; else items.push(it);
      await Food.save({...doc, items}); Usage.hit('food'); toast(isEd ? 'Spremljeno' : 'Dodano: ' + fKc(Food.tot(it).k)); foodModal(date);
    };
    const del = b.querySelector('#fddel'); if (del) del.onclick = async () => { const doc = Food.day(date), old = doc.items.slice(); await Food.save({...doc, items: doc.items.filter((_, i) => i !== edit)}); foodModal(date); undoToast('Uklonjeno: ' + src.n, async () => { await Food.save({...Food.day(date), items: old}); render(); }); };
    const bk = b.querySelector('#fdbk'); if (bk) bk.onclick = () => foodAdd(date, meal);
    b.querySelector('#fdfav').onclick = async () => { const p = prof(); const F = (p.foodFav || []).filter(x => x.n !== src.n); const on = F.length === (p.foodFav || []).length; if (on) F.unshift(Object.fromEntries(Object.entries({n: src.n, k: src.k, p: src.p, c: src.c, f: src.f, pg: src.pg, pn: src.pn, u: src.u ? 1 : 0}).filter(([, v]) => v != null && v !== ''))); p.foodFav = F.slice(0, 30); await saveProf(p); b.querySelector('#fdfav').textContent = on ? '★ U favoritima' : '☆ Dodaj u favorite'; toast(on ? 'Dodano u favorite' : 'Maknuto iz favorita'); };
    setTimeout(() => { inp.focus(); inp.select(); }, 50);
  });
}
function foodManual(date, meal, code, name, pre) {
  pre = pre || {};
  const f = (id, l, v) => `<div><label class="xs">${l}</label><input id="${id}" inputmode="decimal" value="${v ?? ''}" style="width:100%"></div>`;
  modal('Ručni upis namirnice', `${code ? `<p class="sm" style="margin-top:0">Barkod <b>${esc(code)}</b> nije pronađen u bazi. Upiši podatke s etikete (vrijednosti na 100 g) i drugi put će se prepoznati odmah.</p>` : '<p class="xs mut" style="margin-top:0">Vrijednosti na 100 g, kao na etiketi. Namirnica se sprema u Moje namirnice.</p>'}
  <label class="sm">Naziv</label><input id="fmn" value="${esc(name || pre.n || '')}" style="width:100%">
  <div class="g" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px">${f('fmk', 'Kalorije (kcal)', pre.k)}${f('fmp', 'Proteini (g)', pre.p)}${f('fmc', 'Ugljikohidrati (g)', pre.c)}${f('fmf', 'Masti (g)', pre.f)}</div>
  <div class="g" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px">${f('fmpg', 'Porcija (g), nije obavezno', pre.pg)}<div><label class="xs">Naziv porcije</label><input id="fmpn" placeholder="npr. 1 pločica" value="${esc(pre.pn || '')}" style="width:100%"></div></div>
  <button class="btn p" id="fmok" style="width:100%;margin-top:14px">Dalje</button><button class="btn" id="fmbk" style="width:100%;margin-top:8px">Natrag</button>`, b => {
    b.querySelector('#fmbk').onclick = () => foodAdd(date, meal);
    b.querySelector('#fmok').onclick = async () => {
      const n = b.querySelector('#fmn').value.trim(), v = id => num(b.querySelector('#' + id).value), k = v('fmk'), p = v('fmp') || 0, c = v('fmc') || 0, fa = v('fmf') || 0, pg = v('fmpg');
      if (!n) { toast('Upiši naziv'); return; } if (k == null || k < 0 || k > 900) { toast('Kalorije na 100 g moraju biti između 0 i 900'); return; }
      if ([p, c, fa].some(x => x < 0 || x > 100)) { toast('Proteini, UH i masti na 100 g moraju biti između 0 i 100'); return; }
      const o = {n, k, p, c, f: fa}; if (pg > 0 && pg <= 2000) { o.pg = pg; o.pn = b.querySelector('#fmpn').value.trim() || '1 porcija'; } if (code) o.code = code;
      await Food.addMine(o, 'fix'); foodAmount(o, date, meal);
    };
  });
}
/* barkod: ugrađeni BarcodeDetector (Android Chrome) ili ZXing (WebAssembly, vendor/) */
async function bcDetector() {
  const F = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
  try { if ('BarcodeDetector' in window) { const s = await window.BarcodeDetector.getSupportedFormats(); if (s.includes('ean_13')) return new window.BarcodeDetector({formats: F}); } } catch (e) {}
  if (!window.BarcodeDetectionAPI) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/bcd.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const A = window.BarcodeDetectionAPI; A.prepareZXingModule({overrides: {locateFile: (p, pre) => p.endsWith('.wasm') ? new URL('vendor/zxing_reader.wasm', location.href).href : pre + p}});
  return new A.BarcodeDetector({formats: F});
}
async function offSearch(q) {
  const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 15000);
  const url = hr => 'https://world.openfoodfacts.org/cgi/search.pl?action=process&json=1&search_simple=1&page_size=25&search_terms=' + encodeURIComponent(q) + (hr ? '&tagtype_0=countries&tag_contains_0=contains&tag_0=croatia' : '') + '&fields=code,product_name,product_name_hr,brands,nutriments,serving_quantity,serving_size';
  try {
    /* prvo proizvodi koji se prodaju u Hrvatskoj, pa ostatak svijeta ako ih je malo */
    const r = await fetch(url(true), {signal: ac.signal}); if (!r.ok) return null; const j = await r.json(); let P = j.products || [];
    if (P.filter(x => x.nutriments && (x.nutriments['energy-kcal_100g'] != null || x.nutriments['energy_100g'] != null)).length < 10) { try { const r2 = await fetch(url(false), {signal: ac.signal}); if (r2.ok) { const j2 = await r2.json(); const have = new Set(P.map(x => x.code)); P = P.concat((j2.products || []).filter(x => !have.has(x.code))); } } catch (e) {} }
    return P.map(P => { const N = P.nutriments || {}; let k = N['energy-kcal_100g']; if (k == null && N['energy_100g'] != null) k = N['energy_100g'] / 4.184; const n = (P.product_name_hr || P.product_name || '').trim(); if (!n || k == null || !/^\d{8,14}$/.test(P.code || '')) return null;
      const o = {n, brand: (P.brands || '').split(',')[0].trim(), k: Math.round(k * 10) / 10, p: N.proteins_100g ?? null, c: N.carbohydrates_100g ?? null, f: N.fat_100g ?? null, code: P.code, src: 'o'}; const sq = num(P.serving_quantity); if (sq > 0 && sq <= 2000) { o.pg = sq; o.pn = P.serving_size ? String(P.serving_size).slice(0, 24) : '1 porcija'; } return o; }).filter(Boolean).slice(0, 25);
  } catch (e) { return null; } finally { clearTimeout(to); }
}
async function offLookup(code) {
  const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 9000);
  try {
    const r = await fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json?fields=product_name,product_name_hr,brands,nutriments,serving_quantity,serving_size', {signal: ac.signal});
    if (!r.ok) return null; const j = await r.json(); if (!j || j.status !== 1 || !j.product) return null;
    const P = j.product, N = P.nutriments || {}; let k = N['energy-kcal_100g']; if (k == null && N['energy_100g'] != null) k = N['energy_100g'] / 4.184;
    const n = (P.product_name_hr || P.product_name || '').trim();
    const o = {n: n || 'Proizvod ' + code, brand: (P.brands || '').split(',')[0].trim() || undefined, k: k != null ? Math.round(k * 10) / 10 : null, p: N.proteins_100g ?? null, c: N.carbohydrates_100g ?? null, f: N.fat_100g ?? null, code};
    const sq = num(P.serving_quantity); if (sq > 0 && sq <= 2000) { o.pg = sq; o.pn = P.serving_size ? String(P.serving_size).slice(0, 24) : '1 porcija'; }
    return o;
  } catch (e) { return {err: 1}; } finally { clearTimeout(to); }
}
async function foodCode(code, date, meal) {
  const have = Food.mine.find(x => x.code === code); if (have) return foodAmount(have, date, meal);
  { const sh = (await Food.loadShared()).find(x => x.code === code); if (sh) { const {src, uses, ...d} = sh; const saved = await Food.addMine(Object.fromEntries(Object.entries(d).filter(([, v]) => v != null && v !== '')), 'use'); return foodAmount(saved, date, meal); } }
  modal('Tražim proizvod…', `<p class="sm mut">Barkod ${esc(code)} · baza Open Food Facts</p>`);
  const o = await offLookup(code);
  if (o && o.err) { toast('Nema veze s bazom proizvoda. Upiši ručno.'); return foodManual(date, meal, code); }
  if (!o || o.k == null) { return foodManual(date, meal, code, o && o.n, o || {}); }
  const saved = await Food.addMine(Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)), 'off');
  foodAmount(saved, date, meal);
}
async function foodScan(date, meal) {
  Usage.hit('scan');
  modal('Skeniraj barkod', `<div style="position:relative;border-radius:14px;overflow:hidden;background:#000;aspect-ratio:4/3"><video id="bcv" playsinline muted style="width:100%;height:100%;object-fit:cover"></video><div style="position:absolute;left:12%;right:12%;top:38%;bottom:38%;border:2px solid var(--acc);border-radius:10px"></div></div>
  <p class="sm mut" id="bcs" style="text-align:center">Pokrećem kameru…</p>
  <div class="row" style="flex-wrap:nowrap;margin-top:6px"><input id="bcin" inputmode="numeric" placeholder="ili upiši broj ispod barkoda" style="flex:1"><button class="btn" id="bcgo">Traži</button></div>
  <button class="btn" id="bcbk" style="width:100%;margin-top:10px">Natrag</button>`);
  const b = $('#mb'); let stream = null, alive = true;
  const stop = () => { alive = false; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
  const go = c => { stop(); foodCode(c, date, meal); };
  b.querySelector('#bcbk').onclick = () => { stop(); foodAdd(date, meal); };
  b.querySelector('#bcgo').onclick = () => { const c = b.querySelector('#bcin').value.replace(/\D/g, ''); if (c.length < 8 || c.length > 14) { toast('Barkod ima 8 do 13 znamenki'); return; } go(c); };
  const st = b.querySelector('#bcs');
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
    stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment', width: {ideal: 1280}, height: {ideal: 720}}, audio: false});
    const v = b.querySelector('#bcv'); if (!v || !alive) { stop(); return; } v.srcObject = stream; await v.play();
    st.textContent = 'Usmjeri kameru na barkod'; const det = await bcDetector();
    const loop = async () => {
      if (!alive || !document.body.contains(v)) { stop(); return; }
      try { if (v.readyState >= 2) { const r = await det.detect(v); const hit = r && r.find(x => /^\d{8,14}$/.test(x.rawValue)); if (hit) { if (navigator.vibrate) navigator.vibrate(60); return go(hit.rawValue); } } } catch (e) {}
      setTimeout(loop, 200);
    };
    loop();
  } catch (e) { stop(); st.textContent = e && e.name === 'NotAllowedError' ? 'Kamera nije dopuštena. Dopusti je u postavkama preglednika ili upiši broj ispod barkoda.' : 'Kamera nije dostupna. Upiši broj ispod barkoda.'; }
}
function foodGoals(back) {
  const p = prof(), G = p.foodG || {}, kg = myKg();
  modal('Ciljevi prehrane', `<p class="xs mut" style="margin-top:0">Nije obavezno. Bez cilja vidiš samo zbroj.</p>
  <label class="sm">Kalorije dnevno</label><input id="fgk" inputmode="numeric" value="${G.kcal || ''}" placeholder="npr. 2500" style="width:100%">
  <label class="sm" style="display:block;margin-top:10px">Proteini dnevno (g)</label><input id="fgp" inputmode="numeric" value="${G.prot || ''}" placeholder="${kg ? 'npr. ' + Math.round(kg * 1.8) : 'npr. 140'}" style="width:100%">
  ${(H => H ? `<p class="xs mut" style="margin:6px 0 0">Okvirno za tvoj cilj (${esc(H.g.toLowerCase())}): oko <b>${H.k.toLocaleString('hr-HR')} kcal</b> dnevno, iz spola, dobi, visine i težine uz 3–5 treninga tjedno. <button class="btn sm" id="fguse" style="margin-left:4px">Koristi</button></p>` : '<p class="xs mut" style="margin:6px 0 0">Upiši spol, datum rođenja i visinu (Postavke › Profil) pa ti ovdje pokažem okvirni preporučeni unos za tvoj cilj.</p>')(fdKcalHint(kg))}
  ${kg ? `<p class="xs mut">Za izgradnju mišića istraživanja preporučuju oko 1,6–2,2 g proteina po kg tjelesne težine, za tebe ${Math.round(kg * 1.6)}–${Math.round(kg * 2.2)} g.</p>` : '<p class="xs mut">Za izgradnju mišića istraživanja preporučuju oko 1,6–2,2 g proteina po kg tjelesne težine.</p>'}
  <div class="g" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px"><div><label class="sm">Ugljikohidrati (g)</label><input id="fgc" inputmode="numeric" value="${G.carb || ''}" placeholder="nije obavezno" style="width:100%"></div><div><label class="sm">Masti (g)</label><input id="fgf" inputmode="numeric" value="${G.fat || ''}" placeholder="nije obavezno" style="width:100%"></div></div>
  <p class="xs mut" id="fgmh" style="margin:6px 0 0"></p>
  <p class="xs mut">Ni ugljikohidrati ni masti ne trebaju biti što manje: ugljikohidrati su gorivo za trening, a masti trebaju za hormone i vitamine. Šećera i zasićenih masti (masno meso, maslac, vrhnje) neka bude manje od 10 % kalorija, a vlakana 25–30 g dnevno.</p>
  <button class="btn p" id="fgok" style="width:100%;margin-top:10px">Spremi</button>${back ? '<button class="btn" id="fgbk" style="width:100%;margin-top:8px">Odustani</button>' : ''}`, b => {
    const mh = () => { const k = num(b.querySelector('#fgk').value) || (fdKcalHint(kg) || {}).k, H = fdMacroHint(k, num(b.querySelector('#fgp').value)), el = b.querySelector('#fgmh'); el.innerHTML = H ? `Okvirno za ${k.toLocaleString('hr-HR')} kcal: ugljikohidrati <b>${H.c1}–${H.c2} g</b> (45–60 % kalorija), masti <b>${Math.max(H.f1, kg ? Math.round(kg * .6) : 0)}–${H.f2} g</b> (20–35 %${kg ? ', ne ispod ' + Math.round(kg * .6) + ' g' : ''}). <button class="btn sm" id="fgmu" style="margin-left:4px">Koristi</button>` : 'Upiši kalorije pa ti pokažem okvirne raspone za ugljikohidrate i masti.'; const u = el.querySelector('#fgmu'); if (u) u.onclick = () => { const X = fdMacroHint(k, num(b.querySelector('#fgp').value)); b.querySelector('#fgc').value = X.c; b.querySelector('#fgf').value = Math.max(X.f, kg ? Math.round(kg * .6) : 0); }; };
    mh(); b.querySelector('#fgk').oninput = mh; b.querySelector('#fgp').oninput = mh;
    { const u = b.querySelector('#fguse'); if (u) u.onclick = () => { b.querySelector('#fgk').value = fdKcalHint(kg).k; mh(); }; }
    b.querySelector('#fgok').onclick = async () => { const k = num(b.querySelector('#fgk').value), pr = num(b.querySelector('#fgp').value), ca = num(b.querySelector('#fgc').value), fa = num(b.querySelector('#fgf').value);
      if (k != null && (k < 800 || k > 8000)) { toast('Kalorije: između 800 i 8000'); return; } if (pr != null && (pr < 20 || pr > 500)) { toast('Proteini: između 20 i 500 g'); return; }
      if (ca != null && (ca < 20 || ca > 1000)) { toast('Ugljikohidrati: između 20 i 1000 g'); return; } if (fa != null && (fa < 10 || fa > 400)) { toast('Masti: između 10 i 400 g'); return; }
      p.foodG = {kcal: k ? Math.round(k) : null, prot: pr ? Math.round(pr) : null, carb: ca ? Math.round(ca) : null, fat: fa ? Math.round(fa) : null}; await saveProf(p); toast('Spremljeno'); if (back) foodModal(); else { render(); foodSetModal(); } };
    const bk = b.querySelector('#fgbk'); if (bk) bk.onclick = () => closeModal();
  });
}
function foodSetModal() {
  const p = prof(), G = p.foodG || {};
  modal('Prehrana', `<div class="mi" style="cursor:default"><span class="l">Praćenje prehrane<span class="exen">Kartica Prehrana u donjoj traci (Povijest je tada pod Napretkom): upis hrane, barkod, kalorije i proteini</span></span><button class="tgl${Food.on() ? ' on' : ''}" id="fs_on" aria-pressed="${Food.on()}" aria-label="Praćenje prehrane"></button></div>
  ${Food.on() ? `<button class="mi" id="fs_g"><span class="l">Ciljevi<span class="exen">${G.kcal || G.prot || G.carb || G.fat ? [G.kcal ? G.kcal + ' kcal' : '', G.prot ? G.prot + ' g proteina' : '', G.carb ? G.carb + ' g UH' : '', G.fat ? G.fat + ' g masti' : ''].filter(Boolean).join(' · ') : 'bez cilja'}</span></span><span class="mut">${ico('chev', 16)}</span></button>` : ''}
  <p class="xs mut">Prehranu vidiš samo ti, ni partner ni tim. Podaci o proizvodima s barkodom dolaze iz otvorene baze Open Food Facts; tamo se šalje samo broj barkoda.</p>
  <button class="btn" id="fs_bk" style="width:100%;margin-top:8px">${S.fromGear ? 'Zatvori' : 'Natrag'}</button>`, b => {
    b.querySelector('#fs_on').onclick = async () => { p.foodOn = !Food.on(); p.foodHint = true; await saveProf(p); toast(p.foodOn ? 'Prehrana uključena: kartica Prehrana je u donjoj traci' : 'Prehrana isključena'); if (!p.foodOn && S.tab === 'food') S.tab = 'train'; render(); foodSetModal(); };
    const g = b.querySelector('#fs_g'); if (g) g.onclick = () => foodGoals(false);
    b.querySelector('#fs_bk').onclick = () => S.fromGear ? closeModal() : settingsModal();
  });
}
/* ---------- početna kao widgeti: pridrži karticu → uredi (strelice, ukloni, vrati) ---------- */
const HW_DEF = ['today', 'strip', 'tiles', 'av', 'gain', 'extra'];
const HW_N = {strip: 'Krugovi dana', tiles: 'Pločice: prehrana, tijelo, napredak, tim', av: 'Avatar', today: 'Današnji trening', gain: 'Napredak od početka', food: 'Prehrana', team: 'Tim', extra: 'Izazov, savjeti i izvještaj'};
function hwOrder(p) { const o = ((p.home || {}).order || []).filter(k => HW_DEF.includes(k)); HW_DEF.forEach((k, i) => { if (!o.includes(k)) o.splice(Math.min(i, o.length), 0, k); }); return o; }
function hwHidden(p, k) { if (k === 'av') return !!(p.av && p.av.hide); if (k === 'today') return false; if (k === 'food' && !Food.on()) return true; return ((p.home || {}).hide || []).includes(k); }
/* novi korisnik = još nema nijednog treninga (izazov se ne broji) */
const isNewU = () => !myW().some(w => !w.challenge);
const BASIC_EX = ['squat', 'leg_press', 'bench_bb', 'bench_db', 'chest_press_m', 'lat_pd', 'row_cable', 'row_db1', 'ohp_db', 'lat_raise', 'rdl', 'leg_curl', 'leg_ext', 'curl_db', 'pushdown', 'plank'];
/* kad nema treninga na redu: kako želiš trenirati */
function startChooser(fromEmpty) {
  const own = ownR().filter(r => !r.until && !ownFolder(r).startsWith(READY_P)).sort((a, b) => ownFolder(a).localeCompare(ownFolder(b), 'hr') || (a.order || 0) - (b.order || 0)).slice(0, 12);
  modal('Kako želiš trenirati?', `${own.length ? `<div class="sec" style="margin-top:0">Iz mojih planova</div><div class="sgrp">${own.map(r => `<button class="mi" data-scr="${esc(r.id)}"><span class="ic">${ico('play')}</span><span class="l">${esc(r.name)}<span class="exen">${esc(ownFolder(r))} · ${r.items.filter(i => !i.opt).length} vježbi</span></span></button>`).join('')}</div>` : ''}
  <div class="sec"${own.length ? '' : ' style="margin-top:0"'}>Ili</div><div class="sgrp">${mis('sc_cat', 'book', 'Gotovi planovi', 'preporučeno za početak: odaberi cilj i broj dana')}${fromEmpty ? '' : mis('sc_empty', 'list', 'Prazan trening', 'sam dodaješ vježbe usput')}${mis('sc_bf', 'pen', 'Upiši odrađen trening', 'već si trenirao bez mobitela')}</div>
  ${own.length && !prof().planFolder ? '<p class="xs mut" style="margin:10px 2px 0">Savjet: označi plan koji pratiš (kvačica uz plan na početnoj) pa ti Spotter svaki dan sam predloži trening na redu.</p>' : ''}`, b => {
    b.querySelectorAll('[data-scr]').forEach(x => x.onclick = () => { const r = S.routines.find(y => y.id === x.dataset.scr); closeModal(); if (fromEmpty && S.active) discardActive(); startWorkout(r); });
    b.querySelector('#sc_cat').onclick = () => { if (fromEmpty && S.active && !S.active.entries.length) discardActive(); catalogModal(); };
    const se = b.querySelector('#sc_empty'); if (se) se.onclick = () => { closeModal(); startWorkout(null); };
    b.querySelector('#sc_bf').onclick = () => { if (fromEmpty && S.active && !S.active.entries.length) discardActive(); backfillModal(); };
  });
}
/* napredak od početka: vježbe s najvećim rastom (prvi trening te vježbe → najbolje u zadnja 3 treninga) */
function gainCard() {
  const ws = myW().filter(w => !w.challenge && !w.test && !w.deload); if (ws.length < 2) return '';
  const by = {}; ws.slice().reverse().forEach(w => (w.entries || []).forEach(e => { if (e.cardio || isTime(e.ex)) return; const ss = (e.sets || []).filter(working); if (!ss.length) return; const bw = !ss.some(s => num(s.w) > 0);
    const top = ss.slice().sort((a, b) => bw ? num(b.r) - num(a.r) : e1(b.w, b.r) - e1(a.w, a.r))[0]; const v = bw ? num(top.r) : e1(top.w, top.r); (by[e.ex] = by[e.ex] || []).push({v, s: top, bw, d: w.start}); }));
  const L = Object.entries(by).filter(([, a]) => a.length >= 2).map(([ex, a]) => { const f = a[0], best = a.slice(-3).sort((x, y) => y.v - x.v)[0]; return {ex, f, best, g: f.v > 0 ? (best.v - f.v) / f.v * 100 : 0}; }).filter(x => x.g >= 1).sort((a, b) => b.g - a.g).slice(0, 3);
  if (!L.length) return '';
  const st = (ex, o) => o.bw ? num(o.s.r) + ' pon.' : wx(ex, o.s.w, S.pid) + '×' + num(o.s.r);
  const days = Math.max(1, Math.round((Date.now() - Math.min(...L.map(x => x.f.d))) / 864e5));
  return `<div class="card gainc"><div class="row" style="flex-wrap:nowrap"><b style="flex:1" class="fht">${hic('trend', 'var(--c-prog)')}Tvoj napredak</b><span class="xs mut">${days === 1 ? 'od jučer' : 'u ' + days + ' dana'}</span></div>${L.map(x => `<div class="fsr2"><span>${esc(exName(x.ex))}<span class="xs mut" style="display:block">${esc(st(x.ex, x.f))} → ${esc(st(x.ex, x.best))}</span></span><b style="color:var(--ok);align-self:center">+${Math.round(x.g)} %</b></div>`).join('')}<button class="tbf" id="gaingo">Sve vježbe i grafovi</button></div>`;
}
function homeWidgets(parts) {
  const p = prof(), ed = S.homeEdit, order = hwOrder(p);
  const H = {strip: () => parts.strip, tiles: () => tilesCard(parts.TP), av: () => avCard(), today: () => parts.today, gain: () => gainCard(), food: () => foodCard(), team: () => teamCard(), extra: () => homeExtra()};
  let out = ed ? `<div class="card" style="position:sticky;top:6px;z-index:5;display:flex;align-items:center;gap:10px;padding:10px 14px"><b style="flex:1">Uredi početnu</b><button class="btn sm p" id="hwdone">Gotovo</button></div><p class="xs mut" style="margin:0 0 8px">Strelicama mijenjaš redoslijed, ⊖ miče karticu s početne. Današnji trening ostaje uvijek.</p>` : '';
  let vis = order.filter(k => !hwHidden(p, k)); const nu = !ed && isNewU();
  if (nu) vis = ['today'].concat(vis.filter(k => k !== 'today' && k !== 'extra'));
  vis.forEach((k, i) => {
    if (k === 'food' && !Food.on()) return;
    const html = H[k]();
    if (!ed) { if (html) out += `<div class="hw" data-hw="${k}">${html}</div>`; if (k === 'today') out += introCard(); return; }
    out += `<div class="hw ed" data-hw="${k}"><div class="hwbar"><b class="sm" style="flex:1">${HW_N[k]}</b><button class="btn sm" data-hwm="${k}:-1" aria-label="Gore"${i === 0 ? ' disabled' : ''}>↑</button><button class="btn sm" data-hwm="${k}:1" aria-label="Dolje"${i === vis.length - 1 ? ' disabled' : ''}>↓</button>${k === 'today' ? '' : `<button class="btn sm" data-hwx="${k}" aria-label="Ukloni" style="color:var(--fail)">⊖</button>`}</div><div class="hwc">${html || '<div class="card xs mut">Sad nema što prikazati; pojavit će se kad bude.</div>'}</div></div>`;
  });
  if (ed) { const hid = order.filter(k => hwHidden(p, k) && !(k === 'food' && !Food.on()));
    out += hid.length ? `<div class="sec">Dodaj na početnu</div><div class="sgrp">${hid.map(k => `<button class="mi" data-hwa="${k}"><span class="l">${HW_N[k]}</span><span class="r" style="color:var(--acc);font-weight:700">+ Dodaj</span></button>`).join('')}</div>` : '';
    out += `<button class="btn" id="hwreset" style="width:100%;margin-top:10px">Vrati zadani raspored</button>`; }
  return out;
}
function bindHome() {
  bindTmpOffer();
  const p = prof(); const save = async () => { await saveProf(p); render(); };
  const setHide = (k, h) => { if (k === 'av') { p.av = p.av || {}; p.av.hide = h; return; } p.home = p.home || {}; const a = (p.home.hide || []).filter(x => x !== k); if (h) a.push(k); p.home.hide = a; };
  const d = $('#hwdone'); if (d) d.onclick = () => { S.homeEdit = false; render(); };
  document.querySelectorAll('[data-hwm]').forEach(x => x.onclick = () => { const [k, dir] = x.dataset.hwm.split(':'); const o = hwOrder(p), vis = o.filter(q => !hwHidden(p, q)); const i = vis.indexOf(k), j = i + +dir; if (j < 0 || j >= vis.length) return; const a = o.indexOf(vis[i]), b = o.indexOf(vis[j]); [o[a], o[b]] = [o[b], o[a]]; p.home = {...(p.home || {}), order: o}; save(); });
  document.querySelectorAll('[data-hwx]').forEach(x => x.onclick = () => { setHide(x.dataset.hwx, true); if (x.dataset.hwx === 'food') p.foodHint = true; save(); });
  document.querySelectorAll('[data-hwa]').forEach(x => x.onclick = () => { setHide(x.dataset.hwa, false); save(); });
  const r = $('#hwreset'); if (r) r.onclick = () => { p.home = {}; if (p.av) p.av.hide = false; save(); };
  if (S.homeEdit) return;
  /* pridrži karticu ~0,6 s → način uređivanja */
  document.querySelectorAll('.hw').forEach(el => { let t = null, x0 = 0, y0 = 0;
    const cancel = () => { clearTimeout(t); t = null; };
    el.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; cancel(); t = setTimeout(() => { t = null; S.homeEdit = true; S.hwSup = Date.now(); Usage.hit('home_edit'); if (navigator.vibrate) navigator.vibrate(30); render(); }, 600); });
    el.addEventListener('pointermove', e => { if (t && (Math.abs(e.clientX - x0) > 10 || Math.abs(e.clientY - y0) > 10)) cancel(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, cancel));
    el.addEventListener('contextmenu', e => e.preventDefault());
  });
}
document.addEventListener('click', e => { if (S.hwSup && Date.now() - S.hwSup < 700) { e.stopPropagation(); e.preventDefault(); } }, true);
/* ---------- rječnik pojmova (Pomoć › Rječnik, i „?” uz pojmove u aplikaciji) ---------- */
const GLOSS = [
  ['serija', 'Serija', 'Niz ponavljanja jedne vježbe bez pauze, npr. 10 čučnjeva. Zatim slijedi odmor.', 'set'],
  ['ponavljanje', 'Ponavljanje', 'Jedno izvođenje pokreta, npr. jedan čučanj gore-dolje.', 'rep'],
  ['radna', 'Radna serija', 'Prava serija vježbe, s težinom kojom treniraš. Samo radne serije ulaze u statistiku i napredak.', 'working set'],
  ['zagrijavanje', 'Zagrijavanje (W)', 'Lakša serija prije radnih da se mišići i zglobovi pripreme. Ne broji se u statistiku.', 'warm up warmup'],
  ['otkaz', 'Do otkaza (F)', 'Radiš dok više ne možeš ponoviti s dobrom tehnikom. Jako učinkovito, ali umara, pa ne na svakoj seriji.', 'failure'],
  ['drop', 'Drop set (D)', 'Odmah nakon serije smanjiš težinu za oko 20 % i nastaviš bez odmora. Dodatni podražaj u kratkom vremenu.', 'dropset'],
  ['superset', 'Superset', 'Dvije vježbe jedna za drugom bez odmora između, a odmor tek nakon obje. Štedi vrijeme.', ''],
  ['odmor', 'Odmor između serija', 'Pauza nakon serije. Za velike vježbe 2–3 min, za manje 1–1,5 min. Mijenja se uz svaku vježbu u planu.', 'rest pauza'],
  ['rpe', 'Ocjena serije (Lako / Taman / Teško)', 'Koliko ti je serija bila teška. Spotter prema tome predlaže kilažu za sljedeći put: sve lako, dodaj; teško, ostani.', 'rpe napor'],
  ['1rm', 'Procijenjeni maksimum (1RM)', 'Koliko bi otprilike digao za jedno ponavljanje, izračunato iz tvojih serija. Ne moraš ga nikad dizati.', 'one rep max max'],
  ['pr', 'Osobni rekord (PR)', 'Tvoj najbolji rezultat dosad na nekoj vježbi: veća težina ili više ponavljanja s istom težinom.', 'personal record rekord'],
  ['volumen', 'Volumen', 'Ukupno dignuto: težina × ponavljanja, zbrojeno za sve radne serije. Grubo mjeri koliko si radio.', 'tonaza'],
  ['tjedneserije', 'Serije po mišiću tjedno', 'Koliko radnih serija mišić dobije u tjednu. Za rast mišića istraživanja preporučuju otprilike 10 do 20.', 'volumen tjedno'],
  ['progresija', 'Progresivno opterećenje', 'Postupno povećanje težine ili ponavljanja s vremenom. Glavni razlog zašto mišići jačaju i rastu.', 'progressive overload napredak'],
  ['deload', 'Lakši tjedan (deload)', 'Tjedan s manje serija ili lakšim težinama da se tijelo oporavi. Nakon njega obično ide bolje.', 'deload odmor'],
  ['droptjedan', 'Drop tjedan', 'Tjedan u kojem na odabranim vježbama nakon zadnje serije radiš drop set.', ''],
  ['jacitjedan', 'Jači tjedan', 'Tjedan s jednom serijom više na glavnim vježbama i zadnjom serijom do otkaza. Nakon njega Spotter predloži lakši tjedan.', ''],
  ['dodatnidan', 'Dodatni dan', 'Trening izvan tvog plana. Spotter složi vježbe za mišiće koji su najodmorniji i koje si ovaj tjedan najmanje radio.', 'extra day'],
  ['testdan', 'Test dan', 'Dan kad provjeriš svoj maksimum na nekoj vježbi, uz zagrijavanje koje Spotter složi. Ne radi se često.', 'max test'],
  ['split', 'Split', 'Raspored kako dijeliš mišiće po danima, npr. 3 day split: ponedjeljak, srijeda i petak rade se različiti mišići.', 'raspored'],
  ['ppl', 'Push / Pull / Noge (PPL)', 'Split u tri dana: guranje (prsa, ramena, triceps), vučenje (leđa, biceps) i noge.', 'push pull legs'],
  ['fullbody', 'Full body', 'Svaki trening radi cijelo tijelo. Dobro za početnike i za 2–3 treninga tjedno.', 'cijelo tijelo'],
  ['hipertrofija', 'Hipertrofija', 'Rast mišića. Najbolje radi s 6 do 15 ponavljanja i serijama blizu otkaza.', 'masa rast'],
  ['zona2', 'Zona 2', 'Lagani kardio pri kojem još možeš pričati, oko 60–70 % maksimalnog pulsa. Gradi izdržljivost bez velikog umora.', 'kardio'],
  ['hiit', 'Intervali (HIIT)', 'Kratki jaki napori i odmor naizmjence, npr. 30 s sprint, 60 s lagano.', 'intervali'],
  ['wod', 'WOD', 'Workout of the Day: trening dana iz crossfita, obično kratak i intenzivan.', 'cross crossfit'],
  ['amrap', 'AMRAP', 'Što više krugova ili ponavljanja u zadanom vremenu.', 'as many rounds'],
  ['emom', 'EMOM', 'Na početku svake minute radiš zadano, a ostatak minute odmaraš.', 'every minute'],
  ['fortime', 'For Time', 'Zadani trening odradiš što brže. Rezultat je vrijeme.', 'na vrijeme'],
  ['tabata', 'Tabata', '20 s rada, 10 s odmora, 8 puta zaredom (4 minute).', ''],
  ['rx', 'Rx i skalirano', 'Rx znači da si radio točno propisane težine i pokrete. Skalirano je lakša verzija prilagođena tebi.', 'scaled'],
  ['niz', 'Niz', 'Broj tjedana zaredom u kojima si ispunio tjedni cilj treninga.', 'streak'],
  ['dzoker', 'Džoker', 'Spašava niz kad u tjednu propustiš trening. Dobiješ ih nekoliko mjesečno.', 'joker'],
  ['razina', 'Razina i bodovi', 'Bodove skupljaš radnim serijama i kardiom. Razina raste s bodovima, za cijelo tijelo i za svaki mišić.', 'level xp'],
  ['oporavak', 'Oporavak mišića', 'Procjena koliko se mišić oporavio od zadnjeg treninga (Tijelo › Oporavak). Zeleno je spremno.', 'recovery'],
  ['skor', 'Spotter skor', 'Jedan broj od 0 do 100 za snagu: tvoja najbolja dizanja u odnosu na tjelesnu težinu, za šest skupina mišića.', 'score'],
  ['kalorije', 'Kalorije', 'Energija iz hrane. Potrošnja treningom u Spotteru je okvirna procjena iz trajanja i težine treninga.', 'kcal'],
  ['makro', 'Makronutrijenti', 'Proteini, ugljikohidrati i masti. Proteini grade mišiće, ugljikohidrati daju energiju za trening, masti su potrebne za hormone.', 'makro'],
  ['proteini', 'Proteini', 'Za izgradnju mišića preporuka je oko 1,6–2,2 g po kg tjelesne težine dnevno.', 'bjelancevine protein']
];
const gq = k => { const g = GLOSS.find(x => x[0] === k); return g ? `<span class="glq" role="button" tabindex="0" aria-label="Što je ${esc(g[1])}?" data-tip="${esc(g[1] + ': ' + g[2])}">?</span>` : ''; };
function glossaryModal(q, back) {
  q = q || '';
  const list = () => { const ql = fNorm(q.trim()); return GLOSS.filter(g => !ql || fNorm(g[1] + ' ' + g[2] + ' ' + g[3]).includes(ql)).sort((a, b) => a[1].localeCompare(b[1], 'hr')); };
  const rows = () => list().map(g => `<div class="mi" style="cursor:default;align-items:flex-start;display:block"><b>${esc(g[1])}</b><div class="sm mut" style="margin-top:3px">${esc(g[2])}</div></div>`).join('') || '<p class="sm mut">Nema takvog pojma. Pošalji nam dojam i dodamo ga.</p>';
  modal('Rječnik pojmova', `<input class="in" id="glq" placeholder="Traži pojam, npr. drop set, RPE, deload" value="${esc(q)}" autocomplete="off" style="width:100%;margin-bottom:6px"><div id="glr">${rows()}</div><button class="btn w" id="gl_bk" style="margin-top:12px">Natrag</button>`, b => {
    const i = b.querySelector('#glq'); i.oninput = () => { q = i.value; b.querySelector('#glr').innerHTML = rows(); };
    b.querySelector('#gl_bk').onclick = () => back ? back() : helpModal();
  });
}
/* ---------- partner preko poveznice (#24) ---------- */
/* ---------- Tim (#33): natjecanje i usporedba, bodovi tjedno i mjesečno ---------- */
const MON_N = ['Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj', 'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac'];
const TM_COLS = ['#2fc4b8', '#ef6a4b', '#8b5cf6', '#3d6fe0', '#e0a21e', '#e5487f', '#2f9a55', '#0ea5e9', '#a3a3a3', '#b45309'];
const Team = {
  st: null, data: null, busy: false, at: 0,
  async rpc(fn, args) { const {data, error} = await Cloud.sb.rpc(fn, args || {}); if (error) throw error; return data; },
  async refresh(full) {
    if (!Cloud.user || S.offline || !navigator.onLine) return;
    try { this.st = await this.rpc('team_state'); this.data = this.st && this.st.team ? await this.rpc('team_data') : null; this.at = Date.now();
      try { this.rx = this.data ? (await this.rpc('team_reacts')) || [] : []; } catch (e2) { this.rx = this.rx || []; }
      if (this.data) { const used = new Set(); this.data.forEach(m => { let c = m.color; if (!c || used.has(c)) c = TM_COLS.find(x => !used.has(x)) || '#a3a3a3'; used.add(c); m.c = c; }); }
    } catch (e) { console.error(e); }
    if (S.tab === 'train' && !(S.active && S.active.open) && !document.querySelector('#mod .sheet')) render();
  },
  isOwner() { return !!(this.st && this.st.team && this.st.team.owner === Cloud.user.id); },
  err(e) { const m = (e && e.message) || ''; toast(/in_team/.test(m) ? 'Već si u timu. Prvo izađi iz njega.' : /full/.test(m) ? 'Tim je pun (najviše 10)' : /invalid_code/.test(m) ? 'Poveznica je istekla ili ne vrijedi' : /not_owner|not_allowed/.test(m) ? 'Vlasnik je isključio pozivanje za članove' : /owner/.test(m) ? 'Vlasnik ne može izaći: obriši tim ili ga zadrži' : 'Nije uspjelo, pokušaj ponovno'); }
};
const TEAM_PR_DAYS = 21;
const tmEx = id => EX[id] ? EX[id].n : 'Vlastita vježba';
function tmRange(kind, off) { const n = new Date(); if (kind === 'm') { const a = new Date(n.getFullYear(), n.getMonth() + (off || 0), 1); return [a.getTime(), new Date(a.getFullYear(), a.getMonth() + 1, 1).getTime()]; } const a = weekStart(n); a.setDate(a.getDate() + 7 * (off || 0)); const b = new Date(a); b.setDate(b.getDate() + 7); return [a.getTime(), b.getTime()]; }
/* bodovanje tima; od 28. 12. 2026. dodatno: napredak prema sebi, cijeli trening, tjedni cilj (stari rezultati ostaju po starom) */
const TEAM_V2 = new Date(2026, 11, 28).getTime();
function tmBeat(ws, w) {
  let n = 0; (w.entries || []).forEach(e => { if (e.cardio || isTime(e.ex)) return; const cur = (e.sets || []).filter(s => working(s) && s.t !== 'd'); if (!cur.length) return;
    let prev = null, pt = -Infinity; ws.forEach(x => { if (x.start < w.start && x.start > pt && !x.test && !x.deload) { const pe = (x.entries || []).find(y => y.ex === e.ex && (y.sets || []).some(working)); if (pe) { prev = pe; pt = x.start; } } });
    if (!prev) return; const ps = prev.sets.filter(s => working(s) && s.t !== 'd');
    cur.forEach((s, k) => { const q = ps[k]; if (!q) return; const sw = num(s.w) || 0, qw = num(q.w) || 0, sr = num(s.r) || 0, qr = num(q.r) || 0; if (sw > qw + 1e-6 && sr > 0 || (Math.abs(sw - qw) < 1e-6 && sr > qr)) n++; }); });
  return n;
}
function tmScore(m, from, to) {
  const ws = m.workouts || []; const first = ws.reduce((a, w) => Math.min(a, w.start || Infinity), Infinity);
  const o = {pts: 0, tr: 0, sets: 0, ch: 0, pr: 0, prPts: 0, setPts: 0, beat: 0, beatPts: 0, full: 0, fullPts: 0, goalW: 0, goalPts: 0};
  const trDays = new Set(), chDays = new Set();
  ws.filter(w => w.start >= from && w.start < to).sort((a, b) => a.start - b.start).forEach(w => {
    const d = w.date || dstr(new Date(w.start));
    if (w.challenge) { chDays.add(d); return; }
    const ns = (w.entries || []).reduce((n, e) => n + (e.sets || []).filter(working).length, 0) + Math.floor(cardioMin(w) / 3);
    if (!ns && !w.wod) return;
    trDays.add(d); o.tr++; o.sets += ns; o.setPts += Math.min(30, ns);
    if (w.start >= first + TEAM_PR_DAYS * 864e5) (w.entries || []).forEach(e => (e.sets || []).forEach(s => { if (s.pr && working(s)) { o.pr++; } }));
    if (w.start >= TEAM_V2) { const b = Math.min(5, tmBeat(ws, w)); o.beat += b; o.beatPts += 2 * b;
      if (w.plan > 0 && (w.entries || []).reduce((n, e) => n + (e.sets || []).filter(s => working(s) && s.t !== 'd').length, 0) >= w.plan) { o.full++; o.fullPts += 5; } }
  });
  { const goal = Math.min(7, Math.max(1, +m.days || 3)); const d0 = weekStart(new Date(Math.max(from, TEAM_V2))); for (let t = d0.getTime(); t < to; t += 7 * 864e5) { if (t < TEAM_V2 || t < from - 6 * 864e5) continue; const e2 = t + 7 * 864e5; const days = new Set(ws.filter(w => w.start >= t && w.start < e2 && w.start >= from && w.start < to && !w.challenge && ((w.entries || []).some(e => (e.sets || []).some(working)) || cardioMin(w) || w.wod)).map(w => w.date || dstr(new Date(w.start)))).size; if (days >= goal) { o.goalW++; o.goalPts += 10; } } }
  o.ch = chDays.size; o.prPts = 5 * o.pr; o.pts = 10 * trDays.size + o.setPts + 5 * o.ch + o.prPts + o.beatPts + o.fullPts + o.goalPts; o.trDays = trDays.size; return o;
}
function tmBoard(kind, off) { const [a, b] = tmRange(kind, off); return (Team.data || []).map(m => Object.assign({m}, tmScore(m, a, b))).sort((x, y) => y.pts - x.pts || y.tr - x.tr); }
const tmAv = (m, s) => `<span class="tav" style="width:${s || 40}px;height:${s || 40}px;background:${esc(m.c)};color:${onCol(m.c)}">${okPhoto(m.photo) ? `<img src="${m.photo}" alt="">` : esc((m.name || '?')[0].toUpperCase())}</span>`;
const plural = (n, a, b, c) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
function tmStats(o) { return [plural(o.tr, 'trening', 'treninga', 'treninga'), plural(o.sets, 'serija', 'serije', 'serija'), o.ch ? plural(o.ch, 'izazov', 'izazova', 'izazova') : '', o.pr ? plural(o.pr, 'rekord', 'rekorda', 'rekorda') : ''].filter(Boolean).join(' · '); }
/* reakcije na treninge u timu (🔥 👏 💪 😮), bez pisanih komentara (Manuel 22. 12.) */
const RX_E = ['🔥', '👏', '💪', '😮'];
const rxFor = (o, ws) => (Team.rx || []).filter(r => r.owner === o && +r.wstart === +ws);
function rxBar(o, ws) {
  const L = rxFor(o, ws), me = Cloud.user && Cloud.user.id, mine = L.find(r => r.from === me), own = o === me;
  const cnt = e => L.filter(r => r.emoji === e).length, who = e => L.filter(r => r.emoji === e).map(r => r.name || 'Netko').join(', ');
  const btns = own ? RX_E.filter(cnt).map(e => `<span class="rxb on" title="${esc(who(e))}">${e} ${cnt(e)}</span>`).join('') : RX_E.map(e => `<button class="rxb${mine && mine.emoji === e ? ' on' : ''}" data-rx="${esc(o)}|${ws}|${e}" aria-pressed="${!!(mine && mine.emoji === e)}" aria-label="Reakcija ${e}" title="${esc(who(e))}">${e}${cnt(e) ? ' ' + cnt(e) : ''}</button>`).join('');
  const com = '';
  const names = own && L.length ? `<span class="xs mut" style="font-weight:700">${esc([...new Set(L.map(r => r.name || 'Netko'))].join(', '))}</span>` : '';
  return btns || com ? `<div class="rxw"><div class="rxr">${btns}${names}</div>${com}</div>` : '';
}
function bindRx(b, again) {
  const me = Cloud.user.id;
  const send = async (o, ws, emoji, txt) => { const L = Team.rx || []; const i = L.findIndex(r => r.owner === o && +r.wstart === +ws && r.from === me); const old = i >= 0 ? L[i] : null;
    const nx = {owner: o, wstart: +ws, from: me, name: (prof() || {}).name, emoji, txt: txt !== undefined ? txt : old ? old.txt : null, at: Date.now()};
    if (!nx.emoji && !nx.txt) { if (i >= 0) L.splice(i, 1); } else if (i >= 0) L[i] = nx; else L.unshift(nx); Team.rx = L; again();
    try { await Team.rpc('team_react', {p_owner: o, p_wstart: +ws, p_emoji: nx.emoji || null, p_txt: nx.txt || null}); Usage.hit('team_react'); } catch (e) { toast('Reakcija nije poslana, provjeri signal'); } };
  b.querySelectorAll('[data-rx]').forEach(x => x.onclick = ev => { ev.stopPropagation(); const [o, ws, e] = x.dataset.rx.split('|'); const mine = rxFor(o, ws).find(r => r.from === me); if (navigator.vibrate) try { navigator.vibrate(12); } catch (e2) {} send(o, ws, mine && mine.emoji === e ? null : e); });
}
const rxNew = () => { const me = Cloud.user && Cloud.user.id, seen = ls.get('tl_rx_seen', 0) || 0; return (Team.rx || []).filter(r => r.owner === me && r.from !== me && r.emoji && r.at > seen); };
function teamCard() {
  const T = Team.st; if (!T) return '';
  const inv = (T.invites || []).map(x => `<div class="card"><b>${esc(x.from || 'Netko')} te poziva u tim „${esc(x.name)}”</b><div class="sm mut" style="margin:4px 0 10px">Natječete se u bodovima za treninge, serije, izazove i rekorde. Tim vidi tvoje treninge i rekorde, ali ne vagu ni osnovne podatke.</div><div class="row"><button class="btn p" style="flex:1" data-tacc="${esc(x.team)}">Pridruži se</button><button class="btn" data-tno="${esc(x.team)}">Ne sad</button></div></div>`).join('');
  if (!T.team || !Team.data) return inv;
  const B = tmBoard('w'); const me = B.findIndex(x => x.m.uid === Cloud.user.id); const [, e] = tmRange('w'); const left = Math.max(0, Math.ceil((e - Date.now()) / 864e5) - 1);
  const lead = B.length > 1 ? (me === 0 ? (B[0].pts > B[1].pts ? 'Vodiš za ' + plural(B[0].pts - B[1].pts, 'bod', 'boda', 'bodova') : 'Izjednačeno na vrhu') : me > 0 ? 'Do ' + (me) + '. mjesta fali ti ' + plural(B[me - 1].pts - B[me].pts + 1, 'bod', 'boda', 'bodova') : '') : 'Pozovi nekoga da se natječete';
  return inv + `<button class="card tcard" id="tmopen"><div class="row" style="flex-wrap:nowrap;gap:10px">${hic('trophy', 'var(--c-team)')}<b style="flex:1;text-align:left">${esc(T.team.name)} · ovaj tjedan</b><span class="mut">${ico('chev', 16)}</span></div>
  ${B.slice(0, 3).map((x, i) => `<div class="trow0">${tmAv(x.m, 32)}<b style="flex:1;text-align:left">${i + 1}. ${esc(x.m.name)}${x.m.uid === Cloud.user.id ? ' (ti)' : ''}</b><b class="tpts">${x.pts}</b></div>`).join('')}
  <div class="xs mut" style="text-align:left;font-weight:700">${esc(lead)}${lead ? ' · ' : ''}${left ? 'još ' + plural(left, 'dan', 'dana', 'dana') : 'zadnji dan'}</div>${(() => { const N = rxNew(); if (!N.length) return ''; const nm = [...new Set(N.map(r => r.name || 'Netko'))]; return `<div class="rxnew">${esc(N[0].emoji || '💬')} <b>${esc(nm[0])}</b>${nm.length > 1 ? ' i još ' + (nm.length - 1) : ''} reagira na tvoj trening</div>`; })()}</button>`;
}
function teamChip() { const T = Team.st; if (!T || !T.team || !Team.data) return ''; const B = tmBoard('w'); const i = B.findIndex(x => x.m.uid === Cloud.user.id); return `<button class="tchip" id="tmchip" aria-label="Tim ${esc(T.team.name)}: ${i + 1}. mjesto">${ico('trophy', 18)}<b>${i + 1}.</b></button>`; }
function teamBind() {
  const o = $('#tmopen'); if (o) o.onclick = () => teamModal(); bindPlanMode(); bindWeekReport(); const ch = $('#tmchip'); if (ch) ch.onclick = () => teamModal();
  document.querySelectorAll('[data-tacc]').forEach(b => b.onclick = async () => { try { await Team.rpc('team_respond', {p_team: b.dataset.tacc, p_accept: true}); toast('Dobrodošao u tim!'); await Team.refresh(); teamModal(); } catch (e) { Team.err(e); } });
  document.querySelectorAll('[data-tno]').forEach(b => b.onclick = async () => { try { await Team.rpc('team_respond', {p_team: b.dataset.tno, p_accept: false}); await Team.refresh(); } catch (e) { Team.err(e); } });
}
function teamModal(kind) {
  kind = kind || S.tmKind || 'w'; S.tmKind = kind;
  const T = Team.st;
  if (!T) { modal('Tim', '<p class="sm mut">Učitavam…</p>'); Team.refresh().then(() => { if (Team.st) teamModal(kind); else modal('Tim', '<p>Tim se ne može učitati bez interneta.</p>'); }); return; }
  if (!T.team) return teamNoneModal();
  if (!Team.data) { modal(T.team.name, '<p class="sm mut">Učitavam…</p>'); Team.refresh().then(() => teamModal(kind)); return; }
  const B = tmBoard(kind); const top = B[0] ? B[0].pts || 1 : 1; const [a, e] = tmRange(kind); const left = Math.max(0, Math.ceil((e - Date.now()) / 864e5) - 1);
  const seg = `<div class="seg tseg"><button data-tk="w" class="${kind === 'w' ? 'on' : ''}">Tjedan</button><button data-tk="m" class="${kind === 'm' ? 'on' : ''}">Mjesec</button></div>`;
  const ad = new Date(a), ed = new Date(e - 1);
  const head = kind === 'w' ? `<b style="flex:1">Ovaj tjedan</b><span class="xs mut" style="font-weight:800">${ad.getDate()}.–${ed.getDate()}. ${ed.getMonth() + 1}. · ${left ? 'još ' + plural(left, 'dan', 'dana', 'dana') : 'zadnji dan'}</span>` : `<b style="flex:1">${MON_N[ad.getMonth()]}</b><span class="xs mut" style="font-weight:800">${left ? 'još ' + plural(left, 'dan', 'dana', 'dana') : 'zadnji dan'}</span>`;
  const rows = B.map((x, i) => `<button class="trow${x.m.uid === Cloud.user.id ? ' me' : ''}" data-tm="${esc(x.m.uid)}"><span class="tn${i === 0 && x.pts ? ' g' : ''}">${i + 1}</span>${tmAv(x.m)}<span class="tb"><span class="row" style="flex-wrap:nowrap"><b style="flex:1;text-align:left">${esc(x.m.name)}${x.m.uid === Cloud.user.id ? ' (ti)' : ''}${tmBadges(x.m, 18)}</b><b class="tpts">${x.pts}</b></span><span class="tbar"><i style="width:${Math.round(x.pts / top * 100)}%;background:${esc(x.m.c)}"></i></span><span class="xs mut" style="font-weight:700;text-align:left">${esc(tmStats(x)) || 'još ništa'}</span></span><span class="mut">${ico('chev', 16)}</span></button>`).join('');
  let extra = '';
  if (kind === 'w') {
    const P = tmBoard('w', -1); if (P[0] && P[0].pts && (!P[1] || P[0].pts > P[1].pts)) extra += `<div class="card row" style="flex-wrap:nowrap;gap:12px"><span style="color:var(--warm)">${'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7l4 4 5-7 5 7 4-4-2 11H5z"/></svg>'}</span><div style="flex:1"><b>Pobjednik prošlog tjedna: ${esc(P[0].m.name)}</b><div class="xs mut" style="font-weight:700">${plural(P[0].pts, 'bod', 'boda', 'bodova')} · značka tjedna</div></div></div>`;
    const ev = []; (Team.data || []).forEach(m => { const first = (m.workouts || []).reduce((q, w) => Math.min(q, w.start || Infinity), Infinity); (m.workouts || []).filter(w => w.start > Date.now() - 14 * 864e5).forEach(w => {
      if (w.challenge) { ev.push({t: w.start, m, txt: 'odradio dnevni izazov', p: 5}); return; }
      const ns = (w.entries || []).reduce((n, en) => n + (en.sets || []).filter(working).length, 0); if (!ns) return;
      ev.push({t: w.start, m, w, txt: 'odradio ' + (w.name || 'trening') + ' (' + plural(ns, 'serija', 'serije', 'serija') + ')', p: 10 + Math.min(30, ns)});
      (w.entries || []).forEach(en => { const s = (en.sets || []).filter(z => z.pr && working(z)).sort((p1, p2) => e1(p2.w, p2.r) - e1(p1.w, p1.r))[0]; if (s) ev.push({t: w.start + 1, m, txt: 'novi rekord: ' + tmEx(en.ex) + ' ' + prTxt(en.ex, s.w, s.r, S.pid), p: w.start >= first + TEAM_PR_DAYS * 864e5 ? 5 : 0}); }); }); });
    ev.sort((p1, p2) => p2.t - p1.t);
    if (ev.length) extra += `<div class="card"><b>Nedavno u timu</b>${ev.slice(0, 8).map(x => `<div class="row" style="flex-wrap:nowrap;gap:10px;margin-top:10px;align-items:flex-start">${tmAv(x.m, 30)}<div style="flex:1;min-width:0" class="sm"><b>${esc(x.m.name)}</b> · ${esc(x.txt)}<div class="xs mut" style="font-weight:700">${relDay(x.t)}${x.p ? ' · +' + x.p : ''}</div>${x.w ? rxBar(x.m.uid, x.w.start) : ''}</div></div>`).join('')}</div>`;
  } else {
    const wks = []; { const d = weekStart(ad); while (d.getTime() < e) { const s = d.getTime(); d.setDate(d.getDate() + 7); wks.push([Math.max(s, a), Math.min(d.getTime(), e)]); } }
    const vals = wks.map(([s, t]) => (Team.data || []).map(m => tmScore(m, s, t).pts)); const mx = Math.max(1, ...vals.flat());
    extra += `<div class="card"><b>Bodovi po tjednima</b><div class="tchart">${wks.map(([s, t], i) => `<div class="tcol"><div class="tbars">${(Team.data || []).map((m, j) => `<i title="${esc(m.name)}: ${vals[i][j]}" style="height:${Math.max(2, Math.round(vals[i][j] / mx * 100))}px;background:${esc(m.c)}"></i>`).join('')}</div><span>${new Date(s).getDate()}.–${new Date(t - 1).getDate()}.</span></div>`).join('')}</div><div class="row xs" style="gap:12px;font-weight:800">${(Team.data || []).map(m => `<span class="row" style="gap:5px"><i style="width:10px;height:10px;border-radius:3px;background:${esc(m.c)};display:inline-block"></i>${esc(m.name)}</span>`).join('')}</div></div>`;
    if (B.length > 1) { const best = (k, lab, f) => { const s = B.slice().sort((p1, p2) => p2[k] - p1[k])[0]; return s && s[k] ? `<div class="tbadge"><b>${lab}</b><span>${esc(s.m.name)} · ${f(s[k])}</span></div>` : ''; };
      const bd = best('tr', 'Najviše treninga', n => n) + best('sets', 'Najviše serija', n => n) + best('pr', 'Najviše rekorda', n => n) + best('ch', 'Kralj izazova', n => plural(n, 'dan', 'dana', 'dana'));
      if (bd) extra += `<div class="card"><b>Značke mjeseca</b><div class="tbadges">${bd}</div><p class="xs mut" style="margin:8px 0 0">Zasad vodi. Konačno se zna zadnji dan u mjesecu.</p></div>`; }
  }
  modal(T.team.name, `<p class="xs mut" style="margin:-6px 0 10px;font-weight:700">Tim · ${plural((Team.st.members || []).filter(m => m.status === 'member').length, 'član', 'člana', 'članova')} (najviše 10)</p>${seg}<div class="card"><div class="row" style="flex-wrap:nowrap;margin-bottom:6px">${head}</div>${rows}<p class="xs mut" style="margin:6px 0 0">Dodir na člana otvara njegove brojke i treninge.</p></div>${extra}
  ${T.team.can_invite ? '<button class="btn p w" id="tminv">+ Pozovi u tim</button>' : ''}<div class="row" style="margin-top:10px"><button class="btn sm" id="tmpts" style="flex:1">Bodovanje</button><button class="btn sm" id="tmset" style="flex:1">${Team.isOwner() ? 'Postavke tima' : 'Članovi'}</button></div>`, b => {
    b.querySelectorAll('[data-tk]').forEach(x => x.onclick = () => teamModal(x.dataset.tk));
    bindRx(b, () => { const sh = document.querySelector('#mod .sheet'), sc = sh ? sh.scrollTop : 0; teamModal(kind); const s2 = document.querySelector('#mod .sheet'); if (s2) s2.scrollTop = sc; }); if (rxNew().length) { ls.set('tl_rx_seen', Date.now()); }
    b.querySelectorAll('[data-tm]').forEach(x => x.onclick = () => teamMemberModal(x.dataset.tm));
    const iv = b.querySelector('#tminv'); if (iv) iv.onclick = () => teamInviteModal();
    b.querySelector('#tmpts').onclick = () => teamPointsModal();
    b.querySelector('#tmset').onclick = () => teamSettingsModal();
  });
  Usage.hit('team');
}
function teamPointsModal() {
  const r = (a, b, c) => `<div class="mrow" style="align-items:center;gap:12px"><span style="flex:1"><b>${a}</b><div class="xs mut">${c}</div></span><b style="color:var(--acct);font-size:18px">${b}</b></div>`;
  modal('Bodovi', `<p class="sm mut" style="margin-top:0">Isto za sve. Tjedni poredak svaki ponedjeljak kreće od nule, mjesečni prvog u mjesecu.</p>${r('Odrađen trening', '+10', 'Najviše jedan trening dnevno')}${r('Radna serija', '+1', 'Najviše 30 po treningu; zagrijavanje se ne broji')}${r('Dan dnevnog izazova', '+5', 'Ako ga imaš uključenog')}${r('Novi rekord', '+5', 'Tek nakon prva 3 tjedna treniranja, da prvi upisani rezultati ne donose bodove')}<div class="sec">Novo od 28. 12.</div>${r('Bolje nego prošli put', '+2', 'Za svaku seriju u kojoj nadmašiš sebe od prošlog puta: veća kila ili ponavljanje više na istoj kili. Najviše +10 po treningu. Uspoređuješ se sa sobom, ne s drugima.')}${r('Cijeli trening', '+5', 'Kad odradiš sve planirane serije treninga')}${r('Tjedni cilj', '+10', 'Kad ispuniš svoj broj dana treninga u tjednu')}
  <div class="card" style="margin-top:12px"><b>Nagrade</b><div class="sm" style="margin-top:4px">Pobjednik tjedna dobije značku tjedna, a na kraju mjeseca dijele se značke mjeseca.</div></div><div class="card" style="background:var(--accs)"><div class="sm" style="color:var(--acct);font-weight:700">Bodovi ne ovise o težinama, pa se početnik i iskusni mogu ravnopravno natjecati.</div></div><button class="btn w" id="tmbk">Natrag</button>`, b => b.querySelector('#tmbk').onclick = () => teamModal());
}
function teamMemberModal(uid) {
  const m = (Team.data || []).find(x => x.uid === uid); if (!m) return;
  const W = tmBoard('w'), M = tmBoard('m'); const w = W.find(x => x.m.uid === uid), mo = M.find(x => x.m.uid === uid);
  const ws = (m.workouts || []).slice().sort((p1, p2) => (p2.start || 0) - (p1.start || 0));
  const best = {}; ws.slice().reverse().forEach(x => (x.entries || []).forEach(en => (en.sets || []).filter(working).forEach(s => { const v = isTime(en.ex) || !(s.w > 0) ? s.r || 0 : e1(s.w, s.r); if (!best[en.ex] || v > best[en.ex].v) best[en.ex] = {v, s, t: x.start}; })));
  const prs = Object.entries(best).filter(([, b]) => b.v > 0).sort((p1, p2) => p2[1].t - p1[1].t).slice(0, 6);
  const wl = ws.filter(x => !x.challenge).slice(0, 12);
  const MAV = avState((m.workouts || []), m); modal(m.name, `<div class="row" style="flex-wrap:nowrap;gap:12px;margin:-4px 0 12px"><button class="avb" id="tmavt" aria-label="Avatar: dodirni">${avSvg(MAV, 84)}</button><div class="xs mut" style="font-weight:700">Razina ${MAV.lvl} · ${lvlTier(MAV.lvl)}<br>${m.uid === Team.st.team.owner ? 'Vlasnik tima · ' : ''}${plural(ws.filter(x => !x.challenge).length, 'trening', 'treninga', 'treninga')} ukupno</div></div>
  <div class="card row" style="justify-content:space-around;text-align:center"><div><div style="font-size:22px;font-weight:900">${w ? w.pts : 0}</div><div class="xs mut" style="font-weight:800">bodova tjedan</div></div><div><div style="font-size:22px;font-weight:900">${W.indexOf(w) + 1}.</div><div class="xs mut" style="font-weight:800">u timu</div></div><div><div style="font-size:22px;font-weight:900">${mo ? mo.pts : 0}</div><div class="xs mut" style="font-weight:800">bodova mjesec</div></div></div>
  ${tmBadgeCard(m)}
  ${w ? `<div class="card"><b>Ovaj tjedan</b>${[[plural(w.trDays, 'dan treninga', 'dana treninga', 'dana treninga'), 10 * w.trDays], [plural(w.sets, 'radna serija', 'radne serije', 'radnih serija'), w.setPts], [plural(w.pr, 'novi rekord', 'nova rekorda', 'novih rekorda'), w.prPts], [plural(w.ch, 'dan izazova', 'dana izazova', 'dana izazova'), 5 * w.ch], [plural(w.beat, 'serija bolja nego prošli put', 'serije bolje nego prošli put', 'serija boljih nego prošli put'), w.beatPts], [plural(w.full, 'cijeli trening', 'cijela treninga', 'cijelih treninga'), w.fullPts], ['tjedni cilj ispunjen', w.goalPts]].filter(([, b], k) => k < 4 || b > 0).map(([a, b]) => `<div class="row sm" style="justify-content:space-between;margin-top:6px"><span>${a}</span><b>+${b}</b></div>`).join('')}</div>` : ''}
  ${prs.length ? `<div class="card"><b>Najbolje serije</b>${prs.map(([ex, b]) => `<div class="row sm" style="justify-content:space-between;margin-top:6px;flex-wrap:nowrap;gap:10px"><span>${esc(tmEx(ex))}</span><b style="white-space:nowrap">${esc(prTxt(ex, b.s.w, b.s.r, S.pid))}</b></div>`).join('')}</div>` : ''}
  <div class="card"><b>Treninzi</b>${wl.length ? wl.map((x, i) => `<details class="twk"${i === 0 ? ' open' : ''}><summary><b>${esc(x.name || 'Trening')}</b><span class="xs mut">${relDay(x.start)}${x.end ? ' · ' + Math.round((x.end - x.start) / 60000) + ' min' : ''} · ${plural((x.entries || []).reduce((n, en) => n + (en.sets || []).filter(working).length, 0), 'serija', 'serije', 'serija')}</span></summary>${(x.entries || []).map(en => `<div class="row sm" style="justify-content:space-between;gap:10px;flex-wrap:nowrap;border-top:1px solid var(--line);padding-top:6px;margin-top:6px"><span>${esc(tmEx(en.ex))}</span><span class="mut" style="text-align:right;font-weight:700">${(en.sets || []).filter(working).map(s => esc(isTime(en.ex) ? (s.r || 0) + ' s' : (s.w > 0 ? String(s.w).replace('.', ',') + '×' : '') + (s.r || 0)) + (s.pr ? ' <b class="prb">PR</b>' : '')).join(' · ')}</span></div>`).join('')}${rxBar(m.uid, x.start)}<div class="row" style="gap:8px;margin-top:8px"><button class="btn sm" data-cpw="${i}" style="flex:1">▶ Probaj ovaj trening</button><button class="btn sm" data-cps="${i}" style="flex:1">Spremi u moje</button></div></details>`).join('') : '<p class="sm mut">Još nema treninga.</p>'}
  <p class="xs mut" style="margin:8px 0 0">Tim vidi treninge, rekorde i bodove. Vaga i osnovni podaci ostaju privatni.</p></div><button class="btn w" id="tmbk">Natrag</button>`, b => { b.querySelector('#tmbk').onclick = () => teamModal();
    const itemsOf = x => (x.entries || []).filter(en => EX[en.ex] && !en.cardio && !isCardio(en.ex)).map(en => { const ws2 = (en.sets || []).filter(working); if (!ws2.length) return null; const rs = ws2.map(z => num(z.r) || 0).filter(Boolean); const lo = Math.max(1, Math.min(...rs)), hi = Math.max(...rs); return {ex: en.ex, sets: ws2.length, rmin: isTime(en.ex) ? lo : Math.max(3, lo), rmax: hi > lo ? hi : lo + 2, rest: 90, warm: ['bb', 'db', 'machine', 'cable'].includes((EX[en.ex] || {}).eq) && (en.sets || []).some(z => z.t === 'w')}; }).filter(Boolean);
    b.querySelectorAll('[data-cpw]').forEach(q => q.onclick = () => { const x = wl[+q.dataset.cpw]; const items = itemsOf(x); if (!items.length) { toast('Ovaj trening nema vježbi koje se mogu kopirati'); return; } if (S.active) { toast('Prvo završi trening u tijeku'); return; } closeModal(); Usage.hit('team_copy'); startWorkout(null, {items, name: (x.name || 'Trening') + ' · ' + m.name}); });
    b.querySelectorAll('[data-cps]').forEach(q => q.onclick = async () => { const x = wl[+q.dataset.cps]; const items = itemsOf(x); if (!items.length) { toast('Ovaj trening nema vježbi koje se mogu kopirati'); return; } const R = {id: 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), profile: S.pid, name: (x.name || 'Trening') + ' · ' + m.name, sub: '', order: myR().length, items, folder: 'Od tima'}; const {id, ...d} = R; S.routines.push(R); await Store.put('routines', id, d); Usage.hit('team_copy_save'); toast('Spremljeno u plan „Od tima”'); });
    bindRx(b, () => { const sh = document.querySelector('#mod .sheet'), sc = sh ? sh.scrollTop : 0; teamMemberModal(uid); const s2 = document.querySelector('#mod .sheet'); if (s2) s2.scrollTop = sc; }); const te = b.querySelector('#tmavt'); AvAnim.bind(te, MAV, 84); te.onclick = () => AvAnim.tap(te); });
}
async function teamShareLink() {
  try { const c = await Team.rpc('team_link'); const url = APP_URL + '?t=' + c; const txt = 'Pridruži mi se u timu „' + Team.st.team.name + '” u Spotteru: ' + url + ' (ako zatraži, pozivni kod je ' + c + ')';
    if (navigator.share) { try { await navigator.share({title: 'Spotter tim', text: txt}); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(txt); toast('Poveznica kopirana'); } catch (e) { copyBox(url, txt); }
  } catch (e) { Team.err(e); }
}
async function teamInviteModal() {
  modal('Pozovi u tim', '<p class="sm mut">Učitavam…</p>');
  let cand = []; try { cand = await Team.rpc('team_candidates'); } catch (e) {}
  const inv = (Team.st.members || []).filter(m => m.status === 'invited');
  modal('Pozovi u tim', `<div class="card"><b>Pošalji poveznicu</b><p class="sm mut" style="margin:4px 0 10px">${Team.isOwner() ? '' : 'Poveznica vrijedi dok vlasnik dopušta da svi članovi pozivaju. '}Radi i za nove i za postojeće korisnike. Novi se prijavi Googleom i čim mu se odobri pristup, odmah je u timu. Postojeći korisnik pristupa jednim dodirom.</p><div class="row"><button class="btn p" style="flex:1" id="tmlink">Pošalji poveznicu</button></div></div>
  ${cand.length || inv.length ? `<div class="card"><b>Već koriste Spotter</b>${cand.map(c => `<div class="row" style="flex-wrap:nowrap;gap:10px;margin-top:10px">${tmAv(Object.assign({c: c.color || '#a3a3a3'}, c), 34)}<b style="flex:1">${esc(c.name || 'Korisnik')}</b><button class="btn sm p" data-tinv="${esc(c.uid)}">Pozovi</button></div>`).join('')}${inv.map(c => `<div class="row" style="flex-wrap:nowrap;gap:10px;margin-top:10px">${tmAv(Object.assign({c: c.color || '#a3a3a3'}, c), 34)}<b style="flex:1">${esc(c.name || 'Korisnik')}</b><span class="xs mut" style="font-weight:800">Poziv poslan</span></div>`).join('')}<p class="xs mut" style="margin:10px 0 0">Pozvani dobije poziv na početnoj i prihvati ga jednim dodirom.</p></div>` : ''}<button class="btn w" id="tmbk">Natrag</button>`, b => {
    b.querySelector('#tmlink').onclick = teamShareLink;
    b.querySelectorAll('[data-tinv]').forEach(x => x.onclick = async () => { try { await Team.rpc('team_invite', {p_uid: x.dataset.tinv}); toast('Poziv poslan'); await Team.refresh(); teamInviteModal(); } catch (e) { Team.err(e); } });
    b.querySelector('#tmbk').onclick = () => teamModal();
  });
}
function teamSettingsModal() {
  const T = Team.st; const own = Team.isOwner(); const ms = (T.members || []).filter(m => m.status !== 'pending' || own);
  modal(own ? 'Postavke tima' : 'Članovi', `${own ? `<div class="card"><label class="lbl" for="tmname"><b>Naziv tima</b></label><div class="row" style="flex-wrap:nowrap;margin-top:6px"><input class="in" id="tmname" maxlength="40" value="${esc(T.team.name)}" style="flex:1"><button class="btn sm p" id="tmsv">Spremi</button></div></div><div class="card"><b>Tko može pozivati</b><div class="seg" style="margin:8px 0 6px"><button data-tia="0" class="${T.team.invite_all ? '' : 'on'}">Samo ja</button><button data-tia="1" class="${T.team.invite_all ? 'on' : ''}">Svi članovi</button></div><p class="xs mut" style="margin:0">${T.team.invite_all ? 'Svaki član može poslati poveznicu ili pozvati svog partnera. Uklanjanje, naziv i brisanje tima ostaju samo tebi.' : 'Samo ti pozivaš. Poveznice koje su poslali članovi ne vrijede dok opet ne uključiš „Svi članovi”.'}</p></div>` : ''}
  <div class="card"><b>Članovi · ${ms.filter(m => m.status === 'member').length} od 10</b>${ms.map(m => `<div class="row" style="flex-wrap:nowrap;gap:10px;margin-top:10px">${tmAv(Object.assign({c: ((Team.data || []).find(x => x.uid === m.uid) || {}).c || m.color || '#a3a3a3'}, m), 34)}<div style="flex:1"><b>${esc(m.name || 'Korisnik')}${m.uid === Cloud.user.id ? ' (ti)' : ''}</b>${m.status === 'invited' ? `<div class="xs mut">Pozvan${m.by ? ' (' + esc(m.by) + ')' : ''} · još nije prihvatio</div>` : m.status === 'pending' ? `<div class="xs mut">Došao poveznicom${m.by ? ' od ' + esc(m.by) : ''} · čeka odobrenje pristupa</div>` : m.by && m.uid !== T.team.owner ? `<div class="xs mut">Pozvao ga je ${esc(m.by)}</div>` : ''}</div>${m.uid === T.team.owner ? '<span class="pill">Vlasnik</span>' : own ? `<button class="btn sm d" data-trm="${esc(m.uid)}" data-tnm="${esc(m.name || '')}" data-tst="${m.status}">${m.status === 'member' ? 'Ukloni' : 'Povuci'}</button>` : ''}</div>`).join('')}
  ${T.team.can_invite ? '<button class="btn p w" id="tminv" style="margin-top:12px">+ Pozovi u tim</button>' : ''}</div>
  ${own ? `<div class="card"><b style="color:var(--bad)">Obriši tim</b><p class="sm mut" style="margin:4px 0 10px">Tim i poredak nestaju za sve članove. Treninzi i rekordi ostaju svakome kod sebe.</p><button class="btn d w" id="tmdel">Obriši tim</button></div>` : `<button class="btn d w" id="tmleave">Napusti tim</button>`}<button class="btn w" id="tmbk" style="margin-top:8px">Natrag</button>`, b => {
    const sv = b.querySelector('#tmsv'); if (sv) sv.onclick = async () => { const n = b.querySelector('#tmname').value.trim(); if (!n) return; try { await Team.rpc('team_rename', {p_name: n}); toast('Spremljeno'); await Team.refresh(); teamSettingsModal(); } catch (e) { Team.err(e); } };
    b.querySelectorAll('[data-trm]').forEach(x => x.onclick = () => confirmBox(x.dataset.tst === 'member' ? 'Ukloniti iz tima?' : 'Povući poziv?', x.dataset.tst === 'member' ? (x.dataset.tnm || 'Član') + ' više neće biti u timu ni na poretku. Njegovi treninzi ostaju kod njega.' : 'Poziv za ' + (x.dataset.tnm || 'korisnika') + ' se briše.', x.dataset.tst === 'member' ? 'Ukloni' : 'Povuci', async () => { try { await Team.rpc('team_remove', {p_uid: x.dataset.trm}); toast('Gotovo'); await Team.refresh(); teamSettingsModal(); } catch (e) { Team.err(e); } }, true));
    const iv = b.querySelector('#tminv'); if (iv) iv.onclick = () => teamInviteModal();
    b.querySelectorAll('[data-tia]').forEach(x => x.onclick = async () => { try { await Team.rpc('team_set_invite', {p_all: x.dataset.tia === '1'}); await Team.refresh(); teamSettingsModal(); } catch (e) { Team.err(e); } });
    const dl = b.querySelector('#tmdel'); if (dl) dl.onclick = () => confirmBox('Obrisati tim?', 'Tim „' + T.team.name + '” i poredak nestaju za sve članove. Treninzi i rekordi ostaju svakome kod sebe. Ovo se ne može poništiti.', 'Obriši tim', async () => { try { await Team.rpc('team_delete'); toast('Tim obrisan'); await Team.refresh(); } catch (e) { Team.err(e); } }, true);
    const lv = b.querySelector('#tmleave'); if (lv) lv.onclick = () => confirmBox('Napustiti tim?', 'Više nećeš biti na poretku tima. Tvoji treninzi ostaju kod tebe.', 'Napusti', async () => { try { await Team.rpc('team_leave'); toast('Napustio si tim'); await Team.refresh(); } catch (e) { Team.err(e); } }, true);
    b.querySelector('#tmbk').onclick = () => teamModal();
  });
}
function teamNoneModal() {
  const inv = (Team.st && Team.st.invites) || [];
  modal('Tim', `<div class="card" style="text-align:center;padding:22px 16px"><div style="color:var(--acct)">${ico('users', 48)}</div><b style="font-size:19px;display:block;margin-top:6px">Još nisi u timu</b><p class="sm mut" style="margin:6px 0 0">Napravi tim, pozovi prijatelje i gledajte tko skupi više bodova ovaj tjedan i mjesec. Ne trenirate zajedno, nego se natječete.</p></div>
  ${inv.map(x => `<div class="card"><b>${esc(x.from || 'Netko')} te poziva u tim „${esc(x.name)}”</b><div class="row" style="margin-top:10px"><button class="btn p" style="flex:1" data-tacc="${esc(x.team)}">Pridruži se</button><button class="btn" data-tno="${esc(x.team)}">Ne sad</button></div></div>`).join('')}
  <div class="card"><label for="tmnew"><b>Naziv tima</b></label><input class="in" id="tmnew" maxlength="40" value="Ekipa" style="margin:8px 0 10px"><button class="btn p w" id="tmmk">Napravi tim</button><p class="xs mut" style="margin:8px 0 0">Ti si vlasnik: pozivaš i uklanjaš članove i možeš obrisati tim. Najviše 10 članova. Tim vidi tvoje treninge i rekorde, ali ne vagu ni osnovne podatke.</p></div>
  <div class="card"><b>Imaš poziv?</b><p class="sm mut" style="margin:4px 0 0">Otvori poveznicu koju si dobio ili pričekaj poziv. Pojavi se ovdje i na početnoj.</p></div>`, b => {
    b.querySelector('#tmmk').onclick = async () => { const n = b.querySelector('#tmnew').value.trim() || 'Ekipa'; try { await Team.rpc('team_create', {p_name: n}); toast('Tim napravljen'); await Team.refresh(); teamModal('w'); } catch (e) { Team.err(e); } };
    b.querySelectorAll('[data-tacc]').forEach(x => x.onclick = async () => { try { await Team.rpc('team_respond', {p_team: x.dataset.tacc, p_accept: true}); toast('Dobrodošao u tim!'); await Team.refresh(); teamModal('w'); } catch (e) { Team.err(e); } });
    b.querySelectorAll('[data-tno]').forEach(x => x.onclick = async () => { try { await Team.rpc('team_respond', {p_team: x.dataset.tno, p_accept: false}); await Team.refresh(); teamNoneModal(); } catch (e) { Team.err(e); } });
  });
}
function teamLinkCheck() {
  const c = ls.get('tl_tc', null); if (!c || !S.pid) return false; ls.set('tl_tc', null);
  confirmBox('Pridružiti se timu?', 'Otvorio si poveznicu za tim. Članovi tima natječu se u bodovima i vide treninge i rekorde jedni drugih. Vagu i osnovne podatke ne vide.', 'Pridruži se', async () => { try { const r = await Team.rpc('team_join', {p_code: c}); toast('Dobrodošao u tim' + (r && r.name ? ' „' + r.name + '”' : '') + '!'); await Team.refresh(); teamModal('w'); } catch (e) { Team.err(e); } });
  return true;
}
function partnerLinkCheck() {
  const c = ls.get('tl_pc', null); if (!c || !S.pid) return false;
  ls.set('tl_pc', null);
  if (Cloud.partner) { toast('Već si povezan s partnerom'); return false; }
  confirmBox('Poveži se s partnerom?', 'Otvorio si poveznicu za povezivanje. Povezani partneri vide treninge i planove jedan drugoga i mogu upisivati zajednički trening. Vagu i osnovne podatke partner ne vidi.', 'Poveži', async () => { try { await Cloud.redeem(c); toast('Povezano!'); setTimeout(() => location.reload(), 600); } catch (e) { const m = (e && e.message) || ''; toast(/own_code/.test(m) ? 'To je tvoja poveznica. Pošalji je partneru.' : /invalid_code/.test(m) ? 'Poveznica je istekla. Zamoli partnera za novu.' : 'Nije uspjelo, pokušaj ponovno'); } });
  return true;
}

/* ---------- dodaj na početni zaslon ---------- */
const isStandalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
function installInfo() {
  const ua = navigator.userAgent; const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); const android = /Android/.test(ua);
  if (ios && /CriOS/.test(ua)) return {k: 'ios-chrome', steps: ['Dodirni ikonu <b>Dijeli</b> (kvadrat sa strelicom) gore uz adresu', 'Odaberi <b>Više</b>', 'Odaberi <b>Dodaj na početni zaslon</b> pa <b>Dodaj</b>']};
  if (ios && /FxiOS|EdgiOS|OPiOS/.test(ua)) return {k: 'ios-other', steps: ['Otvori ovu stranicu u <b>Safariju</b> ili <b>Chromeu</b>', 'Ondje odaberi <b>Dijeli</b> › <b>Dodaj na početni zaslon</b>']};
  if (ios) return {k: 'ios-safari', steps: ['Dodirni ikonu <b>Dijeli</b> (kvadrat sa strelicom) na donjoj traci, ili <b>⋯</b> pa <b>Dijeli</b>', 'Odaberi <b>Dodaj na početni zaslon</b> (ako ga ne vidiš, pomakni popis prema dolje)', 'Dodirni <b>Dodaj</b>']};
  if (android) return {k: 'android', steps: ['Dodirni <b>⋮</b> gore desno u Chromeu', 'Odaberi <b>Instaliraj aplikaciju</b> (ili <b>Dodaj na početni zaslon</b> › <b>Instaliraj</b>)', 'Ako nudi samo „Napravi prečac”, osvježi stranicu i pokušaj ponovno']};
  return null;
}
function installModal() {
  const I = installInfo();
  modal('Dodaj Spotter na početni zaslon', `<p class="sm" style="margin-top:0">Spotter se tada otvara kao prava aplikacija: preko cijelog zaslona, bez adresne trake, i brže se pokreće.</p>
  ${window.__bip ? '<button class="btn p w" id="ibip">Instaliraj</button><p class="xs mut">Ili ručno:</p>' : ''}
  ${I ? `<ol style="padding-left:20px;margin:8px 0 12px">${I.steps.map(t => `<li class="sm" style="margin-bottom:8px">${t}</li>`).join('')}</ol>` : '<p class="sm mut">Na računalu možeš koristiti Spotter u pregledniku. Na mobitelu ga otvori u Safariju (iPhone) ili Chromeu (Android) pa ga dodaj na početni zaslon.</p>'}
  <p class="xs mut">Nakon toga Spotter otvaraj preko ikone na početnom zaslonu.</p>`, b => {
    const bb = b.querySelector('#ibip'); if (bb) bb.onclick = async () => { const e = window.__bip; window.__bip = null; try { e.prompt(); const r = await e.userChoice; if (r && r.outcome === 'accepted') { closeModal(); toast('Spotter je dodan'); } } catch (er) {} };
  });
}
function installCard() {
  if (isStandalone() || !installInfo() && !window.__bip) return '';
  const until = ls.get('tl_inst_hide', 0); if (until && Date.now() < until) return '';
  return `<div class="card" style="display:flex;gap:12px;align-items:center;background:var(--accs)"><div style="flex:1"><b>Dodaj Spotter na početni zaslon</b><div class="xs mut">Otvara se kao prava aplikacija, bez adresne trake.</div></div><div style="display:flex;flex-direction:column;gap:6px"><button class="btn p sm" id="instgo">Kako?</button><button class="btn sm" id="instno" style="background:transparent;border:0">Ne sada</button></div></div>`;
}

/* ---------- što je novo (#25) ---------- */
const WN_VER = '2026-12-23l';
const WHATS_NEW = [
  ['2026-12-23k', 'Dva nova kruga dana: Dignuto ovaj tjedan (cilj je prošli tjedan) i Radne serije tjedno. Tko ne prati kalorije, treći krug je Dignuto ovaj tjedan.'],
  ['2026-12-23j', 'Prave fotografije za zgib s trakom, Smith negativnu klupu, Smith uski hvat, V-šipku i sklek na šipki.'],
  ['2026-12-23h', 'Nova pozadina: meke mrlje u boji kartice na kojoj si, gornja traka i izbornik malo prozirni. U Postavkama › Izgled › Pozadina možeš odabrati i Sjaj odozgo ili Čistu.'],
  ['2026-12-23g', 'Premašen cilj se sad vidi: krug ide u drugi krug preko prvoga, uz oznaku „+1 iznad cilja” (na početnoj i na kraju treninga).'],
  ['2026-12-23f', 'Vježbe s vlastitom težinom: zgibovi, propadanja, sklekovi i slično sad računaju tvoju težinu s vage u dignute kile i napredak. Zgib s trakom: biraš traku (jaka, srednja, lagana, bez), lakša traka = napredak. Potpomognuti zgib: upisuješ pomoć sprave u kg, manje pomoći = napredak.'],
  ['2026-12-23e', 'Triceps na sajli u tri verzije: ravna šipka, V / kosa šipka i uže (špage), svaka sa svojim kilama i rekordima.'],
  ['2026-12-23d', 'Razdvoji superset: u izborniku ⋯ uz vježbu iz superseta (ili kruga), vježbe se rade zasebno u tom treningu.'],
  ['2026-12-23c', 'Korak kile za pojedinu vježbu: u izborniku ⋯ uz vježbu odabereš za koliko se kila mijenja (npr. 1 kg), vrijedi u svim treninzima.'],
  ['2026-12-23b', 'Nove vježbe na Smith spravi: potisak s negativne klupe, potisak uskim hvatom i sklek na šipki.'],
  ['2026-12-23a', 'Novi izgled: svako područje u svojoj boji, krugovi dana koje sam biraš (i mjesečni cilj), pločice Prehrana, Tijelo, Napredak i Tim, silueta mišića na današnjem treningu, Napredak na prvi pogled i svi rekordi, kraj treninga s krugovima. Moji treninzi kao zasebna kartica, mape u planovima, trening u toku pluta na vrhu (Nastavi ili Odbaci), ? na današnjem treningu za popis vježbi. Nova vježba: zgib s elastičnom trakom.'],
  ['2026-12-22e', 'Nove animacije: izazov se otkriva miješanjem karata, kraj treninga s prstenom tjednog cilja i konfetima, zlatna traka za novi rekord, rang i značke. U Postavke › Izgled možeš odabrati Pune ili Smanjene animacije.'],
  ['2026-12-22d', 'Rangovi po vježbama, reakcije u timu i novo bodovanje od 28. 12., mjesečni izvještaj kao priča, vježbe u pokretu, bilješka uz vježbu u svakom treningu, stupac Prošli put u Tablici, odmor kao traka, Nedavno pri biranju vježbe, probaj trening člana tima, obećanje pri registraciji, točniji oporavak mišića.'],
  ['2026-12-22c', 'Novi kraj treninga: Bolje nego prošli put, Plan za idući put, sljedeći trening i podsjetnik u jednom prozoru; bljesak „+2,5 kg od prošlog puta” već u seriji; kartica Tvoj napredak na početnoj; manji avatar (veliki u Postavke › Avatar); ispravci: preskočene vježbe više ne nude brisanje iz plana (i Poništi), samo zagrijavanje se ne sprema kao trening, prvo zagrijavanje bez povijesti je 1 lagana serija.'],
  ['2026-12-22b', 'Lakši početak: nova početna dok nemaš prvi trening (Kako želiš krenuti?), Kreni trening nudi tvoje planove, gotove planove ili prazan trening, Osnovne vježbe na vrhu popisa, kratki savjeti kad prvi put otvoriš trening, uređivanje treninga, Prehranu, Tijelo, Napredak, WOD i Moj gym (Pomoć › Savjeti za prvi put).'],
  ['2026-12-22a', 'Trening: dodir na odrađenu seriju otvara ispravak (serija ostaje odrađena); dugi pritisak na seriju u Fokusu: vrsta ili brisanje; ⇄ mijenja redoslijed vježbi u supersetu; + Serija i Sprava zauzeta u boji; traka odmora se skriva dok tipkaš. Slike za dijeljenje: uz Sažetak i Detalji sa svim vježbama i serijama (trening, tjedan, mjesec). WOD: ponavljanja koja rastu svaki krug (+početno ili ×2) s ukupnim zbrojem. Postavke › Izgled, tekst i jezik: nazivi vježbi na hrvatskom, hrvatskom i engleskom ili engleskom.'],
  ['2026-12-21a', 'Uredi trening: uz svaku vježbu sličica, dodir otvara opis vježbe. Sprave i vježbe: strelice Prethodna / Sljedeća za listanje sprava.'],
  ['2026-12-20q', 'Na prvom ekranu za nove korisnike može se odmah odabrati veličina slova.'],
  ['2026-12-20p', 'Kratki vodič kroz aplikaciju sad dobivaju svi korisnici (jednom); ponovno ga pokreneš u Pomoć i vodič.'],
  ['2026-12-20o', 'Novi početni zaslon s 8 glavnih mogućnosti i kratki vodič kroz aplikaciju u 5 koraka (Pomoć i vodič › Prođi vodič ponovno).'],
  ['2026-12-20n', 'Na kartici današnjeg treninga: Upiši odrađen (bez partnera umjesto tipke Zajedno, s partnerom kao poveznica ispod) za trening koji si odradio bez upisa'],
  ['2026-12-20m', 'Nove obavijesti (svaka se gasi posebno): podsjetnik na prvi trening, podsjetnik za prehranu u 20:30 i jedan podsjetnik nakon 7 dana bez treninga; novi korisnici odmah mogu uključiti obavijesti'],
  ['2026-12-20k', 'Planovi za praznike i posebne tjedne: kad ih partner složi, na početnoj te pita želiš li ih i ti (uz mogućnost automatskog preuzimanja); privremeni plan se ne označava nego sam vrijedi u svom tjednu'],
  ['2026-12-20j', 'Prehrana: voće, povrće i jaja biraš po veličini (mala, srednja, velika) i broju (¼, ½, 1, 2…), a narezak i sir po kriškama (tanka, obična, debela); dodane salame (zimska, pileća, parizer, pureća prsa, pečenica)'],
  ['2026-12-20i', 'Prehrana: svaka namirnica ima okvirnu prosječnu porciju (npr. suhi mlinci 70 g, tjestenina 80 g, riža 75 g), uz pakiranje gdje ima smisla; tipka Spremi ovu količinu kao moju porciju'],
  ['2026-12-20f', 'Dvostruki dodir više ne zumira ekran (npr. u Prehrani); brzi uzastopni dodiri na tipke rade normalno'],
  ['2026-12-20e', 'Prehrana › Ciljevi: po želji cilj za ugljikohidrate i masti, s okvirnim rasponom za tvoje kalorije (UH 45–60 %, masti 20–35 %) i tipkom Koristi'],
  ['2026-12-20d', 'Prehrana: 22 nova jela kakva se kuhaju doma – burrito, quesadilla, fajitas, tjestenine s piletinom, šunkom ili povrćem, piletina ili puretina s rižom, piletina s batatom, zdjela s piletinom, losos s krumpirom, curry, slatko-kiselo, wok rezanci, grašak varivo, salate s piletinom ili tunom, omlet, zobena kaša s proteinom i grčki jogurt s granolom'],
  ['2026-12-20c', 'Prehrana: tortilja s puretinom i povrćem'],
  ['2026-12-20b', 'Prehrana: tjestenina u umaku sa svinjetinom (u rajčici ili u vrhnju)'],
  ['2026-12-20a', 'Prehrana: kod hrane na šnite, komade, žlice ili porcije tipke − i + dodaju ili oduzmu po jednu (npr. 3 × šnita = 105 g), a kalorije se odmah preračunaju'],
  ['2026-12-19x', 'Nova kartica dnevnog izazova: otkrij izazov i karte se promiješaju pa se okrene tvoja; na kraju treninga kratko slavlje s konfetima (dodir preskače)'],
  ['2026-12-19w', 'Povuci ulijevo za brisanje i u Povijesti (treninzi i kardio) te u popisu mjerenja na vagi; dodir na mjerenje ga uređuje'],
  ['2026-12-19v', 'Nova Prehrana: luk s preostalim kalorijama (crveni dio su kalorije od treninga), obroci kao kartice s velikim +, povuci stavku ulijevo za brisanje, + uz Nedavno i Favorite dodaje jednim dodirom kao prošli put; u Ciljevima okvirni preporučeni unos za tvoj cilj'],
  ['2026-12-19u', 'Zajednička baza proizvoda: što netko skenira ili upiše s barkodom, svi ostali odmah pronađu skeniranjem i u tražilici (bez podataka tko je što upisao). Pravila privatnosti dopunjena'],
  ['2026-12-19t', 'Prehrana: u prozoru Dodaj hranu biraš obrok (doručak, ručak, večera, međuobroci); kasno navečer predlaže večeru ako još nije upisana'],
  ['2026-12-19s', 'Prehrana: tipka Uredi uz obroke, pa hranu brišeš jednim dodirom na crveni minus ili cijeli obrok odjednom (uz Poništi)'],
  ['2026-12-19r', 'Značke se usklade kad obrišeš trening ili mjerenje: ako više nisu zaslužene, vraćaju se (niz, pobjede u timu i dovedeni prijatelji ostaju)'],
  ['2026-12-19p', 'Natrag te vraća točno tamo gdje si bio (npr. iz značke na profil), a ne na vrh stranice'],
  ['2026-12-19o', 'Slike za dijeljenje: gumbi su na vrhu Povijesti i treninga, mišići u tri jasne boje (lagano, solidno, maksimalno), istaknuti rekord, značka ili zanimljiva rečenica, a slika tjedna više nije odrezana. Avatar: dodir donosi novu poruku umjesto povećanja i hvali tvoj napredak, i kad si prvi u timu. Što je novo više ne iskače nakon svake sitnice'],
  ['2026-12-19n', 'Prehrana: dodirni stupac u grafu „Zadnjih 7 dana” i vidiš točno koliko je tog dana uneseno, potrošeno treningom i razliku'],
  ['2026-12-19m', 'Pozvani ulaze odmah: i pozivnica u tim više ne čeka odobrenje, a tko otvori aplikaciju s početnog zaslona može upisati pozivni kod iz poruke'],
  ['2026-12-19l', '20 novih vježbi sa slikama: olimpijska dizanja (trzaj, nabačaj, power i iz visa, s blokova, vučenja, izbačaj u iskoraku, push press, čučanj iznad glave, snatch balance, prednji čučanj) i iskoraci (u hodu s bučicama i šipkom, sa šipkom, bez utega)'],
  ['2026-12-19k', 'Rječnik pojmova (Profil › Pomoć i vodič): serija, drop set, RPE, deload, split, AMRAP, EMOM i još 30 pojmova običnim jezikom, s tražilicom. Uz neke pojmove u aplikaciji je „?” za brzo objašnjenje'],
  ['2026-12-19j', 'Pristupačnost: veličina teksta (Postavke › Izgled: Normalno, Veće, Najveće), veće tipke, bolji kontrast teksta u boji, a nakon brisanja serije, treninga, plana, hrane ili mjerenja 5 sekundi možeš stisnuti Poništi'],
  ['2026-12-19j', 'Avatar: kosa više ne viri ispod kape, ljepši pokreti ruku (čučanj s rukama ispred, istezanje i navijanje)'],
  ['2026-12-19i', 'Blagdani! Avatar do 6. 1. nosi božićnu kapu i šal, oko njega pada snijeg, a na dodir se smrzne u kocku leda, dobije grudu snijega ili ti čestita Božić. Za Novu godinu vatromet. Isključuje se u Postavkama › Avatar'],
  ['2026-12-19h', 'Spotter je u razvoju: tipka BETA gore na svakoj kartici odmah otvara slanje dojma ili greške (i u izborniku profila). Svaki prijedlog se čita'],
  ['2026-12-19g', 'Prehrana: McDonald\'s Hrvatska (75 proizvoda po komadu) i pekare Mlinar i Čakovečki mlinovi prema podacima proizvođača; pretraga trgovina prvo nudi proizvode iz Hrvatske'],
  ['2026-12-19g', 'Brže upisivanje hrane: ★ favoriti, „Kao jučer” za obrok, kopiranje cijelog jučerašnjeg dana, Brzi unos (samo kalorije) i Moja jela (recept od sastojaka podijeljen na porcije)'],
  ['2026-12-19f', 'Jednostavnije snalaženje: izbornik profila ima 4 stavke (Moj profil, Društvo, Postavke, Pomoć i vodič); Partner, Tim i Pozovi prijatelja su zajedno u Društvu'],
  ['2026-12-19f', 'Izbornik + ima tri velike tipke (Kreni trening, Hrana, Kardio), ostalo je pod Više; Napredak ima jedan red: Snaga · Kardio · Povijest · Usporedba'],
  ['2026-12-19f', 'Svaka kartica ima ⚙ gore za svoje postavke, a Postavke imaju tražilicu'],
  ['2026-12-19e', 'Prehrana: 369 namirnica i jela, dodana domaća kuhinja (paprikaš, čobanac, mahune, faširanci, pašticada, štrukli, sataraš, đuveč…), više povrća, voća i slastica; uneseno i trening u jasnijim bojama'],
  ['2026-12-19e', 'Avatar sad daje i savjete o aplikaciji („Jesi li znao…”) za funkcije koje još nisi probao, često s tipkom koja ih odmah otvori. Isključuju se u Postavkama › Avatar'],
  ['2026-12-19d', 'Prehrana ima svoju karticu u donjoj traci (Povijest je sad pod Napretkom: preklopnik Napredak | Povijest). Uneseno naspram potrošenog treningom i graf za 7 dana. Hrana se dodaje i iz izbornika + ili tipkom + na početnoj'],
  ['2026-12-19d', 'Uredi početnu: pridrži bilo koju karticu, pa strelicama složi redoslijed, ⊖ makni karticu ili je vrati na dnu'],
  ['2026-12-19c', 'Prehrana na početnoj: upis hrane po obrocima, 250 namirnica i jela (sendviči, burgeri, ćevapi, pizza, sarma, gulaš, rižoto…), pretraga proizvoda iz trgovina, Moje namirnice, skeniranje barkoda (baza Open Food Facts), kalorije, proteini, UH i masti, ciljevi i tjedni prosjek. Vidiš je samo ti; karticu možeš maknuti u Postavkama'],
  ['2026-12-19a', 'Pozovi prijatelja (izbornik profila): pošalji poveznicu na Spotter, a prijatelj koji dođe preko nje odmah ulazi bez čekanja na odobrenje. Dovedeni prijatelji broje se za značku Regruter'],
  ['2026-12-18zd', 'Upis odrađenog treninga: tipka „Sve odrađeno” označi sve serije prema planu, pa ispraviš samo ono što je bilo drugačije'],
  ['2026-12-18zc', '9 novih vježbi s fitness treninga (obrnuti stol, obrnuti trbušnjak, Pallof s gumom, nošenje kofera, iskorak u hodu s girjama, izdržaj s girjom u klečanju, most i školjkica s gumom, zamah rukama s podizanjem na prste)'],
  ['2026-12-18zb', 'Uklanjanje bilo koje serije: dvaput brzo dodirni oznaku serije (1, W, F, D ili vrstu u Fokusu) i potvrdi. Dugi pritisak otvara izbor vrste i brisanje'],
  ['2026-12-18za', 'Ekran se više ne gasi dok radi štoperica, odmor između serija ili WOD odbrojavanje'],
  ['2026-12-18u', 'Novo u izborniku profila: Sprave i vježbe. Za svaku spravu i opremu: što je, kako se namjesti, česte greške, koje mišiće radi (na figuri) i sve vježbe na njoj. Jednim dodirom označiš da je imaš u svom gymu'],
  ['2026-12-18t', 'Moj gym: 13 novih sprava (klupa za hip thrust, pendulum, V-squat, sissy, reverse hyper, nordijski pregib, iso-lateral veslanje, ekstenzija leđa, kotačić, rotacija trupa, sanjke, konopci, uže) i 12 novih vježbi uz njih'],
  ['2026-12-18r', 'Značke 2.0: medalje sa sličicama i stupnjevima (bronca, srebro, zlato, dijamant), 36 značaka, sramotne (krumpir!), skrivene i tajna značka mjeseca koju nitko ne zna. Nova značka iskoči uz avatara. Istakni do 3 značke: vidi ih tvoj tim. Profil › Značke'],
  ['2026-12-18o', 'Avatar je oživio: dodirni ga pa napinje mišiće, radi pregibe s bučicama, čučnjeve, pokušava dići preteški uteg, divi se sebi u ogledalu ili maše. Sam od sebe se protegne, pogleda okolo ili zijevne kad je pospan'],
  ['2026-12-18k', 'Novo: tvoj avatar! Raste s treninzima (mišići po skupinama, odjeća po razini), raspoloženje prati oporavak, a na početnoj ti govori zanimljivosti, pohvale i malo te zeza kad ne treniraš. Dodirni ga. Izgled i zezancija: Postavke › Avatar. Može se sakriti s početne'],
  ['2026-12-18j', 'Gotovi planovi provjereni prema znanstvenim smjernicama: dodane serije za bočno rame i listove u planovima za masu. Dodirni „?” uz Gotove planove za objašnjenje izvora'],
  ['2026-12-18i', 'Nova ikona (bučica), pregledniji izbornik + i početna na malim ekranima, kompaktan prikaz novih razina nakon treninga. Serija na vježbi s utegom sad traži upisanu težinu'],
  ['2026-12-18h', 'Urednija početna (najviše jedna dodatna kartica), pregledne Postavke po skupinama i objašnjenja umjesto praznih ekrana za nove korisnike'],
  ['2026-12-18g', 'Obavijesti 🔔 (uključuješ sam, u Postavkama › Obavijesti): podsjetnik sat prije nego obično kreneš na trening, niz u opasnosti, dnevni izazov, kad kum ili tim završi trening i tjedni izvještaj u nedjelju. Na iPhoneu Spotter mora biti na početnom zaslonu'],
  ['2026-12-18f', 'Nove razine: najviše 100, brži napredak, stupnjevi Početnik → Legenda. Kardio sad daje bodove za razinu (po minuti, prema intenzitetu). Po treningu se za mišić broji najviše 20 serija'],
  ['2026-12-18d', 'Zaštita od krivog upisa: najveće dopuštene težine po vrsti opreme (npr. šipka 500 kg, bučica 100 kg) i pitanje „Je li težina točno upisana?” kad upišeš puno više od svog rekorda'],
  ['2026-12-18b', 'Dodirni oznaku pa ti kratko objasni što znači: niz, džoker, tjedni cilj, razina, oznake u treningu (zagrij, superset, do otkaza), procijenjeni max i način plana'],
  ['2026-12-18a', 'Moj gym: 60 vrsta opreme po mišićnim skupinama, 41 nova vježba na spravama (Smith, hack čučanj, butterfly, abduktor…), prekidač Samo moj gym kod dodavanja vježbi i tvoje kardio sprave prve'],
  ['2026-12-17x', 'Uređeniji izgled: mirnije oznake u treningu, ujednačene slike vježbi, ikone umjesto emojija, Prvi koraci kao popis s kvačicama, zagrijavanje se skupi kad kreneš, razina po vježbama sad je u Spotter skoru'],
  ['2026-12-17w', 'Spotter skor (Napredak): jedan broj 0–100 za snagu, radar 6 skupina, najslabija karika i kretanje kroz 12 tjedana'],
  ['2026-12-17v', 'Postavke plana (⚙ u pregledu treninga ili u Uredi): drop tjedan (automatski ili ručno odabrane vježbe), jači tjedan ili lakši tjedan, 1 ili 2 tjedna, i koliko serija plan daje svakom mišiću'],
  ['2026-12-17v', 'Tjedni izvještaj na početnoj u nedjelju i ponedjeljak: usporedba s prošlim tjednom, mišići, rekordi, kardio i mjesto u timu'],
  ['2026-12-17u', 'Drop set (D): tipka „+ Drop set” u treningu doda seriju ~20 % lakšu, bez odmora. „Imam 30 min” sad koristi drop setove na izolacijama'],
  ['2026-12-17u', 'Intenzivni tjedan (Postavke): 7 dana drop setova, pa prijedlog lakšeg tjedna'],
  ['2026-12-17u', 'Podijeli trening ili cijeli plan poveznicom: primatelj stisne „Dodaj u moje planove”'],
  ['2026-12-17u', 'Zaboravljeni trening se sam završi kad dugo nema nove serije. Nove vježbe dobile su slike'],
  ['2026-12-17s', 'Moji planovi › Gotovi planovi: Full body, Gornji/donji, Push/Pull/Noge, Snaga, Gubitak masnoće, Kondicija, Održavanje, Kardio, Cross i Kod kuće. Svoje kopije možeš mijenjati, označiti kvačicom ili obrisati'],
  ['2026-12-17s', '„Predloženi plan” se sad zove „3 day split”'],
  ['2026-12-17r', 'Kardio: + › Kardio za trčanje, bicikl, veslanje i ostalo. Napredak › Kardio pokazuje minute tjedno prema cilju i rekorde'],
  ['2026-12-17r', 'Cross trening: + › Cross trening (WOD) s AMRAP, EMOM, For Time, Tabata i poznatim WOD-ovima (Cindy, Fran, Murph…), rezultati i rekordi'],
  ['2026-12-17r', 'Gotovi planovi: 15 planova (5 ciljeva × 3/4/5 dana) i plan za kod kuće prema opremi. + › Gotovi planovi'],
  ['2026-12-17r', 'Procjena kalorija: uključi u Postavkama (isključeno dok je ne uključiš)'],
  ['2026-12-17q', 'Tim: pehar s tvojim mjestom gore uz profil, kartica tima odmah ispod današnjeg treninga, a vlasnik bira mogu li i članovi pozivati'],
  ['2026-12-17p', 'Tim: napravi tim (Profil › Tim), pozovi prijatelje poveznicom i natječite se u bodovima, tjedno i mjesečno'],
  ['2026-12-17p', 'Ocjena serije: nakon „Serija gotova” jednim dodirom Lako / Taman / Teško. Ocjena mijenja prijedlog težine za idući put'],
  ['2026-12-17p', 'Uz svaki plan kvačica za plan koji pratiš, a tipka Uredi premješta i briše planove i treninge'],
  ['2026-12-17l', 'Novi ekran treninga: prikaz Fokus s velikim tipkama − / + i „Serija gotova”, krugovi napretka po vježbi'],
  ['2026-12-17l', 'Odmor preko cijelog ekrana (−15 / +15 / Preskoči, „Kako je išla serija?”). „Smanji na traku” vraća staru traku'],
  ['2026-12-17l', 'Trening u paru: označeno tko je na redu i velika tipka za njegovu seriju'],
  ['2026-12-17k', 'Umjesto „rutina” sad su treninzi i planovi. Označi svoj tjedni plan (Postavke › Moj tjedni plan) pa ti početna kartica predlaže trening na redu'],
  ['2026-12-17k', 'Dnevni izazov: biraš koliko puta tjedno, a Spotter ga stavlja u dane bez teretane'],
  ['2026-12-17g', 'Novi ekran Tijelo: nova figura, dodir na mišić daje podatke i „Treniraj ovo”, uvidi o ravnoteži, oporavak i zadnja 4 tjedna'],
  ['2026-12-17f', 'Mekši izgled: zaobljene kartice i novo pismo. U Postavkama › Izgled biraš svijetlu, tamnu ili automatsku temu'],
  ['2026-12-17b', 'Novi izgled cijele aplikacije i izbor boje u Postavkama › Izgled'],
  ['2026-12-17b', 'Početni ekran: kartica s današnjim treningom, sažetak tjedna u jednoj traci, a sve ostalo pod „+” u donjoj traci'],
  ['2026-12-17b', 'Dodirni krug gore desno: Moj profil (i profilna slika), Postavke, Partner, Osnovni podaci'],
  ['2026-12-17b', 'Moj gym: upiši koje bučice tvoja teretana ima pa prijedlozi idu samo na postojeće težine'],
  ['2026-12-17b', 'Osnovni podaci: mijenjaš cilj (može ih biti više), broj dana i iskustvo, uz mogućnost novog plana'],
  ['2026-12-17b', 'Godišnji odmor ne prekida niz, a dnevni izazov biraš sam: dani, vrsta i trajanje'],
  ['2026-12-17b', 'Nazivi vježbi su na hrvatskom, engleski piše ispod, a tražilica prepoznaje oba'],
  ['2026-12-17b', 'Partneru šalješ poveznicu i on se poveže jednim dodirom'],
  ['2026-12-17d', 'Sprava zauzeta: tipka uz vježbu nudi zamjenu za iste mišiće'],
  ['2026-12-17d', 'Povijest: slika tjedna i slika mjeseca za Instagram story'],
  ['2026-12-17d', 'Pravila privatnosti su dopunjena: anonimno brojimo koje se funkcije koriste, bez tvog imena i treninga']
];
/* „Što je novo” iskače samo za recap (RECAP), male promjene idu tiho u Pomoć › Što je novo */
const RECAP = {id: 'r2026-12-23', title: 'Spotter je dobio novo ruho ✨', items: [
  'Novi izgled: svako područje u svojoj boji, meke boje u pozadini, svijetla i tamna tema (Postavke › Izgled › Pozadina).',
  'Krugovi dana koje sam biraš (dodirni ih), mjesečni cilj, i drugi krug kad premašiš cilj.',
  'Silueta mišića na današnjem treningu i figure uz vježbe.',
  'Napredak na prvi pogled, svi tvoji rekordi, i vlastita težina uračunata kod zgibova i propadanja.',
  'Moji treninzi kao zasebna kartica, s mapama za sređivanje planova.',
  'Nove vježbe: zgib s trakom, Smith varijante, triceps s ravnom šipkom, V-šipkom i užetom.'
]};
function whatsNewCheck() {
  ls.set('tl_seen_ver', WN_VER);
  if (!S.pid || !RECAP.id || ls.get('tl_recap', null) === RECAP.id) return; ls.set('tl_recap', RECAP.id);
  modal(RECAP.title || 'Što je novo', `<ul style="margin:0;padding-left:18px">${RECAP.items.map(t => `<li class="sm" style="margin-bottom:8px">${esc(t)}</li>`).join('')}</ul><p class="xs mut">Ako nešto ne radi kako treba, javi preko izbornika profila › Pošalji dojam ili grešku.</p><button class="btn p w" id="wnok">Super</button>`, b => b.querySelector('#wnok').onclick = closeModal);
}

/* ---------- smart extra day ---------- */
const DAYN = {'ponedjelj': 1, 'utor': 2, 'srijed': 3, 'četvrt': 4, 'cetvrt': 4, 'petak': 5, 'subot': 6, 'nedjelj': 0}; /* ponedjeljak prije nedjelje: 'ponedjeljak' sadrži 'nedjelj' */
const DAYS3 = {pon: 1, uto: 2, sri: 3, 'čet': 4, cet: 4, pet: 5, sub: 6, ned: 0};
const routineDay = r => { const n = (r.name || '').toLowerCase(); for (const k in DAYN) if (n.includes(k)) return DAYN[k]; const m = n.match(/(^|[^a-zčćžšđ])(pon|uto|sri|čet|cet|pet|sub|ned)(?=[^a-zčćžšđ]|$)/); return m ? DAYS3[m[2]] : null; };
const BIG = ['chest', 'lats', 'midBack', 'quads', 'hamstrings', 'glutes'];
const SMALLT = {forearms: 6, traps: 6, calves: 6, obliques: 4, lowerBack: 4, abs: 6};
function extraDay() {
  const now = new Date(); const dow = now.getDay(); const rs = myR(); const rec = recovery();
  const wk = weekStart(now).getTime(); const thisW = myW().filter(w => w.start >= wk && !w.test);
  const done = fracSets(thisW); const doneR = new Set(thisW.map(w => w.routine));
  const ord = d => (d + 6) % 7; // Mon=0..Sun=6
  const remaining = rs.filter(r => { const d = routineDay(r); return d != null && ord(d) > ord(dow) && !doneR.has(r.id); });
  const planned = fracSets(remaining.map(r => ({entries: r.items.filter(i => !i.opt).map(i => ({ex: i.ex, sets: Array(i.sets).fill({t: 'n'})}))})));
  const tom = rs.find(r => routineDay(r) === (dow + 1) % 7); const after = rs.find(r => routineDay(r) === (dow + 2) % 7);
  const prim = (r, o) => new Set(r ? r.items.filter(i => o || !i.opt).flatMap(i => (EX[i.ex] || {p: []}).p) : []);
  const tP = prim(tom, true), aP = prim(after, false);
  const sc = Object.keys(MUS).map(m => { const tgt = SMALLT[m] || 12; const proj = done[m] + planned[m]; const def = Math.max(0, tgt - proj) / tgt; let f = rec[m] / 100; if (rec[m] < 70) f *= .3; let av = 1; if (tP.has(m)) av = 0; else if (aP.has(m)) av = .6; const w8 = SMALLT[m] ? .6 : 1; return {m, s: def * f * av * w8, rec: rec[m], proj, done: done[m], tgt, tom: tP.has(m), aft: aP.has(m)}; }).filter(x => x.m !== 'lowerBack').sort((a, b) => b.s - a.s);
  let top = sc.filter(x => x.s > .08).slice(0, 3); const light = !top.length;
  const core = x => x.m === 'abs' || x.m === 'obliques';
  sc.filter(x => !x.tom && x.rec >= 60 && x.m !== "lowerBack" && !top.includes(x)).sort((a, b) => a.proj / a.tgt - b.proj / b.tgt).forEach(x => { if (top.length < 3 && !(core(x) && top.some(core))) top.push(x); });
  const avoid = new Set([...tP]); const recent = new Set(myW().filter(w => Date.now() - w.start < 3 * 864e5).flatMap(w => w.entries.map(e => e.ex)));
  const inR = new Set(rs.flatMap(r => r.items.map(i => i.ex))); const tomEx = new Set(tom ? tom.items.map(i => i.ex) : []);
  const items = []; const used = new Set();
  top.forEach(t => { const cands = Object.values(EX).filter(e => e.p.includes(t.m) && e.eq !== 'time' && !used.has(e.id)).map(e => ({e, v: (inR.has(e.id) ? 2 : 0) + (e.img ? 1 : 0) + (recent.has(e.id) ? -1 : 1) + (tomEx.has(e.id) ? -3 : 0) - e.p.filter(x => avoid.has(x)).length * 2 - e.s.filter(x => avoid.has(x)).length * .5})).sort((a, b) => b.v - a.v);
    const n = BIG.includes(t.m) && !light ? 2 : 1; cands.slice(0, n).forEach(({e}) => { used.add(e.id); const small = !BIG.includes(t.m); items.push({ex: e.id, sets: light ? 2 : 3, rmin: small ? 12 : 8, rmax: small ? 20 : 12, rest: small ? 60 : 90, fail: small}); }); });
  return {top, items: items.slice(0, 6), tom, light};
}
function extraDayModal() {
  Usage.hit('extra_day');
  const X = extraDay();
  const why = X.top.map(t => `<div class="mrow" style="flex-wrap:wrap"><span class="n" style="flex:1;width:auto">${MUS[t.m]}</span><span class="v" style="width:auto">${t.rec}% oporavljen</span><span class="xs mut" style="flex-basis:100%">${fmt(t.done)} serija ovaj tjedan${t.proj > t.done ? ', ' + fmt(t.proj - t.done) + ' još u planu' : ''} · cilj ${t.tgt}+${t.aft ? ' · radi se prekosutra, zato lakše' : ''}</span></div>`).join('');
  modal('Dodatni dan', `<p class="sm">${X.tom ? 'Sutra ti je <b>' + esc(X.tom.name) + '</b>, pa izbjegavam mišiće koje on gađa. ' : ''}Biram mišiće koji su odmorni i ovaj tjedan imaju najmanje serija, računajući i treninge koji te još čekaju.</p>
  ${X.light ? '<div class="banner sm">Ovaj tjedan je sve dobro pokriveno. Ako ipak želiš trenirati, ovo je lagani dodatak koji neće smetati sutrašnjem treningu.</div>' : ''}
  <div class="card">${why || '<p class="mut">Nema dovoljno podataka. Odradi par treninga pa probaj ponovno.</p>'}</div>
  ${X.items.length ? `<h2>Prijedlog vježbi</h2>${X.items.map(it => `<div class="pick" style="cursor:default">${EX[it.ex].img ? `<span class="thumb"><img src="img/${esc(it.ex)}_1.jpg" alt=""></span>` : '<span class="thumb"></span>'}<span style="flex:1"><b>${esc(exName(it.ex))}</b><br><span class="xs mut">${it.sets} × ${it.rmin}–${it.rmax}</span></span></div>`).join('')}
  <div style="height:12px"></div><div class="row"><button class="btn p" id="xgo" style="flex:1">Započni</button>${S.profiles.length > 1 ? `<button class="btn" id="xgo2" style="flex:1">${esc(partnerLabel())}</button>` : ''}</div>` : ''}`, b => {
    const go = partner => { closeModal(); startWorkout(null, {items: X.items, name: 'Dodatni dan', quick: true, partner}); };
    const g1 = b.querySelector('#xgo'); if (g1) g1.onclick = () => go(null);
    const g2 = b.querySelector('#xgo2'); if (g2) g2.onclick = () => pickPartner(pp => go(pp));
  });
}

/* ---------- traka odmora se skriva dok je tipkovnica otvorena ---------- */
{ const isTxt = el => el && ((el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range', 'file', 'color'].includes(el.type)) || el.tagName === 'TEXTAREA' || el.isContentEditable);
  document.addEventListener('focusin', ev => { if (isTxt(ev.target)) document.body.classList.add('kbopen'); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isTxt(document.activeElement)) document.body.classList.remove('kbopen'); }, 150)); }
/* ---------- keep bottom bar on the visible screen (iOS) ---------- */
{ const vv = window.visualViewport; let hostGap = 0;
  const fix = () => { let gap = 0; if (vv) { gap = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)); if (gap > 120) gap = 0; } document.documentElement.style.setProperty('--kb', Math.max(gap, hostGap) + 'px'); };
  try { const st = document.createElement('div'); st.setAttribute('aria-hidden', 'true'); st.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:400px;opacity:0;pointer-events:none;z-index:-1'; document.body.appendChild(st);
    const th = []; for (let i = 0; i <= 200; i++) th.push(i / 200);
    new IntersectionObserver(es => { const e = es[es.length - 1]; const b = e.boundingClientRect; const r = e.intersectionRect; hostGap = r.height > 0 ? Math.max(0, Math.min(400, Math.round(b.bottom - r.bottom))) : 0; fix(); }, {threshold: th}).observe(st); } catch (e) {}
  if (vv) { vv.addEventListener('resize', fix); vv.addEventListener('scroll', fix); }
  window.addEventListener('orientationchange', () => setTimeout(fix, 300));
  document.addEventListener('focusout', () => setTimeout(() => { window.scrollTo(window.scrollX, window.scrollY); fix(); }, 120)); fix(); }
/* ---------- boot ---------- */
function applyOutbox() {
  const A = {profiles: 'profiles', routines: 'routines', exercises: 'custom', workouts: 'workouts', bodyweight: 'bw'};
  Object.values(Outbox.all()).forEach(it => {
    if (A[it.col]) { const arr = S[A[it.col]]; const i = arr.findIndex(x => x.id === it.id); if (it.data === null) { if (i >= 0) arr.splice(i, 1); } else if (i >= 0) arr[i] = {id: it.id, ...it.data}; else arr.push({id: it.id, ...it.data}); }
    else if (it.col === 'private' && it.id === S.pid && it.data) S.basics = it.data;
    else if (it.col === 'drafts') { if (it.data === null) delete S.drafts[it.id]; else try { S.drafts[it.id] = JSON.parse(it.data.draft); } catch (e) { ErrLog.soft(e, 'draftParse'); } }
  });
}
function loadSnap(snap) {
  S.offline = true;
  Object.assign(Cloud.owners, snap.owners || {}); Cloud.partner = snap.partner || null;
  S.profiles = snap.profiles || []; S.routines = snap.routines || []; S.custom = snap.custom || []; S.workouts = snap.workouts || []; S.bw = snap.bw || []; S.drafts = snap.drafts || {};
  const mine = S.profiles.find(x => Cloud.owners['profiles/' + x.id] === Cloud.user.id);
  S.pid = mine ? mine.id : null; S.me = Cloud.user.id; S.basics = snap.basics || {}; S.partnerBasics = snap.partnerBasics || null;
  applyOutbox();
  if (mine) { const l = ls.get('tl_draft_' + mine.id, null); if (l && l.entries) S.drafts[mine.id] = l; }
  rebuildEx();
  S.tab = ls.get('tl_tab', 'train'); S.bodyMode = ls.get('tl_bm', 'vol');
  if (S.pid && S.drafts[S.pid] && S.drafts[S.pid].entries) { S.active = S.drafts[S.pid]; S.active.open = false; }
  render(); toast('Nema signala: radiš offline, promjene se šalju kad se signal vrati');
}
async function load() {
  const [p, r, c, w, d, bw, pv] = await Promise.all(['profiles', 'routines', 'exercises', 'workouts', 'drafts', 'bodyweight', 'private'].map(x => Store.list(x)));
  S.profiles = p; S.routines = r; S.custom = c; S.workouts = w;
  S.bw = bw.filter(x => Cloud.isMine('bodyweight', x.id, x));
  d.forEach(x => { try { S.drafts[x.id] = JSON.parse(x.draft); } catch (e) { ErrLog.soft(e, 'draftParse'); } });
  const mine = p.find(x => Cloud.owners['profiles/' + x.id] === Cloud.user.id);
  S.pid = mine ? mine.id : null; S.me = Cloud.user.id;
  const strip = o => { if (!o) return null; const {id, ...rest} = o; return rest; };
  S.basics = mine ? strip(pv.find(x => x.id === mine.id)) || {} : null;
  const pp = partnerProf(); S.partnerBasics = pp ? strip(pv.find(x => x.id === pp.id)) : null;
  if (mine && pp && pp.color === mine.color) pp.color = COLORS.find(x => x !== mine.color);
  if (mine && !S.drafts[mine.id]) { const l = ls.get('tl_draft_' + mine.id, null); if (l && l.entries) S.drafts[mine.id] = l; }
  applyOutbox();
  rebuildEx();
  S.tab = ls.get('tl_tab', 'train'); S.bodyMode = ls.get('tl_bm', 'vol');
  if (S.pid && S.drafts[S.pid] && S.drafts[S.pid].entries) { S.active = S.drafts[S.pid]; S.active.open = false; }
  render(); snapSave();
  if (!autoFinishCheck() && !partnerLinkCheck() && !teamLinkCheck() && !shareLinkCheck()) whatsNewCheck();
  Team.refresh(); setTimeout(() => Push.sync(), 4000);
  seedReady().catch(e => console.error(e));
}
async function boot() {
  { const q = new URLSearchParams(location.search); const pc = q.get('pc'); if (pc && /^[A-Z0-9]{6}$/i.test(pc)) { ls.set('tl_pc', pc.toUpperCase()); history.replaceState(null, '', location.pathname); } const sp = q.get('sp'); if (sp && /^[A-Z0-9]{6,16}$/i.test(sp)) { ls.set('tl_sp', sp.toUpperCase()); history.replaceState(null, '', location.pathname); } const tc = q.get('t'); if (tc && /^[A-Z0-9]{6,16}$/i.test(tc)) { ls.set('tl_tc', tc.toUpperCase()); history.replaceState(null, '', location.pathname); } if (q.get('fb') === '1') { ls.set('tl_openfb', 1); history.replaceState(null, '', location.pathname); } const iv = q.get('inv'); if (iv && /^[A-Z0-9]{6,12}$/i.test(iv)) { ls.set('tl_inv', iv.toUpperCase()); history.replaceState(null, '', location.pathname); } }
  let session = null; try { ({data: {session}} = await Cloud.sb.auth.getSession()); } catch (e) {}
  const lastU = ls.get('tl_last_user', null);
  if (!session && !navigator.onLine && lastU && ls.get('tl_snap_' + lastU.id, null)) { Cloud.user = lastU; return loadSnap(ls.get('tl_snap_' + lastU.id)); }
  if (!session) { const h = new URLSearchParams((location.hash || '').slice(1) || location.search.slice(1)); const er = h.get('error_description'); if (er) history.replaceState(null, '', location.pathname); renderAuth('in'); if (er) { const m = document.getElementById('amsg'); m.textContent = 'Prijava nije uspjela: ' + er.replace(/\+/g, ' '); m.style.display = 'block'; } return; }
  Cloud.user = session.user; ls.set('tl_last_user', {id: session.user.id, email: session.user.email});
  if (/[?&]reset=1/.test(location.search)) return renderAuth('newpw');
  if (location.hash && /access_token|type=/.test(location.hash)) history.replaceState(null, '', location.pathname);
  const snap = ls.get('tl_snap_' + Cloud.user.id, null);
  const {data: mem, error: memErr} = await Cloud.sb.from('members').select('status').eq('uid', Cloud.user.id).then(r => r, e => ({error: e}));
  if (memErr && snap) return loadSnap(snap);
  let st = mem && mem[0] ? mem[0].status : 'pending';
  if (st === 'pending' && ls.get('tl_inv', null)) { try { const {data: ir, error: ie} = await Cloud.sb.rpc('invite_redeem', {p_code: ls.get('tl_inv')}); if (!ie && ir && ir.status === 'approved') { st = 'approved'; S.invBy = ir.by || 'prijatelj'; } if (!ie || /invalid_code/.test(ie.message || '')) ls.set('tl_inv', null); } catch (e) {} }
  if (st !== 'approved') { const tc = ls.get('tl_tc', null); if (tc) { try { const {data: tj, error} = await Cloud.sb.rpc('team_join', {p_code: tc}); if (!error) { ls.set('tl_tc', null); if (tj && tj.status === 'member') { st = 'approved'; S.invBy = S.invBy || 'tim „' + (tj.name || '') + '”'; } } } catch (e) {} } if (st !== 'approved') return renderPending(st); }
  await Outbox.flush();
  try { await Cloud.loadPartner(); if (await Cloud.isAdmin()) { S.isAdmin = true; if (S.tab === 'train') render(); const {count} = await Cloud.sb.from('members').select('uid', {count: 'exact', head: true}).eq('status', 'pending'); S.pendingN = count || 0; try { const r = await Cloud.sb.from('feedback').select('id', {count: 'exact', head: true}).eq('status', 'new'); S.fbN = r.count || 0; } catch (e) {} } await load(); }
  catch (e) { if (snap) return loadSnap(snap); $('#app').innerHTML = '<div class="wrap" style="padding-top:40px"><p>Ne mogu dohvatiti podatke. Provjeri internet pa pokušaj ponovno.</p><button class="btn p" onclick="location.reload()">Pokušaj ponovno</button></div>'; return; }
  if (S.pendingN != null && ls.get('tl_openfb', null)) { ls.set('tl_openfb', null); setTimeout(() => feedbackModal('all'), 600); }
  const touch = () => { if (Date.now() - (ls.get('tl_seen_t', 0) || 0) > 10 * 60000 && navigator.onLine) { ls.set('tl_seen_t', Date.now()); Cloud.sb.rpc('touch_seen').then(() => {}, () => {}); } }; touch(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') touch(); });
  Cloud.sb.rpc('invite_count').then(({data}) => { if (typeof data === 'number') { S.invN = data; ls.set('tl_invN', data); } }, () => {});
  if (S.invBy) setTimeout(() => toast('Dobrodošao u Spotter! Pozvao te ' + S.invBy), 800);
  Cloud.sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') location.reload(); });
  setInterval(() => { try { autoFinishCheck(); } catch (e) { ErrLog.soft(e, 'autoFinish'); } }, 60000);
  setInterval(() => { if (S.active && S.active.open && !S.active.editing) { const t = document.querySelector('.wohd .tt span'); if (t) t.textContent = Math.floor((Date.now() - S.active.start) / 60000) + ' min · ' + S.active.entries.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0) + ' serija gotovo'; } }, 30000);
}
boot();
}
/* bez zumiranja dvostrukim dodirom (iPhone ponekad ne poštuje touch-action): drugi dodir unutar 300 ms ne zumira, nego se izvrši kao običan klik; povlačenje i štipanje rade normalno */
(() => { let last = 0, moved = false; document.addEventListener('touchstart', e => { moved = e.touches.length > 1; }, {passive: true}); document.addEventListener('touchmove', () => { moved = true; }, {passive: true});
  document.addEventListener('touchend', e => { const now = Date.now(), t = e.target; if (!moved && !e.touches.length && now - last < 300 && t && t.closest && !t.closest('input,textarea,select,[contenteditable]')) { e.preventDefault(); t.click(); } last = moved ? 0 : now; }, {passive: false}); })();
