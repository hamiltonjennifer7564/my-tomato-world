/* ============================================================
   core.js · 底座：工具、本地数据库、状态、路由、交互组件
   ============================================================ */
(function () {
  const MTW = (window.MTW = window.MTW || {});
  MTW.version = '1.0.0';

  /* ---------------- 工具 ---------------- */
  const util = (MTW.util = {});
  util.uid = (p = 'id') => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  util.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  util.clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  util.uniq = (arr) => Array.from(new Set(arr));
  util.debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  util.$ = (sel, root = document) => root.querySelector(sel);
  util.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const pad = (n) => String(n).padStart(2, '0');
  util.todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  util.fmtISO = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  util.parseISO = (s) => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  util.addDays = (iso, n) => { const d = util.parseISO(iso) || new Date(); d.setDate(d.getDate() + n); return util.fmtISO(d); };
  util.diffDays = (aISO, bISO) => Math.round(((util.parseISO(bISO) || new Date()) - (util.parseISO(aISO) || new Date())) / 86400000);
  util.monthName = (d) => d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月';
  util.fmtCN = (iso, withYear = false) => { const d = util.parseISO(iso); if (!d) return ''; return (withYear ? d.getFullYear() + ' 年 ' : '') + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; };
  util.fmtShort = (iso) => { const d = util.parseISO(iso); return d ? (d.getMonth() + 1) + '/' + d.getDate() : ''; };
  util.weekCN = (iso) => { const d = util.parseISO(iso); return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]; };
  util.dueLabel = (iso) => {
    if (!iso) return '';
    const n = util.diffDays(util.todayISO(), iso);
    if (n === 0) return '今天';
    if (n === 1) return '明天';
    if (n === 2) return '后天';
    if (n === -1) return '昨天';
    if (n < 0) return '逾期 ' + Math.abs(n) + ' 天';
    if (n <= 7) return n + ' 天后';
    return util.fmtShort(iso);
  };
  util.monthMatrix = (year, month) => {
    const first = new Date(year, month, 1);
    const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7)); // 周一开头
    const cells = [];
    for (let i = 0; i < 42; i++) { const d = new Date(start); d.setDate(start.getDate() + i); cells.push(d); }
    return cells;
  };
  util.download = (name, text) => {
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  util.readFile = (file) => new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file);
  });
  util.compress = (file, max = 900, quality = 0.78) => new Promise(async (res, rej) => {
    try {
      const src = await util.readFile(file);
      const img = new Image();
      img.onload = () => {
        let { width: w, height: h } = img;
        const scale = Math.min(1, max / Math.max(w, h));
        w = Math.round(w * scale); h = Math.round(h * scale);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        res(cv.toDataURL('image/jpeg', quality));
      };
      img.onerror = rej; img.src = src;
    } catch (e) { rej(e); }
  });
  util.pickImage = (cb) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*';
    input.onchange = async () => {
      const f = input.files && input.files[0]; if (!f) return;
      try { cb(await util.compress(f)); } catch (e) { MTW.ui.toast('图片读取失败，换一张试试'); }
    };
    input.click();
  };
  util.emojiOf = (name = '') => {
    const map = [
      ['充电|数据线|插头|电源|充电宝', '🔌'], ['耳机|音箱|音响', '🎧'], ['电脑|笔记本|平板|iPad', '💻'],
      ['手机|iPhone', '📱'], ['相机|镜头', '📷'], ['身份证|护照|证件|驾照|社保|银行卡', '🪪'],
      ['钥匙|门卡', '🔑'], ['雨伞|伞', '☂️'], ['水杯|杯|保温', '🥤'], ['药|感冒|创可贴|维生素', '💊'],
      ['衣|裤|裙|外套|羽绒|T恤|袜|帽|围巾', '👕'], ['鞋|靴|运动鞋', '👟'], ['书|教材|笔记', '📚'],
      ['笔|文具|尺|胶', '✏️'], ['护肤|面霜|洗面奶|乳液|精华', '🧴'], ['口红|化妆|粉底|眼影', '💄'],
      ['零食|饼干|巧克力|糖', '🍪'], ['牛奶|咖啡|茶|饮料', '☕'], ['泡面|饭|food', '🍜'],
      ['球|瑜伽|跳绳|哑铃|运动', '🏀'], ['玩具|手办|模型|周边', '🧸'], ['纸巾|湿巾|洗衣|清洁', '🧻'],
      ['照片|相册|纪念', '🖼️'], ['伞', '☂️'], ['本子|手账|日记', '📔'], ['快递|包裹', '📦'],
      ['花|绿植|植物', '🪴'], ['猫|狗|宠物', '🐾'], ['眼镜|隐形', '👓'], ['手表|手环', '⌚'],
    ];
    for (const [re, e] of map) if (new RegExp(re, 'i').test(name)) return e;
    return '📦';
  };
  util.isMobile = () => window.matchMedia('(max-width: 720px)').matches;
  util.icon = (name) => '<svg><use href="#i-' + name + '"/></svg>';
  util.escAttr = (s) => util.esc(s).replace(/\n/g, ' ');

  /* ---------------- 本地数据库 ---------------- */
  const DB = 'mtw_db', STORE = 'kv', VERSION = 1;
  const storage = (MTW.storage = { mode: 'idb', db: null });

  function idbOpen() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('no indexedDB'));
      const req = indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
    });
  }

  storage.init = async function () {
    try {
      storage.db = await idbOpen();
      storage.mode = 'idb';
    } catch (e) {
      storage.mode = 'ls';
      storage.db = null;
    }
    return storage.mode;
  };

  storage.get = function (key) {
    if (storage.mode === 'idb' && storage.db) {
      return new Promise((resolve) => {
        try {
          const tx = storage.db.transaction(STORE, 'readonly');
          const rq = tx.objectStore(STORE).get(key);
          rq.onsuccess = () => resolve(rq.result === undefined ? null : rq.result);
          rq.onerror = () => resolve(null);
        } catch (e) { resolve(null); }
      });
    }
    try { const raw = localStorage.getItem('mtw:' + key); return Promise.resolve(raw ? JSON.parse(raw) : null); }
    catch (e) { return Promise.resolve(null); }
  };

  storage.set = function (key, value) {
    if (storage.mode === 'idb' && storage.db) {
      return new Promise((resolve) => {
        try {
          const tx = storage.db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(value, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (e) { resolve(false); }
      });
    }
    try { localStorage.setItem('mtw:' + key, JSON.stringify(value)); return Promise.resolve(true); }
    catch (e) {
      if (String(e).match(/quota/i)) MTW.ui && MTW.ui.toast('本地空间不足，建议先导出备份，或减少图片');
      return Promise.resolve(false);
    }
  };

  storage.clear = async function () {
    if (storage.mode === 'idb' && storage.db) {
      return new Promise((resolve) => {
        const tx = storage.db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).clear(); tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false);
      });
    }
    Object.keys(localStorage).filter((k) => k.startsWith('mtw:')).forEach((k) => localStorage.removeItem(k));
    return true;
  };

  /* ---------------- 全局状态 ---------------- */
  const DATA_KEYS = ['spaces', 'items', 'cats', 'todos', 'plans', 'annivs', 'events', 'settings', 'meta'];
  const store = (MTW.store = {
    data: { spaces: [], items: [], cats: [], todos: [], plans: [], annivs: [], events: [], settings: {}, meta: {} },
    ready: false,
    listeners: [],
  });

  store.on = (fn) => { store.listeners.push(fn); return () => { store.listeners = store.listeners.filter((f) => f !== fn); }; };
  store.emit = () => store.listeners.forEach((f) => { try { f(); } catch (e) { console.warn(e); } });

  store.load = async function () {
    for (const k of DATA_KEYS) {
      const v = await storage.get(k);
      if (v != null) store.data[k] = v;
    }
    store.ready = true;
  };

  store.save = async function (key) {
    await storage.set(key, store.data[key]);
    store.emit();
  };

  store.list = (key) => store.data[key] || [];
  store.one = (key, id) => (store.data[key] || []).find((x) => x.id === id) || null;
  store.upsert = function (key, obj) {
    const list = store.data[key] || (store.data[key] = []);
    const i = list.findIndex((x) => x.id === obj.id);
    if (i >= 0) list[i] = Object.assign({}, list[i], obj); else list.push(obj);
    return store.save(key);
  };
  store.remove = function (key, id) {
    store.data[key] = (store.data[key] || []).filter((x) => x.id !== id);
    return store.save(key);
  };
  store.setSettings = function (patch) {
    store.data.settings = Object.assign({}, store.data.settings, patch);
    return store.save('settings');
  };
  store.settings = () => Object.assign({ name: '我', avatar: '🍅', notify: false, remindDays: 3, aiEndpoint: '', aiKey: '', theme: 'tomato', slogan: '' }, store.data.settings || {});

  /* ---------------- 路由 ---------------- */
  const router = (MTW.router = {
    routes: {},
    current: { name: 'home', args: [] },
  });
  router.parse = function () {
    const raw = (location.hash || '#/home').replace(/^#\/?/, '');
    const [pathPart, queryPart] = raw.split('?');
    const parts = (pathPart || '').split('/').filter(Boolean);
    const query = {};
    new URLSearchParams(queryPart || '').forEach((v, k) => { query[k] = v; });
    return { name: parts[0] || 'home', args: parts.slice(1).map(decodeURIComponent), query };
  };
  router.go = function (hash, replace) {
    if (replace) location.replace(hash);
    else location.hash = hash;
  };
  router.start = function (onChange) {
    let first = true;
    const run = () => {
      const r = router.parse(); router.current = r; onChange(r);
      /* 百度统计（v55）：单页切页手动上报到对应视图；首屏由统计代码自动计，不重复 */
      if (!first && window._hmt) { try { window._hmt.push(['_trackPageview', '/view/' + r.name]); } catch (e) { } }
      first = false;
    };
    window.addEventListener('hashchange', run);
    run();
  };

  /* ---------------- 交互组件 ---------------- */
  const ui = (MTW.ui = {});
  ui.toast = function (msg, opts = {}) {
    const wrap = document.getElementById('toast');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<span>' + util.esc(msg) + '</span>';
    if (opts.action) {
      const b = document.createElement('button');
      b.textContent = opts.action;
      b.onclick = () => { try { opts.onAction && opts.onAction(); } catch (e) { } el.remove(); };
      el.appendChild(b);
    }
    const x = document.createElement('button');
    x.className = 'x'; x.innerHTML = '✕'; x.onclick = () => el.remove();
    el.appendChild(x);
    wrap.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; setTimeout(() => el.remove(), 240); }, opts.duration || 3600);
    return el;
  };

  function lockScroll(on) {
    document.body.style.overflow = on ? 'hidden' : '';
  }

  ui.modal = function (opts) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML =
      '<div class="overlay" data-close="1"></div>' +
      '<div class="modal ' + (opts.cls || '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h3>' + util.esc(opts.title || '') + '</h3>' +
      '<button class="iconbtn small" data-close="1">' + util.icon('close') + '</button></div>' +
      '<div class="modal-body">' + (opts.body || '') + '</div>' +
      '<div class="modal-foot"></div></div>';
    const foot = wrap.querySelector('.modal-foot');
    (opts.actions || []).forEach((a) => {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.kind || 'ghost');
      b.innerHTML = a.icon ? util.icon(a.icon) + '<span>' + util.esc(a.label) + '</span>' : util.esc(a.label);
      b.onclick = () => { if (a.onClick) a.onClick(close, wrap); else close(); };
      foot.appendChild(b);
    });
    if (!opts.actions || !opts.actions.length) foot.remove();

    function close() { wrap.remove(); lockScroll(false); }
    wrap.querySelectorAll('[data-close]').forEach((n) => n.addEventListener('click', close));
    document.body.appendChild(wrap); lockScroll(true);
    if (opts.onMount) setTimeout(() => opts.onMount(wrap, close), 0);
    const first = wrap.querySelector('input,textarea,select');
    if (first && opts.autofocus !== false) setTimeout(() => first.focus(), 60);
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    return { close, root: wrap };
  };

  ui.confirm = function (title, text, onYes, yesLabel) {
    return ui.modal({
      title, body: '<p class="modal-sub">' + util.esc(text || '') + '</p>',
      actions: [{ label: '取消' }, { label: yesLabel || '确定', kind: 'primary', onClick: (close) => { close(); onYes && onYes(); } }],
    });
  };

  ui.drawer = function (opts) {
    const wrap = document.createElement('div');
    wrap.innerHTML =
      '<div class="overlay" data-close="1"></div>' +
      '<aside class="drawer"><div class="drawer-head"><h3>' + util.esc(opts.title || '') + '</h3>' +
      '<button class="iconbtn small" data-close="1">' + util.icon('close') + '</button></div>' +
      '<div class="drawer-body">' + (opts.body || '') + '</div><div class="drawer-foot"></div></aside>';
    const drawer = wrap.querySelector('.drawer');
    const foot = wrap.querySelector('.drawer-foot');
    (opts.actions || []).forEach((a) => {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.kind || 'ghost');
      b.style.flex = a.grow ? '1' : '0';
      b.innerHTML = a.icon ? util.icon(a.icon) + '<span>' + util.esc(a.label) + '</span>' : util.esc(a.label);
      b.onclick = () => { if (a.onClick) a.onClick(close, wrap); else close(); };
      foot.appendChild(b);
    });
    if (!opts.actions || !opts.actions.length) foot.remove();
    function close() { wrap.remove(); lockScroll(false); }
    wrap.querySelectorAll('[data-close]').forEach((n) => n.addEventListener('click', close));
    document.body.appendChild(wrap); lockScroll(true);
    if (opts.onMount) setTimeout(() => opts.onMount(wrap, close), 0);
    return { close, root: wrap };
  };

  ui.formData = function (root) {
    const out = {};
    root.querySelectorAll('[name]').forEach((f) => {
      if (f.type === 'checkbox') out[f.name] = f.checked;
      else if (f.type === 'radio') { if (f.checked) out[f.name] = f.value; }
      else out[f.name] = f.value;
    });
    return out;
  };

  /* ---------------- 小工具 ---------------- */
  ui.el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  ui.progressBar = (p) => '<div class="bar"><i style="width:' + util.clamp(p, 0, 100) + '%"></i></div>';

  window.addEventListener('beforeunload', (e) => {
    if (MTW.store && MTW.store.dirty) { e.preventDefault(); e.returnValue = ''; }
  });
})();
