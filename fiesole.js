(() => {
  'use strict';
  const words = JSON.parse(document.querySelector('#f-strings').textContent);
  const players = [];
  class ProjectViewer {
    constructor(root) {
      this.root = root;
      this.config = JSON.parse(root.dataset.config);
      this.stage = root.querySelector('.f-stage');
      this.images = [...root.querySelectorAll('.f-layers img')];
      this.final = root.querySelector('.f-final');
      this.finalImage = this.final.querySelector('img');
      this.range = root.querySelector('[data-blend]');
      this.splitRange = root.querySelector('[data-split]');
      this.playButton = root.querySelector('[data-play]');
      this.status = root.querySelector('.f-load');
      this.retry = root.querySelector('.f-retry');
      this.output = root.querySelector('[data-phase]');
      this.mode = 'fade'; this.position = Number(root.dataset.start || 0); this.split = 50;
      this.zoom = 1; this.pan = {x:0,y:0}; this.ready = false;
      this.loading = null; this.playing = false; this.frame = 0; this.playRequest = 0;
      this.root.style.setProperty('--stops',this.images.length);
      root.querySelectorAll('[data-enhanced]').forEach(el => el.hidden = false);
      root.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click',() => {
        this.stop(); this.mode = button.dataset.mode; this.render(); this.ensureLoaded();
      }));
      this.range.addEventListener('input',() => {
        this.stop(); this.position = Number(this.range.value); this.render(); this.ensureLoaded();
      });
      this.splitRange.addEventListener('input',() => {
        this.split = Number(this.splitRange.value); this.render();
      });
      root.querySelectorAll('[data-stop]').forEach(button => button.addEventListener('click',() => {
        this.stop(); this.position = Number(button.dataset.stop); this.render(); this.ensureLoaded();
      }));
      this.playButton.addEventListener('click',() => this.playing ? this.stop() : this.play());
      this.retry.addEventListener('click',() => this.ensureLoaded());
      root.querySelectorAll('[data-zoom]').forEach(button => button.addEventListener('click',() => {
        const action = button.dataset.zoom;
        if (action === 'reset') {this.zoom=1;this.pan={x:0,y:0};}
        else this.zoom = Math.max(1,Math.min(3,this.zoom + (action === 'in' ? .5 : -.5)));
        this.transform();
      }));
      this.stage.addEventListener('keydown',event => {
        if (event.target !== this.stage) return;
        const arrows = {ArrowLeft:[35,0],ArrowRight:[-35,0],ArrowUp:[0,35],ArrowDown:[0,-35]};
        if (event.key==='0') {this.zoom=1;this.pan={x:0,y:0};}
        else if (event.key==='+' || event.key==='=') this.zoom=Math.min(3,this.zoom+.5);
        else if (event.key==='-') this.zoom=Math.max(1,this.zoom-.5);
        else if (arrows[event.key] && this.zoom>1) {this.pan.x+=arrows[event.key][0];this.pan.y+=arrows[event.key][1];}
        else return;
        event.preventDefault(); this.transform();
      });
      this.stage.addEventListener('pointerdown',event => {
        if (event.target.closest('button') || this.zoom <= 1 || (event.pointerType==='mouse' && event.button!==0)) return;
        this.drag={id:event.pointerId,x:event.clientX,y:event.clientY,px:this.pan.x,py:this.pan.y};
        this.stage.setPointerCapture(event.pointerId);this.stage.dataset.dragging='true';
      });
      this.stage.addEventListener('pointermove',event => {
        if (!this.drag || event.pointerId!==this.drag.id) return;
        this.pan={x:this.drag.px+event.clientX-this.drag.x,y:this.drag.py+event.clientY-this.drag.y}; this.transform();
      });
      const endDrag=() => {this.drag=null;this.stage.dataset.dragging='false';};
      this.stage.addEventListener('pointerup',endDrag);this.stage.addEventListener('pointercancel',endDrag);this.stage.addEventListener('lostpointercapture',endDrag);
      const handle=root.querySelector('.f-handle');
      handle.addEventListener('pointerdown',event => {event.preventDefault();handle.setPointerCapture(event.pointerId);this.splitDrag=event.pointerId;});
      handle.addEventListener('pointermove',event => {
        if (this.splitDrag!==event.pointerId) return;
        const rect=this.stage.getBoundingClientRect();
        this.split=Math.max(0,Math.min(100,100*(event.clientX-rect.left)/rect.width));this.render();
      });
      ['pointerup','pointercancel','lostpointercapture'].forEach(type=>handle.addEventListener(type,()=>this.splitDrag=null));
      const full=root.querySelector('[data-full]');
      if (root.requestFullscreen && document.fullscreenEnabled) {
        full.hidden=false;
        full.addEventListener('click',async()=> {
          try {if(document.fullscreenElement===root) await document.exitFullscreen();else await root.requestFullscreen();} catch {full.hidden=true;}
        });
        document.addEventListener('fullscreenchange',()=>{full.textContent=(document.fullscreenElement===root?words.exit:words.full)+' ⤢';this.transform();});
      }
      if ('ResizeObserver' in window) new ResizeObserver(()=>this.transform()).observe(this.stage);
      this.render();this.transform();
    }
    ensureLoaded() {
      if (this.ready) return Promise.resolve(true);
      if (this.loading) return this.loading;
      this.status.textContent=words.loading; this.retry.hidden=true;
      this.root.setAttribute('aria-busy','true');
      this.loading=Promise.all([...this.images,this.finalImage].map(img=>new Promise((resolve,reject)=>{
        if (img.complete && img.naturalWidth && img.getAttribute('src')) return resolve();
        img.onload=()=>{img.onload=null;img.onerror=null;resolve();};
        img.onerror=()=>{img.onload=null;img.onerror=null;reject(new Error('image'));};
        const src=img.dataset.src || img.getAttribute('src');
        img.loading='eager';img.src=src;
      }))).then(()=>{this.ready=true;this.status.textContent='';this.render();return true;}).catch(()=>{
        this.stop();this.status.textContent=words.error;this.retry.hidden=false;return false;
      }).finally(()=>{this.loading=null;this.root.setAttribute('aria-busy','false');});
      return this.loading;
    }
    render() {
      const compare=this.mode==='compare', last=this.images.length-1;
      this.position=Math.max(0,Math.min(last,this.position));
      const floor=Math.floor(this.position), part=this.position-floor;
      // Keep the lower layer fully opaque; blend only the next stage over it.
      this.images.forEach((img,i)=>{
        img.style.opacity=compare ? (i===0?'1':'0') : (i<=floor?'1':i===floor+1?String(part):'0');
        img.setAttribute('aria-hidden',String(i!==(compare?0:Math.round(this.position))));
      });
      this.final.hidden=!compare;this.root.querySelector('.f-divider').hidden=!compare;
      this.root.querySelector('.f-compare-labels').hidden=!compare;
      this.root.querySelector('.f-fade-controls').hidden=compare;
      this.root.querySelector('.f-split-controls').hidden=!compare;
      this.playButton.hidden=compare;
      this.root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===this.mode)));
      this.root.querySelectorAll('[data-stop]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.stop)===Math.round(this.position))));
      this.range.value=this.position;
      const label=Number.isInteger(this.position)?this.config.labels[floor]:this.config.labels[floor]+' → '+this.config.labels[Math.min(last,floor+1)];
      this.range.setAttribute('aria-valuetext',label);
      this.splitRange.value=this.split;this.stage.style.setProperty('--split',this.split+'%');
      this.output.textContent=compare?words.before+' / '+words.after:String(Math.round(this.position)+1).padStart(2,'0')+' — '+label;
    }
    transform() {
      const rect=this.stage.getBoundingClientRect();
      const ratio=Number(this.images[0].getAttribute("width"))/Number(this.images[0].getAttribute("height"));
      // Clamp to the displayed image, including fullscreen letterboxing.
      const w=Math.min(rect.width,rect.height*ratio),h=Math.min(rect.height,rect.width/ratio);
      const maxX=Math.max(0,(w*this.zoom-rect.width)/2),maxY=Math.max(0,(h*this.zoom-rect.height)/2);
      this.pan.x=Math.max(-maxX,Math.min(maxX,this.pan.x));this.pan.y=Math.max(-maxY,Math.min(maxY,this.pan.y));
      this.stage.style.setProperty('--zoom',this.zoom);this.stage.style.setProperty('--pan-x',this.pan.x+'px');this.stage.style.setProperty('--pan-y',this.pan.y+'px');
      this.stage.dataset.zoomed=String(this.zoom>1);
      this.root.querySelector('[data-zoom="out"]').disabled=this.zoom===1;
      this.root.querySelector('[data-zoom="in"]').disabled=this.zoom===3;
    }
    async play() {
      const request=++this.playRequest;
      players.forEach(player=>{if(player!==this)player.stop();});
      this.playing=true;this.playButton.textContent=words.pause;this.playButton.setAttribute('aria-pressed','true');
      if (!(await this.ensureLoaded()) || request!==this.playRequest || !this.playing || this.mode!=='fade') return;
      const last=this.images.length-1;
      if (this.position>=last) this.position=0;
      const initial=this.position;let started=null;
      const tick=time=>{
        if(!this.playing)return;
        if(started===null)started=time;
        const progress=initial+(time-started)/2500;
        this.position=Math.min(last,progress);this.render();
        if(this.position>=last)this.stop();else this.frame=requestAnimationFrame(tick);
      };
      this.frame=requestAnimationFrame(tick);
    }
    stop() {this.playRequest++;this.playing=false;cancelAnimationFrame(this.frame);this.playButton.textContent=words.play;this.playButton.setAttribute('aria-pressed','false');}
  }
  document.querySelectorAll('[data-f-viewer]').forEach(root=>players.push(new ProjectViewer(root)));
  if ('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
      const player=players.find(p=>p.root===entry.target);
      if(entry.isIntersecting)player.ensureLoaded();else player.stop();
    }),{rootMargin:'180px 0px'});
    players.forEach(player=>observer.observe(player.root));
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)players.forEach(player=>player.stop());});
})();
