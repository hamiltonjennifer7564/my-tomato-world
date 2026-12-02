/* ============================================================
   views/plans.js · 待办 + 长期计划
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, model, ui, store } = MTW;
  const esc = util.esc;
  MTW.views = MTW.views || {};
  let tab = 'todo';
  let showDone = false;

  function todoRow(t) {
    const today = util.todayISO();
    const diff = t.due ? util.diffDays(today, t.due) : null;
    const cls = diff == null ? '' : diff < 0 ? ' over' : diff === 0 ? ' today' : '';
    return '<div class="todo' + (t.done ? ' done' : '') + '" data-p="' + (t.priority || 2) + '" data-todo="' + t.id + '">' +
      '<span class="pr-1"></span>' +
      '<button class="check' + (t.done ? ' on' : '') + '" data-check="' + t.id + '">' + util.icon('check') + '</button>' +
      '<div class="tt"><b>' + esc(t.title) + '</b>' +
      (t.notes ? '<small>' + esc(t.notes) + '</small>' : (t.postponed ? '<small>已延期 ' + t.postponed + ' 次，没关系</small>' : '')) +
      '</div>' +
      (t.due ? '<span class="due' + cls + '">' + esc(util.dueLabel(t.due)) + '</span>' : '') +
      '<div class="acts">' +
      (t.done ? '' : '<button class="iconbtn small" data-postpone="' + t.id + '" title="明天再说">＋1</button>') +
      '<button class="iconbtn small" data-edit="' + t.id + '" title="编辑">' + util.icon('edit') + '</button>' +
      '<button class="iconbtn small" data-del="' + t.id + '" title="删除">' + util.icon('trash') + '</button>' +
      '</div></div>';
  }

  function planCard(p) {
    const pct = model.planProgress(p);
    const ms = (p.milestones || []).map((m) =>
      '<div class="ms' + (m.done ? ' done' : '') + '" data-pms="' + p.id + '|milestones|' + m.id + '">' +
      '<span class="dot2"></span>' + esc(m.title) + '</div>').join('');
    const tk = (p.tasks || []).map((m) =>
      '<div class="ms' + (m.done ? ' done' : '') + '" data-pms="' + p.id + '|tasks|' + m.id + '">' +
      '<span class="dot2"></span>' + esc(m.title) + '</div>').join('');
    return '<div class="plan-card">' +
      '<div class="pc-head"><div><h3>' + esc(p.title) + '</h3>' +
      '<div class="pc-sub">' + esc(p.area || '') + ' · ' + util.fmtCN(p.start) + ' → ' + util.fmtCN(p.end) + (p.desc ? ' · ' + esc(p.desc) : '') + '</div></div>' +
      '<div class="pc-pct">' + pct + '%</div></div>' +
      '<div class="pc-bar">' + ui.progressBar(pct) + '</div>' +
      ms + tk +
      '<div class="plan-foot"><button class="btn ghost" data-pedit="' + p.id + '">' + util.icon('edit') + '编辑</button>' +
      '<button class="btn plain" data-pdel="' + p.id + '">删除</button></div>' +
      '</div>';
  }

  MTW.views.plans = function (root, args, ctx) {
    const b = model.todoBuckets();
    const plans = model.plans();

    const groups = [
      ['已经过期', b.overdue],
      ['今天', b.dueToday],
      ['本周', b.week],
      ['以后', b.later],
      ['没有日期的', b.someday],
    ].filter(([, arr]) => arr.length);

    const html =
      '<div class="tabs"><button class="' + (tab === 'todo' ? 'on' : '') + '" data-tab="todo">日常待办 <span class="muted">' + b.open.length + '</span></button>' +
      '<button class="' + (tab === 'plan' ? 'on' : '') + '" data-tab="plan">长期计划 <span class="muted">' + plans.length + '</span></button></div>' +

      (tab === 'todo' ?
        '<div class="addline">' + util.icon('plus') +
        '<input id="quickTodo" placeholder="想到什么就先记下来，回车保存（不用填别的）">' +
        '<span class="hint">默认今天</span></div>' +
        (groups.length ? groups.map(([name, arr]) =>
          '<div class="todo-group"><h3>' + name + ' · ' + arr.length + '</h3>' + arr.map(todoRow).join('') + '</div>').join('')
          : '<div class="empty"><div class="big">🌿</div>所有事都做完了，<b>去休息一下</b>吧</div>') +
        (b.done.length ?
          '<div class="todo-group"><h3 style="cursor:pointer" id="toggleDone">已完成 · ' + b.done.length + ' ' + (showDone ? '▾' : '▸') + '</h3>' +
          (showDone ? b.done.slice().reverse().slice(0, 20).map(todoRow).join('') : '') + '</div>' : '')
        :
        '<div class="section-head" style="margin-top:0"><h2>正在推进的事</h2><span class="sub">不用每天做，但别断了线</span>' +
        '<button class="right" id="newPlan">＋ 新建计划</button></div>' +
        (plans.length ? plans.map(planCard).join('') : '<div class="empty"><div class="big">🌱</div>还没有长期计划，<b>把想坚持的事写下来</b><br><button class="btn soft" style="margin-top:12px" id="newPlan2">新建计划</button></div>')
      );

    root.innerHTML = html;

    root.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; MTW.render(); return; }
      if (e.target.closest('#newPlan') || e.target.closest('#newPlan2')) return ui.planForm({ onDone: () => MTW.render() });
      if (e.target.closest('#toggleDone')) { showDone = !showDone; MTW.render(); return; }

      const chk = e.target.closest('[data-check]');
      if (chk) {
        const id = chk.dataset.check;
        const todo = store.one('todos', id);
        await model.toggleTodo(id, !todo.done);
        ui.toast(todo.done ? '改回未完成' : '完成一件 ✓ 很棒');
        MTW.render();
        return;
      }
      const post = e.target.closest('[data-postpone]');
      if (post) { await model.postponeTodo(post.dataset.postpone, 1); ui.toast('顺延到明天，不焦虑'); MTW.render(); return; }
      const ed = e.target.closest('[data-edit]');
      if (ed) return ui.todoForm({ todo: store.one('todos', ed.dataset.edit), onDone: () => MTW.render() });
      const del = e.target.closest('[data-del]');
      if (del) {
        const todo = store.one('todos', del.dataset.del);
        await store.remove('todos', del.dataset.del);
        ui.toast('已删除', { action: '撤销', onAction: async () => { await store.upsert('todos', todo); MTW.render(); } });
        MTW.render();
        return;
      }
      const pms = e.target.closest('[data-pms]');
      if (pms) {
        const [pid, kind, iid] = pms.dataset.pms.split('|');
        await model.togglePlanItem(pid, kind, iid);
        MTW.render();
        return;
      }
      const pe = e.target.closest('[data-pedit]');
      if (pe) return ui.planForm({ plan: model.plan(pe.dataset.pedit), onDone: () => MTW.render() });
      const pd = e.target.closest('[data-pdel]');
      if (pd) {
        const p = model.plan(pd.dataset.pdel);
        ui.confirm('删除这个计划？', '「' + p.title + '」的里程碑也会一起删除，可以撤销。', async () => {
          await store.remove('plans', p.id);
          ui.toast('已删除', { action: '撤销', onAction: async () => { await store.upsert('plans', p); MTW.render(); } });
          MTW.render();
        });
      }
    }, { signal: ctx.signal });

    const quick = root.querySelector('#quickTodo');
    if (quick) {
      quick.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter') return;
        const v = quick.value.trim(); if (!v) return;
        await model.saveTodo({ title: v, due: util.todayISO(), priority: 2, done: false, notes: '', postponed: 0 });
        quick.value = '';
        ui.toast('记下了，先不用管它');
        MTW.render();
      });
      quick.focus();
    }
  };
})();
