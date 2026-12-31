// Isolated turntable for maker/index.html?faceReview. One WebGL context,
// drawn on demand. Both panels are rendered by the same Maker camera.
export function review({viewer: v, renderer, camera, canvas, faceDefs, skins, moods, centre, draw, textures}) {
  const faces = ['male','female'].flatMap(body => faceDefs(body).map(f => ({...f,body})));
  const pairs = [
    [3,1,3], [2,2,1], [5,3,2], [2,1,2], [4,1,1], [3,5,4], [6,0,0], [2,1,3], [4,0,2],
    [2,1,1], [2,2,3], [5,0,2], [3,0,0], [2,3,2], [6,0,0], [3,5,3], [4,1,3], [4,0,2],
  ];
  let current = Math.max(0, faces.findIndex(f => f.id === v.state.face[v.state.body]));
  let yaw = .26, tilt = .025, zoom = 1, hair = true, mode = 'both', busy = false, frame;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#13171b;color:#efebe3;color-scheme:dark';
  const ui = host.attachShadow({mode:'open'});
  document.body.append(host);
  const $ = q => ui.querySelector(q);
  const arrow = '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m15 5-7 7 7 7"/></svg>';
  ui.innerHTML = `
<style>
 *{box-sizing:border-box}
 main{height:100%;display:flex;flex-direction:column;align-items:stretch;font:14px/1.3 system-ui,sans-serif;color:#efece5;--gold:#eed2a0;--rule:rgba(232,216,185,.18)}
 header,footer,nav,.strip,.cluster,.modes,.tints,.title{display:flex;align-items:center;justify-content:center;gap:10px}
 header,footer{background:#16191de8;padding:17px clamp(16px,3vw,52px);position:relative;z-index:2}
 header{display:grid;grid-template-columns:1fr auto 1fr;border-bottom:1px solid var(--rule);padding-top:max(16px,env(safe-area-inset-top))}
 .title{justify-self:start;font:normal clamp(22px,2.1vw,34px) Georgia,serif;white-space:nowrap;gap:13px}
 .glyph{width:32px;color:var(--gold)}
 select,button{appearance:none;background:transparent;border:1px solid var(--rule);border-radius:8px;color:inherit;cursor:pointer;font:inherit;min-height:40px;padding:0 14px;display:grid;place-items:center;touch-action:manipulation}
 button:hover,select:hover{background:#ffffff0b;border-color:#ebdbba80}
 button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
 button[aria-pressed=true]{background:#f2d8a81a;color:var(--gold);border-color:#efd3a55c}
 option,optgroup{color:#f1eae0;background:#191b21}
 .step{width:42px;padding:0;border-radius:50%}
 #next svg{transform:rotate(180deg)}
 .pick{position:relative;display:block}
 .pick:after{content:'';position:absolute;top:calc(50% - 4px);right:14px;width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg);pointer-events:none;color:var(--gold)}
 select{padding:0 33px 0 13px;line-height:40px}
 #preset{width:220px;text-align:center;text-align-last:center;font:20px/40px Georgia,serif;border:0;color:var(--gold)}
 .modes{justify-self:end;border:1px solid var(--rule);border-radius:10px;padding:3px;gap:2px}
 .modes button{border:none;min-height:34px;font-size:13px;color:#b4b8bc}
 .modes button[aria-pressed=true]{background:#e9ce9d;color:#241e16;font-weight:600}
 #stage{position:relative;flex:1;min-height:0;display:flex;overflow:hidden;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}
 #stage:active{cursor:grabbing}
 .pane{flex:1;position:relative;min-width:0;overflow:hidden;background:radial-gradient(ellipse 72% 85% at 50% 40%,#525e69 0%,#303942 57%,#192028 100%)}
 .old:not([hidden])+.new:after{content:'';position:absolute;inset:0 auto 0 0;width:1px;background:var(--rule);pointer-events:none}
 canvas{position:absolute;width:100%;height:100%;inset:0;pointer-events:none}
 .badge,#count{font-size:11px;letter-spacing:.165em;text-transform:uppercase;font-weight:600;font-variant-numeric:tabular-nums}
 .badge{position:absolute;top:22px;left:26px;z-index:1;color:#d0d4d6;display:flex;align-items:center;gap:10px;text-shadow:0 1px 5px #16191d}
 .new .badge{color:var(--gold)}
 .badge:before{content:'';width:6px;height:6px;border:1px solid currentColor;transform:rotate(45deg)}
 .new .badge:before{background:currentColor}
 #count{display:block;color:#b8b7b1;letter-spacing:.1em;text-align:center;font-size:10px;margin:0 0 3px}
 .strip{position:absolute;bottom:17px;left:50%;transform:translateX(-50%);background:#16191de8;border:1px solid var(--rule);border-radius:24px;padding:3px 5px;box-shadow:0 4px 16px #0002;cursor:default;gap:1px}
 .strip button{border:0;min-height:33px;border-radius:24px;font-size:13px;padding:0 16px}
 .strip button[aria-pressed=true]{background:#514633}
 footer{gap:clamp(1rem,3vw,3.5rem);padding-bottom:max(17px,env(safe-area-inset-bottom));border-top:1px solid var(--rule)}
 .small{color:#bebfbe;font-size:13px}
 #mood{width:118px}
 .tints{gap:9px}
 .tints button{min-height:26px;width:26px;padding:0;border:1px solid #ffffff20;border-radius:50%}
 .tints button[aria-pressed=true]{outline:1.5px solid var(--gold);outline-offset:3px}
 #hair span{display:flex;align-items:center;gap:9px}
 #hair span:before{display:block;content:'';border:1px solid #d3c7b1;width:11px;height:11px;border-radius:3px}
 #hair[aria-pressed=true] span:before{background:var(--gold);box-shadow:inset 0 0 0 2px #302922}
 input{accent-color:var(--gold);width:100px}
 #wait{position:absolute;bottom:74px;left:50%;transform:translateX(-50%);padding:9px 18px;border-radius:8px;background:#131619de;color:var(--gold);font-size:13px}
 [hidden]{display:none!important}
 @media(max-width:940px){
   .glyph{width:24px}.title{gap:8px;font-size:21px}header{padding:9px 14px}.modes button{padding:0 10px}
   #preset{width:180px;font-size:17px}.small{display:none}footer{gap:20px}nav{gap:3px}
 }
 @media(max-width:750px){
   header{grid-template-columns:auto 1fr;row-gap:9px;padding: max(10px,env(safe-area-inset-top)) 13px 9px}
   .title{font-size:19px}.glyph{width:20px}nav{grid-row:2;grid-column:span 2;justify-content:space-between;width:min(100%,400px);justify-self:center}
   .modes button{padding:0 11px;font-size:13px}
   [data-mode=both],.badge{display:none}
   #preset{width:205px;font-size:20px;line-height:30px;min-height:30px}
   #count{font-size:10px}footer{padding:12px 10px max(14px,env(safe-area-inset-bottom));flex-wrap:wrap;column-gap:12px;row-gap:14px}
   .tints{order:-1;flex-basis:100%;gap:clamp(10px,4.5vw,22px)}
   .tints button{min-height:25px;width:25px}
   .strip{bottom:12px}.strip button{padding:0 15px}
   input{width:clamp(62px,20vw,100px)}.zoom{gap:6px}
   #mood{width:99px} #hair{padding:0 10px}
 }
 @media(max-height:540px){header,footer{padding-top:4px;padding-bottom:5px}.tints,.title,#count,.strip{display:none} header{display:flex;justify-content:space-around}.badge{top:10px;left:11px;font-size:10px}}
</style>
<main>
 <header>
  <div class="title"><svg class="glyph" viewBox="0 0 36 44" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><path d="M18 1 34 22 18 43 2 22Z M18 8v28M7 15l22 14M7 29l22-14M11 11v22M25 11v22"/><path d="M18 15 23 22 18 29 13 22Z" fill="currentColor"/></svg>Human faces</div>
  <nav><button class="step" id="prev" aria-label="Previous face">${arrow}</button>
   <div><label class="pick"><select id="preset" aria-label="Face"></select></label><span id="count"></span></div>
   <button class="step" id="next" aria-label="Next face">${arrow}</button></nav>
  <div class="modes"><button data-mode="old">Original</button><button data-mode="new">Rework</button><button data-mode="both">Compare</button></div>
 </header>
 <div id="stage" aria-label="Drag to turn the model. Pinch or scroll to zoom.">
   <div class="pane old"><span class="badge">Original</span><canvas></canvas></div>
   <div class="pane new"><span class="badge">Rework</span></div>
   <div id="wait" role="status">Loading…</div>
   <div class="strip"><button data-yaw="0">Front</button><button data-yaw=".65">¾</button><button data-yaw="1.571">Side</button><button data-yaw="3.142">Back</button></div>
 </div>
 <footer>
  <div class="cluster"><span class="small">Expression</span><label class="pick"><select id="mood" aria-label="Expression"></select></label></div>
  <div class="tints" aria-label="Skin tone"></div>
  <button id="hair" aria-pressed="true"><span>Hair</span></button>
  <label class="cluster zoom"><span class="small">Zoom</span><input aria-label="Zoom" type="range" min="70" max="170" value="100"></label>
 </footer>
</main>`;
  const old = $('.old canvas'), stage = $('#stage'), preset = $('#preset'), mood = $('#mood');
  const original = old.getContext('2d');
  document.querySelector('#app').style.visibility = 'hidden';
  $('.new').append(canvas);
  const narrow = matchMedia('(max-width:750px)');
  for (const body of ['male','female']) {
    const group = document.createElement('optgroup');
    group.label = body === 'male' ? 'Masculine' : 'Feminine';
    faces.forEach((f,i) => { if (f.body===body) group.append(new Option(f.title, i)); });
    preset.append(group);
  }
  for (const [id,name] of moods) mood.add(new Option(name,id));
  for (let i=1; i<=7; i++) {
    const swatch = document.createElement('button');
    swatch.style.background = skins[i][1]; swatch.title = skins[i][0]; swatch.setAttribute('aria-label',skins[i][0]);
    swatch.onclick = () => { v.state.skin = i; v.applyColours(); request(); };
    $('.tints').append(swatch);
  }
  function render() {
    frame = 0;
    if (busy) return;
    const pane = mode==='old' ? $('.old') : $('.new');
    const w = pane.clientWidth, h = pane.clientHeight;
    if (!w || !h) return;
    const ratio = renderer.getPixelRatio();
    if (canvas.width!==Math.floor(w*ratio) || canvas.height!==Math.floor(h*ratio)) renderer.setSize(w,h,false);
    camera.clearViewOffset(); camera.aspect = w/h; camera.updateProjectionMatrix();
    const target = centre();
    target.y -= .017;
    target.z += .040;
    const radius = (.73 * Math.max(1, .74*h/w))/zoom;
    window.__raceDbg.look(target.toArray(), [Math.sin(yaw),Math.tan(tilt),Math.cos(yaw)],radius);
    if (mode!=='new') {
      draw(false);
      if (old.width!==canvas.width || old.height!==canvas.height) { old.width = canvas.width; old.height = canvas.height; }
      original.clearRect(0,0,old.width,old.height);
      original.drawImage(canvas,0,0);
    }
    if (mode!=='old') draw(true);
    ui.querySelectorAll('[data-yaw]').forEach(b=>b.setAttribute('aria-pressed',Math.abs(yaw-Number(b.dataset.yaw))<.02));
    ui.querySelectorAll('.tints button').forEach((b,i)=>b.setAttribute('aria-pressed',v.state.skin===i+1));
  }
  function request() { if (!frame) frame = requestAnimationFrame(render); }
  function setMode(m) {
    mode = m==='both' && narrow.matches ? 'new' : m;
    $('.old').hidden = mode==='new'; $('.new').hidden = mode==='old';
    ui.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
    request();
  }
  async function choose(index) {
    if (busy) return;
    busy = true;
    $('#wait').hidden = false;
    $('#wait').textContent = 'Loading…';
    preset.disabled = true;
    current = (index+faces.length)%faces.length;
    const {body,id} = faces[current];
    const styles = ['side-swept','shaggy','tousled-curls','warrior-tail','side-swept','side-swept','short-curly','warrior-tail','shaggy',
                    'wavy-shoulder','ponytail-high','braid-long','bun-updo','pixie-crop','bun-updo','braid-long','ponytail-high','long-straight'];
    const cut = hair ? styles[current] : 'none';
    preset.value = String(current);
    $('#count').textContent = String(current+1).padStart(2,'0') + ' / ' + faces.length;
    try {
      if (body!==v.cur.tag) {
        v.state.face[body] = id; v.state.hairStyle[body] = cut;
        await v.showBody(body,v.state.lod);
      } else {
        if (v.state.face[body]!==id || !v.cur.faces[id]) await v.setFace(id);
        if (v.state.hairStyle[body]!==cut) await v.setHair(cut);
      }
      if (!v.cur.faces[id] || v.cur.tag!==body) throw Error('Face unavailable');
      [v.state.skin, v.state.hair, v.state.eye] = pairs[current];
      v.applyColours(); v.setMood(mood.value,true);
      await textures();
      draw(true);
      $('#wait').hidden = true;
    } catch (error) {
      console.error(error); $('#wait').textContent = 'Couldn’t load this face. Tap to retry.';
      $('#wait').onclick = () => choose(current);
    } finally {
      busy = false; preset.disabled=false;
      request();
    }
  }
  $('#prev').onclick = () => choose(current-1); $('#next').onclick = () => choose(current+1);
  preset.onchange = () => choose(+preset.value);
  $('#hair').onclick = async () => {
    if (busy) return;
    hair = !hair; $('#hair').setAttribute('aria-pressed', hair);
    const skin = v.state.skin;
    await choose(current); v.state.skin = skin; v.applyColours(); request();
  };
  mood.onchange = () => { v.setMood(mood.value,true); request(); };
  ui.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
  ui.querySelectorAll('[data-yaw]').forEach(b=>b.onclick=()=>{ yaw=+b.dataset.yaw; tilt=.025; request(); });
  const setZoom = z => { zoom = Math.max(.7,Math.min(1.7,z)); $('input').value=100*zoom; request(); };
  $('input').oninput = e=>setZoom(+e.target.value/100);
  const pointers = new Map();
  const gap = () => {const [a,b] = pointers.values();return Math.hypot(a.x-b.x,a.y-b.y);};
  stage.onpointerdown = e=>{
    if (e.target.closest('button,#wait')) return;
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
  };
  stage.onpointermove = e=>{
    const p=pointers.get(e.pointerId);
    if (!p) return;
    const start=pointers.size===2 ? gap() : 0;
    pointers.set(e.pointerId,e);
    if (start) return setZoom(zoom*gap()/start);
    yaw -= .009*(e.x-p.x); tilt=Math.max(-.57,Math.min(.68,tilt+(e.y-p.y)*.006));
    request();
  };
  stage.onlostpointercapture = e=>pointers.delete(e.pointerId);
  stage.onwheel = e=>{ e.preventDefault(); setZoom(zoom*Math.exp(-.001*e.deltaY)); };
  window.addEventListener('resize',()=>{request(); requestAnimationFrame(()=>requestAnimationFrame(request));});
  narrow.onchange = () => setMode(narrow.matches ? 'new' : 'both');
  v.setPose('arms_down'); setMode('both'); choose(current);
}
