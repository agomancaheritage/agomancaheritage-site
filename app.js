'use strict';
const dialog = document.querySelector('#explorer');
const canvas = document.querySelector('#map-canvas');
const context = canvas.getContext('2d', {alpha: false});
const statusLabel = document.querySelector('#map-status');
const zoomLabel = document.querySelector('#zoom-label');
let mapStatusKey='mapPreparing';

const poster=document.querySelector('#map-poster'), retryMap=document.querySelector('#map-retry');
let firstPaint=false,openingTimer;
let metadata, width = 0, height = 0, pixelRatio = 1;
let scale = 1, minScale = 1, maxScale = 1.25, originX = 0, originY = 0;
let frame = 0, previousFocus, tileFailure = false;
const tiles = new Map();
const pointers = new Map();
const layers = [
  {name: 'BN', key: 'bn', tiles: 'tiles-bn-15k', overview: 'firenze-1584-incisione-restaurata.webp'},
  {name: 'Colore', key: 'colore', tiles: 'tiles-colore-15k', overview: 'firenze-1584-colorata-a-mano.webp'},
  {name: 'Ricostruzione', key: 'photo', tiles: 'tiles-photo-15k', overview: 'firenze-1584-ricostruzione-fotorealistica.webp'}
];
// Tiles are stored with their 128 px blocks shuffled; rebuild each one once after loading.
// Change when the map images are replaced, so browsers do not mix old and new tiles.
const MAP_VERSION='20270102';
const TILE_SALT='amh-1584',TILE_BLOCK=128;
function tileSeed(text){let h=0x811c9dc5;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h;}
function tileOrder(key,count){let a=tileSeed(TILE_SALT+key);const next=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};const order=[...Array(count).keys()];for(let i=count-1;i>0;i--){const j=Math.floor(next()*(i+1));[order[i],order[j]]=[order[j],order[i]];}return order;}
function rebuildTile(image,key){
  const w=image.naturalWidth,h=image.naturalHeight,nx=Math.floor(w/TILE_BLOCK),ny=Math.floor(h/TILE_BLOCK),n=nx*ny;
  const surface=document.createElement('canvas');surface.width=w;surface.height=h;
  const ctx=surface.getContext('2d');ctx.drawImage(image,0,0);
  if(n<2)return surface;
  const order=tileOrder(key,n);
  for(let i=0;i<n;i++){const s=order[i];ctx.drawImage(image,(i%nx)*TILE_BLOCK,Math.floor(i/nx)*TILE_BLOCK,TILE_BLOCK,TILE_BLOCK,(s%nx)*TILE_BLOCK,Math.floor(s/nx)*TILE_BLOCK,TILE_BLOCK,TILE_BLOCK);}
  return surface;
}
let blend = 2, viewMode = 'blend', split = .5, comparison = [0,2], tileRevision = 0;
const layerBuffers = layers.map(layer => {
  const image = new Image();
  image.onload = image.onerror = () => { tileRevision++; scheduleDraw(); };
  const surface = document.createElement('canvas');
  return {image, surface, ctx: surface.getContext('2d', {alpha: false}), signature: '', pending: 0};
});

function getMetadata() {
 if(!metadata){const data=JSON.parse(document.querySelector('#map-geometry').textContent);if(!data.width||!data.height||!data.tileSize||!Array.isArray(data.levels)||!data.levels.length)throw new Error('Map geometry unavailable');metadata=data;}
 return metadata;
}
function reportMap(key,retry=false){mapStatusKey=key;statusLabel.textContent=key?t(key):'';retryMap.hidden=!retry;}
function usePoster(){poster.src=`assets/${layers[2].tiles}/0/0_0.webp?v=${MAP_VERSION}`;poster.hidden=false;}
function staticFallback(){clearTimeout(openingTimer);usePoster();reportMap('mapError',true);}
retryMap.addEventListener('click',()=>{
 for(const [key,tile] of tiles)if(tile.failed)tiles.delete(key);
 layerBuffers.forEach(b=>{if(b.image.complete&&!b.image.naturalWidth)b.image.removeAttribute('src');b.signature='';});
 tileFailure=false;tileRevision++;openExplorer();
});
document.querySelectorAll('[data-explore]').forEach(button => button.addEventListener('click', () => openExplorer()));
document.querySelector('.close-viewer').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  if(typeof stopViewerPlayback==='function')stopViewerPlayback();
  clearTimeout(openingTimer);
  document.body.style.overflow = '';
  if(location.hash==='#mappa')history.replaceState(null,'',location.pathname+location.search);
  pointers.clear();
  canvas.classList.remove('dragging');
  if (previousFocus?.isConnected) previousFocus.focus({preventScroll:true});
});

async function openExplorer() {
  if(typeof stopHeroPlayback==='function')stopHeroPlayback();
  if(!dialog.open)previousFocus = document.activeElement;
  if (!dialog.open) dialog.showModal();
  document.body.style.overflow = 'hidden';
  firstPaint=false;usePoster();reportMap('mapPreparing');
  clearTimeout(openingTimer);openingTimer=setTimeout(()=>{if(!firstPaint&&dialog.open)staticFallback();},10000);
  try {
    getMetadata();
    if(!context||layerBuffers.some(b=>!b.ctx))throw new Error('Canvas unavailable');
    if (!dialog.open) return;
    resizeMap(false);
    resetView();
    canvas.focus({preventScroll:true});
    document.dispatchEvent(new Event('heritage:map-ready'));
  } catch {
    staticFallback();
  }
}

function resizeMap(preserve = true) {
  if (!dialog.open || !metadata) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const oldMin = minScale;
  const centerX = (width / 2 - originX) / scale;
  const centerY = (height / 2 - originY) / scale;
  width = rect.width; height = rect.height;
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2200000/(width*height)));
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  layerBuffers.forEach(b => {b.surface.width=canvas.width;b.surface.height=canvas.height;b.signature='';});
  minScale = Math.min(width / metadata.width, height / metadata.height) * .94;
  if (preserve) {
    scale = Math.max(minScale, Math.min(maxScale, scale * minScale / oldMin));
    originX = width / 2 - centerX * scale;
    originY = height / 2 - centerY * scale;
    constrain(); scheduleDraw();
  }
}
if('ResizeObserver' in window)new ResizeObserver(() => resizeMap()).observe(canvas.parentElement);
else window.addEventListener('resize',()=>resizeMap());

function resetView() {
  if (!metadata) return;
  scale = minScale;
  originX = (width - metadata.width * scale) / 2;
  originY = (height - metadata.height * scale) / 2;
  constrain(); scheduleDraw();
}
function constrain() {
  if (!metadata) return;
  const mapWidth = metadata.width * scale, mapHeight = metadata.height * scale;
  originX = mapWidth <= width ? (width - mapWidth) / 2 : Math.max(width - mapWidth, Math.min(0, originX));
  originY = mapHeight <= height ? (height - mapHeight) / 2 : Math.max(height - mapHeight, Math.min(0, originY));
}
function zoomAt(factor, x = width/2, y = height/2) {
  if (!metadata) return;
  const next = Math.max(minScale, Math.min(maxScale, scale * factor));
  originX = x - (x - originX) * next / scale;
  originY = y - (y - originY) * next / scale;
  if(next !== scale) document.dispatchEvent(new Event('heritage:map-zoom'));
  scale = next;
  constrain(); scheduleDraw();
}
function scheduleDraw() {
  if (!frame && dialog.open) frame = requestAnimationFrame(() => {frame = 0; try{draw();}catch{staticFallback();}});
}
function requestTile(layer, level, x, y) {
  const key = `${layer}/${level}/${x}_${y}`;
  let tile = tiles.get(key);
  if (tile) { tile.used = performance.now(); return tile; }
  tile = {image: new Image(), ready: false, failed: false, used: performance.now()};
  tiles.set(key, tile);
  const settle=ready=>{clearTimeout(tile.timer);tile.ready=ready;tile.failed=!ready;tileRevision++;scheduleDraw();};
  tile.timer=setTimeout(()=>settle(false),12000);
  tile.image.onload=()=>{try{tile.surface=rebuildTile(tile.image,`${layers[layer].key}/${level}/${x}_${y}`);settle(true);}catch{settle(false);}};tile.image.onerror=()=>settle(false);
  tile.image.src = `assets/${layers[layer].tiles}/${level}/${x}_${y}.webp?v=${MAP_VERSION}`;
  return tile;
}
function visibleTiles() {
  const renderedWidth=metadata.width*scale, renderedHeight=metadata.height*scale;
  let level=metadata.levels.findIndex(l=>l.width>=renderedWidth*pixelRatio);
  if(level<0)level=metadata.levels.length-1;
  const info=metadata.levels[level], size=metadata.tileSize;
  const factorX=renderedWidth/info.width, factorY=renderedHeight/info.height;
  return {renderedWidth,renderedHeight,level,size,factorX,factorY,
    startX:Math.max(0,Math.floor(-originX/(size*factorX))),
    endX:Math.min(Math.ceil(info.width/size)-1,Math.floor((width-originX)/(size*factorX))),
    startY:Math.max(0,Math.floor(-originY/(size*factorY))),
    endY:Math.min(Math.ceil(info.height/size)-1,Math.floor((height-originY)/(size*factorY)))};
}
function renderLayer(index, view) {
  const buffer=layerBuffers[index];
  if(!buffer.image.getAttribute('src'))buffer.image.src=`assets/${layers[index].overview}?v=${MAP_VERSION}`;
  const signature=[width,height,pixelRatio,scale,originX,originY,tileRevision].join(':');
  if(buffer.signature===signature)return buffer;
  const ctx=buffer.ctx;
  ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
  ctx.fillStyle='#dedccd';ctx.fillRect(0,0,width,height);
  if(buffer.image.complete && buffer.image.naturalWidth)ctx.drawImage(buffer.image,originX,originY,view.renderedWidth,view.renderedHeight);
  let pending=0,failed=0,ready=0;
  for(let y=view.startY;y<=view.endY;y++)for(let x=view.startX;x<=view.endX;x++){
    const tile=requestTile(index,view.level,x,y);
    if(tile.ready){
      ready++;
      const dx=originX+x*view.size*view.factorX,dy=originY+y*view.size*view.factorY;
      ctx.drawImage(tile.surface,dx,dy,tile.surface.width*view.factorX+.25,tile.surface.height*view.factorY+.25);
    }else if(!tile.failed)pending++;else failed++;
  }
  buffer.pending=pending;buffer.failed=failed;buffer.painted=ready>0||buffer.image.naturalWidth>0;buffer.signature=signature;
  return buffer;
}
function draw() {
  if(!metadata||!width||!height)return;
  const view=visibleTiles();
  const active=viewMode==='compare'?[...new Set(comparison)]:[...new Set([Math.floor(blend),Math.ceil(blend)])];
  const buffers={};active.forEach(i=>buffers[i]=renderLayer(i,view));
  if(active.some(i=>!buffers[i].painted)){if(active.some(i=>buffers[i].failed))reportMap('mapError',true);else reportMap('mapPreparing');return;}
  context.setTransform(1,0,0,1,0,0);context.globalAlpha=1;
  let pending=0;
  if(viewMode==='compare'){
    const [left,right]=comparison;
    context.drawImage(buffers[right].surface,0,0);
    context.save();context.beginPath();context.rect(0,0,canvas.width*split,canvas.height);context.clip();
    context.drawImage(buffers[left].surface,0,0);context.restore();
    pending=buffers[left].pending+buffers[right].pending;
  }else{
    const lower=Math.min(2,Math.floor(blend)),upper=Math.min(2,lower+1),alpha=blend-lower;
    context.drawImage(buffers[lower].surface,0,0);
    if(alpha>0){context.globalAlpha=alpha;context.drawImage(buffers[upper].surface,0,0);context.globalAlpha=1;}
    pending=buffers[lower].pending+(alpha>0?buffers[upper].pending:0);
  }
  if(typeof drawPlaces==='function')drawPlaces();
  const cacheLimit=width<600?64:150;
  if(tiles.size>cacheLimit){
    const candidates=[...tiles].filter(([,tile])=>tile.ready||tile.failed).sort((a,b)=>a[1].used-b[1].used);
    candidates.slice(0,tiles.size-cacheLimit).forEach(([key])=>tiles.delete(key));
  }
  firstPaint=true;clearTimeout(openingTimer);poster.hidden=true;
  const failed=active.some(i=>buffers[i].failed);
  reportMap(failed?'detailsError':pending?'detailsLoading':'',failed);
  zoomLabel.textContent=`${Math.round(scale/minScale*100)}%`;
  document.querySelector('#zoom-in').disabled=scale>=maxScale;
  document.querySelector('#zoom-out').disabled=scale<=minScale;
}

document.querySelector('#zoom-in').addEventListener('click',()=>zoomAt(1.45));
document.querySelector('#zoom-out').addEventListener('click',()=>zoomAt(1/1.45));
document.querySelector('#zoom-reset').addEventListener('click',()=>resetView());
canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();zoomAt(Math.exp(-e.deltaY*.0015),e.clientX-r.left,e.clientY-r.top);},{passive:false});
canvas.addEventListener('dblclick',e=>{const r=canvas.getBoundingClientRect();zoomAt(2,e.clientX-r.left,e.clientY-r.top);});
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.classList.add('dragging');});
canvas.addEventListener('pointermove',e=>{
  if (!pointers.has(e.pointerId) || !metadata) return;
  const before = [...pointers.values()];
  const old = pointers.get(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const after = [...pointers.values()];
  if (after.length === 1) {originX += e.clientX-old.x; originY += e.clientY-old.y;}
  else if (after.length === 2) {
    const oldDistance = Math.hypot(before[0].x-before[1].x,before[0].y-before[1].y);
    const distance = Math.hypot(after[0].x-after[1].x,after[0].y-after[1].y);
    const oldCenter={x:(before[0].x+before[1].x)/2,y:(before[0].y+before[1].y)/2};
    const center={x:(after[0].x+after[1].x)/2,y:(after[0].y+after[1].y)/2};
    const r=canvas.getBoundingClientRect();
    if(oldDistance>0) zoomAt(distance/oldDistance,oldCenter.x-r.left,oldCenter.y-r.top);
    originX+=center.x-oldCenter.x; originY+=center.y-oldCenter.y;
  }
  constrain();scheduleDraw();
});
['pointerup','pointercancel','lostpointercapture'].forEach(event=>canvas.addEventListener(event,e=>{pointers.delete(e.pointerId);if(!pointers.size)canvas.classList.remove('dragging');}));
canvas.addEventListener('keydown',e=>{
  if(!metadata)return;
  const step=70;
  if(['+','=','-','0','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))e.preventDefault();
  switch(e.key){
    case '+':case '=':zoomAt(1.4);break;
    case '-':zoomAt(1/1.4);break;
    case '0':resetView();break;
    case 'ArrowLeft':originX+=step;break;
    case 'ArrowRight':originX-=step;break;
    case 'ArrowUp':originY+=step;break;
    case 'ArrowDown':originY-=step;break;
    default:return;
  }
  constrain();scheduleDraw();
});

document.querySelector('a.viewer-print-status')?.addEventListener('click',event=>{
 event.preventDefault();dialog.close();requestAnimationFrame(()=>{document.querySelector('#stampe').scrollIntoView({behavior:'smooth'});document.querySelector('#stampe input')?.focus({preventScroll:true});});
});
function checkMapLink(){if(location.hash==='#mappa'&&!dialog.open)openExplorer();}
window.addEventListener('hashchange',checkMapLink);document.addEventListener('DOMContentLoaded',checkMapLink);
