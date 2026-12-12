'use strict';
// Nuova home: metodo interattivo (anche allo scorrimento), confronto Fiesole, comparsa delle sezioni.
(function(){
  document.documentElement.classList.add('h-js');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tr = (key, fallback) => (typeof t === 'function' ? t(key) : fallback);

  // --- Il metodo ---
  const slider = document.querySelector('#m-slider');
  const colore = document.querySelector('#m-colore');
  const foto = document.querySelector('#m-foto');
  const label = document.querySelector('#m-label');
  const steps = [...document.querySelectorAll('.h-step')];
  const names = ['Incisione restaurata', 'Colorata a mano', 'Ricostruzione fotorealistica'];
  let touched = false;
  function setMethod(v){
    if(!slider) return;
    v = Math.max(0, Math.min(200, v));
    slider.value = String(v);
    colore.style.opacity = String(Math.min(1, v / 100));
    foto.style.opacity = String(Math.max(0, (v - 100) / 100));
    const cur = Math.round(v / 100);
    label.textContent = tr('hLayer' + cur, names[cur]);
    slider.setAttribute('aria-valuetext', label.textContent);
    steps.forEach((s, i) => s.setAttribute('aria-pressed', String(i === cur)));
  }
  if(slider){
    slider.addEventListener('input', () => { touched = true; setMethod(Number(slider.value)); });
    steps.forEach((s, i) => s.addEventListener('click', () => { touched = true; setMethod(i * 100); }));
    setMethod(0);
    const section = document.querySelector('#metodo');
    if(!reduce && section){
      let ticking = false;
      const onScroll = () => {
        if(touched || ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          const r = section.getBoundingClientRect(), vh = window.innerHeight;
          if(r.bottom < 0 || r.top > vh) return;
          const p = (vh * 0.7 - r.top) / (r.height * 0.75);
          setMethod(Math.round(Math.max(0, Math.min(1, p)) * 200));
        });
      };
      window.addEventListener('scroll', onScroll, {passive: true});
    }
    // aggiorna l'etichetta quando cambia la lingua
    new MutationObserver(() => setMethod(Number(slider.value))).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
  }

  // --- Fiesole prima/dopo ---
  const cSlider = document.querySelector('#c-slider');
  const after = document.querySelector('.h-compare .h-after');
  const divider = document.querySelector('.h-divider');
  function setCompare(v){
    after.style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)';
    divider.style.left = v + '%';
  }
  if(cSlider && after){
    cSlider.addEventListener('input', () => setCompare(Number(cSlider.value)));
    setCompare(Number(cSlider.value));
  }

  // --- Comparsa delle sezioni ---
  const items = document.querySelectorAll('.h-reveal');
  if(reduce || !('IntersectionObserver' in window)){ items.forEach(el => el.classList.add('is-in')); return; }
  const io = new IntersectionObserver(entries => entries.forEach(e => { if(e.isIntersecting){ e.target.classList.add('is-in'); io.unobserve(e.target); } }), {rootMargin: '0px 0px -8% 0px'});
  items.forEach(el => io.observe(el));
})();
