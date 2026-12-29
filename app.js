'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const icon = id => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const pct = n => n.toFixed(1) + '%';

// Keep local playback independent of network requests.
const videoPath = id => `assets/videos/${id}.mp4`;
const posterPath = id => `assets/posters/${id}.jpg`;

function tabs(selector, names, change, initial = 0) {
  const root = $(selector);
  root.innerHTML = names.map(name => `<button>${name}</button>`).join('');
  const buttons = [...root.children];
  function select(index, clicked=false) {
    buttons.forEach((b,i) => b.setAttribute('aria-pressed', i === index));
    change(index,clicked);
  }
  buttons.forEach((b,i) => b.onclick = () => select(i,true));
  select(initial);
}

for (const brand of $$('.brand')) {
  const pins = Array.from({length:9}, (_,i) => {
    const x = i%3, y = Math.floor(i/3);
    return `<circle cx="${4+10*x}" cy="${4+10*y}" r="3"/>`;
  });
  brand.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 28 28" aria-hidden="true">${pins.join('')}</svg>`);
}

const rail = $('#rail'), menu = $('#menu');
function toggleMenu(state) {
  menu.setAttribute('aria-expanded', state);
  $('#nav').classList.toggle('open', state);
}
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', e => { if (!menu.contains(e.target)) toggleMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleMenu(false); });
const sections = $$('.wrap');
for (const link of $$('#nav a')) {
  rail.insertAdjacentHTML('beforeend',`<a href="${link.hash}" aria-label="${link.textContent}" title="${link.textContent}"></a>`);
}
function trackSection() {
  const current = sections.filter(s => s.getBoundingClientRect().top <= innerHeight * 0.32).pop();
  const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const id = bottom ? 'citation' : current?.id;
  rail.classList.toggle('visible', Boolean(id));
  $$('#rail a, #nav a').forEach(a => {
    if (a.hash === '#' + id) a.setAttribute('aria-current','location');
    else a.removeAttribute('aria-current');
  });
}
trackSection();
addEventListener('resize',trackSection);
let tracking = false;
addEventListener('scroll', () => {
  if (!tracking) requestAnimationFrame(() => { trackSection(); tracking = false; });
  tracking = true;
},{passive:true});

// Canvas coordinates are always CSS pixels.
function context(canvas) {
  const dpr = Math.min(2, devicePixelRatio);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
    canvas.width = Math.round(w*dpr);
    canvas.height = Math.round(h*dpr);
  }
  const c = canvas.getContext('2d');
  c.setTransform(dpr,0,0,dpr,0,0);
  c.clearRect(0,0,w,h);
  return {c,w,h};
}

function hero() {
  const root = $('#hero'), field = $('#gel'), button = $('#motion');
  const videos = $$('.wall video');
  let paused = reduced.matches, visible = false, frame = 0;
  let x = -300, y = -300, strength = 0, target = 0;
  function draw() {
    frame = 0;
    if (!visible || document.hidden) return;
    const {c,w,h} = context(field);
    strength += (target-strength)*.18;
    if (strength < .005) return;
    c.fillStyle='#eef5ff';
    // Only update the part of the marker grid under the pointer.
    const start=v=>Math.max(0,Math.floor((v-160)/14))*14+7;
    for (let j=start(y); j<Math.min(h,y+160); j+=14) {
      for (let i=start(x); i<Math.min(w,x+160); i+=14) {
        const dx=i-x, dy=j-y, r=Math.hypot(dx,dy)/160;
        if (r>=1) continue;
        const slope = (1-r*r)**2 * strength;
        const shift = slope*.2;
        c.globalAlpha=slope*.34;
        c.beginPath();
        c.arc(i+dx*shift,j+dy*shift,.75+slope*.65,0,Math.PI*2);
        c.fill();
      }
    }
    if (Math.abs(target-strength)>.002) queue();
  }
  function queue() { if (!frame && visible) frame=requestAnimationFrame(draw); }
  root.onpointermove = e => {
    if (reduced.matches || paused || e.pointerType === 'touch') return;
    const bounds=root.getBoundingClientRect();
    x=e.clientX-bounds.left; y=e.clientY-bounds.top;
    target=1; queue();
  };
  root.onpointerleave = () => {target=0; queue();};
  function sync() {
    const active = visible && !paused && !document.hidden;
    for (const v of videos) {
      v.autoplay=active;
      if (active) v.play().catch(()=>{});
      else v.pause();
    }
    if (!active) {target=strength=0; cancelAnimationFrame(frame); frame=0;}
    button.setAttribute('aria-label',paused?'Play background videos':'Pause background videos');
    button.innerHTML=icon(paused?'play':'pause');
    if (!active) context(field);
    else queue();
  }
  button.onclick = () => {paused=!paused; sync();};
  reduced.addEventListener('change', () => {paused=reduced.matches; sync();});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting; sync();}).observe(root);
  document.addEventListener('visibilitychange',sync);
  new ResizeObserver(queue).observe(root);
  if (paused) sync();
}
hero();

// Keep the four background feeds independent of foreground playback.
document.addEventListener('play', e => {
  if (!e.target.matches('.player video') || e.target.paused) return;
  $$('.player video').forEach(v => { if (v!==e.target && !v.paused) v.pause(); });
},true);

function timecode(seconds) {
  return [Math.floor(seconds/60),Math.floor(seconds%60)].map(n=>String(n).padStart(2,'0')).join(':');
}

function setupPlayer(player) {
  const video=player.querySelector('video'), cover=player.querySelector('#cover');
  const label=cover?'summary film':video.getAttribute('aria-label');
  player.insertAdjacentHTML('beforeend',`<div class="player-bar">
    <button aria-controls="${video.id}"></button>
    <input type="range" min="0" max="100" step="0.01" value="0" aria-label="Seek ${label}" aria-controls="${video.id}">
    <span></span><button aria-controls="${video.id}"></button>
  </div>`);
  const [toggle,seek,time,fullscreen]=player.lastElementChild.children;
  let dragging = false;
  let pending = null;
  const duration=()=>video.readyState>=1 && Number.isFinite(video.duration) ? video.duration : 0;
  function paint(fraction) {
    const total=duration();
    seek.style.setProperty('--fill', (100*fraction)+'%');
    time.textContent=total ? timecode(fraction*total)+' / '+timecode(total) :
      (fraction ? Math.round(fraction*100)+'%' : '00:00')+' / --:--';
    seek.setAttribute('aria-valuetext',time.textContent);
  }
  function updateProgress() {
    if (dragging || pending!==null) return;
    const total=duration();
    seek.max=total || 100;
    seek.value=total ? video.currentTime : 0;
    paint(total ? clamp(video.currentTime/total) : 0);
  }
  function updateToggle() {
    toggle.innerHTML=icon(video.paused?'play':'pause');
    toggle.title=video.paused?'Play':'Pause';
    toggle.setAttribute('aria-label',toggle.title+' '+label);
  }
  function reveal() {
    if (cover?.contains(document.activeElement)) toggle.focus({preventScroll:true});
    cover?.classList.add('playing');
  }
  function play() {
    reveal();
    if (video.ended) video.currentTime=0;
    video.play().catch(updateToggle);
  }
  video.onclick=toggle.onclick=()=>video.paused?play():video.pause();
  if (cover) cover.onclick=play;
  // Keep the native range in control of the thumb. Until metadata arrives,
  // its 0–100 scale represents a percentage. Only the latest target matters.
  function applyPending() {
    if (pending===null || !duration()) return;
    const target=pending*duration();
    // WebKit can reset an early seek to zero when it presents the first
    // decoded frame after a source change. Reconcile once that frame exists.
    if (video.readyState>=2) pending=null;
    if (video.readyState<2 || Math.abs(video.currentTime-target)>.0001) video.currentTime=target;
    updateProgress();
  }
  function requestMedia(media) {
    if (media.readyState<2 && media.preload!=='auto') {
      media.preload='auto';
      if (!media.readyState && media.networkState!==HTMLMediaElement.NETWORK_LOADING) media.load();
    }
  }
  function scrub() {
    reveal();
    pending=clamp(seek.valueAsNumber/Number(seek.max));
    paint(pending);
    requestMedia(video);
    applyPending();
  }
  const releaseEvents=['pointerup','pointercancel','touchend','touchcancel'];
  function beginDrag() {
    dragging=true;
    for (const event of releaseEvents) window.addEventListener(event,finishDrag,true);
  }
  function endDrag() {
    dragging=false;
    for (const event of releaseEvents) window.removeEventListener(event,finishDrag,true);
  }
  function finishDrag() {
    if (!dragging) return;
    endDrag();
    scrub();
  }
  seek.oninput=scrub;
  seek.onchange=()=>{endDrag(); scrub();};
  seek.addEventListener('pointerdown',beginDrag);
  seek.addEventListener('touchstart',beginDrag,{passive:true});
  seek.addEventListener('blur',finishDrag);
  for (const event of ['loadedmetadata','loadeddata','canplay','seeked']) video.addEventListener(event,applyPending);
  video.addEventListener('play',reveal);
  for (const event of ['play','pause','ended','emptied']) video.addEventListener(event,updateToggle);
  for (const event of ['timeupdate','durationchange','loadedmetadata','emptied','seeked']) video.addEventListener(event,updateProgress);
  updateToggle();
  updateProgress();

  // Keep the bar outside the picture even in fullscreen where supported.
  function updateFullscreen() {
    const active=document.fullscreenElement===player;
    fullscreen.title=active?'Exit fullscreen':'Fullscreen';
    fullscreen.setAttribute('aria-label',fullscreen.title+' · '+label);
    fullscreen.innerHTML=icon(active?'shrink':'expand');
  }
  fullscreen.onclick=async()=>{
    if (document.fullscreenElement===player) await document.exitFullscreen();
    else if (player.requestFullscreen && document.fullscreenEnabled) {
      try { await player.requestFullscreen(); }
      catch { video.webkitEnterFullscreen?.(); }
    } else video.webkitEnterFullscreen?.();
  };
  document.addEventListener('fullscreenchange',updateFullscreen);
  updateFullscreen();
  function reset() {
    video.pause();
    endDrag();
    pending=null;
  }
  return {play,reset};
}
const taskPlayer=setupPlayer($('#task-player'));

// Paper figures open in a shared viewer.
// Some local WebKit hosts serve SVG as generic binary. Retry those files once
// with an explicit image type and reuse at most one blob per paper figure.
const svgFallbacks = new Map();
document.addEventListener('error', event => {
  const img = event.target;
  if (!(img instanceof HTMLImageElement) || !img.src.endsWith('.svg')) return;
  const source = img.src;
  if (!svgFallbacks.has(source)) {
    svgFallbacks.set(source, new Promise(resolve => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', source);
      xhr.overrideMimeType('image/svg+xml');
      xhr.onerror = () => resolve(null);
      xhr.onload = () => {
        const text = xhr.responseText;
        resolve(text.startsWith('<svg') ? URL.createObjectURL(new Blob([text], {type:'image/svg+xml'})) : null);
      };
      xhr.send();
    }));
  }
  svgFallbacks.get(source).then(url => {
    if (url && img.src === source) img.src = url;
  });
}, true);

function figure(name,title) {
  return `<button class="figure" aria-label="Enlarge ${title}" aria-haspopup="dialog">
    <img src="assets/figures/${name}" alt="${title}">${icon('expand')}</button>`;
}
const dialog=$('#lightbox'), viewer=$('#viewer'), full=$('#viewer img');
document.addEventListener('click',e=>{
  const img=e.target.closest('.figure')?.querySelector('img');
  if (!img) return;
  $('#caption').textContent=full.alt=img.alt;
  full.src=img.src;
  dialog.showModal();
  tabs('#zoom',['Fit','100%','150%'],i=>{
    viewer.classList.toggle('fit',!i);
    full.style.width=i ? (i===1?'100%':'150%') : '';
    full.style.minWidth = i ? img.naturalWidth*(i===1?1:1.5)+'px' : '';
    viewer.scrollTo(0,0);
  });
});
$('#close').onclick=()=>dialog.close();
dialog.onclick=e=>{
  if (e.target!==dialog) return;
  const r=dialog.getBoundingClientRect();
  if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
};

// Normalized illustration, not a reconstruction of policy outputs.
// Quintic spline segments have zero first and second derivatives at both ends.
function chunkMotion(delta, decisions) {
  const smooth = t => {
    const u=clamp(t);
    return u*u*u*(10+u*(-15+6*u));
  };
  const first=decisions.findIndex(d=>d.op!=='KEEP');
  const intervention=decisions[first];
  const start=first<0 ? 1 : first/decisions.length;
  const replan=intervention?.op==='REPLAN';
  const gain=intervention?.gain ?? 0;
  return f=>{
    const target=.61-.38*smooth(f/.6)+.17*smooth((f-.55)/.45);
    // Contact affects tracking, not the smooth nominal commands. Show the
    // same initial drift on both paths before any corrective action.
    const drift=delta*(.28*smooth(f/.44)+.16*smooth(f));
    // The counterfactual open-loop path depends only on the disturbance.
    const mismatch=smooth((f-.3)/.13)*delta*delta*smooth((delta-.33)/.2);
    const jitter=mismatch*(.038*Math.sin(111*f)+.021*Math.sin(193*f+.8));
    const open=target+drift+jitter;
    // One continuous response across consecutive CORRECT decisions. The
    // damped error envelope (critical damping on a squared clock) joins
    // KEEP with zero first and second derivatives. No per-block resets.
    const u=Math.max(0,f-start)/(.65-.2*gain);
    const z=4*u*u;
    const retained=replan ? 1-smooth((f-start)/.32) : (1+z)*Math.exp(-z);
    const executed=target+drift*retained;
    return {target,open,executed};
  };
}

function sandbox() {
  const scenarios = [
    {name:'Red Dragon',vision:18,slip:62,touch:.94,image:'tactile-mahjong.png',label:'L1 · Red Dragon'},
    {name:'Potato chip',vision:79,slip:10,touch:.75,image:'tactile-chip.png',label:'R2 · Potato chip'},
    {name:'Bottle cap',vision:64,slip:80,touch:.88,image:'tactile-cap.png',label:'R1 · Bottle cap'},
    {name:'Cylinder',vision:35,slip:98,touch:.37,image:'tactile-cylinder.png',label:'R1 · Cylinder'}
  ];
  const vision=$('#vision'), slip=$('#slip'), run=$('#run'), sample=$('#contact-sample');
  const colors={KEEP:'#b4bdce',CORRECT:'#a78bfa',REPLAN:'#38bdf8'};
  let scene, decisions, motion, samples, playing=!reduced.matches;
  let visible=false, elapsed=0, last=0, frame=0;
  function update() {
    const rv=vision.valueAsNumber/100, delta=slip.valueAsNumber/100;
    const preset=scenarios[scene];
    const rt=clamp(preset.touch+(delta-preset.slip/100)*.23,.06,.99);
    const error=clamp(.04+.22*delta+Math.max(0,delta-.82)*4.3+.08*(1-rv));
    for (const [slider,v] of [[vision,rv],[slip,delta]]) {
      slider.previousElementSibling.value=v.toFixed(2);
      slider.style.setProperty('--fill', v*100+'%');
    }
    // Supplement E.1 with gamma=0. Only the display normalizes the weights.
    const [wv,wt]=[rv,rt].map(r=>clamp(2*(r+1e-6)/(1+2e-6),.1,2));
    $('#share').style.width=100*wv/(wv+wt)+'%';
    $('#weight-text').innerHTML=`<span>wᵥ ${wv.toFixed(2)}</span><span>wₜ ${wt.toFixed(2)}</span>`;
    const replan=error>.64, correct=delta>.24+.09*rv;
    const strength=clamp(1.5625*delta+.16*(preset.vision/100-rv),0,1.5);
    decisions=Array.from({length:10},(_,i)=>{
      let op='KEEP';
      if (replan && i===3) op='REPLAN';
      if (!replan && correct && i>=1 && i<=7) op='CORRECT';
      return {op,gain:op==='CORRECT' ? strength : 0};
    });
    motion=chunkMotion(delta,decisions);
    samples=Array.from({length:501},(_,i)=>motion(i/500));
    render();
  }

  function render() {
    const t=elapsed/10000, k=Math.min(9,Math.floor(t*10));
    const {op,gain}=decisions[k];
    $('#op').textContent=op; $('#op').style.color=colors[op];
    $('#step').textContent=`Step ${String(Math.floor(t*50)+1).padStart(2,'0')} / 50`;
    $('#gain').textContent='αₜ '+gain.toFixed(2)+' / 1.5';
    $('.energy div').style.width=gain/1.5*100+'%';
    const {c,w,h}=context($('#trajectory'));
    const X=f=>12+(w-24)*f;
    const Y=value=>6+(h-55)*value;
    c.fillStyle=c.strokeStyle='#ffffff0b'; c.lineWidth=1;
    for(let i=0;i<=10;i++){
      const x=X(i/10);
      c.beginPath();c.moveTo(x,0);c.lineTo(x,h-43);c.stroke();
    }
    for(let i=1;i<=4;i++) c.fillRect(0,i*(h-43)/5,w,1);
    c.lineCap=c.lineJoin='round';
    const paths=[
      ['target','#acbacc88',1.5,[3,5]],
      ['open','#38bdf8',2,[6,5]],
      ['executed',colors.CORRECT,2.5,[]]
    ];
    for(const [key,color,width,dash] of paths){
      c.beginPath();c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);
      samples.forEach((point,i)=>c.lineTo(X(i/(samples.length-1)),Y(point[key])));
      c.stroke();
    }
    c.setLineDash([]); c.lineWidth=1;
    c.textAlign='center'; c.font='11px monospace';
    decisions.forEach(({op},i)=>{
      const x=X((i+.5)/10);
      c.fillStyle=colors[op];c.strokeStyle=colors[op];
      c.beginPath();c.arc(x,h-29,10,0,Math.PI*2);
      if(i===k) {c.fill(); c.fillStyle='#070911';} else c.stroke();
      c.fillText(op[0],x,h-25);
      c.fillStyle='#9babc5';c.fillText((i+1)*5,x,h-3);
    });
    c.fillStyle='#ffffff70';c.fillRect(X(t),0,1,h-42);
    c.beginPath();c.arc(X(t),Y(motion(t).executed),4,0,Math.PI*2);c.fillStyle='white';c.fill();
  }
  function tick(now) {
    if (last && now-last<32) {frame=requestAnimationFrame(tick);return;}
    if(last) elapsed=(elapsed+now-last)%10000;
    last=now; render();
    frame=requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);last=0;
    run.innerHTML=playing?icon('pause')+' Pause':icon('play')+' Play';
    render();
    if (visible && playing && !document.hidden) frame=requestAnimationFrame(tick);
  }
  tabs('#presets',scenarios.map(s=>s.name),i=>{
    scene=i;
    const preset=scenarios[i];
    vision.value=preset.vision;
    slip.value=preset.slip;
    sample.src='assets/figures/'+preset.image;
    sample.alt=preset.label+' · Xense GS-PS peak contact difference from Fig. 4';
    $('#sample-label').textContent=preset.label;
    elapsed=i===3?3200:1200;
    update();
  });
  vision.oninput=slip.oninput=update;
  run.onclick=()=>{playing=!playing;sync();};
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',()=>{playing=!reduced.matches;sync();});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();}).observe($('.console'));
  new ResizeObserver(render).observe($('#trajectory'));
}
sandbox();

// Shared data drives both the compact charts and full paper tables.
function table(headers, rows, ranks=false) {
  const rowCells=rows.map(row=> {
    const cells=row.slice(1).map((value,i)=>{
      if (typeof value!=='number') return `<td>${value}</td>`;
      const rank=1+rows.filter(r=>typeof r[i+1]==='number' && r[i+1]>value).length;
      return `<td class="${rank===1?'best':''}">${value.toFixed(1)}${ranks?` <small>#${rank}</small>`:''}</td>`;
    });
    return `<tr class="${row[0]==='ReTac'?'ours':''}"><th scope="row">${row[0]}</th>${cells.join('')}</tr>`;
  });
  return `<div class="table-frame"><div class="table-wrap" tabindex="0"><table><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rowCells.join('')}</tbody></table></div></div>`;
}
function updateTableHint(wrap) {
  const more=wrap.scrollWidth-wrap.clientWidth-wrap.scrollLeft>1;
  wrap.parentElement.classList.toggle('more',more);
}
function checkTables() {
  $$('details[open] .table-wrap').forEach(updateTableHint);
}
document.addEventListener('toggle',e=>{
  if (e.target.matches('details.data[open]')) checkTables();
},true);
document.addEventListener('scroll',e=>{
  if (e.target.classList?.contains('table-wrap')) updateTableHint(e.target);
},true);
addEventListener('resize',checkTables);

function fold(title, body) {
  return `<details class="data"><summary>${title}</summary>${body}</details>`;
}
function bars(data, trials=0) {
  return data.map(([name,value])=>`<div class="bar ${name==='ReTac'?'ours':''}">
    <span>${name}</span><div><i style="width:${value}%"></i></div><b>${pct(value)}</b>
    ${trials?`<small>${Math.round(value*trials/100)}/${trials}</small>`:''}</div>`).join('');
}
const methods=['ReTac','TSB','π₀.₅','XR-1','Fast-WAM'];
const tasks=[
  ['Find Red Dragon','mahjong',[85,60,50,35,25],'L1'],
  ['Potato chip','chip',[50,35,30,15,20],'R2'],
  ['Bottle cap','cap',[55,40,30,10,15],'R1'],
  ['Cylinder','cylinder',[90,80,65,70,60],'R1'],
  ['Bag medication','bag',[60,50,50,35,30]]
];
const realRows=methods.map((m,i)=>{
  const scores=tasks.map(t=>t[2][i]);
  return [m,...scores,scores.reduce((a,b)=>a+b)/scores.length];
});
$('#real-table').innerHTML=fold('Real-world success rates · 20 trials per task (%)',
  table(['Policy',...tasks.map(t=>t[0]),'Mean'],realRows));

const taskVideo=$('#task-video'), peak=$('#task-peak');
const rates=[.5,1,1.5,2];
tabs('#speeds',rates.map(n=>n+'×'),i=>{
  taskVideo.defaultPlaybackRate=taskVideo.playbackRate=rates[i];
},1);
const demos=tasks.filter(([,id])=>id!=='bag');
tabs('#tasks',demos.map(([name,id])=>id==='mahjong'?'Red Dragon':name),(i,start)=>{
  const [name,id,scores,finger]=demos[i];
  taskPlayer.reset();
  taskVideo.setAttribute('aria-label',name+' · Real robot');
  taskVideo.poster=posterPath('real-'+id);
  taskVideo.src=videoPath('real-'+id);
  taskVideo.load();
  peak.src='assets/figures/tactile-'+id+'.png';
  peak.alt=name+' · '+finger+' peak tactile difference';
  $('#peak-label').textContent='Xense GS-PS · '+finger+' · Fig. 4';
  $('#task-bars').innerHTML=bars(methods.map((method,j)=>[method,scores[j]]),20);
  if (start) taskPlayer.play();
});

tabs('#fig-tabs',['Fig. 2 · Architecture','Fig. 1 · Overview'],i=>{
  $('#architecture').innerHTML=i
    ? figure('retac-policy-overview-html.svg','Fig. 1 · Selective intervention')
    : figure('retac-square-revised-html.svg','Fig. 2 · ReTac architecture');
});

const six=['Insert Hole','Insert Tube','Lift Bottle','Lift Can','Pull Out Key','Put Bottle in Shelf','Mean'];
const uni=[
  ['ReTac',100,90,100,82,95,60,87.8],
  ['TSB',98,75,95,68,95,50,80.2],
  ['SimpleTouch',98,78,94,83,59,52,77.3],
  ['FTP-1†',64,79,97,65,48,47,66.7],
  ['π₀.₅ + LingBot-Touch Tiny',60,45,95,73,48,65,64.3],
  ['π₀.₅',27,37,91,80,42,36,52.2],
  ['ManiFeel†',32.5,45,55,10,95,40,46.3],
  ['RDP†',23,75,84,12,18,41,42.2],
  ['ViTaR†','—',69,88,44,55,35,'—'],
  ['VT-MUSE†',68,'—',84,'—',38,'—','—']
];
const openViTac=[
  ['ReTac',92.5,70,30,64.2],['OpenVTLA†',91,69,27,62.3],['SimpleTouch',85,77.5,17.5,60],
  ['TSB + RD',90,60,17.5,55.8],['TSB',85,57.5,15,52.5],['π₀.₅†',87,39,14,46.7]
];
const arm=[
  ['ReTac',98,83,48,44,73,50,66],['Fuse',93,75,30,38,63,33,55.3],
  ['TSB',98,70,10,35,50,43,51],['SimpleTouch',98,80,23,15,20,43,46.5]
];
const hand=[
  ['ReTac',85,80,98,83,50,70,77.7],['TSB',93,80,70,75,53,70,73.5],
  ['Fuse',80,78,93,75,23,63,68.7],['SimpleTouch',93,80,85,63,23,38,63.7]
];
const astra=[
  ['Astra (V+T)',10,9,10,9,10,9,57,95],
  ['ReTac',10,8,7,6,10,10,51,85],
  ['Astra (V)',10,3,8,9,6,10,46,76.7]
];
const latency=[
  ['Astra (V+T)','API request','21.1','14.0','44.0','96.6'],
  ['Astra (V)','API request','22.8','15.4','46.3','110.7'],
  ['ReTac','Planning','0.120','0.118','0.133','0.164'],
  ['ReTac','Tactile correction','0.00832','0.00770','0.0113','0.0152']
];
const interval=[
  ['TSB + RD','1',90,78,100,78,93,45,80.7],['TSB + RD','2',90,80,95,78,100,50,82.2],
  ['TSB + RD','3',93,86,90,78,93,55,82.5],['TSB + RD','4',98,70,100,83,90,50,81.8],
  ['TSB + RD','5',99,90,100,80,85,56,85],['ReTac','5',100,90,100,82,95,60,87.8]
];
const gains=[
  ['TSB + RD','0.5',95,83,100,73,95,65,85.2],['TSB + RD','0.75',95,78,100,78,88,48,81.2],
  ['TSB + RD','1.0',99,90,100,80,85,56,85],['TSB + RD','1.25',98,80,95,83,95,58,84.8],
  ['TSB + RD','1.5',90,83,90,78,90,48,79.8],['ReTac','Adaptive',100,90,100,82,95,60,87.8]
];

function score(label,rows,detail) {
  const mean=rows.find(r=>r[0]==='ReTac').at(-1);
  return `<div class="score"><div><small>${label}</small><strong>${pct(mean)}</strong>
    <span>${detail}</span></div><div>${bars(rows.map(r=>[r[0],r.at(-1)]))}</div></div>`;
}
const panel=$('#benchmark');
tabs('#bench-tabs',['UniVTAC','OpenViTac','Zero-shot','vs. GPT-6 Astra','Ablations'],i=>{
  if (i<2) {
    const rows=i?openViTac:uni;
    panel.innerHTML=score('ReTac · Mean success',rows.filter(r=>r.at(-1)!=='—'),
      i?'3 tasks · +11.7 pp vs. TSB':'6 tasks · +7.6 pp vs. TSB')+
      fold(i?'Table 4 · OpenViTac (%)':'Table 1 · UniVTAC (%) and rank',
        table(['Method',...(i?['Gear Assembly','Grasp Chip','Insert USB','Mean']:six)],rows,!i)+
        '<p class="note">† Previously reported results.'+(i?'':' Ties share rank. — indicates an unreported value.')+'</p>');
  } else if (i===2) {
    panel.innerHTML=`<div class="transfer">${score('Franka → UR5e',arm,'Arm transfer')}${score('Panda → Allegro',hand,'Gripper transfer')}</div>`+
      fold('Table 2 · Zero-shot transfer (%)','<h4>Franka → UR5e</h4>'+table(['Method',...six],arm)+
        '<h4>Panda → Allegro</h4>'+table(['Method',...six],hand));
  } else if (i===3) {
    panel.innerHTML=`<div class="matched">${bars(astra.map(row=>[row[0],row.at(-1)]),60)}</div>
      <div class="latency">
        <div><strong>8.32 ms</strong>Tactile Correction</div>
        <div><strong>120.35 ms</strong>Local Planning</div>
        <div><strong>21.13 s</strong>Astra API</div>
      </div>`+fold('Table 3 · Matched trials and latency',
        table(['Method','Lift Bottle','Pull Out Key','Lift Can','Put Bottle in Shelf','Insert Hole','Insert Tube','Total','SR (%)'],astra)+
        '<h4>Latency per call or request (s)</h4>'+table(['Method','Operation','Mean','P50','P90','P99'],latency));
  } else {
    const groups=[
      ['Components',[['ReTac',87.8],['TSB + RD',85],['TSB + AVE',81.5],['TSB',80.2]]],
      ['Correction heads',[['RD',85.8],['ResiP',80],['CR-DAgger',77.5],['Policy Decorator',76.7]]],
      ['Gating systems',[['AVE',87.5],['ReMoE',80],['Gated Attn',75.8],['sLSTM',75.8]]]
    ];
    panel.innerHTML=`<div class="ablation">
      <div><div id="diagnostics" class="tabs" role="group" aria-label="Sensitivity"></div><div id="diagnostic"></div></div>
      <div>${groups.map(([name,data])=>`<article><h4>${name}</h4>${bars(data)}</article>`).join('')}</div>
      </div><div id="sensitivity"></div>`;
    const titles=['Fig. 3a · Interval','Fig. 3b · Gain'];
    tabs('#diagnostics',titles,j=>{
      $('#diagnostic').innerHTML=figure(j?'injection-gain-html.svg':'correction-interval-html.svg',titles[j]);
      $('#sensitivity').innerHTML=fold(j?'Table 5 · Injection gain at Δk = 5 (%)':'Table 7 · Correction interval at α = 1.0 (%)',
        table(['Setting',j?'α':'Δk',...six],j?gains:interval));
    });
  }
});

function gallery(grid,clips,preload='none') {
  const root=$(grid);
  root.innerHTML=clips.map(([id,title,tag])=>`<figure>
    <div class="player"><video id="clip-${id}" muted playsinline preload="${preload}" src="${videoPath(id)}"
      poster="${posterPath(id)}" aria-label="${title}"></video></div>
    <figcaption>${title}${tag?`<small>${tag}</small>`:''}</figcaption></figure>`).join('');
  root.querySelectorAll('.player').forEach(setupPlayer);
}
const rollouts=[
  ['sim-insert-hole','Insert Hole · 100%','UniVTAC · ReTac · Seed 1000039'],
  ['sim-insert-tube','Insert Tube · 90%','UniVTAC · ReTac · Seed 1000046'],
  ['sim-lift-bottle','Lift Bottle · 100%','UniVTAC · ReTac · Seed 1000025'],
  ['sim-chip-fail','Potato chip · Failed grasp','OpenViTac · SimpleTouch baseline'],
  ['sim-ur5e','Franka → UR5e · 66.0%','Transfer · Six-task mean · Arm'],
  ['sim-allegro','Panda → Allegro · 77.7%','Transfer · Six-task mean · Expert replay']
];
gallery('#rollouts',rollouts);
const categories=['All','UniVTAC','OpenViTac','Transfer'];
tabs('#rollout-filters',categories,i=>{
  $$('#rollouts figure').forEach((card,j)=>{
    card.hidden=i!==0 && !rollouts[j][2].startsWith(categories[i]);
    if (card.hidden) card.querySelector('video').pause();
  });
});
gallery('#sim-gallery',[
  ['r2s-mahjong-compare','Find Red Dragon · Real vs. Real2Sim'],
  ['r2s-chip-compare','Grasp a Potato Chip · Real vs. Real2Sim'],
  ['r2s-blender-cap','Twist a Bottle Cap · Real vs. Blender Real2Sim'],
  ['r2s-box-blender','Unlock Treasure Box · Real vs. Blender Real2Sim']
],'metadata');

const tilt=$('#tilt');
tilt.onpointermove=e=>{
  if (reduced.matches || e.pointerType==='touch') return;
  const rect=tilt.getBoundingClientRect();
  const x=(e.clientX-rect.left)/rect.width, y=(e.clientY-rect.top)/rect.height;
  tilt.style.transform=`perspective(800px) rotateY(${(x-.5)*16}deg) rotateX(${(.5-y)*16}deg)`;
  tilt.style.setProperty('--gloss',x*100+'% '+y*100+'%');
};
tilt.onpointerleave=()=>tilt.style.transform='';
let resetCopy;
$('#copy').onclick=async e=>{
  const button=e.currentTarget, bib=$('#bib');
  let copied=false;
  try {await navigator.clipboard.writeText(bib.textContent);copied=true;}
  catch {
    const selection=getSelection();
    selection.selectAllChildren(bib);
    copied=document.execCommand('copy');
    if (copied) selection.removeAllRanges();
  }
  button.textContent=copied?'Copied ✓':'Selected · Ctrl/Cmd + C';
  clearTimeout(resetCopy);
  resetCopy=setTimeout(()=>button.textContent='Copy BibTeX',2500);
};
