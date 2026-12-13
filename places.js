'use strict';
// Luoghi notabili: numeri cliccabili disegnati sopra la sola versione fotorealistica.
(() => {
  const area = document.querySelector('.map-area');
  const PHOTO = 2;
  let data = null, loading = null, enabled = true, hover = null, selected = null, down = null;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'places-toggle';
  toggle.setAttribute('aria-pressed', 'true');
  area.appendChild(toggle);

  const tip = document.createElement('div');
  tip.className = 'places-tip';
  tip.hidden = true;
  area.appendChild(tip);

  const card = document.createElement('aside');
  card.className = 'places-card';
  card.hidden = true;
  card.setAttribute('aria-live', 'polite');
  area.appendChild(card);

  const label = key => ({
    it: {toggle: 'Luoghi notabili', fort: 'Fortezza da Basso · legenda interna', manual: 'Posizione indicativa', close: 'Chiudi', only: 'Visibili sulla ricostruzione', credit: 'Identificazione dei luoghi notabili: R. Burr Litchfield,', creditEnd: ', Brown University.'},
    en: {toggle: 'Notable places', fort: 'Fortezza da Basso · internal key', manual: 'Approximate position', close: 'Close', only: 'Shown on the reconstruction', credit: 'Identification of the notable places: R. Burr Litchfield,', creditEnd: ', Brown University.'}
  }[typeof currentLanguage === 'string' && currentLanguage === 'en' ? 'en' : 'it'][key]);

  const credit = document.createElement('p');
  credit.className = 'places-credit';
  const dock = document.querySelector('.transition-dock');
  if (dock) dock.insertBefore(credit, dock.querySelector('.viewer-print-status'));
  function renderCredit() {
    credit.innerHTML = `* ${label('credit')} <a href="https://cds.library.brown.edu/projects/florentine_gazetteer/" target="_blank" rel="noopener">Online Gazetteer of Sixteenth Century Florence</a>${label('creditEnd')}`;
    credit.hidden = !enabled;
  }
  function renderToggle() {
    renderCredit();
    toggle.innerHTML = `<span class="places-dot" aria-hidden="true"></span>${label('toggle')}`;
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.title = label('only');
  }
  renderToggle();
  document.addEventListener('languagechange', () => { renderToggle(); if (selected) openCard(selected); });

  function load() {
    if (!loading) loading = fetch('assets/luoghi-notabili.json?v=20261213f')
      .then(r => r.json()).then(json => { data = json; scheduleDraw(); }).catch(() => { loading = null; });
    return loading;
  }
  document.addEventListener('heritage:map-ready', load);

  toggle.addEventListener('click', () => {
    enabled = !enabled;
    if (!enabled) { closeCard(); hideTip(); }
    renderToggle(); scheduleDraw();
  });

  // How much of the photographic layer is showing, and where.
  function photoRegion() {
    if (viewMode === 'compare') {
      const [left, right] = comparison;
      if (left === PHOTO) return {alpha: 1, from: 0, to: width * split};
      if (right === PHOTO) return {alpha: 1, from: width * split, to: width};
      return {alpha: 0};
    }
    return {alpha: Math.max(0, Math.min(1, blend - 1)), from: 0, to: width};
  }
  function radius() { const w = metadata.width * scale; return w < 3400 ? 3 : w < 7000 ? 9.5 : 11; }
  function screenPos(m) { return {x: originX + m.x * metadata.width * scale, y: originY + m.y * metadata.height * scale}; }

  window.drawPlaces = function () {
    if (!enabled || !data || !metadata) return;
    const region = photoRegion();
    if (selected) card.hidden = region.alpha < 0.5;
    if (region.alpha <= 0.02) return;
    const r = radius(), showNumber = r > 5;
    const ctx = context;
    ctx.save();
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.beginPath(); ctx.rect(region.from, 0, region.to - region.from, height); ctx.clip();
    ctx.globalAlpha = region.alpha;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${r < 10 ? 9.5 : 10.5}px 'Libre Caslon Display', Georgia, serif`;
    for (const m of data.markers) {
      const p = screenPos(m);
      if (p.x < region.from - r || p.x > region.to + r || p.y < -r || p.y > height + r) continue;
      const active = m === hover || m === selected;
      const rr = active && showNumber ? r + 1.5 : r;
      ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
      ctx.fillStyle = m.f ? 'rgba(232,238,226,.94)' : 'rgba(246,242,232,.94)';
      ctx.fill();
      ctx.lineWidth = active ? 2.2 : 1.3;
      ctx.setLineDash(m.m ? [3, 2.5] : []);
      ctx.strokeStyle = (m.note || m.alt) ? '#a2482a' : m.f ? '#3f5f4a' : '#253b32';
      ctx.stroke(); ctx.setLineDash([]);
      if (showNumber) { ctx.fillStyle = (m.note || m.alt) ? '#8c3a20' : '#1f2a24'; ctx.fillText(String(m.n), p.x, p.y + 0.5); }
    }
    ctx.restore();
  };

  function hit(x, y) {
    if (!enabled || !data || !metadata) return null;
    const region = photoRegion();
    if (region.alpha < 0.5 || x < region.from || x > region.to) return null;
    const reach = Math.max(radius(), 9) + 4;
    let best = null, bestD = reach;
    for (const m of data.markers) {
      const p = screenPos(m), d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = m; bestD = d; }
    }
    return best;
  }
  function local(e) { const r = canvas.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; }

  const isEn = () => typeof currentLanguage === 'string' && currentLanguage === 'en';
  function info(m) {
    const en = isEn(), note = en ? (m.note_en || m.note) : m.note;
    if (m.f) return {title: (en ? data.fortezza_en : data.fortezza)[m.n] || '', sub: label('fort'), desc: '', leg: '', note};
    if (m.alt) return {title: (en ? m.alt.t_en : m.alt.t) || m.alt.t, leg: '', desc: (en ? m.alt.d_en : m.alt.d) || m.alt.d, sub: '', note: ''};
    const e = data.luoghi[m.n] || {};
    return {title: (en ? e.id_en : e.id) || e.id || '', leg: e.leg || '', desc: (en ? e.d_en : e.d) || e.d || '', sub: '', note};
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])); }

  function openCard(m) {
    selected = m; const i = info(m);
    card.innerHTML =
      `<button type="button" class="places-close" aria-label="${label('close')}">×</button>` +
      `<p class="places-num">${m.n}${i.leg ? ` · <em>${esc(i.leg)}</em>` : ''}</p>` +
      (i.sub ? `<p class="places-sub">${esc(i.sub)}</p>` : '') +
      `<h3>${esc(i.title)}${m.f ? '' : '<sup class="places-ast">*</sup>'}</h3>` +
      (i.desc ? `<p>${esc(i.desc)}</p>` : '') +
      (m.m ? `<p class="places-note">${label('manual')}</p>` : '') +
      (i.note ? `<p class="places-note">${esc(i.note)}</p>` : '');
    card.hidden = false;
    card.querySelector('.places-close').addEventListener('click', closeCard);
    scheduleDraw();
  }
  function closeCard() { selected = null; card.hidden = true; scheduleDraw(); }
  function hideTip() { tip.hidden = true; }

  canvas.addEventListener('pointerdown', e => { down = {x: e.clientX, y: e.clientY, t: performance.now()}; hideTip(); });
  canvas.addEventListener('pointerup', e => {
    if (!down || pointers.size > 0) { down = null; return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), quick = performance.now() - down.t < 600;
    down = null;
    if (moved > 6 || !quick) return;
    const p = local(e), m = hit(p.x, p.y);
    if (m) openCard(m); else if (selected) closeCard();
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const p = local(e), m = hit(p.x, p.y);
    canvas.style.cursor = m ? 'pointer' : '';
    if (m !== hover) { hover = m; scheduleDraw(); }
    if (m) {
      const i = info(m);
      tip.textContent = `${m.n} · ${i.title}`;
      tip.style.left = `${p.x + 14}px`; tip.style.top = `${p.y - 10}px`;
      tip.hidden = false;
    } else hideTip();
  });
  canvas.addEventListener('pointerleave', () => { hideTip(); if (hover) { hover = null; scheduleDraw(); } });
  document.querySelector('#explorer').addEventListener('close', () => { closeCard(); hideTip(); });
})();
