/* ============================================================
   cloud.js · 账号与云端同步（CloudBase v3 / PostgreSQL 环境）
   ------------------------------------------------------------
   本环境 tomato-d4gvvaetf586e9b8d 是 PG 型环境，接入方式：
   - SDK：@cloudbase/js-sdk 3.11.2（ESM 动态加载），init 带
     Publishable Key（公开密钥，本就放在前端代码里）；
   - 登录：默认 GoTrue 客户端，邮箱 OTP（signInWithOtp 发码、
     verifyOtp 校验），会话由 SDK 持久化；
   - 数据：app.rdb() 读写 PG 表 user_data，一人一行（uid 主键），
     表开了 RLS：只能读写自己的行。同步内容 = 导出备份的完整 JSON。
   历史教训：2.x SDK 被服务端拒（SDK_UPGRADE_REQUIRED）；
   文档数据库在 PG 环境不可达（Db or Table not exist）。
   设计原则：本地优先；同步失败绝不挡进门；云端有陌生数据时
   先让用户选，绝不自动覆盖本地。
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { store, ui } = MTW; /* model 在本文件之后加载，用时走 MTW.model */
  const cloud = (MTW.cloud = {});

  /* ============ 接入配置 ============ */
  const CONFIG = {
    ENV_ID: 'tomato-d4gvvaetf586e9b8d', // 云开发环境 ID（上海，个人版）
    ACCESS_KEY: 'eyJhbGciOiJSUzI1NiIsImtpZCI6ImMwNmY3MGZiLTJiYzEtNGRkMi1hNTRjLWNkM2QzOGE5MmI5ZSJ9.eyJpc3MiOiJodHRwczovL3RvbWF0by1kNGd2dmFldGY1ODZlOWI4ZC5hcC1zaGFuZ2hhaS50Y2ItYXBpLnRlbmNlbnRjbG91ZGFwaS5jb20iLCJzdWIiOiJhbm9uIiwiYXVkIjoidG9tYXRvLWQ0Z3Z2YWV0ZjU4NmU5YjhkIiwiZXhwIjo0MTAwMTQ1Nzg1LCJpYXQiOjE3OTY0NjI1ODUsIm5vbmNlIjoiS3BJeVAxZ3dSYnFlZGRGTzJPUjdPdyIsImF0X2hhc2giOiJLcEl5UDFnd1JicWVkZEZPMk9SN093IiwibmFtZSI6IkFub255bW91cyIsInNjb3BlIjoiYW5vbnltb3VzIiwicHJvamVjdF9pZCI6InRvbWF0by1kNGd2dmFldGY1ODZlOWI4ZCIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.M_6ME5rbJnLtWHq--BzOx7V3OpCygEMppz5opxJR5RrMcsyqprpC_lUQQL9QqsEuk-91MCqj-oxLTY4jeKZiw8nOVARIPadAtFhSFo0nNP8O9FWMzrqoMjq3CSHl24DMy1h7HWfA-gk8mIf3_ngmFTCu-D9qGgFhob5-uaumxpHXsVy43B-qZy-iYfkkL_7CEuKhcwZbbXCcy-4UseRqOfDn9TLzPSUK7CaBxSWE3jZ65bvafnVb2S4SFMNkLFNJqj6a6PnaThyicrTpgHWkV8NLkYpDhIGWChGEOxU3kwggor1Z9hpBoZPo4NBYt8UwPGh82UwBXfHAs1XBItTXtA',
    SDK_URL: 'https://cdn.jsdelivr.net/npm/@cloudbase/js-sdk@3.11.2/+esm',
    SDK_LOCAL: (function () {
      const s = document.currentScript && document.currentScript.src;
      return s ? s.replace(/[^/]*$/, '') + 'vendor/cloudbase.mjs' : 'js/vendor/cloudbase.mjs';
    })(),
    COLLECTION: 'user_data',
  };
  /* ================================= */

  /* 报错对象字段不统一，尽量提取可读原因；提取不到就打印原始对象便于联调 */
  function errText(e) {
    if (!e) return '未知错误';
    const raw = typeof e === 'string' ? e : (e.message || '');
    if (/Importing a module script failed|dynamically imported module/i.test(raw)) return '登录组件加载失败，请检查网络后重试';
    if (typeof e === 'string') return e;
    const t = e.message || e.msg || e.errMsg || (e.code ? '错误码 ' + e.code : '') || (e.errCode ? '错误码 ' + e.errCode : '');
    if (t) return t;
    try {
      const dump = JSON.stringify(e, Object.getOwnPropertyNames(e));
      if (dump && dump !== '{}') return '原始报错：' + dump.slice(0, 220);
    } catch (x) { }
    return '请稍后再试（' + Object.prototype.toString.call(e) + '）';
  }
  cloud.errText = errText;

  const META_KEY = 'mtw_cloud_meta_v1';
  const meta = (() => {
    try { return JSON.parse(localStorage.getItem(META_KEY) || '{}'); } catch (e) { return {}; }
  })();
  const saveMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { } };

  cloud.user = null;          // { uid, email } | null
  cloud.state = function () {
    if (!CONFIG.ENV_ID) return 'off';
    if (cloud.user) return 'in';
    return 'out';
  };
  cloud.configured = () => !!CONFIG.ENV_ID;
  cloud.lastSyncText = function () {
    const t = meta.lastPushAt || meta.lastPullAt;
    return t ? new Date(t).toLocaleString() : '尚未同步';
  };

  /* ---------------- SDK 加载与初始化 ---------------- */
  let app = null, auth = null, db = null, sdkPromise = null;
  function loadSDK() {
    if (sdkPromise) return sdkPromise;
    sdkPromise = import(CONFIG.SDK_LOCAL)
      .catch(() => import(CONFIG.SDK_URL))
      .then((m) => m.default || m)
      .catch((e) => { sdkPromise = null; throw e; });
    return sdkPromise;
  }

  async function ensureApp() {
    if (app) return app;
    const cloudbase = await loadSDK();
    if (!cloudbase || typeof cloudbase.init !== 'function') throw new Error('SDK 加载异常');
    app = cloudbase.init({
      env: CONFIG.ENV_ID,
      region: 'ap-shanghai',
      accessKey: CONFIG.ACCESS_KEY,
      auth: { detectSessionInUrl: false }, /* 本站用 hash 路由，别让 SDK 解析地址栏 */
    });
    auth = app.auth();
    db = app.database();
    return app;
  }

  async function refreshUser() {
    cloud.user = null;
    if (!auth) return null;
    try {
      const r = await auth.getSession();
      const s = r && r.data && r.data.session;
      const u = s && s.user;
      if (u) cloud.user = { uid: u.id || u.uid, email: u.email || '' };
    } catch (e) { /* 未登录属正常 */ }
    return cloud.user;
  }

  /* ---------------- 邮箱验证码登录（GoTrue OTP） ---------------- */
  let lastMessageId = '';
  let pendingOtpData = null; /* 发码返回的 data：本环境校验要调它自带的 verifyOtp */
  function captureMid(r) {
    const d = r && r.data;
    if (!d) return;
    const mid = d.messageId || d.message_id || d.id || (d.data && (d.data.messageId || d.data.message_id));
    if (mid) lastMessageId = String(mid);
    if (d && typeof d.verifyOtp === 'function') pendingOtpData = d;
  }
  function isNetFail(e) {
    const t = errText(e);
    return /fetch|unreachable|network|Failed/i.test(t);
  }

  cloud.sendEmailCode = async function (email) {
    await ensureApp();
    if (!auth || typeof auth.signInWithOtp !== 'function') throw new Error('登录服务未初始化');
    let r = await auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (r && r.error && isNetFail(r.error)) {
      /* 网络抖动自动重试一次（实测云端接口偶发 unreachable） */
      await new Promise((res) => setTimeout(res, 1500));
      r = await auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    }
    if (r && r.error) throw r.error;
    captureMid(r);
    return true;
  };

  cloud.signInWithEmailCode = async function (email, code) {
    await ensureApp();
    let r;
    if (pendingOtpData && typeof pendingOtpData.verifyOtp === 'function') {
      /* 本环境的正道：发码返回的 verifyOtp 自带票号 */
      r = await pendingOtpData.verifyOtp({ token: code });
    } else {
      const params = { email, token: code, type: 'email' };
      if (lastMessageId) params.messageId = lastMessageId;
      r = await auth.verifyOtp(params);
    }
    if (r && r.error) throw r.error;
    await refreshUser();
    if (!cloud.user) throw new Error('登录未成功，请重试');
    return cloud.user;
  };

  cloud.signOut = async function () {
    try { if (auth && auth.signOut) await auth.signOut(); } catch (e) { }
    cloud.user = null;
  };

  /* ---------------- 集合读写（一人一条，uid 字段定位） ---------------- */
  cloud.pull = async function () {
    await ensureApp();
    const r = await db.collection(CONFIG.COLLECTION).where({ uid: cloud.user.uid }).limit(1).get();
    const row = r && Array.isArray(r.data) ? r.data[0] : null;
    if (!row) return null;
    return { payload: row.payload, updatedAt: row.updatedAt || 0 };
  };

  cloud.push = async function () {
    await ensureApp();
    const col = db.collection(CONFIG.COLLECTION);
    const now = Date.now();
    const doc = { uid: cloud.user.uid, payload: MTW.model.exportData(), updatedAt: now, email: cloud.user.email || '' };
    const r = await col.where({ uid: cloud.user.uid }).limit(1).get();
    const row = r && Array.isArray(r.data) ? r.data[0] : null;
    if (row && row._id) await col.doc(row._id).update(doc);
    else await col.add(doc);
    meta.lastPushAt = now; meta.cloudUpdatedAt = now; meta.dirty = false; saveMeta();
    return now;
  };

  /* ---------------- 同步编排 ---------------- */
  let applyingRemote = false;

  async function applyRemote(payload) {
    applyingRemote = true;
    try { await MTW.model.importData(payload); }
    finally { applyingRemote = false; }
  }

  /* 登录后首次同步：云端没有 → 上传本地；两边都有且版本对不上 → 让用户选 */
  cloud.syncAfterLogin = async function () {
    const remote = await cloud.pull();
    if (!remote) {
      await cloud.push();
      ui.toast('本地数据已同步到云端');
      return;
    }
    meta.lastPullAt = Date.now(); saveMeta();
    if (remote.updatedAt === (meta.cloudUpdatedAt || 0)) {
      ui.toast('云端已是最新');
      return;
    }
    ui.modal({
      title: '云端已有一份数据',
      body: '<p class="modal-sub">这个账号在云端存了一份数据（' + new Date(remote.updatedAt).toLocaleString() + '），和这台设备上的不一样。要用哪一份？<br><br>建议先去「设置 → 数据与备份」导出一份本地备份，再回来选。</p>',
      actions: [
        { label: '用云端的（覆盖本地）', kind: 'ghost', onClick: async (close) => { close(); await applyRemote(remote.payload); meta.cloudUpdatedAt = remote.updatedAt; meta.dirty = false; saveMeta(); ui.toast('已载入云端数据'); MTW.render(); } },
        { label: '用本地的（覆盖云端）', kind: 'primary', onClick: async (close) => { close(); await cloud.push(); ui.toast('本地数据已同步到云端'); } },
      ],
    });
  };

  cloud.syncNow = async function (manual) {
    if (!cloud.user) return;
    try {
      const remote = await cloud.pull();
      if (remote && remote.updatedAt > (meta.cloudUpdatedAt || 0) && !meta.dirty) {
        await applyRemote(remote.payload);
        meta.cloudUpdatedAt = remote.updatedAt; meta.lastPullAt = Date.now(); saveMeta();
        ui.toast('已同步云端的最新数据');
        MTW.render();
      } else {
        await cloud.push();
        if (manual) ui.toast('已同步到云端');
      }
    } catch (e) {
      if (manual) ui.toast('同步失败：' + errText(e));
    }
  };

  /* 本地有改动 → 防抖自动上云（仅登录状态） */
  let pushTimer = null;
  function schedulePush() {
    if (!cloud.user || applyingRemote) return;
    meta.dirty = true; saveMeta();
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { cloud.push().catch(() => { }); }, 2500);
  }

  /* ---------------- 登录弹窗 ---------------- */
  cloud.openLogin = function () {
    if (!cloud.configured()) { ui.toast('云端同步即将开通，敬请期待'); return; }
    const m = ui.modal({
      title: '登录 / 注册',
      body:
        '<p class="modal-sub">用邮箱验证码登录，不用记密码。第一次登录会自动注册。</p>' +
        '<div class="field"><label>邮箱</label><input class="input" id="cl-email" type="email" placeholder="you@example.com" autocomplete="email"></div>' +
        '<div class="field" style="margin-top:10px"><label>验证码</label>' +
        '<div style="display:flex;gap:8px"><input class="input" id="cl-code" inputmode="numeric" placeholder="6 位验证码" style="flex:1">' +
        '<button class="btn ghost" id="cl-send" type="button">发送验证码</button></div></div>' +
        '<p class="tiny muted" id="cl-msg" style="margin-top:8px"></p>',
      actions: [
        { label: '取消' },
        {
          label: '登录', kind: 'primary', onClick: async (close, wrap) => {
            const email = wrap.querySelector('#cl-email').value.trim();
            const code = wrap.querySelector('#cl-code').value.trim();
            const msg = wrap.querySelector('#cl-msg');
            if (!email || !code) { msg.textContent = '邮箱和验证码都要填'; return; }
            try {
              msg.textContent = '登录中…';
              await cloud.signInWithEmailCode(email, code);
              close();
              ui.toast('登录成功');
              /* 先放行进门（封面），同步在后台跑，失败也不挡路 */
              if (typeof cloud.onSignedIn === 'function') {
                const f = cloud.onSignedIn; cloud.onSignedIn = null;
                try { f(); } catch (e) { }
              }
              MTW.render();
              cloud.syncAfterLogin().catch((e) => ui.toast('首次同步失败：' + errText(e) + '，进设置点「立即同步」可重试'));
            } catch (e) { msg.textContent = '登录失败：' + errText(e); }
          },
        },
      ],
      onMount: (wrap) => {
        wrap.querySelector('#cl-send').addEventListener('click', async (ev) => {
          const email = wrap.querySelector('#cl-email').value.trim();
          const msg = wrap.querySelector('#cl-msg');
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = '先填一个正确的邮箱'; return; }
          const btn = ev.currentTarget;
          btn.disabled = true;
          try {
            await cloud.sendEmailCode(email);
            msg.textContent = '验证码已发送，去邮箱里看（可能在垃圾箱里）';
            let n = 60; btn.textContent = n + 's';
            const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); btn.disabled = false; btn.textContent = '发送验证码'; } else btn.textContent = n + 's'; }, 1000);
          } catch (e) {
            btn.disabled = false;
            msg.textContent = '发送失败：' + errText(e);
          }
        });
      },
    });
    return m;
  };

  /* ---------------- 初始化（app 启动时调用；重复调用共用同一次） ---------------- */
  cloud.init = function () {
    if (cloud._initPromise) return cloud._initPromise;
    cloud._initPromise = cloud._initOnce();
    return cloud._initPromise;
  };

  cloud._initOnce = async function () {
    if (!cloud.configured()) return;
    const origSave = store.save.bind(store);
    store.save = async function (key) {
      const r = await origSave(key);
      schedulePush();
      return r;
    };
    try {
      await ensureApp();
      await refreshUser();
      if (cloud.user) cloud.syncNow(false);
    } catch (e) { /* SDK/网络问题不阻塞本地使用 */ }
  };
})();
