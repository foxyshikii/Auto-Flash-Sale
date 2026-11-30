// ==UserScript==
// @name         Pengintai Top Up (Universal)
// @namespace    local
// @version      2.0
// @description  HANYA MENCATAT (tidak mengklik apa pun): kartu nominal, harga flash sale (layar + API), pembayaran, promo, kolom ID, popup, dan kapan sesuatu muncul. Ada tombol Tandai & alarm harga opsional.
// @match        https://rrqshop.com/*
// @match        https://www.rrqshop.com/*
// @match        https://vcgamers.com/*
// @match        https://www.vcgamers.com/*
// @match        https://www.codashop.com/*
// @match        https://www.unipin.com/*
// @match        https://www.itemku.com/*
// @match        https://lapakgaming.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==
// Situs lain: tambah baris "@match https://situsnya.com/*" di atas.
// Situs yang belum punya profil otomatis memakai profil umum (BASE).

(function () {
  'use strict';
  if (window.__tupSpy) return;
  window.__tupSpy = true;

  /* =====================================================================
   * 1. KONFIGURASI
   * ===================================================================== */
  const LIMITS = { entries: 2500, bytes: 900000 };

  // Profil dasar, dipakai semua situs
  const BASE = {
    name: 'Umum',
    maxPrice: 5000, // alarm bila harga kartu produk <= ini (alarm default mati)
    product: /weekly diamond pass|\bwdp\b|flash\s?sale|seribuan/i, // kartu yang dipantau harganya
    card: /diamond|pass|wdp|membership|bundle|level|robux|\buc\b|\bvp\b/,
    pay: /qris|dana|gopay|shopeepay|ovo|linkaja|alfamart|indomaret|virtual account|bca|bni|bri|mandiri/,
    promo: /promo|voucher|reset|pakai|gunakan|kode/,
    words: [
      'flash sale', 'promo', 'qris', 'e-wallet', 'virtual account', 'user id', 'zone id', 'player id',
      'nomor whatsapp', 'kode promo', 'konfirmasi', 'beli sekarang', 'lanjut bayar', 'bayar', 'login',
      'melebihi limit', 'habis', 'stok', 'kuota', 'gagal', 'terjadi kesalahan', 'tidak ditemukan'
    ],
    rx: { 'harga seribuan': /rp\s?1\.000(?![\d.])/ }, // pola harga yang dicatat muncul/hilang
    auto: ['harga seribuan', 'qris', 'konfirmasi', 'lanjut bayar', 'melebihi limit', 'habis', 'terjadi kesalahan'] // snapshot otomatis
  };

  // Profil per situs: cukup tulis yang berbeda. wordsPlus/autoPlus ditambahkan ke BASE.
  const PROFILES = [
    {
      host: /(^|\.)rrqshop\.com$/, name: 'RRQSHOP',
      product: /weekly diamond pass|\bwdp\b/i,
      wordsPlus: ['serba murah', 'super limited', 'limited stock', 'pilih nominal layanan', 'pilih jumlah', 'pilih metode bayar',
        'lengkapi data', 'no. whatsapp', 'kirim sebagai hadiah', 'login lagi', 'belanja sebagai guest', 'limit weekly diamond pass'],
      autoPlus: ['super limited', 'login lagi']
    },
    {
      host: /(^|\.)vcgamers\.com$/, name: 'VCGamers',
      product: /seribuan|weekly diamond pass|\bwdp\b/i,
      wordsPlus: ['ffseribuan', 'wdpseribuan', 'membership', 'sedang memuat promo', 'pilih promo lainnya', 'daftar promo', 'reset promo',
        'promo digunakan', 'informasi ditemukan', 'informasi tidak ditemukan', 'cek total bayar', 'cek player id',
        'pembelian produk dibatasi', 'ringkasan transaksi'],
      autoPlus: ['ffseribuan', 'wdpseribuan', 'pilih promo lainnya', 'daftar promo', 'informasi ditemukan', 'ringkasan transaksi', 'pembelian produk dibatasi']
    }
  ];

  const prof = PROFILES.find((p) => p.host.test(location.hostname)) || {};
  const P = Object.assign({}, BASE, prof, {
    words: BASE.words.concat(prof.wordsPlus || []),
    auto: BASE.auto.concat(prof.autoPlus || [])
  });
  const KEY = 'tup_spy_log_v2:' + location.hostname;
  const ALARM_KEY = 'tup_alarm';
  const T0 = Date.now();

  /* =====================================================================
   * 2. UTILITAS
   * ===================================================================== */
  // Penyamaran data pribadi: angka >= 5 digit jadi #, nama display disamarkan
  const mask = (s) => String(s == null ? '' : s)
    .replace(/\d{5,}/g, (m) => '#'.repeat(m.length))
    .replace(/(nama display|username|nickname)\s*:?\s*[^\s|]+/gi, '$1 ***');
  const cut = (s, n) => { s = mask(s); return s.length > n ? s.slice(0, n) + '…' : s; };
  const hide = (s) => String(s == null ? '' : s).replace(/\S/g, '#'); // sisakan panjangnya saja
  const clock = () => {
    const d = new Date(), p = (n, l = 2) => String(n).padStart(l, '0');
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + '.' + p(d.getMilliseconds(), 3);
  };

  const cls = (e) => String((e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) || '').trim().replace(/\s+/g, '.').slice(0, 90);
  const tag = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (cls(e) ? '.' + cls(e) : '');
  const txt = (e) => (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim();
  const rectOf = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
  const inPanel = (e) => !!(e && e.closest && e.closest('#tup-panel'));
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };

  const isClickable = (e) => {
    if (e.matches && e.matches('button,a,[role=button],input[type=button],input[type=submit],label,summary')) return true;
    try { return getComputedStyle(e).cursor === 'pointer'; } catch (x) { return false; }
  };
  const clickableAnc = (e) => {
    for (let a = e, i = 0; a && a !== document.body && i < 8; a = a.parentElement, i++) if (isClickable(a)) return a;
    return null;
  };
  const chain = (e, n) => {
    const out = [];
    for (let a = e.parentElement, i = 0; a && a !== document.documentElement && i < n; a = a.parentElement, i++) out.push(tag(a));
    return out;
  };

  // Kolom kode promo dicatat apa adanya; kolom lain (ID, WA, password) hanya panjangnya
  const isPromoInput = (e) => /promo|voucher|kode/i.test((e.placeholder || '') + ' ' + (e.name || '') + ' ' + (e.id || '') + ' ' + (e.getAttribute('aria-label') || ''));
  const rawOk = (e) => isPromoInput(e) && e.type !== 'password';

  const describe = (e, withHtml) => {
    const o = { el: tag(e), text: cut(txt(e), 60), rect: rectOf(e), anc: chain(e, 4) };
    const ca = clickableAnc(e);
    o.clickable = ca ? (ca === e ? 'dirinya sendiri' : tag(ca) + ' «' + cut(txt(ca), 40) + '»') : 'tidak ada (tanpa cursor pointer)';
    if (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') {
      o.input = {
        type: e.type, placeholder: e.placeholder || '', name: e.name || '', id: e.id || '', inputmode: e.inputMode || '',
        maxlength: e.maxLength > 0 ? e.maxLength : '', disabled: !!e.disabled, readonly: !!e.readOnly,
        value: rawOk(e) ? JSON.stringify(e.value) : hide(e.value)
      };
    }
    ['role', 'aria-label', 'aria-disabled', 'aria-checked', 'aria-selected', 'data-testid'].forEach((a) => {
      const v = e.getAttribute && e.getAttribute(a);
      if (v) (o.attr = o.attr || {})[a] = cut(v, 40);
    });
    if (withHtml) o.html = cut(e.outerHTML, 300);
    return o;
  };

  // Ambil elemen yang terlihat dan cocok; leaf=true membuang pembungkus yang isinya juga cocok
  const pick = (sel, pred, max, leaf) => {
    let r = Array.from(document.querySelectorAll(sel)).filter((e) => !inPanel(e) && vis(e) && pred(txt(e).toLowerCase(), e));
    if (leaf) r = r.filter((e) => !r.some((o) => o !== e && e.contains(o)));
    return r.slice(0, max);
  };

  /* =====================================================================
   * 3. PENYIMPANAN CATATAN (bertahan walau halaman reload)
   * ===================================================================== */
  const ui = { refresh() {}, note() {} }; // diisi panel
  let log = [];
  try { log = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { log = []; }
  let saveTimer = 0;

  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        let s = JSON.stringify(log);
        while (s.length > LIMITS.bytes && log.length > 50) {
          // buang yang paling tidak penting dulu: API biasa, lalu snapshot lama
          let i = log.findIndex((x) => x.k === 'API' && !x.wdp);
          if (i < 0) i = log.findIndex((x) => x.k === 'snapshot');
          log.splice(i >= 0 ? i : 0, 1);
          s = JSON.stringify(log);
        }
        localStorage.setItem(KEY, s);
      } catch (e) {}
      ui.refresh();
    }, 400);
  };

  const add = (k, data) => {
    log.push(Object.assign({ k, t: clock(), ms: Date.now() - T0 }, data));
    if (log.length > LIMITS.entries) log.splice(0, log.length - LIMITS.entries);
    save();
  };

  const exportText = () => {
    const meta = {
      k: 'META', versi: '2.0', situs: location.hostname, profil: P.name, ua: navigator.userAgent,
      layar: innerWidth + 'x' + innerHeight, url: location.pathname + location.search,
      mulai: new Date(T0).toISOString(), zona: new Date().getTimezoneOffset(), jumlah: log.length
    };
    return [JSON.stringify(meta)].concat(log.map((x) => JSON.stringify(x))).join('\n');
  };

  /* =====================================================================
   * 4. PENCATAT
   * ===================================================================== */

  // 4.1 Klik / ketuk
  document.addEventListener('click', (ev) => {
    const e = ev.target;
    if (!e || !e.tagName || inPanel(e)) return;
    add('KLIK', describe(e, true));
  }, true);

  // 4.2 Isi kolom: diketik atau ditempel? (isi disamarkan)
  const logInput = (type, ev) => {
    const e = ev.target;
    if (!e || !e.tagName || inPanel(e) || (e.tagName !== 'INPUT' && e.tagName !== 'TEXTAREA')) return;
    const raw = rawOk(e);
    if (!raw) { // ID/WA/password: jangan ramai, cukup fokus, tempel, perubahan, dan ketikan pertama
      if (type === 'keydown' || type === 'beforeinput') return;
      if (type === 'focus') e.__spyN = 0;
      if (type === 'input' && ev.inputType === 'insertText' && e.__spyN++ > 0) return;
    }
    const d = { ev: type, el: tag(e), ph: e.placeholder || '', promo: isPromoInput(e) };
    if (type === 'input' || type === 'beforeinput') { d.inputType = ev.inputType || ''; d.data = raw ? JSON.stringify(ev.data) : hide(ev.data); }
    if (type === 'paste') {
      try {
        const p = (ev.clipboardData && ev.clipboardData.getData('text')) || '';
        d.pasted = raw ? JSON.stringify(p) : hide(p).slice(0, 20); d.len = p.length;
      } catch (x) {}
    }
    if (type === 'keydown') d.key = /^\w$/.test(ev.key) && !raw ? 'karakter' : ev.key;
    if (type === 'input' || type === 'change') d.value = raw ? JSON.stringify(e.value) : hide(e.value);
    add('KOLOM', d);
  };
  ['focus', 'paste', 'beforeinput', 'input', 'change', 'keydown'].forEach((t) => document.addEventListener(t, (ev) => logInput(t, ev), true));

  // 4.3 Kata / pola penting muncul atau hilang
  const seen = {}, autoDone = {};
  const check = (name, now) => {
    if (now === !!seen[name]) return;
    seen[name] = now;
    add(now ? 'MUNCUL' : 'HILANG', { kata: name });
    if (now && P.auto.indexOf(name) >= 0 && !autoDone[name]) { autoDone[name] = 1; setTimeout(() => snapshot('otomatis: ' + name), 700); }
  };
  setInterval(() => {
    if (!document.body) return;
    const body = (document.body.innerText || '').toLowerCase();
    P.words.forEach((w) => check(w, body.includes(w)));
    Object.keys(P.rx).forEach((n) => check(n, P.rx[n].test(body)));
  }, 250);

  // 4.4 Harga kartu produk flash sale di layar berubah (+ alarm opsional)
  let lastProduct = '', alarmed = false, alarmOn = localStorage.getItem(ALARM_KEY) === '1';
  const beep = () => {
    try { navigator.vibrate && navigator.vibrate([500, 200, 500, 200, 900]); } catch (e) {}
    try {
      const c = new (window.AudioContext || window.webkitAudioContext)();
      const o = c.createOscillator(); o.connect(c.destination); o.frequency.value = 880; o.start();
      setTimeout(() => o.stop(), 1500);
    } catch (e) {}
  };
  setInterval(() => {
    if (!document.body) return;
    const cards = pick('div,li,label,button,a', (t) => t.length < 160 && P.product.test(t) && /rp\s?\d/.test(t), 12, true);
    const now = cards.map((e) => cut(txt(e), 100)).join(' | ');
    if (now !== lastProduct) { lastProduct = now; add('HARGA', { kartu: now || '(tidak ada)' }); }
    const prices = cards.map((e) => { const m = txt(e).match(/rp\s?([\d.]+)/i); return m ? parseInt(m[1].replace(/\./g, ''), 10) : NaN; });
    const hit = prices.some((p) => p > 0 && p <= P.maxPrice);
    if (hit && alarmOn && !alarmed) { alarmed = true; beep(); ui.note('HARGA PROMO MUNCUL!', true); add('ALARM', { kartu: now }); }
    if (!hit) alarmed = false;
  }, 250);

  // 4.5 Permintaan API milik halaman (hanya dicatat; isi disamarkan)
  const SKIP_URL = /\.(png|jpe?g|webp|svg|gif|css|js|woff2?|ico|mp4|map)(\?|$)|google|gtag|gtm|doubleclick|facebook|clarity|hotjar|sentry|tiktok|analytics|segment|mixpanel/i;
  const KEEP = /price|harga|amount|stock|stok|quota|kuota|limit|sold|terjual|discount|diskon|start|end|time|date|flash|promo|label|name|title|status|active|available/i;
  const shortUrl = (u) => {
    try { const x = new URL(u, location.href); const k = Array.from(x.searchParams.keys()).join('&'); return x.host + x.pathname + (k ? '?' + k : ''); }
    catch (e) { return cut(u, 80); }
  };
  const bodyKeys = (b) => {
    if (b == null) return '';
    if (typeof b !== 'string') return Object.prototype.toString.call(b);
    try { return 'json:' + Object.keys(JSON.parse(b)).join(','); } catch (e) { return 'teks len=' + b.length; }
  };
  // Bentuk objek produk di JSON: nama field + nilai (nilai harga/stok/jam dibiarkan, sisanya disamarkan)
  const productShape = (text) => {
    let j; try { j = JSON.parse(text); } catch (e) { return null; }
    const out = [];
    const walk = (n, d) => {
      if (out.length >= 6 || d > 12 || !n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach((x) => walk(x, d + 1)); return; }
      if (Object.values(n).some((v) => typeof v === 'string' && P.product.test(v))) {
        out.push(Object.entries(n).filter(([, v]) => v === null || typeof v !== 'object').slice(0, 30)
          .map(([k, v]) => k + '=' + (KEEP.test(k) ? String(v).slice(0, 50) : cut(v, 30))).join(' ; '));
      }
      Object.values(n).forEach((v) => walk(v, d + 1));
    };
    walk(j, 0);
    return out.length ? out : null;
  };
  const logApi = (method, url, status, ms, text, body) => {
    if (SKIP_URL.test(url)) return;
    const d = { method, url: shortUrl(url), status, ms, len: text ? text.length : 0 };
    const b = bodyKeys(body); if (b) d.body = b;
    const w = text && P.product.test(text) ? productShape(text) : null;
    if (w) d.wdp = w;
    add('API', d);
  };

  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function (input, init) {
      const t0 = Date.now();
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      const body = init && init.body;
      const p = origFetch.apply(this, arguments);
      p.then((r) => r.clone().text()
        .then((tx) => logApi(method, url, r.status, Date.now() - t0, tx, body))
        .catch(() => logApi(method, url, r.status, Date.now() - t0, '', body)))
        .catch((e) => { if (!SKIP_URL.test(url)) add('API', { method, url: shortUrl(url), err: String((e && e.message) || e).slice(0, 60) }); });
      return p;
    };
  }
  const xhrOpen = XMLHttpRequest.prototype.open, xhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__s = { method: String(m).toUpperCase(), url: String(u) }; return xhrOpen.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (b) {
    const s = this.__s, t0 = Date.now();
    if (s) this.addEventListener('loadend', () => {
      let tx = ''; try { if (!this.responseType || this.responseType === 'text') tx = this.responseText; } catch (e) {}
      logApi(s.method, s.url, this.status, Date.now() - t0, tx, b);
    });
    return xhrSend.apply(this, arguments);
  };

  // 4.6 Popup / lapisan baru
  const isLayer = (e) => {
    if (!(e instanceof HTMLElement) || inPanel(e)) return false;
    let st; try { st = getComputedStyle(e); } catch (x) { return false; }
    if (e.getAttribute('role') === 'dialog' || e.getAttribute('aria-modal') === 'true') return true;
    if (st.position !== 'fixed' && st.position !== 'absolute') return false;
    const r = e.getBoundingClientRect();
    return r.width > innerWidth * 0.6 && r.height > 60 && txt(e).length > 15;
  };
  const observer = new MutationObserver((muts) => {
    for (const m of muts) m.addedNodes.forEach((n) => {
      if (!(n instanceof HTMLElement)) return;
      const hit = isLayer(n) ? n : Array.from(n.querySelectorAll ? n.querySelectorAll('[role=dialog],[aria-modal=true]') : [])[0];
      if (hit) setTimeout(() => add('POPUP', { el: tag(hit), text: cut(txt(hit), 220), rect: rectOf(hit), html: cut(hit.outerHTML, 1400) }), 350);
    });
  });
  let observing = false;
  const startObserver = () => { if (!observing && document.documentElement) { observer.observe(document.documentElement, { childList: true, subtree: true }); observing = true; } };
  startObserver();
  document.addEventListener('DOMContentLoaded', startObserver);
  setInterval(startObserver, 500);

  // 4.7 Snapshot lengkap bagian-bagian penting
  const snapshot = (label) => {
    const S = { label: label || '', url: location.pathname + location.search };
    S.judulPromo = pick('div,span,p,h1,h2,h3,h4,button,a', (t) => t.length < 120 && /serba murah|super limited|limited stock|flash|seribuan|event/.test(t), 6, true).map((e) => describe(e, false));
    S.kartu = pick('div,li,label,button,a', (t, e) => t.length < 160 && /rp\s?\d/.test(t) && P.card.test(t) && e.getBoundingClientRect().width > 90, 14, true).map((e) => {
      const d = describe(e, true);
      d.cursor = getComputedStyle(e).cursor;
      d.terpilih = /sel|active|check|choose/i.test(cls(e)) ? 'kelas menyebut terpilih' : 'tidak ada petunjuk di kelas';
      return d;
    });
    S.kartuProduk = pick('div,li,label,button,a', (t) => t.length < 160 && P.product.test(t), 6, true).map((e) => describe(e, true));
    S.pembayaran = pick('div,li,label,button,a,input', (t) => t.length < 90 && P.pay.test(t), 8, true).map((e) => describe(e, true));
    S.promo = pick('div,span,p,button,a,label', (t) => t.length < 60 && P.promo.test(t), 14, true).map((e) => describe(e, true));
    S.kolom = pick('input,textarea,select', () => true, 10).map((e) => describe(e, true));
    S.tombol = pick('button,[role=button],a', (t) => t.length > 0 && t.length < 40, 25).map((e) => ({ el: tag(e), text: cut(txt(e), 30), rect: rectOf(e) }));
    S.bawah = pick('div,section,footer', (t, e) => { const st = getComputedStyle(e), r = e.getBoundingClientRect(); return (st.position === 'fixed' || st.position === 'sticky') && r.top > innerHeight * 0.5 && r.height < 200; }, 5).map((e) => describe(e, true));
    S.lapisan = pick('div,section', (t, e) => isLayer(e), 4).map((e) => ({ el: tag(e), text: cut(txt(e), 220), html: cut(e.outerHTML, 1400) }));
    add('snapshot', S);
  };

  /* =====================================================================
   * 5. PANEL
   * ===================================================================== */
  const PANEL_CSS = `
  #tup-panel{position:fixed;top:6px;right:6px;z-index:2147483647;font:12px/1.3 system-ui,sans-serif;color:#fff;max-width:94vw}
  #tup-panel .tup-box{background:rgba(20,20,30,.88);border-radius:12px;padding:5px;display:flex;gap:5px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
  #tup-panel button{font:12px system-ui,sans-serif;padding:5px 9px;border:0;border-radius:8px;background:#d97706;color:#fff}
  #tup-panel button.tup-sec{background:#374151}
  #tup-panel button.tup-on{background:#16a34a}
  #tup-panel button.tup-del{background:#b91c1c}
  #tup-panel .tup-info{padding:0 4px;color:#d1d5db}
  #tup-panel.tup-min .tup-hide{display:none}
  #tup-panel .tup-ban{position:fixed;left:0;right:0;top:0;padding:14px;background:#c00;color:#fff;font:700 16px system-ui,sans-serif;text-align:center}
  #tup-panel textarea{position:fixed;left:4vw;right:4vw;top:52px;height:55vh;font:10px monospace;background:#fff;color:#000}`;

  const buildPanel = () => {
    const root = document.createElement('div');
    root.id = 'tup-panel';
    if (localStorage.getItem('tup_min') === '1') root.classList.add('tup-min');
    root.innerHTML = `<style>${PANEL_CSS}</style>
      <div class="tup-box">
        <button class="tup-sec" data-a="min">🔎</button>
        <span class="tup-info" data-r="info"></span>
        <button class="tup-hide" data-a="mark">Tandai</button>
        <button class="tup-hide" data-a="snap">Snapshot</button>
        <button class="tup-hide" data-a="dl">Unduh</button>
        <button class="tup-hide" data-a="copy">Salin</button>
        <button class="tup-hide tup-sec" data-a="alarm" data-r="alarm"></button>
        <button class="tup-hide tup-del" data-a="clear">Hapus</button>
      </div>`;
    const $ = (r) => root.querySelector('[data-r=' + r + ']');
    let infoTimer = 0, clearTimer = 0, box = null;

    ui.refresh = () => {
      if (!infoTimer) $('info').textContent = P.name + ' · ' + log.length;
      $('alarm').textContent = 'Alarm ' + (alarmOn ? 'ON' : 'OFF');
      $('alarm').className = 'tup-hide ' + (alarmOn ? 'tup-on' : 'tup-sec');
    };
    ui.note = (msg, banner) => {
      $('info').textContent = msg;
      clearTimeout(infoTimer);
      infoTimer = setTimeout(() => { infoTimer = 0; ui.refresh(); }, 3000);
      if (banner) {
        if (!box) { box = document.createElement('div'); box.className = 'tup-ban'; box.onclick = () => { box.remove(); box = null; }; }
        box.textContent = msg + ' (ketuk untuk tutup)';
        root.append(box);
      }
    };

    const download = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([exportText()], { type: 'text/plain' }));
      a.download = 'pengintai-' + location.hostname.replace(/^www\./, '') + '.txt';
      document.body.append(a); a.click(); a.remove();
      ui.note('Terunduh');
    };
    const copy = async () => {
      const text = exportText();
      try { await navigator.clipboard.writeText(text); ui.note('Tersalin (' + log.length + ')'); return; } catch (e) {}
      let ta = root.querySelector('textarea');
      if (!ta) { ta = document.createElement('textarea'); root.append(ta); }
      ta.value = text; ta.focus(); ta.select();
      ui.note('Blok semua teks di kotak putih, lalu salin');
    };

    root.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const a = ev.target.dataset && ev.target.dataset.a;
      if (a === 'min') { root.classList.toggle('tup-min'); localStorage.setItem('tup_min', root.classList.contains('tup-min') ? '1' : '0'); }
      if (a === 'mark') { add('TANDA', { catatan: 'ditandai manual' }); ui.note('Ditandai ' + clock().slice(0, 8)); }
      if (a === 'snap') { snapshot('manual'); ui.note('Snapshot tersimpan'); }
      if (a === 'dl') download();
      if (a === 'copy') copy();
      if (a === 'alarm') { alarmOn = !alarmOn; alarmed = false; try { localStorage.setItem(ALARM_KEY, alarmOn ? '1' : '0'); } catch (e) {} ui.refresh(); }
      if (a === 'clear') {
        if (!clearTimer) { // ketuk dua kali untuk menghapus
          ev.target.textContent = 'Yakin?';
          clearTimer = setTimeout(() => { clearTimer = 0; ev.target.textContent = 'Hapus'; }, 3000);
        } else {
          clearTimeout(clearTimer); clearTimer = 0; ev.target.textContent = 'Hapus';
          log = []; try { localStorage.removeItem(KEY); } catch (e) {}
          add('HALAMAN', { url: location.pathname }); ui.note('Catatan dihapus');
        }
      }
    });
    return root;
  };

  let panel = null;
  const mount = () => {
    if (!document.body) return;
    if (!panel) { panel = buildPanel(); }
    if (!panel.isConnected) { document.body.append(panel); ui.refresh(); }
  };
  document.addEventListener('DOMContentLoaded', mount);
  setInterval(mount, 1000);

  /* =====================================================================
   * 6. MULAI
   * ===================================================================== */
  add('HALAMAN', { url: location.pathname + location.search, state: document.readyState, profil: P.name });
  window.addEventListener('load', () => add('HALAMAN', { state: 'load selesai', url: location.pathname }));
})();
