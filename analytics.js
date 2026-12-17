(() => {
  'use strict';
  // This product action works independently of optional statistics.
  document.querySelector('[data-print-discover]')?.addEventListener('click', () => {
    document.querySelector('#explorer')?.close();
    requestAnimationFrame(() => document.querySelector('#stampe')?.scrollIntoView({behavior:'smooth'}));
  });
  const id = window.heritageAnalyticsConfig?.measurementId;
  // No tag, storage, consent UI or network activity until a real stream is configured.
  if (!/^G-[A-Z0-9]+$/.test(id || '')) return;
  const key = 'heritage-analytics-consent-v1';
  window.addEventListener('storage', event => { if(event.key===key) location.reload(); });
  const lifetime = 180 * 86400000;
  let consent = null, loaded = false, active = false, previousFocus;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && Date.now() - saved.time < lifetime && ['granted','denied'].includes(saved.value)) consent = saved.value;
  } catch {}
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  const denied = {analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
  gtag('consent', 'default', denied);
  function pageLocation() {
    const url = new URL(location.href);
    const clean = new URL(url.pathname, 'https://agomancaheritage.com');
    // Only short campaign labels; never arbitrary query values, fragments or personal data.
    ['utm_source','utm_medium','utm_campaign','utm_content'].forEach(k => {
      const value = url.searchParams.get(k);
      if (value && /^[a-zA-Z0-9_-]{1,80}$/.test(value)) clean.searchParams.set(k,value);
    });
    return clean.href;
  }
  function enable() {
    active = true;
    window['ga-disable-' + id] = false;
    gtag('consent','update',{...denied,analytics_storage:'granted'});
    if (loaded) return;
    loaded = true;
    gtag('js',new Date());
    let referrer = '';
    try { referrer = new URL(document.referrer).origin; } catch {}
    gtag('config',id,{
      send_page_view:true, page_location:pageLocation(), page_referrer:referrer,
      allow_google_signals:false, allow_ad_personalization_signals:false,
      cookie_expires:180 * 86400, cookie_update:false
    });
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(tag);
  }
  function clearCookies() {
    const hosts = location.hostname.split('.');
    const domains = ['', ...hosts.map((_,i) => hosts.slice(i).join('.'))];
    document.cookie.split(';').map(c=>c.split('=')[0].trim()).filter(n=>/^_ga(?:_|$)/.test(n)).forEach(name=>{
      domains.forEach(domain=>{document.cookie=name+'=; Max-Age=0; Path=/'+(domain?'; Domain='+domain:'')+'; SameSite=Lax';});
    });
  }
  function choose(value) {
    consent=value;
    try {localStorage.setItem(key,JSON.stringify({value,time:Date.now()}));} catch {}
    if(value==='granted') enable();
    else {
      active=false;
      window['ga-disable-'+id]=true;
      clearCookies();
      // Reload after revocation removes the previously loaded third-party script.
      if(loaded){location.reload();return;}
    }
    panel.hidden=true;
    previousFocus?.focus({preventScroll:true});
  }
  const labels={
    it:{title:'Statistiche facoltative',copy:'Con il tuo consenso, Google Analytics misura le visite e l’uso della mappa per aiutarmi a migliorare il progetto. Puoi rifiutare e continuare a esplorare tutto il sito.',accept:'Accetta statistiche',reject:'Rifiuta',settings:'Preferenze statistiche',details:'Informazioni sulle statistiche',close:'Chiudi'},
    en:{title:'Optional analytics',copy:'With your consent, Google Analytics measures visits and map interactions to help me improve the project. You can decline and explore the entire website.',accept:'Accept analytics',reject:'Decline',settings:'Analytics preferences',details:'About analytics',close:'Close'}
  };
  const panel=document.createElement('section');
  panel.className='analytics-consent';panel.setAttribute('aria-labelledby','analytics-consent-title');
  panel.innerHTML='<h2 id="analytics-consent-title"></h2><p></p><a class="analytics-details" href="privacy"></a><div><button data-consent="denied"></button><button data-consent="granted"></button></div><button class="analytics-close" hidden></button>';
  document.body.append(panel);
  const settings=document.createElement('button');settings.className='analytics-settings';
  document.querySelector('.footer-top')?.append(settings);
  function translate(){
    const l=labels[document.documentElement.lang]||labels.it;
    panel.querySelector('h2').textContent=l.title;panel.querySelector('p').textContent=l.copy;
    panel.querySelector('[data-consent="denied"]').textContent=l.reject;
    panel.querySelector('[data-consent="granted"]').textContent=l.accept;
    panel.querySelector('.analytics-details').textContent=l.details;
    panel.querySelector('.analytics-details').href=document.documentElement.lang==='en'?'privacy-en':'privacy';
    panel.querySelector('.analytics-close').textContent=l.close;
    settings.textContent=l.settings;
    document.querySelectorAll('[data-privacy-link]').forEach(link => { link.href=document.documentElement.lang==='en'?'privacy-en':'privacy'; });
  }
  settings.addEventListener('click',()=>{previousFocus=document.activeElement;panel.hidden=false;panel.querySelector('.analytics-close').hidden=false;panel.querySelector('button').focus();});
  panel.querySelector('.analytics-close').addEventListener('click',()=>{panel.hidden=true;previousFocus?.focus();});
  panel.querySelectorAll('[data-consent]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.consent)));
  document.addEventListener('languagechange',translate);translate();
  panel.hidden=consent!==null;
  if(consent==='granted')enable();
  function track(name,params={}) {
    if(!active)return;
    gtag('event',name,{...params,language:document.documentElement.lang,page_location:pageLocation()});
  }
  const seen=new Set();
  function once(name,params={}){if(!active||seen.has(name))return;seen.add(name);track(name,params);}
  document.addEventListener('click',event=>{
    const el=event.target.closest('button,a');if(!el)return;
    if(el.matches('[data-print-interest]'))track('print_interest',{destination:el.getAttribute('href')?.startsWith('mailto:')?'email':'shopify'});
    if(el.matches('[data-project-interest]'))track('project_interest',{method:'email'});
    if(el.matches('[data-print-discover]'))track('print_discover');
    if(el.matches('[data-mode]'))track('map_mode',{mode:el.dataset.mode});
    if(el.matches('[data-layer]'))track('map_layer',{layer:el.dataset.layer});
    if((el.id==='viewer-play'||el.id==='hero-play')&&el.getAttribute('aria-pressed')==='true')track('transformation_play',{surface:el.id==='viewer-play'?'map':'hero'});
    if(el.matches('a[href^="mailto:"]'))track('contact_click',{method:'email'});
    if(el.matches('a[href^="tel:"]'))track('contact_click',{method:'phone'});
  });
  document.addEventListener('heritage:map-ready',()=>track('map_open'));
  document.addEventListener('heritage:map-zoom',()=>once('map_zoom'));
  document.querySelector('#blend-slider')?.addEventListener('change',()=>once('map_blend'));
  document.querySelector('#split-handle')?.addEventListener('pointerup',()=>once('map_compare_drag'));
  document.querySelector('#compare-pair')?.addEventListener('change',event=>track('map_compare_pair',{pair:event.target.value}));

  // Image save intent: right click, drag and long press on images, map and comparison stages.
  const imgZone='img,canvas,picture,.f-stage,.pair-stage,.map-area,.h-compare,.h-stage,.featured';
  const intents=new Set();
  function imageName(el){
    const img=el.matches('img')?el:el.querySelector('img');
    if(el.matches('canvas')||el.closest('.map-area'))return 'mappa-firenze-1584';
    const src=img?.currentSrc||img?.getAttribute('src')||img?.dataset.src||'';
    return (src.split('/').pop()||'sconosciuta').split('?')[0].slice(0,80);
  }
  function intent(target,action){
    const zone=target instanceof Element&&target.closest(imgZone);if(!zone)return;
    const image=imageName(zone);const key=action+'|'+image;
    if(intents.has(key))return;intents.add(key);
    track('image_save_intent',{action,image,page:location.pathname});
  }
  document.addEventListener('contextmenu',e=>intent(e.target,'right_click'),true);
  document.addEventListener('dragstart',e=>intent(e.target,'drag'),true);
  let pressTimer=null;
  document.addEventListener('touchstart',e=>{
    clearTimeout(pressTimer);if(e.touches.length!==1)return;const t=e.target;
    pressTimer=setTimeout(()=>intent(t,'long_press'),650);
  },{passive:true,capture:true});
  ['touchend','touchmove','touchcancel'].forEach(n=>document.addEventListener(n,()=>clearTimeout(pressTimer),{passive:true,capture:true}));
  let seconds=0;
  const milestones=new Set();
  setInterval(()=>{
    if(!active||document.hidden||!document.querySelector('#explorer')?.open||!document.hasFocus())return;
    seconds+=5;
    if([30,60,180].includes(seconds)&&!milestones.has(seconds)){
      milestones.add(seconds);track('map_engaged',{active_seconds:seconds});
    }
  },5000);
})();
