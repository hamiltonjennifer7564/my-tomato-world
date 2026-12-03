/* ============================================================
   room.js · 照片重建空间
   - MTW.room.analyze(url)   本地视觉分析：从房间照片里猜出几块家具
   - MTW.room.openWizard(id) 上传 → 识别 → 确认命名 → 生成可拖动的空间
   - MTW.room.openFurniture(id) 点开家具：看里面有什么、直接往里加东西
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, model, ui, store } = MTW;
  const esc = util.esc;
  const room = (MTW.room = {});

  const ICONS = [
    ['🚪', '衣柜'], ['🛏️', '床'], ['🪑', '书桌'], ['🛋️', '沙发'],
    ['🗄️', '柜子'], ['🧺', '收纳盒'], ['📚', '书架'], ['🪟', '窗'], ['📦', '其他'],
  ];

  function loadImage(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = src;
    });
  }

  /* ---------------- 本地视觉分析 ---------------- */
  room.analyze = async function (dataUrl) {
    const img = await loadImage(dataUrl);
    const W = 160, H = Math.max(60, Math.round(W * img.height / img.width));
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, W, H);
    const px = ctx.getImageData(0, 0, W, H).data;

    const at = (x, y) => ((y * W + x) * 4);
    // 以四周边缘的常见颜色作为“墙 / 地面”的基准
    const border = [];
    for (let x = 0; x < W; x += 2) { border.push(at(x, 0)); border.push(at(x, H - 1)); }
    for (let y = 0; y < H; y += 2) { border.push(at(0, y)); border.push(at(W - 1, y)); }
    const med = (idx, k) => { const v = border.map((i) => px[i + k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
    const bg = [med(border, 0), med(border, 1), med(border, 2)];

    // 每个像素离“墙色”有多远：家具就是那些明显不像墙的地方
    const dev = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = at(x, y);
        const dr = px[i] - bg[0], dg = px[i + 1] - bg[1], db = px[i + 2] - bg[2];
        dev[y * W + x] = Math.min(1, Math.sqrt(dr * dr + dg * dg + db * db) / 300);
      }
    }

    const GX = 32, GY = Math.max(14, Math.round(GX * H / W));
    const cw = W / GX, ch = H / GY;
    const cells = new Float32Array(GX * GY);
    for (let gy = 0; gy < GY; gy++) {
      for (let gx = 0; gx < GX; gx++) {
        let s = 0, n = 0;
        for (let y = Math.floor(gy * ch); y < Math.min(H, Math.ceil((gy + 1) * ch)); y++) {
          for (let x = Math.floor(gx * cw); x < Math.min(W, Math.ceil((gx + 1) * cw)); x++) { s += dev[y * W + x]; n++; }
        }
        cells[gy * GX + gx] = n ? s / n : 0;
      }
    }

    const flat = Array.from(cells);
    const mean = flat.reduce((a, b) => a + b, 0) / flat.length;
    const sd = Math.sqrt(flat.reduce((a, b) => a + (b - mean) * (b - mean), 0) / flat.length);
    const base = Math.max(0.07, mean + sd * 0.25);

    // 用不同阈值切几次，挑最像“几件家具”的那次
    function segment(thr) {
      const seen = new Uint8Array(GX * GY);
      const comps = [];
      const neigh = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let gy = 0; gy < GY; gy++) {
        for (let gx = 0; gx < GX; gx++) {
          const idx = gy * GX + gx;
          if (seen[idx] || cells[idx] <= thr) continue;
          const q = [[gx, gy]]; seen[idx] = 1;
          let x0 = gx, x1 = gx, y0 = gy, y1 = gy, sum = 0, cnt = 0;
          while (q.length) {
            const [cx, cy] = q.pop();
            const ci = cy * GX + cx;
            sum += cells[ci]; cnt++;
            if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
            if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
            for (const [dx, dy] of neigh) {
              const nx = cx + dx, ny = cy + dy;
              if (nx < 0 || ny < 0 || nx >= GX || ny >= GY) continue;
              const ni = ny * GX + nx;
              if (!seen[ni] && cells[ni] > thr) { seen[ni] = 1; q.push([nx, ny]); }
            }
          }
          if (cnt < 6) continue;
          comps.push({ x0, x1, y0, y1, score: sum / cnt, cells: cnt });
        }
      }
      let bx = comps.map((c) => ({
        x: c.x0 / GX, y: c.y0 / GY,
        w: (c.x1 - c.x0 + 1) / GX, h: (c.y1 - c.y0 + 1) / GY,
        score: c.score,
      })).filter((b) => b.w * b.h > 0.025 && b.w * b.h < 0.62 && b.w > 0.06 && b.h > 0.06);

      // 合并重叠
      const out = [];
      bx.sort((a, b) => b.score - a.score).forEach((b) => {
        const hit = out.find((m) => {
          const x = Math.max(0, Math.min(m.x + m.w, b.x + b.w) - Math.max(m.x, b.x));
          const y = Math.max(0, Math.min(m.y + m.h, b.y + b.h) - Math.max(m.y, b.y));
          const inter = x * y;
          return inter / (m.w * m.h + b.w * b.h - inter) > 0.3;
        });
        if (hit) {
          const x0 = Math.min(hit.x, b.x), y0 = Math.min(hit.y, b.y);
          const x1 = Math.max(hit.x + hit.w, b.x + b.w), y1 = Math.max(hit.y + hit.h, b.y + b.h);
          hit.x = x0; hit.y = y0; hit.w = x1 - x0; hit.h = y1 - y0;
        } else out.push(Object.assign({}, b));
      });
      return out.filter((b) => b.w * b.h < 0.6).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 5);
    }

    let boxes = [];
    let bestScore = -Infinity;
    [1, 1.4, 1.9, 2.6].forEach((mult) => {
      const cand = segment(base * mult);
      const n = cand.length;
      let s = 0;
      if (n >= 2 && n <= 4) s += 3; else if (n === 1) s += 0.5; else if (n === 5) s += 1;
      const maxArea = cand.reduce((a, b) => Math.max(a, b.w * b.h), 0);
      if (maxArea < 0.45) s += 1;
      if (cand.some((b) => b.x < 0.05 || b.y < 0.05)) s += 0.3;
      s -= Math.abs(n - 3) * 0.4;
      if (s > bestScore) { bestScore = s; boxes = cand; }
    });

    return boxes.map((b, i) => {
      const g = guess(b);
      return {
        key: 'b' + i + '_' + Math.random().toString(36).slice(2, 6),
        x: +b.x.toFixed(3), y: +b.y.toFixed(3), w: +b.w.toFixed(3), h: +b.h.toFixed(3),
        score: +b.score.toFixed(3), name: g.name, icon: g.icon, keep: true,
      };
    });
  };

  function guess(b) {
    const low = b.y + b.h > 0.66, wide = b.w > 0.36, tall = b.h > 0.4, area = b.w * b.h;
    if (low && wide) return { name: '床 / 沙发', icon: '🛏️' };
    if (tall && b.w < 0.34) return { name: '衣柜', icon: '🚪' };
    if (b.y > 0.3 && b.y < 0.72 && b.w >= 0.18 && b.w <= 0.5 && b.h < 0.5) return { name: '书桌', icon: '🪑' };
    if (b.y < 0.25) return { name: '窗 / 墙面', icon: '🪟' };
    if (area < 0.08) return { name: '收纳盒', icon: '🧺' };
    return { name: '柜子', icon: '🗄️' };
  }

  /* ---------------- 生成空间 ---------------- */
  function commit(roomSpace, state) {
    const keep = state.boxes.filter((b) => b.keep);
    if (!keep.length) return ui.toast('至少保留一个空间吧');
    const oldKids = model.children(roomSpace.id);
    const clearOld = state.replace && oldKids.length ? oldKids : [];
    roomSpace.plan = state.img;
    roomSpace.planRatio = state.ratio;
    roomSpace.layout = 'photo';
    return Promise.resolve()
      .then(() => store.upsert('spaces', roomSpace))
      .then(async () => {
        for (const k of clearOld) { await model.removeSpace(k.id); }
        const start = model.children(roomSpace.id).length;
        keep.forEach((b, i) => {
          const s = model.addSpace(roomSpace.id, b.name || '新空间', 'furniture', b.icon || '📦');
          s.x = Math.round(b.x * 100); s.y = Math.round(b.y * 100);
          s.w = Math.round(b.w * 100); s.h = Math.round(b.h * 100);
          s.order = start + i;
          store.data.spaces = store.data.spaces.map((x) => x.id === s.id ? s : x);
        });
        return store.save('spaces');
      })
      .then(() => {
        ui.toast(clearOld.length ? '布局已重做，原来的物品都留在房间里' : '空间已生成，拖动它们摆到合适的位置');
        location.hash = '#/space/' + roomSpace.id;
        MTW.render();
      })
      .catch(() => ui.toast('生成时出了点问题，再试一次'));
  }

  /* ---------------- 向导 ---------------- */
  room.openWizard = function (roomId) {
    const roomSpace = model.space(roomId);
    if (!roomSpace) return;
    const state = { img: roomSpace.plan || '', ratio: roomSpace.planRatio || 1.6, boxes: [], busy: false, hasKids: model.children(roomSpace.id).length > 0, replace: false };

    const m = ui.modal({
      title: '用一张照片，重建这个空间',
      body: '<div id="rwBody"></div>',
      actions: [
        { label: '取消' },
        {
          label: '生成空间', kind: 'primary', onClick: (close) => {
            if (!state.img) return ui.toast('先选一张照片');
            if (!state.boxes.filter((b) => b.keep).length) return ui.toast('至少保留一个空间');
            close();
            commit(roomSpace, state);
          }
        },
      ],
      onMount: (root) => {
        const body = root.querySelector('#rwBody');
        body.addEventListener('click', async (e) => {
          if (e.target.closest('[data-pick]')) {
            util.pickImage(async (d) => {
              state.img = d;
              try { const im = await loadImage(d); state.ratio = +(im.width / im.height).toFixed(3); } catch (err) { }
              runAnalyze(body);
            });
            return;
          }
          if (e.target.closest('[data-reanalyze]')) { runAnalyze(body); return; }
          const add = e.target.closest('[data-addbox]');
          if (add) {
            state.boxes.push({ key: 'm' + Math.random().toString(36).slice(2, 6), x: 0.32, y: 0.38, w: 0.24, h: 0.26, name: '新空间', icon: '📦', keep: true, score: 0 });
            render(body);
            return;
          }
          const del = e.target.closest('[data-del]');
          if (del) {
            state.boxes = state.boxes.filter((b) => b.key !== del.dataset.del);
            render(body);
            return;
          }
          const tog = e.target.closest('[data-keep]');
          if (tog) {
            const b = state.boxes.find((x) => x.key === tog.dataset.keep);
            if (b) { b.keep = !b.keep; render(body); }
          }
        });
        body.addEventListener('input', (e) => {
          const nm = e.target.closest('[data-name]');
          if (nm) {
            const b = state.boxes.find((x) => x.key === nm.dataset.name);
            if (b) b.name = nm.value;
          }
        });
        body.addEventListener('change', (e) => {
          if (e.target.id === 'rwReplace') { state.replace = e.target.checked; return; }
          const ic = e.target.closest('[data-icon]');
          if (ic) {
            const b = state.boxes.find((x) => x.key === ic.dataset.icon);
            if (b) b.icon = ic.value;
          }
        });
        if (state.img) runAnalyze(body); else render(body);
      },
    });
    return m;
  };

  async function runAnalyze(body) {
    render(body, true);
    try {
      const timer = new Promise((r) => setTimeout(r, 650)); // 让“分析中”可见，避免闪一下
      const result = await Promise.all([room.analyze(state.img), timer]).then((x) => x[0]);
      if (!result.length) {
        result.push({ key: 'd1', x: 0.06, y: 0.1, w: 0.22, h: 0.42, name: '衣柜', icon: '🚪', keep: true, score: 0 });
        result.push({ key: 'd2', x: 0.38, y: 0.56, w: 0.34, h: 0.3, name: '床', icon: '🛏️', keep: true, score: 0 });
        result.push({ key: 'd3', x: 0.72, y: 0.3, w: 0.24, h: 0.3, name: '书桌', icon: '🪑', keep: true, score: 0 });
        setTimeout(() => ui.toast('没认出明显家具，先放了三个占位，改个名字就行'), 200);
      }
      state.boxes = result;
      render(body);
    } catch (e) {
      ui.toast('这张图读取失败了，换一张试试');
      render(body);
    }
  }

  function render(body, loading) {
    if (!state.img) {
      body.innerHTML =
        '<div class="upload rw-drop" data-pick="1">' +
        '<div class="up-ph" style="width:76px;height:76px;font-size:30px">📷</div>' +
        '<div style="flex:1"><b>上传一张房间 / 柜子的照片</b>' +
        '<small>拍清楚一点，尽量把家具都拍进去。分析只在你本机进行，图片不会上传。</small></div></div>' +
        '<div class="suggest" style="margin-top:14px"><div class="sh">' + util.icon('spark') + ' 接下来会发生什么</div>' +
        '<p>我会先猜出照片里的几块家具，你把名字改对，然后它们就会变成可以拖动、可以点开的空间。</p></div>';
      return;
    }
    if (loading) {
      body.innerHTML =
        '<div class="rw-stage" style="aspect-ratio:' + state.ratio + '"><img src="' + state.img + '" alt=""></div>' +
        '<div class="rw-loading">' + util.icon('spark') + ' 正在识别照片里的家具…</div>';
      return;
    }

    const keep = state.boxes.filter((b) => b.keep).length;
    body.innerHTML =
      '<div class="rw-stage" style="aspect-ratio:' + state.ratio + '">' +
      '<img src="' + state.img + '" alt="">' +
      state.boxes.map((b, i) =>
        '<div class="rw-box' + (b.keep ? '' : ' off') + '" style="left:' + (b.x * 100) + '%;top:' + (b.y * 100) + '%;width:' + (b.w * 100) + '%;height:' + (b.h * 100) + '%">' +
        '<span>' + (i + 1) + '</span></div>').join('') +
      '</div>' +
      '<div class="rw-tools"><span class="tiny muted">识别到 ' + state.boxes.length + ' 处，保留 ' + keep + ' 个</span>' +
      '<button type="button" class="btn plain" data-reanalyze="1">重新分析</button>' +
      '<button type="button" class="btn plain" data-pick="1">换一张</button>' +
      '<button type="button" class="btn plain" data-addbox="1">＋ 手动加一个</button></div>' +
      '<div class="rw-list">' +
      state.boxes.map((b, i) =>
        '<div class="rw-row' + (b.keep ? '' : ' off') + '">' +
        '<button type="button" class="rw-num" data-keep="' + b.key + '" title="点击保留/取消">' + (i + 1) + '</button>' +
        '<select class="select rw-ic" data-icon="' + b.key + '">' +
        ICONS.map(([ic, nm]) => '<option value="' + ic + '"' + (ic === b.icon ? ' selected' : '') + '>' + ic + ' ' + nm + '</option>').join('') +
        '</select>' +
        '<input class="input rw-name" data-name="' + b.key + '" value="' + esc(b.name) + '" maxlength="10">' +
        '<button type="button" class="iconbtn small" data-del="' + b.key + '">' + util.icon('close') + '</button>' +
        '</div>').join('') +
      '</div>' +
      '<p class="tiny muted" style="margin-top:10px">点左边的数字可以取消/保留；名字之后也能改。</p>' +
      (state.hasKids ? '<label class="rw-opt"><input type="checkbox" id="rwReplace"' + (state.replace ? ' checked' : '') + '> 覆盖现有布局（家具重建，里面的物品留在房间里）</label>' : '');
  }

  /* ---------------- 点开家具：查看 + 添加 ---------------- */
  room.openFurniture = function (spaceId) {
    const sp = model.space(spaceId);
    if (!sp) return;
    const drawer = ui.drawer({
      title: sp.name,
      body: '<div id="fdBody"></div>',
      actions: [
        { label: '进入这个空间', kind: 'ghost', grow: true, onClick: (close) => { close(); location.hash = '#/space/' + sp.id; } },
        { label: '📷 拍照放入', kind: 'primary', grow: true, onClick: (close) => { close(); room.quickAdd(sp.id, () => { MTW.render(); room.openFurniture(sp.id); }); } },
      ],
      onMount: (root) => {
        const body = root.querySelector('#fdBody');
        const paint = () => {
          const items = model.itemsIn(sp.id, false);
          const kids = model.children(sp.id);
          const all = model.countIn(sp.id);
          body.innerHTML =
            '<div class="fd-head"><div class="space-photo" style="width:64px;height:64px;font-size:26px">' +
            (sp.icon || '📦') + '</div><div><b style="font-size:15px">' + esc(sp.name) + '</b>' +
            '<div class="tiny muted">' + esc(sp.parentId ? model.pathText(sp.parentId) : '我的世界') + ' · ' + all + ' 件物品</div></div></div>' +
            (items.length ?
              '<div class="fd-grid">' + items.slice(0, 12).map((it) =>
                '<div class="fd-item" data-item="' + it.id + '"><div class="ph' + (it.cutout ? ' cut' : '') + '">' +
                ui.thumb(it) + '</div><span>' + esc(it.name) + '</span></div>').join('') + '</div>'
              : '<div class="empty" style="padding:22px 14px;margin-top:10px"><div class="big">🧺</div>这里还是空的，<br>把要放进去的东西加进来吧</div>') +
            (kids.length ? '<div class="section-head" style="margin-top:16px"><h2>里面还有</h2></div>' +
              '<div class="chips">' + kids.map((k) => '<button class="chip" data-kid="' + k.id + '">' + esc(k.icon || '📦') + ' ' + esc(k.name) + '</button>').join('') + '</div>' : '') +
            '<div class="fd-cta">' +
            '<button class="btn primary" data-quick="1" style="flex:1">' + util.icon('cam') + '拍照放入</button>' +
            '<button class="btn ghost" data-add="1" style="flex:1">' + util.icon('plus') + '手动填写</button>' +
            '</div>';
        };
        body.addEventListener('click', (e) => {
          if (e.target.closest('[data-quick]')) { drawer.close(); room.quickAdd(sp.id, () => { MTW.render(); room.openFurniture(sp.id); }); return; }
          if (e.target.closest('[data-add]')) { drawer.close(); ui.itemForm({ presetSpaceId: sp.id, onDone: () => { MTW.render(); room.openFurniture(sp.id); } }); return; }
          const kid = e.target.closest('[data-kid]');
          if (kid) { drawer.close(); location.hash = '#/space/' + kid.dataset.kid; return; }
          const it = e.target.closest('[data-item]');
          if (it) { drawer.close(); ui.itemDetail(it.dataset.item); }
        });
        paint();
      },
    });
    return drawer;
  };

  /* ============================================================
     抠图：把主体从背景里“剪”出来，变成透明底的贴纸
     ============================================================ */
  function cutPixels(data, w, h, tol) {
    const n = w * h;
    const out = new Uint8ClampedArray(data);
    const mask = new Uint8Array(n);

    /* 1. 从四边均匀取样，再用小型 k-means 拟合多种背景色。
       这样不会被左上角或某一侧颜色带偏，能兼顾桌面+墙面等混合背景。 */
    const border = [];
    const step = Math.max(1, Math.floor(Math.min(w, h) / 180));
    for (let x = 0; x < w; x += step) { border.push(x); border.push((h - 1) * w + x); }
    for (let y = step; y < h - 1; y += step) { border.push(y * w); border.push(y * w + w - 1); }
    const samples = border.map((p) => { const i = p * 4; return [data[i], data[i + 1], data[i + 2]]; });
    const centers = [];
    if (samples.length) centers.push(samples[0].slice());
    while (centers.length < 4 && centers.length < samples.length) {
      let far = null, maxDist = -1;
      for (const c of samples) {
        const d = Math.min(...centers.map((a) => (c[0]-a[0])**2 + (c[1]-a[1])**2 + (c[2]-a[2])**2));
        if (d > maxDist) { maxDist = d; far = c; }
      }
      if (maxDist < tol * tol * 2) break;
      centers.push(far.slice());
    }
    const counts = new Array(centers.length).fill(0);
    for (let iter = 0; iter < 7; iter++) {
      const sums = centers.map(() => [0, 0, 0]); counts.fill(0);
      for (const c of samples) {
        let bi = 0, bd = Infinity;
        centers.forEach((a, k) => { const d=(c[0]-a[0])**2+(c[1]-a[1])**2+(c[2]-a[2])**2; if (d < bd) { bd=d; bi=k; } });
        counts[bi]++; sums[bi][0]+=c[0]; sums[bi][1]+=c[1]; sums[bi][2]+=c[2];
      }
      centers.forEach((a, k) => { if (counts[k]) for (let c=0;c<3;c++) a[c]=sums[k][c]/counts[k]; });
    }
    const minHits = Math.max(2, samples.length * 0.015);
    const bgList = centers.filter((c, i) => counts[i] >= minHits);
    if (!bgList.length) return { ok: false, data: out, w, h };

    /* 2. 每个像素到最近背景色的距离 */
    const dist = new Float32Array(n);
    for (let p = 0; p < n; p++) {
      const i = p * 4;
      const r0 = data[i], g0 = data[i + 1], b0 = data[i + 2];
      if (data[i + 3] < 10) { dist[p] = 0; continue; }
      let best = 1e9;
      for (let k = 0; k < bgList.length; k++) {
        const b = bgList[k];
        const d = Math.sqrt(
          (r0 - b[0]) * (r0 - b[0]) + (g0 - b[1]) * (g0 - b[1]) + (b0 - b[2]) * (b0 - b[2])
        );
        if (d < best) best = d;
      }
      dist[p] = best;
    }

    /* 3. 从四边往里漫水：只吃掉和背景连着的部分，主体内部的相近色不会误伤 */
    const q = [];
    const push = (p) => { if (!mask[p] && dist[p] <= tol) { mask[p] = 1; q.push(p); } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (q.length) {
      const p = q.pop();
      const x = p % w, y = (p / w) | 0;
      if (x > 0) push(p - 1);
      if (x < w - 1) push(p + 1);
      if (y > 0) push(p - w);
      if (y < h - 1) push(p + w);
    }

    /* 4. 统计主体范围 */
    let x0 = w, y0 = h, x1 = -1, y1 = -1, fg = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (mask[p]) continue;
        fg++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    const ratio = fg / n;
    if (ratio < 0.02 || x1 < 0) return { ok: false, data: out, w, h };

    /* 5. 先把所有背景像素彻底透明（包括最外面一圈，否则会留 1px 白边） */
    for (let p = 0; p < n; p++) { if (mask[p]) out[p * 4 + 3] = 0; }

    /* 6. 软的边：紧挨背景的那一圈按「离背景有多远」给半透明，边缘不再是锯齿 */
    const soft = tol * 1.7 + 8;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (mask[p]) { out[p * 4 + 3] = 0; continue; }
        if (!(mask[p - 1] || mask[p + 1] || mask[p - w] || mask[p + w])) continue;
        const t = Math.min(1, Math.max(0, (dist[p] - tol) / (soft - tol)));
        out[p * 4 + 3] = Math.round(255 * t);
      }
    }
    return { ok: true, data: out, w, h, box: { x0, y0, x1, y1 }, ratio };
  }

  room._cutPixels = cutPixels;

  room.cutout = async function (dataUrl, tol = 38) {
    const img = await loadImage(dataUrl);
    const max = 960;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const src = ctx.getImageData(0, 0, w, h);
    const res = cutPixels(src.data, w, h, tol);
    if (!res.ok) return { ok: false, url: dataUrl, width: w, height: h };
    const out = ctx.createImageData ? ctx.createImageData(w, h) : null;
    const imgData = out || new ImageData(w, h);
    imgData.data.set(res.data);
    const tmp = document.createElement('canvas');
    tmp.width = w; tmp.height = h;
    const tctx = tmp.getContext('2d');
    tctx.putImageData(imgData, 0, 0);

    // 裁掉空白边，贴纸更紧凑
    const pad = Math.round(Math.min(w, h) * 0.02);
    const bx = Math.max(0, res.box.x0 - pad), by = Math.max(0, res.box.y0 - pad);
    const bw = Math.min(w, res.box.x1 + pad + 1) - bx, bh = Math.min(h, res.box.y1 + pad + 1) - by;
    const cut = document.createElement('canvas');
    cut.width = bw; cut.height = bh;
    cut.getContext('2d').drawImage(tmp, bx, by, bw, bh, 0, 0, bw, bh);
    // 贴纸不需要太大，限制到 420px 以内，省空间
    const maxOut = 420;
    let outCv = cut, ow = bw, oh = bh;
    if (Math.max(bw, bh) > maxOut) {
      const k = maxOut / Math.max(bw, bh);
      ow = Math.max(1, Math.round(bw * k)); oh = Math.max(1, Math.round(bh * k));
      outCv = document.createElement('canvas');
      outCv.width = ow; outCv.height = oh;
      outCv.getContext('2d').drawImage(cut, 0, 0, ow, oh);
    }
    return { ok: true, url: outCv.toDataURL('image/png'), width: ow, height: oh };
  };

  /* ============================================================
     快速放入：拍照 → 抠图 / emoji → 放进这件家具
     ============================================================ */
  const QUICK_EMOJI = ['👕', '👖', '🧥', '👟', '👜', '📚', '🔌', '🧴', '💊', '🧸', '🎧', '☂️'];
  const QUICK_NAMES = {
    '👕': '衣服', '👖': '裤子', '🧥': '外套', '👟': '鞋', '👜': '包', '📚': '书',
    '🔌': '充电器', '🧴': '护肤品', '💊': '药', '🧸': '玩偶', '🎧': '耳机', '☂️': '雨伞',
  };

  room.quickAdd = function (spaceId, onDone) {
    const sp = model.space(spaceId);
    if (!sp) return;
    const state = { img: '', url: '', cut: true, tol: 38, emoji: '', busy: false };
    const body =
      '<p class="modal-sub">给「' + esc(sp.name) + '」放一件东西：拍一张照，自动抠成贴纸；也可以直接选个图标。</p>' +
      '<div class="qa-stage" id="qaStage"></div>' +
      '<div class="qa-tools" id="qaTools" hidden>' +
      '<label class="qa-switch"><input type="checkbox" id="qaCut" checked> 自动抠图</label>' +
      '<span class="tiny muted" id="qaTolWrap">抠图强度 <input type="range" id="qaTol" min="12" max="100" value="42" step="2"></span>' +
      '</div>' +
      '<div class="field" style="margin-top:12px"><label>它是什么</label>' +
      '<input class="input" id="qaName" placeholder="例如：蓝毛衣" maxlength="14"></div>' +
      '<div class="field" style="margin-top:12px"><label>没有照片？点一个图标</label>' +
      '<div class="chips" id="qaEmoji">' + QUICK_EMOJI.map((e) => '<button type="button" class="chip" data-e="' + e + '" style="font-size:17px;min-width:44px">' + e + '</button>').join('') + '</div></div>';

    const m = ui.modal({
      title: '放进「' + sp.name + '」',
      body,
      actions: [
        { label: '取消' },
        {
          label: '保存并放入', kind: 'primary', onClick: async (close, root) => {
            if (state.busy) return;
            const nameEl = root.querySelector('#qaName');
            const name = nameEl.value.trim() || (state.emoji ? QUICK_NAMES[state.emoji] || '新物品' : '新物品');
            if (!state.img && !state.emoji) return ui.toast('拍张照，或者选一个图标');
            state.busy = true;
            const path = model.classify(name);
            const catId = path ? model.ensureCatPath(path.path) : '';
            await model.saveItem({
              name, spaceId, qty: 1, unit: '个', freq: 'normal', scenes: [], notes: '',
              catId, photo: state.img ? (state.cut && state.url ? state.url : state.img) : '',
              cutout: !!(state.img && state.cut && state.url), emoji: state.emoji || '',
            });
            close();
            ui.toast('已放进「' + sp.name + '」');
            onDone && onDone();
          }
        },
      ],
      onMount: (root) => {
        const stage = root.querySelector('#qaStage');
        const tools = root.querySelector('#qaTools');
        const nameEl = root.querySelector('#qaName');
        const cutEl = root.querySelector('#qaCut');
        const tolEl = root.querySelector('#qaTol');

        const paint = () => {
          if (state.img) {
            stage.innerHTML = '<div class="qa-photo' + (state.cut && state.url ? ' cut' : '') + '">' +
              '<img src="' + (state.cut && state.url ? state.url : state.img) + '">' +
              (state.busy ? '<div class="qa-busy">处理中…</div>' : '') + '</div>' +
              '<button type="button" class="btn ghost qa-change" data-pick="1">换一张</button>';
          } else if (state.emoji) {
            stage.innerHTML = '<div class="qa-emoji">' + state.emoji + '</div>' +
              '<button type="button" class="btn ghost qa-change" data-pick="1">改用照片</button>';
          } else {
            stage.innerHTML = '<button type="button" class="qa-drop" data-pick="1">' +
              '<span class="big">📷</span><b>拍照 / 从相册选</b><small>自动识别画面四周的背景；边缘复杂时可调抠图强度</small></button>';
          }
          tools.hidden = !state.img;
          root.querySelectorAll('[data-e]').forEach((b) => b.classList.toggle('on', !!state.emoji && b.dataset.e === state.emoji));
        };

        const process = async () => {
          if (!state.img) return;
          if (!state.cut) { state.url = ''; paint(); return; }
          state.busy = true; paint();
          try {
            const r = await room.cutout(state.img, Number(tolEl.value));
            state.url = r.ok ? r.url : '';
            if (!r.ok) { ui.toast('背景不够干净，保留原图也能用'); }
          } catch (e) { state.url = ''; }
          state.busy = false; paint();
        };

        root.addEventListener('click', (e) => {
          if (e.target.closest('[data-pick]')) {
            util.pickImage((d) => { state.img = d; state.emoji = ''; process(); });
            return;
          }
          const em = e.target.closest('[data-e]');
          if (em) {
            state.emoji = em.dataset.e; state.img = ''; state.url = '';
            if (!nameEl.value.trim()) nameEl.value = QUICK_NAMES[em.dataset.e] || '';
            paint();
          }
        });
        cutEl.addEventListener('change', () => { state.cut = cutEl.checked; process(); });
        tolEl.addEventListener('input', util.debounce(() => { if (state.img && state.cut) process(); }, 260));
        paint();
      },
    });
    return m;
  };

  /* ============================================================
     白板：把一件家具/收纳位里的东西像拼图一样摆开
     ============================================================ */
  room.openBoard = function (spaceId) {
    const sp = model.space(spaceId);
    if (!sp) return;
    const state = { items: [], defaults: {} };
    let drag = null;

    const m = ui.modal({
      cls: 'modal-wide',
      title: (sp.icon || '📦') + '  ' + sp.name,
      body:
        '<div class="board-wrap"><div class="board" id="board"></div></div>' +
        '<div class="board-tools">' +
        '<button class="btn primary" data-quick="1">' + util.icon('cam') + '拍照放入</button>' +
        '<button class="btn ghost" data-add="1">' + util.icon('plus') + '手动添加</button>' +
        '<button class="btn plain" data-arrange="1">自动排列</button>' +
        '<span class="tiny muted board-hint">按住贴纸，上下左右随便摆</span>' +
        '</div>',
      actions: [
        { label: '进入这个空间', kind: 'ghost', onClick: (close) => { close(); location.hash = '#/space/' + sp.id; } },
        { label: '关闭' },
      ],
      onMount: (root) => {
        const board = root.querySelector('#board');
        const draw = () => {
          state.items = model.itemsIn(sp.id, false).sort((a, b) => (a.z || 0) - (b.z || 0));
          if (!state.items.length) {
            board.innerHTML = '<div class="board-empty"><div class="big">🧺</div>' +
              '<b>这块白板还空着</b><p>拍一张东西的照片，抠成贴纸贴上来；<br>贴上来之后可以随便拖到任何位置。</p>' +
              '<button class="btn primary" data-quick="1">' + util.icon('cam') + '放第一件东西</button></div>';
            return;
          }
          board.innerHTML = state.items.map((it, i) => {
            const p = it.pos || state.defaults[it.id] || (state.defaults[it.id] = {
              x: 14 + (i % 3) * 26, y: 18 + Math.floor(i / 3) * 30,
            });
            return '<div class="bstick" data-id="' + it.id + '" style="left:' + p.x + '%;top:' + p.y + '%">' +
              '<div class="bimg' + (it.cutout ? ' cut' : '') + '">' + ui.thumb(it) + '</div>' +
              '<span>' + esc(it.name) + '</span></div>';
          }).join('');
        };
        draw();

        board.addEventListener('pointerdown', (e) => {
          const el = e.target.closest('.bstick');
          if (!el) return;
          const r = board.getBoundingClientRect();
          const er = el.getBoundingClientRect();
          drag = {
            el, id: el.dataset.id, rect: r, moved: false,
            sx: e.clientX, sy: e.clientY,
            dx: e.clientX - (er.left + er.width / 2),
            dy: e.clientY - (er.top + er.height / 2),
          };
          el.setPointerCapture && el.setPointerCapture(e.pointerId);
        });
        board.addEventListener('pointermove', (e) => {
          if (!drag) return;
          if (!drag.moved && Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) < 4) return;
          if (!drag.moved) {
            drag.moved = true;
            drag.el.classList.add('dragging');
            board.appendChild(drag.el);
          }
          const x = util.clamp(((e.clientX - drag.rect.left - drag.dx) / drag.rect.width) * 100, 6, 94);
          const y = util.clamp(((e.clientY - drag.rect.top - drag.dy) / drag.rect.height) * 100, 8, 92);
          drag.el.style.left = x + '%'; drag.el.style.top = y + '%';
          drag.p = { x, y };
        });
        board.addEventListener('pointerup', async () => {
          if (!drag) return;
          const d = drag; drag = null;
          d.el.classList.remove('dragging');
          if (!d.moved) return;
          board.dataset.skipClick = '1';
          setTimeout(() => { delete board.dataset.skipClick; }, 60);
          const it = model.item(d.id);
          if (!it) return;
          await model.saveItem(Object.assign({}, it, {
            pos: { x: Math.round(d.p.x * 10) / 10, y: Math.round(d.p.y * 10) / 10 },
            z: Date.now(),
          }));
          d.el.style.zIndex = 5;
        });
        board.addEventListener('click', (e) => {
          if (board.dataset.skipClick) return;
          const el = e.target.closest('.bstick');
          if (el) { m.close(); ui.itemDetail(el.dataset.id); return; }
        });

        root.addEventListener('click', (e) => {
          if (e.target.closest('[data-quick]')) {
            m.close();
            room.quickAdd(sp.id, () => { MTW.render(); room.openBoard(sp.id); });
            return;
          }
          if (e.target.closest('[data-add]')) {
            m.close();
            ui.itemForm({ presetSpaceId: sp.id, onDone: () => { MTW.render(); room.openBoard(sp.id); } });
            return;
          }
          if (e.target.closest('[data-arrange]')) {
            state.items.forEach(async (it, i) => {
              await model.saveItem(Object.assign({}, it, {
                pos: { x: 14 + (i % 3) * 26, y: 18 + Math.floor(i / 3) * 30 }, z: Date.now() + i,
              }));
            });
            setTimeout(draw, 120);
            ui.toast('已经排整齐了');
          }
        });
      },
    });
    return m;
  };

  /* ============================================================
     上传自己的房间平面图
     ============================================================ */
  room.uploadFloorplan = function (spaceId) {
    const sp = model.space(spaceId);
    if (!sp) return;
    util.pickImage(async (d) => {
      try {
        const im = await loadImage(d);
        const ratio = +(im.width / im.height).toFixed(3);
        await store.upsert('spaces', Object.assign({}, sp, {
          floorplan: d, floorRatio: ratio, layout: 'plan',
        }));
        ui.toast('平面图放好了，点空白处就能摆家具');
        MTW.render();
      } catch (e) { ui.toast('这张图读不出来，换一张试试'); }
    });
  };
})();
