/* Spotter web: Supabase prijava, spremanje i povezivanje partnera */
const SB_URL = 'https://dpxosjtqookbltyiquhb.supabase.co';
const SB_KEY = 'sb_publishable_8xQOrVhJdhyO7rfcz7RfdA_GDo-itbU';
/* u aplikaciji (Android/iOS) adresa je localhost/capacitor, a poveznice (pozivnice, e-mail za lozinku) moraju voditi na pravu stranicu */
const APP_URL = (window.SPOTTER_NATIVE || !/^https?:$/.test(location.protocol) || /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(location.origin)) ? 'https://spotter-gym.github.io/' : location.origin + location.pathname.replace(/index\.html$/, '');
/* poveznica iz e-maila za novu lozinku: zapamti prije nego što je prijava pročita i makne iz adrese */
window.__rec = /type=recovery/.test(location.hash || '');

const Cloud = {
  sb: window.supabase.createClient(SB_URL, SB_KEY, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit'}}),
  user: null,
  partner: null,
  owners: {},
  key: (col, id) => col + '/' + id,

  async list(col) {
    const out = []; let from = 0;
    for (;;) {
      const {data, error} = await this.sb.from('docs').select('id,owner,data').eq('col', col).range(from, from + 999);
      if (error) throw error;
      data.forEach(r => { this.owners[this.key(col, r.id)] = r.owner; out.push({id: r.id, ...r.data}); });
      if (data.length < 1000) break; from += 1000;
    }
    return out;
  },
  ownerFor(col, id, data) {
    const k = this.key(col, id);
    if (this.owners[k]) return this.owners[k];
    const pid = (col === 'drafts' || col === 'private') ? id : data && data.profile;
    if (pid && this.owners[this.key('profiles', pid)]) return this.owners[this.key('profiles', pid)];
    return this.user.id;
  },
  isMine(col, id, data) { return this.ownerFor(col, id, data) === this.user.id; },
  async put(col, id, data) {
    const owner = this.ownerFor(col, id, data);
    const {error} = await this.sb.from('docs').upsert({col, id, owner, data});
    if (error) throw error;
    this.owners[this.key(col, id)] = owner;
  },
  async del(col, id) {
    const {error} = await this.sb.from('docs').delete().eq('col', col).eq('id', id);
    if (error) throw error;
  },

  async loadPartner() {
    const {data, error} = await this.sb.from('partners').select('a,b');
    if (error) throw error;
    const r = data && data[0];
    this.partner = r ? (r.a === this.user.id ? r.b : r.a) : null;
    return this.partner;
  },
  async makeCode() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    await this.sb.from('invites').delete().eq('owner', this.user.id);
    for (let t = 0; t < 5; t++) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => abc[b % abc.length]).join('');
      const {error} = await this.sb.from('invites').insert({code});
      if (!error) return code;
    }
    throw new Error('code');
  },
  async redeem(code) {
    const {data, error} = await this.sb.rpc('redeem_invite', {p_code: code});
    if (error) throw error;
    return data;
  },
  async unlink() {
    const {error} = await this.sb.from('partners').delete().or(`a.eq.${this.user.id},b.eq.${this.user.id}`);
    if (error) throw error;
    this.partner = null;
  },
  _admin: null,
  async isAdmin() { if (this._admin === null) { const {data} = await this.sb.from('admins').select('uid').eq('uid', this.user.id); this._admin = !!(data && data.length); } return this._admin; },
  async signOut() { try { if (this.user) { localStorage.removeItem('tl_snap_' + this.user.id); localStorage.removeItem('tl_last_user'); } } catch (e) {} await this.sb.auth.signOut().catch(() => {}); location.reload(); }
};

/* Preuzimanje slika umjesto Claude "downloads" API-ja */
const Downloads = {
  async save({filename, data}) {
    const file = new File([data], filename, {type: data.type || 'image/png'});
    if (navigator.canShare && navigator.canShare({files: [file]})) { try { await navigator.share({files: [file]}); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
};
window.claude = {use: async name => name === 'downloads' ? Downloads : null};

/* ---------- ekran prijave ---------- */
function authErr(e) {
  const m = (e && (e.message || e.code)) || '';
  if (/Invalid login credentials/i.test(m)) return 'Pogrešan e-mail ili lozinka.';
  if (/Email not confirmed/i.test(m)) return 'E-mail još nije potvrđen. Otvori poveznicu iz poruke koju smo ti poslali.';
  if (/already registered|already exists/i.test(m)) return 'Ovaj e-mail je već registriran. Prijavi se.';
  if (/Password should be|weak/i.test(m)) return 'Lozinka mora imati barem 8 znakova.';
  if (/rate limit|too many/i.test(m)) return 'Previše pokušaja. Pričekaj malo pa pokušaj ponovno.';
  if (/valid email|invalid.*email/i.test(m)) return 'Upiši ispravan e-mail.';
  return 'Nešto nije uspjelo. Pokušaj ponovno.';
}
function renderAuth(mode) {
  mode = mode || 'in';
  document.getElementById('nav').style.display = 'none';
  const T = {in: ['Prijava', 'Prijavi se'], up: ['Novi račun', 'Napravi račun'], reset: ['Zaboravljena lozinka', 'Pošalji poveznicu'], newpw: ['Nova lozinka', 'Spremi lozinku']}[mode];
  document.getElementById('app').innerHTML = `<div class="wrap" style="padding-top:40px"><div style="margin-bottom:14px">${window.LOGO_SVG.replace('class="logo"', 'class="logo" style="width:64px;height:64px"')}</div>
  <h1 class="cond" style="font-size:48px;line-height:1;margin:0 0 4px">Spotter</h1><p class="cond" style="color:var(--acc);margin:0 0 16px;font-size:18px;letter-spacing:1px">DNEVNIK TRENINGA</p>
  ${mode === 'in' || mode === 'up' ? `<button class="btn w" id="agg" style="display:flex;align-items:center;justify-content:center;gap:10px;background:#fff;color:#1f1f1f;font-weight:700;margin-bottom:12px"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>Nastavi s Googleom</button><p class="xs mut" style="text-align:center;margin:0 0 12px">ili e-mailom</p>` : ''}
  <div class="card"><b>${T[0]}</b><div style="height:10px"></div>
  <form id="af" autocomplete="on">
  ${mode !== 'newpw' ? `<label class="sm mut" for="ae">E-mail</label><input class="in" id="ae" type="email" autocomplete="email" required><div style="height:10px"></div>` : ''}
  ${mode !== 'reset' ? `<label class="sm mut" for="ap">Lozinka</label><input class="in" id="ap" type="password" minlength="8" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" required><div style="height:12px"></div>` : ''}
  <p class="sm" id="amsg" style="color:var(--fail);margin:0 0 10px;display:none"></p>
  <button class="btn p w" id="ago" type="submit">${T[1]}</button></form>
  ${mode === 'in' ? `<div style="height:10px"></div><div class="row"><button class="btn sm" id="aup" style="flex:1">Napravi račun</button><button class="btn sm" id="arst" style="flex:1">Zaboravio sam lozinku</button></div>` : mode !== 'newpw' ? `<div style="height:10px"></div><button class="btn sm w" id="ain">Natrag na prijavu</button>` : ''}
  </div>${mode === 'up' ? '<p class="xs mut">Poslat ćemo ti e-mail s poveznicom za potvrdu računa.</p>' : ''}<p class="xs mut" style="text-align:center">Spotter je u testiranju: nove račune odobravamo ručno. · <a href="privatnost.html" target="_blank" class="mut">Pravila privatnosti</a></p></div>`;
  const $$ = id => document.getElementById(id);
  const msg = (t, ok) => { const m = $$('amsg'); m.textContent = t; m.style.display = 'block'; m.style.color = ok ? 'var(--acc)' : 'var(--fail)'; };
  if ($$('agg')) $$('agg').onclick = async () => { const {error} = await Cloud.sb.auth.signInWithOAuth({provider: 'google', options: {redirectTo: APP_URL}}); if (error) msg(authErr(error)); };
  if ($$('aup')) $$('aup').onclick = () => renderAuth('up');
  if ($$('arst')) $$('arst').onclick = () => renderAuth('reset');
  if ($$('ain')) $$('ain').onclick = () => renderAuth('in');
  $$('af').onsubmit = async ev => {
    ev.preventDefault(); const btn = $$('ago'); btn.disabled = true;
    const email = $$('ae') ? $$('ae').value.trim() : '', pw = $$('ap') ? $$('ap').value : '';
    try {
      if (mode === 'in') { const {error} = await Cloud.sb.auth.signInWithPassword({email, password: pw}); if (error) throw error; location.reload(); return; }
      if (mode === 'up') { const {data, error} = await Cloud.sb.auth.signUp({email, password: pw, options: {emailRedirectTo: APP_URL}}); if (error) throw error; if (data.session) { location.reload(); return; } msg('Gotovo! Provjeri e-mail i otvori poveznicu za potvrdu, pa se prijavi.', true); }
      if (mode === 'reset') { const {error} = await Cloud.sb.auth.resetPasswordForEmail(email, {redirectTo: APP_URL + '?reset=1'}); if (error) throw error; msg('Ako račun postoji, poslali smo ti e-mail s poveznicom.', true); }
      if (mode === 'newpw') { const {error} = await Cloud.sb.auth.updateUser({password: pw}); if (error) throw error; location.replace(APP_URL); return; }
    } catch (e) { msg(authErr(e)); }
    btn.disabled = false;
  };
}

/* ---------- PWA: instalacija (Android) ---------- */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__bip = e; });
/* ---------- PWA: service worker i obavijest o novoj verziji ---------- */
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.SPOTTER_NATIVE) {
  navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(reg => {
    /* nova verzija: nikad usred upisa. Primijeni se sama kad je aplikacija u pozadini ili zatvorena,
       odmah samo ako je upravo otvorena i ništa nije u tijeku; inače diskretna traka „Osvježi” */
    const ask = w => { if (!w) return; window.__swWaiting = w;
      const safe = () => !(window.__spotterBusy && window.__spotterBusy(true));
      if (performance.now() < 4000 && safe()) { w.postMessage('skip'); return; }
      if (!document.querySelector('.updbar')) { const b = document.createElement('button'); b.className = 'updbar'; b.textContent = 'Nova verzija je spremna. Dodirni za osvježavanje kad završiš (ništa se ne gubi)'; b.onclick = () => { if (window.__spotterSave) window.__spotterSave(); w.postMessage('skip'); }; document.body.appendChild(b); setTimeout(() => b.classList.add('min'), 8000); }
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && window.__swWaiting) { if (window.__spotterSave) window.__spotterSave(); window.__swWaiting.postMessage('skip'); } }); };
    if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); }); });
    /* zaštita od zaglavljene stare kopije: version.json uvijek s mreže; ako je objavljena novija verzija, odmah je preuzmi
       i primijeni čim je sigurno (nije trening u tijeku ni upis), bez obzira koliko je aplikacija otvorena */
    const verChk = () => { if (!navigator.onLine) return;
      fetch('version.json?t=' + Date.now(), {cache: 'no-store'}).then(r => r.ok ? r.json() : null).then(j => {
        const cur = window.SPOTTER_VER; if (!j || !j.v || !cur || j.v <= cur) return;
        window.__stale = j.v; reg.update().catch(() => {});
        const go = () => { const safe = !(window.__spotterBusy && window.__spotterBusy(true)); if (!safe) return false;
          if (window.__swWaiting || reg.waiting) { if (window.__spotterSave) window.__spotterSave(); (window.__swWaiting || reg.waiting).postMessage('skip'); return true; }
          return false; };
        let n = 0; const t = setInterval(() => { if (go() || ++n > 40) clearInterval(t);
          /* ako se nova ne pojavi ni nakon 20 s, očisti spremljene datoteke i učitaj iznova (jednom po verziji) */
          if (n === 40 && !(window.__spotterBusy && window.__spotterBusy(true)) && sessionStorage.getItem('spotter_purge') !== j.v) { sessionStorage.setItem('spotter_purge', j.v); if (window.__spotterSave) window.__spotterSave();
            caches.keys().then(ks => Promise.all(ks.filter(k => k !== 'spotter-img').map(k => caches.delete(k)))).then(() => reg.unregister()).then(() => location.reload()); } }, 500);
      }).catch(() => {}); };
    setTimeout(verChk, 1500); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verChk(); });
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  /* nova verzija se aktivira sama; ako je trening otvoren, čeka da ga zatvoriš ili izađeš iz aplikacije */
  let reloading = false;
  const doReload = () => { if (reloading) return; reloading = true; location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    /* do zamjene dolazi samo na naš zahtjev (pozadina, dodir ili odmah pri otvaranju), pa je osvježavanje sigurno; u pozadini se osvježi tek kad se korisnik vrati */
    if (document.visibilityState === 'hidden') { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') doReload(); }, {once: true}); return; }
    doReload();
  });
}
