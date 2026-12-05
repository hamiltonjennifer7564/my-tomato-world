/* ============================================================
   cover.js · 封面门逻辑
   流程：封面 → 点「开始构建你的家」→ 已登录直接进门；
   未登录先弹邮箱验证码登录，成功后进门 → 首次使用自动
   取名 → 自动开始新手引导（引导自带「跳过」按钮）。
   退出登录会刷新页面，重新回到封面。
   ============================================================ */
(function () {
  const MTW = window.MTW;
  const cover = document.getElementById('cover');
  if (!MTW || !cover) return;

  MTW.coverActive = true; /* 告诉 app.js：欢迎弹窗等进门后再说 */
  document.body.classList.add('gated');

  let entered = false;
  function enter() {
    if (entered) return;
    entered = true;
    cover.classList.add('leave');
    document.body.classList.remove('gated');
    setTimeout(() => { cover.style.display = 'none'; }, 700);
    if (MTW.maybeWelcome) MTW.maybeWelcome();
  }
  MTW.enterApp = enter;

  /* 桌面端轻视差：贴纸和光斑跟着鼠标微微动 */
  if (window.matchMedia && matchMedia('(pointer:fine)').matches) {
    const stickers = cover.querySelector('.cv-stickers');
    const blobs = cover.querySelector('.cv-blobs');
    window.addEventListener('pointermove', (e) => {
      if (entered) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      if (stickers) stickers.style.transform = 'translate(' + (nx * 10) + 'px,' + (ny * 8) + 'px)';
      if (blobs) blobs.style.transform = 'translate(' + (nx * -14) + 'px,' + (ny * -10) + 'px)';
    }, { passive: true });
  }

  /* 会话恢复后，把小字换成欢迎回来 */
  const note = cover.querySelector('.cv-note');
  function welcomeBack() {
    if (MTW.cloud && MTW.cloud.user && note) {
      note.textContent = '欢迎回来 · 已登录 ' + (MTW.cloud.user.email || '');
    }
  }
  if (MTW.cloud && MTW.cloud.init) {
    /* app.js 启动时也会调 init，cloud.init 内部已做幂等，这里只是借它等会话 */
    Promise.resolve(MTW.cloud.init()).then(welcomeBack).catch(() => { });
  }

  document.getElementById('coverEnter').addEventListener('click', async () => {
    const cloud = MTW.cloud;
    if (!cloud || !cloud.configured || !cloud.configured()) { enter(); return; }
    try { await cloud.init(); } catch (e) { }
    if (cloud.user) { enter(); return; }
    cloud.onSignedIn = function () { enter(); };
    cloud.openLogin();
  });
})();
