// ==UserScript==
// @name         VCGamers Auto Promo
// @namespace    local
// @version      4.9.1
// @description  Refresh jam 15:00:00, pilih produk, isi promo + ID, pilih QRIS, bayar
// @match        https://vcgamers.com/*
// @match        https://www.vcgamers.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      api.isan.eu.org
// @connect      proceck-api.vercel.app
// @connect      discord.com
// @connect      discordapp.com
// @connect      *
// ==/UserScript==

(function () {
  'use strict';

  /* ================= PENGATURAN ================= */
  // Tidak ada ID di file ini. Akun disimpan di browser lewat menu (tap badge di atas layar).

  const CFG = {
    PRODUCT: 'FF',             // produk awal 'FF' / 'WDP' (bisa diganti lewat menu: tap badge)
    REFRESH_AT: '15:00:00.000', // jam refresh (jam HP/PC)
    TEST_DELAY_SEC: 0,          // >0 = mode tes: refresh N detik setelah halaman dibuka (abaikan REFRESH_AT)
    CARD_FALLBACK_ANY: false,   // true = kalau kartu promo tak ada, klik kartu mana saja (untuk tes)
    CARD_FIRST: false,            // true = cari kartu lewat kata kunci 'card' dulu, baru lewat judul kode promo
    BADGE_ALPHA: 0.5,           // keburaman latar pil: 0.25 = kaca 75% transparan, 0.5 = sedang, 0.8 = hampir solid
    BADGE_TOP: '104px',         // jarak pil status dari atas layar (di bawah header VCGamers)
    DRY_RUN: false,             // true = berhenti sebelum klik "Bayar" (tidak bikin pesanan)
    PAYMENT: 'qris',            // teks metode bayar
    MAX_PROMO_RETRY: 30,        // berapa kali coba ulang pasang promo
    TIMEOUT_MS: 90000,          // batas waktu seluruh proses
  };
  const PROFILES = {
    // card = kata kunci teks kartu nominal yang diklik (huruf kecil semua)
    FF:  { code: 'FFSERIBUAN',  card: ['flash sale'] },
    // skip = kartu yang memuat kata ini dilewati (supaya Weekly Diamond Pass x2 / x3 tidak terpilih)
    // head = judul alternatif yang juga dipakai mencari kartu (kartu pertama di bawahnya), selain judul yang memuat kode promo.
    // ML flash sale: judulnya "Flash Sale MLBB" (tanpa kode), kartunya "Weekly Diamond Pass (Indo)".
    WDP: { code: 'WDPSERIBUAN', card: ['weekly diamond pass'], skip: ['x2', 'x3'], head: ['flash sale mlbb'] },
  };
  /* ============================================== */

  const KEY = 'vc_armed';
  // Refresh ulang otomatis: dari catatan nyata, kartu flash sale baru tersedia ~15:00:07-15:00:13 dan HARUS refresh lagi untuk melihatnya.
  // Tiap halaman dimuat, kalau kartu belum ada setelah WAIT_MS -> refresh lagi, maksimal MAX kali / WINDOW_MS sejak refresh pertama.
  const CAMP_KEY = 'vc_camp';
  const RELOAD = { WAIT_MS: 1400, MAX: 14, WINDOW_MS: 45000 };
  const campGet = () => { try { return JSON.parse(sessionStorage.getItem(CAMP_KEY) || 'null'); } catch (e) { return null; } };
  const campSet = (c) => { try { sessionStorage.setItem(CAMP_KEY, JSON.stringify(c)); } catch (e) {} };
  const resolveProduct = () => { try { const p = JSON.parse(localStorage.getItem('vc_accounts_v1')).product; if (p === 'FF' || p === 'WDP') return p; } catch (e) {} return CFG.PRODUCT; };
  const isMine = (e) => badge.contains(e) || panel.contains(e); // elemen milik script ini (badge + menu) jangan ikut dicari/diklik
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s)).filter((e) => !isMine(e));
  const inView = (e) => {
    const r = e.getBoundingClientRect(), vh = window.innerHeight || 800;
    if (r.width <= 0 || r.height <= 0 || r.bottom <= 0 || r.top >= vh) return false;
    for (let q = e, k = 0; q && k < 8; q = q.parentElement, k++) { const cs = getComputedStyle(q); if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.1) return false; }
    return true;
  };
  const pageText = () => Array.from(document.body.children).filter((e) => e !== badge && e !== panel).map((e) => e.innerText || '').join(' ').toLowerCase();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const tx = (e) => (e.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
  };
  const find = (sel, pred) =>
    $$(sel)
      .filter((e) => { const t = tx(e); return t.length < 250 && pred(t, e) && vis(e); })
      .sort((a, b) => tx(a).length - tx(b).length)[0];
  const btn = (pred) => find('button,[role=button],a,div[class*=btn]', pred);
  const isDis = (e) => !!(e.disabled || e.getAttribute('aria-disabled') === 'true' || /disabled/i.test(e.className || ''));

  function click(e) {
    e.scrollIntoView({ block: 'center' });
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((t) =>
      e.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true }))
    );
  }
  // layar ikut ke bagian yang sedang dikerjakan (hanya digeser kalau elemennya belum kelihatan jelas)
  const goTo = (e) => {
    try {
      const r = e.getBoundingClientRect(), vh = window.innerHeight || 800;
      if (r.top < 110 || r.bottom > vh - 170) e.scrollIntoView({ block: 'center' });
    } catch (err) {}
  };
  // sentuhan seperti jari asli di titik tengah elemen (pointer + touch + mouse + click), TANPA menggeser layar
  function tap(e) {
    const r = e.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    let t = document.elementFromPoint(x, y);
    if (!t || !(e.contains(t) || t.contains(e))) t = e;
    const base = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y };
    const PE = window.PointerEvent || MouseEvent;
    const fire = (type, C, extra) => { try { t.dispatchEvent(new C(type, Object.assign({}, base, extra))); } catch (err) {} };
    const touch = (type) => {
      try {
        const tc = new Touch({ identifier: 1, target: t, clientX: x, clientY: y });
        const list = type === 'touchend' ? [] : [tc];
        t.dispatchEvent(new TouchEvent(type, Object.assign({}, base, { touches: list, targetTouches: list, changedTouches: [tc] })));
      } catch (err) {}
    };
    const pe = { pointerId: 1, pointerType: 'touch', isPrimary: true };
    fire('pointerdown', PE, pe); touch('touchstart'); fire('mousedown', MouseEvent);
    fire('pointerup', PE, pe); touch('touchend'); fire('mouseup', MouseEvent);
    fire('click', MouseEvent);
  }
  function setVal(el, v) {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
    el.focus();
    setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ---------- badge status (pil kaca transparan 75%) ----------
  const hms = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((v) => String(v).padStart(2, '0')).join(':');
  };
  const H = {}; // elemen hero di panel (ikut update saat countdown jalan)
  const badge = document.createElement('div');
  badge.className = 'vca-bar';
  badge.dataset.state = 'idle';
  badge.style.top = CFG.BADGE_TOP;
  badge.setAttribute('role', 'status');
  const mk = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; };
  const bLogo = mk('img', 'vca-bl'); bLogo.alt = '';
  const pLogo = mk('img', 'vca-pl'); pLogo.alt = '';
  const bTxt = mk('div', 'vca-bt'), bRt = mk('div', 'vca-br');
  const bFill = mk('i', 'vca-bfill');
  const bLine = mk('div', 'vca-bline'); bLine.append(bFill);
  const bDot = mk('i', 'vca-bdot');
  const card = mk('div', 'vca-card'); card.append(bLogo, bTxt, bRt, bLine);
  const pin = mk('div', 'vca-pin'); pin.append(pLogo, bDot);
  badge.append(card, pin);
  document.body.appendChild(badge);
  const setT = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const setD = (e, v) => { if (e.style.display !== v) e.style.display = v; };
  // mengecil jadi logo saat di-scroll (hanya saat menunggu); melebar lagi di paling atas atau saat proses jalan
  let scrolled = false;
  const syncMini = () => { const st = badge.dataset.state; badge.classList.toggle('vca-mini', scrolled && (st === 'wait' || st === 'idle')); };
  let sraf = 0;
  window.addEventListener('scroll', (ev) => {
    const t = ev.target;
    if (t && t.nodeType === 1 && (badge.contains(t) || panel.contains(t))) return;
    const y = (!t || t === document || t === document.documentElement || t === document.body) ? window.scrollY : (t.scrollTop || 0);
    if (y > 36) scrolled = true; else if (y <= 12 && window.scrollY <= 12) scrolled = false;
    if (!sraf) sraf = requestAnimationFrame(() => { sraf = 0; syncMini(); });
  }, { passive: true, capture: true });
  const say = (m, r, pct) => {
    const grn = /^SELESAI|DRY RUN sukses/.test(m), red = /^STOP/.test(m) && !grn;
    const cd = !!(r && /^\d\d:/.test(r));
    const clean = m.replace(/^STOP: /, '').replace(/^SELESAI, /, '');
    const parts = cd ? clean.split(' - ') : [clean];
    setT(bTxt, cd ? parts[0] : (red ? 'Stop: ' : '') + clean.charAt(0).toUpperCase() + clean.slice(1));
    setT(bRt, cd ? r : '');
    setD(bRt, cd ? '' : 'none');
    const st = grn ? 'ok' : red ? 'err' : cd ? 'wait' : 'run';
    if (badge.dataset.state !== st) { badge.dataset.state = st; syncMini(); }
    const sc = cd && typeof pct === 'number' ? Math.max(0.03, Math.min(1, pct / 100)) : 1;
    bFill.style.transform = 'scaleX(' + sc.toFixed(3) + ')';
    try { const lg = LOGO[resolveProduct()]; if (bLogo.dataset.p !== lg.slice(-24)) { bLogo.src = lg; pLogo.src = lg; bLogo.dataset.p = lg.slice(-24); } } catch (e) {}
    H.last = { clean: parts[0], acc: parts[1] || '', r: r || '', cd, st };
    if (H.card && H.card.isConnected && H.paint) H.paint();
  };

  // ---------- penyimpanan akun (dipakai bersama file tes & asli) ----------
  const STORE = 'vc_accounts_v1';
  const defaults = () => ({
    FF:  [],
    WDP: [],
    sel: { FF: 0, WDP: 0 },
    product: CFG.PRODUCT,
  });
  const loadStore = () => {
    try { const o = JSON.parse(localStorage.getItem(STORE)); if (o && Array.isArray(o.FF) && Array.isArray(o.WDP) && o.sel) return o; } catch (e) {}
    return defaults();
  };
  const saveStore = (o) => { try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) {} };
  const curAcc = (prod) => { const o = loadStore(); const l = o[prod]; return l[Math.min(o.sel[prod] || 0, l.length - 1)]; };

  // ---------- cek ID lewat API (hanya dipakai saat menyimpan akun) ----------
  const httpGet = (url) => new Promise((resolve, reject) => {
    if (typeof GM_xmlhttpRequest === 'function') {
      GM_xmlhttpRequest({
        method: 'GET', url, timeout: 8000,
        onload: (r) => resolve({ status: r.status, text: r.responseText }),
        onerror: () => reject(new Error('koneksi gagal')),
        ontimeout: () => reject(new Error('waktu habis')),
      });
    } else {
      const t = setTimeout(() => reject(new Error('waktu habis')), 10000);
      fetch(url).then(async (r) => { clearTimeout(t); resolve({ status: r.status, text: await r.text() }); })
        .catch(() => { clearTimeout(t); reject(new Error('koneksi gagal')); });
    }
  });
  const pickNick = (o) => {
    if (!o || typeof o !== 'object') return '';
    for (const k of ['nickname', 'name', 'username', 'userName', 'nick']) if (typeof o[k] === 'string' && o[k].trim()) return o[k].trim();
    for (const k of Object.keys(o)) { const v = pickNick(o[k]); if (v) return v; }
    return '';
  };
  // hasil: {status:'ok', name} | {status:'notfound'} | {status:'error', error}
  // - tiap API dicoba 2x (jeda 1,5 detik) kalau error server/jaringan, seperti HTTP 504
  // - semua API ditanya; satu saja yang menemukan nama = ID benar
  // - "tidak ditemukan" baru dipastikan kalau tidak ada API yang menemukan
  async function checkId(prod, id, zone, onRetry) {
    const e = encodeURIComponent;
    const providers = prod === 'FF'
      ? ['https://api.isan.eu.org/nickname/ff?id=' + e(id), 'https://proceck-api.vercel.app/api/ff/' + e(id)]
      : ['https://api.isan.eu.org/nickname/ml?id=' + e(id) + '&server=' + e(zone), 'https://proceck-api.vercel.app/api/ml/' + e(zone) + '/' + e(id)];
    const ask = async (url) => {
      let err = 'API tidak bisa dihubungi';
      for (let t = 0; t < 2; t++) {
        if (t) { if (onRetry) onRetry(); await sleep(1500); }
        try {
          const r = await httpGet(url);
          let j = null;
          try { j = JSON.parse(r.text); } catch (x) {}
          if (!j) { err = r.status >= 500 ? 'server API bermasalah (HTTP ' + r.status + ')' : 'balasan API tidak terbaca (HTTP ' + r.status + ')'; continue; }
          const nick = pickNick(j);
          if (nick && j.success !== false) return { status: 'ok', name: nick };
          if (j.success === false || j.status === false || [400, 404, 422].includes(r.status)) return { status: 'notfound' };
          err = r.status >= 500 ? 'server API bermasalah (HTTP ' + r.status + ')' : 'balasan API tidak dikenali (HTTP ' + r.status + ')';
        } catch (ex) { err = ex.message; }
      }
      return { status: 'error', error: err };
    };
    let notFound = false, lastErr = 'API tidak bisa dihubungi';
    for (const url of providers) {
      const r = await ask(url);
      if (r.status === 'ok') return r;
      if (r.status === 'notfound') notFound = true; else lastErr = r.error;
    }
    return notFound ? { status: 'notfound' } : { status: 'error', error: lastErr };
  }

  // ---------- panel akun ----------
  let running = false;
  const LOGO = {
    FF: 'data:image/webp;base64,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',
    WDP: 'data:image/webp;base64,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',
  };
  const mask = (v) => (v.length > 4 ? v.slice(0, 2) + '\u2022'.repeat(v.length - 4) + v.slice(-2) : '\u2022'.repeat(v.length));
  const GAME = { FF: { name: 'Free Fire', code: 'FFSERIBUAN' }, WDP: { name: 'Mobile Legends', code: 'WDPSERIBUAN' } };

  const css = document.createElement('style');
  css.textContent = `
  .vca-bar,.vca-p{--bg:#0e0f13;--s1:#16181f;--s2:#1f222b;--s3:#2b2f3a;--ln:rgba(255,255,255,.07);--ln2:rgba(255,255,255,.12);--tx:#f5f6f8;--mu:#8e93a3;--ac:#5aaeff;--ac2:#4a5cff;--acr:90,174,255;--acr2:74,92,255;--ag:linear-gradient(135deg,#3d8bff,#4a5cff);--agt:linear-gradient(135deg,#9bd6ff,#6f93ff);--acd:#1f3f8a;--ack:#fff;--acs:rgba(var(--acr),.12);--ok:#34d399;--er:#ff6b6b;--wr:#ffb020;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
  .vca-bar,.vca-bar *,.vca-p,.vca-p *{box-sizing:border-box}

  .vca-bar{--eo:cubic-bezier(.22,1,.36,1);position:fixed;left:0;right:0;min-height:44px;display:flex;justify-content:center;z-index:2147483647;pointer-events:none;transform:translateZ(0);transition:opacity .22s ease-out,transform .35s var(--eo)}
  .vca-bar[data-state=wait],.vca-bar[data-state=idle]{--cr:var(--acr);--cg:var(--ag)}
  .vca-bar[data-state=run]{--cr:255,176,32;--cg:var(--wr)}
  .vca-bar[data-state=ok]{--cr:52,211,153;--cg:var(--ok)}
  .vca-bar[data-state=err]{--cr:255,107,107;--cg:var(--er)}
  .vca-bar.vca-off{opacity:0;transform:translateY(-6px)}
  .vca-bar.vca-off .vca-card,.vca-bar.vca-off .vca-pin{pointer-events:none}
  .vca-card{pointer-events:auto;position:relative;display:inline-flex;align-items:center;gap:9px;height:38px;max-width:calc(100% - 20px);padding:0 12px 0 7px;border-radius:12px;background:#14161c;color:var(--tx);border:1px solid var(--ln2);box-shadow:0 6px 18px rgba(0,0,0,.4);cursor:pointer;overflow:hidden;-webkit-tap-highlight-color:transparent;user-select:none;transform-origin:50% 0;will-change:transform,opacity;transition:transform .4s var(--eo),opacity .22s ease-out;animation:vca-drop .5s var(--eo) backwards}
  @keyframes vca-drop{from{transform:translateY(-10px);opacity:0}}
  .vca-card:active{transform:scale(.97)}
  .vca-bl{width:26px;height:26px;border-radius:8px;object-fit:cover;flex:none;background:var(--s2);box-shadow:0 0 0 1.5px rgba(var(--cr,var(--acr)),.75)}
  .vca-bt{font-size:13px;font-weight:700;letter-spacing:-.005em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:230px}
  .vca-bar[data-state=run] .vca-bt{color:#ffb84d}.vca-bar[data-state=ok] .vca-bt{color:#4be0a8}.vca-bar[data-state=err] .vca-bt{color:#ff8a8a}
  .vca-br{flex:none;font:800 15px/1 ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums;letter-spacing:-.03em;background:var(--agt);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}
  .vca-bline{position:absolute;left:8px;right:8px;bottom:0;height:2px;border-radius:2px 2px 0 0;background:rgba(255,255,255,.08);overflow:hidden}
  .vca-bfill{display:block;position:relative;height:100%;width:100%;transform-origin:0 50%;background:var(--cg,var(--ag));transition:transform .5s linear;will-change:transform}
  .vca-bar[data-state=run] .vca-bfill{background:none;transform:none!important}
  .vca-bar[data-state=run] .vca-bfill::after{content:'';position:absolute;top:0;bottom:0;left:0;width:45%;background:linear-gradient(90deg,transparent,var(--wr),transparent);animation:vca-sl 1.1s linear infinite;will-change:transform}
  @keyframes vca-sl{from{transform:translateX(-100%)}to{transform:translateX(230%)}}
  .vca-pin{position:absolute;left:10px;top:0;width:44px;height:44px;padding:5px;border-radius:14px;background:#14161c;border:1px solid var(--ln2);box-shadow:0 6px 18px rgba(0,0,0,.4);cursor:pointer;opacity:0;transform:scale(.6);transform-origin:0 0;pointer-events:none;will-change:transform,opacity;transition:transform .4s var(--eo),opacity .22s ease-out;-webkit-tap-highlight-color:transparent}
  .vca-pl{display:block;width:32px;height:32px;border-radius:10px;object-fit:cover;background:var(--s2);box-shadow:0 0 0 1.5px rgba(var(--cr,var(--acr)),.75)}
  .vca-bdot{position:absolute;right:2px;bottom:2px;width:11px;height:11px;border-radius:50%;background:rgb(var(--cr,var(--acr)));box-shadow:0 0 0 2.5px #14161c}
  .vca-bdot::after{content:'';position:absolute;inset:0;border-radius:50%;background:rgb(var(--cr,var(--acr)));opacity:0}
  @keyframes vca-bp{0%{transform:scale(1);opacity:.5}100%{transform:scale(2.6);opacity:0}}
  .vca-bar.vca-mini .vca-card{opacity:0;transform:translateY(-6px) scale(.9);pointer-events:none}
  .vca-bar.vca-mini .vca-pin{opacity:1;transform:none;pointer-events:auto}
  .vca-bar.vca-mini .vca-bdot::after{animation:vca-bp 2s ease-out infinite}
  .vca-p{display:none;position:fixed;left:0;right:0;bottom:0;margin:0 auto;max-width:480px;max-height:80vh;overflow:auto;overscroll-behavior:contain;z-index:2147483647;flex-direction:column;gap:20px;background:var(--bg);color:var(--tx);font-size:14px;line-height:1.4;padding:10px 18px 0;border-radius:28px 28px 0 0;border:1px solid var(--ln2);border-bottom:0;box-shadow:0 -18px 50px rgba(0,0,0,.65);animation:vca-up .3s cubic-bezier(.2,.8,.2,1)}
  @keyframes vca-up{from{transform:translateY(28px);opacity:0}to{transform:none;opacity:1}}
  @keyframes vca-in{from{transform:translateY(8px);opacity:0}to{transform:none;opacity:1}}
  .vca-first>*{animation:vca-in .4s cubic-bezier(.2,.8,.2,1) both}
  .vca-first>:nth-child(3){animation-delay:.04s}.vca-first>:nth-child(4){animation-delay:.08s}.vca-first>:nth-child(5){animation-delay:.12s}.vca-first>:nth-child(6){animation-delay:.16s}.vca-first>:nth-child(7){animation-delay:.2s}
  .vca-p.vca-out{animation:vca-down .24s cubic-bezier(.4,0,1,1) both}
  @keyframes vca-down{to{transform:translateY(32px);opacity:0}}
  .vca-p>*{flex:none}
  .vca-p button{cursor:pointer;-webkit-tap-highlight-color:transparent;font-family:inherit;transition:transform .12s,background .2s,border-color .2s,box-shadow .2s}
  .vca-p button:active{transform:scale(.97)}
  .vca-p button:focus-visible,.vca-p input:focus-visible{outline:2px solid var(--ac);outline-offset:2px}
  .vca-hd{width:38px;height:4px;border-radius:2px;background:var(--s3);align-self:center}

  .vca-top{display:flex;align-items:center;gap:12px}
  .vca-mark{color:var(--ack);width:42px;height:42px;border-radius:13px;background:var(--ag);display:flex;align-items:center;justify-content:center;flex:none;box-shadow:0 6px 18px rgba(var(--acr),.25)}
  .vca-tt{flex:1;min-width:0}
  .vca-ti{font-size:19px;font-weight:800;letter-spacing:-.02em;line-height:1.15}
  .vca-st{font-size:12px;color:var(--mu);margin-top:2px}
  .vca-x{width:38px;height:38px;border-radius:12px;border:1px solid var(--ln);background:var(--s1);display:flex;align-items:center;justify-content:center;padding:0;flex:none}
  .vca-x:hover{background:var(--s2)}

  .vca-hero{position:relative;overflow:hidden;border-radius:24px;padding:18px;background:radial-gradient(110% 130% at 100% 0,rgba(var(--acr),.2),transparent 55%),radial-gradient(90% 110% at 0 100%,rgba(var(--acr2),.12),transparent 60%),linear-gradient(180deg,var(--s1),#12141a);border:1px solid var(--ln2);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
  .vca-hero[data-state=run]{--c:var(--wr)}.vca-hero[data-state=ok]{--c:var(--ok)}.vca-hero[data-state=err]{--c:var(--er)}
  .vca-hh{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}
  .vca-hl{font-size:11.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--mu)}
  .vca-chip{display:flex;align-items:center;gap:6px;padding:4px 10px 4px 8px;border-radius:999px;background:rgba(255,255,255,.06);font-size:12px;font-weight:600;color:var(--c,var(--ac))}
  .vca-chip i{width:7px;height:7px;border-radius:50%;background:currentColor}
  .vca-dg{display:flex;align-items:flex-start;gap:6px}
  .vca-u{flex:1;text-align:center;padding:12px 0 10px;border-radius:16px;background:rgba(255,255,255,.04);border:1px solid var(--ln)}
  .vca-u b{display:block;font:800 34px/1 ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums;letter-spacing:-.04em;background:var(--agt);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}
  .vca-u em{display:block;margin-top:6px;font-style:normal;font-size:10px;font-weight:700;letter-spacing:.1em;color:var(--mu)}
  .vca-sep{align-self:center;font:800 24px/1 ui-monospace,monospace;color:var(--s3);margin-top:-14px}
  .vca-msg2{font-size:20px;font-weight:800;letter-spacing:-.02em;line-height:1.25;color:var(--c,var(--ac));padding:6px 0 4px;word-break:break-word}
  .vca-hs{font-size:13px;color:var(--mu);margin-top:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vca-hs:empty{display:none}
  .vca-hf{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;padding-top:14px;border-top:1px solid var(--ln)}
  .vca-tag{display:flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:9px;background:rgba(255,255,255,.05);font-size:12px;color:var(--mu)}
  .vca-tag b{color:var(--tx);font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.01em}

  .vca-sec{display:flex;align-items:center;justify-content:space-between;margin-bottom:-10px;min-height:32px}
  .vca-lbl{font-size:11.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--mu);display:flex;align-items:center;gap:8px}
  .vca-lbl span{background:var(--s2);color:var(--tx);border-radius:7px;padding:1px 7px;font-size:11px;letter-spacing:0}
  .vca-ghost{height:32px;padding:0 12px 0 10px;border-radius:10px;border:0;background:var(--acs);color:var(--ac);font-size:13px;font-weight:700;display:flex;align-items:center;gap:6px}

  .vca-prods{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .vca-pr{position:relative;display:flex;align-items:center;gap:12px;padding:12px;border-radius:18px;background:var(--s1);border:1.5px solid var(--ln);color:var(--tx);text-align:left}
  .vca-pr img{width:44px;height:44px;border-radius:13px;object-fit:cover;flex:none;box-shadow:0 0 0 1px var(--ln2)}
  .vca-pr div{min-width:0}
  .vca-pr b{display:block;font-size:14px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .vca-pr span{display:block;font-size:11px;color:var(--mu);margin-top:3px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
  .vca-pr.on{border-color:var(--ac);background:linear-gradient(180deg,var(--acs),var(--s1));box-shadow:0 6px 20px rgba(var(--acr),.1)}
  .vca-pr.on::after{content:'';position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;background:var(--ac) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ffffff' stroke-width='3.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5'/%3E%3C/svg%3E") center/12px no-repeat;box-shadow:0 0 0 3px var(--bg)}

  .vca-acs{display:flex;flex-direction:column;gap:8px}
  .vca-row{display:flex;align-items:center;gap:12px;padding:11px 8px 11px 12px;background:var(--s1);border:1.5px solid var(--ln);border-radius:16px;cursor:pointer;transition:border-color .2s,background .2s}
  .vca-row.on{border-color:var(--ac);background:linear-gradient(180deg,var(--acs),var(--s1))}
  .vca-av{transition:background .3s,color .3s;width:38px;height:38px;border-radius:12px;background:var(--s2);color:var(--tx);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px;flex:none}
  .vca-row.on .vca-av{background:var(--ag);color:var(--ack)}
  .vca-nm{font-weight:700;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .vca-sub{font-size:12px;color:var(--mu);font-variant-numeric:tabular-nums;margin-top:1px}
  .vca-on{flex:none;font-size:11px;font-weight:700;color:var(--ac);background:var(--acs);border-radius:999px;padding:3px 9px;opacity:0;transform:scale(.8);transition:opacity .3s,transform .35s cubic-bezier(.2,.8,.2,1)}
  .vca-row.on .vca-on{opacity:1;transform:none}
  .vca-ic{background:transparent;border:0;padding:8px;border-radius:10px;display:flex;flex:none}
  .vca-ic:hover{background:rgba(255,107,107,.12)}
  .vca-empty{background:transparent;color:var(--mu);border-radius:16px;padding:18px;font-size:13px;text-align:center;border:1.5px dashed var(--s3)}

  .vca-swap{animation:vca-in .35s cubic-bezier(.2,.8,.2,1) both}
  .vca-add{animation:vca-in .35s cubic-bezier(.2,.8,.2,1) both;background:var(--s1);border:1px solid var(--ln);border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:14px}
  .vca-addt{font-size:15px;font-weight:700}
  .vca-stp{display:flex;align-items:center;gap:8px;font-size:12px}
  .vca-stt{color:var(--mu);font-weight:600}.vca-stt.on{color:var(--tx)}.vca-stt.done{color:var(--ok)}
  .vca-cr{width:22px;height:22px;border-radius:50%;background:var(--s3);color:var(--mu);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex:none}
  .vca-cr.on{background:var(--ag);color:var(--ack)}.vca-cr.done{background:var(--ok);color:#052e1d}
  .vca-ln{flex:1;height:4px;border-radius:2px;background:var(--s3);position:relative;overflow:hidden}
  .vca-lf{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:2px}
  @media (prefers-reduced-motion:reduce){.vca-bar,.vca-bar *,.vca-bdot::after{transition:none!important;animation:none!important}.vca-lf,.vca-p .vca-b,.vca-p,.vca-first>*{transition:none!important;animation:none!important}.vca-bfill::after{animation:none!important}}
  .vca-g2{display:grid;gap:8px}
  .vca-in{width:100%;height:48px;padding:0 14px;background:var(--s2);color:var(--tx);border:1.5px solid transparent;border-radius:14px;font-size:15px;transition:border-color .2s}
  .vca-in:focus{border-color:var(--ac);outline:none}
  .vca-in::placeholder{color:rgba(255,255,255,.3);opacity:1}
  .vca-b{height:48px;border:0;border-radius:14px;background:var(--s3);color:var(--tx);font-size:14px;font-weight:700;width:100%}
  .vca-b:disabled{opacity:.85;cursor:progress}
  .vca-b.ok{background:var(--ok);color:#052e1d}
  .vca-b.pri{background:var(--ag);color:var(--ack)}
  .vca-msg{font-size:13px;padding:10px 12px;border-radius:12px}.vca-msg:empty{display:none}
  .vca-msg.bad{background:rgba(255,107,107,.12);color:var(--er)}.vca-msg.ok{background:rgba(52,211,153,.12);color:var(--ok)}

  .vca-ft{position:sticky;bottom:0;margin:auto -18px 0;padding:22px 18px calc(14px + env(safe-area-inset-bottom,0px));background:linear-gradient(to top,var(--bg) 72%,rgba(14,15,19,0))}
  .vca-go{width:100%;height:56px;border:0;border-radius:18px;background:var(--ag);color:var(--ack);font-size:16px;font-weight:800;letter-spacing:-.005em;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 10px 28px rgba(var(--acr2),.32),inset 0 1px 0 rgba(255,255,255,.35)}
  .vca-by{text-align:center;font-size:11px;color:var(--mu);margin-top:10px;opacity:.7}`;
  document.head.appendChild(css);

  const panel = document.createElement('div');
  panel.className = 'vca-p';
  document.body.appendChild(panel);
  const el = (tag, props, kids) => { const e = document.createElement(tag); Object.assign(e, props || {}); (kids || []).forEach((k) => e.append(k)); return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (d, size, color, sw) => {
    const s = document.createElementNS(NS, 'svg');
    [['viewBox', '0 0 24 24'], ['width', size], ['height', size], ['fill', 'none'], ['stroke', color], ['stroke-width', sw || 2], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']].forEach((a) => s.setAttribute(a[0], a[1]));
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); if (d === PATH.bolt) p.setAttribute('fill', color); s.appendChild(p);
    return s;
  };
  const PATH = {
    ok: 'M5 12.5l4.5 4.5L19 7.5',
    x: 'M6 6l12 12M18 6L6 18',
    del: 'M4 7h16M10 11v6M14 11v6M6 7l1 12h10l1-12M9 7V4h6v3',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    plus: 'M12 5v14M5 12h14',
    bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
    play: 'M7 4.5v15l12-7.5z',
  };
  let closeT = 0;
  const closePanel = () => { if (panel.style.display === 'none') return; badge.classList.remove('vca-off'); panel.classList.add('vca-out'); clearTimeout(closeT); closeT = setTimeout(() => { panel.style.display = 'none'; panel.classList.remove('vca-out'); }, 230); };
  const openPanel = () => { clearTimeout(closeT); panel.classList.remove('vca-out'); badge.classList.add('vca-off'); renderPanel(); panel.classList.add('vca-first'); setTimeout(() => panel.classList.remove('vca-first'), 700); panel.style.display = 'flex'; fitPanel(); };

  let addOpen = false, swapAnim = false;
  function renderPanel() {
    const o = loadStore();
    const prod = resolveProduct();
    const list = o[prod];
    const si = list.length ? Math.min(o.sel[prod] || 0, list.length - 1) : -1;
    const idLine = (a) => mask(a.id) + (a.zone ? ' \u00b7 ' + mask(a.zone) : '');
    const delAcc = (i) => {
      const n = loadStore(); n[prod].splice(i, 1);
      if ((n.sel[prod] || 0) >= n[prod].length) n.sel[prod] = 0;
      saveStore(n); renderPanel();
    };
    const trash = (i) => { const b = el('button', { className: 'vca-ic', onclick: (ev) => { ev.stopPropagation(); delAcc(i); } }, [svg(PATH.del, 18, '#ff6b6b')]); b.setAttribute('aria-label', 'Hapus akun'); return b; };
    const keep = panel.scrollTop;
    let swap = swapAnim; swapAnim = false;
    panel.textContent = '';

    // kepala
    const xb = el('button', { className: 'vca-x', onclick: closePanel }, [svg(PATH.x, 16, '#c9ccd6', 2.4)]);
    xb.setAttribute('aria-label', 'Tutup');
    panel.append(el('div', { className: 'vca-hd' }), el('div', { className: 'vca-top' }, [
      el('div', { className: 'vca-mark' }, [svg(PATH.bolt, 22, 'currentColor', 2.2)]),
      el('div', { className: 'vca-tt' }, [el('div', { className: 'vca-ti', textContent: SITE }), el('div', { className: 'vca-st', textContent: 'Auto Promo \u00b7 v4.9.1' })]),
      xb,
    ]));

    // hero: countdown berkotak
    const info = CFG.TEST_DELAY_SEC > 0 ? 'Mode tes' + (CFG.DRY_RUN ? ' \u00b7 tanpa Bayar' : '') : 'Refresh ' + CFG.REFRESH_AT.slice(0, 8);
    const NAMES = { idle: 'Siap', wait: 'Menunggu', run: 'Berjalan', ok: 'Berhasil', err: 'Dihentikan' };
    H.lbl = el('div', { className: 'vca-hl' });
    H.chipT = el('span');
    H.units = [0, 1, 2].map(() => el('b', { textContent: '00' }));
    const lab = ['JAM', 'MENIT', 'DETIK'];
    H.dg = el('div', { className: 'vca-dg' });
    H.units.forEach((u, i) => { if (i) H.dg.append(el('div', { className: 'vca-sep', textContent: ':' })); H.dg.append(el('div', { className: 'vca-u' }, [u, el('em', { textContent: lab[i] })])); });
    H.msg = el('div', { className: 'vca-msg2' });
    H.s = el('div', { className: 'vca-hs' });
    H.chip = el('div', { className: 'vca-chip' }, [el('i'), H.chipT]);
    H.card = el('div', { className: 'vca-hero' }, [
      el('div', { className: 'vca-hh' }, [H.lbl, H.chip]), H.dg, H.msg, H.s,
      el('div', { className: 'vca-hf' }, [
        el('span', { className: 'vca-tag' }, [svg(PATH.clock, 14, '#8e93a3'), info]),
        el('span', { className: 'vca-tag' }, ['Kode', el('b', { textContent: GAME[prod].code })]),
      ]),
    ]);
    H.paint = () => {
      const L = H.last || { clean: 'Siap dijalankan', acc: '', r: '', cd: false, st: 'idle' };
      if (H.card.dataset.state !== L.st) H.card.dataset.state = L.st;
      setT(H.chipT, NAMES[L.st] || 'Siap');
      setT(H.lbl, L.cd ? 'Mulai dalam' : 'Status');
      if (L.cd) L.r.split(':').forEach((v, i) => { if (H.units[i]) setT(H.units[i], v); });
      setD(H.dg, L.cd ? '' : 'none');
      setD(H.msg, L.cd ? 'none' : '');
      setT(H.msg, L.clean + (L.r && !L.cd ? ' \u00b7 ' + L.r : ''));
      setT(H.s, L.cd && L.acc ? 'Akun: ' + L.acc : '');
    };
    H.paint();
    panel.append(H.card);

    // pilih game
    panel.append(el('div', { className: 'vca-sec' }, [el('div', { className: 'vca-lbl', textContent: 'Game' })]));
    const prods = el('div', { className: 'vca-prods' });
    ['FF', 'WDP'].forEach((k) => prods.append(el('button', {
      className: 'vca-pr' + (k === prod ? ' on' : ''),
      onclick: () => { const n = loadStore(); n.product = k; saveStore(n); addOpen = false; swapAnim = true; renderPanel(); },
    }, [el('img', { src: LOGO[k], alt: '' }), el('div', {}, [el('b', { textContent: GAME[k].name }), el('span', { textContent: GAME[k].code })])])));
    panel.append(prods);

    // daftar akun
    panel.append(el('div', { className: 'vca-sec' }, [
      el('div', { className: 'vca-lbl' }, ['Akun', el('span', { textContent: String(list.length) })]),
      el('button', { className: 'vca-ghost', onclick: () => { addOpen = !addOpen; renderPanel(); } }, [svg(addOpen ? PATH.x : PATH.plus, 14, 'currentColor', 2.8), addOpen ? 'Tutup' : 'Tambah']),
    ]));
    const acs = el('div', { className: 'vca-acs' + (swap ? ' vca-swap' : '') });
    if (!list.length) acs.append(el('div', { className: 'vca-empty', textContent: 'Belum ada akun ' + GAME[prod].name + '. Tap Tambah untuk memulai.' }));
    list.forEach((a, i) => {
      acs.append(el('div', { className: 'vca-row' + (i === si ? ' on' : ''), onclick: () => { const n = loadStore(); n.sel[prod] = i; saveStore(n); acs.querySelectorAll('.vca-row').forEach((r, j) => r.classList.toggle('on', j === i)); } }, [
        el('span', { className: 'vca-av', textContent: (a.name || '?').charAt(0).toUpperCase() }),
        el('div', { style: 'flex:1;min-width:0' }, [el('div', { className: 'vca-nm', textContent: a.name }), el('div', { className: 'vca-sub', textContent: idLine(a) })]),
        el('span', { className: 'vca-on', textContent: 'Aktif' }),
        trash(i),
      ]));
    });
    panel.append(acs);

    // tambah akun: klik 1 = cek ID, klik 2 (tombol hijau) = simpan
    if (addOpen || !list.length) {
    const s1c = el('span', { className: 'vca-cr' }), s2c = el('span', { className: 'vca-cr' });
    const s1t = el('span', { className: 'vca-stt', textContent: 'Cek ID' }), s2t = el('span', { className: 'vca-stt', textContent: 'Simpan' });
    const lf = el('span', { className: 'vca-lf' });
    const ln = el('span', { className: 'vca-ln' }, [lf]);
    const setStep = (done) => {
      s1c.textContent = ''; s2c.textContent = '2';
      s1c.className = 'vca-cr ' + (done ? 'done' : 'on'); s2c.className = 'vca-cr' + (done ? ' on' : '');
      s1t.className = 'vca-stt ' + (done ? 'done' : 'on'); s2t.className = 'vca-stt' + (done ? ' on' : '');
      if (done) s1c.append(svg(PATH.ok, 12, '#052e1d', 3.4)); else s1c.textContent = '1';
    };
    setStep(false);
    const id = el('input', { className: 'vca-in', placeholder: prod === 'WDP' ? 'User ID' : 'ID Free Fire', inputMode: 'numeric' });
    const zn = el('input', { className: 'vca-in', placeholder: 'Server ID', inputMode: 'numeric' });
    id.setAttribute('aria-label', prod === 'WDP' ? 'User ID' : 'ID Free Fire'); zn.setAttribute('aria-label', 'Server ID');
    const two = el('div', { className: 'vca-g2', style: 'grid-template-columns:' + (prod === 'WDP' ? '3fr 2fr' : '1fr') }, prod === 'WDP' ? [id, zn] : [id]);
    const msg = el('div', { className: 'vca-msg' });
    const saveBtn = el('button', { className: 'vca-b', textContent: 'Cek ID' });
    let verified = null;
    const setBtn = (t, ok) => { saveBtn.textContent = t; saveBtn.className = 'vca-b' + (ok ? ' ok' : ''); };
    const showMsg = (t, kind) => { msg.className = 'vca-msg' + (kind ? ' ' + kind : ''); msg.textContent = t; };
    const setProg = (mode) => {
      const st = lf.style, bs = saveBtn.style, EASE = 'cubic-bezier(.1,.7,.2,1)';
      if (mode === 'run') {
        st.transition = 'none'; st.width = '0%'; st.background = 'var(--ag)';
        bs.transition = 'none'; bs.backgroundImage = 'linear-gradient(var(--acd),var(--acd))'; bs.backgroundRepeat = 'no-repeat'; bs.backgroundSize = '0% 100%';
        void lf.offsetWidth;
        st.transition = 'width 9s ' + EASE; st.width = '90%';
        bs.transition = 'background-size 9s ' + EASE; bs.backgroundSize = '90% 100%';
      } else if (mode === 'ok' || mode === 'bad') {
        st.transition = 'width .35s ease-out'; st.width = '100%'; st.background = mode === 'ok' ? '#34d399' : '#ff6b6b';
        bs.transition = 'none'; bs.backgroundImage = 'none';
      } else {
        st.transition = 'none'; st.width = '0%';
        bs.transition = 'none'; bs.backgroundImage = 'none';
      }
    };
    const resetCheck = () => { verified = null; setBtn('Cek ID'); showMsg(''); setStep(false); setProg('idle'); };
    id.addEventListener('input', resetCheck);
    zn.addEventListener('input', resetCheck);
    saveBtn.onclick = async () => {
      const i = id.value.trim(), z = prod === 'WDP' ? zn.value.trim() : '';
      if (!i) return showMsg('ID wajib diisi', 'bad');
      if (prod === 'WDP' && !z) return showMsg('Server ID wajib untuk ML', 'bad');
      const key = i + '|' + z;
      if (verified && verified.key === key) {
        const n = loadStore();
        const name = verified.nick || 'Akun ' + (n[prod].length + 1);
        n[prod].push(prod === 'WDP' ? { name, id: i, zone: z } : { name, id: i });
        n.sel[prod] = n[prod].length - 1;
        addOpen = false; saveStore(n); renderPanel();
        return;
      }
      saveBtn.disabled = true; setBtn('Mengecek ID...'); showMsg(''); setProg('run');
      const r = await checkId(prod, i, z, () => setBtn('Mengecek ID... (coba ulang)'));
      saveBtn.disabled = false;
      if (id.value.trim() !== i || (prod === 'WDP' && zn.value.trim() !== z)) { setBtn('Cek ID'); setProg('idle'); return; }
      if (r.status === 'ok') {
        verified = { key, nick: r.name };
        setBtn('Konfirmasi & simpan', true); setStep(true); setProg('ok');
        showMsg('ID ditemukan: ' + r.name, 'ok');
      } else {
        verified = null; setBtn('Cek ID'); setStep(false); setProg('bad');
        showMsg(r.status === 'notfound'
          ? (prod === 'WDP' ? 'ID dan server tidak ditemukan' : 'ID tidak ditemukan')
          : 'Cek ID gagal: ' + r.error + '. Coba lagi', 'bad');
      }
    };
    panel.append(el('div', { className: 'vca-add' }, [
      el('div', { className: 'vca-addt', textContent: 'Tambah akun ' + GAME[prod].name }),
      el('div', { className: 'vca-stp' }, [s1c, s1t, ln, s2c, s2t]),
      two, msg, saveBtn,
    ]));
    }

    // webhook Discord
    panel.append(el('div', { className: 'vca-sec' }, [el('div', { className: 'vca-lbl', textContent: 'Webhook Discord' })]));
    const whIn = el('input', { className: 'vca-in', type: 'password', placeholder: 'https://discord.com/api/webhooks/\u2026', value: getHook(), autocomplete: 'off' });
    whIn.setAttribute('aria-label', 'URL webhook Discord');
    const whMsg = el('div', { className: 'vca-msg' });
    const showWh = (t, k) => { whMsg.className = 'vca-msg' + (k ? ' ' + k : ''); whMsg.textContent = t; };
    const whSave = el('button', { className: 'vca-b pri', textContent: 'Simpan', onclick: () => {
      const u = whIn.value.trim();
      if (!u) { setHook(''); return showWh('Webhook dimatikan', 'ok'); }
      if (!HOOK_RE.test(u)) return showWh('URL webhook Discord tidak valid', 'bad');
      setHook(u); showWh('Tersimpan. Dikirim saat QRIS dibuat', 'ok');
    } });
    const whTest = el('button', { className: 'vca-b', textContent: 'Tes kirim', onclick: async () => {
      const u = whIn.value.trim();
      if (!HOOK_RE.test(u)) return showWh('Isi URL webhook Discord yang valid dulu', 'bad');
      setHook(u); whTest.disabled = true; whTest.textContent = 'Mengirim...'; showWh('');
      const r = await sendHook({ title: 'Tes webhook', test: true, id: '123456789', nick: 'Foxy Slwly', price: 'Rp14.200', waktu: fmtWaktu() }, null);
      whTest.disabled = false; whTest.textContent = 'Tes kirim';
      showWh(r.ok ? 'Terkirim ke Discord' : 'Gagal: ' + r.info, r.ok ? 'ok' : 'bad');
    } });
    panel.append(el('div', { className: 'vca-add' }, [whIn, el('div', { className: 'vca-g2', style: 'grid-template-columns:1fr 1fr' }, [whSave, whTest]), whMsg]));

    // tombol mulai menempel di dasar
    panel.append(el('div', { className: 'vca-ft' }, [el('button', { className: 'vca-go', onclick: () => { closePanel(); sessionStorage.removeItem(KEY); sessionStorage.removeItem(CAMP_KEY); run(); } }, [svg(PATH.bolt, 18, 'currentColor', 2.4), 'Mulai sekarang']), el('div', { className: 'vca-by', textContent: 'by Foxy Slwly' })]));
    panel.scrollTop = keep;
  }
  // tinggi sheet mengikuti area layar yang kelihatan, tidak menutupi badge
  const fitPanel = () => {
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    panel.style.maxHeight = Math.max(260, Math.floor(vh * 0.86)) + 'px';
  };
  window.addEventListener('resize', fitPanel);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitPanel);
  badge.style.cursor = 'pointer';
  badge.onclick = () => { if (getComputedStyle(panel).display === 'none') openPanel(); else closePanel(); };

  // ---------- proses utama ----------
  // ---------- nama website (dipakai di panel & webhook) ----------
  const siteName = () => {
    const base = (location.hostname || '').replace(/^(www|m)\./, '').split('.')[0];
    const KNOWN = { vcgamers: 'VCGamers' };
    if (KNOWN[base]) return KNOWN[base];
    const og = document.querySelector('meta[property="og:site_name"]');
    const ogn = og && og.content ? og.content.trim() : '';
    if (ogn && ogn.length <= 30) return ogn;
    return base ? base.charAt(0).toUpperCase() + base.slice(1) : 'VCGamers';
  };
  const SITE = siteName();

  // ---------- webhook Discord ----------
  // Dikirim sekali saat halaman pembayaran QRIS terbuka: ID (atau ID + server), nickname, harga, jam - tanggal, foto QRIS.
  const WH_KEY = 'vca_webhook';
  const getHook = () => { try { return localStorage.getItem(WH_KEY) || ''; } catch (e) { return ''; } };
  const setHook = (u) => { try { if (u) localStorage.setItem(WH_KEY, u); else localStorage.removeItem(WH_KEY); } catch (e) {} };
  const HOOK_RE = /^https:\/\/(?:ptb\.|canary\.)?(?:discord|discordapp)\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+(?:\?.*)?$/;
  const fmtWaktu = (d) => { d = d || new Date(); const p = (n) => String(n).padStart(2, '0'); return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + ' - ' + p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear(); };
  const hookPost = (url, fd) => new Promise((resolve) => {
    const done = (ok, info) => resolve({ ok, info });
    if (typeof GM_xmlhttpRequest === 'function') {
      GM_xmlhttpRequest({ method: 'POST', url, data: fd, timeout: 25000,
        onload: (r) => done(r.status >= 200 && r.status < 300, 'HTTP ' + r.status),
        onerror: () => done(false, 'koneksi gagal'), ontimeout: () => done(false, 'waktu habis') });
    } else {
      fetch(url, { method: 'POST', body: fd }).then((r) => done(r.ok, 'HTTP ' + r.status)).catch(() => done(false, 'koneksi gagal'));
    }
  });
  const sendHook = async (d, blob) => {
    const url = getHook();
    if (!HOOK_RE.test(url)) return { ok: false, info: 'URL webhook belum valid' };
    const ext = blob && /jpe?g/.test(blob.type) ? 'jpg' : 'png';
    const embed = {
      title: d.title, color: 0x4a8dff,
      fields: [
        { name: 'ID', value: '`' + d.id + '`', inline: true },
        { name: 'Nickname', value: d.nick || '-', inline: true },
        { name: 'Harga', value: d.price || '-', inline: true },
        { name: 'Jam - Tanggal', value: d.waktu, inline: false },
      ],
      footer: { text: d.test ? 'Tes kirim dari ' + SITE + ' Auto Promo' : blob ? SITE + ' Auto Promo' : SITE + ' Auto Promo \u00b7 foto QRIS tidak ketemu' },
    };
    if (blob) embed.image = { url: 'attachment://qris.' + ext };
    // foto QRIS tidak ketemu: sertakan daftar gambar di halaman supaya pencarian foto bisa diperbaiki dengan data nyata
    if (!blob && d.diag) embed.fields.push({ name: 'Gambar di halaman (foto QRIS tidak ketemu)', value: ('```\n' + d.diag).slice(0, 1005) + '\n```', inline: false });
    const fd = new FormData();
    fd.append('payload_json', JSON.stringify({ username: SITE + ' Auto Promo', embeds: [embed] }));
    if (blob) fd.append('files[0]', blob, 'qris.' + ext);
    return hookPost(url, fd);
  };
  // harga: angka dari tulisan "Total ... Rp..." yang terlihat (abaikan Rp0)
  const getTotal = () => {
    let any = '', tot = '';
    $$('div,span,p,b,strong,h1,h2,h3,h4,li').forEach((e) => {
      const t = tx(e);
      if (t.length > 90 || !vis(e)) return;
      const m = t.match(/rp\s?([\d.]{3,})/);
      if (!m || /^0+$/.test(m[1].replace(/\./g, ''))) return;
      if (/total|jumlah|bayar/.test(t)) tot = 'Rp' + m[1]; else if (!any) any = 'Rp' + m[1];
    });
    return tot || any;
  };
  // foto QRIS: elemen gambar/canvas/svg kotak terbesar yang terlihat; yang berada di kotak "selesaikan pembayaran"/QRIS diutamakan
  const findQr = () => {
    let best = null, top = 0;
    $$('img,canvas,svg').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 140 || r.height < 140 || r.width > 700 || Math.abs(r.width / r.height - 1) > 0.15) return;
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return;
      if (e.tagName === 'IMG' && !(e.complete && e.naturalWidth > 0)) return;
      let sc = r.width * r.height;
      let a = e;
      for (let i = 0; i < 8 && a; i++, a = a.parentElement) { if (/selesaikan pembayaran|scan|qris/.test(tx(a))) { sc *= 3; break; } }
      if (sc > top) { top = sc; best = e; }
    });
    return best;
  };
  // daftar gambar yang terlihat di halaman (untuk laporan kalau foto QRIS tidak ketemu). Alamat gambar dipotong: tanpa query/token.
  const gambarInfo = (chosen) => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const hint = (e) => {
      if (e.tagName !== 'IMG') return '';
      const u = e.currentSrc || e.src || '';
      if (/^data:/.test(u)) return 'data:' + (u.slice(5, u.indexOf(';')) || '?');
      if (/^blob:/.test(u)) return 'blob';
      try { const x = new URL(u, location.href); return x.hostname.replace(/^www\./, '') + '/' + (x.pathname.split('/').pop() || '').slice(0, 28); } catch (er) { return u.slice(0, 30); }
    };
    const why = (e, r) => {
      if (r.width < 140 || r.height < 140) return 'terlalu kecil';
      if (r.width > 700) return 'terlalu lebar';
      if (Math.abs(r.width / r.height - 1) > 0.15) return 'bukan persegi';
      if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return 'di luar layar';
      if (e.tagName === 'IMG' && !(e.complete && e.naturalWidth > 0)) return 'belum termuat';
      return 'lolos';
    };
    const near = (e) => { let a = e; for (let i = 0; i < 8 && a; i++, a = a.parentElement) { if (/selesaikan pembayaran|scan|qris/.test(tx(a))) return true; } return false; };
    const all = $$('img,canvas,svg').filter((e) => { const r = e.getBoundingClientRect(); return r.width >= 40 && r.height >= 40 && getComputedStyle(e).visibility !== 'hidden'; });
    const rows = all.map((e) => { const r = e.getBoundingClientRect(); return { e, r, w: why(e, r) }; })
      .sort((a, b) => (b.w === 'lolos') - (a.w === 'lolos') || b.r.width * b.r.height - a.r.width * a.r.height)
      .slice(0, 8)
      .map((x) => x.e.tagName.toLowerCase() + ' ' + Math.round(x.r.width) + 'x' + Math.round(x.r.height) + ' y=' + Math.round(x.r.top) + ' ' + x.w + (near(x.e) ? ' dekat-qris' : '') + (x.e === chosen ? ' DIPILIH' : '') + (hint(x.e) ? ' ' + hint(x.e) : ''));
    const dr = document.getElementById('pembayaran-drawer');
    const head = 'gambar>=40px: ' + all.length + ' | halaman: ' + location.pathname.slice(0, 40) + ' | drawer bayar: ' + (dr ? (vis(dr) ? 'terlihat' : 'tersembunyi') : 'tidak ada');
    return [head].concat(rows).join('\n');
  };
  const gmBlob = (u) => new Promise((resolve) => {
    if (typeof GM_xmlhttpRequest === 'function') GM_xmlhttpRequest({ method: 'GET', url: u, responseType: 'blob', timeout: 15000, onload: (r) => resolve(r.status < 300 ? r.response : null), onerror: () => resolve(null), ontimeout: () => resolve(null) });
    else fetch(u).then((r) => r.blob()).then(resolve).catch(() => resolve(null));
  });
  const toBlobP = (c) => new Promise((r) => { try { c.toBlob((b) => r(b), 'image/png'); } catch (e) { r(null); } });
  const imgBlob = async (e) => {
    if (e.tagName === 'CANVAS') return toBlobP(e);
    if (e.tagName === 'IMG') {
      const u = e.currentSrc || e.src;
      if (/^(data|blob):/.test(u)) { try { return await (await fetch(u)).blob(); } catch (x) {} }
      try { const c = document.createElement('canvas'); c.width = e.naturalWidth; c.height = e.naturalHeight; c.getContext('2d').drawImage(e, 0, 0); const b = await toBlobP(c); if (b) return b; } catch (x) {}
      return gmBlob(u);
    }
    try { // svg -> png
      const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(e));
      const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = src; });
      const c = document.createElement('canvas'); const r = e.getBoundingClientRect(); c.width = Math.round(r.width * 2); c.height = Math.round(r.height * 2);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      return toBlobP(c);
    } catch (x) { return null; }
  };
  const hookReport = async (prod, acc, priceBefore) => {
    if (!HOOK_RE.test(getHook())) return;
    say('SELESAI, mengirim webhook...');
    let qr = null;
    for (let i = 0; i < 50 && !(qr = findQr()); i++) await sleep(100);
    let blob = null;
    if (qr) { try { blob = await imgBlob(qr); } catch (e) {} }
    const r = await sendHook({
      title: GAME[prod].name + ' - QRIS dibuat',
      id: prod === 'WDP' ? acc.id + ' (' + acc.zone + ')' : acc.id,
      nick: acc.name, price: getTotal() || priceBefore, waktu: fmtWaktu(),
      diag: blob ? '' : gambarInfo(qr),
    }, blob);
    say(r.ok ? 'SELESAI, webhook terkirim, silakan bayar' : 'SELESAI, webhook gagal (' + r.info + '), silakan bayar');
  };
  if (window.__VCA_PREVIEW) window.vcaDemoHook = async () => {
    if (!HOOK_RE.test(getHook())) setHook('https://discord.com/api/webhooks/123456789012345678/demo-token');
    const c = document.createElement('canvas'); c.width = c.height = 240; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 240, 240); g.fillStyle = '#111';
    for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) if ((i * 7 + j * 13 + i * j) % 3 === 0 || (i < 7 && j < 7) || (i > 16 && j < 7) || (i < 7 && j > 16)) g.fillRect(i * 10, j * 10, 9, 9);
    return sendHook({ title: 'Free Fire - QRIS dibuat', id: '123456789', nick: 'Foxy Slwly', price: 'Rp14.200', waktu: fmtWaktu() }, await toBlobP(c));
  };

  function run() {
    return run0().catch((e) => { running = false; say('ERROR: ' + ((e && e.message) || e)); console.error('[VCAuto]', e); });
  }
  async function run0() {
    const prod = resolveProduct();
    const P = PROFILES[prod];
    if (!P) return say('STOP: hari ini tidak ada jadwal produk');
    if (running) return;
    running = true;
    const pageHint = { FF: 'free fire', WDP: 'mobile legends' }[prod];
    let pageOk = false;
    for (let i = 0; i < 80; i++) { // tunggu halaman tampil maks 8 detik
      if (pageText().includes(pageHint)) { pageOk = true; break; }
      await sleep(100);
    }
    if (!pageOk) { running = false; return say('STOP: salah halaman, buka halaman ' + pageHint); }
    const acc = curAcc(prod);
    if (!acc) { running = false; return say('STOP: belum ada akun. Tap badge, lalu tambah akun'); }
    const ids = prod === 'FF' ? [acc.id] : [acc.id, acc.zone];
    if (ids.some((v) => !v)) { running = false; return say('STOP: ID/server akun kosong'); }
    const t0 = Date.now();
    const left = () => Date.now() - t0 < CFG.TIMEOUT_MS;
    const body = pageText;
    const stop = (m) => { running = false; say('STOP: ' + m); try { navigator.vibrate && navigator.vibrate([300, 100, 300]); } catch (e) {} };

    // 1. pilih produk
    say('Pilih kartu produk', '1/5');
    const priceCard = (t) => t.length < 140 && /rp\s?[\d.]+/.test(t) && !/total\s*rp/.test(t) && /(diamond|dm\b|weekly|pass)/.test(t);
    const byKw = () => find('div,li,button,label,section', (t) => { const n = t.replace(/[.,]/g, ''); return n.length < 120 && P.card.every((k) => n.includes(k)) && !(P.skip || []).some((k) => n.includes(k)) && !/total\s*rp/.test(n) && /rp\s?\d+/.test(n); });
    // Hasil pencarian bisa berupa PEMBUNGKUS kartu (teksnya sama dengan isinya). Klik pada pembungkus tidak turun ke tombol di dalamnya,
    // jadi pilih elemen yang benar-benar bisa diklik: <button>/<a> di dalamnya, atau elemen paling dalam yang teksnya sama.
    const refine = (e) => {
      if (!e) return e;
      if (e.matches('button,[role=button],a')) return e;
      const kids = Array.from(e.querySelectorAll('button,[role=button],a')).filter((x) => vis(x) && priceCard(tx(x)));
      if (kids.length === 1) return kids[0];
      let cur = e;
      for (;;) { const nx = Array.from(cur.children).find((ch) => vis(ch) && tx(ch) === tx(cur)); if (!nx) break; cur = nx; }
      return cur;
    };
    // WDP: hanya beli kartu yang berada tepat di bawah judul flash sale ("WDP Cuma SERIBUAN, Pakai Kode Promo WDPSERIBUAN").
    // Kalau judul itu belum/tidak muncul, kartu "Weekly Diamond Pass" biasa SENGAJA tidak dibeli. Matikan dengan needHead: false di profil WDP.
    const needHead = prod === 'WDP' && P.needHead !== false;
    const findCard = (strict) => {
      if (CFG.CARD_FIRST && !needHead) { const k0 = byKw(); if (k0) return refine(k0); }
      // 1) kartu pertama tepat di bawah judul yang memuat kode promo (FFSERIBUAN / WDPSERIBUAN) atau judul alternatif (P.head)
      const code = P.code.toLowerCase();
      const heads = $$('div,span,p,h1,h2,h3,h4').filter((e) => { const t = tx(e); return t.length < 120 && (t.includes(code) || (P.head || []).some((k) => t.includes(k))) && vis(e); });
      const cards = $$('div,li,button,label').filter((e) => priceCard(tx(e)) && vis(e));
      let best = null, bd = 1e9;
      heads.forEach((h) => {
        const hb = h.getBoundingClientRect().bottom;
        cards.forEach((k) => {
          const d = k.getBoundingClientRect().top - hb;
          if (d >= -5 && d < bd) { bd = d; best = k; }
        });
      });
      if (best) return refine(best);
      if (needHead) return null;
      // 2) kartu dengan kata kunci tambahan (opsional)
      const c = byKw();
      if (c) return refine(c);
      // c) cadangan khusus tes: kartu apa saja yang ada harganya
      if (!strict && CFG.CARD_FALLBACK_ANY) return refine(cards.sort((x, y) => tx(x).length - tx(y).length)[0]);
      return null;
    };
    let picked = false, chosen = null;
    for (let i = 0; i < 400 && left(); i++) {
      const c = findCard(i < 60); // 3 detik pertama ketat, sesudahnya boleh cadangan
      if (c) {
        // klik elemen kartu paling dalam yang punya harga, lalu juga induknya yang bisa diklik
        click(c);
        say('Klik kartu ' + tx(c).slice(0, 22), '1/5');
        console.log('[VCAuto] kartu diklik:', c, tx(c));
        picked = true; chosen = c;
        break;
      }
      if (!c && i * 50 >= RELOAD.WAIT_MS) {
        const camp = campGet();
        if (camp && camp.n < RELOAD.MAX && Date.now() - camp.start < RELOAD.WINDOW_MS) {
          camp.n++; campSet(camp);
          say('Kartu flash sale belum muncul, refresh ulang (' + camp.n + '/' + RELOAD.MAX + ')', '1/5');
          sessionStorage.setItem(KEY, String(Date.now()));
          running = false;
          location.reload();
          return;
        }
      }
      if (i === 80) say('Kartu belum ketemu', '1/5');
      await sleep(50);
    }
    try { sessionStorage.removeItem(CAMP_KEY); } catch (e) {}
    if (!picked) return stop('kartu produk tidak ketemu' + (needHead ? ' (judul flash sale WDP tidak muncul, kartu WDP biasa sengaja tidak dibeli)' : ''));
    await sleep(500);
    // verifikasi 1: kalau Total masih Rp0, kartu belum benar-benar terpilih -> coba cara klik lain
    const totalZero = () => /total\s*rp\s*0(?![\d.,])/.test(body());
    if (totalZero()) {
      // situs bisa menggambar ulang daftar saat bagian flash sale muncul -> kartu dicari ulang tiap percobaan.
      // Layar tetap di kartu (tidak klik bagian induk besar yang membuat layar loncat).
      const until = Date.now() + 20000;
      let k = 0;
      while (totalZero() && left() && Date.now() < until) {
        const f = findCard(true);
        if (f) chosen = f;
        say('Kartu belum terpilih, coba lagi (' + (k + 1) + ')', '1/5');
        goTo(chosen);
        try { [() => tap(chosen), () => chosen.click(), () => chosen.parentElement && chosen.parentElement.click(), () => tap(chosen)][k % 4](); } catch (e) {}
        k++;
        await sleep(400);
      }
      if (totalZero()) return stop('kartu diklik tapi Total tetap Rp0, cek halaman');
      say('Kartu terpilih', '1/5');
      await sleep(150);
    }
    // verifikasi 2: pastikan produk yang terpilih memang kartu kita. Situs kadang memulihkan pilihan lama (mis. Monthly Epic Bundle
    // dari sesi sebelumnya) beberapa detik setelah halaman dimuat. Nama produk terbaca dari bar bawah (di atas "Total").
    const titleOf = (t) => t.split(/rp\s?\d/)[0].replace(/flash sale|hemat|diskon|\d+%/g, ' ').replace(/[^a-z0-9()+ ]/g, ' ').replace(/\s+/g, ' ').trim();
    const ownTitle = titleOf(tx(chosen));
    const cardTitles = () => $$('div,li,button,label').filter((e) => { const t = tx(e); return t.length < 140 && /rp\s?[\d.]+/.test(t) && !/total\s*rp/.test(t) && vis(e); }).map((e) => titleOf(tx(e))).filter((s) => s.length >= 8);
    const barText = () => {
      const vh = window.innerHeight || 800;
      let best = '';
      $$('div,span,p,section,footer').forEach((e) => {
        const r = e.getBoundingClientRect(), t = tx(e);
        if (r.top > vh * 0.55 && r.height > 0 && t.length < 220 && /total\s*rp/.test(t) && t.length > best.length && vis(e)) best = t;
      });
      return best;
    };
    // 'ok' = produk di bar bawah sama dengan kartu kita, 'wrong' = produk lain, 'unknown' = bar tidak menampilkan nama produk
    const selState = () => {
      if (ownTitle.length < 5) return 'unknown';
      const bar = barText();
      if (!bar) return 'unknown';
      const others = cardTitles().filter((s) => s !== ownTitle);
      if (others.some((s) => s.includes(ownTitle) && bar.includes(s))) return 'wrong'; // mis. "... x2" padahal mau yang biasa
      if (bar.includes(ownTitle)) return 'ok';
      return others.some((s) => bar.includes(s)) ? 'wrong' : 'unknown';
    };
    const RECHECK_MS = 300; // jeda cek ulang pilihan kartu (dulu 1200 ms = 2,4 dtk sebelum promo; naikkan lagi kalau situs sering memulihkan pilihan lama)
    for (let k = 0; k < 4 && left(); k++) {
      await sleep(RECHECK_MS);
      if (selState() !== 'wrong') { if (k >= 1) break; continue; }
      say('Produk berubah, pilih ulang kartu', '1/5');
      if (!chosen.isConnected) chosen = byKw() || chosen;
      click(chosen); await sleep(300); try { chosen.click(); } catch (e) {}
      await sleep(500);
    }
    if (selState() === 'wrong') return stop('produk terpilih bukan ' + ownTitle + ', cek halaman');
    await sleep(200);

    // 2. isi promo
    say('Isi promo ' + P.code, '2/5');
    let promoOk = false, submitted = false, why = '', stage = '2/5';
    let lastDiag = '';
    const diag = (m) => { why = m; if (m === lastDiag) return; lastDiag = m; console.log('[VCAuto promo]', m); }; // alasan hanya ke console & pesan STOP, pil tidak berubah
    const snip = (txt, re) => { const m = re.exec(txt); if (!m) return ''; const a = Math.max(0, m.index - 25); return '"' + txt.slice(a, m.index + m[0].length + 25).replace(/\s+/g, ' ') + '"'; };
    const OLD_RE = /melebihi|tidak valid|tidak dapat|habis|kuota|promo[^\n]{0,25}tidak ditemukan/;
    const NEW_RE = /melebihi|tidak valid|tidak dapat digunakan|kuota promo|promo[^\n]{0,25}tidak ditemukan/;
    // input di dalam popup "Daftar Promo" (cadangan kalau placeholder-nya tidak memuat kata promo)
    const sheetInput = () => {
      const h = $$('div,span,p,b,strong,h1,h2,h3,h4').find((e) => vis(e) && tx(e) === 'daftar promo');
      if (!h) return null;
      for (let e = h.parentElement, k = 0; e && k < 6; e = e.parentElement, k++) {
        if ((e.innerText || '').toLowerCase().includes('player id')) break; // sudah naik sampai level halaman
        const i = $$('input').find((x) => vis(x) && e.contains(x));
        if (i) return i;
      }
      return null;
    };
    const getPromoInp = () => $$('input').find((x) => vis(x) && !/login|masuk/.test((x.placeholder || '').toLowerCase()) && /promo|voucher/.test(((x.placeholder || '') + ' ' + (x.getAttribute('aria-label') || '') + ' ' + (x.name || '') + ' ' + (x.id || '')).toLowerCase())) || sheetInput();
    // error hanya dicek di sekitar kolom promo, bukan seluruh halaman
    const boxOf = (inp) => {
      let e = inp.parentElement;
      for (let k = 0; k < 10 && e && e !== document.body; k++, e = e.parentElement) {
        const t = (e.innerText || '').toLowerCase();
        if (t.includes('reset promo') || t.includes('daftar promo')) return e;
      }
      return inp.closest('form,[role=dialog],[class*=modal],[class*=sheet]') || (inp.parentElement && inp.parentElement.parentElement) || inp;
    };
    // sudah terpasang? kode promo tampil di bawah judul "Pakai Promo"
    const alreadyApplied = () => {
      const h = find('div,span,p,h1,h2,h3,h4', (t) => t === 'pakai promo');
      if (!h) return false;
      const hb = h.getBoundingClientRect().bottom, code = P.code.toLowerCase();
      return $$('div,span,p,b,strong').some((e) => {
        const t = tx(e);
        return vis(e) && t.length < 80 && t.includes(code) && e.getBoundingClientRect().top > hb && !e.querySelector('input');
      });
    };
    const code = P.code.toLowerCase();
    // elemen biasa (div/span, bukan <button>) yang tulisannya cocok; klik lewat event tetap jalan
    // urut: teks terpendek dulu; kalau sama (pembungkus vs isinya), ambil yang PALING DALAM, karena event klik naik ke pembungkus tapi tidak turun ke isi
    const depthOf = (e) => { let d = 0; for (; e.parentElement; e = e.parentElement) d++; return d; };
    const byLenDeep = (a, b) => tx(a).length - tx(b).length || depthOf(b) - depthOf(a);
    const anyEl = (fn) => $$('div,span,p,li,a,label,section').filter((e) => { const t = tx(e); return t.length < 40 && fn(t) && vis(e); }).sort(byLenDeep)[0];
    const inBox = (box, fn) => Array.from(box.querySelectorAll('button,[role=button],a')).find((x) => vis(x) && fn(tx(x)))
      || Array.from(box.querySelectorAll('div,span,p')).filter((x) => vis(x) && fn(tx(x))).sort(byLenDeep)[0];
    // daftar elemen yang memuat kata promo (untuk laporan kalau gagal)
    let dumpAt = 0, dumpTxt = '';
    const dump = () => {
      if (Date.now() - dumpAt < 500) return dumpTxt; // jangan hitung ulang tiap 60 ms
      dumpAt = Date.now();
      return (dumpTxt = $$('div,span,a,button,p,li').filter((e) => vis(e) && tx(e).includes('promo') && tx(e).length < 40).slice(0, 6).map((e) => e.tagName.toLowerCase() + ':' + tx(e).slice(0, 24)).join(' ; ') || 'tidak ada');
    };
    // setelah klik Reset Promo: tunggu kolom jadi kosong & aktif (di video sekitar setengah detik)
    const promoDrawerOpen = () => {
      const d = document.getElementById('daftar-promo-drawer');
      if (d) return vis(d);
      return !!$$('div,span,p,b,strong,h1,h2,h3,h4').find((e) => vis(e) && tx(e) === 'daftar promo');
    };
    const waitReset = async () => {
      for (let w = 0; w < 60 && left(); w++) {
        await sleep(50);
        const q = getPromoInp();
        if (q && !q.disabled && !q.readOnly && !(q.value || '').trim()) return;
        if (w > 4 && !promoDrawerOpen()) return; // di situs asli drawer menutup sendiri sesudah Reset; putaran berikutnya membukanya lagi
      }
    };
    // tries = jumlah percobaan pasang kode; waitMs = batas menunggu tombol/kolom promo muncul (dicek tiap 60 ms, langsung diklik begitu ada)
    const promoPass = async (tries, waitMs) => {
    const t0 = Date.now();
    let lastOpen = 0;
    for (let i = 0; i < tries && left(); i++) {
      if (alreadyApplied()) { diag('sudah terpasang (kode tampil di Pakai Promo)'); promoOk = true; break; }
      const inp = getPromoInp();
      if (!inp) {
        if (submitted) { diag('OK: kolom input hilang setelah submit'); promoOk = true; break; }
        // kolom input belum ada: kalau ada promo lain menempel, tombol Reset Promo bisa ada duluan -> klik dulu
        const rs = btn((t) => t.includes('reset promo')) || anyEl((t) => t.includes('reset promo'));
        if (rs) { diag('promo menempel, klik Reset Promo (' + (i + 1) + ')'); click(rs); lastOpen = 0; await waitReset(); continue; }
        // belum ada promo menempel: buka daftar promo supaya kolom input muncul
        // "Pilih Promo Lainnya" belum tentu <button>; cari tulisan itu dulu (div/span biasa pun boleh), baru cadangan lama
        const openFn = (t) => t.includes('pilih promo lainnya') || t.includes('lihat promo');
        const m = btn(openFn) || anyEl(openFn) || btn((t) => t.includes('daftar promo') || t === 'pakai promo');
        if (m && Date.now() - lastOpen > 1500) { lastOpen = Date.now(); click(m); }
        // bagian "Pakai Promo" belum ada sama sekali (bukan sekadar memuat) -> jangan buang waktu, ulangi nanti setelah QRIS dipilih
        const secThere = !!find('div,span,p,h1,h2,h3,h4', (t) => t === 'pakai promo') || body().includes('sedang memuat promo');
        diag('kolom input promo tidak ketemu' + (m ? ', tombol buka promo ada: ' + tx(m).slice(0, 20) : ', tombol buka promo JUGA tidak ada') + ' | input terlihat: ' + ($$('input').filter((x) => vis(x)).map((x) => x.placeholder || x.type).join(', ') || 'tidak ada') + ' | elemen promo: ' + dump() + ' (' + (i + 1) + ')');
        if (Date.now() - t0 > waitMs || (!secThere && Date.now() - t0 > 1500)) break;
        await sleep(60); i--; continue;
      }
      const box = boxOf(inp);
      const cur = (inp.value || '').toLowerCase();
      if (cur.includes(code) && (inp.disabled || inp.readOnly)) { diag('OK: ' + P.code + ' sudah terpasang'); promoOk = true; break; }
      // promo LAIN sudah terpasang (mis. PASTIKESBEK) -> lepas dulu lewat Reset Promo
      const bt0 = (box.innerText || '').toLowerCase();
      const otherApplied = !cur.includes(code) && (!!cur || /kamu dapat diskon|klik .reset promo/.test(bt0));
      const rst = inBox(box, (t) => t.includes('reset promo')) || btn((t) => t.includes('reset promo')) || anyEl((t) => t.includes('reset promo'));
      if (otherApplied && rst) { diag('promo lain terpasang (' + (cur || 'terdeteksi dari teks').slice(0, 18) + '), reset dulu'); click(rst); lastOpen = 0; await waitReset(); continue; }
      goTo(inp);
      setVal(inp, P.code);
      // hanya tombol di samping kolom input; JANGAN "Gunakan" (itu tombol kartu Promo Terbaik)
      const findPay = () => inBox(box, (t) => t === 'pakai promo' || t === 'pakai' || t === 'terapkan');
      let b = null;
      for (let w = 0; w < 12; w++) { await sleep(50); b = findPay(); if (b && !b.disabled) break; }
      if (b) click(b);
      else inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
      submitted = true;
      // tunggu hasil (maks 2,5 dtk): berhasil = popup Daftar Promo menutup sendiri & kolom input hilang; gagal = tulisan error di kotaknya
      let outcome = '', boxTxt = '', err = '';
      for (let w = 0; w < 50 && left(); w++) {
        await sleep(50);
        const ni = getPromoInp();
        if (!ni) { outcome = 'closed'; break; }
        boxTxt = (boxOf(ni).innerText || '').toLowerCase();
        err = snip(boxTxt, NEW_RE);
        if (err) { outcome = 'error'; break; }
        if ((ni.disabled || ni.readOnly) && (ni.value || '').toLowerCase().includes(code)) { outcome = 'locked'; break; }
      }
      if (outcome === 'closed') { diag('OK: popup promo menutup sendiri, ' + P.code + ' terpasang'); promoOk = true; break; }
      if (outcome === 'locked') { diag('OK: ' + P.code + ' terpasang'); promoOk = true; break; }
      if (outcome === 'error') { diag('ERROR di kolom promo: ' + err + ' (' + (i + 1) + ')'); await sleep(1000); continue; }
      const ni2 = getPromoInp();
      const val = ((ni2 && ni2.value) || '').toLowerCase();
      if (val.includes(code) && /diskon|berhasil/.test(boxTxt)) { diag('OK: ' + P.code + ' terpasang'); promoOk = true; break; }
      diag('terpasang bukan ' + P.code + ': ' + (val || 'kosong').slice(0, 25) + ' (' + (i + 1) + ')');
      await sleep(500);
    }
    };
    // percobaan pertama singkat (urutan tetap: promo dulu). Kalau kolom promo belum muncul, diulang lagi setelah QRIS dipilih (langkah 4).
    await promoPass(4, 10000);
    if (promoOk) await sleep(150);
    else { say('Promo belum bisa, diulang setelah pilih QRIS', '2/5'); await sleep(800); }

    // 3. isi ID
    say('Isi ID akun', '3/5');
    const getIns = () =>
      $$('input').filter((x) => vis(x) && x !== getPromoInp() && !/promo|cari|search/i.test(x.placeholder || '') && ['text', 'tel', 'number', ''].includes(x.type));
    let list;
    while (left() && (list = getIns()).length < ids.length) await sleep(150);
    goTo(list[0]);
    ids.forEach((v, i) => setVal(list[i], v));
    await sleep(300);

    // 4. pilih QRIS
    say('Pilih ' + CFG.PAYMENT.toUpperCase(), '4/5');
    for (let i = 0; i < 30; i++) {
      const q = find('div,li,label,button,img', (t) => t.includes(CFG.PAYMENT) && t.length < 60);
      if (q) { click(q); break; }
      const m = btn((t) => t.includes('cek pembayaran lainnya'));
      if (m && i % 10 === 2) click(m);
      await sleep(200);
    }
    await sleep(500);

    // 4b. ulangi promo kalau tadi belum terpasang (bagian Pakai Promo biasanya sudah muncul setelah QRIS dipilih)
    if (!promoOk && left()) {
      stage = '4/5';
      say('Isi promo ' + P.code + ' (ulang)', stage);
      await promoPass(CFG.MAX_PROMO_RETRY, 10000);
      if (!promoOk) {
        if (!CFG.DRY_RUN) return stop('promo gagal dipasang: ' + why);
        say('GAGAL (tes), lanjut: ' + why, stage); await sleep(4000);
      } else { await sleep(150); }
      const l2 = getIns(); // isi ulang ID kalau sempat terhapus saat popup promo
      if (l2.length >= ids.length) { goTo(l2[0]); ids.forEach((v, i) => setVal(l2[i], v)); }
      await sleep(300);
    }

    // 5. cek ID -> mengerti -> cek total bayar -> bayar
    say('Cek dan bayar', '5/5');
    // Teks situs: ML "Informasi User ID ditemukan", FF "Informasi Player ID Free Fire ditemukan", kotak hasil "Informasi Ditemukan";
    // gagal: "Informasi ... tidak ditemukan". Halaman bisa menyimpan sisa teks "tidak ditemukan" yang tidak tampil, jadi:
    //  - tulisan gagal hanya dihitung kalau elemennya benar-benar TAMPIL di layar,
    //  - hanya setelah tombol "Cek ID" sudah diklik script,
    //  - dan baru STOP kalau dalam 4 detik sejak tulisan gagal pertama tidak ada tulisan "ditemukan".
    const NF_MSG = prod === 'WDP' ? 'ID dan server tidak ditemukan, cek ID & server' : 'ID tidak ditemukan, cek ID';
    const NF_RE = /informasi\s+(?:(?:user|player)\s+id(?:\s+free\s+fire)?(?:\s+(?:dan|&)\s+(?:zone|server)\s+id)?\s+)?tidak\s+ditemukan/;
    const idFound = () => /informasi\s+(?:(?:user|player)\s+id(?:\s+free\s+fire)?\s+)?ditemukan/.test(body());
    const idMissing = () => NF_RE.test(body()) && $$('div,span,p,h1,h2,h3,h4,h5,label,small,b,strong').some((e) => { const t = tx(e); return t.length < 160 && NF_RE.test(t) && inView(e); });
    const LIMIT_MSG = 'Pembelian Produk Dibatasi: ID ini sudah pernah beli produk ini (1x), ganti akun';
    const limitPopup = () => body().includes('pembelian produk dibatasi') && $$('div,span,p,h1,h2,h3,h4,b,strong').some((e) => { const t = tx(e); return t.length < 60 && t.includes('pembelian produk dibatasi') && inView(e); });
    let firstMissAt = 0, idSeen = false, checkedAt = 0;
    let lastCheckClick = 0, lastTotalClick = 0; // jangan klik berulang selagi situs masih memproses
    while (left()) {
      if (limitPopup()) return stop(LIMIT_MSG);
      const missingNow = checkedAt > 0 && idMissing();
      const foundNow = idFound();
      if (missingNow) firstMissAt = firstMissAt || Date.now();
      else if (foundNow) { firstMissAt = 0; if (!idSeen) { idSeen = true; say('ID ditemukan', '5/5'); } }
      if (firstMissAt && (missingNow || !foundNow)) {
        if (Date.now() - firstMissAt > 4000) return stop(NF_MSG);
        say('ID belum ditemukan, menunggu...', '5/5');
      }
      let b;
      if ((b = btn((t) => t === 'bayar'))) {
        if (selState() === 'wrong') return stop('produk terpilih bukan ' + ownTitle + ', cek halaman');
        if (CFG.DRY_RUN) return stop('DRY RUN sukses, tombol Bayar ketemu (tidak diklik)');
        const priceBefore = getTotal();
        click(b);
        // sesudah Bayar: drawer "Yuk, Selesaikan pembayaran" = berhasil; popup "Pembelian Produk Dibatasi" = ditolak
        let paid = false;
        for (let w = 0; w < 100; w++) {
          await sleep(100);
          if (limitPopup()) return stop(LIMIT_MSG);
          if (body().includes('selesaikan pembayaran') || /thankyou|invoice/.test(location.pathname)) { paid = true; break; }
        }
        running = false;
        say(paid ? 'SELESAI, halaman pembayaran QRIS terbuka, silakan bayar' : 'Bayar diklik tapi halaman pembayaran belum terlihat, cek manual');
        try { navigator.vibrate && navigator.vibrate([500, 200, 500, 200, 500]); } catch (e) {}
        if (paid) hookReport(prod, acc, priceBefore);
        return;
      }
      if ((b = btn((t) => t === 'mengerti'))) click(b);
      else if ((b = btn((t) => /^cek (user|player) id/.test(t))) && !isDis(b)) { if (Date.now() - lastCheckClick > 3500) { lastCheckClick = Date.now(); click(b); } checkedAt = checkedAt || Date.now(); }
      else if ((b = btn((t) => t === 'cek total bayar')) && !isDis(b)) { if (Date.now() - lastTotalClick > 2500) { lastTotalClick = Date.now(); click(b); } }
      await sleep(250);
    }
    stop('timeout');
  }

  // ---------- jadwal refresh ----------
  const armed = +sessionStorage.getItem(KEY) || 0;
  if (armed && Date.now() - armed < 300000) {
    sessionStorage.removeItem(KEY);
    say('halaman dimuat, mulai...');
    run();
  } else {
    const [h, m, s, ms] = CFG.REFRESH_AT.split(/[:.]/).map(Number);
    const target = new Date();
    if (CFG.TEST_DELAY_SEC > 0) target.setTime(Date.now() + CFG.TEST_DELAY_SEC * 1000);
    else target.setHours(h, m, s, ms || 0);
    if (target.getTime() <= Date.now()) {
      say('jam target lewat. Tap = menu akun / mulai manual');
    } else {
      let last = 0;
      const t0 = Date.now();
      const iv = setInterval(() => {
        const now = Date.now();
        if (now >= target.getTime()) {
          clearInterval(iv);
          campSet({ start: now, n: 1 });
          sessionStorage.setItem(KEY, String(now));
          location.reload();
        } else if (now - last > 250) {
          last = now;
          say(GAME[resolveProduct()].name + ' - ' + (curAcc(resolveProduct()) || { name: 'belum ada akun' }).name, hms(target.getTime() - now), (now - t0) / Math.max(1, target.getTime() - t0) * 100);
        }
      }, 10);
    }
  }
})();
