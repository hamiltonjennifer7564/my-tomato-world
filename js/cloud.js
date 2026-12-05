/* ============================================================
   cloud.js · 账号与云端同步（登录版预备模块，基于腾讯云开发 CloudBase）
   ------------------------------------------------------------
   设计原则：
   1. 本地优先：未配置 / 未登录时，本模块完全不介入，网站和现在一样用。
   2. 登录自愿：登录后才同步；同步的数据就是「导出备份」那份完整 JSON，
      存到云开发数据库 user_data 集合、一人一文档（doc id = uid）。
   3. 防丢数据：云端已有数据且与本地不一致时，不自动覆盖，先让用户选。
   接入步骤见同目录 README-登录版预备.md。
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const { store, ui, util } = MTW; /* model 在本文件之后加载，用时走 MTW.model */
  const cloud = (MTW.cloud = {});

  /* ============ 接入时只需改这一处 ============ */
  const CONFIG = {
    ENV_ID: 'tomato-d4gvvaetf586e9b8d', // 云开发环境 ID（小方 2026-12-05 创建，上海，免费体验环境）
    SDK_URL: 'https://static.cloudbase.net/cloudbase-js-sdk/2.27.3/cloudbase.full.js', // ← 接入时按官方文档核对最新地址
    COLLECTION: 'user_data',
  };
  /* =========================================== */

  /* 云开发的报错对象字段不统一（message/msg/code 各版本不同），尽量提取可读原因；实在提取不到就把原始对象打印出来便于联调 */
  function errText(e) {
    if (!e) return '未知错误';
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
    if (!CONFIG.ENV_ID) return 'off';            // 未开通
    if (cloud.user) return 'in';                 // 已登录
    return 'out';                                // 已开通未登录
  };
  cloud.configured = () => !!CONFIG.ENV_ID;
  cloud.lastSyncText = function () {
    const t = meta.lastPushAt || meta.lastPullAt;
    return t ? new Date(t).toLocaleString() : '尚未同步';
  };

  /* ---------------- SDK 加载与初始化 ---------------- */
  let app = null, auth = null, db = null, sdkPromise = null;
  function loadSDK() {
    if (window.cloudbase) return Promise.resolve(window.cloudbase);
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = CONFIG.SDK_URL;
      s.onload = () => (window.cloudbase ? resolve(window.cloudbase) : reject(new Error('SDK 加载异常')));
      s.onerror = () => reject(new Error('SDK 加载失败，请检查网络'));
      document.head.appendChild(s);
    });
    return sdkPromise;
  }

  async function ensureApp() {
    if (app) return app;
    const cloudbase = await loadSDK();
    app = cloudbase.init({ env: CONFIG.ENV_ID });
    auth = app.auth({ persistence: 'local' });
    db = app.database();
    return app;
  }

  async function refreshUser() {
    cloud.user = null;
    if (!auth) return null;
    try {
      if (typeof auth.getCurrentUser === 'function') {
        const u = await auth.getCurrentUser();
        if (u) cloud.user = { uid: u.uid, email: u.email || '' };
      }
      if (!cloud.user && typeof auth.getSession === 'function') {
        const r = await auth.getSession();
        const u = r && r.data && r.data.user;
        if (u) cloud.user = { uid: u.id || u.uid, email: u.email || '' };
      }
    } catch (e) { /* 未登录时抛错属正常 */ }
    return cloud.user;
  }

  /* ---------------- 邮箱验证码登录 ---------------- */
  let pendingVerification = null;

  cloud.sendEmailCode = async function (email) {
    await ensureApp();
    if (!auth) throw new Error('登录服务未初始化');
    if (typeof auth.getVerification !== 'function') throw new Error('当前 SDK 没有邮箱验证码接口（getVerification 缺失）');
    pendingVerification = await auth.getVerification({ email });
    return true;
  };

  cloud.signInWithEmailCode = async function (email, code) {
    await ensureApp();
    if (!pendingVerification) throw new Error('请先获取验证码');
    if (typeof auth.signInWithEmail === 'function') {
      await auth.signInWithEmail({ verificationInfo: pendingVerification, verificationCode: code, email });
    } else {
      /* 鉴权 v2 通用流程：verify 换 token，再 signIn / signUp */
      const v = await auth.verify({
        verification_id: pendingVerification.verification_id,
        verification_code: code,
      });
      if (pendingVerification.is_user) {
        await auth.signIn({ username: email, verification_token: v.verification_token });
      } else {
        await auth.signUp({
          email, verification_code: code, verification_token: v.verification_token,
          username: 'mtw_' + Math.random().toString(36).slice(2, 10),
          password: 'Mtw' + Math.random().toString(36).slice(2, 12) + '9',
        });
      }
    }
    pendingVerification = null;
    await refreshUser();
    if (!cloud.user) throw new Error('登录未成功，请重试');
    return cloud.user;
  };

  cloud.signOut = async function () {
    try { if (auth && auth.signOut) await auth.signOut(); } catch (e) { }
    cloud.user = null;
  };

  /* ---------------- 云端文档读写 ---------------- */
  function docRef() {
    return db.collection(CONFIG.COLLECTION).doc(cloud.user.uid);
  }

  cloud.pull = async function () {
    await ensureApp();
    const res = await docRef().get();
    const row = Array.isArray(res.data) ? res.data[0] : res.data;
    if (!row || !row.payload) return null;
    return { payload: row.payload, updatedAt: row.updatedAt || 0 };
  };

  cloud.push = async function () {
    await ensureApp();
    const now = Date.now();
    const body = { payload: MTW.model.exportData(), updatedAt: now, email: cloud.user.email || '' };
    try { await docRef().set({ data: body }); }
    catch (e) { await docRef().update({ data: body }); }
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
    /* 云端有一份我们没见过的数据：绝不自动覆盖本地 */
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
              await cloud.syncAfterLogin();
              MTW.render();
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

  /* ---------------- 初始化（app 启动时调用，未开通则无声退出） ---------------- */
  cloud.init = async function () {
    if (!cloud.configured()) return;
    /* 包一层 store.save：本地任何保存都标记待同步 */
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
