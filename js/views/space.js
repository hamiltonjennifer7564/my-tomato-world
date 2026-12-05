/* ============================================================
   views/space.js · 空间：像户型图一样「画」自己的家
   - 选一种房间 → 在格子上拖出一块（可以接着拖成 L 形）
   - 块画好就能直接命名，双击名字也能改
   - 墙只在相邻处画一次；两个房间之间自动留一个门洞
   - 右键 / 长按 = 问一句再删；上传平面图也能撤销
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, model, ui, store } = MTW;
  const esc = util.esc;
  MTW.views = MTW.views || {};

  const TYPE_LABEL = { home: '家', work: '公司', dorm: '宿舍', studio: '工作室', other: '地点', room: '房间', furniture: '家具', container: '收纳位' };
  // 第一层地点下面的直接子空间统一作为房间；再往下的家具/收纳位即使旧数据误标为 room，也仍按可进入的收纳空间处理。
  const isRoom = (s) => s.type === 'home' || (!!s.parentId && model.spaceDepth(s.id) === 1);
  const furnitureClass = (sp) => {
    const n = (sp.name || '').toLowerCase();
    if (/衣柜|衣橱|wardrobe|closet/.test(n)) return 'furniture-wardrobe';
    if (/鞋柜|鞋架|shoerack/.test(n)) return 'furniture-shoes';
    if (/床头柜|柜|抽屉|cabinet|drawer/.test(n)) return 'furniture-cabinet';
    if (/床|bed/.test(n)) return 'furniture-bed';
    if (/书桌|办公桌|desk/.test(n)) return 'furniture-desk';
    if (/椅|chair/.test(n)) return 'furniture-chair';
    if (/沙发|sofa/.test(n)) return 'furniture-sofa';
    if (/书架|书柜|bookshelf/.test(n)) return 'furniture-bookshelf';
    if (/台灯|灯|lamp/.test(n)) return 'furniture-lamp';
    if (/盒|箱|box/.test(n)) return 'furniture-box';
    return 'furniture-custom';
  };

  const COLS = 14;
  const MIN_ROWS = 7;

  /* 房间类型：颜色 + 图标 + 默认名字 */
  const ROOM_TYPES = {
    living:  { name: '客厅',   fill: '#FBF1E6', line: '#C08B5C', icon: '🛋️' },
    bed:     { name: '卧室',   fill: '#F6F0F8', line: '#9C7BA8', icon: '🛏️' },
    kitchen: { name: '厨房',   fill: '#FDF4E7', line: '#C99A4E', icon: '🍳' },
    bath:    { name: '卫生间', fill: '#EEF5F8', line: '#6F9BB0', icon: '🚿' },
    balcony: { name: '阳台',   fill: '#F0F7EE', line: '#6E9B6A', icon: '🪴' },
    hall:    { name: '走廊',   fill: '#F7F4EC', line: '#A3927C', icon: '🚪' },
    study:   { name: '书房',   fill: '#F0F3FA', line: '#7183A8', icon: '📚' },
    store:   { name: '储物',   fill: '#F8F3EA', line: '#B29565', icon: '📦' },
  };
  const typeOf = (sp) => ROOM_TYPES[sp.roomType] || ROOM_TYPES.living;

  /* 房间里的「现成家具」：点一下或拖一下就放到白板上 */
  const FURN_PRESETS = [
    ['床', '🛏️'], ['衣柜', '🧥'], ['书桌', '🖥️'], ['椅子', '🪑'],
    ['沙发', '🛋️'], ['书架', '📚'], ['台灯', '💡'], ['箱子', '📦'],
    ['收纳盒', '🗃️'], ['鞋架', '👟'],
  ];
  /* 家的平面图上可以摆的门窗 */
  const FIXTURES = [['门', '🚪'], ['窗', '🪟'], ['门洞', '🚪']];

  /* 按空间类型推荐物品：只推和生活逻辑对得上的 */
  const RECO = {
    kitchen: ['盘子', '碗', '杯子', '锅', '调料瓶', '食品盒'],
    bed: ['枕头', '被子', '睡衣', '眼罩', '床边书'],
    living: ['遥控器', '纸巾', '靠垫', '茶具', '杂志'],
    bath: ['牙刷', '毛巾', '洗发水', '沐浴露', '护肤品'],
    balcony: ['洗衣液', '衣架', '清洁剂', '拖把', '收纳箱'],
    hall: ['钥匙', '雨伞', '口罩', '快递刀', '鞋拔子'],
    study: ['书', '笔', '笔记本', '文件夹', '台灯'],
    store: ['收纳盒', '工具箱', '备用品', '电池', '胶带'],
  };
  const RECO_NAME = [
    [/衣柜/, ['衣服', '裤子', '外套', '围巾', '收纳盒']],
    [/鞋柜/, ['鞋子', '鞋盒', '鞋刷', '鞋垫', '护理剂']],
    [/书桌/, ['书', '笔', '笔记本', '电脑', '充电器', '文具盒']],
    [/书架/, ['书', '杂志', '相框', '摆件']],
    [/文件柜/, ['文件', '合同', '证件', '文件夹']],
    [/冰箱/, ['饮料', '水果', '鸡蛋', '剩菜']],
    [/床头/, ['手机', '眼镜', '水杯', '充电线']],
  ];
  function recommendFor(sp) {
    if (!sp) return [];
    for (let i = 0; i < RECO_NAME.length; i++) {
      if (RECO_NAME[i][0].test(sp.name || '')) return RECO_NAME[i][1];
    }
    if (sp.roomType && RECO[sp.roomType]) return RECO[sp.roomType];
    return [];
  }

  const QUICK_PRESET_KEY = 'mtw.canvas.quickPresets.v1';
  const QUICK_ICONS = ['📦', '🧺', '🗃️', '🗄️', '🧳', '🧴', '👕', '👖', '🧥', '🧣', '🧢', '👟', '📚', '✏️', '🔌', '🎧', '🪴', '🧸', '🧼', '🧹', '🍱', '🧦'];
  const COMMON_STORAGE = [['收纳盒', '🗃️'], ['抽屉', '🗄️'], ['收纳篮', '🧺']];
  const STORAGE_WORD = /收纳|抽屉|鞋盒|盒子|盒|箱|篮|柜|袋/;

  /* 物品大类 → 边框颜色（第三级画布按品类区分物品卡） */
  const CAT_COLORS = {
    '电子产品': '#3E9B4F', '食品饮料': '#D64541', '证件与卡片': '#3B76C4', '衣物鞋帽': '#8B5FBF',
    '书籍文具': '#9A6B3F', '护肤化妆': '#E58BB1', '药品健康': '#2A9D8F', '生活杂物': '#8A8F98',
    '运动户外': '#E8833A', '纪念收藏': '#C9A227',
  };
  const CAT_FALLBACK = ['#4C9AFF', '#FF8A5B', '#7C6BD9', '#5BB5A2', '#D96BA0', '#A3B93B', '#6B8DD9', '#C96F4A'];
  function catColorOf(it) {
    const path = model.catPath(it && it.catId);
    if (!path.length) return '';
    const top = path[0].name;
    if (CAT_COLORS[top]) return CAT_COLORS[top];
    let h = 0;
    for (const ch of top) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return CAT_FALLBACK[h % CAT_FALLBACK.length];
  }
  function readQuickPresets() {
    try {
      const data = JSON.parse(localStorage.getItem(QUICK_PRESET_KEY) || '[]');
      return Array.isArray(data) ? data.filter((x) => x && (x.type === 'item' || x.type === 'storage') && typeof x.name === 'string' && x.name.trim()) : [];
    } catch (e) { return []; }
  }
  function writeQuickPresets(data) {
    try { localStorage.setItem(QUICK_PRESET_KEY, JSON.stringify(data)); return true; }
    catch (e) { ui.toast('浏览器没有保存自定义快捷项，请检查本地存储空间'); return false; }
  }
  function quickIcon(name, fallback) {
    const known = { 衣服: '👕', 裤子: '👖', 外套: '🧥', 围巾: '🧣', 帽子: '🧢', 鞋子: '👟', 书: '📚', 笔: '✏️', 收纳盒: '🗃️', 抽屉: '🗄️', 收纳篮: '🧺', 收纳箱: '🧳' };
    return fallback || known[name] || util.emojiOf(name) || '📦';
  }


  /* ---------------- 单元格 ↔ 数据 ---------------- */
  const key = (x, y) => x + ',' + y;
  const parse = (s) => s.split(',').map(Number);

  function cellsOf(sp) {
    if (Array.isArray(sp.cells) && sp.cells.length) return sp.cells.map(parse);
    if (Number(sp.gw) > 0 && Number(sp.gh) > 0) {
      const out = [];
      for (let i = 0; i < Number(sp.gw); i++) for (let j = 0; j < Number(sp.gh); j++) out.push([i, j]);
      return out;
    }
    return null;
  }

  function buildPlan(rooms, cols) {
    const COLS_ = cols || COLS;
    const occ = new Map();
    const list = rooms.map((r) => ({ r, cells: cellsOf(r) }));

    list.forEach((p) => {
      if (!p.cells) return;
      p.cells = p.cells.filter((c) => c[0] >= 0 && c[1] >= 0 && c[0] < COLS_ && !occ.has(key(c[0], c[1])));
      if (!p.cells.length) { p.cells = null; return; }
      p.cells.forEach((c) => occ.set(key(c[0], c[1]), p.r.id));
    });

    list.forEach((p) => {
      if (p.cells) return;
      const W = 4, H = 3;
      for (let y = 0; y < 60; y++) {
        for (let x = 0; x + W <= COLS_; x++) {
          let ok = true;
          for (let i = 0; i < W && ok; i++) for (let j = 0; j < H; j++) if (occ.has(key(x + i, y + j))) { ok = false; break; }
          if (!ok) continue;
          p.cells = [];
          for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { p.cells.push([x + i, y + j]); occ.set(key(x + i, y + j), p.r.id); }
          return;
        }
      }
      p.cells = [[0, 0]];
      occ.set('0,0', p.r.id);
    });

    const used = list.reduce((m, p) => Math.max(m, ...p.cells.map((c) => c[1] + 1)), 0);
    const rows = Math.max(4, Math.min(30, used + 1));
    return { list, occ, rows };
  }

  /* ---------------- 布局历史（含平面图本身） ---------------- */
  const HIST = {};
  const RESET_RE = /^$/;

  function snapOf(id) {
    const self = model.space(id);
    if (!self) return null;
    return {
      plan: self.floorplan || '',
      legacy: self.plan || '',
      ratio: Number(self.floorRatio) || 0,
      gcols: Number(self.gridCols) || 0,
      grows: Number(self.gridRows) || 0,
      photo: self.photo || '',
      kids: model.children(id).map((k) => ({
        id: k.id,
        cells: Array.isArray(k.cells) ? k.cells.slice().sort() : null,
        roomType: k.roomType || '',
        name: k.name || '',
        px: k.px == null ? null : Number(k.px),
        py: k.py == null ? null : Number(k.py),
        fx: k.fx == null ? null : Number(k.fx),
        fy: k.fy == null ? null : Number(k.fy),
        pinned: !!k.pinned,
        x: Number(k.x) || 0,
        y: Number(k.y) || 0,
      })),
    };
  }
  const histOf = (id) => (HIST[id] || (HIST[id] = { past: [], future: [], current: snapOf(id) }));

  function commitHistory(id) {
    const h = histOf(id);
    const now = snapOf(id);
    if (!now || JSON.stringify(now) === JSON.stringify(h.current)) return false;
    h.past.push(h.current);
    if (h.past.length > 40) h.past.shift();
    h.current = now;
    h.future.length = 0;
    return true;
  }

  async function applySnap(id, snap) {
    if (!snap) return;
    const self = model.space(id);
    if (self) {
      await store.upsert('spaces', Object.assign({}, self, {
        floorplan: snap.plan, plan: snap.legacy, floorRatio: snap.ratio, photo: snap.photo,
        gridCols: snap.gcols || 0, gridRows: snap.grows || 0,
      }));
    }
    for (const s of snap.kids) {
      const cur = model.space(s.id);
      if (!cur) continue;
      const patch = {
        cells: s.cells || null, roomType: s.roomType, name: s.name || cur.name,
        px: s.px, py: s.py, fx: s.fx, fy: s.fy, pinned: s.pinned, x: s.x, y: s.y,
      };
      await store.upsert('spaces', Object.assign({}, cur, patch));
    }
  }

  function status(root, text) {
    const el = root.querySelector('.plan-status');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 1400);
  }

  /* ---------------- 总览 ---------------- */
  function spaceOverview() {
    const roots = model.roots();
    return '<div class="plan-titlebar"><h1>我的地点</h1><span class="sub">选择一个地点，查看它的空间平面图</span>' +
      '<button class="btn primary" data-add-root="1">＋ 新建一个地点</button></div>' +
      (roots.length
        ? '<div class="place-grid">' + roots.map((s) =>
          '<button class="place-tile" data-go="' + s.id + '">' +
          '<span class="pt-icon">' + esc(s.icon || '🏠') + '</span>' +
          '<span class="pt-name">' + esc(s.name) + '</span>' +
          '</button>').join('') + '</div>'
        : '<div class="empty"><div class="big">🏠</div>还没有空间，先建第一个家<br><button class="btn soft" style="margin-top:12px" data-add-root="1">新建一个家</button></div>');
  }

  /* ---------------- 家具小方块 ---------------- */
  function chip(k, opts) {
    const o = opts || {};
    const n = model.itemsIn(k.id, true).length;
    const abs = k.fx != null && k.fy != null;
    return '<button class="pchip' + (o.tile ? ' tile' : '') + (abs ? ' pinned' : '') + '" data-furn="' + k.id + '"' +
      (abs ? ' style="left:' + k.fx + '%;top:' + k.fy + '%"' : '') + '>' +
      '<span class="pc-ic">' + esc(k.icon || '📦') + '</span>' +
      '<span class="pc-nm">' + esc(k.name) + '</span>' +
      (n ? '<span class="pc-ct">' + n + (o.tile ? ' 件' : '') + '</span>' : '') +
      '</button>';
  }

  /* ---------------- 平面图 ---------------- */
  function furnList(rooms, loose) {
    const out = [];
    rooms.forEach((r) => {
      model.children(r.id).forEach((k) => { if (!isRoom(k)) out.push({ k, room: r }); });
    });
    loose.forEach((k) => { if (!isRoom(k)) out.push({ k, room: null }); });
    return out;
  }

  function posOf(k) {
    if (k.px != null && k.py != null) return { px: Number(k.px), py: Number(k.py) };
    if (k.fx != null && k.fy != null) return { px: Number(k.fx), py: Number(k.fy) };
    return null;
  }

  function planHTML(sp, rooms, loose) {
    const cols = util.clamp(Number(sp.gridCols) || COLS, 6, 24);
    const bg = sp.floorplan || sp.plan || '';
    const grow =
      '<span class="grow grow-r" data-grow="cols" title="往右拖：加一列"></span>' +
      '<span class="grow grow-b" data-grow="rows" title="往下拖：加一行"></span>' +
      '<span class="grow grow-c" data-grow="both" title="拖这里：行列一起加"></span>';

    /* 1. 上传过自己的平面图 */
    if (bg) {
      return '<div class="plan has-bg" id="plan" data-space="' + sp.id + '"' +
        (sp.floorplan ? ' style="aspect-ratio:' + (sp.floorRatio || 1.4) + '"' : '') + '>' +
        '<img class="plan-bg" src="' + bg + '" alt="房间平面图">' +
        rooms.concat(loose).map((k) => {
          const p = posOf(k) || { px: 8, py: 8 };
          return '<button class="pchip on-bg" data-furn="' + k.id + '" style="left:' + p.px + '%;top:' + p.py + '%">' +
            '<span class="pc-ic">' + esc(k.icon || '📦') + '</span><span class="pc-nm">' + esc(k.name) + '</span>' +
            '<span class="pc-ct">' + model.itemsIn(k.id, true).length + '</span></button>';
        }).join('') +
        '<div class="plan-empty" data-planempty="1"><span>＋</span>点空白处：编辑平面图 / 添加空间</div>' +
        '</div>';
    }

    /* 2. 有房间：画出来的户型 + 摆在上面的家具 */
    if (rooms.length && !sp.parentId) {
      const B = buildPlan(rooms, cols);
      // 至少要装得下所有房间；再叠加用户拖出来的额外行数
      const rows = util.clamp(Math.max(B.rows, Number(sp.gridRows) || 0), B.rows, 30);
      const cw = 100 / cols, ch = 100 / rows;
      const OUT = 3, IN = 2;
      const WALL_OUT = '#4E2C25', WALL_IN = '#7C594B';

      const edgeKind = (x, y, dx, dy) => {
        const me = B.occ.get(key(x, y));
        const other = B.occ.get(key(x + dx, y + dy));
        if (!other) return 'out';
        if (other !== me) return 'in';
        return 'none';
      };

      const pairEdges = {};
      B.list.forEach((p) => {
        p.cells.forEach(([x, y]) => {
          const me = p.r.id;
          [[1, 0], [0, 1]].forEach(([dx, dy]) => {
            const ox = x + dx, oy = y + dy;
            const other = B.occ.get(key(ox, oy));
            if (!other || other === me) return;
            const pair = [me, other].sort().join('|');
            (pairEdges[pair] = pairEdges[pair] || []).push({ x, y, dx, dy });
          });
        });
      });
      const doorSet = {};
      Object.keys(pairEdges).forEach((pair) => {
        const arr = pairEdges[pair].sort((a, b) => (a.y - b.y) || (a.x - b.x));
        const mid = arr[Math.floor(arr.length / 2)];
        doorSet[key(mid.x, mid.y) + ':' + mid.dx + ',' + mid.dy] = 1;
        doorSet[key(mid.x + mid.dx, mid.y + mid.dy) + ':' + (-mid.dx) + ',' + (-mid.dy)] = 1;
      });

      const cellsHTML = B.list.map((p) => {
        const t = typeOf(p.r);
        return p.cells.map(([x, y]) => {
          const parts = [];
          const doors = [];
          const dirs = [[0, -1, 'inset 0 ', 'd-n'], [-1, 0, 'inset ', 'd-w'], [0, 1, 'inset 0 -', 'd-s'], [1, 0, 'inset -', 'd-e']];
          dirs.forEach(([dx, dy, sh, cls]) => {
            const k2 = edgeKind(x, y, dx, dy);
            if (k2 === 'none') return;
            const isDoor = !!doorSet[key(x, y) + ':' + dx + ',' + dy];
            const w = k2 === 'out' ? OUT : IN;
            if (!isDoor) {
              if (k2 === 'in' && (dy === 1 || dx === 1)) return;
              parts.push(sh + w + 'px 0 0 ' + (k2 === 'out' ? WALL_OUT : WALL_IN));
            } else {
              if (!(k2 === 'in' && (dy === 1 || dx === 1))) parts.push(sh + w + 'px 0 0 ' + (k2 === 'out' ? WALL_OUT : WALL_IN));
              doors.push(cls);
            }
          });
          const shadow = parts.length ? 'box-shadow:' + parts.join(',') + ';' : '';
          return '<i class="pcell ' + doors.join(' ') + '" data-room="' + p.r.id + '" data-drop-space="' + p.r.id + '" data-x="' + x + '" data-y="' + y + '"' +
            ' style="left:' + (x * cw).toFixed(4) + '%;top:' + (y * ch).toFixed(4) + '%;' +
            'width:' + cw.toFixed(4) + '%;height:' + ch.toFixed(4) + '%;' +
            'background:' + t.fill + ';--pc:' + t.fill + ';' + shadow + '"></i>';
        }).join('');
      }).join('');

      const labels = B.list.map((p) => {
        const xs = p.cells.map((c) => c[0]), ys = p.cells.map((c) => c[1]);
        const cx = (Math.min(...xs) + Math.max(...xs) + 1) / 2;
        const cy = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
        return '<div class="plabel" data-label="' + p.r.id + '" style="left:' + (cx * cw).toFixed(4) + '%;top:' + (cy * ch).toFixed(4) + '%">' +
          '<span class="pl-name" data-rename="' + p.r.id + '">' + esc(p.r.name) + '</span>' +
          '</div>';
      }).join('');

      // 家具层：房间里的家具按「房间自己的坐标」放，和进房间后看到的完全一致
      const innerIcons = (k) => {
        const list = model.itemsIn(k.id, false).slice(0, 3);
        if (!list.length) return '';
        return '<span class="pc-items">' +
          list.map((it) => '<i>' + esc(it.emoji || util.emojiOf(it.name)) + '</i>').join('') +
          '</span>';
      };

      const chipHTML = (k) => {
        const p = posOf(k);
        if (!p) return '';
        const n = model.itemsIn(k.id, true).length;
        return '<button class="pchip fchip ' + furnitureClass(k) + '" data-furn="' + k.id + '" data-drop-space="' + k.id + '"' +
          ' style="left:' + p.px + '%;top:' + p.py + '%;' + (k.fw ? 'width:' + k.fw + '%;' : '') + (k.fh ? 'height:' + k.fh + '%;' : '') + '" title="点击进入；拖动右下角可调整大小">' +
          '<span class="pc-ic">' + esc(k.icon || '📦') + '</span>' +
          '<span class="pc-nm">' + esc(k.name) + '</span>' +
          (n ? '<span class="pc-ct">' + n + '</span>' : '') +
          innerIcons(k) + '<i class="furn-rsz" data-furn-rsz="1" aria-label="调整大小"></i>' +
          '</button>';
      };

      const furnBoxes = B.list.map((p) => {
        const kids = model.children(p.r.id).filter((k) => !isRoom(k) && posOf(k));
        if (!kids.length) return '';
        const xs = p.cells.map((c) => c[0]), ys = p.cells.map((c) => c[1]);
        const x0 = Math.min(...xs), y0 = Math.min(...ys);
        const w = Math.max(...xs) + 1 - x0, h = Math.max(...ys) + 1 - y0;
        return '<div class="furnbox" data-roombox="' + p.r.id + '" style="left:' + (x0 * cw).toFixed(4) + '%;top:' + (y0 * ch).toFixed(4) + '%;' +
          'width:' + (w * cw).toFixed(4) + '%;height:' + (h * ch).toFixed(4) + '%">' +
          kids.map((k) => chipHTML(k)).join('') + '</div>';
      }).join('');

      const looseChips = loose.filter((k) => !isRoom(k) && posOf(k)).map((k) => chipHTML(k)).join('');

      return '<div class="plan paint" id="plan" data-space="' + sp.id + '" data-cols="' + cols + '" data-rows="' + rows + '"' +
        ' style="aspect-ratio:' + cols + '/' + rows + ';--cols:' + cols + '">' +
        '<div class="pgrid">' + cellsHTML + '</div>' +
        labels +
        '<div class="pbrush" id="brush" hidden></div>' +
        '<div class="plan-empty" data-planempty="1"><span>＋</span>点空白处：加房间 / 放家具</div>' +
        grow +
        '</div>';
    }

    /* 3. 没有房间：一块可以摆家具的画布 */
    const furnAll = loose.filter((k) => !isRoom(k));
    // 没有拖过边框时，按家具数量给一个合适的高度
    const rowsC = util.clamp(Number(sp.gridRows) || (Math.ceil(furnAll.length / 3) + 2), 4, 30);
    const furnHTML = furnAll.map((k, i) => {
      const p = posOf(k) || { px: 14 + (i % 4) * 24, py: 16 + Math.floor(i / 4) * 26 };
      const n = model.itemsIn(k.id, true).length;
      const inner = model.itemsIn(k.id, false).slice(0, 3);
      return '<button class="pchip fchip ' + furnitureClass(k) + (posOf(k) ? '' : ' auto') + '" data-furn="' + k.id + '" data-drop-space="' + k.id + '"' +
        ' style="left:' + p.px + '%;top:' + p.py + '%;' + (k.fw ? 'width:' + k.fw + '%;' : '') + (k.fh ? 'height:' + k.fh + '%;' : '') + '" title="点击进入；拖动右下角可调整大小">' +
        '<span class="pc-ic">' + esc(k.icon || '📦') + '</span>' +
        '<span class="pc-nm">' + esc(k.name) + '</span>' +
        (n ? '<span class="pc-ct">' + n + '</span>' : '') +
        (inner.length ? '<span class="pc-items">' + inner.map((it) => '<i>' + esc(it.emoji || util.emojiOf(it.name)) + '</i>').join('') + '</span>' : '') +
        '<i class="furn-rsz" data-furn-rsz="1" aria-label="调整大小"></i>' +
        '</button>';
    }).join('');

    const theView = sp.activeView || 'front';
    const myItems = model.itemsIn(sp.id, false).filter((it) => (it.view || 'front') === theView);
    const isStorage = model.spaceDepth(sp.id) >= 2;
    const depthItems = myItems.slice().sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0));
    /* 自动落点（v53）：没存过位置的物品从画布下半部往上扫描空位，
       避开已有物品，也不再一进门就压住格子顶部的标签 */
    const placedRects = [];
    const itemLayout = depthItems.map((it, i) => {
      const w = it.w || 16, h = it.h || 13;
      let x, y;
      if (it.x != null && it.y != null) {
        x = util.clamp(it.x, w / 2, 100 - w / 2);
        y = util.clamp(it.y, h / 2, 100 - h / 2);
      } else {
        let spot = null;
        outer:
        for (let yy = 84; yy >= 16; yy -= 11) {
          for (let xx = 11; xx <= 90; xx += 12) {
            const cand = { x: xx, y: yy, w, h };
            if (!placedRects.some((r) => Math.abs(r.x - cand.x) < (r.w + cand.w) * 0.52 && Math.abs(r.y - cand.y) < (r.h + cand.h) * 0.52)) { spot = cand; break outer; }
          }
        }
        const s = spot || { x: 12 + (i % 4) * 22, y: 60 + Math.floor(i / 4) * 20 };
        x = util.clamp(s.x, w / 2, 100 - w / 2);
        y = util.clamp(s.y, h / 2, 100 - h / 2);
      }
      const rect = { it, w, h, x, y };
      placedRects.push(rect);
      return rect;
    });
    const overlaps = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) * 0.48 && Math.abs(a.y - b.y) < (a.h + b.h) * 0.48;
    const itemsHTML = depthItems.map((it, i) => {
      const base = itemLayout[i];
      const has = it.x != null && it.y != null;
      const w = base.w, h = base.h;
      // 只给真实重叠的后层物品错位，给每张卡片留下可点的露出区域。
      const rear = isStorage ? Math.min(7, itemLayout.slice(i + 1).filter((other) => overlaps(base, other)).length) : 0;
      const x = util.clamp(base.x - rear * 1.7, w / 2, 100 - w / 2);
      const y = util.clamp(base.y - rear * 1.4, h / 2, 100 - h / 2);
      const cc = catColorOf(it);
      return '<button class="ichip' + (has ? '' : ' auto') + '" data-ichip="' + it.id + '"' +
        ' style="left:' + x + '%;top:' + y + '%;width:' + w + '%;height:' + h + '%;z-index:' + (i + 12) + ';--back-x:-' + (rear * 12) + 'px;--back-y:-' + (rear * 10) + 'px;--back-z:-' + (rear * 6) + 'px;--rear-opacity:' + (1 - rear * 0.045).toFixed(3) + ';--rear-shadow:' + (0.18 - rear * 0.012).toFixed(3) + (cc ? ';--cat-c:' + cc : '') + '"' +
        ' title="' + esc(it.name) + '">' +
        '<span class="ic-ph">' + (it.photo ? '<img src="' + it.photo + '" alt="">' : esc(it.emoji || util.emojiOf(it.name))) + '</span>' +
        '<span class="ic-nm">' + esc(it.name) + '</span>' +
        '<i class="rsz" data-rsz="1" title="拖这里改大小"></i>' +
        '</button>';
    }).join('');

    /* 隔断：用户可以自己加横板 / 竖板 */
    const divs = sp.divs || [];
    const divsHTML = divs.map((d) =>
      '<i class="divider ' + (d.dir === 'v' ? 'v' : 'h') + '" data-div="' + d.id + '"' +
      ' style="' + (d.dir === 'v' ? 'left:' + d.at * 100 + '%;top:0;bottom:0;width:6px' : 'top:' + d.at * 100 + '%;left:0;right:0;height:6px') + '"></i>'
    ).join('');

    const portrait = sp.orient === 'v';
    const ratio = portrait ? '9/14' : '16/9';
    const grid = sp.shelfGrid || { levels: 1, columns: 1 };
    const levels = util.clamp(Number(grid.levels) || 1, 1, 6);
    const columns = util.clamp(Number(grid.columns) || 1, 1, 6);
    const title = (sp.name || '').toLowerCase();
    const skin = /鞋柜|鞋架/.test(title) ? 'shoerack'
      : /冰箱|冷藏/.test(title) ? 'fridge'
      : /衣柜|衣橱|衣帽柜/.test(title) ? 'wardrobe'
      : /书架|书柜/.test(title) ? 'bookshelf'
      : /抽屉|五斗柜|斗柜/.test(title) ? 'dresser'
      : /书桌|办公桌|写字台/.test(title) ? 'desk'
      : /柜|储物/.test(title) ? 'cabinet' : 'storage';
    const shelfCells = Array.from({ length: levels * columns }, (_, i) =>
      '<div class="shelf-cell"><i class="shelf-back"></i><i class="shelf-top"></i><i class="shelf-floor"></i>' +
      '<i class="shelf-side shelf-side-left"></i><i class="shelf-side shelf-side-right"></i><i class="shelf-front"></i>' +
      (skin === 'desk' && i === 0 ? '<i class="desk-paper"></i><i class="desk-pen-cup"></i><i class="desk-tray"></i>' : '') +
      '</div>'
    ).join('');
    const shelfHTML = isStorage
      ? '<div class="shelf-structure skin-' + skin + '" aria-hidden="true"><div class="shelf-cells" style="--levels:' + levels + ';--columns:' + columns + '">' +
        shelfCells + '</div><div class="shelf-frame"></div></div>' : '';
    return '<div class="plan canvas' + (portrait ? ' portrait' : '') + (isStorage ? ' storage-3d skin-' + skin : '') + '" id="plan" data-space="' + sp.id + '"' +
      ' data-orient="' + (portrait ? 'v' : 'h') + '" data-rows="' + rowsC + '"' +
      ' style="aspect-ratio:' + ratio + ';--cols:' + cols + '">' +
      shelfHTML + '<div class="dividers">' + divsHTML + '</div>' +
      (furnAll.length || myItems.length || divs.length
        ? furnHTML + itemsHTML
        : '<div class="canvas-tip">这块还空着。<br>点「＋ 放东西」把物品摆进来，或者加一块隔断。</div>') +
      '<div class="plan-empty" data-planempty="1"><span>＋</span>' + (sp.parentId ? '使用上方「放收纳 / 放物品」按钮' : '点空白处：加房间') + '</div>' +
      '</div>';
  }

  /* ---------------- 从常用到不常用（默认折叠，画布才是主体） ---------------- */
  function usageRows(sp) {
    const rows = model.childrenByUsage(sp.id);
    if (!rows.length) return '';
    return '<details class="freq-card glass fold-panel" data-foldpanel="usage">' +
      '<summary class="freq-head fold-summary"><b>从常用到不常用</b><span>' + rows.length + ' 处收纳</span><span class="fold-hint">物品清单 · 点开看</span></summary>' +
      rows.map((k) => {
        const list = model.itemsByUsage(k.id);
        return '<div class="freq-row" data-row="' + k.id + '">' +
          '<button class="fr-name" data-furn="' + k.id + '">' +
          '<span class="fr-ic">' + esc(k.icon || '📦') + '</span>' +
          '<span class="fr-tx"><b>' + esc(k.name) + '</b><small>' + list.length + ' 件 · ' + (TYPE_LABEL[k.type] || '空间') + '</small></span>' +
          '</button>' +
          '<div class="fr-thumbs" data-drop-space="' + k.id + '">' +
          (list.length
            ? list.slice(0, 8).map((it) => '<button class="fr-thumb" data-item="' + it.id + '" title="' + esc(it.name) + '">' + ui.thumb(it) + '</button>').join('')
            : '<span class="fr-empty">空着</span>') +
          (list.length > 8 ? '<span class="fr-more">+' + (list.length - 8) + '</span>' : '') +
          '</div></div>';
      }).join('') +
      '</details>';
  }

  /* ---------------- 页面 ---------------- */
  MTW.views.space = function (root, args, ctx) {
    const id = args[0];
    if (!id) {
      root.innerHTML = spaceOverview();
      root.addEventListener('click', (e) => {
        if (e.target.closest('[data-add-root]')) return MTW.actions.addSpace(null);
        const go = e.target.closest('[data-go]');
        if (go) location.hash = '#/space/' + go.dataset.go;
      }, { signal: ctx.signal });
      return;
    }

    const sp = model.space(id);
    if (!sp) { root.innerHTML = '<div class="empty">这个空间不见了，<a href="#/space">回到空间地图</a></div>'; return; }

    const tree = model.spacePath(id);
    const kids = model.children(id);
    const rooms = kids.filter(isRoom);
    const loose = kids.filter((k) => !isRoom(k));
    const direct = model.itemsIn(id, false);
    const total = model.countIn(id);
    const isHome = !sp.parentId;            // 只有顶层「我的家」需要画平面图
    // 横竖布局和三视图属于真正摆放物品的层级，由层级判定可兼容旧数据的错误 type。
    const isStorageSpace = model.spaceDepth(sp.id) >= 2;
    const hasBg = !!(sp.floorplan || sp.plan);
    const canDraw = isHome && !hasBg;        // 卧室/宿舍这类房间直接是白板

    /* 物品托盘：这里的物品都能拖到平面图里的家具上 */
    const tray = model.itemsIn(id, true)
      .slice()
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 30);
    const trayHTML = tray.length
      ? '<div class="tray" id="tray">' +
        '<div class="tray-h"><b>这里的物品</b><span>拖到下面的家具 / 房间里，或者点一下再点家具</span></div>' +
        '<div class="tray-row">' +
        tray.map((it) =>
          '<button class="tray-item" draggable="true" data-drag-item="' + it.id + '" data-tray="' + it.id + '" title="' + esc(it.name) + '">' +
          '<span class="ti-ic">' + ui.thumb(it) + '</span>' +
          '<span class="ti-nm">' + esc(it.name) + '</span>' +
          '</button>').join('') +
        '</div></div>'
      : '';

    const views = sp.views || ['front'];
    const shelfGrid = sp.shelfGrid || { levels: 1, columns: 1 };
    const shelfLevels = util.clamp(Number(shelfGrid.levels) || 1, 1, 6);
    const shelfColumns = util.clamp(Number(shelfGrid.columns) || 1, 1, 6);
    const VN = { front: '正面', left: '左侧', right: '右侧' };
    const recoRow = (x) => {
      const list = recommendFor(x);
      const itemDefaults = list.filter((n) => !STORAGE_WORD.test(n));
      if (!itemDefaults.length) itemDefaults.push('衣服', '书籍', '日用品');
      const storageDefaults = COMMON_STORAGE.map((x) => x[0]);
      list.filter((n) => STORAGE_WORD.test(n)).forEach((n) => { if (!storageDefaults.includes(n)) storageDefaults.push(n); });
      const custom = readQuickPresets();
      const group = (title, names, type) => {
        const customRows = custom.filter((p) => p.type === type);
        const buttons = names.map((n) => {
          const icon = quickIcon(n, (COMMON_STORAGE.find((x) => x[0] === n) || [])[1]);
          return '<button class="reco" data-quick-' + (type === 'item' ? 'item' : 'storage') + '="' + esc(n) + '" data-icon="' + esc(icon) + '"><span class="reco-ic">' + esc(icon) + '</span><span>' + esc(n) + '</span></button>';
        }).join('') + customRows.map((p) =>
          '<button class="reco" data-quick-' + (type === 'item' ? 'item' : 'storage') + '="' + esc(p.name.trim()) + '" data-icon="' + esc(p.icon || '📦') + '"><span class="reco-ic">' + esc(p.icon || '📦') + '</span><span>' + esc(p.name.trim()) + '</span></button>'
        ).join('');
        return '<div class="reco-group"><span class="reco-lb">' + title + '</span><div class="reco-list">' + buttons +
          '<button class="reco reco-custom" data-custom-quick="' + type + '">＋ 自定义</button></div></div>';
      };
      return '<section class="quick-presets" aria-label="常用快捷项">' +
        group('常放物品', itemDefaults, 'item') + group('常用收纳', storageDefaults, 'storage') +
        '</section>';
    };

    const boardBar = !isHome
      ? '<div class="board-bar">' +
        (isStorageSpace ? '<div class="view-tabs">' +
        views.map((v) => '<button class="vt' + ((sp.activeView || 'front') === v ? ' on' : '') + '" data-view="' + v + '">' + (VN[v] || v) + '</button>').join('') +
        (views.length < 3 ? '<button class="vt add" data-addview="1" title="加一个侧视图">＋</button>' : '') +
        '</div>' : '<span class="board-level">房间平面 · 点家具进入</span>') +
        '<div class="canvas-actions"><button class="btn soft sm" data-add-storage="' + sp.id + '">＋ 放收纳</button>' +
        '<button class="btn primary sm" data-add-here="' + sp.id + '">＋ 放物品</button></div>' +
        (isStorageSpace ? '<button class="btn ghost sm" data-orient="1" title="横版 / 竖版">' + (sp.orient === 'v' ? '竖版' : '横版') + '</button>' +
        '<div class="shelf-layout-tools"><span>收纳格</span>' +
        '<button type="button" data-shelf-step="levels:-1" aria-label="减少一层">−</button><b>' + shelfLevels + ' 层</b><button type="button" data-shelf-step="levels:1" aria-label="增加一层">＋</button>' +
        '<button type="button" data-shelf-step="columns:-1" aria-label="减少一格">−</button><b>' + shelfColumns + ' 格</b><button type="button" data-shelf-step="columns:1" aria-label="增加一格">＋</button></div>' : '') +
        (!isStorageSpace && !rooms.length ? '<div class="shelf-layout-tools plan-size-tools"><span>画布大小</span>' +
        '<button type="button" data-plan-step="-1" aria-label="画布变小">−</button><button type="button" data-plan-step="1" aria-label="画布变大">＋</button></div>' : '') +
        '</div>'
      : '';

    const showPresets = !isStorageSpace && sp.type !== 'furniture';   // 收纳画布用统一的「放收纳」入口，不再混入家具快捷条
    const presetBar = !isHome && showPresets
      ? '<div class="preset-bar" id="presetBar">' +
        '<div class="pb-h"><b>拖一件家具到下面的白板上</b><span>拖不动就直接点一下</span></div>' +
        '<div class="pb-row">' +
        FURN_PRESETS.map(([n, ic]) =>
          '<button class="preset" draggable="true" data-preset="' + n + '" data-icon="' + ic + '">' +
          '<span class="ps-ic">' + ic + '</span><span class="ps-nm">' + n + '</span></button>').join('') +
        '</div></div>'
      : '';

    const html =
      '<div class="plan-titlebar">' +
      '  <nav class="crumb2"><a href="#/home">首页</a>' + util.icon('chev') + tree.map((s, i) =>
        i === tree.length - 1 ? '<b>' + esc(s.name) + '</b>' :
          '<a href="#/space/' + s.id + '">' + esc(s.name) + '</a>' + util.icon('chev')).join('') +
      '  </nav>' +
      '  <h1>' + esc(sp.name) + '</h1>' +
      '  <span class="sub">' + (rooms.length === kids.length && rooms.length
        ? rooms.length + ' 个房间 · ' : (rooms.length ? rooms.length + ' 个房间 · ' : '') + kids.length + ' 个空间 · ') +
        total + ' 件物品</span>' +
      '  <div class="tb-acts">' +
      '    <span class="undo-pair" id="undoPair" hidden>' +
      '      <button class="btn ghost icon-only" data-undo="1" title="撤销 (Ctrl+Z)" aria-label="撤销">' + util.icon('undo') + '</button>' +
      '      <button class="btn ghost icon-only" data-redo="1" title="重做 (Ctrl+Shift+Z)" aria-label="重做">' + util.icon('redo') + '</button>' +
      '    </span>' +
      (isHome ? '    <button class="btn ghost" data-add-child="' + sp.id + '">' + util.icon('plus') + '添加空间</button>' : '') +
      (isHome
        ? '    <button class="btn ghost" data-edit-plan="1">' + util.icon('edit') + '编辑平面图</button>' +
          '    <button class="btn ghost" data-floor="' + sp.id + '">' + util.icon('pin') + (hasBg ? '换平面图' : '上传平面图') + '</button>' +
          '    <button class="btn ghost" data-photo="' + sp.id + '">' + util.icon('cam') + '用照片重建</button>'
        : '') +
      '  </div>' +
      '  <span class="plan-status"></span>' +
      '</div>' +

      (canDraw
        ? '<div class="palette" id="palette" hidden>' +
          '<div class="palette-row">' +
          '<button class="tool-btn' + ('' === '') + '" data-tool="move">✥ 移动</button>' +
          '<button class="tool-btn" data-tool="erase">⌫ 橡皮</button>' +
          '<button class="tool-btn" data-tool="furn">＋ 家具</button>' +
          '</div>' +
          '<div class="palette-row">' +
          Object.keys(ROOM_TYPES).map((k) => {
            const t = ROOM_TYPES[k];
            return '<button class="room-btn" data-brush="' + k + '" style="--rc:' + t.fill + ';--rl:' + t.line + '">' +
              '<i></i>' + t.name + '</button>';
          }).join('') +
          '</div>' +
          '<div class="palette-hint">选一个房间在格子上拖一块（接着拖就是 L 形）；点「＋ 家具」再点画布可以放家具；双击名字改名；拖右边/下边的边框可以把画布加大。</div>' +
          '</div>'
        : '') +

      boardBar +
      /* 常放物品/常用收纳只在内部收纳空间（深度≥2，如衣柜）出现；
         宿舍这类房间层级不需要，占地方，小方 2026-12-04 要求删 */
      (isStorageSpace ? recoRow(sp) : '') +
      presetBar +
      (isHome ? '' : trayHTML) +
      '<div class="plan-scroll' + (isStorageSpace ? ' storage-scroll' : '') + (isHome ? ' paint-scroll' : '') + '">' + planHTML(sp, rooms, loose) + '</div>' +
      (isHome ? '<div class="plan-hint">← 左右滑动看整个户型 →</div>' : '') +
      usageRows(sp) +

      (isHome ? '' :
        '<details class="fold-panel direct-fold" data-foldpanel="direct">' +
        '<summary class="section-head fold-summary"><h2>直接放在这里</h2><span class="sub">' + direct.length + ' 件 · 可拖到上面的收纳处</span>' +
        '<span class="right fold-hint">物品清单 · 点开看</span></summary>' +
        '<div class="fold-add"><button class="btn soft sm" data-add-item="' + sp.id + '">＋ 记一件物品</button></div>' +
      (direct.length
        ? '<div class="items-grid">' + direct.map((it) =>
          '<div class="item-card' + (ctx.focus === it.id ? ' hl' : '') + '" data-item="' + it.id + '" draggable="true" data-drag-item="' + it.id + '">' +
          '<div class="ph">' + ui.thumb(it) + '</div>' +
          '<div class="bd"><b>' + esc(it.name) + '</b><small>' + esc(model.catPathText(it.catId)) + '</small></div>' +
          (it.qty > 1 ? '<span class="qty">×' + it.qty + '</span>' : '') +
          '</div>').join('') + '</div>'
        : '<div class="empty">这一层还没有直接放置的物品，东西一般收在下面的空间里。</div>') +
        '</details>');

    root.innerHTML = html;

    /* 第三级收纳页：整体包一层，手机端靠它做一屏布局；顺带生成分类颜色图例 */
    if (isStorageSpace) {
      const wrap = document.createElement('div');
      wrap.className = 'storage-wrap';
      /* 一屏原则＝收纳画布完整呈现：顺序为 标题→工具条→常放物品/
         常用收纳→画布→图例→托盘，画布高度由 CSS 按屏高扣掉上方
         固定区计算，保证上方内容加画布一屏看全；折叠清单不进包 */
      const kids = Array.from(root.childNodes);
      const byClass = (cls) => kids.find((n) => n.nodeType === 1 && n.classList && n.classList.contains(cls));
      ['plan-titlebar', 'board-bar', 'quick-presets', 'plan-scroll', 'tray'].forEach((cls) => {
        const n = byClass(cls);
        if (n) wrap.appendChild(n);
      });
      if (root.firstChild) root.insertBefore(wrap, root.firstChild);
      else root.appendChild(wrap);
      const seen = new Map();
      model.itemsIn(id, true).forEach((it) => {
        const p = model.catPath(it.catId);
        if (!p.length) return;
        const c = catColorOf(it);
        if (c && !seen.has(p[0].name)) seen.set(p[0].name, c);
      });
      if (seen.size) {
        const ps = wrap.querySelector('.plan-scroll');
        if (ps) ps.insertAdjacentHTML('afterend',
          '<div class="cat-legend"><span class="cl-t">分类颜色</span>' +
          Array.from(seen, ([n, c]) => '<span class="cl-i"><i style="border-color:' + c + ';background:' + c + '"></i>' + esc(n) + '</span>').join('') +
          '</div>');
      }
    }

    const planEl = root.querySelector('#plan');
    const paletteEl = root.querySelector('#palette');

    /* 房间画布（第二级）：画布大小步进——高度存 gridRows，手机端 CSS 按 --plan-h 呈现并封顶 */
    if (!isHome && !isStorageSpace && planEl && planEl.classList.contains('canvas')) {
      const applyPlanH = () => {
        const r = util.clamp(Number(sp.gridRows) || 14, 6, 24);
        planEl.style.setProperty('--plan-h', Math.round(r * 30) + 'px');
      };
      applyPlanH();
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-plan-step]');
        if (!b) return;
        const r = util.clamp((Number(sp.gridRows) || 14) + Number(b.dataset.planStep) * 2, 6, 24);
        sp.gridRows = r;
        store.upsert('spaces', Object.assign({}, sp, { gridRows: r }));
        applyPlanH();
      }, { signal: ctx.signal });

      /* 客户需求（2026-12-04）：白板底部加拖动把手，上下拖直接调
         白板大小，手机电脑都能用；与「画布大小」步进共用 gridRows */
      const scrollWrap = planEl.closest('.plan-scroll');
      if (scrollWrap && !root.querySelector('.plan-drag')) {
        scrollWrap.insertAdjacentHTML('afterend',
          '<div class="plan-drag" aria-label="拖动调整白板大小"><span class="pd-grip"></span><span>↕ 拖动调整白板大小</span></div>');
        const handle = root.querySelector('.plan-drag');
        let pd = null;
        handle.addEventListener('pointerdown', (ev) => {
          pd = { y: ev.clientY, rows: util.clamp(Number(sp.gridRows) || 14, 6, 24) };
          try { handle.setPointerCapture(ev.pointerId); } catch (err) { }
          ev.preventDefault();
        });
        handle.addEventListener('pointermove', (ev) => {
          if (!pd) return;
          const r = util.clamp(Math.round(pd.rows + (ev.clientY - pd.y) / 30), 6, 24);
          if (r !== Number(sp.gridRows)) {
            sp.gridRows = r;
            applyPlanH();
            const cols = (planEl.style.getPropertyValue('--cols') || '12').trim();
            planEl.style.aspectRatio = cols + '/' + r;
          }
        });
        const pdEnd = () => {
          if (!pd) return;
          pd = null;
          store.upsert('spaces', Object.assign({}, sp, { gridRows: util.clamp(Number(sp.gridRows) || 14, 6, 24) }));
          status(root, '白板大小已保存');
        };
        handle.addEventListener('pointerup', pdEnd);
        handle.addEventListener('pointercancel', pdEnd);
      }
    }

    /* 把自动排出来的格子写回数据，撤销才准 */
    if (canDraw && rooms.length) {
      const B = buildPlan(rooms, util.clamp(Number(sp.gridCols) || COLS, 6, 24));
      B.list.forEach((p) => {
        const now = p.cells.map((c) => key(c[0], c[1])).sort().join('|');
        const old = Array.isArray(p.r.cells) ? p.r.cells.slice().sort().join('|') : '';
        if (now !== old) {
          store.upsert('spaces', Object.assign({}, p.r, { cells: p.cells.map((c) => key(c[0], c[1])) }));
        }
      });
    }
    histOf(sp.id);
    commitHistory(sp.id);
    bindFurnitureDrag();
    bindItemChips();
    bindDividers();
    bindPresets();   // 家具随时都能拖，不用先进编辑模式   // 上传平面图 / 改名这类外部改动也进历史

    if (ctx.focus) {
      const el = root.querySelector('[data-item="' + ctx.focus + '"]');
      if (el) {
        /* 被定位的物品可能在默认折叠的清单里：先把那块面板展开再滚过去 */
        const panel = el.closest('details.fold-panel');
        if (panel) panel.open = true;
        setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 160);
      }
    }

    /* ---------- 撤销 / 重做 ---------- */
    function updateUndoUI() {
      const h = histOf(sp.id);
      const u = root.querySelector('[data-undo]');
      const r2 = root.querySelector('[data-redo]');
      if (u) u.disabled = !h.past.length;
      if (r2) r2.disabled = !h.future.length;
      const pair = root.querySelector('#undoPair');
      if (pair) pair.hidden = !(planEl && planEl.classList.contains('editing'));
    }

    async function doUndo() {
      const h = histOf(sp.id);
      if (!h.past.length) return;
      const prev = h.past.pop();
      h.future.push(h.current);
      h.current = prev;
      await applySnap(sp.id, prev);
      MTW._keepEdit = sp.id;
      MTW.render();
      ui.toast('回到上一步', { duration: 1300 });
    }

    async function doRedo() {
      const h = histOf(sp.id);
      if (!h.future.length) return;
      const next = h.future.pop();
      h.past.push(h.current);
      h.current = next;
      await applySnap(sp.id, next);
      MTW._keepEdit = sp.id;
      MTW.render();
    }

    document.addEventListener('keydown', (e) => {
      if (!planEl || !planEl.classList.contains('editing')) return;
      const k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey)) return;
      if (k !== 'z' && k !== 'y') return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) doRedo(); else doUndo();
    }, { signal: ctx.signal });

    const isEditing = () => !!(planEl && planEl.classList.contains('editing'));
    const tool = () => (MTW._planTool || 'move');

    /* ---------- 点击 ---------- */
    root.addEventListener('click', async (e) => {
      if (root.dataset.dragged === '1') return;
      const canvasItem = e.target.closest('[data-ichip]');
      if (canvasItem) {
        e.stopPropagation();
        if (e.target.closest('[data-rsz]')) return;
        if (!MTW._carry) ui.itemDetail(canvasItem.dataset.ichip);
        return;
      }
      if (e.target.closest('[data-add-child]')) return MTW.actions.addSpace(sp.id);
      if (e.target.closest('[data-add-storage]')) return MTW.actions.addSpace(sp.id, { type: 'container' });
      if (e.target.closest('[data-floor]')) return MTW.room.uploadFloorplan(sp.id);
      if (e.target.closest('[data-photo]')) return MTW.room.openWizard(sp.id);
      if (e.target.closest('[data-add-item]')) return ui.itemForm({ presetSpaceId: sp.id, onDone: () => MTW.render() });
      if (e.target.closest('[data-edit-plan]')) return toggleEdit();
      if (e.target.closest('[data-undo]')) { await doUndo(); return; }
      if (e.target.closest('[data-redo]')) { await doRedo(); return; }

      const tb = e.target.closest('[data-tool]');
      if (tb) {
        MTW._planTool = tb.dataset.tool;
        MTW._planBrush = '';
        refreshPalette();
        return;
      }
      const rb = e.target.closest('[data-brush]');
      if (rb) {
        MTW._planTool = 'brush';
        MTW._planBrush = rb.dataset.brush;
        refreshPalette();
        return;
      }

      /* 托盘里点一下 = 拿起这件物品，再点家具就放进去 */
      const ti = e.target.closest('[data-tray]');
      if (ti) {
        const it = model.item(ti.dataset.tray);
        if (!it) return;
        if (MTW._carry && MTW._carry.id === it.id) { setCarry(null); return; }
        setCarry(it);
        return;
      }
      if (MTW._carry) {
        const tgt = e.target.closest('[data-drop-space]');
        if (tgt) {
          const dest = model.space(tgt.dataset.dropSpace);
          const carried = MTW._carry;
          setCarry(null);
          if (dest && dest.id !== carried.spaceId) {
            model.moveItem(carried.id, dest.id).then(() => {
              MTW.render();
              ui.toast('「' + carried.name + '」放进「' + dest.name + '」了', { duration: 1800 });
            });
          } else if (dest) {
            ui.toast('它已经在「' + dest.name + '」里了');
          }
          return;
        }
      }

      const vb = e.target.closest('[data-view]');
      if (vb) { MTW._view = vb.dataset.view; return store.upsert('spaces', Object.assign({}, sp, { activeView: vb.dataset.view })).then(() => MTW.render()); }
      if (e.target.closest('[data-addview]')) {
        const cur = sp.views || ['front'];
        const next = ['front', 'left', 'right'].filter((v) => cur.indexOf(v) < 0);
        if (!next.length) return;
        const nv = Object.assign({}, sp, { views: cur.concat([next[0]]), activeView: next[0] });
        MTW._view = next[0];
        return store.upsert('spaces', nv).then(() => MTW.render());
      }
      if (e.target.closest('[data-add-here]')) return addItemHere();
      const customQuick = e.target.closest('[data-custom-quick]');
      if (customQuick) return openCustomQuickPreset(customQuick.dataset.customQuick);
      const quickItem = e.target.closest('[data-quick-item]');
      if (quickItem) return addQuickItem(quickItem.dataset.quickItem, quickItem.dataset.icon || '📦');
      const quickStorage = e.target.closest('[data-quick-storage]');
      if (quickStorage) return addQuickStorage(quickStorage.dataset.quickStorage, quickStorage.dataset.icon || '📦');
      const shelfStep = e.target.closest('[data-shelf-step]');
      if (shelfStep) {
        const [key, delta] = shelfStep.dataset.shelfStep.split(':');
        const current = model.space(sp.id);
        const layout = Object.assign({ levels: 1, columns: 1 }, current.shelfGrid || {});
        layout[key] = util.clamp((Number(layout[key]) || 1) + Number(delta), 1, 6);
        return store.upsert('spaces', Object.assign({}, current, { shelfGrid: layout })).then(() => MTW.render());
      }
      if (e.target.closest('[data-orient]')) {
        const cur = MTW.model.space(sp.id);
        const next = cur.orient === 'v' ? 'h' : 'v';
        return store.upsert('spaces', Object.assign({}, cur, { orient: next })).then(() => MTW.render());
      }
      const ad = e.target.closest('[data-adddiv]');
      if (ad) {
        const cur = MTW.model.space(sp.id);
        const list = (cur.divs || []).slice();
        const n = list.filter((d) => d.dir === ad.dataset.adddiv).length;
        list.push({ id: 'dv' + Date.now().toString(36), dir: ad.dataset.adddiv, at: util.clamp(0.28 + n * 0.22, 0.1, 0.9) });
        return store.upsert('spaces', Object.assign({}, cur, { divs: list })).then(() => MTW.render());
      }
      const f = e.target.closest('[data-furn]');
      if (f) {
        /* 平面图上的家具胶囊：浏览模式单击直达这个空间，不再先弹两层面板；
           编辑模式（以及平面图之外的列表入口）保持原来的空间面板行为 */
        if (planEl && planEl.contains(f) && !isEditing()) {
          location.hash = '#/space/' + f.dataset.furn;
          return;
        }
        return openSpaceSheet(f.dataset.furn);
      }

      /* 房间名称标签盖在格子中央：浏览模式点它也要能进房间（编辑模式留给双击改名） */
      const lb = e.target.closest('[data-label]');
      if (lb && !isEditing()) {
        location.hash = '#/space/' + lb.dataset.label;
        return;
      }

      const cell = e.target.closest('.pcell');
      if (cell && !isEditing()) {
        location.hash = '#/space/' + cell.dataset.room;
        return;
      }
      if (e.target.closest('[data-planempty]') || e.target === planEl) {
        if (isEditing()) return;
        if (!isHome) return;
        return emptySheet();
      }
      const it = e.target.closest('[data-item]');
      if (it) return ui.itemDetail(it.dataset.item);
      const dr = e.target.closest('[data-row]');
      if (dr) return openSpaceSheet(dr.dataset.row);
    }, { signal: ctx.signal });

    /* 双击名字 → 改名 */
    root.addEventListener('dblclick', (e) => {
      if (!root.querySelector('#plan') || !root.querySelector('#plan').classList.contains('editing')) return;
      const nm = e.target.closest('[data-rename]');
      if (!nm) return;
      e.preventDefault();
      startRename(nm.dataset.rename, nm);
    }, { signal: ctx.signal });

    /* 手上拿着某件物品：点托盘拿起，点家具放下 */
    function setCarry(item) {
      MTW._carry = item ? { id: item.id, name: item.name, spaceId: item.spaceId } : null;
      const plan = root.querySelector('#plan');
      root.querySelectorAll('[data-tray]').forEach((b) => b.classList.toggle('on', !!item && b.dataset.tray === item.id));
      if (plan) plan.classList.toggle('carrying', !!item);
      let bar = root.querySelector('#carryBar');
      if (item) {
        if (!bar) {
          bar = document.createElement('div');
          bar.id = 'carryBar';
          bar.className = 'carry-bar';
          bar.innerHTML = '<span class="cb-ic"></span><span class="cb-tx"></span><button class="cb-x" type="button">取消</button>';
          root.appendChild(bar);
          bar.querySelector('.cb-x').addEventListener('click', (ev) => { ev.stopPropagation(); setCarry(null); });
        }
        bar.querySelector('.cb-ic').innerHTML = ui.thumb(item);
        bar.querySelector('.cb-tx').textContent = '拿着「' + item.name + '」· 点图上的家具放进去';
      } else if (bar) {
        bar.remove();
      }
    }

    function refreshPalette() {
      if (!paletteEl) return;
      paletteEl.querySelectorAll('[data-tool]').forEach((b) => {
        b.classList.toggle('on', tool() === b.dataset.tool);
      });
      paletteEl.querySelectorAll('[data-brush]').forEach((b) => {
        b.classList.toggle('on', tool() === 'brush' && MTW._planBrush === b.dataset.brush);
      });
      if (planEl) planEl.dataset.tool = tool();
    }

    /* ---------- 右键 / 长按：问一句再删 ---------- */
    ui.bindQuickDelete(root, (el) => {
      if (!el || !el.closest) return null;
      const f = el.closest('[data-furn]');
      if (f) { const s = model.space(f.dataset.furn); return s ? { kind: 'space', id: s.id, name: s.name } : null; }
      const cell = el.closest('.pcell');
      if (cell) { const s = model.space(cell.dataset.room); return s ? { kind: 'space', id: s.id, name: s.name } : null; }
      const lb = el.closest('[data-label]');
      if (lb) { const s = model.space(lb.dataset.label); return s ? { kind: 'space', id: s.id, name: s.name } : null; }
      const it = el.closest('[data-item]');
      if (it) { const x = model.item(it.dataset.item); return x ? { kind: 'item', id: x.id, name: x.name } : null; }
      const tr = el.closest('[data-tray]');
      if (tr) { const x = model.item(tr.dataset.tray); return x ? { kind: 'item', id: x.id, name: x.name } : null; }
      return null;
    }, (hit, how) => {
      const del = () => (hit.kind === 'item' ? ui.deleteItemNow(hit.id) : deleteSpaceNow(hit.id));
      ui.confirmDelete(hit, del);
    }, ctx.signal);

    /* ---------- 面板 ---------- */
    function emptySheet() {
      ui.modal({
        title: '平面图',
        body: '<p class="modal-sub">点空白处可以改这张平面图，或者往里面加一个房间 / 家具。</p>' +
          '<div class="sheet-list">' +
          '<button class="sheet-row" data-a="edit"><span class="si">✏️</span><span class="st"><b>编辑平面图</b><small>画房间、拖位置、改名字</small></span><span class="sc">›</span></button>' +
          '<button class="sheet-row" data-a="add"><span class="si">＋</span><span class="st"><b>添加空间</b><small>房间、家具或收纳位</small></span><span class="sc">›</span></button>' +
          '<button class="sheet-row" data-a="photo"><span class="si">📷</span><span class="st"><b>用照片重建</b><small>拍一张房间照片，自动摆出家具</small></span><span class="sc">›</span></button>' +
          '<button class="sheet-row" data-a="floor"><span class="si">🗺️</span><span class="st"><b>上传自己的平面图</b><small>手绘或户型图都行（也可以撤销）</small></span><span class="sc">›</span></button>' +
          '</div>',
        actions: [{ label: '关闭', kind: 'ghost' }],
        onMount: (r, close) => {
          r.querySelectorAll('[data-a]').forEach((b) => {
            b.onclick = () => {
              close();
              const a = b.dataset.a;
              if (a === 'edit') toggleEdit();
              if (a === 'add') MTW.actions.addSpace(sp.id);
              if (a === 'photo') MTW.room.openWizard(sp.id);
              if (a === 'floor') MTW.room.uploadFloorplan(sp.id);
            };
          });
        },
      });
    }

    function openSpaceSheet(sid) {
      const s = model.space(sid);
      if (!s) return;
      const n = model.countIn(sid);
      ui.modal({
        title: s.name,
        body: '<div class="space-sheet">' +
          '<div class="ss-top"><span class="ss-ic">' + esc(s.icon || '📦') + '</span>' +
          '<div><b>' + esc(s.name) + '</b><small>' + (TYPE_LABEL[s.type] || '空间') + ' · ' + n + ' 件物品</small></div></div>' +
          '<div class="ss-path">' + esc(model.pathText(sid)) + '</div>' +
          '<div class="ss-acts">' +
          '<button class="btn primary" data-do="open">' + util.icon('box') + '进去看看</button>' +
          '<button class="btn ghost" data-do="edit">' + util.icon('edit') + '编辑信息</button>' +
          '<button class="btn ghost" data-do="move">换个房间</button>' +
          '<button class="btn ghost" data-do="child">＋ 加子空间</button>' +
          '<button class="btn danger" data-do="del">删除</button>' +
          '</div></div>',
        actions: [{ label: '关闭', kind: 'ghost' }],
        onMount: (r, close) => {
          r.querySelectorAll('[data-do]').forEach((b) => {
            b.onclick = () => {
              const d = b.dataset.do;
              close();
              if (d === 'open') {
                const target = model.space(sid);
                if (isRoom(target) || !target.parentId) location.hash = '#/space/' + sid;
                else MTW.room.openBoard(sid);
              }
              if (d === 'edit') editSpace(model.space(sid));
              if (d === 'child') MTW.actions.addSpace(sid);
              if (d === 'del') deleteSpaceNow(sid);
              if (d === 'move') {
                ui.pickSpace({
                  title: '换到哪个房间', currentId: s.parentId,
                  onPick: async (pid) => {
                    if (pid === sid) return;
                    await store.upsert('spaces', Object.assign({}, model.space(sid), { parentId: pid, cells: null, gw: 0, gh: 0, fx: null, fy: null }));
                    MTW.render();
                  },
                });
              }
            };
          });
        },
      });
    }

    /* ---------- 删除空间（带撤销） ---------- */
    async function deleteSpaceNow(sid) {
      const target = model.space(sid);
      if (!target) return;
      const tree = [target].concat(model.descendants(sid));
      const ids = tree.map((s) => s.id);
      const snapshot = tree.map((s) => Object.assign({}, s));
      const touched = store.list('items')
        .filter((it) => ids.indexOf(it.spaceId) >= 0)
        .map((it) => ({ id: it.id, spaceId: it.spaceId }));
      await model.removeSpace(sid);
      if (MTW.render) MTW.render();
      ui.toast('已删除「' + target.name + '」', {
        action: '撤销', duration: 8000,
        onAction: async () => {
          for (const s of snapshot) await store.upsert('spaces', s);
          for (const it of touched) {
            const cur = model.item(it.id);
            if (cur) await store.upsert('items', Object.assign({}, cur, { spaceId: it.spaceId }));
          }
          if (MTW.render) MTW.render();
        },
      });
    }

    /* ---------- 改名 ---------- */
    function startRename(sid, anchor) {
      const s = model.space(sid);
      if (!s || !anchor) return;
      const old = s.name;
      const input = document.createElement('input');
      input.className = 'pl-input';
      input.value = old;
      input.maxLength = 12;
      anchor.replaceWith(input);
      input.focus(); input.select();

      let done = false;
      const finish = async (save) => {
        if (done) return;
        done = true;
        const v = input.value.trim();
        MTW._keepEdit = sp.id;
        if (save && v && v !== old) {
          await store.upsert('spaces', Object.assign({}, model.space(sid), { name: v }));
          if (isRoom(model.space(sid))) {
            const t = Object.keys(ROOM_TYPES).find((k) => ROOM_TYPES[k].name === v);
            if (t) await store.upsert('spaces', Object.assign({}, model.space(sid), { roomType: t }));
          }
        }
        MTW.render();
      };
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
        if (ev.key === 'Escape') finish(false);
      });
      input.addEventListener('blur', () => finish(true));
    }

    /* ---------- 编辑平面图 ---------- */
    async function toggleEdit(silent) {
      if (!planEl) return;
      const on = !planEl.classList.contains('editing');
      planEl.classList.toggle('editing', on);
      document.querySelectorAll('[data-edit-plan]').forEach((b) => {
        b.classList.toggle('on', on);
        b.innerHTML = util.icon('edit') + (on ? '完成' : '编辑平面图');
      });
      if (paletteEl) paletteEl.hidden = !on;
      const pair = root.querySelector('#undoPair');
      if (pair) pair.hidden = !on;
      refreshPalette();
      updateUndoUI();

      if (on) {
        if (canDraw) bindPainter();
        bindFurnitureDrag();
        bindGrow();
        if (!silent) {
          ui.toast(canDraw ? '选个房间拖一块出来，双击名字可以改' : '拖动家具，把它摆到你想要的位置', { duration: 2800 });
        }
      } else {
        status(root, '已保存');
      }
    }

    /* ---------- 画房间 ---------- */
    function bindPainter() {
      if (!planEl || planEl.dataset.bound === '1') return;
      planEl.dataset.bound = '1';

      const brushEl = root.querySelector('#brush');
      const cols = () => Number(planEl.dataset.cols) || COLS;
      const rows = () => Number(planEl.dataset.rows) || MIN_ROWS;
      const cellAt = (ev) => {
        const r = planEl.getBoundingClientRect();
        const x = Math.floor(((ev.clientX - r.left) / r.width) * cols());
        const y = Math.floor(((ev.clientY - r.top) / r.height) * rows());
        if (x < 0 || y < 0 || x >= cols() || y >= rows()) return null;
        return { x, y, r };
      };
      const roomAt = (x, y) => {
        const el = planEl.querySelector('.pcell[data-x="' + x + '"][data-y="' + y + '"]');
        return el ? model.space(el.dataset.room) : null;
      };

      let drag = null;

      planEl.addEventListener('pointerdown', (ev) => {
        if (!isEditing()) return;
        if (ev.button === 2) return;
        if (ev.target.closest('.pchip')) return;
        const c = cellAt(ev);
        if (!c) return;
        const t = tool();
        if (t === 'move') {
          const room = roomAt(c.x, c.y);
          if (!room) {
            /* 移动工具下拖空白处 = 平移看整张图（超宽户型左右划，v54） */
            const sc = planEl.closest('.plan-scroll');
            if (!sc) return;
            drag = { kind: 'pan', sx: ev.clientX, sy: ev.clientY, sl: sc.scrollLeft, st: sc.scrollTop, sc, moved: false };
          } else {
            drag = { kind: 'move', room, sx: c.x, sy: c.y, moved: false };
          }
        } else if (t === 'erase') {
          drag = { kind: 'erase', x0: c.x, y0: c.y, x1: c.x, y1: c.y, moved: false };
        } else if (t === 'brush') {
          const room = roomAt(c.x, c.y);
          drag = { kind: 'brush', type: MTW._planBrush || 'living', x0: c.x, y0: c.y, x1: c.x, y1: c.y, room, moved: false };
        }
        if (!drag) return;
        try { planEl.setPointerCapture(ev.pointerId); } catch (err) { }
        ev.preventDefault();
      });

      planEl.addEventListener('pointermove', (ev) => {
        if (!drag) return;
        if (drag.kind === 'pan') {
          const dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy;
          if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
          drag.sc.scrollLeft = drag.sl - dx;
          drag.sc.scrollTop = drag.st - dy;
          return;
        }
        const c = cellAt(ev);
        if (!c) return;
        drag.moved = true;
        if (drag.kind === 'move') {
          const dx = c.x - drag.sx, dy = c.y - drag.sy;
          drag.dx = dx; drag.dy = dy;
          planEl.querySelectorAll('.pcell[data-room="' + drag.room.id + '"]').forEach((el) => {
            el.style.transform = 'translate(' + (dx * 100) + '%,' + (dy * 100) + '%)';
          });
          return;
        }
        drag.x1 = c.x; drag.y1 = c.y;
        const x0 = Math.min(drag.x0, c.x), x1 = Math.max(drag.x0, c.x);
        const y0 = Math.min(drag.y0, c.y), y1 = Math.max(drag.y0, c.y);
        if (brushEl) {
          brushEl.hidden = false;
          brushEl.style.left = (x0 * (100 / cols())) + '%';
          brushEl.style.top = (y0 * (100 / rows())) + '%';
          brushEl.style.width = ((x1 - x0 + 1) * (100 / cols())) + '%';
          brushEl.style.height = ((y1 - y0 + 1) * (100 / rows())) + '%';
        }
      });

      planEl.addEventListener('pointerup', async () => {
        if (!drag) return;
        const d = drag; drag = null;
        if (brushEl) brushEl.hidden = true;
        planEl.querySelectorAll('.pcell').forEach((el) => { el.style.transform = ''; });
        root.dataset.dragged = '1';
        setTimeout(() => { delete root.dataset.dragged; }, 90);
        if (d.kind === 'pan') return;
        if (!d.moved && d.kind !== 'brush') return;

        const x0 = Math.min(d.x0, d.x1 == null ? d.x0 : d.x1);
        const x1 = Math.max(d.x0, d.x1 == null ? d.x0 : d.x1);
        const y0 = Math.min(d.y0, d.y1 == null ? d.y0 : d.y1);
        const y1 = Math.max(d.y0, d.y1 == null ? d.y0 : d.y1);

        if (d.kind === 'move') {
          if (!d.dx && !d.dy) return;
          const cells = cellsOf(d.room) || [];
          const occupied = new Set();
          rooms.forEach((r) => {
            if (r.id === d.room.id) return;
            (cellsOf(r) || []).forEach((c) => occupied.add(key(c[0], c[1])));
          });
          const moved = cells.map(([x, y]) => [x + d.dx, y + d.dy]);
          const bad = moved.some(([x, y]) => x < 0 || y < 0 || x >= cols() || occupied.has(key(x, y)));
          if (bad) { status(root, '那里放不下'); MTW._keepEdit = sp.id; MTW.render(); return; }
          await store.upsert('spaces', Object.assign({}, model.space(d.room.id), { cells: moved.map(([x, y]) => key(x, y)) }));
          commitHistory(sp.id);
          status(root, '已保存');
          MTW._keepEdit = sp.id;
          MTW.render();
          return;
        }

        if (d.kind === 'erase') {
          let changed = false;
          for (let x = x0; x <= x1; x++) {
            for (let y = y0; y <= y1; y++) {
              const room = roomAt(x, y);
              if (!room) continue;
              const cells = (cellsOf(room) || []).filter(([cx, cy]) => !(cx === x && cy === y));
              if (!cells.length) {
                await model.removeSpace(room.id);
                changed = true;
              } else {
                await store.upsert('spaces', Object.assign({}, model.space(room.id), { cells: cells.map(([cx, cy]) => key(cx, cy)) }));
                changed = true;
              }
            }
          }
          if (!changed) return;
          commitHistory(sp.id);
          MTW._keepEdit = sp.id;
          MTW.render();
          return;
        }

        /* brush */
        const type = ROOM_TYPES[d.type] ? d.type : 'living';
        const target = d.room && (d.room.roomType === type || !d.room.roomType) ? d.room : null;
        if (target) {
          const have = new Set((cellsOf(target) || []).map(([x, y]) => key(x, y)));
          const occupiedByOthers = new Set();
          rooms.forEach((r) => {
            if (r.id === target.id) return;
            (cellsOf(r) || []).forEach((c) => occupiedByOthers.add(key(c[0], c[1])));
          });
          const add = [];
          for (let x = x0; x <= x1; x++) {
            for (let y = y0; y <= y1; y++) {
              if (have.has(key(x, y)) || occupiedByOthers.has(key(x, y))) continue;
              add.push(key(x, y));
            }
          }
          if (!add.length) return;
          await store.upsert('spaces', Object.assign({}, model.space(target.id), {
            cells: Array.from(have).concat(add),
          }));
          commitHistory(sp.id);
          MTW._keepEdit = sp.id;
          MTW.render();
          return;
        }

        // 新建一块
        const free = [];
        for (let x = x0; x <= x1; x++) {
          for (let y = y0; y <= y1; y++) if (!roomAt(x, y)) free.push(key(x, y));
        }
        if (!free.length) return;
        const t = ROOM_TYPES[type];
        const created = model.addSpace(sp.id, t.name, 'room', t.icon);
        await store.upsert('spaces', Object.assign({}, created, { cells: free, roomType: type }));
        commitHistory(sp.id);
        MTW._keepEdit = sp.id;
        MTW.render();
        // 画好就让人起名字
        setTimeout(() => {
          const nm = root.querySelector('[data-rename="' + created.id + '"]');
          if (nm) startRename(created.id, nm);
        }, 60);
      });

      /* 「＋ 家具」工具：点哪儿就在哪儿放一个家具 */
      planEl.addEventListener('click', (ev) => {
        if (!isEditing() || tool() !== 'furn') return;
        if (ev.target.closest('.pchip') || ev.target.closest('[data-grow]')) return;
        const box = planEl.getBoundingClientRect();
        const px = util.clamp(Math.round(((ev.clientX - box.left) / box.width) * 100), 2, 98);
        const py = util.clamp(Math.round(((ev.clientY - box.top) / box.height) * 100), 2, 98);
        const pc = ev.target.closest('.pcell');
        ev.stopPropagation();
        MTW.actions.addSpace(pc ? pc.dataset.room : sp.id, { px, py, keepEdit: true });
      });

      planEl.addEventListener('pointercancel', () => {
        drag = null;
        if (brushEl) brushEl.hidden = true;
        planEl.querySelectorAll('.pcell').forEach((el) => { el.style.transform = ''; });
      });
    }

    /* ---------- 上传平面图后：拖家具 ---------- */
    function bindFurnitureDrag() {
      if (!planEl) return;
      planEl.querySelectorAll('.pchip').forEach((el) => {
        if (el.dataset.dragbound === '1') return;
        el.dataset.dragbound = '1';
        const fid = el.dataset.furn;
        let drag = null;
        let hold = null, heldFired = false;
        el.addEventListener('pointerdown', (ev) => {
          if (ev.button === 2) return;
          const box = el.closest('.furnbox') || planEl;
          const br = box.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          drag = {
            br, moved: false,
            dx: ev.clientX - (r.left + r.width / 2),
            dy: ev.clientY - (r.top + r.height / 2),
            sx: ev.clientX, sy: ev.clientY,
          };
          try { el.setPointerCapture(ev.pointerId); } catch (err) { }
          /* 手机长按删除：本元素的 pointerdown 会 stopPropagation，
             全局的 bindQuickDelete 收不到，所以这里自己计时。
             按住 800ms 不动 → 弹删除确认（和右键同一套流程）。
             阈值从 560 放宽到 800，让「点一下进页」和「长按删除」
             彻底分开；计时在 end 里松手即清（以前不清，慢一点的
             点击会在进页之后又弹出删除确认，就是用户报的怪 bug）。 */
          if (ev.pointerType !== 'mouse') {
            if (hold) clearTimeout(hold);
            hold = setTimeout(() => {
              hold = null; heldFired = true; drag = null;
              try { if (navigator.vibrate) navigator.vibrate(12); } catch (err) { }
              const s = model.space(fid);
              if (s) ui.confirmDelete({ kind: 'space', id: fid, name: s.name }, () => deleteSpaceNow(fid));
            }, 800);
          }
          ev.stopPropagation();
        });
        el.addEventListener('pointermove', (ev) => {
          if (!drag) return;
          if (!drag.moved && Math.abs(ev.clientX - drag.sx) + Math.abs(ev.clientY - drag.sy) < 4) return;
          drag.moved = true;
          if (hold) { clearTimeout(hold); hold = null; }
          el.classList.add('active');
          el.classList.remove('auto');
          const x = util.clamp(((ev.clientX - drag.dx - drag.br.left) / drag.br.width) * 100, 2, 98);
          const y = util.clamp(((ev.clientY - drag.dy - drag.br.top) / drag.br.height) * 100, 2, 98);
          drag.x = x; drag.y = y;
          el.style.left = x + '%'; el.style.top = y + '%';
        });
        const end = async () => {
          /* 松手先掐长按计时：以前这里不清，按得稍慢（超过阈值）
             或进页之后计时到点，都会再弹一次删除确认。 */
          if (hold) { clearTimeout(hold); hold = null; }
          if (!drag) return;
          const d = drag; drag = null;
          el.classList.remove('active');
          if (!d.moved) {
            // Pointer capture can swallow the browser's synthesized click on touch devices.
            // Navigate here on a tap so every furniture chip reliably opens its contents.
            if (!MTW._carry && !isEditing()) {
              /* 导航前置拖拽标记 400ms：吞掉随后到来的 click，
                 免得它落到重渲染后的新页面元素上造成二次乱跳
                 （用户报的「点家具跳到别的空间」）。 */
              root.dataset.dragged = '1';
              setTimeout(() => { delete root.dataset.dragged; }, 400);
              location.hash = '#/space/' + fid;
            }
            return;
          }
          root.dataset.dragged = '1';
          setTimeout(() => { delete root.dataset.dragged; }, 120);
          const s2 = model.space(fid);
          if (!s2) return;
          await store.upsert('spaces', Object.assign({}, s2, { px: Math.round(d.x), py: Math.round(d.y) }));
          commitHistory(sp.id);
          updateUndoUI();
          status(root, '已保存');
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
        const grip = el.querySelector('[data-furn-rsz]');
        if (grip) {
          let resize = null;
          grip.addEventListener('pointerdown', (ev) => {
            const host = el.closest('.furnbox') || planEl;
            const hb = host.getBoundingClientRect(), eb = el.getBoundingClientRect();
            resize = { hb, sx: ev.clientX, sy: ev.clientY,
              w: eb.width / hb.width * 100, h: eb.height / hb.height * 100 };
            try { grip.setPointerCapture(ev.pointerId); } catch (e) {}
            ev.preventDefault(); ev.stopPropagation();
          });
          grip.addEventListener('pointermove', (ev) => {
            if (!resize) return;
            const fw = util.clamp(resize.w + (ev.clientX - resize.sx) / resize.hb.width * 100, 8, 80);
            const fh = util.clamp(resize.h + (ev.clientY - resize.sy) / resize.hb.height * 100, 8, 80);
            el.style.width = fw + '%'; el.style.height = fh + '%';
            resize.next = { fw: Math.round(fw * 10) / 10, fh: Math.round(fh * 10) / 10 };
          });
          const saveResize = async () => {
            if (!resize) return;
            const next = resize.next; resize = null;
            if (!next) return;
            const current = model.space(fid);
            if (current) { await store.upsert('spaces', Object.assign({}, current, next)); commitHistory(sp.id); status(root, '大小已保存'); }
          };
          grip.addEventListener('pointerup', saveResize);
          grip.addEventListener('pointercancel', saveResize);
        }
      });
    }

    /* 往当前视图里放一件东西 */
    function addItemHere() {
      const before = model.itemsIn(sp.id, false).map((i) => i.id);
      const v = sp.activeView || 'front';
      ui.itemForm({
        presetSpaceId: sp.id,
        onDone: async () => {
          if (v !== 'front') {
            const fresh = model.itemsIn(sp.id, false).filter((i) => before.indexOf(i.id) < 0);
            for (const it of fresh) {
              await store.upsert('items', Object.assign({}, it, { view: v }));
            }
          }
          MTW.render();
        },
      });
    }

    async function addQuickItem(name, icon) {
      const suggested = model.classify(name);
      const catId = suggested ? model.ensureCatPath(suggested.path) : '';
      await model.saveItem({
        name, emoji: icon, photo: '', catId, spaceId: sp.id, qty: 1, unit: '个',
        freq: 'normal', scenes: [], notes: '', view: sp.activeView || 'front',
      });
      MTW.render();
      ui.toast('已放入「' + name + '」');
    }

    async function addQuickStorage(name, icon) {
      const child = model.addSpace(sp.id, name, 'container', icon);
      await store.save('spaces');
      location.hash = '#/space/' + child.id;
    }

    function openCustomQuickPreset(type) {
      const label = type === 'item' ? '物品' : '收纳';
      const options = QUICK_ICONS.map((ic) => '<option value="' + esc(ic) + '">' + esc(ic) + '</option>').join('');
      ui.modal({
        title: '自定义常用' + label,
        body: '<div class="form-grid"><div class="field full"><label>名称 <span class="req">*</span></label>' +
          '<input class="input" id="quick-name" maxlength="24" placeholder="例如：换季衣物"></div>' +
          '<div class="field full"><label>选择图标</label><select class="select" id="quick-icon">' + options + '</select></div></div>',
        actions: [{ label: '取消' }, { label: '保存快捷项', kind: 'primary', onClick: (close, rootEl) => {
          const name = rootEl.querySelector('#quick-name').value.trim();
          if (!name) { ui.toast('请先填写名称'); rootEl.querySelector('#quick-name').focus(); return; }
          const saved = readQuickPresets();
          const recommended = recommendFor(sp);
          const defaults = type === 'item'
            ? recommended.filter((n) => !STORAGE_WORD.test(n))
            : COMMON_STORAGE.map((x) => x[0]).concat(recommended.filter((n) => STORAGE_WORD.test(n)));
          if (type === 'item' && !defaults.length) defaults.push('衣服', '书籍', '日用品');
          const duplicate = defaults.includes(name) || saved.some((p) => p.type === type && p.name.trim() === name);
          if (duplicate) { ui.toast('这个快捷项已经存在'); return; }
          saved.push({ type, name, icon: rootEl.querySelector('#quick-icon').value });
          if (!writeQuickPresets(saved)) return;
          close();
          MTW.render();
          ui.toast('已保存「' + name + '」');
        } }],
      });
    }

    /* 拖动画布里的物品：按住拖 = 挪位置，双击 = 改大小，长按松手 = 小框 */
    function layerEdge(front) {
      const view = sp.activeView || 'front';
      const layers = model.itemsIn(sp.id, false).filter((it) => (it.view || 'front') === view).map((it) => Number(it.z) || 0);
      return (layers.length ? (front ? Math.max(...layers) : Math.min(...layers)) : 0) + (front ? 10 : -10);
    }

    function bindItemChips() {
      if (!planEl) return;
      const setRearPeek = (dragEl, pointerX, pointerY, baseLayer, peeked) => {
        const candidates = Array.from(planEl.querySelectorAll('[data-ichip]'))
          .filter((candidate) => candidate !== dragEl && Number(candidate.style.zIndex || 0) < baseLayer);
        let target = null;
        // 保留当前弹起目标的小范围“滞留区”，避免弹起后指针刚好离开边缘时反复闪烁。
        if (peeked) {
          const r = peeked.getBoundingClientRect();
          const near = pointerX >= r.left - 20 && pointerX <= r.right + 20 && pointerY >= r.top - 24 && pointerY <= r.bottom + 24;
          if (near) target = peeked;
        }
        if (!target) {
          target = candidates
            .filter((candidate) => {
              const r = candidate.getBoundingClientRect();
              return pointerX >= r.left && pointerX <= r.right && pointerY >= r.top && pointerY <= r.bottom;
            })
            // 同一处叠了多件时，先弹起紧贴当前物品的那一层。
            .sort((a, b) => Number(b.style.zIndex || 0) - Number(a.style.zIndex || 0))[0] || null;
        }
        if (peeked && peeked !== target) peeked.classList.remove('revealed');
        if (target && target !== peeked) target.classList.add('revealed');
        return target;
      };
      planEl.querySelectorAll('[data-ichip]').forEach((el) => {
        if (el.dataset.ib === '1') return;
        el.dataset.ib = '1';
        const id = el.dataset.ichip;
        let drag = null, press = null, peeked = null;
        let menuOpened = false, detailAt = 0;

        const fireMenu = () => {
          press = null; menuOpened = true; itemMenu(id);
          setTimeout(() => { menuOpened = false; }, 700);
        };
        const openDetail = () => {
          if (menuOpened || MTW._carry || Date.now() - detailAt < 450) return;
          detailAt = Date.now();
          ui.itemDetail(id);
        };

        /* 明确接管物品点击：避免落到画布空白、房间格或家具的导航处理上。 */
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (ev.target.closest('[data-rsz]') || root.dataset.dragged === '1') return;
          ev.preventDefault();
          openDetail();
        });

        el.addEventListener('pointerdown', (ev) => {
          if (ev.button === 2) return;
          const r = el.getBoundingClientRect();
          drag = {
            sx: ev.clientX, sy: ev.clientY, moved: false,
            baseLayer: Number(el.style.zIndex) || 12,
            dx: ev.clientX - (r.left + r.width / 2),
            dy: ev.clientY - (r.top + r.height / 2),
            w: r.width / planEl.getBoundingClientRect().width * 100,
            h: r.height / planEl.getBoundingClientRect().height * 100,
          };
          try { el.setPointerCapture(ev.pointerId); } catch (e) {}
          press = setTimeout(fireMenu, 620);
          ev.preventDefault(); ev.stopPropagation();
        });
        el.addEventListener('pointermove', (ev) => {
          if (!drag) return;
          if (!drag.moved && Math.abs(ev.clientX - drag.sx) + Math.abs(ev.clientY - drag.sy) < 6) return;
          drag.moved = true;
          if (press) { clearTimeout(press); press = null; }
          el.classList.add('active');
          el.classList.remove('auto');
          el.style.zIndex = '9999';
          const box = planEl.getBoundingClientRect();
          const x = util.clamp(((ev.clientX - drag.dx - box.left) / box.width) * 100, 2, 98);
          const y = util.clamp(((ev.clientY - drag.dy - box.top) / box.height) * 100, 2, 98);
          drag.x = x; drag.y = y;
          el.style.left = x + '%'; el.style.top = y + '%';
          if (planEl.classList.contains('storage-3d')) {
            peeked = setRearPeek(el, ev.clientX, ev.clientY, drag.baseLayer, peeked);
          }
        });
        const end = async (ev) => {
          if (press) { clearTimeout(press); press = null; }
          if (!drag) return;
          const d = drag; drag = null;
          el.classList.remove('active');
          if (peeked) peeked.classList.remove('revealed');
          peeked = null;
          if (!d.moved) {
            if (menuOpened) return;
            const hit = ev && document.elementFromPoint(ev.clientX, ev.clientY);
            if (!hit || hit === el || el.contains(hit)) openDetail();
            return;
          }
          root.dataset.dragged = '1';
          setTimeout(() => { delete root.dataset.dragged; }, 120);
          const it = model.item(id);
          if (!it) return;
          const z = layerEdge(true);
          await store.upsert('items', Object.assign({}, it, { x: Math.round(d.x), y: Math.round(d.y), z }));
          el.style.zIndex = String(z);
        };
        const cancel = () => {
          if (press) { clearTimeout(press); press = null; }
          drag = null;
          el.classList.remove('active');
          if (peeked) peeked.classList.remove('revealed');
          peeked = null;
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', cancel);
        el.addEventListener('dblclick', (ev) => { ev.preventDefault(); });

        /* 右下角把手：上下/左右拖 = 直接改大小 */
        const grip = el.querySelector('[data-rsz]');
        if (grip) {
          let rz = null;
          grip.addEventListener('pointerdown', (ev) => {
            if (ev.button === 2) return;
            if (press) { clearTimeout(press); press = null; }
            const box = planEl.getBoundingClientRect();
            const it0 = model.item(id) || {};
            rz = {
              box,
              w0: it0.w || 16, h0: it0.h || 13,
              x0: it0.x != null ? it0.x : 50,
              y0: it0.y != null ? it0.y : 50,
              sx: ev.clientX, sy: ev.clientY,
            };
            try { grip.setPointerCapture(ev.pointerId); } catch (e) {}
            ev.preventDefault(); ev.stopPropagation();
          });
          grip.addEventListener('pointermove', (ev) => {
            if (!rz) return;
            const dw = ((ev.clientX - rz.sx) / rz.box.width) * 100;
            const dh = ((ev.clientY - rz.sy) / rz.box.height) * 100;
            const w = util.clamp(rz.w0 + dw, 6, 80);
            const h = util.clamp(rz.h0 + dh, 6, 80);
            el.style.width = w + '%';
            el.style.height = h + '%';
            // 左上角不动：中心点跟着挪一半
            el.style.left = util.clamp(rz.x0 + (w - rz.w0) / 2, 2, 98) + '%';
            el.style.top = util.clamp(rz.y0 + (h - rz.h0) / 2, 2, 98) + '%';
            rz.w = w; rz.h = h;
            rz.x = rz.x0 + (w - rz.w0) / 2;
            rz.y = rz.y0 + (h - rz.h0) / 2;
          });
          const rzEnd = async () => {
            if (!rz) return;
            const r0 = rz; rz = null;
            if (r0.w == null) return;
            const it1 = model.item(id);
            if (!it1) return;
            root.dataset.dragged = '1';
            setTimeout(() => { delete root.dataset.dragged; }, 120);
            await store.upsert('items', Object.assign({}, it1, {
              w: Math.round(r0.w), h: Math.round(r0.h),
              x: Math.round(util.clamp(r0.x, 2, 98)), y: Math.round(util.clamp(r0.y, 2, 98)),
            }));
          };
          grip.addEventListener('pointerup', rzEnd);
          grip.addEventListener('pointercancel', rzEnd);
        }
        el.addEventListener('contextmenu', (ev) => { ev.preventDefault(); itemMenu(id); });
      });
    }

    /* 物品小框：改大小 / 复制 / 图层 / 删除 */
    function itemMenu(id) {
      const it = model.item(id);
      if (!it) return;
      const m = ui.modal({
        title: it.name,
        body: '<p class="modal-sub">拖动可调整位置；收纳空间里移到叠放物品上方，会弹起显示后面的物件。下方按钮可直接调整前后顺序。</p>' +
          '<div class="ia-grid">' +
          '<button class="btn soft" data-ia="size">改大小</button>' +
          '<button class="btn soft" data-ia="copy">复制一份</button>' +
          '<button class="btn soft" data-ia="front">提到最前</button>' +
          '<button class="btn soft" data-ia="back">放到最后</button>' +
          '<button class="btn soft danger" data-ia="del">删除</button>' +
          '</div>',
        actions: [{ label: '关闭' }],
        onMount: (rw) => {
          rw.addEventListener('click', (e) => {
            const b = e.target.closest('[data-ia]');
            if (!b) return;
            const k = b.dataset.ia;
            if (k === 'size') { m.close(); return itemSize(id); }
            if (k === 'copy') {
              m.close();
              const copy = Object.assign({}, it, {
                id: util.uid ? util.uid('it') : ('it_' + Date.now()),
                name: it.name,
                x: util.clamp((it.x || 50) + 6, 4, 96),
                y: util.clamp((it.y || 50) + 6, 4, 96),
                z: layerEdge(true),
                createdAt: Date.now(),
                updatedAt: Date.now(),
              });
              return store.add('items', copy).then(() => MTW.render());
            }
            if (k === 'front') { m.close(); return store.upsert('items', Object.assign({}, it, { z: layerEdge(true) })).then(() => MTW.render()); }
            if (k === 'back') { m.close(); return store.upsert('items', Object.assign({}, it, { z: layerEdge(false) })).then(() => MTW.render()); }
            if (k === 'del') {
              m.close();
              return ui.confirmDelete({ kind: 'item', id: it.id, name: it.name }, () => ui.deleteItemNow(it.id));
            }
          });
        },
      });
    }

    /* 长宽自定义 */
    function itemSize(id) {
      const it = model.item(id);
      if (!it) return;
      const w0 = it.w || 16, h0 = it.h || 13;
      const m = ui.modal({
        title: '大小 · ' + it.name,
        body: '<div class="sz-row"><label>宽</label><input type="range" id="szW" min="5" max="70" value="' + w0 + '"><b id="szWv">' + w0 + '%</b></div>' +
          '<div class="sz-row"><label>高</label><input type="range" id="szH" min="5" max="70" value="' + h0 + '"><b id="szHv">' + h0 + '%</b></div>' +
          '<p class="modal-sub">按真实比例调就行，比如鞋盒扁一点、书本高一点。</p>',
        actions: [
          { label: '取消' },
          { label: '保存', kind: 'primary', onClick: async (close, wrap) => {
            const w = Number(wrap.querySelector('#szW').value);
            const h = Number(wrap.querySelector('#szH').value);
            close();
            await store.upsert('items', Object.assign({}, it, { w, h }));
            MTW.render();
          } },
        ],
        onMount: (rw) => {
          const a = rw.querySelector('#szW'), b = rw.querySelector('#szH');
          const upd = () => {
            rw.querySelector('#szWv').textContent = a.value + '%';
            rw.querySelector('#szHv').textContent = b.value + '%';
          };
          a.addEventListener('input', upd);
          b.addEventListener('input', upd);
        },
      });
    }

    /* 隔断：拖动改位置，长按删除 */
    function bindDividers() {
      if (!planEl) return;
      planEl.querySelectorAll('[data-div]').forEach((el) => {
        if (el.dataset.db === '1') return;
        el.dataset.db = '1';
        const id = el.dataset.div;
        const dir = el.classList.contains('v') ? 'v' : 'h';
        let drag = null, press = null;
        const del = () => {
          const cur = MTW.model.space(sp.id);
          const list = (cur.divs || []).filter((d) => d.id !== id);
          store.upsert('spaces', Object.assign({}, cur, { divs: list })).then(() => MTW.render());
        };
        el.addEventListener('pointerdown', (ev) => {
          if (ev.button === 2) return;
          drag = { at: null };
          try { el.setPointerCapture(ev.pointerId); } catch (e) {}
          if (ev.pointerType === 'touch') press = setTimeout(() => { press = null; drag = null; del(); }, 640);
          ev.preventDefault(); ev.stopPropagation();
        });
        el.addEventListener('pointermove', (ev) => {
          if (!drag) return;
          if (press) { clearTimeout(press); press = null; }
          const box = planEl.getBoundingClientRect();
          const at = dir === 'v' ? (ev.clientX - box.left) / box.width : (ev.clientY - box.top) / box.height;
          drag.at = util.clamp(at, 0.04, 0.96);
          el.style[dir === 'v' ? 'left' : 'top'] = (drag.at * 100) + '%';
        });
        const end = async () => {
          if (press) { clearTimeout(press); press = null; }
          if (!drag || drag.at == null) { drag = null; return; }
          const at = drag.at; drag = null;
          const cur = MTW.model.space(sp.id);
          const list = (cur.divs || []).map((d) => (d.id === id ? Object.assign({}, d, { at }) : d));
          await store.upsert('spaces', Object.assign({}, cur, { divs: list }));
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
        el.addEventListener('contextmenu', (ev) => { ev.preventDefault(); del(); });
      });
    }

    /* 现成家具 / 门窗：点一下放在白板上，或者直接拖到想放的位置 */
    async function addPresetAt(name, icon, px, py) {
      const s0 = model.addSpace(sp.id, name, isHome ? 'fixture' : 'furniture', icon);
      if (!s0) return;
      const x = px != null ? px : 64;
      const y = py != null ? py : 34;
      await store.upsert('spaces', Object.assign({}, s0, { px: Math.round(x), py: Math.round(y) }));
      MTW.render();
      ui.toast('放好了：' + name);
    }

    function bindPresets() {
      root.querySelectorAll('[data-preset]').forEach((b) => {
        if (b.dataset.pb === '1') return;
        b.dataset.pb = '1';
        b.addEventListener('dragstart', (ev) => {
          MTW._dragPreset = { name: b.dataset.preset, icon: b.dataset.icon };
          try { ev.dataTransfer.effectAllowed = 'copy'; ev.dataTransfer.setData('text/plain', b.dataset.preset); } catch (e) {}
        });
        b.addEventListener('dragend', () => { MTW._dragPreset = null; });
        b.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          addPresetAt(b.dataset.preset, b.dataset.icon);
        });
      });
      if (!planEl || planEl.dataset.pdrop === '1') return;
      planEl.dataset.pdrop = '1';
      planEl.addEventListener('dragover', (ev) => {
        if (!MTW._dragPreset) return;
        ev.preventDefault();
        try { ev.dataTransfer.dropEffect = 'copy'; } catch (e) {}
        planEl.classList.add('dropready');
      });
      planEl.addEventListener('dragleave', () => planEl.classList.remove('dropready'));
      planEl.addEventListener('drop', (ev) => {
        const pz = MTW._dragPreset;
        if (!pz) return;
        ev.preventDefault(); ev.stopPropagation();
        planEl.classList.remove('dropready');
        MTW._dragPreset = null;
        const box = planEl.getBoundingClientRect();
        const px = util.clamp(Math.round(((ev.clientX - box.left) / box.width) * 100), 4, 96);
        const py = util.clamp(Math.round(((ev.clientY - box.top) / box.height) * 100), 4, 96);
        addPresetAt(pz.name, pz.icon, px, py);
      });
    }

    /* 拖右边 / 下边的边框，把画布加大 */
    function bindGrow() {
      if (!planEl) return;
      planEl.querySelectorAll('[data-grow]').forEach((el) => {
        if (el.dataset.growbound === '1') return;
        el.dataset.growbound = '1';
        let st = null;
        el.addEventListener('pointerdown', (ev) => {
          if (!isEditing()) return;
          const r = planEl.getBoundingClientRect();
          const cols0 = Number(planEl.dataset.cols) || COLS;
          const rows0 = Number(planEl.dataset.rows) || 6;
          st = {
            kind: el.dataset.grow, x: ev.clientX, y: ev.clientY,
            cols0, rows0, cw: r.width / cols0, ch: r.height / rows0, dc: 0, dr: 0,
          };
          el.classList.add('active');
          try { el.setPointerCapture(ev.pointerId); } catch (err) { }
          ev.preventDefault(); ev.stopPropagation();
        });
        el.addEventListener('pointermove', (ev) => {
          if (!st) return;
          const dc = Math.round((ev.clientX - st.x) / st.cw);
          const dr = Math.round((ev.clientY - st.y) / st.ch);
          st.dc = dc; st.dr = dr;
          const nc = st.kind === 'rows' ? st.cols0 : util.clamp(st.cols0 + dc, 6, 24);
          const nr = st.kind === 'cols' ? st.rows0 : util.clamp(st.rows0 + dr, 4, 30);
          st.nc = nc; st.nr = nr;
          planEl.style.aspectRatio = nc + '/' + nr;
          status(root, nc + ' × ' + nr + ' 格');
        });
        el.addEventListener('pointerup', async () => {
          if (!st) return;
          const d = st; st = null;
          el.classList.remove('active');
          root.dataset.dragged = '1';
          setTimeout(() => { delete root.dataset.dragged; }, 90);
          if (!d.nc || (d.nc === d.cols0 && d.nr === d.rows0)) { MTW.render(); MTW._keepEdit = sp.id; return; }
          await store.upsert('spaces', Object.assign({}, model.space(sp.id), { gridCols: d.nc, gridRows: d.nr }));
          commitHistory(sp.id);
          status(root, d.nc + ' × ' + d.nr + ' 格');
          MTW._keepEdit = sp.id;
          MTW.render();
        });
      });
    }

    /* ---------- 物品拖到收纳处 ---------- */
    let dragItemId = null;
    root.addEventListener('dragstart', (e) => {
      const it = e.target.closest('[data-drag-item]');
      if (!it) return;
      dragItemId = it.dataset.dragItem;
      it.classList.add('dragging-item');
      try { e.dataTransfer.setData('text/plain', dragItemId); e.dataTransfer.effectAllowed = 'move'; } catch (err) { }
    }, { signal: ctx.signal });
    root.addEventListener('dragend', (e) => {
      const it = e.target.closest('[data-drag-item]');
      if (it) it.classList.remove('dragging-item');
      root.querySelectorAll('.dragover').forEach((n) => n.classList.remove('dragover'));
      dragItemId = null;
    }, { signal: ctx.signal });
    root.addEventListener('dragover', (e) => {
      const z = e.target.closest('[data-drop-space]');
      if (!z) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      z.classList.add('dragover');
    }, { signal: ctx.signal });
    root.addEventListener('dragleave', (e) => {
      const z = e.target.closest('[data-drop-space]');
      if (z) z.classList.remove('dragover');
    }, { signal: ctx.signal });
    root.addEventListener('drop', async (e) => {
      const z = e.target.closest('[data-drop-space]');
      if (!z) return;
      e.preventDefault();
      z.classList.remove('dragover');
      let iid = dragItemId;
      try { iid = e.dataTransfer.getData('text/plain') || iid; } catch (err) { }
      if (!iid) return;
      await model.moveItem(iid, z.dataset.dropSpace);
      status(root, '已放到 ' + (model.space(z.dataset.dropSpace) || {}).name);
      MTW.render();
    }, { signal: ctx.signal });

    if (MTW._keepEdit === sp.id) {
      MTW._keepEdit = null;
      toggleEdit(true);
    }
  };

  /* ---------------- 编辑空间信息 ---------------- */
  function editSpace(sp) {
    const body =
      '<div class="form-grid">' +
      '<div class="field full"><label>名称</label><input class="input" id="s-name" value="' + esc(sp.name) + '"></div>' +
      '<div class="field"><label>图标（emoji）</label><input class="input" id="s-icon" value="' + esc(sp.icon || '') + '" placeholder="🏠"></div>' +
      '<div class="field"><label>类型</label><select class="select" id="s-type">' +
      Object.keys(TYPE_LABEL).map((t) => '<option value="' + t + '"' + (sp.type === t ? ' selected' : '') + '>' + TYPE_LABEL[t] + '</option>').join('') +
      '</select></div>' +
      '<div class="field full"><label>备注</label><textarea class="textarea" id="s-notes">' + esc(sp.notes || '') + '</textarea></div>' +
      '</div>' +
      '<div class="upload" id="s-photo" style="margin-top:12px">' +
      '<div class="up-ph">' + (sp.photo ? '<img src="' + sp.photo + '">' : '📷') + '</div>' +
      '<div style="flex:1"><b>这个空间的照片</b><small>拍一张房间 / 柜子，找东西时更直观</small></div></div>';

    ui.modal({
      title: '编辑空间',
      body,
      actions: [
        { label: '删除', kind: 'danger', onClick: (close) => { close(); MTW.actions.deleteSpace(sp.id); } },
        { label: '取消' },
        {
          label: '保存', kind: 'primary', onClick: async (close, r) => {
            await store.upsert('spaces', Object.assign({}, sp, {
              name: r.querySelector('#s-name').value.trim() || sp.name,
              icon: r.querySelector('#s-icon').value.trim(),
              type: r.querySelector('#s-type').value,
              notes: r.querySelector('#s-notes').value.trim(),
            }));
            close(); MTW.render();
          },
        },
      ],
      onMount: (r) => {
        r.querySelector('#s-photo').addEventListener('click', () => util.pickImage(async (d) => {
          r.querySelector('#s-photo .up-ph').innerHTML = '<img src="' + d + '">';
          await store.upsert('spaces', Object.assign({}, sp, { photo: d }));
        }));
      },
    });
  }

  /* ---------------- 新建空间 ---------------- */
  MTW.actions = MTW.actions || {};
  MTW.actions.addSpace = function (parentId, opts) {
    const o = opts || {};
    const parent = parentId ? model.space(parentId) : null;
    const parentDepth = parent ? model.spaceDepth(parent.id) : -1;
    const availableTypes = !parent
      ? [['home', '家'], ['work', '公司'], ['dorm', '宿舍'], ['studio', '工作室'], ['other', '其他']]
      : parentDepth === 0
        ? [['room', '房间']]
        : parentDepth === 1
          ? [['furniture', '家具'], ['container', '收纳位']]
          : [['container', '收纳位'], ['furniture', '家具']];
    const childTypes = o.type ? availableTypes.filter(([value]) => value === o.type) : availableTypes;
    const body =
      '<div class="modal-sub">' + (parent ? '在「' + esc(parent.name) + '」里新建' : '新建一个地点，比如「我的家」「宿舍」') + '</div>' +
      '<div class="form-grid">' +
      '<div class="field full"><label>名称</label><input class="input" id="ns-name" placeholder="' + (o.type === 'container' ? '例如：抽屉 / 收纳盒 / 上层隔板' : '例如：卧室 / 鞋柜 / 我的家') + '"></div>' +
      '<div class="field"><label>类型</label><select class="select" id="ns-type">' +
      childTypes.map(([v, l]) =>
        '<option value="' + v + '">' + l + '</option>').join('') +
      '</select></div>' +
      '<div class="field"><label>图标</label><input class="input" id="ns-icon" placeholder="🪑" value="' + (o.icon || (parent ? '📦' : '🏠')) + '"></div>' +
      '</div>';
    ui.modal({
      title: parent ? (o.type === 'container' ? '添加收纳容器' : '新建子空间') : '新建一个地点',
      body,
      actions: [
        { label: '取消' },
        {
          label: o.type === 'container' ? '创建收纳' : '创建', kind: 'primary', onClick: async (close, r) => {
            const name = r.querySelector('#ns-name').value.trim();
            if (!name) return ui.toast('给它起个名字');
            const typeVal = o.type || r.querySelector('#ns-type').value;
            let iconVal = r.querySelector('#ns-icon').value.trim();
            /* 新建地点时图标没改过（还是默认 🏠）：按地点类型换成对应图标，
               类型本身存进已有的 type 字段，老数据读法不变 */
            if (!parentId && iconVal === '🏠') {
              iconVal = { home: '🏠', work: '🏢', dorm: '🛏️', studio: '🎨', other: '📍' }[typeVal] || iconVal;
            }
            const s = model.addSpace(parentId, name, typeVal, iconVal);
            if (o.px != null) { s.px = o.px; s.py = o.py; }
            await store.save('spaces');
            close();
            if (o.keepEdit) { MTW._keepEdit = parentId; MTW.render(); }
            else location.hash = '#/space/' + s.id;
          },
        },
      ],
      onMount: (r) => {
        const first = r.querySelector('#ns-name');
        if (first) first.focus();
      },
    });
  };

  MTW.actions.deleteSpace = function (id) {
    const sp = model.space(id);
    if (!sp) return;
    const n = model.countIn(id);
    ui.confirm('删除「' + sp.name + '」？', '它下面的空间会一起删除，里面的 ' + n + ' 件物品会移动到上一级，不会丢。', async () => {
      await model.removeSpace(id);
      location.hash = sp.parentId ? '#/space/' + sp.parentId : '#/space';
    }, '删除');
  };
})();
