import './style.css'
import { DragShake } from './drag'
import { SlushPouch } from './pouch'

type Options={onBeforeClose:()=>void;onClosed:(complete:boolean)=>void}
const KEY='ghost-hunters-night:slush:v1'
function savedAmount(){try{const n=Number(sessionStorage.getItem(KEY));return Number.isInteger(n)&&n>=0&&n<=10?n:0}catch{return 0}}

export function mountSlush(host:HTMLElement,options:Options){
  const events=new AbortController(),shake=new DragShake()
  host.innerHTML=`<section class="slush-detail" role="dialog" aria-modal="true" aria-label="슬러시 마시기" data-state="closed">
    <img class="slush-background" src="/todo/background.png" alt="" draggable="false">
    <div class="slush-composition">
      <div class="slush-pouch-position"><div class="slush-pouch-feedback"><canvas class="slush-pouch" width="1036" height="1718" role="img" aria-label="슬러시 파우치 — 클릭한 채 위아래로 흔들기"></canvas></div></div>
      <p class="slush-prompt">Click and hold the pouch, then shake it up and down!</p>
      <button class="slush-back" type="button" aria-label="Back — 투두리스트로 돌아가기" disabled><img src="/todo/back.png" alt="" draggable="false"></button>
      <div class="slush-controls"><p class="slush-state" role="status" aria-live="polite">슬러시를 마우스로 잡고 위아래로 흔들어주세요.</p><p class="slush-progress"></p><p class="slush-help">마우스를 놓으면 흔들기가 멈춰요.</p></div>
      <button class="slush-retry" type="button" aria-label="Retry — 슬러시 다시 마시기" disabled>Retry</button>
      <p class="slush-complete" role="status" hidden>ENERGY CHARGED!</p>
    </div>
  </section>`
  const find=<T extends HTMLElement>(selector:string)=>host.querySelector<T>(selector)!
  const scene=find<HTMLElement>('.slush-detail'),canvas=find<HTMLCanvasElement>('.slush-pouch'),pouch=new SlushPouch(canvas)
  const position=find<HTMLElement>('.slush-pouch-position'),back=find<HTMLButtonElement>('.slush-back')
  const retry=find<HTMLButtonElement>('.slush-retry')
  const status=find<HTMLElement>('.slush-state'),progress=find<HTMLElement>('.slush-progress'),complete=find<HTMLElement>('.slush-complete')
  let drinks=savedAmount(),remaining=1-drinks/10
  let state:'closed'|'opening'|'open'|'closing'='closed',disposed=false,opening:Promise<void>|undefined,fadeAnimation:Animation|undefined
  let raf=0,lastDraw=0,lastTick=0
  let grab:{id:number;x:number;y:number;rect:DOMRect}|undefined
  const say=(text:string)=>{if(status.textContent!==text)status.textContent=text}
  const updateUI=()=>{
    scene.dataset.drinks=String(drinks);scene.dataset.remaining=String(10-drinks)
    progress.textContent=`${(10-drinks)*10}% 남음 · ${drinks}/10회`
    retry.disabled=state!=='open'
    complete.hidden=drinks<10;canvas.setAttribute('aria-disabled',String(drinks>=10))
    canvas.setAttribute('aria-label',`슬러시 ${(10-drinks)*10}% 남음 — 클릭한 채 위아래로 흔들기`)
    if(drinks>=10)say('다 마셨어요! Retry로 다시 마시거나 Back으로 돌아가세요.')
  }
  function release(){
    const held=grab;grab=undefined;shake.end();scene.dataset.dragging='false'
    position.classList.remove('is-grabbed');position.style.setProperty('--drag-x','0px');position.style.setProperty('--drag-y','0px')
    if(held&&canvas.hasPointerCapture(held.id))canvas.releasePointerCapture(held.id)
    if(held&&state==='open'&&drinks<10)say('슬러시를 다시 잡고 위아래로 흔들어주세요.')
  }
  function drink(){
    if(state!=='open'||!grab||drinks>=10)return
    drinks++;try{sessionStorage.setItem(KEY,String(drinks))}catch{/* In-memory state remains available. */}
    updateUI()
    if(drinks===10)release()
    else say('한 모금! 잡은 채 위아래로 한 번 더 왕복해주세요.')
  }
  retry.addEventListener('click',event=>{
    event.stopPropagation()
    if(disposed||state!=='open')return
    release()
    drinks=0;remaining=1
    try{sessionStorage.setItem(KEY,'0')}catch{/* A retry still works without storage. */}
    pouch.draw(1);lastDraw=performance.now()
    updateUI();say('다시 가득 채웠어요! 슬러시를 잡고 위아래로 흔들어주세요.')
  },{signal:events.signal})
  canvas.addEventListener('pointerdown',event=>{
    if(state!=='open'||drinks>=10||!pouch.canDrain||grab||event.button!==0)return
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
    if(shake.move(dx,dy,performance.now()))drink()
  },{signal:events.signal})
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>{if((event as PointerEvent).pointerId===grab?.id)release()},{signal:events.signal})
  function tick(now:number){
    if(disposed||state==='closed')return
    const dt=Math.min((now-lastTick)/1000,.05);lastTick=now
    const target=1-drinks/10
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
    state='closing';scene.dataset.state=state;scene.inert=true;back.disabled=retry.disabled=true;release();options.onBeforeClose()
    await fade(1,0);if(disposed)return
    state='closed';scene.dataset.state=state;host.hidden=true;cancelAnimationFrame(raf);options.onClosed(drinks===10)
  }
  back.addEventListener('click',event=>{event.stopPropagation();void close()},{signal:events.signal})
  scene.addEventListener('keydown',event=>{if(event.key==='Tab'&&state==='open'){event.preventDefault();(document.activeElement===back?retry:back).focus({preventScroll:true})}},{signal:events.signal})
  window.addEventListener('blur',release,{signal:events.signal})
  window.addEventListener('resize',release,{signal:events.signal})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release()},{signal:events.signal})
  window.addEventListener('pagehide',()=>{release();cancelAnimationFrame(raf)},{signal:events.signal})
  window.addEventListener('pageshow',event=>{if(event.persisted&&state==='open'){lastTick=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(tick)}},{signal:events.signal})
  const size=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width??0;if(width)back.style.setProperty('--hover-scale',String(1+3/width))});size.observe(back)
  updateUI()
  return {
    isComplete:()=>drinks===10,
    open():Promise<void>{
      if(disposed||state==='open')return Promise.resolve();if(state==='opening')return opening!
      state='opening';scene.dataset.state=state;scene.inert=true;back.disabled=true;release();updateUI()
      opening=(async()=>{
        try{
          await Promise.all([pouch.load(),...[...host.querySelectorAll('img')].map(img=>img.decode())]);if(disposed)return
          remaining=1-drinks/10;pouch.draw(remaining);updateUI();host.hidden=false;scene.style.opacity='0';lastTick=performance.now();raf=requestAnimationFrame(tick)
          await fade(0,1);if(disposed)return
          state='open';scene.dataset.state=state;scene.inert=false;back.disabled=retry.disabled=false;back.focus({preventScroll:true})
          if(drinks<10)say('슬러시를 클릭한 채 위아래로 흔들어주세요.')
        }catch(error){release();cancelAnimationFrame(raf);state='closed';scene.dataset.state=state;host.hidden=true;throw error}
      })();return opening
    },
    dispose(){disposed=true;release();cancelAnimationFrame(raf);fadeAnimation?.cancel();events.abort();size.disconnect();host.replaceChildren()}
  }
}
