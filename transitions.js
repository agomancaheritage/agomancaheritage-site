'use strict';
const blendSlider=document.querySelector('#blend-slider');
const viewerPlay=document.querySelector('#viewer-play')||document.createElement('button');
const heroPlay=document.querySelector('#hero-play');
const divider=document.querySelector('#compare-divider');
const splitHandle=document.querySelector('#split-handle');
let viewerAnimation=0, heroAnimation=0, viewerPlaying=false, heroPlaying=false, heroToken=0, heroValue=2;

function describeBlend(value) {
  if(value<.001)return layerName(0);
  if(value>1.999)return layerName(2);
  if(Math.abs(value-1)<.001)return layerName(1);
  const index=Math.floor(value),percent=Math.round((value-index)*100);
  return `${layerName(index)} → ${layerName(index+1)} · ${percent}%`;
}
function setBlend(value) {
  blend=Math.max(0,Math.min(2,value));
  blendSlider.value=blend;
  const label=describeBlend(blend);
  blendSlider.setAttribute('aria-valuetext',label);
  document.querySelector('#layer-label').textContent=label;
  document.querySelectorAll('[data-layer]').forEach(button=>{
    const selected=Math.abs(Number(button.dataset.layer)-blend)<.025;
    button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));
  });
  scheduleDraw();
}
function setViewMode(mode) {
  stopViewerPlayback();
  viewMode=mode;
  const comparing=mode==='compare';
  document.querySelector('#blend-controls').hidden=comparing;
  document.querySelector('#compare-controls').hidden=!comparing;
  document.querySelector('#compare-captions').hidden=!comparing;
  divider.hidden=!comparing;
  viewerPlay.hidden=comparing;
  document.querySelectorAll('[data-mode]').forEach(button=>{
    const selected=button.dataset.mode===mode;
    button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));
  });
  if(comparing)updateComparison();else setBlend(blend);
  scheduleDraw();
}
function updateComparison() {
  comparison=document.querySelector('#compare-pair').value.split(',').map(Number);
  document.querySelector('#left-caption').textContent=layerName(comparison[0]);
  document.querySelector('#right-caption').textContent=layerName(comparison[1]);
  document.querySelector('#layer-label').textContent=`${layerName(comparison[0])} / ${layerName(comparison[1])}`;
  setSplit(split);
}
function setSplit(value) {
  split=Math.max(0,Math.min(1,value));
  divider.style.left=`${split*100}%`;
  // Keep the handle reachable even at either edge.
  splitHandle.style.marginLeft=split===0?'24px':split===1?'-24px':'0';
  splitHandle.setAttribute('aria-valuenow',String(Math.round(split*100)));
  splitHandle.setAttribute('aria-valuetext',`${Math.round(split*100)}% ${layerName(comparison[0])}`);
  scheduleDraw();
}
const ease=t=>t*t*(3-2*t);
function sequenceValue(elapsed) {
  if(elapsed<1200)return 0;
  if(elapsed<4700)return ease((elapsed-1200)/3500);
  if(elapsed<5900)return 1;
  if(elapsed<9400)return 1+ease((elapsed-5900)/3500);
  return 2;
}
function stopViewerPlayback() {
  cancelAnimationFrame(viewerAnimation);viewerAnimation=0;viewerPlaying=false;
  viewerPlay.textContent=t('play');viewerPlay.setAttribute('aria-pressed','false');
}
function startViewerPlayback() {
  stopViewerPlayback();viewerPlaying=true;
  viewerPlay.textContent=t('pause');viewerPlay.setAttribute('aria-pressed','true');
  const start=performance.now();setBlend(0);
  function tick(now){
    if(!dialog.open){stopViewerPlayback();return;}
    setBlend(sequenceValue(now-start));
    if(now-start<10600)viewerAnimation=requestAnimationFrame(tick);else stopViewerPlayback();
  }
  viewerAnimation=requestAnimationFrame(tick);
}
function animateToLayer(target) {
  stopViewerPlayback();
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setBlend(target);return;}
  const start=performance.now(),from=blend;
  function tick(now){
    const t=Math.min(1,(now-start)/700);setBlend(from+(target-from)*ease(t));
    if(t<1)viewerAnimation=requestAnimationFrame(tick);else viewerAnimation=0;
  }
  viewerAnimation=requestAnimationFrame(tick);
}
blendSlider.addEventListener('input',()=>{stopViewerPlayback();setBlend(Number(blendSlider.value));});
document.querySelectorAll('[data-layer]').forEach(button=>button.addEventListener('click',()=>animateToLayer(Number(button.dataset.layer))));
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>setViewMode(button.dataset.mode)));
viewerPlay.addEventListener('click',()=>viewerPlaying?stopViewerPlayback():startViewerPlayback());
document.querySelector('#compare-pair').addEventListener('change',updateComparison);
let dividerPointer=null;
function splitFromPointer(e){const rect=canvas.getBoundingClientRect();if(rect.width)setSplit((e.clientX-rect.left)/rect.width);}
splitHandle.addEventListener('pointerdown',e=>{dividerPointer=e.pointerId;splitHandle.setPointerCapture(e.pointerId);splitFromPointer(e);e.preventDefault();});
splitHandle.addEventListener('pointermove',e=>{if(dividerPointer===e.pointerId)splitFromPointer(e);});
['pointerup','pointercancel','lostpointercapture'].forEach(type=>splitHandle.addEventListener(type,()=>{dividerPointer=null;}));
splitHandle.addEventListener('keydown',e=>{
  const step=e.shiftKey ? .1 : .02;
  if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))e.preventDefault();
  if(e.key==='ArrowLeft')setSplit(split-step);
  if(e.key==='ArrowRight')setSplit(split+step);
  if(e.key==='Home')setSplit(0);
  if(e.key==='End')setSplit(1);
});

function setHeroBlend(value) {
  heroValue=value;
  document.querySelector('#hero-bn').style.opacity=value<=1?'1':'0';
  document.querySelector('#hero-colore').style.opacity=String(value<=1?value:2-value);
  document.querySelector('#hero-version').textContent=describeBlend(value);
}
function setHeroButton(key){heroPlay.dataset.label=key;heroPlay.textContent=t(key);}
function stopHeroPlayback() {
  heroToken++;cancelAnimationFrame(heroAnimation);heroAnimation=0;heroPlaying=false;
  setHeroButton('watch');heroPlay.setAttribute('aria-pressed','false');
}
async function startHeroPlayback() {
  stopHeroPlayback();heroPlaying=true;
  const token=heroToken;
  setHeroButton('loading');heroPlay.setAttribute('aria-pressed','true');
  try{
    await Promise.all(['bn','colore'].map(async key=>{
      const image=document.querySelector(`#hero-${key}`);
      if(!image.getAttribute('src'))image.src=key==='bn'?'assets/firenze-1584-incisione-restaurata-hero.webp':'assets/firenze-1584-colorata-a-mano-hero.webp';
      await image.decode();
    }));
    if(token!==heroToken)return;
    const start=performance.now();setHeroButton('pause');setHeroBlend(0);
    function tick(now){
      setHeroBlend(sequenceValue(now-start));
      if(now-start<10600)heroAnimation=requestAnimationFrame(tick);else stopHeroPlayback();
    }
    heroAnimation=requestAnimationFrame(tick);
  }catch{if(token===heroToken){stopHeroPlayback();setHeroButton('retry');}}
}
heroPlay.addEventListener('click',()=>heroPlaying?stopHeroPlayback():startHeroPlayback());
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopHeroPlayback();stopViewerPlayback();}});
new IntersectionObserver(entries=>{if(!entries[0].isIntersecting&&heroPlaying)stopHeroPlayback();},{threshold:.05}).observe(document.querySelector('.featured'));
setBlend(2);setSplit(.5);

document.addEventListener('languagechange',()=>{
  setBlend(blend);
  if(viewMode==='compare')updateComparison();
  else setSplit(split);
  document.querySelector('#hero-version').textContent=describeBlend(heroValue);
  setHeroButton(heroPlay.dataset.label||'watch');
  viewerPlay.textContent=t(viewerPlaying?'pause':'play');
  statusLabel.textContent=mapStatusKey?t(mapStatusKey):'';
});
