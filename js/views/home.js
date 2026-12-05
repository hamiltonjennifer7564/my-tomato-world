/* ============================================================
   views/home.js · 首页：搜索 → 语录 → 地点（第一重点）→ 今日待办预览 → 本周小历 + 倒数日
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, model, ui, store } = MTW;
  const esc = util.esc;
  MTW.views = MTW.views || {};

  const DEFAULT_SLOGAN = '让每件物品都有自己的位置。';

  /* 首页月历翻月偏移（0=本月）与滑动时间戳（滑动后抑制紧接着的点选跳页） */
  let calOff = 0;
  let swipeAt = 0;

  const greet = () => {
    const h = new Date().getHours();
    if (h < 5) return '夜深了';
    if (h < 9) return '早上好';
    if (h < 12) return '上午好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    if (h < 23) return '晚上好';
    return '夜深了';
  };

  /* ---------- 待办小胶囊 ---------- */
  function taskChip(t) {
    const overdue = t.due && util.diffDays(util.todayISO(), t.due) < 0;
    return '<div class="chip-task' + (t.important ? ' is-important' : '') + '" data-todo="' + t.id + '" role="button" tabindex="0">' +
      '<button class="ct-check" data-check="' + t.id + '" aria-label="完成">' + util.icon('check') + '</button>' +
      '<span class="ct-title">' + esc(t.title) + '</span>' +
      (t.due ? '<span class="ct-due' + (overdue ? ' late' : '') + '">' + esc(util.dueLabel(t.due)) + '</span>' : '') +
      '</div>';
  }

  /* ---------- 地点卡片：线稿小屋 + 柔光 ---------- */
  const HOUSE_SVG =
    '<svg viewBox="0 0 72 54" fill="none" aria-hidden="true">' +
    '  <path d="M4.5 26.5 36 5l31.5 21.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
    '  <path d="M12 26.5 36 10.2l24 16.3" fill="currentColor" opacity=".12"/>' +
    '  <path d="M14.5 25.5v22.5h43V25.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
    '  <path d="M30 48V34.5h12V48" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
    '  <circle cx="38.6" cy="41.6" r="1.05" fill="currentColor"/>' +
    '  <path d="M20.5 31.5h6M45.5 31.5h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
    '  <path d="M6 48h60" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" opacity=".22"/>' +
    '</svg>';

  const PLUS_SVG =
    '<svg viewBox="0 0 72 54" fill="none" aria-hidden="true">' +
    '  <circle cx="36" cy="27" r="17" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 4" opacity=".55"/>' +
    '  <path d="M36 18v18M27 27h18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
    '</svg>';

  const TINTS = ['tint-tomato', 'tint-leaf', 'tint-sun'];

  function placeCard(p, idx) {
    const s = p.s;
    return '<button class="place ' + TINTS[idx % 3] + '" data-space="' + s.id + '">' +
      '<span class="place-art">' + HOUSE_SVG + '</span>' +
      '<span class="place-name">' + esc(s.name) + '</span>' +
      '</button>';
  }

  /* ---------- 整月小历（首页显示当月全月，点某天进日历页） ---------- */
  function miniWeek() {
    const now = new Date();
    const base = new Date(now.getFullYear(), now.getMonth() + calOff, 1);
    const y = base.getFullYear(), m = base.getMonth();
    const marks = model.monthMarks(y, m);
    const today = util.todayISO();
    const dow = ['一', '二', '三', '四', '五', '六', '日'];

    /* 周一起始：算出本月第一格（可能是上月末尾）和总格数（整周对齐） */
    const first = new Date(y, m, 1);
    const lead = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells = Math.ceil((lead + daysInMonth) / 7) * 7;
    const days = [];
    for (let i = 0; i < cells; i++) days.push(new Date(y, m, 1 - lead + i));

    const head = '<div class="mcal-head">' +
      '<span class="mcal-navs"><button class="mcal-nav" data-mcal="-1" aria-label="上个月">‹</button>' +
      '<b>' + y + ' 年 ' + (m + 1) + ' 月</b>' +
      '<button class="mcal-nav" data-mcal="1" aria-label="下个月">›</button></span>' +
      '<a class="mcal-more" href="#/calendar">日历页 ›</a></div>' +
      '<div class="mcal-dow">' + dow.map((d) => '<i>' + d + '</i>').join('') + '</div>';

    const body = '<div class="mcal-grid">' + days.map((d) => {
      const iso = util.fmtISO(d);
      const mk = marks[iso] || null;
      const cls = ['mcal-day'];
      if (d.getMonth() !== m) cls.push('out');
      if (iso === today) cls.push('today');
      if (mk && mk.annivs) cls.push('mark');
      return '<button class="' + cls.join(' ') + '" data-day="' + iso + '">' +
        '<span class="d">' + d.getDate() + '</span>' +
        (mk && (mk.todos || mk.events) ? '<i class="dot"></i>' : '') +
        '</button>';
    }).join('') + '</div>';

    return '<div class="mcal month" id="mmonth">' + head + body + '</div>';
  }

  /* ---------- 倒数日 ---------- */
  function countdownCard() {
    const list = model.countdowns(2);
    const elapsed = model.elapsedDay();
    return '<div class="cd-head"><b>倒数日</b><a href="#/calendar">全部</a></div>' +
      (list.length ? '<div class="cd-list">' + list.map((a) =>
        '<a class="cd-row" href="#/calendar" data-anniv="' + a.id + '">' +
        '<span class="cd-badge' + (a.days <= 7 ? ' soon' : '') + '"><b>' + a.days + '</b><i>天后</i></span>' +
        '<span class="cd-tx"><b>' + esc(a.title) + '</b><small>' + esc(util.fmtCN(a.nextDate)) + (a.age ? ' · 第 ' + a.age + ' 年' : '') + '</small></span>' +
        '</a>').join('') + '</div>'
        : '<div class="cd-empty">还没有倒数日<br><button class="btn soft" data-add-anniv="1">加一个</button></div>') +
      (elapsed ?
        '<div class="cd-elapsed"><span>已经</span><b>' + elapsed.days + '</b><span>天</span>' +
        '<small>' + esc(elapsed.title) + ' · ' + esc(util.fmtCN(elapsed.date)) + '</small></div>' : '');
  }

  /* ---------- 页面 ---------- */
  MTW.views.home = function (root, args, ctx) {
    const s = store.settings();
    const nickname = s.name && s.name !== '我' ? s.name : '';
    const hello = nickname ? greet() + '，' + nickname : greet();
    const slogan = (s.slogan || '').trim() || DEFAULT_SLOGAN;
    const t = model.homeTodos();
    const places = model.places();
    /* 待办在首页只做预览：急的在前、重的在后，最多露 3 条，其余去计划页 */
    const todoPreview = t.urgent.concat(t.heavy).slice(0, 3);

    const html =
      '<div class="home">' +

      '  <div class="hero">' +
      '    <button class="hero-search" id="heroSearch" aria-label="搜索物品">' +
      util.icon('search') + '<span>找找你的东西……</span><kbd>⌘K</kbd>' +
      '    </button>' +
      '  </div>' +

      '  <div class="slogan-line">' +
      '    <span class="greet">' + esc(hello) + '</span>' +
      '    <span class="dash">—</span>' +
      '    <button class="slogan" id="sloganBtn" title="点一下，换成你自己的那句话">' + esc(slogan) + '</button>' +
      '  </div>' +

      /* 地点是首页第一视觉重点：紧跟问候语，不带任何统计数字 */
      '  <div class="places-meta">我的地点 · 点一张卡片，进去看它的平面图</div>' +

      '  <div class="place-row">' +
      places.map(placeCard).join('') +
      '    <button class="place place-add" data-addspace="1">' +
      '      <span class="place-art">' + PLUS_SVG + '</span>' +
      '      <span class="place-name">添加一个地点</span>' +
      '      <span class="place-meta">家 · 公司 · 宿舍 · 工作室</span></button>' +
      '  </div>' +

      '  <section class="todo-card glass">' +
      '    <header class="todo-head">' +
      '      <span class="th-icon">' + util.icon('bell') + '</span>' +
      '      <h2>' + (t.total ? '今天有 <b>' + t.total + '</b> 件待办' : '今天没有待办，慢慢来') + '</h2>' +
      '      <a class="th-more" href="#/plans">全部 ' + util.icon('chev') + '</a>' +
      '    </header>' +
      (t.total
        ? '<div class="chip-wrap">' + todoPreview.map(taskChip).join('') + '</div>' +
          (t.total > todoPreview.length
            ? '<div class="todo-more">共 ' + t.total + ' 件 · 还有 ' + (t.total - todoPreview.length) + ' 件在计划页里</div>' : '')
        : '<div class="todo-empty">想记一件？点右下角的 ＋，或者按 N。</div>') +
      '  </section>' +

      '  <div class="home-bottom">' +
      '    <section class="cal-card glass">' + miniWeek() + '</section>' +
      '    <section class="cd-card glass">' + countdownCard() + '</section>' +
      '  </div>' +

      '  <section class="recent">' +
      '    <div class="recent-head"><b>最近收好的东西</b><a href="#/items">全部 ' + util.icon('chev') + '</a></div>' +
      (function () {
        const list = model.items().slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 6);
        if (!list.length) return '<div class="recent-empty">还没有物品，先记一件手边的东西吧</div>';
        return '<div class="recent-strip">' + list.map((it) =>
          '<button class="mini-item" data-item="' + it.id + '">' +
          '<span class="mi-ph">' + ui.thumb(it) + '</span>' +
          '<span class="mi-nm">' + esc(it.name) + '</span>' +
          '<span class="mi-lo">' + esc(model.spacePath(it.spaceId).slice(-1).map((x) => x.name)[0] || '未归位') + '</span>' +
          '</button>').join('') + '</div>';
      })() +
      '  </section>' +

      '</div>';

    root.innerHTML = html;

    /* ---------- 交互 ---------- */
    root.addEventListener('click', async (e) => {
      if (e.target.closest('#heroSearch')) { MTW.openSearch && MTW.openSearch(''); return; }

      const mn = e.target.closest('[data-mcal]');
      if (mn) {
        calOff += +mn.dataset.mcal;
        const cc = root.querySelector('.cal-card');
        if (cc) cc.innerHTML = miniWeek();
        return;
      }

      const day = e.target.closest('[data-day]');
      if (day) { if (Date.now() - swipeAt < 350) return; location.hash = '#/calendar'; return; }

      const chk = e.target.closest('[data-check]');
      if (chk) {
        e.stopPropagation();
        await model.toggleTodo(chk.dataset.check, true);
        ui.toast('完成一件 ✓', { duration: 1600 });
        MTW.render();
        return;
      }
      const todo = e.target.closest('[data-todo]');
      if (todo) return ui.todoForm({ todo: store.one('todos', todo.dataset.todo), onDone: () => MTW.render() });

      const house = e.target.closest('[data-space]');
      if (house) return (location.hash = '#/space/' + house.dataset.space);
      if (e.target.closest('[data-addspace]')) return MTW.actions.addSpace(null);
      if (e.target.closest('[data-add-anniv]')) return ui.annivForm({ onDone: () => MTW.render() });

      const it = e.target.closest('[data-item]');
      if (it) return ui.itemDetail(it.dataset.item);
      const an = e.target.closest('[data-anniv]');
      if (an) { location.hash = '#/calendar'; return; }

      if (e.target.closest('#sloganBtn')) editSlogan(e.target.closest('#sloganBtn'));
    }, { signal: ctx.signal });

    /* 首页月历左右滑翻月（手册里写了这个手势，v53 补上实现） */
    let swipeX = null;
    root.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.cal-card')) swipeX = e.clientX;
    }, { signal: ctx.signal });
    root.addEventListener('pointerup', (e) => {
      if (swipeX == null) return;
      const dx = e.clientX - swipeX; swipeX = null;
      if (Math.abs(dx) < 48) return;
      swipeAt = Date.now();
      calOff += dx < 0 ? 1 : -1;
      const cc = root.querySelector('.cal-card');
      if (cc) cc.innerHTML = miniWeek();
    }, { signal: ctx.signal });

    /* 右键 / 长按 快速处理最近的物品 */
    ui.bindQuickDelete(root, function (el) {
      const card = el.closest && el.closest('.mini-item[data-item]');
      if (!card) return null;
      const item = model.item(card.dataset.item);
      return item ? { kind: 'item', id: item.id, name: item.name } : null;
    }, (hit, how) => {
      if (how === 'context') ui.deleteItem(hit.id);
      else ui.confirm('删除「' + hit.name + '」？', '删除后 8 秒内可以撤销。', () => ui.deleteItem(hit.id), '删除');
    }, ctx.signal);

    function editSlogan(btn) {
      const box = document.createElement('div');
      box.className = 'slogan-edit';
      box.innerHTML = '<input id="sgInput" maxlength="40" placeholder="写一句给自己的话">' +
        '<button class="btn primary" id="sgSave">保存</button>' +
        '<button class="btn ghost" id="sgCancel">取消</button>';
      const parent = btn.parentNode;
      parent.replaceChild(box, btn);
      const input = box.querySelector('#sgInput');
      input.value = (store.settings().slogan || DEFAULT_SLOGAN);
      input.focus(); input.select();

      const finish = (save) => {
        if (save) {
          const v = input.value.trim() || DEFAULT_SLOGAN;
          store.setSettings({ slogan: v });
        }
        MTW.render();
      };
      box.querySelector('#sgSave').onclick = () => finish(true);
      box.querySelector('#sgCancel').onclick = () => finish(false);
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
        if (ev.key === 'Escape') finish(false);
      });
    }
  };
})();
