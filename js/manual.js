/* ============================================================
   manual.js · 站内使用手册
   - 首页右上角「书」图标打开
   - 竖着往下翻，屏幕正中间那张最大，上下两张按距离缩小
   ============================================================ */
(function () {
  const MTW = window.MTW;

  const CARDS = [
    {
      title: '首页：从地点开始',
      img: '01-home.jpg',
      lead: '首页以地点为入口，点击家、公司或宿舍，进入对应的平面图。',
      steps: [
        '顶上那条是<b>搜索框</b>，点一下就能搜东西（电脑上按 <kbd>Ctrl</kbd>+<kbd>K</kbd> 也行）。',
        '<b>地点卡片</b>是主要入口：点开后查看房间平面图。',
        '搜索、待办、日历和倒数日属于辅助功能，可从辅助入口使用。',
      ],
      tip: '想记东西：点右下角那个红色 ＋。',
    },
    {
      title: '记一件物品',
      img: '02-add-item.jpg',
      lead: '把东西放进一个具体的格子里，以后才找得到。',
      steps: [
        '点右下角 <b>＋</b> → 选「记一件物品」，或在空间页点「放东西」。',
        '表单顶部会显示<b>当前位置</b>，可一键使用，也可以重新选择。',
        '先选位置，再填<b>名字</b>；存放路径按层级展示：<br><b>我的家 › 卧室 › 衣柜</b>。',
        '输入「鞋」「跑鞋」等名称时，分类区会推荐类别；也可以滚动列表手动选择。',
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
        '也可以从「辅助功能」打开物品清单，按 <b>分类 / 场景 / 频率</b> 筛选。',
        '点开一件物品能看到：在哪个房间 → 哪件家具 → 哪一层，还有照片和用了几次。',
      ],
    },
    {
      title: '地点：一张能点的平面图',
      img: '04-plan.jpg',
      lead: '这一页是当前地点的平面图，每个空间都可以直接点击。',
      steps: [
        '从首页点开地点（比如「我的家」），就能看到平面图。',
        '房间上会浮着<b>家具小图标</b>，右上角数字是里面装了几件东西。',
        '<b>点房间</b> = 进去看这个房间里的家具。',
        '<b>点空白处</b> = 弹出菜单：编辑平面图 / 添加空间 / 用照片重建 / 上传平面图。',
        '<b>点家具图标</b> = 直接进入这个家具的收纳空间。',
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
        '<b>打开</b>：点一下家具（不拖）直接查看里面的物品。',
        '想换位置：上面那条<b>「这里的物品」</b>托盘，把物品<b>直接拖到图上的家具</b>（或房间）里；手机上先点物品、再点家具。',
        '删错了？8 秒内点下方的「撤销」。右键（电脑）/ 长按（手机）删除前会先问你一句。',
      ],
    },
    {
      title: '走进家具收纳空间',
      img: '07-room.jpg',
      lead: '点进衣柜、书桌或收纳盒，查看物品在空间中的摆放。',
      steps: [
        '从地点平面图进入房间，再点床、衣柜或书桌，直接查看该家具内容。',
        '画布默认<b>一层一格</b>，可用收纳格旁的加减按钮调整层数和格数。',
        '物品有前后层级；拖动时会抬到前景，松手后位置与图层顺序会保存。',
        '拖动物品右下角把手可调整大小；右键或长按可改图层或删除。',
        '正面视图可按需增加左侧和右侧视图，各视图分别保存物品位置。',
        '衣柜、书柜和其他柜体会显示不同的空间外观。',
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
      title: '设置、演示与备份',
      img: '10-settings.jpg',
      lead: '数据只在你自己的设备上，记得偶尔备份。',
      steps: [
        '「设置」里可以改<b>称呼、头像、今天的一句话</b>。',
        '<b>载入演示数据</b>会在确认后，用示例地点、物品和计划覆盖当前内容。',
        '有问题或建议，可以在「关于与支持」里点「复制微信号」联系作者。',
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
