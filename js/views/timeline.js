/* ============================================================
   views/timeline.js · 人生时间轴
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, model, ui, store } = MTW;
  const esc = util.esc;
  MTW.views = MTW.views || {};
  let cat = '';

  MTW.views.timeline = function (root, args, ctx) {
    const all = model.events();
    const cats = util.uniq(all.map((e) => e.category || '其他'));
    const list = cat ? all.filter((e) => (e.category || '其他') === cat) : all;
    const years = {};
    list.forEach((e) => { const y = (e.date || '').slice(0, 4) || '未填日期'; (years[y] = years[y] || []).push(e); });
    const yearKeys = Object.keys(years).sort((a, b) => b.localeCompare(a));
    const span = all.length ? (Math.max(...all.map((e) => Number((e.date || '0').slice(0, 4)) || 0)) - Math.min(...all.map((e) => Number((e.date || '9999').slice(0, 4)) || 9999))) : 0;

    const body =
      '<div class="banner" style="background:linear-gradient(120deg,#F3F7EE,#FFF6EC);border-color:#E7EEDD;color:#5C6B4E">' +
      util.icon('time') +
      '<div><b>人生时间轴</b>　有些事情不是为了完成，而是为了记得。</div>' +
      '<div class="b-act"><button class="btn soft" data-add-event="1">＋ 记一段</button></div></div>' +

      '<div class="toolbar">' +
      '<div class="chips">' +
      '<button class="chip' + (!cat ? ' on' : '') + '" data-cat="">全部</button>' +
      cats.map((c) => '<button class="chip' + (cat === c ? ' on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('') +
      '</div>' +
      '<div class="tiny muted" style="margin-left:auto">' + all.length + ' 段记录' + (span ? ' · 跨越 ' + (span + 1) + ' 年' : '') + '</div>' +
      '</div>' +

      (list.length ?
        '<div class="tl">' + yearKeys.map((y) =>
          '<div class="tl-year">' + y + '</div>' +
          years[y].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((e) =>
            '<div class="tl-item" data-ev="' + e.id + '">' +
            '<div class="tm">' + util.fmtCN(e.date) + (e.category ? '<span class="pill">' + esc(e.category) + '</span>' : '') +
            (e.people ? '<span class="tiny muted">· ' + esc(e.people) + '</span>' : '') + '</div>' +
            '<h4>' + esc(e.title) + '</h4>' +
            (e.desc ? '<p>' + esc(e.desc) + '</p>' : '') +
            (e.photo ? '<div class="tl-img"><img src="' + e.photo + '"></div>' : '') +
            (e.feeling ? '<div class="tl-tags"><span class="pill berry">“' + esc(e.feeling) + '”</span></div>' : '') +
            '</div>').join('')
        ).join('') + '</div>'
        : '<div class="empty"><div class="big">🌱</div>还没有记录，从<b>最近发生的一件小事</b>开始吧<br><button class="btn soft" style="margin-top:12px" data-add-event="1">记一段人生</button></div>');

    root.innerHTML = body;

    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-cat]');
      if (c) { cat = c.dataset.cat; MTW.render(); return; }
      if (e.target.closest('[data-add-event]')) return ui.eventForm({ onDone: () => MTW.render() });
      const ev = e.target.closest('[data-ev]');
      if (ev) return detail(ev.dataset.ev);
    }, { signal: ctx.signal });
  };

  function detail(id) {
    const e = model.events().find((x) => x.id === id);
    if (!e) return;
    ui.drawer({
      title: '人生记录',
      body:
        (e.photo ? '<div style="border-radius:16px;overflow:hidden;margin-bottom:14px"><img src="' + e.photo + '" style="width:100%"></div>' : '') +
        '<div class="tiny muted">' + util.fmtCN(e.date, true) + (e.category ? ' · ' + esc(e.category) : '') + '</div>' +
        '<h2 style="font-size:20px;margin:6px 0 10px">' + esc(e.title) + '</h2>' +
        (e.desc ? '<p style="font-size:13.5px;color:var(--ink-2);white-space:pre-wrap;line-height:1.75">' + esc(e.desc) + '</p>' : '') +
        (e.people ? '<div class="kv-row"><span>相关的人</span><b>' + esc(e.people) + '</b></div>' : '') +
        (e.feeling ? '<div class="kv-row"><span>当时的心情</span><b>' + esc(e.feeling) + '</b></div>' : ''),
      actions: [
        {
          label: '删除', kind: 'danger', onClick: (close) => {
            close();
            ui.confirm('删除这段记录？', '记录会从时间轴上移除，可以撤销。', async () => {
              await store.remove('events', e.id);
              ui.toast('已删除', { action: '撤销', onAction: async () => { await store.upsert('events', e); MTW.render(); } });
              MTW.render();
            });
          }
        },
        { label: '编辑', kind: 'primary', grow: true, onClick: (close) => { close(); ui.eventForm({ event: e, onDone: () => MTW.render() }); } },
      ],
    });
  }
})();
