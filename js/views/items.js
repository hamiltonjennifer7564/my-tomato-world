/* ============================================================
   views/items.js · 物品管理：搜索、筛选、场景集合
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, model, ui } = MTW;
  const esc = util.esc;
  MTW.views = MTW.views || {};
  const state = { q: '', cat: '', scene: '', freq: '' };

  function card(it, focus) {
    return '<div class="item-card' + (focus === it.id ? ' hl' : '') + '" data-item="' + it.id + '">' +
      '<div class="ph">' + ui.thumb(it) + '</div>' +
      '<div class="bd"><b>' + esc(it.name) + '</b><small>' + esc(model.pathText(it.spaceId)) + '</small></div>' +
      (it.qty > 1 ? '<span class="qty">×' + it.qty + '</span>' : '') +
      (it.freq === 'high' ? '<span class="star">⭐</span>' : '') +
      '</div>';
  }

  function gridHTML(focus) {
    const list = model.searchItems(state.q, { catId: state.cat, scene: state.scene, freq: state.freq });
    if (!list.length) {
      return '<div class="empty" style="grid-column:1/-1"><div class="big">🔍</div>' +
        (state.q ? '没找到「' + esc(state.q) + '」，换个词试试？' : '这个筛选下还没有物品') +
        '<br><button class="btn soft" style="margin-top:12px" data-add-item="1">记一件物品</button></div>';
    }
    return list.map((it) => card(it, focus)).join('');
  }

  MTW.views.items = function (root, args, ctx) {
    if (ctx.query.q != null) state.q = ctx.query.q;
    const cats = model.catTop();
    const scenes = model.scenes();
    const focus = ctx.query.focus || '';

    root.innerHTML =
      '<div class="toolbar">' +
      '<label class="field-search">' + util.icon('search') +
      '<input id="itemQ" placeholder="搜物品名称、位置、场景…" value="' + esc(state.q) + '"></label>' +
      '<select class="mini" id="itemFreq">' +
      '<option value="">全部频率</option>' +
      '<option value="high"' + (state.freq === 'high' ? ' selected' : '') + '>常用</option>' +
      '<option value="normal"' + (state.freq === 'normal' ? ' selected' : '') + '>一般</option>' +
      '<option value="low"' + (state.freq === 'low' ? ' selected' : '') + '>少用</option>' +
      '</select>' +
      '<button class="btn primary" style="margin-left:auto" data-add-item="1">' + util.icon('plus') + '记一件物品</button>' +
      '</div>' +

      '<div class="filterbar">' +
      '<button class="chip soft' + (!state.cat ? ' on' : '') + '" data-cat="">全部分类</button>' +
      cats.map((c) => '<button class="chip soft' + (state.cat === c.id ? ' on' : '') + '" data-cat="' + c.id + '">' + esc(c.name) + '</button>').join('') +
      '</div>' +

      '<div class="filterbar">' +
      '<span class="tiny muted" style="align-self:center;margin-right:2px">场景</span>' +
      '<button class="chip' + (!state.scene ? ' on' : '') + '" data-scene="">不限</button>' +
      scenes.map((s) => '<button class="chip' + (state.scene === s.name ? ' on' : '') + '" data-scene="' + esc(s.name) + '">' + esc(s.name) + ' <span class="muted">' + s.count + '</span></button>').join('') +
      '</div>' +

      '<div class="section-head" style="margin-top:6px"><h2>共 <span id="itemCount">0</span> 件</h2>' +
      '<span class="sub">同一件物品只记一个真实位置，但可以出现在多个场景里</span></div>' +
      '<div class="items-grid" id="itemsGrid"></div>';

    const grid = root.querySelector('#itemsGrid');
    const count = root.querySelector('#itemCount');
    const refresh = () => {
      grid.innerHTML = gridHTML(focus);
      count.textContent = model.searchItems(state.q, { catId: state.cat, scene: state.scene, freq: state.freq }).length;
    };
    refresh();

    const q = root.querySelector('#itemQ');
    q.addEventListener('input', util.debounce(() => { state.q = q.value.trim(); refresh(); }, 180));
    root.querySelector('#itemFreq').addEventListener('change', (e) => { state.freq = e.target.value; refresh(); });

    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-cat]');
      if (c) {
        state.cat = c.dataset.cat;
        root.querySelectorAll('[data-cat]').forEach((n) => n.classList.toggle('on', n === c));
        refresh(); return;
      }
      const s = e.target.closest('[data-scene]');
      if (s) {
        state.scene = s.dataset.scene;
        root.querySelectorAll('[data-scene]').forEach((n) => n.classList.toggle('on', n === s));
        refresh(); return;
      }
      if (e.target.closest('[data-add-item]')) return ui.itemForm({ onDone: () => MTW.render() });
      const it = e.target.closest('[data-item]');
      if (it) return ui.itemDetail(it.dataset.item);
    }, { signal: ctx.signal });

    // 右键直接删 / 长按给选项
    ui.bindQuickDelete(root, (el) => {
      const c = el.closest && el.closest('.item-card[data-item]');
      if (!c) return null;
      const it = model.item(c.dataset.item);
      return it ? { kind: 'item', id: it.id, name: it.name } : null;
    }, (hit, how) => {
      if (how === 'context') ui.deleteItemNow(hit.id);
      else ui.confirmDelete(hit, () => ui.deleteItemNow(hit.id));
    }, ctx.signal);
  };
})();
