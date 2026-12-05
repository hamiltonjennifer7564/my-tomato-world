/* ============================================================
   views/calendar.js · 日历 / 纪念日
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, model, ui } = MTW;
  const esc = util.esc;
  MTW.views = MTW.views || {};
  const now = new Date();
  let vy = now.getFullYear(), vm = now.getMonth();
  let sel = util.todayISO();

  const TYPE_ICON = { birthday: '🎂', love: '💗', festival: '🎉', memory: '📌' };

  function annivOnDate(a, dateISO) {
    const d = util.parseISO(dateISO);
    const src = util.parseISO(a.date);
    if (!d || !src) return false;
    if (a.yearly) return d.getMonth() === src.getMonth() && d.getDate() === src.getDate();
    return util.fmtISO(src) === dateISO;
  }

  function dayEvents(dateISO) {
    const todos = model.todos().filter((t) => t.due === dateISO);
    const annivs = model.annivs().filter((a) => annivOnDate(a, dateISO));
    return { todos, annivs };
  }

  function monthGrid() {
    const cells = util.monthMatrix(vy, vm);
    const dow = ['一', '二', '三', '四', '五', '六', '日'];
    let html = dow.map((d) => '<div class="cal-dow">' + d + '</div>').join('');
    cells.forEach((d) => {
      const iso = util.fmtISO(d);
      const ev = dayEvents(iso);
      const out = d.getMonth() !== vm;
      const isToday = iso === util.todayISO();
      const list = [];
      ev.annivs.slice(0, 2).forEach((a) => list.push('<span class="ev">' + TYPE_ICON[a.type] + ' ' + esc(a.title) + '</span>'));
      ev.todos.slice(0, 2).forEach((t) => list.push('<span class="ev todo">' + (t.done ? '✓ ' : '') + esc(t.title) + '</span>'));
      const rest = Math.max(0, ev.annivs.length + ev.todos.length - list.length);
      const total = ev.annivs.length + ev.todos.length;
      const dots = total
        ? '<span class="dots">' +
          Array.from({ length: Math.min(3, total) }, (_, i) => '<i class="' + (i < ev.annivs.length ? 'a' : 't') + '"></i>').join('') +
          '</span>'
        : '';
      html += '<div class="cal-cell' + (out ? ' out' : '') + (isToday ? ' today' : '') + (iso === sel ? ' sel' : '') + '" data-day="' + iso + '">' +
        '<span class="d">' + d.getDate() + '</span>' + dots + list.join('') +
        (rest ? '<span class="more">+' + rest + '</span>' : '') + '</div>';
    });
    return html;
  }

  function dayPanel() {
    const { todos, annivs } = dayEvents(sel);
    const total = todos.length + annivs.length;
    return '<div class="daylist card" id="dayPanel">' +
      '<h3>' + util.fmtCN(sel, true) + ' · ' + util.weekCN(sel) + '<span class="muted tiny">' + (total ? total + ' 项' : '') + '</span></h3>' +
      (annivs.map((a) =>
        '<div class="ev-row" data-anniv="' + a.id + '">' +
        '<div class="ev-ic">' + (TYPE_ICON[a.type] || '📌') + '</div>' +
        '<div style="flex:1"><b>' + esc(a.title) + '</b><small>' + (a.person ? esc(a.person) + ' · ' : '') + (a.yearly ? '每年' : util.fmtCN(a.date, true)) + '</small></div>' +
        '</div>').join('')) +
      (todos.map((t) =>
        '<div class="ev-row" data-todo="' + t.id + '">' +
        '<div class="ev-ic" style="background:var(--sky-soft)">✅</div>' +
        '<div style="flex:1"><b style="' + (t.done ? 'text-decoration:line-through;color:var(--ink-3)' : '') + '">' + esc(t.title) + '</b>' +
        '<small>' + (t.done ? '已完成' : '待办 · ' + (t.priority === 1 ? '重要' : '一般')) + '</small></div>' +
        '</div>').join('')) +
      (total ? '' : '<div class="tiny muted" style="padding:10px 0">这一天还没有安排</div>') +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' +
      '<button class="btn ghost" data-add-todo="' + sel + '">＋ 待办</button>' +
      '<button class="btn ghost" data-add-anniv="1">＋ 纪念日</button></div>' +
      '</div>';
  }

  MTW.views.calendar = function (root, args, ctx) {
    const upcoming = model.annivs().map((a) => Object.assign({}, a, model.nextAnniv(a))).sort((a, b) => a.days - b.days);
    root.innerHTML =
      '<div class="cal-layout">' +
      '<div>' +
      '<div class="card cal-card">' +
      '<div class="cal-head"><h2>' + vy + ' 年 ' + (vm + 1) + ' 月</h2>' +
      '<div class="sp">' +
      '<button class="iconbtn small" data-nav="-1">‹</button>' +
      '<button class="btn plain" data-today="1">今天</button>' +
      '<button class="iconbtn small" data-nav="1">›</button>' +
      '</div></div>' +
      '<div class="cal-grid">' + monthGrid() + '</div>' +
      '<div class="tiny muted" style="margin-top:12px">🎂 纪念日　✅ 待办　点日期看当天安排</div>' +
      '</div>' +
      '</div>' +
      '<div>' +
      dayPanel() +
      '<div class="section-head" style="margin-top:20px"><h2>重要的日子</h2>' +
      '<button class="right" data-add-anniv="1">＋ 添加</button></div>' +
      '<div class="card" style="padding:6px 16px">' +
      (upcoming.length ? upcoming.map((a) =>
        '<div class="row" style="border-bottom:1px dashed var(--line)" data-anniv="' + a.id + '">' +
        '<div class="ev-ic">' + (TYPE_ICON[a.type] || '📌') + '</div>' +
        '<div class="tx"><b>' + esc(a.title) + '</b><small>' + util.fmtCN(a.date) + (a.yearly ? ' · 每年' : '') + (a.person ? ' · ' + esc(a.person) : '') + '</small></div>' +
        '<div style="text-align:right"><b style="color:var(--tomato-deep);font-size:15px">' + a.days + '</b><div class="tiny muted">天后</div></div>' +
        '</div>').join('') : '<div class="tiny muted" style="padding:16px 0">还没有纪念日</div>') +
      '</div>' +
      '</div></div>';

    root.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-nav]');
      if (nav) {
        vm += Number(nav.dataset.nav);
        if (vm < 0) { vm = 11; vy--; } if (vm > 11) { vm = 0; vy++; }
        MTW.render(); return;
      }
      if (e.target.closest('[data-today]')) { const d = new Date(); vy = d.getFullYear(); vm = d.getMonth(); sel = util.todayISO(); MTW.render(); return; }
      const day = e.target.closest('[data-day]');
      if (day) { sel = day.dataset.day; MTW._scrollTo = '#dayPanel'; MTW.render(); return; }
      if (e.target.closest('[data-add-anniv]')) return ui.annivForm({ date: sel, onDone: () => MTW.render() });
      const at = e.target.closest('[data-add-todo]');
      if (at) return ui.todoForm({ todo: { due: at.dataset.addTodo }, onDone: () => MTW.render() });
      const an = e.target.closest('[data-anniv]');
      if (an) {
        const a = model.annivs().find((x) => x.id === an.dataset.anniv);
        if (a) return editAnniv(a);
      }
      const td = e.target.closest('[data-todo]');
      if (td) {
        const t = MTW.store.one('todos', td.dataset.todo);
        if (t) return ui.todoForm({ todo: t, onDone: () => MTW.render() });
      }
    }, { signal: ctx.signal });
  };

  function editAnniv(a) {
    ui.drawer({
      title: '纪念日',
      body: '<div style="text-align:center;padding:10px 0 16px"><div style="font-size:52px">' + (TYPE_ICON[a.type] || '📌') + '</div>' +
        '<h2 style="font-size:19px;margin-top:8px">' + esc(a.title) + '</h2>' +
        '<div class="tiny muted" style="margin-top:4px">' + util.fmtCN(a.date, true) + (a.yearly ? ' · 每年重复' : '') + '</div>' +
        '<div class="pill tomato" style="margin-top:10px">还有 ' + model.nextAnniv(a).days + ' 天</div></div>' +
        (a.person ? '<div class="kv-row"><span>相关的人</span><b>' + esc(a.person) + '</b></div>' : '') +
        (a.notes ? '<div class="kv-row"><span>备注</span><b>' + esc(a.notes) + '</b></div>' : '') +
        '<div class="kv-row"><span>提前提醒</span><b>' + (a.remindDays || 3) + ' 天</b></div>',
      actions: [
        { label: '删除', kind: 'danger', onClick: (close) => { close(); ui.confirm('删除这个纪念日？', '', async () => { await MTW.store.remove('annivs', a.id); MTW.render(); }); } },
        { label: '编辑', kind: 'primary', grow: true, onClick: (close) => { close(); ui.annivForm({ anniv: a, onDone: () => MTW.render() }); } },
      ],
    });
  }
})();
