import './style.css'
import { DragShake } from './drag'
import { SlushPouch } from './pouch'
import { mountSlushCamera } from './camera'

type Options={onBeforeClose:()=>void;onClosed:(complete:boolean)=>void}
const KEY='ghost-hunters-night:slush:v2'
function savedAmount(){try{
 const saved=sessionStorage.getItem(KEY)
 if(saved!==null){const n=Number(saved);return Number.isInteger(n)&&n>=0&&n<=5?n:0}
 const old=Number(sessionStorage.getItem('ghost-hunters-night:slush:v1'))
 return Number.isInteger(old)&&old>=0&&old<=10?Math.ceil(old/2):0
}catch{return 0}}

export function mountSlush(host:HTMLElement,options:Options){
  const events=new AbortController(),shake=new DragShake()
  host.innerHTML=`<section class="slush-detail" role="dialog" aria-modal="true" aria-label="슬러시 마시기" data-state="closed">
    <img class="slush-background" src="/todo/background.png" alt="" draggable="false">
    <div class="slush-composition">
      <div class="slush-pouch-position"><div class="slush-pouch-feedback"><canvas class="slush-pouch" width="1036" height="1718" role="img" aria-label="슬러시 파우치 — 클릭한 채 위아래로 흔들기"></canvas></div></div>
      <p class="slush-prompt">Open, hold, close — take a sip!</p>
      <button class="slush-back" type="button" aria-label="Back — 투두리스트로 돌아가기" disabled><img src="/todo/back.png" alt="" draggable="false"></button>
      <div class="slush-controls">
        <div class="slush-modes" role="group" aria-label="마시는 방식"><button type="button" data-drink-mode="mouth" aria-pressed="true">입으로 마시기</button><button type="button" data-drink-mode="hand" aria-pressed="false">손으로 마시기</button></div>
        <p class="slush-state" role="status" aria-live="polite">카메라 시작을 누르고 얼굴과 어깨를 원 안에 맞춰주세요.</p><p class="slush-progress"></p>
        <p class="slush-help">한 모금에 20% · 총 5모금. 입은 크게 열어 잠깐 유지한 뒤 닫아주세요.</p>
        <div class="slush-actions"><button type="button" class="slush-camera-start">카메라 시작</button><button type="button" class="slush-camera-stop" hidden>카메라 끄기</button><button type="button" class="slush-recalibrate" disabled>다시 보정</button><button type="button" data-drink-mode="mouse" aria-pressed="false">마우스 테스트</button></div>
        <p class="slush-privacy">영상은 브라우저 안에서만 처리하며 녹화·업로드하지 않아요.</p>
        <details class="slush-debug" hidden><summary>개발 확인</summary><label>입 열림 기준 <input class="slush-sensitivity" type="range" min="0.85" max="1.2" step="0.05" value="1" /></label><output class="slush-debug-value"></output></details>
      </div>
      <div class="slush-camera-window" aria-label="거울처럼 보이는 실시간 카메라">
        <video class="slush-camera-video" muted playsinline hidden></video><canvas class="slush-rainbow" width="320" height="320" aria-hidden="true" hidden></canvas>
        <p class="slush-camera-placeholder">카메라 꺼짐</p><p class="slush-camera-guide">얼굴과 어깨를 원 안에</p>
      </div>
      <button class="slush-retry" type="button" aria-label="Retry — 슬러시 다시 마시기" disabled>Retry</button>
      <p class="slush-complete" role="status" hidden>ENERGY CHARGED!</p>
    </div>
  </section>`
  const find=<T extends HTMLElement>(selector:string)=>host.querySelector<T>(selector)!
  const scene=find<HTMLElement>('.slush-detail'),canvas=find<HTMLCanvasElement>('.slush-pouch'),pouch=new SlushPouch(canvas)
  const position=find<HTMLElement>('.slush-pouch-position'),back=find<HTMLButtonElement>('.slush-back')
  const retry=find<HTMLButtonElement>('.slush-retry')
  const status=find<HTMLElement>('.slush-state'),progress=find<HTMLElement>('.slush-progress'),complete=find<HTMLElement>('.slush-complete')
  let drinks=savedAmount(),remaining=1-drinks/5
  let state:'closed'|'opening'|'open'|'closing'='closed',disposed=false,opening:Promise<void>|undefined,fadeAnimation:Animation|undefined
  let raf=0,lastDraw=0,lastTick=0,feedback:Animation|undefined
  let grab:{id:number;x:number;y:number;rect:DOMRect}|undefined
  const say=(text:string)=>{if(status.textContent!==text)status.textContent=text}
  const camera=mountSlushCamera(scene,{
    onSip:()=>drink('camera'),onStatus:say,
    onMode:mode=>{release();scene.querySelector('.slush-prompt')!.textContent=mode==='mouth'?'Open, hold, close — take a sip!':mode==='hand'?'Make a fist and shake it up and down!':'Click, hold, and shake it up and down!'}
  })
  const updateUI=()=>{
    scene.dataset.drinks=String(drinks);scene.dataset.remaining=String(5-drinks)
    progress.textContent=`${(5-drinks)*20}% 남음 · ${drinks}/5모금`
    retry.disabled=state!=='open'
    complete.hidden=drinks<5;canvas.setAttribute('aria-disabled',String(drinks>=5))
    canvas.setAttribute('aria-label',`슬러시 ${(5-drinks)*20}% 남음 — 클릭한 채 위아래로 흔들기`)
    if(drinks>=5)say('다 마셨어요! Retry로 다시 마시거나 Back으로 돌아가세요.')
  }
  function release(){
    const held=grab;grab=undefined;shake.end();scene.dataset.dragging='false'
    position.classList.remove('is-grabbed');position.style.setProperty('--drag-x','0px');position.style.setProperty('--drag-y','0px')
    if(held&&canvas.hasPointerCapture(held.id))canvas.releasePointerCapture(held.id)
    if(held&&state==='open'&&drinks<5)say('슬러시를 다시 잡고 위아래로 흔들어주세요.')
  }
  function drink(source:'camera'|'mouse'){
    if(state!=='open'||drinks>=5||!pouch.canDrain)return
    if(source==='mouse'&&(camera.mode!=='mouse'||!grab)||source==='camera'&&camera.mode==='mouse')return
    drinks++;try{sessionStorage.setItem(KEY,String(drinks))}catch{/* In-memory state remains available. */}
    updateUI()
    feedback?.cancel();feedback=scene.querySelector<HTMLElement>('.slush-pouch-feedback')!.animate([{transform:'translateY(0)'},{transform:'translateY(-5px)'},{transform:'translateY(3px)'},{transform:'translateY(0)'}],{duration:260,easing:'ease-out'})
    if(drinks===5){release();camera.celebrate()}
    else say('한 모금! 잘 마셨어요.')
  }
  retry.addEventListener('click',event=>{
    event.stopPropagation()
    if(disposed||state!=='open')return
    release()
    drinks=0;remaining=1;feedback?.cancel();camera.reset()
    try{sessionStorage.setItem(KEY,'0')}catch{/* A retry still works without storage. */}
    pouch.draw(1);lastDraw=performance.now()
    updateUI();say(camera.mode==='mouse'?'다시 가득 채웠어요! 잡고 위아래로 흔들어주세요.':'다시 가득 채웠어요! 선택한 입·손 동작으로 마셔보세요.')
  },{signal:events.signal})
  canvas.addEventListener('pointerdown',event=>{
    if(state!=='open'||camera.mode!=='mouse'||drinks>=5||!pouch.canDrain||grab||event.button!==0)return
    const rect=canvas.getBoundingClientRect(),dx=event.clientX-(rect.left+rect.width/2),dy=event.clientY-(rect.top+rect.height/2)
    const angle=8*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
    if(!pouch.contains((c*dx+s*dy)/canvas.clientWidth+.5,(-s*dx+c*dy)/canvas.clientHeight+.5))return
    event.preventDefault();event.stopPropagation()
    grab={id:event.pointerId,x:event.clientX,y:event.clientY,rect};canvas.setPointerCapture(event.pointerId)
    shake.begin(0,0,performance.now(),Math.min(70,Math.max(22,canvas.clientHeight*.13)))
    position.classList.add('is-grabbed');scene.dataset.dragging='true';say('잡고 있어요. 위아래로 왕복해 마셔보세요.')
  },{signal:events.signal})
  canvas.addEventListener('pointermove',event=>{
    if(!grab||event.pointerId!==grab.id)return
    // Respect a released mouse even if its pointer-up happened outside the window.
    if(event.pointerType==='mouse'&&(event.buttons&1)===0){release();return}
    event.preventDefault()
    const dx=Math.max(10-grab.rect.left,Math.min(innerWidth-10-grab.rect.right,event.clientX-grab.x))
    const dy=Math.max(10-grab.rect.top,Math.min(innerHeight-10-grab.rect.bottom,event.clientY-grab.y))
    position.style.setProperty('--drag-x',`${dx}px`);position.style.setProperty('--drag-y',`${dy}px`)
    if(shake.move(dx,dy,performance.now()))drink('mouse')
  },{signal:events.signal})
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>{if((event as PointerEvent).pointerId===grab?.id)release()},{signal:events.signal})
  function tick(now:number){
    if(disposed||state==='closed')return
    const dt=Math.min((now-lastTick)/1000,.05);lastTick=now
    const target=1-drinks/5
    if(Math.abs(remaining-target)>.0001){remaining+=(target-remaining)*(1-Math.exp(-dt*10));pouch.draw(remaining);lastDraw=now}
    else if(now-lastDraw>1000){remaining=target;pouch.draw(remaining);lastDraw=now}
    raf=requestAnimationFrame(tick)
  }
  const fade=async(from:number,to:number)=>{
    fadeAnimation=scene.animate([{opacity:from},{opacity:to}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:300,easing:'ease-in-out',fill:'both'})
    await fadeAnimation.finished.catch(()=>undefined);if(disposed)return
    scene.style.opacity=String(to);fadeAnimation.cancel();fadeAnimation=undefined
  }
  async function close(){
    if(state!=='open')return
    state='closing';scene.dataset.state=state;scene.inert=true;back.disabled=retry.disabled=true;release();feedback?.cancel();camera.close();options.onBeforeClose()
    await fade(1,0);if(disposed)return
    state='closed';scene.dataset.state=state;host.hidden=true;cancelAnimationFrame(raf);options.onClosed(drinks===5)
  }
  back.addEventListener('click',event=>{event.stopPropagation();void close()},{signal:events.signal})
  scene.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||state!=='open')return
    const nodes=[...scene.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),summary')].filter(node=>node.getClientRects().length>0)
    const first=nodes[0],last=nodes.at(-1)
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
  },{signal:events.signal})
  window.addEventListener('blur',release,{signal:events.signal})
  window.addEventListener('resize',release,{signal:events.signal})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release()},{signal:events.signal})
  window.addEventListener('pagehide',()=>{release();cancelAnimationFrame(raf)},{signal:events.signal})
  window.addEventListener('pageshow',event=>{if(event.persisted&&state==='open'){lastTick=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(tick)}},{signal:events.signal})
  const size=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width??0;if(width)back.style.setProperty('--hover-scale',String(1+3/width))});size.observe(back)
  updateUI()
  return {
    isComplete:()=>drinks===5,
    open():Promise<void>{
      if(disposed||state==='open')return Promise.resolve();if(state==='opening')return opening!
      state='opening';scene.dataset.state=state;scene.inert=true;back.disabled=true;release();updateUI()
      opening=(async()=>{
        try{
          await Promise.all([pouch.load(),...[...host.querySelectorAll('img')].map(img=>img.decode())]);if(disposed)return
          remaining=1-drinks/5;pouch.draw(remaining);updateUI();host.hidden=false;scene.style.opacity='0';lastTick=performance.now();raf=requestAnimationFrame(tick)
          await fade(0,1);if(disposed)return
          state='open';scene.dataset.state=state;scene.inert=false;back.disabled=retry.disabled=false;camera.open(drinks===5);back.focus({preventScroll:true})
          if(drinks<5)say(camera.mode==='mouse'?'파우치를 클릭한 채 위아래로 흔들어주세요.':'카메라 시작을 누르고 얼굴과 어깨를 원 안에 맞춰주세요.')
        }catch(error){release();cancelAnimationFrame(raf);state='closed';scene.dataset.state=state;host.hidden=true;throw error}
      })();return opening
    },
    dispose(){disposed=true;camera.dispose();feedback?.cancel();release();cancelAnimationFrame(raf);fadeAnimation?.cancel();events.abort();size.disconnect();host.replaceChildren()}
  }
}
