import './style.css'
import { loadout } from '../../core/loadout'
export const weapons = [
 {id:'yoyo',name:'Soul Catcher Yo-Yo',text:'A yo-yo that hooks only spirits. Spot a ghost? Toss it!',color:'#aff85a'},
 {id:'blaster',name:'Ghost Blaster',text:'Easy to use, even for beginners. Aim at a ghost and fire!',color:'#f2ff48'},
 {id:'horn',name:'Ghost Horn',text:'Blasts ultrasonic waves only ghosts can hear, knocking them out!',color:'#d8b5fa'},
 {id:'hammer',name:'Soul Hammer',text:'Only ghosts feel the hit. Every whack unleashes a shower of glowing stars!',color:'#ff687c'},
 {id:'shotgun',name:'Special Ghost Shotgun',text:'Sucks in ghosts from farther away with greater precision!',color:'#46d1f1'},
] as const
export function mountWeapons(host:HTMLElement,options:{onBeforeClose:()=>void;onClosed:()=>void;onHunt:()=>Promise<void>}) {
 const events=new AbortController()
 host.innerHTML=`<section class="weapons-scene" role="dialog" aria-modal="true" aria-label="Choose your weapon" inert><img class="weapons-background" src="./weapons/background.png" alt="" draggable="false" /><div class="weapons-layout"><img class="weapons-title" src="./weapons/title.png" alt="Choose your weapon" draggable="false" />${weapons.map(w=>`<button type="button" class="weapon-button weapon-${w.id}" data-weapon="${w.id}" aria-label="${w.name}" aria-pressed="false"><img class="weapon-art" src="./weapons/${w.id}.png" alt="" draggable="false" /><img class="weapon-name" src="./weapons/${w.id}-label.png" alt="" draggable="false" /></button>`).join('')}<button class="weapons-back" type="button" aria-label="Back — 메뉴로 돌아가기"><img src="./todo/back.png" alt="" draggable="false" /></button><button class="weapons-hunt" type="button">사냥하러 가기</button><p class="weapon-status" role="status" aria-live="polite"></p></div><div class="weapon-tooltip" id="weapon-description" role="tooltip" aria-hidden="true"></div></section>`
 const scene=host.querySelector<HTMLElement>('.weapons-scene')!,tip=host.querySelector<HTMLElement>('.weapon-tooltip')!,buttons=[...host.querySelectorAll<HTMLButtonElement>('.weapon-button')],back=host.querySelector<HTMLButtonElement>('.weapons-back')!,status=host.querySelector<HTMLElement>('.weapon-status')!
 let state:'closed'|'opening'|'open'|'closing'='closed',active:HTMLButtonElement|undefined,selected:string|undefined=loadout.weapon,disposed=false,animation:Animation|undefined
 const hide=()=>{active?.removeAttribute('aria-describedby');active=undefined;tip.classList.remove('is-visible');tip.setAttribute('aria-hidden','true')}
 const position=()=>{
  if(!active)return
  const r=active.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight
  const preferLeft=['horn','hammer'].includes(active.dataset.weapon!)
  const right=r.right+18,left=r.left-w-18
  const side=preferLeft?(left>=12?'left':'right'):(right+w<=innerWidth-12?'right':'left')
  const x=Math.max(12,Math.min(innerWidth-w-12,side==='left'?left:right))
  const center=r.y+r.height*.45,y=Math.max(12,Math.min(innerHeight-h-12,center-h/2))
  tip.dataset.side=side;tip.style.left=x+'px';tip.style.top=y+'px';tip.style.setProperty('--tail-y',Math.max(20,Math.min(h-20,center-y))+'px')
 }
 const show=(button:HTMLButtonElement)=>{
  if(state!=='open')return
  active?.removeAttribute('aria-describedby');active=button
  const weapon=weapons.find(w=>w.id===button.dataset.weapon)!
  tip.textContent=weapon.text;tip.style.setProperty('--bubble',weapon.color);tip.dataset.weapon=weapon.id
  button.setAttribute('aria-describedby','weapon-description');tip.setAttribute('aria-hidden','false');position();tip.classList.add('is-visible')
 }
 buttons.forEach(button=>{
  button.addEventListener('pointerenter',()=>show(button),{signal:events.signal})
  button.addEventListener('pointerleave',()=>{if(active===button)hide()},{signal:events.signal})
  button.addEventListener('focus',()=>show(button),{signal:events.signal})
  button.addEventListener('blur',()=>{if(active===button)hide()},{signal:events.signal})
  button.addEventListener('click',event=>{event.stopPropagation();if(state!=='open')return;selected=button.dataset.weapon;loadout.weapon=selected;buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));const w=weapons.find(w=>w.id===selected)!;status.textContent=`선택한 무기: ${w.name}`;host.dispatchEvent(new CustomEvent('weapon:select',{detail:{id:selected,name:w.name}}));if((event as PointerEvent).pointerType==='touch')show(button)},{signal:events.signal})
 })
 window.addEventListener('resize',position,{signal:events.signal})
 const fade=async(from:number,to:number)=>{animation=scene.animate([{opacity:from},{opacity:to}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:300,easing:'ease-in-out',fill:'both'});await animation.finished.catch(()=>undefined);if(disposed)return;scene.style.opacity=String(to);animation.cancel();animation=undefined}
 back.addEventListener('click',async event=>{event.stopPropagation();if(state!=='open')return;state='closing';scene.dataset.state=state;scene.inert=true;hide();options.onBeforeClose();await fade(1,0);if(disposed)return;host.hidden=true;state='closed';scene.dataset.state=state;options.onClosed()},{signal:events.signal})
 host.querySelector<HTMLButtonElement>('.weapons-hunt')!.addEventListener('click',async event=>{
  event.stopPropagation();if(state!=='open')return
  state='closing';scene.dataset.state=state;scene.inert=true;hide()
  try{await options.onHunt();await fade(1,0);if(disposed)return;host.hidden=true;state='closed';scene.dataset.state=state}
  catch{state='open';scene.dataset.state=state;scene.inert=false}
 },{signal:events.signal})
 scene.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const first=buttons[0]!,last=host.querySelector<HTMLButtonElement>('.weapons-hunt')!;if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}},{signal:events.signal})
 return {
  async open(origin:'menu'|'hunt'='menu'){back.setAttribute('aria-label',origin==='hunt'?'Back — 사냥 구역으로 돌아가기':'Back — 메뉴로 돌아가기');host.querySelector<HTMLButtonElement>('.weapons-hunt')!.textContent=origin==='hunt'?'사냥으로 돌아가기':'사냥하러 가기';if(disposed||state!=='closed')return;state='opening';scene.dataset.state=state;try{await Promise.all([...host.querySelectorAll('img')].map(i=>i.decode()));if(disposed)return;scene.style.opacity='0';host.hidden=false;await fade(0,1);if(disposed)return;state='open';scene.dataset.state=state;scene.inert=false;back.focus({preventScroll:true})}catch(error){host.hidden=true;state='closed';scene.dataset.state=state;throw error}},
  dispose(){disposed=true;hide();animation?.cancel();events.abort();host.replaceChildren()},
 }
}
