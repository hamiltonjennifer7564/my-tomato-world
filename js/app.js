/* ============================================================
   app.js · 启动、路由、外壳交互、全局搜索、快速记录
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, model, ui, store, router, storage } = MTW;
  const idxTitle = {
    home: ['今天', '把生活放在一个地方'],
    space: ['我的空间', '按真实的家来建'],
    items: ['我的物品', '找得到，才算收好'],
    plans: ['计划', '待办与长期目标'],
    calendar: ['日历', '重要的日子不会被忘掉'],
    timeline: ['人生时间轴', '已经发生的，也值得被记住'],
    settings: ['设置', '数据与偏好'],
  };

  let ctrl = null;

  MTW.render = function () {
    const r = router.current || { name: 'home', args: [], query: {} };
    const view = MTW.views[r.name] || MTW.views.home;
    const root = document.getElementById('view');
    if (ctrl) ctrl.abort();
    ctrl = new AbortController();
    root.innerHTML = '';
    try {
      view(root, r.args || [], { signal: ctrl.signal, query: r.query || {}, focus: (r.query || {}).focus || '' });
    } catch (e) {
      console.error(e);
      root.innerHTML = '<div class="empty"><div class="big">🍅</div>当前页面暂时没能显示，数据还在本地，位置也会保留。<br>' +
        '<button class="btn soft" style="margin-top:12px" onclick="location.reload()">重新打开当前页</button></div>';
    }
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    if (MTW._scrollTo) {
      const target = MTW._scrollTo;
      MTW._scrollTo = null;
      if (window.matchMedia('(max-width: 1180px)').matches) {
        setTimeout(() => {
          const el = document.querySelector(target);
          if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }, 60);
      }
    }
    MTW.refreshChrome();
  };

  MTW.refreshChrome = function () {
    const r = router.current || {};
    const nav = r.name || 'home';
    document.body.dataset.route = nav;
    const moreRoutes = ['calendar', 'timeline', 'settings'];
    document.querySelectorAll('[data-nav]').forEach((a) => {
      const key = a.dataset.nav;
      a.classList.toggle('active', key === nav || (key === 'more' && moreRoutes.includes(nav)));
    });
    let t = idxTitle[nav] || idxTitle.home;
    if (nav === 'space' && r.args && r.args[0]) {
      const current = model.space(r.args[0]);
      if (current) t = [current.name, current.parentId ? model.pathText(current.parentId) : '地点平面图'];
    }
    const titleEl = document.getElementById('pageTitle');
    const subEl = document.getElementById('pageSub');
    if (titleEl) titleEl.textContent = t[0];
    if (subEl) subEl.textContent = util.fmtCN(util.todayISO(), true) + ' · ' + util.weekCN(util.todayISO()) + ' · ' + t[1];
    const bb = document.getElementById('backBtn');
    if (bb) {
      let target = '';
      if (nav === 'space' && r.args && r.args[0]) {
        const cur2 = model.space(r.args[0]);
        if (cur2) target = cur2.parentId ? '#/space/' + cur2.parentId : '#/space';
      }
      bb.hidden = !target;
      bb.dataset.target = target;
    }
    const av = document.getElementById('avatarBtn');
    if (av) av.textContent = store.settings().avatar || '🍅';
    const chip = document.getElementById('storageChip');
    if (chip) chip.textContent = storage.mode === 'idb' ? '本地存储 · IndexedDB' : '本地存储 · localStorage';
    const dot = document.getElementById('bellDot');
    if (dot) dot.hidden = model.reminders().length === 0;
  };

  /* ---------------- 搜索 ---------------- */
  const overlay = document.getElementById('searchOverlay');
  const input = document.getElementById('searchInput');
  const results = document.getElementById('searchResults');
  const hint = document.getElementById('searchHint');
  let items = [], sel = 0;

  function openSearch(prefill) {
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    input.value = prefill || '';
    runSearch();
    setTimeout(() => input.focus(), 30);
  }
  function closeSearch() {
    overlay.hidden = true;
    document.body.style.overflow = '';
  }
  function runSearch() {
    const q = input.value.trim();
    items = q ? model.globalSearch(q) : hotList();
    sel = 0;
    hint.textContent = q ? (items.length ? items.length + ' 个结果 · ↑↓ 选择 · 回车打开' : '没有找到，换个说法试试') : '试试「身份证」「充电器」，或按 ↑↓ 选择';
    renderResults();
  }
  function hotList() {
    const recent = model.items().slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 5);
    return recent.map((it) => ({
      type: 'item', title: it.name, sub: model.pathText(it.spaceId) + ' · ' + model.catPathText(it.catId),
      thumb: it.photo, icon: util.emojiOf(it.name), hash: '#/items?q=' + encodeURIComponent(it.name) + '&focus=' + it.id,
    })).concat([
      { type: 'nav', icon: '🏠', title: '空间地图', sub: '看看东西都放在哪', hash: '#/space' },
      { type: 'nav', icon: '✅', title: '今天要做', sub: '待办与计划', hash: '#/plans' },
      { type: 'nav', icon: '🌱', title: '人生时间轴', sub: '回顾已经发生的事', hash: '#/timeline' },
    ]);
  }
  function renderResults() {
    if (!items.length) { results.innerHTML = '<div class="search-empty">没有找到相关内容</div>'; return; }
    results.innerHTML = items.map((it, i) =>
      '<div class="sr' + (i === sel ? ' on' : '') + '" data-i="' + i + '">' +
      '<div class="ic">' + (it.thumb ? '<img src="' + it.thumb + '">' : (it.icon || '🔎')) + '</div>' +
      '<div class="tx"><b>' + util.esc(it.title) + '</b><small>' + util.esc(it.sub || '') + '</small></div>' +
      '<div class="go">打开</div></div>').join('');
    const cur = results.querySelector('.sr.on');
    if (cur) cur.scrollIntoView({ block: 'nearest' });
  }
  function activate(i) {
    const it = items[i]; if (!it) return;
    closeSearch(); location.hash = it.hash;
  }

  if (input) {
    input.addEventListener('input', util.debounce(runSearch, 120));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); renderResults(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); renderResults(); }
      else if (e.key === 'Enter') { e.preventDefault(); activate(sel); }
      else if (e.key === 'Escape') closeSearch();
    });
  }
  if (results) results.addEventListener('click', (e) => {
    const r = e.target.closest('[data-i]'); if (r) activate(Number(r.dataset.i));
  });
  if (overlay) overlay.addEventListener('click', (e) => { if (e.target === overlay) closeSearch(); });
  const sc = document.getElementById('searchClose');
  if (sc) sc.onclick = closeSearch;
  const sb = document.getElementById('searchBtn');
  if (sb) sb.onclick = () => openSearch('');
  MTW.openSearch = openSearch;

  /* ---------------- 返回上一级（顶栏，仅手机端空间页显示） ---------------- */
  const backBtnEl = document.getElementById('backBtn');
  if (backBtnEl) backBtnEl.onclick = () => { if (backBtnEl.dataset.target) location.hash = backBtnEl.dataset.target; };

  /* ---------------- 提醒 ---------------- */
  const bell = document.getElementById('bellBtn');
  if (bell) bell.onclick = () => {
    const rs = model.reminders();
    ui.modal({
      title: '温和提醒',
      body: rs.length ? rs.map((r) => '<div class="row"><div class="tx"><b>' + util.esc(r.text) + '</b>' +
        '<small>' + (r.kind === 'anniv' ? '纪念日' : '待办') + '</small></div>' +
        '<button class="btn plain" data-go="' + r.hash + '">去看</button></div>').join('')
        : '<p class="modal-sub">今天没有需要提醒的事，安心做自己的事就好。</p>',
      actions: [{ label: '知道了', kind: 'primary' }],
      onMount: (root, close) => {
        root.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => { close(); location.hash = b.dataset.go; });
      },
    });
  };

  /* ---------------- FAB ---------------- */
  const fab = document.getElementById('fab');
  const fabMenu = document.getElementById('fabMenu');
  function closeFab() { if (fabMenu) fabMenu.hidden = true; if (fab) fab.classList.remove('open'); }
  if (fab) fab.onclick = () => {
    const open = fabMenu.hidden;
    fabMenu.hidden = !open;
    fab.classList.toggle('open', open);
  };
  if (fabMenu) {
    fabMenu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-quick]');
      if (!b) return;
      closeFab();
      const k = b.dataset.quick;
      if (k === 'item') ui.itemForm({ onDone: () => MTW.render() });
      if (k === 'todo') ui.todoForm({ onDone: () => MTW.render() });
      if (k === 'anniv') ui.annivForm({ onDone: () => MTW.render() });
      if (k === 'event') ui.eventForm({ onDone: () => MTW.render() });
    });
  }
  document.addEventListener('click', (e) => {
    if (!fabMenu || fabMenu.hidden) return;
    if (!e.target.closest('#fab') && !e.target.closest('#fabMenu')) closeFab();
  });

  /* ---------------- 键盘 ---------------- */
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(''); return; }
    if (e.key === 'Escape') { closeFab(); }
    if (e.key === 'n' && !e.ctrlKey && !e.metaKey && document.activeElement === document.body) {
      e.preventDefault(); ui.itemForm({ onDone: () => MTW.render() });
    }
  });

  document.getElementById('avatarBtn').onclick = () => (location.hash = '#/settings');

  /* ---------------- 滚动时的「拖拽」手感 ----------------
     滚轮/手指上下滑动时，日历和倒数日卡片轻轻滞后一下再弹回，
     像被手带着走；停止后回位。 */
  (function scrollDrag() {
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    let last = window.scrollY || 0;
    let idle = null;
    let ticking = false;

    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = window.scrollY || 0;
        const d = y - last;
        last = y;
        const off = Math.max(-9, Math.min(9, -d * 0.28));
        root.style.setProperty('--drag-y', off.toFixed(2) + 'px');
        root.classList.add('is-scrolling');
        clearTimeout(idle);
        idle = setTimeout(() => {
          root.classList.remove('is-scrolling');
          root.style.setProperty('--drag-y', '0px');
        }, 150);
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
  })();

  /* ---------------- 移动端「更多」 ---------------- */
  function openMore() {
    const rows = [
      ['#/items', '📦', '物品清单', '按名称查找与整理物品'],
      ['#/plans', '✅', '待办与计划', '快速查看生活事项'],
      ['#/calendar', '📅', '日历与纪念日', '重要的日子和倒计时'],
      ['#/timeline', '🌱', '人生时间轴', '已经发生、值得记住的事'],
      ['#/settings', '⚙️', '设置与备份', '数据导出 / 手机访问 / AI'],
    ];
    ui.modal({
      title: '更多',
      body: '<div class="sheet-list">' + rows.map((r) =>
        '<button class="sheet-row" data-go="' + r[0] + '"><span class="si">' + r[1] + '</span>' +
        '<span class="st"><b>' + r[2] + '</b><small>' + r[3] + '</small></span>' +
        '<span class="sc">›</span></button>').join('') +
        '<button class="sheet-row" data-search="1"><span class="si">🔍</span>' +
        '<span class="st"><b>全局搜索</b><small>物品、位置、事件</small></span><span class="sc">›</span></button></div>',
      actions: [
        { label: '关闭', kind: 'ghost' },
      ],
      onMount: (root, close) => {
        root.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { close(); location.hash = b.dataset.go; }; });
        const s = root.querySelector('[data-search]');
        if (s) s.onclick = () => { close(); openSearch(''); };
      },
    });
  }
  const moreTab = document.getElementById('moreTab');
  if (moreTab) moreTab.onclick = openMore;
  const sidebarMore = document.getElementById('sidebarMore');
  if (sidebarMore) sidebarMore.onclick = openMore;

  /* ---------------- 首次使用：问她怎么称呼 ---------------- */
  function showWelcome() {
    const emojis = ['🍅', '🌸', '🐳', '🌿', '🍋', '🫧'];
    const body =
      '<p class="modal-sub">这是属于你自己的数字小屋。先告诉我怎么称呼你，之后随时可以在设置里改。</p>' +
      '<div class="field"><label>你的名字</label>' +
      '<input class="input" id="w-name" placeholder="例如：小满" maxlength="12"></div>' +
      '<div class="field" style="margin-top:14px"><label>挑一个头像</label>' +
      '<div class="chips" id="w-emoji">' +
      emojis.map((e, i) => '<button type="button" class="chip' + (i === 0 ? ' on' : '') + '" data-e="' + e + '" style="font-size:16px;min-width:44px">' + e + '</button>').join('') +
      '</div></div>' +
      '<div class="suggest" style="margin-top:16px"><div class="sh">' + util.icon('spark') + ' 先说明一下</div>' +
      '<p>里面已经放了一套示例数据，随便改、随便删。所有内容只存在你自己的设备上，不会上传，别人也看不到。</p></div>';

    let picked = emojis[0];
    ui.modal({
      title: '欢迎来到你的番茄世界',
      body,
      actions: [
        { label: '先随便看看', kind: 'ghost', onClick: async (close) => { close(); await store.setSettings({ onboarded: true }); } },
        {
          label: '开始使用', kind: 'primary', onClick: async (close, root) => {
            const name = root.querySelector('#w-name').value.trim() || '我';
            await store.setSettings({ name, avatar: picked, onboarded: true });
            close();
            MTW.refreshChrome();
            MTW.render();
            ui.toast('欢迎你，' + name + ' 🌿');
          }
        },
      ],
      onMount: (root) => {
        root.querySelectorAll('[data-e]').forEach((b) => {
          b.onclick = () => {
            picked = b.dataset.e;
            root.querySelectorAll('[data-e]').forEach((x) => x.classList.toggle('on', x === b));
          };
        });
      },
    });
  }

  /* ---------------- 启动 ---------------- */
  async function boot() {
    const view = document.getElementById('view');
    view.innerHTML = '<div class="empty" style="margin-top:60px"><div class="big">🍅</div>正在打开你的世界…</div>';
    const mode = await storage.init();
    await store.load();
    const seeded = await model.bootstrap();

    router.start((r) => {
      if (!r.query) r.query = {};
      MTW.render();
    });

    store.on(() => { /* 数据变化后由各视图主动 render，这里只刷新外壳 */ MTW.refreshChrome(); });

    if (mode === 'ls') {
      setTimeout(() => ui.toast('当前使用 localStorage 存储，容量较小；建议用「启动.bat」打开以启用完整数据库', { duration: 6000 }), 1200);
    }
    if (seeded) setTimeout(() => ui.toast('已经为你准备了一套示例数据，随时可以在设置里重置', { duration: 5000 }), 800);
    if (!store.settings().onboarded) setTimeout(showWelcome, 600);
  }

  document.addEventListener('DOMContentLoaded', boot);

  /* Netlify 会在页面末尾插一个「Built with Netlify」的 iframe 角标
     （固定右下角，正好压住 ＋ 按钮）。这里直接把它清掉。 */
  (function stripNetlifyBadge() {
    const kill = () => {
      document.querySelectorAll('iframe#nl-badge-frame, iframe[id^="nl-badge"], #netlify-badge, [data-netlify-badge]')
        .forEach((el) => { try { el.remove(); } catch (e) {} });
    };
    kill();
    [300, 900, 1800, 3000, 6000].forEach((ms) => setTimeout(kill, ms));
    if (window.MutationObserver && document.body) {
      const mo = new MutationObserver(kill);
      mo.observe(document.body, { childList: true });
      setTimeout(() => mo.disconnect(), 20000);
    }
  })();

  /* PWA：让手机能「添加到主屏幕」并离线打开 */
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { });
    });
    // 新版本接管时自动刷新一次：手机上打开就能换到新版，不用手动刷两遍
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (window.__mtwReloaded) return;
      window.__mtwReloaded = true;
      setTimeout(function () { location.reload(); }, 60);
    });
  }
})();
