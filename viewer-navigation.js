// Keep the original modal viewer and its controls together in fullscreen.
// A dialog cannot itself be passed to requestFullscreen; use its inner surface.
(() => {
  const viewer = document.querySelector('#explorer');
  const surface = document.querySelector('#explorer-surface');
  const fullscreen = document.querySelector('#viewer-fullscreen');
  const home = document.querySelector('#viewer-home');
  const notice = document.querySelector('#viewer-navigation-status');
  let expanded = false;
  let pending = false;
  const nativeElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  const ownsFullscreen = () => nativeElement() === surface;

  function update() {
    surface.classList.toggle('viewer-expanded', expanded);
    fullscreen.setAttribute('aria-pressed', String(expanded));
    const label = t(expanded ? 'exitFullscreen' : 'enterFullscreen');
    fullscreen.querySelector('span').textContent = label;
    fullscreen.setAttribute('aria-label', label);
    fullscreen.title = label;
    home.title = t('viewerHome');
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  async function exitNative() {
    if (!ownsFullscreen()) return;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) await exit.call(document);
  }

  fullscreen.addEventListener('click', async () => {
    if (pending) return;
    pending = true;
    notice.textContent = '';
    try {
      if (expanded) {
        await exitNative();
        expanded = false;
      } else {
        const request = surface.requestFullscreen || surface.webkitRequestFullscreen;
        if (request) {
          try { await request.call(surface); }
          catch { notice.textContent = t('fullscreenFallback'); }
        } else notice.textContent = t('fullscreenFallback');
        // Unsupported mobile browsers still get a compact, full-viewport viewer.
        expanded = viewer.open;
        if (!viewer.open) await exitNative();
      }
    } catch {
      expanded = ownsFullscreen();
      notice.textContent = t('fullscreenExitHelp');
    } finally {
      pending = false;
      update();
    }
  });

  function syncNative() {
    expanded = viewer.open && ownsFullscreen();
    update();
  }
  document.addEventListener('fullscreenchange', syncNative);
  document.addEventListener('webkitfullscreenchange', syncNative);
  document.addEventListener('languagechange', update);
  viewer.addEventListener('cancel', event => {
    if (expanded && !ownsFullscreen()) {
      event.preventDefault();
      expanded = false;
      update();
    }
  });
  viewer.addEventListener('close', () => {
    exitNative().catch(() => {});
    expanded = false;
    notice.textContent = '';
    update();
  });
  home.addEventListener('click', async () => {
    try { await exitNative(); } catch { /* Closing still returns to the page. */ }
    viewer.close();
    // Run after the existing close handler restores focus to the opener.
    requestAnimationFrame(() => {
      document.querySelector('.masthead .brand')?.focus({preventScroll: true});
      window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    });
  });
  update();
})();
