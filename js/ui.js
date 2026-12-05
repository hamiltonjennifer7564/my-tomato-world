/* ============================================================
   ui.js · 复用组件：物品表单、空间选择器、详情抽屉、各类表单
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, ui, model, store } = MTW;
  const esc = util.esc;

  const FREQ = [['high', '常用', '每天/经常拿'], ['normal', '一般', '偶尔用'], ['low', '少用', '换季/备用']];
  const freqLabel = (f) => (FREQ.find((x) => x[0] === (f || 'normal')) || FREQ[1])[1];

  /* 物品缩略图：抠图贴纸 / 照片 / emoji 三选一 */
  ui.thumb = function (it) {
    if (!it) return '';
    if (it.photo) return '<img class="' + (it.cutout ? 'cut' : '') + '" src="' + it.photo + '" alt="">';
    return it.emoji || util.emojiOf(it.name || '');
  };

  /* ---------------- 空间选择器 ---------------- */
  ui.pickSpace = function (opts = {}) {
    const current = opts.currentId || null;
    let selected = current;
    const body = document.createElement('div');
    function rows() {
      const out = [];
      const tierName = (s, depth) => {
        if (!depth) return '地点';
        if (s.type === 'room') return '房间';
        if (s.type === 'furniture') return '家具';
        if (s.type === 'container') return '收纳位';
        return '空间';
      };
      const walk = (parentId, depth) => {
        model.children(parentId).forEach((s) => {
          out.push(
            '<button type="button" class="treepick tier-' + Math.min(depth, 3) + (s.id === selected ? ' on' : '') + '" data-pick="' + s.id + '" style="padding-left:' + (10 + depth * 18) + 'px">' +
            '<span class="ic">' + esc(s.icon || '📦') + '</span>' +
            '<span class="nm">' + esc(s.name) + '</span>' +
            '<span class="tier-label">' + tierName(s, depth) + '</span>' +
            '</button>'
          );
          walk(s.id, depth + 1);
        });
      };
      walk(null, 0);
      return out.join('');
    }
    body.innerHTML =
      '<div class="modal-sub">选一个真实的存放位置，越具体越好。</div>' +
      '<div class="treepick-list" id="pickList">' + rows() + '</div>' +
      '<div class="addline" style="margin-top:12px"><input id="newSpaceName" placeholder="或新建一个位置，例如「床头柜」" /><button class="btn soft" id="newSpaceBtn">新建</button></div>';

    const m = ui.modal({
      title: opts.title || '选择存放位置',
      body: body.innerHTML,
      actions: [
        { label: '取消' },
        {
          label: '确定', kind: 'primary', onClick: (close) => {
            if (!selected) return ui.toast('先选一个位置吧');
            close(); opts.onPick && opts.onPick(selected);
          }
        },
      ],
      onMount: (root, close) => {
        root.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-pick]');
          if (b) {
            selected = b.dataset.pick;
            root.querySelectorAll('[data-pick]').forEach((n) => n.classList.toggle('on', n.dataset.pick === selected));
          }
          if (e.target.id === 'newSpaceBtn') {
            const name = root.querySelector('#newSpaceName').value.trim();
            if (!name) return;
            const parent = selected || null;
            const s = model.addSpace(parent, name, parent ? 'container' : 'home');
            selected = s.id;
            await store.save('spaces');
            root.querySelector('#pickList').innerHTML = rows();
            ui.toast('已新建「' + name + '」');
          }
        });
      },
    });
    return m;
  };

  /* ---------------- 物品表单 ---------------- */
  ui.itemForm = function (opts = {}) {
    const editing = opts.item || null;
    const route = MTW.router && MTW.router.current;
    const routeSpaceId = route && route.name === 'space' && route.args ? route.args[0] : '';
    const currentSpaceId = opts.currentSpaceId || opts.presetSpaceId || routeSpaceId || '';
    const state = {
      photo: editing ? editing.photo : '',
      catId: editing ? editing.catId : '',
      spaceId: editing ? editing.spaceId : (opts.presetSpaceId || routeSpaceId || ''),
      scenes: editing ? (editing.scenes || []).slice() : [],
      suggestion: null,
      locs: [],
    };

    const catOptions = () => {
      const out = ['<option value="">未分类</option>'];
      const walk = (pid, depth) => model.cats().filter((c) => c.parentId === pid).forEach((c) => {
        out.push('<option value="' + c.id + '"' + (c.id === state.catId ? ' selected' : '') + '>' + '　'.repeat(depth) + esc(c.name) + '</option>');
        walk(c.id, depth + 1);
      });
      walk(null, 0);
      return out.join('');
    };
    const catRows = () => {
      const out = [];
      const walk = (pid, depth, path) => model.cats().filter((c) => c.parentId === pid).forEach((c) => {
        const full = path.concat(c.name);
        out.push('<button type="button" class="cat-option depth-' + Math.min(depth, 3) + (c.id === state.catId ? ' selected' : '') + '" data-cat="' + c.id + '" title="' + esc(full.join(' › ')) + '"><span class="cat-mark">' + (c.id === state.catId ? '✓' : '') + '</span><span class="cat-row-name">' + esc(c.name) + '</span><small>' + esc(full.join(' › ')) + '</small></button>');
        walk(c.id, depth + 1, full);
      });
      walk(null, 0, []);
      return out.join('');
    };

    const body =
      '<div class="field full location-first"><label>第一步 · 选择存放位置 <span class="req">*</span></label>' +
      (currentSpaceId && model.space(currentSpaceId) ? '<div class="current-location"><span>当前位置</span><b>' + esc(model.pathText(currentSpaceId)) + '</b><button type="button" data-use-current="1">使用此位置</button></div>' : '') +
      '<button type="button" class="input location-select" id="f-space">' +
      (state.spaceId ? '<span class="location-path">' + esc(model.pathText(state.spaceId)) + '</span>' : '<span class="location-placeholder">先选择地点、房间或具体收纳位</span>') +
      '<span class="location-action">选择 ›</span></button><small class="location-help">按「地点 › 房间 › 家具 › 收纳位」逐层选择，位置会更好找。</small></div>' +
      '<div class="upload" id="phBtn">' +
      '<div class="up-ph" id="phPrev">' + (state.photo ? '<img src="' + state.photo + '">' : '📷') + '</div>' +
      '<div style="flex:1"><b>拍照 / 上传照片</b><small>不拍也能存，之后随时补</small></div>' +
      '<button type="button" class="btn ghost" id="phPick">选择</button>' +
      '</div>' +
      '<div class="form-grid" style="margin-top:14px">' +
      '<div class="field full"><label>物品名称 <span class="req">*</span></label>' +
      '<input class="input" id="f-name" placeholder="例如：65W 充电器" value="' + esc(editing ? editing.name : (opts.presetName || '')) + '"></div>' +
      '<div class="field full category-field"><label>分类 · 可先输入名称获取推荐，也可滚动列表手动选择</label>' +
      '<select class="cat-native" id="f-cat" aria-hidden="true" tabindex="-1">' + catOptions() + '</select>' +
      '<div class="cat-scroll" id="catScroll">' + catRows() + '</div>' +
      '<div id="catSmart" class="category-suggestions"></div>' +
      '<input class="input" id="f-catnew" placeholder="自定义分类（可选），例如：电子产品 › 配件"></div>' +
      '<div class="field"><label>数量</label><input class="input" id="f-qty" type="number" min="0" value="' + (editing ? editing.qty : 1) + '"></div>' +
      '<div class="field"><label>使用频率</label><select class="select" id="f-freq">' +
      FREQ.map((f) => '<option value="' + f[0] + '"' + ((editing ? editing.freq : 'normal') === f[0] ? ' selected' : '') + '>' + f[1] + '（' + f[2] + '）</option>').join('') +
      '</select></div>' +
      '<div class="field full"><label>常用场景（可多选，不影响唯一存放位置）</label>' +
      '<div class="chips" id="f-scenes">' +
      ['出门必带', '旅行用品', '学习用品', '运动装备'].map((s) => '<button type="button" class="chip' + (state.scenes.includes(s) ? ' on' : '') + '" data-scene="' + s + '">' + s + '</button>').join('') +
      '</div></div>' +
      '<div class="field full"><label>备注</label><textarea class="textarea" id="f-notes" placeholder="例如：白色，和银行卡放在一起">' + esc(editing ? editing.notes : '') + '</textarea></div>' +
      '</div><div id="suggestBox" class="location-suggestions"></div>';

    const m = ui.modal({
      cls: 'item-form-modal',
      title: editing ? '编辑物品' : '记一件物品',
      body,
      actions: [
        { label: '取消' },
        {
          label: editing ? '保存' : '存好', kind: 'primary', onClick: async (close, root) => {
            const name = root.querySelector('#f-name').value.trim();
            if (!name) { ui.toast('给它起个名字吧'); root.querySelector('#f-name').focus(); return; }
            const newCat = root.querySelector('#f-catnew').value.trim();
            let catId = root.querySelector('#f-cat').value;
            if (newCat) catId = model.ensureCatPath(newCat.split(/[›>/]/).map((s) => s.trim()).filter(Boolean));
            if (!state.spaceId) { ui.toast('还没选存放位置'); return; }
            const rec = {
              id: editing ? editing.id : undefined,
              name,
              photo: state.photo || '',
              catId: catId || '',
              spaceId: state.spaceId,
              qty: Number(root.querySelector('#f-qty').value || 1),
              unit: editing ? editing.unit : '个',
              freq: root.querySelector('#f-freq').value,
              scenes: state.scenes,
              notes: root.querySelector('#f-notes').value.trim(),
              createdAt: editing ? editing.createdAt : Date.now(),
              lastUsedAt: (editing && editing.lastUsedAt) || Date.now(),
            };
            const saved = await model.saveItem(rec);
            model.learnHabit(saved.catId, saved.spaceId);
            close();
            if (!editing) ui.toast('收好啦：' + saved.name);
            opts.onDone && opts.onDone(saved);
          }
        },
      ],
      onMount: (root, close) => {
        const nameEl = root.querySelector('#f-name');
        const box = root.querySelector('#suggestBox');
        const catSmart = root.querySelector('#catSmart');

        // 拍照
        root.querySelector('#phBtn').addEventListener('click', () => util.pickImage((data) => {
          state.photo = data;
          root.querySelector('#phPrev').innerHTML = '<img src="' + data + '">';
          ui.toast('照片已加上');
          if (!nameEl.value.trim()) {
            model.classifyImage(data).then((r) => {
              if (r && r.name) { nameEl.value = r.name; nameEl.dispatchEvent(new Event('input')); }
            });
          }
        }));

        // 分类智能建议
        const refresh = () => {
          const s = model.classify(nameEl.value);
          state.suggestion = s;
          const locs = model.suggestLocation({
            name: nameEl.value, catId: root.querySelector('#f-cat').value || (s ? '' : ''),
            freq: root.querySelector('#f-freq').value, scenes: state.scenes,
          });
          state.locs = locs;
          catSmart.innerHTML = s ? '<div class="suggest category-smart"><div class="sh">' + util.icon('spark') + '智能分类建议</div>' +
            '<p>「' + esc(nameEl.value.trim()) + '」可以归到 <b>' + esc(s.path.join(' › ')) + '</b>。</p>' +
            '<div class="opts"><button type="button" class="opt" data-use-cat="' + esc(s.path.join('|')) + '">采用推荐分类</button></div></div>' : '';
          let html = '';
          if (locs.length && nameEl.value.trim().length >= 2) {
            html += '<div class="suggest" style="margin-top:10px"><div class="sh">' + util.icon('pin') + '放哪儿更顺手</div>' +
              '<p>按使用频率、同类物品和你平时的习惯，推荐：</p><div class="opts">' +
              locs.map((l) => '<button type="button" class="opt" data-use-loc="' + l.spaceId + '" title="' + esc(l.reason) + '"><b>' + esc(l.path) + '</b></button>').join('') +
              '</div><p class="tiny" style="margin-top:6px;color:var(--ink-3)">' + esc(locs[0].reason) + '；只是建议，你说了算。</p></div>';
          }
          box.innerHTML = html;
        };
        nameEl.addEventListener('input', util.debounce(refresh, 260));
        root.querySelector('#f-freq').addEventListener('change', refresh);

        root.addEventListener('click', (e) => {
          const c = e.target.closest('[data-use-cat]');
          if (c) {
            const id = model.ensureCatPath(c.dataset.useCat.split('|'));
            setCategory(id);
            ui.toast('已采用建议分类');
            refresh();
          }
          const l = e.target.closest('[data-use-loc]');
          if (l) {
            state.spaceId = l.dataset.useLoc;
            const btn = root.querySelector('#f-space');
            btn.innerHTML = '<span class="location-path">' + esc(model.pathText(state.spaceId)) + '</span><span class="location-action">选择 ›</span>';
            btn.style.color = 'var(--ink)';
            ui.toast('位置已更新为建议位置');
          }
        });

        root.querySelector('#catScroll').addEventListener('click', (e) => {
          const row = e.target.closest('[data-cat]');
          if (row) setCategory(row.dataset.cat);
        });

        function setCategory(id) {
          root.querySelector('#f-cat').value = id;
          root.querySelectorAll('[data-cat]').forEach((row) => {
            const on = row.dataset.cat === id;
            row.classList.toggle('selected', on);
            row.querySelector('.cat-mark').textContent = on ? '✓' : '';
          });
        }

        root.querySelector('#f-space').addEventListener('click', () => {
          ui.pickSpace({
            currentId: state.spaceId,
            onPick: (id) => {
              state.spaceId = id;
              const btn = root.querySelector('#f-space');
              btn.innerHTML = '<span class="location-path">' + esc(model.pathText(id)) + '</span><span class="location-action">选择 ›</span>';
            },
          });
        });
        const useCurrent = root.querySelector('[data-use-current]');
        if (useCurrent) useCurrent.addEventListener('click', () => {
          state.spaceId = currentSpaceId;
          const btn = root.querySelector('#f-space');
          btn.innerHTML = '<span class="location-path">' + esc(model.pathText(currentSpaceId)) + '</span><span class="location-action">选择 ›</span>';
        });

        root.querySelectorAll('[data-scene]').forEach((b) => b.addEventListener('click', () => {
          const s = b.dataset.scene;
          if (state.scenes.includes(s)) state.scenes = state.scenes.filter((x) => x !== s);
          else state.scenes.push(s);
          b.classList.toggle('on');
          refresh();
        }));

        refresh();
      },
    });
    return m;
  };

  /* ---------------- 物品详情 ---------------- */
  /* 图层：同一空间、同一视图里的物品按 z 排序（z 没设过的按摆放顺序兜底，
     和空间画布的渲染口径一致）。调整时把整组 z 归一成 10/20/30… 写回，
     避免 0 被画布的「z || 序号」兜底逻辑当成未设置。 */
  function layerSiblings(it) {
    const arr = model.items().filter((x) => x.spaceId === it.spaceId && (x.view || 'front') === (it.view || 'front'));
    const eff = {};
    arr.forEach((x, i) => { eff[x.id] = x.z != null ? Number(x.z) : i + 1; });
    return arr.slice().sort((a, b) => eff[a.id] - eff[b.id]);
  }
  async function applyLayer(it, op) {
    const sorted = layerSiblings(it);
    const idx = sorted.findIndex((x) => x.id === it.id);
    if (idx < 0) return;
    const me = sorted.splice(idx, 1)[0];
    let to = idx;
    if (op === 'top') to = sorted.length;
    else if (op === 'bottom') to = 0;
    else if (op === 'up') to = Math.min(sorted.length, idx + 1);
    else if (op === 'down') to = Math.max(0, idx - 1);
    sorted.splice(to, 0, me);
    for (let i = 0; i < sorted.length; i++) {
      const nz = (i + 1) * 10;
      if (sorted[i].z !== nz) await store.upsert('items', Object.assign({}, sorted[i], { z: nz }));
    }
  }

  ui.itemDetail = function (id) {
    const it = model.item(id);
    if (!it) return;
    const path = model.pathText(it.spaceId);
    const cat = model.catPathText(it.catId);
    const sibs = layerSiblings(it);
    const myLayer = sibs.findIndex((x) => x.id === it.id) + 1;
    const body =
      '<div class="detail-photo' + (it.cutout ? ' cut' : '') + '">' + ui.thumb(it) + '</div>' +
      '<h2 style="font-size:19px;margin-bottom:4px">' + esc(it.name) + '</h2>' +
      '<div class="tiny muted" style="margin-bottom:14px">' + esc(cat) + ' · 数量 ' + (it.qty || 1) + (it.unit || '个') + '</div>' +
      '<div class="kv-row"><span>存放位置</span><b>' + esc(path) + '</b></div>' +
      '<div class="kv-row"><span>使用频率</span><b>' + freqLabel(it.freq) + '</b></div>' +
      (it.scenes && it.scenes.length ? '<div class="kv-row"><span>场景</span><b>' + it.scenes.map(esc).join('、') + '</b></div>' : '') +
      (it.notes ? '<div class="kv-row"><span>备注</span><b>' + esc(it.notes) + '</b></div>' : '') +
      '<div class="kv-row"><span>添加时间</span><b>' + util.fmtCN(util.fmtISO(new Date(it.createdAt || Date.now())), true) + '</b></div>' +
      (it.lastUsedAt ? '<div class="kv-row"><span>最近使用</span><b>' + util.fmtCN(util.fmtISO(new Date(it.lastUsedAt))) + '</b></div>' : '') +
      '<div class="kv-row"><span>图层</span><b>第 ' + myLayer + ' 层 / 共 ' + sibs.length + ' 层（越靠后越在上面）</b></div>' +
      '<div class="layer-acts">' +
      '<button type="button" class="btn soft sm" id="l-top">置于顶层</button>' +
      '<button type="button" class="btn soft sm" id="l-up">上移一层</button>' +
      '<button type="button" class="btn soft sm" id="l-down">下移一层</button>' +
      '<button type="button" class="btn soft sm" id="l-bottom">置于底层</button>' +
      '</div>' +
      '<div class="suggest" style="margin-top:16px"><div class="sh">' + util.icon('pin') + '找它的路径</div>' +
      '<p>' + esc(path) + '</p><div class="opts"><button class="opt" id="i-go">带我去这个位置</button>' +
      '<button class="opt" id="i-used">标记「用过」</button></div></div>';

    ui.drawer({
      title: '物品详情',
      body,
      actions: [
        { label: '删除', kind: 'danger', onClick: (close) => { close(); ui.deleteItem(id); } },
        { label: '移动', kind: 'ghost', onClick: () => ui.pickSpace({ currentId: it.spaceId, onPick: async (sid) => { await model.moveItem(id, sid); ui.toast('已移动到 ' + model.pathText(sid)); ui.itemDetail(id); } }) },
        { label: '编辑', kind: 'primary', grow: true, onClick: (close) => { close(); ui.itemForm({ item: it, onDone: () => ui.itemDetail(id) }); } },
      ],
      onMount: (root, close) => {
        root.querySelector('#i-go').onclick = () => { close(); MTW.router.go('#/space/' + it.spaceId + '?focus=' + it.id); };
        root.querySelector('#i-used').onclick = async () => { await model.touchItem(id); ui.toast('已记录一次使用，之后建议会更准'); close(); };
        const layerBtn = (sel, op, msg) => {
          const b = root.querySelector(sel);
          if (!b) return;
          b.onclick = async () => {
            await applyLayer(model.item(id) || it, op);
            ui.toast(msg);
            close();
            if (MTW.render) MTW.render();
            ui.itemDetail(id);
          };
        };
        layerBtn('#l-top', 'top', '已置于顶层');
        layerBtn('#l-up', 'up', '已上移一层');
        layerBtn('#l-down', 'down', '已下移一层');
        layerBtn('#l-bottom', 'bottom', '已置于底层');
      },
    });
  };

  ui.deleteItem = function (id) {
    const it = model.item(id);
    if (!it) return;
    ui.confirm('删除这件物品？', '「' + it.name + '」会从你的收纳里移除，8 秒内可以撤销。', () => ui.deleteItemNow(id), '删除');
  };

  /* 直接删除（右键 / 长按确认后用），带 8 秒撤销 */
  ui.deleteItemNow = async function (id) {
    const it = model.deleteItem(id);
    if (!it) return;
    if (MTW.render) MTW.render();
    ui.toast('已删除「' + it.name + '」', {
      action: '撤销', duration: 8000,
      onAction: async () => { await store.upsert('items', it); if (MTW.render) MTW.render(); ui.toast('已恢复'); },
    });
  };

  /* ---------------- 右键 / 长按 快捷操作 ----------------
     resolve(el) 返回 { kind, id, name }；桌面端右键直接删，手机长按给选项 */
  ui.bindQuickDelete = function (root, resolve, onDelete, signal) {
    let timer = null, hit = null, sx = 0, sy = 0, fired = false;
    const clearHold = () => { if (timer) { clearTimeout(timer); timer = null; } hit = null; };
    const opts = signal ? { signal } : {};

    root.addEventListener('contextmenu', (e) => {
      const h = resolve(e.target);
      if (!h) return;
      e.preventDefault();
      onDelete(h, 'context');
    }, opts);

    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      const h = resolve(e.target);
      if (!h) return;
      hit = h; sx = e.clientX; sy = e.clientY; fired = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        fired = true;
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (err) { }
        const h2 = hit; hit = null;
        if (h2) onDelete(h2, 'longpress');
      }, 520);
    }, opts);

    root.addEventListener('pointermove', (e) => {
      if (!hit) return;
      if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 12) clearHold();
    }, opts);
    root.addEventListener('pointerup', clearHold, opts);
    root.addEventListener('pointercancel', clearHold, opts);
    root.addEventListener('click', (e) => {
      if (!fired) return;
      fired = false;
      e.stopPropagation();
      e.preventDefault();
    }, signal ? { signal, capture: true } : { capture: true });
  };

  /* 长按后的小菜单：删除 / 取消 */
  ui.confirmDelete = function (hit, onYes) {
    ui.modal({
      title: '要删除吗',
      body: '<p class="modal-sub">「' + esc(hit.name) + '」会被移走，删除后 8 秒内还能撤销。</p>',
      actions: [
        { label: '取消' },
        { label: '删除', kind: 'danger', onClick: (close) => { close(); onYes(); } },
      ],
    });
  };

  /* ---------------- 礼花：新用户欢迎 / 引导完成时撒一把 ---------------- */
  ui.confetti = function () {
    try {
      const cv = document.createElement('canvas');
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
      document.body.appendChild(cv);
      const cx = cv.getContext('2d');
      cv.width = window.innerWidth; cv.height = window.innerHeight;
      const colors = ['#E4572E', '#F2A03D', '#7FB069', '#E58BB1', '#3B76C4', '#C9A227', '#FF6B4A'];
      const ps = [];
      for (let i = 0; i < 160; i++) {
        ps.push({
          x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.35,
          w: 6 + Math.random() * 6, h: 8 + Math.random() * 8,
          vy: 2.2 + Math.random() * 2.8, vx: -1 + Math.random() * 2,
          rot: Math.random() * Math.PI, vr: -0.12 + Math.random() * 0.24,
          c: colors[i % colors.length], ph: Math.random() * Math.PI * 2,
        });
      }
      const t0 = performance.now();
      (function frame(t) {
        const el = t - t0;
        cx.clearRect(0, 0, cv.width, cv.height);
        let alive = false;
        for (const p of ps) {
          p.y += p.vy; p.x += p.vx + Math.sin(el / 280 + p.ph) * 0.7; p.rot += p.vr;
          if (p.y < cv.height + 30) alive = true;
          cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot);
          cx.fillStyle = p.c; cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          cx.restore();
        }
        if (alive && el < 4200) requestAnimationFrame(frame); else cv.remove();
      })(t0);
    } catch (e) { }
  };

  /* ---------------- 待办 ---------------- */
  ui.todoForm = function (opts = {}) {
    const t = opts.todo || null;
    const body =
      '<div class="field"><label>要做的事 <span class="req">*</span></label>' +
      '<input class="input" id="t-title" placeholder="例如：取快递" value="' + esc(t ? t.title : '') + '"></div>' +
      '<div class="form-grid" style="margin-top:12px">' +
      '<div class="field"><label>截止日期</label><input class="input" type="date" id="t-due" value="' + (t && t.due ? t.due : '') + '"></div>' +
      '<div class="field"><label>优先级</label><select class="select" id="t-pri">' +
      [['1', '重要 · 先做'], ['2', '一般'], ['3', '有空再说']].map(([v, l]) => '<option value="' + v + '"' + ((t ? String(t.priority) : '2') === v ? ' selected' : '') + '>' + l + '</option>').join('') +
      '</select></div>' +
      '<div class="field full"><label>备注</label><textarea class="textarea" id="t-notes" placeholder="补充一点信息，方便未来的自己">' + esc(t ? t.notes : '') + '</textarea></div>' +
      '</div>';
    ui.modal({
      title: t ? '编辑待办' : '记一件待办',
      body,
      actions: [
        { label: '取消' },
        {
          label: '保存', kind: 'primary', onClick: async (close, root) => {
            const title = root.querySelector('#t-title').value.trim();
            if (!title) return ui.toast('写一句要做的事吧');
            await model.saveTodo(Object.assign({}, t || {}, {
              title, due: root.querySelector('#t-due').value || null,
              priority: Number(root.querySelector('#t-pri').value),
              notes: root.querySelector('#t-notes').value.trim(),
            }));
            close(); if (!t) ui.toast('记下了，不用现在做完'); opts.onDone && opts.onDone();
          }
        },
      ],
    });
  };

  /* ---------------- 纪念日 ---------------- */
  ui.annivForm = function (opts = {}) {
    const a = opts.anniv || null;
    const body =
      '<div class="form-grid">' +
      '<div class="field full"><label>纪念什么 <span class="req">*</span></label><input class="input" id="a-title" placeholder="例如：妈妈的生日" value="' + esc(a ? a.title : '') + '"></div>' +
      '<div class="field"><label>日期</label><input class="input" type="date" id="a-date" value="' + (a ? a.date : (opts.date || '')) + '"></div>' +
      '<div class="field"><label>类型</label><select class="select" id="a-type">' +
      [['birthday', '生日'], ['love', '纪念日'], ['festival', '节日'], ['memory', '重要日子']].map(([v, l]) => '<option value="' + v + '"' + ((a ? a.type : 'birthday') === v ? ' selected' : '') + '>' + l + '</option>').join('') +
      '</select></div>' +
      '<div class="field"><label>相关的人</label><input class="input" id="a-person" placeholder="例如：妈妈" value="' + esc(a ? a.person : '') + '"></div>' +
      '<div class="field"><label>提前提醒</label><select class="select" id="a-remind">' +
      [1, 3, 7, 14, 30].map((d) => '<option value="' + d + '"' + ((a ? a.remindDays : 3) === d ? ' selected' : '') + '>提前 ' + d + ' 天</option>').join('') +
      '</select></div>' +
      '<div class="field full"><label>备注</label><textarea class="textarea" id="a-notes" placeholder="礼物、安排、想说的话">' + esc(a ? a.notes : '') + '</textarea></div>' +
      '<div class="field full"><label><input type="checkbox" id="a-yearly" ' + (!a || a.yearly ? 'checked' : '') + '> 每年重复（生日、纪念日建议开启）</label></div>' +
      '</div>';
    ui.modal({
      title: a ? '编辑纪念日' : '加一个纪念日',
      body,
      actions: [
        { label: '取消' },
        {
          label: '保存', kind: 'primary', onClick: async (close, root) => {
            const title = root.querySelector('#a-title').value.trim();
            const date = root.querySelector('#a-date').value;
            if (!title || !date) return ui.toast('名称和日期都要填哦');
            await model.saveAnniv(Object.assign({}, a || {}, {
              title, date, type: root.querySelector('#a-type').value,
              person: root.querySelector('#a-person').value.trim(),
              notes: root.querySelector('#a-notes').value.trim(),
              remindDays: Number(root.querySelector('#a-remind').value),
              yearly: root.querySelector('#a-yearly').checked,
            }));
            close(); ui.toast('记住啦'); opts.onDone && opts.onDone();
          }
        },
      ],
    });
  };

  /* ---------------- 人生记录 ---------------- */
  ui.eventForm = function (opts = {}) {
    const e = opts.event || null;
    const state = { photo: e ? e.photo : '' };
    const body =
      '<div class="upload" id="e-ph"><div class="up-ph" id="e-phprev">' + (state.photo ? '<img src="' + state.photo + '">' : '🖼️') + '</div>' +
      '<div style="flex:1"><b>加一张照片</b><small>可跳过</small></div></div>' +
      '<div class="form-grid" style="margin-top:14px">' +
      '<div class="field full"><label>发生了什么 <span class="req">*</span></label><input class="input" id="e-title" placeholder="例如：第一次独自旅行" value="' + esc(e ? e.title : '') + '"></div>' +
      '<div class="field"><label>日期</label><input class="input" type="date" id="e-date" value="' + (e ? e.date : util.todayISO()) + '"></div>' +
      '<div class="field"><label>分类</label><select class="select" id="e-cat">' +
      ['成长', '学业', '工作', '旅行', '关系', '兴趣', '其他'].map((c) => '<option' + ((e ? e.category : '成长') === c ? ' selected' : '') + '>' + c + '</option>').join('') +
      '</select></div>' +
      '<div class="field full"><label>发生了什么</label><textarea class="textarea" id="e-desc" placeholder="写给未来的自己">' + esc(e ? e.desc : '') + '</textarea></div>' +
      '<div class="field"><label>相关的人</label><input class="input" id="e-people" value="' + esc(e ? e.people : '') + '"></div>' +
      '<div class="field"><label>当时的心情</label><input class="input" id="e-feel" value="' + esc(e ? e.feeling : '') + '"></div>' +
      '</div>';
    ui.modal({
      title: e ? '编辑记录' : '记一段人生',
      body,
      actions: [
        { label: '取消' },
        {
          label: '保存', kind: 'primary', onClick: async (close, root) => {
            const title = root.querySelector('#e-title').value.trim();
            if (!title) return ui.toast('给它起个名字');
            await model.saveEvent(Object.assign({}, e || {}, {
              title, date: root.querySelector('#e-date').value, category: root.querySelector('#e-cat').value,
              photo: state.photo, desc: root.querySelector('#e-desc').value.trim(),
              people: root.querySelector('#e-people').value.trim(), feeling: root.querySelector('#e-feel').value.trim(),
            }));
            close(); ui.toast('已经放进你的人生时间轴'); opts.onDone && opts.onDone();
          }
        },
      ],
      onMount: (root) => {
        root.querySelector('#e-ph').addEventListener('click', () => util.pickImage((d) => {
          state.photo = d; root.querySelector('#e-phprev').innerHTML = '<img src="' + d + '">';
        }));
      },
    });
  };

  /* ---------------- 长期计划 ---------------- */
  ui.planForm = function (opts = {}) {
    const p = opts.plan || null;
    const ms = p ? (p.milestones || []).map((m) => m.title).join('\n') : '';
    const body =
      '<div class="field"><label>计划名称 <span class="req">*</span></label><input class="input" id="p-title" placeholder="例如：英语六级备考" value="' + esc(p ? p.title : '') + '"></div>' +
      '<div class="form-grid" style="margin-top:12px">' +
      '<div class="field"><label>开始</label><input class="input" type="date" id="p-start" value="' + (p ? p.start : util.todayISO()) + '"></div>' +
      '<div class="field"><label>预计结束</label><input class="input" type="date" id="p-end" value="' + (p ? p.end : util.addDays(util.todayISO(), 60)) + '"></div>' +
      '<div class="field"><label>领域</label><select class="select" id="p-area">' +
      ['学习', '健康', '事业', '生活', '兴趣'].map((a) => '<option' + ((p ? p.area : '学习') === a ? ' selected' : '') + '>' + a + '</option>').join('') +
      '</select></div>' +
      '<div class="field"><label>目标</label><input class="input" id="p-desc" placeholder="想达成什么" value="' + esc(p ? p.desc : '') + '"></div>' +
      '<div class="field full"><label>阶段性目标（每行一个）</label><textarea class="textarea" id="p-ms" style="min-height:96px" placeholder="背完第一轮单词&#10;做完 6 套真题">' + esc(ms) + '</textarea></div>' +
      '</div>';
    ui.modal({
      title: p ? '编辑计划' : '新建长期计划',
      body,
      actions: [
        { label: '取消' },
        {
          label: '保存', kind: 'primary', onClick: async (close, root) => {
            const title = root.querySelector('#p-title').value.trim();
            if (!title) return ui.toast('先给计划起个名字');
            const lines = root.querySelector('#p-ms').value.split('\n').map((s) => s.trim()).filter(Boolean);
            const oldMs = p ? (p.milestones || []) : [];
            const milestones = lines.map((t) => {
              const old = oldMs.find((m) => m.title === t);
              return old || { id: util.uid('ms'), title: t, done: false };
            });
            await model.savePlan(Object.assign({}, p || {}, {
              title, start: root.querySelector('#p-start').value, end: root.querySelector('#p-end').value,
              area: root.querySelector('#p-area').value, desc: root.querySelector('#p-desc').value.trim(),
              milestones, tasks: p ? p.tasks || [] : [],
            }));
            close(); ui.toast('计划已创建，慢慢来'); opts.onDone && opts.onDone();
          }
        },
      ],
    });
  };
})();
