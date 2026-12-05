/* ============================================================
   views/settings.js · 设置、备份、AI 预留接口
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { util, model, ui, store, storage } = MTW;
  const esc = util.esc;
  MTW.views = MTW.views || {};

  MTW.views.settings = function (root, args, ctx) {
    const s = store.settings();
    const stats = model.stats();
    const usage = (JSON.stringify(store.data).length / 1024 / 1024).toFixed(2);
    /* 账号与同步卡片（登录版预备：按云端状态渲染） */
    const cloudState = MTW.cloud ? MTW.cloud.state() : 'off';
    const cloudCard =
      '<div class="card set-card">' +
      '<h3>账号与同步</h3>' +
      (cloudState === 'in'
        ? '<div class="desc">已登录：' + esc(MTW.cloud.user.email || '') + '。数据会自动同步到云端，换设备登录就能接着用。</div>' +
          '<div class="row"><div class="tx"><b>最近同步</b><small>' + esc(MTW.cloud.lastSyncText()) + '</small></div>' +
          '<button class="btn ghost" id="btn-cloud-sync">立即同步</button></div>' +
          '<div class="row"><div class="tx"><b>退出登录</b><small>本地数据保留，云端同步暂停</small></div>' +
          '<button class="btn ghost" id="btn-cloud-logout">退出</button></div>'
        : cloudState === 'out'
          ? '<div class="desc">登录后，你的数据会同步到云端，换手机、换电脑登录就能接着用。</div>' +
            '<div class="row"><div class="tx"><b>邮箱登录</b><small>验证码登录，不用记密码</small></div>' +
            '<button class="btn primary" id="btn-cloud-login">登录 / 注册</button></div>'
          : '<div class="desc">云端同步即将开通：以后登录账号，换手机数据也能跟着走。现在的数据仍只存在你自己的设备上。</div>' +
            '<div class="row"><div class="tx"><b>账号登录</b><small>正在接入中</small></div>' +
            '<button class="btn ghost" disabled>敬请期待</button></div>') +
      '</div>';

    root.innerHTML =
      '<div class="settings-grid">' +
      '<div class="mini-saved" id="saveDot" aria-hidden="true"><i></i>已保存</div>' +

      '<div class="card set-card">' +
      '<h3>个人资料</h3><div class="desc">只保存在你自己的设备上</div>' +
      '<div class="form-grid">' +
      '<div class="field"><label>称呼</label><input class="input" id="set-name" value="' + esc(s.name) + '"></div>' +
      '<div class="field"><label>头像（emoji）</label><input class="input" id="set-avatar" value="' + esc(s.avatar) + '"></div>' +
      '</div>' +
      '<div class="field full" style="margin-top:12px"><label>今天的一句话（首页语录）</label>' +
      '<input class="input" id="set-slogan" value="' + esc(s.slogan || '') + '" placeholder="让每件物品都有自己的位置。"></div>' +
      '</div>' +

      cloudCard +

      '<div class="card set-card">' +
      '<h3>温和提醒</h3><div class="desc">只在打开应用时提醒，不打扰你的专注</div>' +
      '<div class="row"><div class="tx"><b>纪念日提前提醒</b><small>提前几天在首页提示</small></div>' +
      '<select class="mini" id="set-remind">' + [1, 3, 7, 14, 30].map((d) => '<option value="' + d + '"' + ((s.remindDays || 3) === d ? ' selected' : '') + '>提前 ' + d + ' 天</option>').join('') + '</select></div>' +
      '<div class="row"><div class="tx"><b>浏览器通知</b><small>需要浏览器授权，可选</small></div>' +
      '<div class="switch' + (s.notify ? ' on' : '') + '" id="set-notify"></div></div>' +
      '</div>' +

      '<div class="card set-card">' +
      '<h3>数据与备份</h3><div class="desc">数据默认存在浏览器本地' + (storage.mode === 'idb' ? '（IndexedDB）' : '（localStorage，容量较小）') + '</div>' +
      '<div class="row"><div class="tx"><b>备份文件</b><small>建议每周导出一份，换电脑也不怕</small></div>' +
      '<button class="btn ghost" id="btn-export">' + util.icon('dl') + '导出</button></div>' +
      '<div class="row"><div class="tx"><b>从备份恢复</b><small>会覆盖当前数据</small></div>' +
      '<button class="btn ghost" id="btn-import">' + util.icon('ul') + '导入</button></div>' +
      '<div class="row"><div class="tx"><b>截图展示</b><small>载入示例地点、物品和计划，会覆盖当前数据</small></div>' +
      '<button class="btn primary" id="btn-demo">载入演示数据</button></div>' +
      '<div class="row"><div class="tx"><b>当前数据量</b><small>' + stats.items + ' 件物品 · ' + stats.spaces + ' 个空间 · 约 ' + usage + ' MB</small></div></div>' +
      '</div>' +

      '<div class="card set-card">' +
      '<h3>手机访问 · 分享给朋友</h3><div class="desc">同一 Wi-Fi 下，手机、平板、另一台电脑都能打开；每个人看到的都是自己的数据</div>' +
      '<div class="lan-line"><code id="lanUrl">检测中…</code><button class="btn ghost" id="btn-copy-lan">复制</button></div>' +
      '<div class="tiny muted" id="lanHint" style="margin-top:8px">正在检测局域网地址…</div>' +
      '<div class="tiny muted" style="margin-top:6px">在手机上打开后，用浏览器菜单「添加到主屏幕」，就能像 App 一样全屏使用。</div>' +
      '<div class="row" style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)">' +
      '<div class="tx"><b>想让别人也有一个？</b><small>把整个 <span class="kv">My Tomato World</span> 文件夹复制给对方，双击 <span class="kv">启动 My Tomato World.bat</span> 即可——她的东西只存在她自己的设备上。</small></div>' +
      '</div>' +
      '</div>' +

      '<div class="card set-card">' +
      '<h3>AI 能力（可选）</h3><div class="desc">不填也能用：分类与收纳建议内置了本地规则，填了就走你的 AI 接口</div>' +
      '<div class="field"><label>接口地址</label><input class="input" id="set-ai-url" placeholder="https://your-api/v1/vision" value="' + esc(s.aiEndpoint) + '"></div>' +
      '<div class="field" style="margin-top:10px"><label>API Key</label><input class="input" id="set-ai-key" type="password" placeholder="sk-..." value="' + esc(s.aiKey) + '"></div>' +
      '<div class="tiny muted" style="margin-top:10px">接口约定：POST 图片 base64，返回 { name, path, confidence }。识别失败会自动回退到本地规则。</div>' +
      '</div>' +

      '<div class="card set-card">' +
      '<h3>关于与支持</h3><div class="desc">My Tomato World · v' + MTW.version + '</div>' +
      '<div class="row"><div class="tx"><b>设计原则</b><small>快速记录 · 少填字段 · 不丢失 · 不过载</small></div></div>' +
      '<div class="row"><div class="tx"><b>数据归属</b><small>' + (cloudState === 'in' ? '存在你本机，并同步一份到你的云端账号' : '全部在你本机，不上传服务器') + '</small></div></div>' +
      '<div class="row"><div class="tx"><b>帮助与反馈</b><small>微信号：f1821223106</small></div>' +
      '<a class="btn ghost support-link" href="#support-link" id="supportLink">复制微信号</a></div>' +
      '<div class="tiny muted">有问题或建议，点「复制微信号」加我微信，添加时请备注「番茄世界」。</div>' +
      '<div class="row"><div class="tx"><b>危险操作</b><small>清空后会用示例数据重新开始</small></div>' +
      '<button class="btn danger" id="btn-reset">重置</button></div>' +
      '</div>' +

      '</div>';

    // 设置是即时生效的：不弹「已保存」，只在角落闪一下状态
    const save = async (patch) => {
      await store.setSettings(patch);
      MTW.refreshChrome();
      const dot = root.querySelector('#saveDot');
      if (dot) { dot.classList.add('show'); setTimeout(() => dot.classList.remove('show'), 1200); }
    };

    /* 手机访问地址 */
    const lanEl = root.querySelector('#lanUrl');
    const lanHint = root.querySelector('#lanHint');
    if (lanEl) {
      if (location.protocol === 'http:' || location.protocol === 'https:') {
        fetch('/api/lan').then((r) => r.json()).then((j) => {
          if (j && j.ip) { lanEl.textContent = j.url; lanHint.textContent = '同一 Wi-Fi 下，用手机浏览器输入这个地址'; }
          else { lanEl.textContent = location.origin + '/'; lanHint.textContent = '没检测到局域网 IP，请确认电脑已联网'; }
        }).catch(() => { lanEl.textContent = location.origin + '/'; lanHint.textContent = '读取失败，可先使用当前地址'; });
      } else {
        lanEl.textContent = '—';
        lanHint.textContent = '当前是本地文件模式，请用「启动 My Tomato World.bat」打开后再手机访问';
      }
      root.querySelector('#btn-copy-lan').onclick = async () => {
        const txt = lanEl.textContent;
        try { await navigator.clipboard.writeText(txt); ui.toast('已复制：' + txt); }
        catch (e) { ui.toast('复制失败，手动输入：' + txt); }
      };
    }

    root.querySelector('#set-name').addEventListener('change', (e) => save({ name: e.target.value.trim() || '我' }));
    root.querySelector('#set-avatar').addEventListener('change', (e) => save({ avatar: e.target.value.trim() || '🍅' }));
    root.querySelector('#set-slogan').addEventListener('change', (e) => save({ slogan: e.target.value.trim() }));
    root.querySelector('#set-remind').addEventListener('change', (e) => save({ remindDays: Number(e.target.value) }));
    root.querySelector('#set-ai-url').addEventListener('change', (e) => save({ aiEndpoint: e.target.value.trim() }));
    root.querySelector('#set-ai-key').addEventListener('change', (e) => save({ aiKey: e.target.value.trim() }));

    root.querySelector('#set-notify').addEventListener('click', async (e) => {
      const el = e.currentTarget;
      if (!store.settings().notify) {
        try {
          const r = await Notification.requestPermission();
          if (r !== 'granted') { ui.toast('浏览器没给通知权限，首页提醒仍然可用'); return; }
        } catch (err) { ui.toast('这个浏览器不支持通知'); return; }
      }
      const on = !store.settings().notify;
      await save({ notify: on });
      el.classList.toggle('on', on);
    });

    /* 账号与同步按钮（登录版预备） */
    const btnLogin = root.querySelector('#btn-cloud-login');
    if (btnLogin) btnLogin.addEventListener('click', () => MTW.cloud.openLogin());
    const btnSync = root.querySelector('#btn-cloud-sync');
    if (btnSync) btnSync.addEventListener('click', async () => {
      btnSync.disabled = true; const oldT = btnSync.textContent; btnSync.textContent = '同步中…';
      await MTW.cloud.syncNow(true);
      btnSync.disabled = false; btnSync.textContent = oldT;
      MTW.render();
    });
    const btnLogout = root.querySelector('#btn-cloud-logout');
    if (btnLogout) btnLogout.addEventListener('click', () => {
      ui.confirm('退出登录？', '本地数据会保留，云端同步会暂停；退出后将回到封面，下次进入需重新登录。', async () => {
        await MTW.cloud.signOut();
        location.reload();
      }, '退出');
    });

    root.querySelector('#btn-export').addEventListener('click', () => {
      util.download('my-tomato-world-' + util.todayISO() + '.json', model.exportData());
      ui.toast('备份已开始下载');
    });

    root.querySelector('#btn-import').addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = '.json,application/json';
      input.onchange = () => {
        const f = input.files[0]; if (!f) return;
        const fr = new FileReader();
        fr.onload = () => {
          ui.confirm('用备份覆盖当前数据？', '当前数据会被替换，建议先导出一份。', async () => {
            try { await model.importData(fr.result); ui.toast('恢复成功'); MTW.render(); }
            catch (err) { ui.toast(err.message || '文件读取失败'); }
          }, '恢复');
        };
        fr.readAsText(f);
      };
      input.click();
    });

    root.querySelector('#btn-demo').addEventListener('click', () => {
      ui.confirm(
        '载入演示数据？',
        '这会覆盖当前地点、空间、物品、计划和设置，并换成一套示例数据。操作无法撤销；建议先导出备份。',
        async () => {
          try {
            await model.resetAll();
            ui.toast('演示数据已载入');
            MTW.router.go('#/home');
          } catch (err) {
            ui.toast(err.message || '演示数据载入失败');
          }
        },
        '覆盖并载入'
      );
    });

    root.querySelector('#supportLink').addEventListener('click', async (e) => {
      e.preventDefault();
      const wx = 'f1821223106';
      try {
        await navigator.clipboard.writeText(wx);
        ui.toast('微信号已复制：' + wx);
      } catch (err) {
        try {
          const ta = document.createElement('textarea');
          ta.value = wx;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          ui.toast('微信号已复制：' + wx);
        } catch (err2) {
          ui.toast('微信号：' + wx);
        }
      }
    });

    root.querySelector('#btn-reset').addEventListener('click', () => {
      ui.confirm('重置全部数据？', '会清空当前内容，并用一套示例数据重新开始。这个操作无法撤销。', async () => {
        await model.resetAll();
        ui.toast('已重置');
        MTW.render();
      }, '重置');
    });
  };
})();
