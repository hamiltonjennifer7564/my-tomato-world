/* ============================================================
   model.js · 数据模型、示例数据、智能建议、搜索
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { store, util } = MTW;
  const model = (MTW.model = {});
  const uid = util.uid;

  /* ---------------- 分类字典 ---------------- */
  const CAT_TREE = [
    ['电子产品', ['充电设备', ['数据线及充电器'], '电脑与配件', '影音设备']],
    ['证件与卡片', []],
    ['衣物鞋帽', ['大衣外套', '内搭', '短袖', '长袖', '裙子', '裤子', '袜子', '内衣裤', '上衣', '鞋靴']],
    ['书籍文具', ['书籍', '文具']],
    ['护肤化妆', ['护肤', '彩妆']],
    ['药品健康', ['药品', '保健护理']],
    ['食品饮料', ['零食', '饮品', '食材']],
    ['生活杂物', ['雨具', '清洁用品', '随身小物']],
    ['运动户外', ['运动器材', '户外用品']],
    ['纪念收藏', []],
  ];

  const KEYWORDS = [
    { k: '充电器|数据线|充电头|电源|插头|充电宝|插排', path: ['电子产品', '充电设备', '数据线及充电器'], label: '充电设备' },
    { k: '耳机|音箱|音响|麦克风', path: ['电子产品', '影音设备'], label: '影音设备' },
    { k: '电脑|笔记本|键盘|鼠标|平板|iPad|显示器|硬盘|U盘', path: ['电子产品', '电脑与配件'], label: '电脑配件' },
    { k: '手机|iPhone', path: ['电子产品'], label: '电子产品' },
    { k: '身份证|护照|学生证|银行卡|社保卡|驾照|证件|户口', path: ['证件与卡片'], label: '证件' },
    { k: '雨伞|伞', path: ['生活杂物', '雨具'], label: '雨具' },
    { k: '洗衣液|纸巾|湿巾|清洁|拖把|垃圾袋', path: ['生活杂物', '清洁用品'], label: '清洁用品' },
    { k: '大衣|羽绒服|外套|风衣|棉服', path: ['衣物鞋帽', '大衣外套'], label: '大衣外套' },
    { k: '内衣|内裤|文胸|秋衣|秋裤|保暖内衣', path: ['衣物鞋帽', '内衣裤'], label: '内衣裤' },
    { k: '内搭|打底|背心|吊带', path: ['衣物鞋帽', '内搭'], label: '内搭' },
    { k: '短袖|T恤', path: ['衣物鞋帽', '短袖'], label: '短袖' },
    { k: '裙', path: ['衣物鞋帽', '裙子'], label: '裙子' },
    { k: '袜', path: ['衣物鞋帽', '袜子'], label: '袜子' },
    { k: '裤', path: ['衣物鞋帽', '裤子'], label: '裤子' },
    { k: '长袖|卫衣|毛衣|衬衫|针织', path: ['衣物鞋帽', '长袖'], label: '长袖' },
    { k: '衣|围巾|帽', path: ['衣物鞋帽', '上衣'], label: '衣物' },
    { k: '鞋|靴|运动鞋|跑鞋|球鞋|板鞋|皮鞋|高跟鞋|凉鞋|拖鞋', path: ['衣物鞋帽', '鞋靴'], label: '鞋' },
    { k: '书|教材|小说|笔记|本子|手账|课本|绘本', path: ['书籍文具', '书籍'], label: '书籍' },
    { k: '笔|尺子|胶带|文具|订书机', path: ['书籍文具', '文具'], label: '文具' },
    { k: '面霜|洗面奶|乳液|精华|护肤|面膜|防晒', path: ['护肤化妆', '护肤'], label: '护肤' },
    { k: '口红|粉底|眼影|眉笔|化妆', path: ['护肤化妆', '彩妆'], label: '彩妆' },
    { k: '药|感冒|创可贴|维生素|体温计|止痛', path: ['药品健康', '药品'], label: '药品' },
    { k: '零食|饼干|巧克力|糖|坚果|薯片|辣条', path: ['食品饮料', '零食'], label: '零食' },
    { k: '牛奶|咖啡|茶|饮料|水', path: ['食品饮料', '饮品'], label: '饮品' },
    { k: '球|瑜伽|跳绳|哑铃|运动|帐篷|登山|护膝|球拍|瑜伽垫', path: ['运动户外', '运动器材'], label: '运动器材' },
    { k: '照片|相册|纪念|礼物|票根', path: ['纪念收藏'], label: '纪念收藏' },
    { k: '钥匙|门卡', path: ['生活杂物', '随身小物'], label: '随身小物' },
  ];

  /* ---------------- 初始化 / 示例数据 ---------------- */
  model.bootstrap = async function () {
    if ((store.data.spaces || []).length) return false;
    const today = util.todayISO();

    /* — 分类 — */
    const cats = [];
    function addCats(items, parentId) {
      (items || []).forEach((it) => {
        const name = Array.isArray(it) ? it[0] : it;
        const node = { id: uid('cat'), name, parentId: parentId || null, order: cats.length };
        cats.push(node);
        if (Array.isArray(it) && it[1]) addCats(it[1], node.id);
      });
    }
    addCats(CAT_TREE, null);
    store.data.cats = cats;
    const catId = (path) => {
      let parent = null;
      for (const name of path) {
        const found = cats.find((c) => c.name === name && (c.parentId || null) === (parent || null));
        if (!found) { const n = { id: uid('cat'), name, parentId: parent || null, order: cats.length }; cats.push(n); parent = n.id; }
        else parent = found.id;
      }
      return parent;
    };

    /* — 空间 — */
    const S = [];
    function space(name, type, parentId, extra) {
      const s = Object.assign({ id: uid('sp'), name, type, parentId: parentId || null, icon: '', photo: '', x: 8, y: 10, w: 0, h: 0, notes: '', order: S.length, createdAt: Date.now() }, extra || {});
      S.push(s); return s;
    }
    const home = space('我的家', 'home', null, { icon: '🏠' });
    const dorm = space('宿舍', 'room', home.id, { icon: '🛏️', x: 0, y: 0, w: 100, h: 100 });
    const desk = space('书桌', 'furniture', dorm.id, { icon: '🪑', x: 6, y: 12 });
    const drawer = space('右侧抽屉', 'container', desk.id, { icon: '🗄️', x: 34, y: 12 });
    const box = space('桌面收纳盒', 'container', desk.id, { icon: '🧺', x: 34, y: 46 });
    const wardrobe = space('衣柜', 'furniture', dorm.id, { icon: '🚪', x: 62, y: 12 });
    const upper = space('衣柜上层', 'container', wardrobe.id, { icon: '📦', x: 62, y: 46 });
    const lower = space('衣柜下层', 'container', wardrobe.id, { icon: '👕', x: 62, y: 74 });
    const door = space('门口', 'furniture', dorm.id, { icon: '🚪', x: 6, y: 76 });
    const shoe = space('鞋柜', 'container', door.id, { icon: '👟', x: 34, y: 76 });
    const bed = space('床', 'furniture', dorm.id, { icon: '🛌', x: 84, y: 46 });
    const underbed = space('床底收纳箱', 'container', bed.id, { icon: '🧳', x: 84, y: 74 });
    store.data.spaces = S;

    /* — 物品 — */
    const items = [];
    const item = (name, spaceObj, catPath, extra) => {
      items.push(Object.assign({
        id: uid('it'), name, photo: '', spaceId: spaceObj.id, catId: catId(catPath),
        qty: 1, unit: '个', notes: '', freq: 'normal', scenes: [], createdAt: Date.now() - Math.floor(Math.random() * 40) * 86400000,
        updatedAt: Date.now(), lastUsedAt: Date.now() - Math.floor(Math.random() * 10) * 86400000, useCount: 1,
      }, extra || {}));
    };
    item('65W 充电器', drawer, ['电子产品', '充电设备', '数据线及充电器'], { qty: 2, freq: 'high', notes: '白色，出差也带一个' });
    item('Type-C 数据线', drawer, ['电子产品', '充电设备', '数据线及充电器'], { qty: 3, freq: 'high' });
    item('蓝牙耳机', box, ['电子产品', '影音设备'], { freq: 'high' });
    item('身份证', drawer, ['证件与卡片'], { freq: 'low', notes: '和银行卡放在同一个卡包里' });
    item('学生证', drawer, ['证件与卡片'], { freq: 'normal' });
    item('雨伞', shoe, ['生活杂物', '雨具'], { freq: 'high', notes: '黑色折叠伞' });
    item('钥匙', shoe, ['生活杂物'], { freq: 'high' });
    item('冬季羽绒服', upper, ['衣物鞋帽', '上衣'], { freq: 'low', notes: '换季收纳，抽真空袋' });
    item('运动鞋', lower, ['衣物鞋帽', '鞋靴'], { freq: 'normal' });
    item('英语六级真题', desk, ['书籍文具'], { freq: 'normal' });
    item('笔记本', box, ['书籍文具'], { qty: 2 });
    item('感冒药', drawer, ['药品健康'], { freq: 'low', notes: '有效期到 2027.03' });
    item('护手霜', box, ['护肤化妆'], { freq: 'normal' });
    item('登山包', underbed, ['运动户外'], { freq: 'low' });
    item('朋友送的手账本', underbed, ['纪念收藏'], { freq: 'low', notes: '18 岁生日礼物' });
    store.data.items = items;

    /* — 待办 — */
    store.data.todos = [
      { id: uid('td'), title: '取快递（菜鸟驿站）', notes: '', due: today, priority: 1, done: false, createdAt: Date.now(), postponed: 0 },
      { id: uid('td'), title: '回复社团的消息', notes: '', due: today, priority: 2, done: false, createdAt: Date.now(), postponed: 0 },
      { id: uid('td'), title: '买洗发水', notes: '快用完了', due: util.addDays(today, 1), priority: 2, done: false, createdAt: Date.now(), postponed: 0 },
      { id: uid('td'), title: '交本月水电费', notes: '', due: util.addDays(today, 2), priority: 1, done: false, createdAt: Date.now(), postponed: 0 },
      { id: uid('td'), title: '写传播学作业提纲', notes: '', due: util.addDays(today, 3), priority: 1, done: false, createdAt: Date.now(), postponed: 0 },
      { id: uid('td'), title: '整理宿舍桌面', notes: '', due: null, priority: 3, done: false, createdAt: Date.now(), postponed: 0 },
      { id: uid('td'), title: '给妈妈打电话', notes: '', due: util.addDays(today, -1), priority: 2, done: true, createdAt: Date.now() - 86400000, doneAt: Date.now(), postponed: 0 },
    ];

    /* — 长期计划 — */
    store.data.plans = [
      {
        id: uid('pl'), title: '英语六级备考', desc: '每天 40 分钟，周末做一套真题。', area: '学习', color: 'sky',
        start: util.addDays(today, -21), end: util.addDays(today, 60), createdAt: Date.now(),
        milestones: [
          { id: uid('ms'), title: '背完核心词汇第一轮', done: true },
          { id: uid('ms'), title: '完成 6 套真题', done: false },
          { id: uid('ms'), title: '模考达到 500 分', done: false },
        ],
        tasks: [
          { id: uid('tk'), title: '今晚听力 20 分钟', done: true },
          { id: uid('tk'), title: '整理错题本', done: false },
        ],
      },
      {
        id: uid('pl'), title: '个人作品集整理', desc: '把实习、自媒体和课程作业整理成一个在线作品集。', area: '事业', color: 'tomato',
        start: util.addDays(today, -7), end: util.addDays(today, 90), createdAt: Date.now(),
        milestones: [
          { id: uid('ms'), title: '列出作品清单', done: true },
          { id: uid('ms'), title: '完成 3 个案例的排版', done: false },
          { id: uid('ms'), title: '上线并请朋友反馈', done: false },
        ],
        tasks: [{ id: uid('tk'), title: '收集实习期间的作品素材', done: false }],
      },
    ];

    /* — 纪念日 — */
    const year = new Date().getFullYear();
    store.data.annivs = [
      { id: uid('an'), title: '妈妈的生日', date: year + '-03-08', type: 'birthday', person: '妈妈', photo: '', notes: '提前订蛋糕', yearly: true, remindDays: 7, createdAt: Date.now() },
      { id: uid('an'), title: '我们的纪念日', date: year + '-12-20', type: 'love', person: '', photo: '', notes: '', yearly: true, remindDays: 3, createdAt: Date.now() },
      { id: uid('an'), title: '大学毕业', date: (year + 1) + '-06-20', type: 'memory', person: '', photo: '', notes: '想拍一组毕业照', yearly: false, remindDays: 30, createdAt: Date.now() },
    ];

    /* — 人生记录 — */
    store.data.events = [
      { id: uid('ev'), title: '进入大学', date: (year - 2) + '-09-01', category: '学业', photo: '', desc: '第一次离开家，开始了集体生活。', people: '', feeling: '紧张又兴奋', createdAt: Date.now() },
      { id: uid('ev'), title: '第一次实习', date: (year - 1) + '-07-10', category: '工作', photo: '', desc: '在中国工业报社做采编实习，第一次看到自己的名字出现在稿件上。', people: '带我的编辑老师', feeling: '觉得自己真的可以做内容', createdAt: Date.now() },
      { id: uid('ev'), title: '第一次独自旅行', date: (year - 1) + '-10-02', category: '旅行', photo: '', desc: '一个人去了青岛，在海边坐了一下午。', people: '', feeling: '自由', createdAt: Date.now() },
      { id: uid('ev'), title: '完成第一个个人项目', date: year + '-05-18', category: '成长', photo: '', desc: '把自媒体账号做到了第一条 450 万播放的内容。', people: '', feeling: '原来坚持是有回声的', createdAt: Date.now() },
    ];

    store.data.settings = { name: '我', avatar: '🍅', notify: false, remindDays: 3, aiEndpoint: '', aiKey: '', onboarded: false };
    store.data.meta = { version: 1, habits: {}, seededAt: Date.now() };

    for (const k of ['cats', 'spaces', 'items', 'todos', 'plans', 'annivs', 'events', 'settings', 'meta']) await store.save(k);
    return true;
  };

  /* ---------------- 空间 ---------------- */
  model.spaces = () => store.list('spaces');
  model.space = (id) => store.one('spaces', id);
  model.roots = () => model.spaces().filter((s) => !s.parentId);
  model.children = (id) => model.spaces().filter((s) => s.parentId === (id || null)).sort((a, b) => (a.order || 0) - (b.order || 0));
  model.spacePath = function (id) {
    const out = []; let cur = model.space(id); let guard = 0;
    while (cur && guard++ < 20) { out.unshift(cur); cur = cur.parentId ? model.space(cur.parentId) : null; }
    return out;
  };
  model.pathText = (id, sep = ' › ') => model.spacePath(id).map((s) => s.name).join(sep);
  model.descendants = function (id) {
    const out = []; const walk = (pid) => model.children(pid).forEach((c) => { out.push(c); walk(c.id); }); walk(id); return out;
  };
  model.spaceDepth = (id) => Math.max(0, model.spacePath(id).length - 1);
  model.itemsIn = function (id, deep) {
    const ids = deep ? [id].concat(model.descendants(id).map((s) => s.id)) : [id];
    return store.list('items').filter((it) => ids.includes(it.spaceId));
  };
  model.countIn = (id) => model.itemsIn(id, true).length;
  model.spaceTypeLabel = { home: '家', work: '公司', dorm: '宿舍', studio: '工作室', other: '地点', room: '房间', furniture: '家具', container: '收纳位' };

  model.addSpace = function (parentId, name, type, icon) {
    const sibs = model.children(parentId);
    // 新空间的排序接在最大值后面，避免和已有空间撞号（撞号后拖动排序会失效）
    const nextOrder = sibs.reduce((m, k) => Math.max(m, Number(k.order) || 0), -1) + 1;
    const s = {
      id: uid('sp'), name: name || '新空间', type: type || 'container', parentId: parentId || null,
      icon: icon || (type === 'home' ? '🏠' : type === 'work' ? '🏢' : type === 'dorm' ? '🛏️' : type === 'studio' ? '🎨' : type === 'other' ? '📍' : type === 'room' ? '🛏️' : type === 'furniture' ? '🪑' : '📦'),
      photo: '', notes: '', order: nextOrder, createdAt: Date.now(),
      x: 8 + (sibs.length % 3) * 28, y: 12 + Math.floor(sibs.length / 3) * 30,
    };
    store.upsert('spaces', s);
    return s;
  };

  model.removeSpace = function (id) {
    const kids = model.descendants(id);
    const all = [id].concat(kids.map((k) => k.id));
    const affected = store.list('items').filter((it) => all.includes(it.spaceId));
    // 物品移到父空间，避免丢失
    const parent = model.space(id) ? model.space(id).parentId : null;
    store.data.items = store.list('items').map((it) => all.includes(it.spaceId) ? Object.assign({}, it, { spaceId: parent || null }) : it);
    store.data.spaces = model.spaces().filter((s) => !all.includes(s.id));
    return Promise.all([store.save('spaces'), store.save('items')]).then(() => affected.length);
  };

  /* ---------------- 分类 ---------------- */
  model.cats = () => store.list('cats');
  model.cat = (id) => store.one('cats', id);
  model.catPath = function (id) {
    const out = []; let cur = model.cat(id); let guard = 0;
    while (cur && guard++ < 10) { out.unshift(cur); cur = cur.parentId ? model.cat(cur.parentId) : null; }
    return out;
  };
  model.catPathText = (id) => model.catPath(id).map((c) => c.name).join(' › ') || '未分类';
  model.catTop = () => model.cats().filter((c) => !c.parentId);
  model.ensureCatPath = function (path) {
    let parent = null;
    for (const name of path) {
      let node = model.cats().find((c) => c.name === name && (c.parentId || null) === (parent || null));
      if (!node) {
        node = { id: uid('cat'), name, parentId: parent || null, order: model.cats().length };
        store.data.cats.push(node);
      }
      parent = node.id;
    }
    store.save('cats');
    return parent;
  };
  model.addCat = function (name, parentId) {
    const c = { id: uid('cat'), name, parentId: parentId || null, order: model.cats().length };
    store.data.cats.push(c); store.save('cats'); return c;
  };

  /* ---------------- 物品 ---------------- */
  model.items = () => store.list('items');
  model.item = (id) => store.one('items', id);
  model.saveItem = function (it) {
    const now = Date.now();
    const rec = Object.assign({}, it, { updatedAt: now });
    if (!rec.id) rec.id = uid('it');
    if (!rec.createdAt) rec.createdAt = now;
    return store.upsert('items', rec).then(() => rec);
  };
  model.moveItem = function (id, spaceId) {
    const it = model.item(id); if (!it) return;
    return model.saveItem(Object.assign({}, it, { spaceId }));
  };
  model.touchItem = function (id) {
    const it = model.item(id); if (!it) return;
    return model.saveItem(Object.assign({}, it, { lastUsedAt: Date.now(), useCount: (it.useCount || 0) + 1 }));
  };
  model.deleteItem = function (id) {
    const it = model.item(id);
    store.remove('items', id);
    return it;
  };

  /* ---------------- 场景集合 ---------------- */
  model.scenes = function () {
    const map = {};
    model.items().forEach((it) => (it.scenes || []).forEach((s) => { map[s] = (map[s] || 0) + 1; }));
    const preset = ['出门必带', '旅行用品', '学习用品', '运动装备'];
    preset.forEach((p) => { if (!(p in map)) map[p] = 0; });
    return Object.keys(map).map((name) => ({ name, count: map[name] }));
  };

  /* ---------------- 待办 ---------------- */
  model.todos = () => store.list('todos');
  model.saveTodo = function (t) {
    if (!t.id) t.id = uid('td');
    if (!t.createdAt) t.createdAt = Date.now();
    return store.upsert('todos', t).then(() => t);
  };
  model.toggleTodo = function (id, done) {
    const t = store.one('todos', id); if (!t) return;
    return model.saveTodo(Object.assign({}, t, { done, doneAt: done ? Date.now() : null }));
  };
  model.postponeTodo = function (id, days = 1) {
    const t = store.one('todos', id); if (!t) return;
    const base = t.due || util.todayISO();
    return model.saveTodo(Object.assign({}, t, { due: util.addDays(base, days), postponed: (t.postponed || 0) + 1 }));
  };
  model.todoBuckets = function () {
    const today = util.todayISO();
    const open = model.todos().filter((t) => !t.done);
    const overdue = open.filter((t) => t.due && util.diffDays(today, t.due) < 0);
    const dueToday = open.filter((t) => t.due && util.diffDays(today, t.due) === 0);
    const week = open.filter((t) => t.due && util.diffDays(today, t.due) > 0 && util.diffDays(today, t.due) <= 7);
    const later = open.filter((t) => t.due && util.diffDays(today, t.due) > 7);
    const someday = open.filter((t) => !t.due);
    const done = model.todos().filter((t) => t.done);
    return { overdue, dueToday, week, later, someday, done, open };
  };

  /* ---------------- 计划 ---------------- */
  model.plans = () => store.list('plans');
  model.savePlan = function (p) {
    if (!p.id) p.id = uid('pl');
    if (!p.createdAt) p.createdAt = Date.now();
    return store.upsert('plans', p).then(() => p);
  };
  model.planProgress = function (p) {
    const ms = p.milestones || [], tk = p.tasks || [];
    const total = ms.length + tk.length;
    if (!total) return 0;
    const done = ms.filter((m) => m.done).length + tk.filter((t) => t.done).length;
    return Math.round((done / total) * 100);
  };
  model.togglePlanItem = function (planId, kind, itemId) {
    const p = model.plan(planId); if (!p) return;
    const list = (p[kind] || []).map((x) => x.id === itemId ? Object.assign({}, x, { done: !x.done }) : x);
    return model.savePlan(Object.assign({}, p, { [kind]: list }));
  };
  model.plan = (id) => store.one('plans', id);

  /* ---------------- 纪念日 ---------------- */
  model.annivs = () => store.list('annivs');
  model.saveAnniv = function (a) {
    if (!a.id) a.id = uid('an');
    if (!a.createdAt) a.createdAt = Date.now();
    return store.upsert('annivs', a).then(() => a);
  };
  model.nextAnniv = function (a) {
    const today = util.todayISO();
    const src = util.parseISO(a.date);
    if (!src) return { date: today, days: 0, age: 0 };
    let next = new Date(src);
    const now = util.parseISO(today);
    if (a.yearly) {
      next.setFullYear(now.getFullYear());
      if (util.fmtISO(next) < today) next.setFullYear(now.getFullYear() + 1);
      const age = now.getFullYear() - src.getFullYear();
      return { date: util.fmtISO(next), days: util.diffDays(today, util.fmtISO(next)), age: age > 0 ? age : 0 };
    }
    return { date: util.fmtISO(next), days: util.diffDays(today, util.fmtISO(next)), age: 0 };
  };
  model.upcomingAnnivs = function (n = 3) {
    return model.annivs().map((a) => Object.assign({}, a, model.nextAnniv(a)))
      .filter((a) => a.days >= 0).sort((a, b) => a.days - b.days).slice(0, n);
  };

  /* ---------------- 人生记录 ---------------- */
  model.events = () => store.list('events');
  model.saveEvent = function (e) {
    if (!e.id) e.id = uid('ev');
    if (!e.createdAt) e.createdAt = Date.now();
    return store.upsert('events', e).then(() => e);
  };
  model.eventYears = function () {
    const map = {};
    model.events().forEach((e) => { const y = (e.date || '').slice(0, 4) || '未填'; (map[y] = map[y] || []).push(e); });
    return Object.keys(map).sort((a, b) => b.localeCompare(a)).map((y) => ({
      year: y, items: map[y].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    }));
  };

  /* 分类补齐（v54）：内置分类树细化后，老用户数据里也要补上新分类。
     只增不改不删：已有分类的 id、名字不动；顺手按内置顺序重排 order，
     用户自定义的分类排在后面、保持原相对顺序。 */
  model.ensureCats = async function () {
    if (!store.data.cats) store.data.cats = [];
    const cats = store.data.cats;
    let changed = false;
    const findOrAdd = (name, parentId) => {
      let node = cats.find((c) => c.name === name && (c.parentId || null) === (parentId || null));
      if (!node) {
        node = { id: uid('cat'), name, parentId: parentId || null, order: cats.length };
        cats.push(node); changed = true;
      }
      return node;
    };
    const walk = (items, parentId) => (items || []).forEach((it) => {
      const name = Array.isArray(it) ? it[0] : it;
      const node = findOrAdd(name, parentId);
      if (Array.isArray(it) && it[1]) walk(it[1], node.id);
    });
    walk(CAT_TREE, null);
    const seq = [];
    const walkSeq = (items, parentId) => (items || []).forEach((it) => {
      const name = Array.isArray(it) ? it[0] : it;
      const node = cats.find((c) => c.name === name && (c.parentId || null) === (parentId || null));
      if (node) { seq.push(node.id); if (Array.isArray(it) && it[1]) walkSeq(it[1], node.id); }
    });
    walkSeq(CAT_TREE, null);
    const rest = cats.filter((c) => !seq.includes(c.id)).sort((a, b) => (a.order || 0) - (b.order || 0));
    seq.concat(rest.map((c) => c.id)).forEach((id, i) => {
      const node = cats.find((c) => c.id === id);
      if (node && node.order !== i) { node.order = i; changed = true; }
    });
    if (changed) await store.save('cats');
    return changed;
  };

  /* ---------------- 智能：分类建议 ---------------- */
  model.classify = function (name) {
    if (!name) return null;
    for (const rule of KEYWORDS) {
      if (new RegExp(rule.k, 'i').test(name)) {
        return { path: rule.path, label: rule.label, confidence: 0.86, reason: '名称里出现了「' + rule.label + '」相关的词' };
      }
    }
    return null;
  };

  model.classifyImage = async function (dataUrl) {
    const s = store.settings();
    if (s.aiEndpoint && s.aiKey) {
      try {
        const res = await fetch(s.aiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.aiKey },
          body: JSON.stringify({ image: dataUrl, task: 'classify' }),
        });
        const j = await res.json();
        if (j && j.name) return { name: j.name, path: j.path, source: 'ai', confidence: j.confidence || 0.9, reason: '由 AI 接口识别' };
      } catch (e) { /* 静默降级 */ }
    }
    return null;
  };

  /* ---------------- 智能：收纳位置建议 ---------------- */
  const LOC_RULES = [
    { k: '雨伞|伞|钥匙|门卡', pref: ['门口', '玄关', '鞋柜'], why: '出门时顺手就能拿到', w: 7 },
    { k: '身份证|护照|学生证|银行卡|社保|证件', pref: ['抽屉', '文件', '收纳盒', '柜'], why: '证件集中放在固定位置，找的时候不慌', w: 5 },
    { k: '充电|数据线|插头|充电宝|硬盘|U盘', pref: ['抽屉', '桌面', '书桌', '收纳盒'], why: '和电子配件放在一起，下次不用翻箱倒柜', w: 5 },
    { k: '药|创可贴|维生素|体温计', pref: ['抽屉', '柜', '收纳盒'], why: '药品集中收纳，需要时能立刻找到', w: 4 },
    { k: '羽绒|厚被|换季|冬|大衣', pref: ['上层', '衣柜', '床底', '收纳箱'], why: '低频、占地方，适合放在高处或床底', w: 5 },
    { k: '鞋|靴', pref: ['鞋柜', '门口'], why: '进门就换，放在门口最顺手', w: 6 },
    { k: '书|教材|真题|笔记', pref: ['书桌', '桌面', '书架', '收纳盒'], why: '学习用品放在书桌附近，减少启动成本', w: 4 },
    { k: '零食|饼干|咖啡|茶', pref: ['抽屉', '桌面', '收纳盒'], why: '常用小物放在手边，拿取不用起身', w: 3 },
    { k: '洗衣|清洁|纸巾|湿巾', pref: ['柜', '收纳箱', '床底'], why: '囤货类物品可以放在不常打开的位置', w: 3 },
  ];

  model.suggestLocation = function (draft) {
    /* 顶层地点本身不是收纳位：按 parentId 排除（含新地点类型 work/dorm/studio/other，
       旧数据里顶层都是 type=home，效果与原来一致） */
    const spaces = model.spaces().filter((s) => !!s.parentId);
    if (!spaces.length) return [];
    const name = draft.name || '';
    const habits = (store.data.meta && store.data.meta.habits) || {};
    const catKey = draft.catId || 'none';
    const scenes = draft.scenes || [];
    const freq = draft.freq || 'normal';

    const scored = spaces.map((sp) => {
      const path = model.spacePath(sp.id).map((s) => s.name).join(' ');
      const depth = model.spaceDepth(sp.id);
      let score = 0; const reasons = [];

      LOC_RULES.forEach((r) => {
        if (new RegExp(r.k, 'i').test(name)) {
          const hit = r.pref.some((p) => path.includes(p));
          if (hit) { score += r.w; reasons.push(r.why); }
        }
      });

      if (scenes.includes('出门必带') && /门口|玄关|鞋柜/.test(path)) { score += 4; reasons.push('属于「出门必带」，放在门口不容易忘'); }
      if (scenes.includes('旅行用品') && /收纳|箱|柜/.test(path)) { score += 2; }

      const sameCat = model.itemsIn(sp.id).filter((it) => it.catId === catKey).length;
      if (sameCat) { score += Math.min(6, sameCat * 2); reasons.push('这里已经放着 ' + sameCat + ' 件同类物品'); }

      const habit = habits[catKey + ':' + sp.id] || 0;
      if (habit) { score += Math.min(8, habit * 3); reasons.push('你之前常把这类东西放在这里'); }

      const shallow = Math.max(0, 4 - depth);
      if (freq === 'high') { score += shallow; if (depth <= 2) reasons.push('常用物品，位置越浅越好拿'); }
      if (freq === 'low') {
        if (sp.type === 'container') score += 1.5;
        if (/上层|床底|收纳箱|柜顶/.test(path)) { score += 3; reasons.push('不常使用，适合收在高处或床底'); }
      }
      if (sp.type === 'container') score += 0.6;

      return { spaceId: sp.id, name: sp.name, path: model.pathText(sp.id), score, depth, reason: reasons[0] || '空间还比较空，方便整理' };
    });

    return scored.sort((a, b) => b.score - a.score).filter((s, i) => i < 3 && s.score > 0.5)
      .map((s) => Object.assign({}, s, { score: Math.round(s.score * 10) / 10, reason: s.reason }));
  };

  model.learnHabit = function (catId, spaceId) {
    if (!catId || !spaceId) return;
    const meta = store.data.meta || (store.data.meta = {});
    const habits = meta.habits || (meta.habits = {});
    const key = catId + ':' + spaceId;
    habits[key] = (habits[key] || 0) + 1;
    store.save('meta');
  };

  /* ---------------- 搜索 ---------------- */
  model.matchText = (hay, q) => String(hay || '').toLowerCase().includes(String(q).toLowerCase());

  model.searchItems = function (q, filters = {}) {
    let list = model.items();
    if (filters.spaceId) {
      const ids = [filters.spaceId].concat(model.descendants(filters.spaceId).map((s) => s.id));
      list = list.filter((it) => ids.includes(it.spaceId));
    }
    if (filters.scene) list = list.filter((it) => (it.scenes || []).includes(filters.scene));
    if (filters.freq) list = list.filter((it) => (it.freq || 'normal') === filters.freq);
    if (filters.catId) {
      const catIds = [filters.catId].concat(model.descendantsOfCat(filters.catId).map((c) => c.id));
      list = list.filter((it) => catIds.includes(it.catId));
    }
    if (q) {
      list = list.filter((it) => model.matchText(it.name, q) || model.matchText(it.notes, q) ||
        model.matchText(model.pathText(it.spaceId), q) || model.matchText(model.catPathText(it.catId), q) ||
        (it.scenes || []).some((s) => model.matchText(s, q)));
    }
    return list;
  };

  model.descendantsOfCat = function (id) {
    const out = []; const walk = (pid) => model.cats().filter((c) => c.parentId === pid).forEach((c) => { out.push(c); walk(c.id); }); walk(id); return out;
  };

  model.globalSearch = function (q) {
    q = String(q || '').trim();
    if (!q) return [];
    const out = [];
    model.searchItems(q).slice(0, 8).forEach((it) => out.push({
      type: 'item', icon: it.photo ? 'img' : util.emojiOf(it.name), thumb: it.photo,
      title: it.name, sub: model.pathText(it.spaceId) + ' · ' + model.catPathText(it.catId),
      hash: '#/items?q=' + encodeURIComponent(q) + '&focus=' + it.id, id: it.id,
    }));
    model.spaces().filter((s) => model.matchText(s.name, q)).slice(0, 4).forEach((s) => out.push({
      type: 'space', icon: s.icon || '📦', title: s.name, sub: model.pathText(s.id),
      hash: '#/space/' + s.id,
    }));
    model.todos().filter((t) => model.matchText(t.title, q) || model.matchText(t.notes, q)).slice(0, 3).forEach((t) => out.push({
      type: 'todo', icon: '✅', title: t.title, sub: t.done ? '已完成' : (t.due ? '截止 ' + util.fmtCN(t.due) : '待办'),
      hash: '#/plans?focus=' + t.id,
    }));
    model.annivs().filter((a) => model.matchText(a.title, q) || model.matchText(a.person, q)).slice(0, 3).forEach((a) => out.push({
      type: 'anniv', icon: '🎂', title: a.title, sub: util.fmtCN(a.date, true), hash: '#/calendar',
    }));
    model.events().filter((e) => model.matchText(e.title, q) || model.matchText(e.desc, q)).slice(0, 3).forEach((e) => out.push({
      type: 'event', icon: '🌱', title: e.title, sub: (e.date || '') + ' · ' + (e.category || '记录'), hash: '#/timeline',
    }));
    return out.slice(0, 12);
  };

  /* ---------------- 概况 ---------------- */
  model.stats = function () {
    const b = model.todoBuckets();
    return {
      items: model.items().length,
      spaces: model.spaces().length,
      today: b.dueToday.length + b.overdue.length,
      plans: model.plans().length,
      annivs: model.annivs().length,
      events: model.events().length,
      upcoming: model.upcomingAnnivs(1)[0] || null,
    };
  };

  model.reminders = function () {
    const b = model.todoBuckets();
    const s = store.settings();
    const soon = model.upcomingAnnivs(5).filter((a) => a.days <= (s.remindDays || 3));
    const out = [];
    if (b.overdue.length) out.push({ kind: 'overdue', text: '有 ' + b.overdue.length + ' 件事已经过期了，要不要今天补上？', hash: '#/plans' });
    if (b.dueToday.length) out.push({ kind: 'today', text: '今天有 ' + b.dueToday.length + ' 件事要做，先从最小的一件开始吧。', hash: '#/plans' });
    soon.forEach((a) => out.push({ kind: 'anniv', text: '「' + a.title + '」还有 ' + a.days + ' 天' + (a.age ? '（第 ' + a.age + ' 年）' : ''), hash: '#/calendar' }));
    return out;
  };

  /* ---------------- 首页 / 平面图 用的派生数据 ---------------- */
  const FREQ_W = { high: 3, normal: 2, low: 1, never: 0 };
  model.freqWeight = (f) => (FREQ_W[f] == null ? 2 : FREQ_W[f]);
  model.freqText = (f) => ({ high: '常用', normal: '一般', low: '少用' }[f] || '一般');

  /* 急 / 重：新字段优先，旧数据用 due + priority 推导，保证兼容 */
  model.todoFlags = function (t) {
    const today = util.todayISO();
    const byDate = !!(t.due && util.diffDays(today, t.due) <= 0);
    return {
      urgent: t.urgent == null ? byDate : !!t.urgent,
      important: t.important == null ? Number(t.priority) === 1 : !!t.important,
    };
  };

  model.homeTodos = function () {
    const today = util.todayISO();
    const rank = (t) => (t.due ? util.diffDays(today, t.due) : 999);
    const urgent = [];
    const heavy = [];
    model.todos().filter((t) => !t.done).forEach((t) => {
      const f = model.todoFlags(t);
      const rec = Object.assign({}, t, f);
      if (f.urgent) urgent.push(rec);
      else if (f.important) heavy.push(rec);
    });
    urgent.sort((a, b) => rank(a) - rank(b) || (a.createdAt || 0) - (b.createdAt || 0));
    heavy.sort((a, b) => rank(a) - rank(b));
    return { urgent, heavy, total: urgent.length + heavy.length };
  };

  /* 地点（顶层空间）与它的空间数 */
  model.places = function () {
    return model.roots().map((s) => ({ s, spaces: model.descendants(s.id).length, items: model.countIn(s.id) }));
  };
  model.placeStats = function () {
    const places = model.places();
    return {
      places: places.length,
      spaces: places.reduce((n, p) => n + p.spaces, 0),
      items: model.items().length,
    };
  };

  /* 一个空间里「按常用度排序」的子空间 */
  model.childrenByUsage = function (id) {
    return model.children(id).map((k) => {
      const deep = model.itemsIn(k.id, true);
      const score = deep.reduce((n, it) => n + model.freqWeight(it.freq) + Math.min(2, Math.max(0, (it.useCount || 0) - 1)), 0);
      return { ...k, items: deep.length, direct: model.itemsIn(k.id, false), score };
    }).sort((a, b) => b.score - a.score || (a.order || 0) - (b.order || 0));
  };

  /* 某个家具/空间里的物品，按常用度排序（首页、家具行共用） */
  model.itemsByUsage = function (id) {
    return model.itemsIn(id, true).slice().sort((a, b) =>
      model.freqWeight(b.freq) - model.freqWeight(a.freq) ||
      (b.useCount || 0) - (a.useCount || 0) ||
      (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  };

  /* 倒数日：接下来最近的日子 */
  model.countdowns = function (n) {
    return model.annivs()
      .map((a) => { const nx = model.nextAnniv(a); return Object.assign({}, a, { nextDate: nx.date, days: nx.days, age: nx.age }); })
      .filter((a) => a.days >= 0)
      .sort((a, b) => a.days - b.days)
      .slice(0, n || 4);
  };

  /* 已经过去多少天：取最近过去的那个日子（有 since 用 since） */
  model.elapsedDay = function () {
    const today = util.todayISO();
    let best = null;
    model.annivs().forEach((a) => {
      const src = a.since || a.date;
      if (!src) return;
      const d = util.diffDays(src, today);
      if (d > 0 && (!best || d < best.days)) best = { title: a.title, days: d, date: src, id: a.id };
    });
    return best;
  };

  /* 某个月：每天有什么（日历点用） */
  model.monthMarks = function (year, month) {
    const map = {};
    const push = (iso, kind) => {
      if (!iso) return;
      const d = util.parseISO(iso);
      if (!d || d.getFullYear() !== year || d.getMonth() !== month) return;
      const k = util.fmtISO(d);
      (map[k] = map[k] || { todos: 0, annivs: 0, events: 0 });
      map[k][kind] += 1;
    };
    model.todos().filter((t) => !t.done).forEach((t) => push(t.due, 'todos'));
    model.annivs().forEach((a) => {
      const nx = model.nextAnniv(a);
      push(nx.date, 'annivs');
      if (a.since) push(a.since, 'annivs');
    });
    model.events().forEach((e) => push(e.date, 'events'));
    return map;
  };

  /* ---------------- 备份 ---------------- */
  model.exportData = function () {
    return JSON.stringify({
      app: 'My Tomato World', version: MTW.version, exportedAt: new Date().toISOString(),
      data: { spaces: store.data.spaces, items: store.data.items, cats: store.data.cats, todos: store.data.todos, plans: store.data.plans, annivs: store.data.annivs, events: store.data.events, settings: store.data.settings, meta: store.data.meta },
    }, null, 2);
  };

  model.importData = async function (json) {
    let obj;
    try { obj = JSON.parse(json); } catch (e) { throw new Error('文件不是有效的 JSON'); }
    const d = obj.data || obj;
    if (!d || !Array.isArray(d.spaces) || !Array.isArray(d.items)) throw new Error('看起来不是 My Tomato World 的备份文件');
    for (const k of ['spaces', 'items', 'cats', 'todos', 'plans', 'annivs', 'events']) if (Array.isArray(d[k])) store.data[k] = d[k];
    if (d.settings) store.data.settings = d.settings;
    if (d.meta) store.data.meta = d.meta;
    for (const k of ['spaces', 'items', 'cats', 'todos', 'plans', 'annivs', 'events', 'settings', 'meta']) await store.save(k);
    return true;
  };

  model.resetAll = async function () {
    await MTW.storage.clear();
    store.data = { spaces: [], items: [], cats: [], todos: [], plans: [], annivs: [], events: [], settings: {}, meta: {} };
    await model.bootstrap();
  };
})();
