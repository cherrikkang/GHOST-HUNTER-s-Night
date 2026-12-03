import { discoProgress } from './progress'
import './rhythm.css'
export const rhythmChart = Array.from({length:24},(_,i)=>({lane:[0,1,2,3,1,0,3,2][i%8]!,time:2000+i*750}))
export function judgeTiming(delta:number){return Math.abs(delta)<=100?'PERFECT':Math.abs(delta)<=200?'GOOD':'MISS'}
const directions=['left','down','right','up'],keys=['ArrowLeft','ArrowDown','ArrowRight','ArrowUp']
/** All motion and judgments share this one performance.now transport. */
export function mountRhythm(scene:HTMLElement,onMode:(active:boolean)=>void,onClear:()=>void=()=>{}){
 const root=document.createElement('section');root.className='rhythm';root.hidden=true;root.setAttribute('aria-label','디스코 리듬게임')
 root.innerHTML=`<div class="rhythm-layout"><img class="rhythm-dj" src="/rhythm/dj.png" alt="Ghost Disco DJ" draggable="false"/><div class="rhythm-field"><img class="rhythm-bar" src="/rhythm/bar.png" alt="왼쪽 아래 오른쪽 위"/><div class="rhythm-notes"></div><output class="rhythm-feedback" aria-live="polite"></output><div class="rhythm-result" hidden><p></p><button data-retry>Retry</button><button data-exit>Back to Living Room</button></div></div></div><button class="rhythm-back" data-exit aria-label="거실로 돌아가기"><img src="/todo/back.png" alt="Back"/></button>`
 scene.append(root)
 const field=root.querySelector<HTMLElement>('.rhythm-field')!,notes=root.querySelector<HTMLElement>('.rhythm-notes')!,feedback=root.querySelector<HTMLOutputElement>('output')!,dj=root.querySelector<HTMLElement>('.rhythm-dj')!,result=root.querySelector<HTMLElement>('.rhythm-result')!
 let active=false,frame=0,epoch=0,start=0,playing=false,success=0,combo=0,best=0,messageUntil=0,animation:Animation|undefined
 let chart:{lane:number;time:number;done:boolean;el:HTMLImageElement}[]=[]
 const held=new Set<string>(),events=new AbortController()
 function clear(){cancelAnimationFrame(frame);frame=0;held.clear();animation?.cancel();animation=undefined;notes.replaceChildren();chart=[];playing=false}
 function close(){if(!active)return;active=false;epoch++;clear();root.hidden=true;root.dataset.state='closed';scene.classList.remove('rhythm-active');onMode(false)}
 function mark(n:typeof chart[number]|undefined,judgment:string,now:number){
  if(n){n.done=true;n.el.remove()}
  if(judgment==='MISS')combo=0;else{success++;combo++;best=Math.max(best,combo);const lane=n!.lane;field.style.setProperty('--hit-x',`${[13.4,37.4,61.4,85.4][lane]}%`);field.classList.remove('is-hit');void field.offsetWidth;field.classList.add('is-hit');animation?.cancel();animation=dj.animate([{transform:'translateY(0) scale(1)'},{transform:'translateY(-12px) scale(1.035)'},{transform:'translateY(0) scale(1)'}],{duration:300});}
  feedback.textContent=`${judgment} · ${combo} COMBO`;messageUntil=now+650
 }
 function finish(){const cleared=success/chart.length>=.7;if(cleared&&!discoProgress.captured){onClear();animation?.cancel();animation=dj.animate([{filter:'brightness(1)',opacity:1,transform:'scale(1)'},{filter:'brightness(2.5) drop-shadow(0 0 22px #ee9aff)',opacity:.9,transform:'scale(1.04)'},{filter:'brightness(2)',opacity:0,transform:'scale(.8)'}],{duration:650,fill:'forwards'});}root.querySelector<HTMLButtonElement>('[data-retry]')!.hidden=discoProgress.captured;playing=false;root.dataset.state='result';feedback.textContent='';result.hidden=false;result.querySelector('p')!.textContent=`${cleared?'CLEAR!':'TRY AGAIN'} · ${success} / ${chart.length} SUCCESS · BEST ${best} COMBO · 클리어 기준: PERFECT + GOOD 70% 이상 (${Math.ceil(chart.length*.7)}개)`}
 function tick(now:number){
  if(!active)return
  const elapsed=now-start
  if(elapsed<0){feedback.textContent=elapsed<-3000?'3':elapsed<-2000?'2':elapsed<-1000?'1':'GO!'}
  else{
   playing=true;root.dataset.state='playing';if(now>messageUntil)feedback.textContent=''
   const target=field.clientWidth*298/1008*.5,travel=field.clientHeight-target
   for(const n of chart){if(n.done)continue;const remaining=n.time-elapsed;n.el.hidden=remaining>2200;n.el.style.top=`${target+remaining/2200*travel}px`;if(remaining< -200)mark(n,'MISS',now)}
   if(elapsed>=20000&&chart.every(n=>n.done)){finish();return}
  }
  frame=requestAnimationFrame(tick)
 }
 function play(){if(discoProgress.captured)return;clear();result.hidden=true;success=combo=best=0;messageUntil=0;root.dataset.state='countdown';chart=rhythmChart.map(n=>{const el=document.createElement('img');el.src=`/rhythm/${directions[n.lane]}.png`;el.className='rhythm-note';el.style.left=`${[13.4,37.4,61.4,85.4][n.lane]}%`;el.alt='';el.hidden=true;notes.append(el);return {...n,el,done:false}});start=performance.now()+4000;frame=requestAnimationFrame(tick)}
 async function open(){if(active||discoProgress.captured)return;active=true;const token=++epoch;root.hidden=false;root.dataset.state='entering';scene.classList.add('rhythm-active');onMode(true);try{await Promise.all([...root.querySelectorAll('img')].map(i=>i.decode()))}catch{}if(!active||token!==epoch)return;const transition=root.animate([{opacity:0},{opacity:1}],{duration:1000,easing:'ease-out'});await transition.finished.catch(()=>{});if(active&&token===epoch)play()}
 window.addEventListener('keydown',e=>{const lane=keys.indexOf(e.key);if(!active||lane<0)return;e.preventDefault();if(e.repeat||held.has(e.key))return;held.add(e.key);if(!playing)return;const now=performance.now(),time=now-start;const n=chart.filter(n=>!n.done&&n.lane===lane).sort((a,b)=>Math.abs(a.time-time)-Math.abs(b.time-time))[0];if(n&&Math.abs(n.time-time)<=200)mark(n,judgeTiming(n.time-time),now);else mark(undefined,'MISS',now)},{signal:events.signal})
 window.addEventListener('keyup',e=>held.delete(e.key),{signal:events.signal});window.addEventListener('blur',()=>held.clear(),{signal:events.signal})
 root.querySelector('[data-retry]')!.addEventListener('click',play,{signal:events.signal});root.querySelectorAll('[data-exit]').forEach(b=>b.addEventListener('click',close,{signal:events.signal}))
 return {open,close,dispose(){close();events.abort();root.remove()}}
}
