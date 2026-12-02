/* ============================================================
   manual.js · 站内使用手册
   - 首页右上角「书」图标打开
   - 竖着往下翻，屏幕正中间那张最大，上下两张按距离缩小
   ============================================================ */
(function () {
  const MTW = window.MTW;

  const CARDS = [
    {
      title: '首页：今天都在这儿',
      img: '01-home.jpg',
      lead: '打开就是这一页，从上往下就是「今天怎么过」。',
      steps: [
        '顶上那条是<b>搜索框</b>，点一下就能搜东西（电脑上按 <kbd>Ctrl</kbd>+<kbd>K</kbd> 也行）。',
        '「今天有 N 件待办」分 <b>急</b> 和 <b>重</b> 两行：急 = 今天到期或已过期，重 = 你标了重要的，<b>不用自己打标签</b>。',
        '下面那句斜体是<b>你的座右铭</b>，点一下就能改，回车保存。',
        '小房子卡片是<b>你的地点</b>（我的家、宿舍…），点一下进去。',
        '左下角月历可以<b>按住左右拖</b>翻月；右下角是最近几个倒数日。',
      ],
      tip: '想记东西：点右下角那个红色 ＋。',
    },
    {
      title: '记一件物品',
      img: '02-add-item.jpg',
      lead: '把东西放进一个具体的格子里，以后才找得到。',
      steps: [
        '点右下角 <b>＋</b> → 选「记一件物品」。',
        '填<b>名字</b>（必填），比如「冬天手套」。',
        '点「选择存放位置」，一层层点进去：<br><b>我的家 › 宿舍 › 衣柜 › 衣柜上层</b>。',
        '没有合适的格子？在弹窗最下面输入框里<b>新建一个</b>，比如「床头柜」。',
        '想加照片就点左边那个方块上传；最后点<b>保存</b>。',
      ],
      tip: '位置填得越具体，以后越好找。',
    },
    {
      title: '找东西',
      img: '03-items.jpg',
      lead: '三种找法，随便挑一个顺手的。',
      steps: [
        '首页搜索框，输入「充电器」→ 点结果。',
        '或者电脑按 <kbd>Ctrl</kbd>+<kbd>K</kbd>，一样打开搜索。',
        '或者点底栏「物品」，那里能按 <b>分类 / 场景 / 频率</b> 筛。',
        '点开一件物品能看到：在哪个房间 → 哪件家具 → 哪一层，还有照片和用了几次。',
      ],
    },
    {
      title: '你的家：一张能点的户型图',
      img: '04-plan.jpg',
      lead: '这一页是你家的俯视图，每个方块是一个房间。',
      steps: [
        '底栏「空间」→ 点你的家（比如「我的家」）。',
        '房间上会浮着<b>家具小图标</b>，右上角数字是里面装了几件东西。',
        '<b>点房间</b> = 进去看这个房间里的家具。',
        '<b>点空白处</b> = 弹出菜单：编辑平面图 / 添加空间 / 用照片重建 / 上传平面图。',
        '<b>点家具图标</b> = 弹出面板：进去看看 / 编辑信息 / 换个房间 / 删除。',
      ],
    },
    {
      title: '画房间（编辑平面图）',
      img: '05-edit.jpg',
      lead: '只有「我的家」需要画平面图，卧室、宿舍这些房间不用。',
      steps: [
        '点右上角 <b>「编辑平面图」</b>（按钮会变成红色的「完成」）。',
        '上面出现工具条：<b>✥ 移动</b>、<b>⌫ 橡皮</b>、<b>＋ 家具</b>，以及 8 种房间类型。',
        '<b>先选一个房间类型</b>（客厅/卧室/厨房/卫生间/阳台/走廊/书房/储物）。',
        '在格子上<b>按住拖出一块</b>，松手 → 立刻弹出输入框，<b>直接起名字</b>，回车。',
        '想画 <b>L 形</b>：从这个块上<b>继续往外拖</b>。',
        '<b>画布不够大</b>：拖平面图右边 / 下边 / 右下角的<b>粉色把手</b>，加行加列。',
      ],
      tip: '外墙粗、内墙细，两个房间之间会自动留一个门洞。',
    },
    {
      title: '放家具 · 拖家具',
      img: '06-furniture.jpg',
      lead: '门上、窗上都能单独放一个模块；家具随时能拖。',
      steps: [
        '点工具条里的 <b>「＋ 家具」</b>（光标会变成十字）。',
        '在画布上<b>任意位置点一下</b> → 弹窗填名字（比如「沙发」）→ <b>创建</b>，家具就落在你点的位置。',
        '<b>移动</b>：按住家具小方块直接拖，<b>不用先进编辑模式</b>，松手自动记住。',
        '<b>打开</b>：点一下（不拖）就是打开它，看里面有什么。',
        '想换位置：上面那条<b>「这里的物品」</b>托盘，把物品<b>直接拖到图上的家具</b>（或房间）里；手机上先点物品、再点家具。',
        '删错了？8 秒内点下方的「撤销」。右键（电脑）/ 长按（手机）删除前会先问你一句。',
      ],
    },
    {
      title: '走进一个房间',
      img: '07-room.jpg',
      lead: '点进「宿舍」之后，是一块白板——房间里<b>没有平面图</b>，只摆家具。',
      steps: [
        '在平面图上<b>点房间</b>（比如宿舍）→ 进去。',
        '上面一排是<b>现成家具</b>：床、衣柜、书桌、椅子、沙发……<b>拖到白板上</b>就放好了（手机上点一下也行）。',
        '里面的书桌、衣柜、床都是<b>画布上的方块</b>，<b>随便拖</b>，摆成你房间真实的样子。',
        '点其中一个方块 → 面板里有「进去看看 / 编辑信息 / 换个房间 / 删除」。',
        '页面下方 <b>「从常用到不常用」</b>：每处收纳一行，按使用频率排着里面的东西——一眼就知道常用的堆在哪。',
      ],
    },
    {
      title: '待办与计划',
      img: '08-plans.jpg',
      lead: '「急」和「重」是自动分的，不用你操心。',
      steps: [
        '首页那张卡：<b>急</b> = 今天到期或已过期的，<b>重</b> = 标了「重要」的。',
        '<b>打勾</b>：点任务前面的圆圈。',
        '<b>改内容 / 改日期</b>：点任务文字。',
        '加待办：<b>＋ → 记一件待办</b>，或去「计划」页顶部直接打字回车。',
        '「计划」页里，<b>日常待办</b>做完就完事；<b>长期计划</b>带进度条（比如英语六级备考）。',
      ],
    },
    {
      title: '日历与纪念日',
      img: '09-calendar.jpg',
      lead: '重要日子不会被忘掉。',
      steps: [
        '首页月历<b>按住左右拖</b>就能翻月。',
        '「日历」页：<b>点某一天</b>，右边显示那天有什么事。',
        '右边「重要的日子」是纪念日倒计时。',
        '加纪念日：<b>＋ → 加一个纪念日</b>，填名字和日期（可选「每年重复」）。',
      ],
    },
    {
      title: '设置与备份',
      img: '10-settings.jpg',
      lead: '数据只在你自己的设备上，记得偶尔备份。',
      steps: [
        '「设置」里可以改<b>称呼、头像、今天的一句话</b>。',
        '<b>数据与备份 → 导出</b>：下载一个 JSON，等于整个备份。',
        '<b>数据与备份 → 导入</b>：换手机、换浏览器时恢复。',
        '页面底部「手机访问」会显示局域网地址，同一 Wi-Fi 下手机能直接打开。',
      ],
      tip: '换网址、清浏览器数据、无痕模式都会丢数据——一个月导出一次最稳。',
    },
  ];

  let built = false;
  let root = null, scrollEl = null, cards = [], raf = 0;

  const pad = (n) => String(n).padStart(2, '0');

  function cardHTML(c, i) {
    return '<article class="mcard">' +
      '<div class="mc-head"><span class="mc-no">' + pad(i + 1) + '</span><h3>' + c.title + '</h3></div>' +
      (c.lead ? '<p class="mc-lead">' + c.lead + '</p>' : '') +
      '<ol class="mc-steps">' + c.steps.map((s) => '<li>' + s + '</li>').join('') + '</ol>' +
      '<figure class="mc-shot"><img src="assets/guide/' + c.img + '" alt="' + c.title + '" loading="lazy" decoding="async"></figure>' +
      (c.tip ? '<p class="mc-tip">' + c.tip + '</p>' : '') +
      '</article>';
  }

  function build() {
    if (built) return;
    built = true;
    root = document.createElement('div');
    root.className = 'manual';
    root.id = 'manual';
    root.hidden = true;
    root.innerHTML =
      '<div class="manual-top">' +
      '<div class="mt-tx"><b>使用手册</b><span>上下滑动 · 停在中间那张最大</span></div>' +
      '<button class="manual-x" id="manualClose" aria-label="关闭">✕</button>' +
      '</div>' +
      '<div class="manual-scroll" id="manualScroll">' +
      '<div class="manual-pad"></div>' +
      CARDS.map(cardHTML).join('') +
      '<div class="manual-end">就这些，去用吧 🍅</div>' +
      '<div class="manual-pad"></div>' +
      '</div>';
    document.body.appendChild(root);

    scrollEl = root.querySelector('#manualScroll');
    cards = Array.prototype.slice.call(root.querySelectorAll('.mcard'));
    root.querySelector('#manualClose').addEventListener('click', close);
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && root && !root.hidden) close();
    });
  }

  /* 中间那张最大，越靠边越小 */
  function onScroll() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!scrollEl) return;
      const box = scrollEl.getBoundingClientRect();
      const mid = box.top + box.height / 2;
      const half = box.height / 2;
      for (let i = 0; i < cards.length; i++) {
        const el = cards[i];
        const r = el.getBoundingClientRect();
        const d = Math.min(1, Math.abs((r.top + r.height / 2) - mid) / half);
        const scale = 1 - d * 0.34;
        const op = 1 - d * 0.55;
        el.style.transform = 'scale(' + scale.toFixed(3) + ')';
        el.style.opacity = op.toFixed(3);
      }
    });
  }

  function open() {
    build();
    root.hidden = false;
    document.body.style.overflow = 'hidden';
    // 打开时让第一张正好停在正中间
    const centerFirst = () => {
      const c0 = cards[0];
      if (!c0) return;
      const target = c0.offsetTop - Math.max(0, (scrollEl.clientHeight - c0.offsetHeight) / 2);
      scrollEl.scrollTop = Math.max(0, target);
      onScroll();
    };
    scrollEl.scrollTop = 0;
    setTimeout(centerFirst, 60);
    setTimeout(onScroll, 260);
  }

  function close() {
    if (!root) return;
    root.hidden = true;
    document.body.style.overflow = '';
  }

  MTW.manual = { open: open, close: close };

  const btn = document.getElementById('manualBtn');
  if (btn) btn.addEventListener('click', open);
})();
