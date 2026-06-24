// inject.js — runs in PAGE context so it can access React's __reactProps
(function () {
  'use strict';

  if (document.getElementById('tt-privacy-panel')) return;

  // ── Config ──────────────────────────────────────────────────────────────────
  const DELAY_BETWEEN_VIDEOS = 1200;
  const DROPDOWN_OPEN_WAIT   = 750;
  const SELECT_WAIT          = 250;
  const SCROLL_WAIT          = 2500;

  let isRunning = false;
  let stopRequested = false;
  let processed = 0;
  let failed = 0;

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function getReactProps(el) {
    const key = Object.keys(el).find(k => k.startsWith('__reactProps'));
    return key ? el[key] : null;
  }

  // ── Core: change one video to Private ────────────────────────────────────
  async function changeToPrivate(privacyButton) {
    try {
      privacyButton.click();
      await sleep(DROPDOWN_OPEN_WAIT);

      const dialog = document.querySelector('[role="dialog"]') ||
                     document.querySelector('.Dropdown__content');
      if (!dialog) { log('⚠️ Dropdown không mở được', 'warn'); return false; }

      // Find "Only me" option via Tooltip__root
      const tooltips = [...dialog.querySelectorAll('div.Tooltip__root')];
      const onlyMeTooltip = tooltips.find(t => t.innerText.trim() === 'Only me');
      if (!onlyMeTooltip) { log('⚠️ Không tìm thấy "Only me"', 'warn'); return false; }

      // Dynamically find divs with React onClick (no hardcoded class names)
      const clickableDivs = [...onlyMeTooltip.querySelectorAll('div')]
        .filter(div => !!getReactProps(div)?.onClick);

      if (clickableDivs.length < 2) {
        log(`⚠️ Chỉ có ${clickableDivs.length} handler (cần 2)`, 'warn');
        return false;
      }

      const fakeEvent = {
        nativeEvent: new MouseEvent('click'),
        preventDefault: () => {},
        stopPropagation: () => {}
      };

      // selectDiv  = no cursor prop  → visual select handler
      // confirmDiv = cursor:'pointer' → confirm/close handler
      const selectDiv  = clickableDivs.find(d => !getReactProps(d)?.cursor)          || clickableDivs[1];
      const confirmDiv = clickableDivs.find(d => getReactProps(d)?.cursor === 'pointer') || clickableDivs[0];

      getReactProps(selectDiv).onClick({ ...fakeEvent, target: selectDiv,  currentTarget: selectDiv  });
      await sleep(SELECT_WAIT);
      getReactProps(confirmDiv).onClick({ ...fakeEvent, target: confirmDiv, currentTarget: confirmDiv });
      await sleep(600);

      // Force close dialog if still open
      if (document.querySelector('[role="dialog"]')) {
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        await sleep(300);
      }

      return true;
    } catch (err) {
      log('❌ Lỗi: ' + err.message, 'error');
      return false;
    }
  }

  // ── Main loop ─────────────────────────────────────────────────────────────
  async function runBulkChange() {
    isRunning = true;
    stopRequested = false;
    processed = 0;
    failed = 0;
    updateUI();
    log('🚀 Bắt đầu đổi privacy...', 'info');

    let noNewCount = 0;

    while (!stopRequested) {
      const everyoneBtns = [...document.querySelectorAll('button[type="button"]')]
        .filter(b => b.innerText.trim() === 'Everyone' && !b.dataset.ttDone);

      if (everyoneBtns.length === 0) {
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        await sleep(SCROLL_WAIT);

        const newBtns = [...document.querySelectorAll('button[type="button"]')]
          .filter(b => b.innerText.trim() === 'Everyone' && !b.dataset.ttDone);

        if (newBtns.length === 0) {
          noNewCount++;
          if (noNewCount >= 3) { log('✅ Đã xử lý tất cả video!', 'success'); break; }
          continue;
        }
        noNewCount = 0;
        continue;
      }

      noNewCount = 0;

      for (const btn of everyoneBtns) {
        if (stopRequested) break;
        btn.dataset.ttDone = 'true';
        btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(400);

        const ok = await changeToPrivate(btn);
        if (ok) { processed++; log(`✅ [${processed}] Đổi thành công`, 'success'); }
        else     { failed++;    log(`❌ [${processed + failed}] Thất bại`, 'error'); }

        updateCounter();
        await sleep(DELAY_BETWEEN_VIDEOS);
      }
    }

    isRunning = false;
    if (stopRequested) log(`⏹️ Đã dừng. Thành công: ${processed}`, 'warn');
    else               log(`🎉 Xong! Thành công: ${processed} | Lỗi: ${failed}`, 'success');
    updateUI();
  }

  // ── Floating UI ───────────────────────────────────────────────────────────
  function createUI() {
    if (document.getElementById('tt-privacy-panel')) return;

    const style = document.createElement('style');
    style.textContent = `
      #tt-privacy-panel {
        position: fixed; bottom: 24px; right: 24px; width: 300px;
        background: #161823; border: 1px solid #2a2a3a; border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.5);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        font-size: 13px; color: #e0e0e0; z-index: 999999; overflow: hidden;
      }
      #tt-privacy-header {
        background: #fe2c55; color: white; padding: 10px 14px;
        font-weight: 600; font-size: 14px; display: flex;
        justify-content: space-between; align-items: center;
        cursor: move; user-select: none;
      }
      #tt-privacy-min { cursor: pointer; font-size: 18px; opacity: 0.8; }
      #tt-privacy-min:hover { opacity: 1; }
      #tt-privacy-body { padding: 12px; }
      #tt-privacy-counter { font-size: 13px; color: #aaa; margin-bottom: 8px; font-weight: 500; }
      #tt-privacy-log {
        background: #0d0d17; border-radius: 6px; padding: 8px;
        height: 130px; overflow-y: auto; font-size: 11.5px;
        margin-bottom: 10px; line-height: 1.6;
      }
      .tt-info    { color: #aaa; }
      .tt-success { color: #25c26e; }
      .tt-warn    { color: #f4a522; }
      .tt-error   { color: #fe2c55; }
      #tt-privacy-actions { display: flex; gap: 8px; margin-bottom: 8px; }
      #tt-privacy-actions button {
        flex: 1; padding: 8px; border: none; border-radius: 6px;
        font-size: 12px; font-weight: 600; cursor: pointer; transition: opacity 0.2s;
      }
      #tt-btn-start { background: #fe2c55; color: white; }
      #tt-btn-stop  { background: #333; color: #aaa; }
      #tt-btn-start:hover:not(:disabled) { opacity: 0.85; }
      #tt-btn-stop:not(:disabled) { background: #555; color: white; }
      #tt-btn-stop:not(:disabled):hover { opacity: 0.85; }
      button:disabled { opacity: 0.4; cursor: not-allowed; }
      #tt-privacy-note { font-size: 10.5px; color: #666; line-height: 1.4; }
    `;
    document.head.appendChild(style);

    const panel = document.createElement('div');
    panel.id = 'tt-privacy-panel';
    panel.innerHTML = `
      <div id="tt-privacy-header">
        🔒 TikTok Privacy Setter
        <span id="tt-privacy-min">─</span>
      </div>
      <div id="tt-privacy-body">
        <div id="tt-privacy-counter">Sẵn sàng</div>
        <div id="tt-privacy-log"></div>
        <div id="tt-privacy-actions">
          <button id="tt-btn-start">▶ Bắt đầu</button>
          <button id="tt-btn-stop" disabled>⏹ Dừng</button>
        </div>
        <div id="tt-privacy-note">Extension tự cuộn để tải thêm video.</div>
      </div>
    `;
    document.body.appendChild(panel);

    // Drag support
    let sx, sy, sr, sb;
    document.getElementById('tt-privacy-header').addEventListener('mousedown', e => {
      const r = panel.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY;
      sr = window.innerWidth - r.right; sb = window.innerHeight - r.bottom;
      const mv = e2 => {
        panel.style.right  = Math.max(0, sr - (e2.clientX - sx)) + 'px';
        panel.style.bottom = Math.max(0, sb - (e2.clientY - sy)) + 'px';
      };
      const up = () => {
        document.removeEventListener('mousemove', mv);
        document.removeEventListener('mouseup', up);
      };
      document.addEventListener('mousemove', mv);
      document.addEventListener('mouseup', up);
    });

    // Minimize
    let mini = false;
    document.getElementById('tt-privacy-min').addEventListener('click', () => {
      mini = !mini;
      document.getElementById('tt-privacy-body').style.display = mini ? 'none' : 'block';
      document.getElementById('tt-privacy-min').textContent = mini ? '+' : '─';
    });

    document.getElementById('tt-btn-start').addEventListener('click', () => { if (!isRunning) runBulkChange(); });
    document.getElementById('tt-btn-stop').addEventListener('click',  () => { stopRequested = true; });
  }

  function updateUI() {
    const s = document.getElementById('tt-btn-start');
    const t = document.getElementById('tt-btn-stop');
    if (!s) return;
    s.disabled = isRunning; t.disabled = !isRunning;
    s.textContent = isRunning ? '⏳ Đang chạy...' : '▶ Bắt đầu';
  }

  function updateCounter() {
    const el = document.getElementById('tt-privacy-counter');
    if (el) el.textContent = `✅ ${processed} đã đổi  |  ❌ ${failed} lỗi`;
  }

  function log(msg, type = 'info') {
    const el = document.getElementById('tt-privacy-log');
    if (!el) return;
    const line = document.createElement('div');
    line.className = 'tt-' + type;
    line.textContent = msg;
    el.appendChild(line);
    el.scrollTop = el.scrollHeight;
    while (el.children.length > 200) el.removeChild(el.firstChild);
  }

  // Init
  const obs = new MutationObserver(() => {
    if (document.querySelector('button[type="button"]') && !document.getElementById('tt-privacy-panel')) {
      obs.disconnect();
      createUI();
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  if (document.querySelector('button[type="button"]')) createUI();
})();
