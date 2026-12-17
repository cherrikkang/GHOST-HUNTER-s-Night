import { BeatPlayer, type Beat } from './beat-player'
import { discoProgress } from './progress'
import './rhythm.css'
export const rhythmChart = Array.from({length:24},(_,i)=>({lane:[0,1,2,3,1,0,3,2][i%8]!,time:2000+i*750}))
export function judgeTiming(delta:number){return Math.abs(delta)<=100?'PERFECT':Math.abs(delta)<=200?'GOOD':'MISS'}
const directions=['left','down','right','up'],keys=['ArrowLeft','ArrowDown','ArrowRight','ArrowUp']
/** All motion and judgments share this one performance.now transport. */
export function mountRhythm(scene:HTMLElement,onMode:(active:boolean)=>void,onClear:()=>void=()=>{}){
 const root=document.createElement('section');root.className='rhythm';root.hidden=true;root.setAttribute('aria-label','디스코 리듬게임')
 root.innerHTML=`<div class="rhythm-layout"><img class="rhythm-dj" src="./rhythm/dj.png" alt="Ghost Disco DJ" draggable="false"/><div class="rhythm-field"><img class="rhythm-bar" src="./rhythm/bar.png" alt="왼쪽 아래 오른쪽 위"/><div class="beat-picker"><div class="beat-pads"><img src="./rhythm/pads.png" alt="" draggable="false"/><button data-pad="0" aria-label="비트 1" disabled></button><button data-pad="1" aria-label="비트 2" disabled></button><button data-pad="2" aria-label="비트 3" disabled></button><button data-pad="3" aria-label="비트 4" disabled></button><button data-pad="4" aria-label="비트 5" disabled></button><button data-pad="5" aria-label="비트 6" disabled></button><button data-pad="6" aria-label="비트 7" disabled></button><button data-pad="7" aria-label="비트 8" disabled></button></div><p>Choose the beat you want.</p><div class="beat-info" role="status"></div><button class="beat-start" disabled>선택한 비트로 시작</button></div><div class="rhythm-notes"></div><output class="rhythm-feedback" aria-live="polite"></output><div class="rhythm-result" hidden><p></p><button data-retry>Retry</button><button data-exit>Back to Living Room</button></div></div></div><button class="rhythm-back" data-exit aria-label="거실로 돌아가기"><img src="./todo/back.png" alt="Back"/></button>`
 scene.append(root)
 const field=root.querySelector<HTMLElement>('.rhythm-field')!,notes=root.querySelector<HTMLElement>('.rhythm-notes')!,feedback=root.querySelector<HTMLOutputElement>('output')!,dj=root.querySelector<HTMLElement>('.rhythm-dj')!,result=root.querySelector<HTMLElement>('.rhythm-result')!
 const player=new BeatPlayer(),picker=root.querySelector<HTMLElement>('.beat-picker')!,info=root.querySelector<HTMLElement>('.beat-info')!,startButton=root.querySelector<HTMLButtonElement>('.beat-start')!
 let beats:Beat[]=[],selected:Beat|undefined,buffer:AudioBuffer|undefined,selection=0
 let active=false,frame=0,epoch=0,start=0,playing=false,success=0,combo=0,best=0,messageUntil=0,animation:Animation|undefined
 let chart:{lane:number;time:number;done:boolean;el:HTMLImageElement}[]=[]
 const held=new Set<string>(),events=new AbortController()
 let target=0,travel=0
 function measureField() {
  target=field.clientWidth*298/1008*.5
  travel=field.clientHeight-target
 }
 const fieldSize=new ResizeObserver(measureField)
 fieldSize.observe(field)
 function showFeedback(text:string) { if(feedback.textContent!==text)feedback.textContent=text }
 function clear(){player.stop();cancelAnimationFrame(frame);frame=0;held.clear();animation?.cancel();animation=undefined;notes.replaceChildren();chart=[];playing=false}
 function close(){if(!active)return;active=false;epoch++;selection++;clear();root.hidden=true;root.dataset.state='closed';scene.classList.remove('rhythm-active');onMode(false)}
 function mark(n:typeof chart[number]|undefined,judgment:string,now:number){
  if(n){n.done=true;n.el.remove()}
  if(judgment==='MISS')combo=0;else{success++;combo++;best=Math.max(best,combo);const lane=n!.lane;field.style.setProperty('--hit-x',`${[13.4,37.4,61.4,85.4][lane]}%`);field.classList.remove('is-hit');void field.offsetWidth;field.classList.add('is-hit');animation?.cancel();animation=dj.animate([{transform:'translateY(0) scale(1)'},{transform:'translateY(-12px) scale(1.035)'},{transform:'translateY(0) scale(1)'}],{duration:300});}
  feedback.textContent=`${judgment} · ${combo} COMBO`;messageUntil=now+650
 }
 function finish(){const cleared=success/chart.length>=.7;if(cleared&&!discoProgress.captured){onClear();animation?.cancel();animation=dj.animate([{filter:'brightness(1)',opacity:1,transform:'scale(1)'},{filter:'brightness(2.5) drop-shadow(0 0 22px #ee9aff)',opacity:.9,transform:'scale(1.04)'},{filter:'brightness(2)',opacity:0,transform:'scale(.8)'}],{duration:650,fill:'forwards'});}root.querySelector<HTMLButtonElement>('[data-retry]')!.hidden=discoProgress.captured;playing=false;root.dataset.state='result';feedback.textContent='';result.hidden=false;result.querySelector('p')!.textContent=`${cleared?'CLEAR!':'TRY AGAIN'} · ${success} / ${chart.length} SUCCESS · BEST ${best} COMBO · 클리어 기준: PERFECT + GOOD 70% 이상 (${Math.ceil(chart.length*.7)}개)`}
 function tick(_frameTime:number){
  const now=player.now()
  if(!active)return
  const elapsed=now-start
  if(elapsed<0){showFeedback(elapsed<-3000?'3':elapsed<-2000?'2':elapsed<-1000?'1':'GO!')}
  else{
   if(!playing){playing=true;root.dataset.state='playing'}
   if(now>messageUntil)showFeedback('')
   for(const n of chart){
    if(n.done)continue
    const remaining=n.time-elapsed
    if(remaining>2200)continue
    if(remaining< -200){mark(n,'MISS',now);continue}
    if(n.el.hidden)n.el.hidden=false
    n.el.style.top=`${target+remaining/2200*travel}px`
   }
   if(elapsed>=20000&&chart.every(n=>n.done)){finish();return}
  }
  frame=requestAnimationFrame(tick)
 }
 function play(){if(discoProgress.captured||!selected||!buffer)return;clear();picker.hidden=true;result.hidden=true;success=combo=best=0;messageUntil=0;root.dataset.state='countdown';const beat=60000/selected!.bpm,first=Math.ceil(2000/beat)*beat;const times=Array.from({length:Math.floor((19500-first)/beat)+1},(_,i)=>({lane:[0,1,2,3,1,0,3,2][i%8]!,time:first+i*beat}));chart=times.map(n=>{const el=document.createElement('img');el.src=`./rhythm/${directions[n.lane]}.png`;el.className='rhythm-note';el.style.left=`${[13.4,37.4,61.4,85.4][n.lane]}%`;el.alt='';el.hidden=true;notes.append(el);return {...n,el,done:false}});measureField();start=player.play(buffer!,selected!,4,20);frame=requestAnimationFrame(tick)}
 async function open(){if(active||discoProgress.captured)return;active=true;const token=++epoch;root.hidden=false;root.dataset.state='entering';scene.classList.add('rhythm-active');onMode(true);try{await Promise.all([...root.querySelectorAll('img')].map(i=>i.decode()))}catch{}if(!active||token!==epoch)return;const transition=root.animate([{opacity:0},{opacity:1}],{duration:1000,easing:'ease-out'});await transition.finished.catch(()=>{});if(active&&token===epoch)void choose()}
 window.addEventListener('keydown',e=>{const lane=keys.indexOf(e.key);if(!active||lane<0)return;e.preventDefault();if(e.repeat||held.has(e.key))return;held.add(e.key);if(!playing)return;const now=player.now(),time=now-start;const n=chart.filter(n=>!n.done&&n.lane===lane).sort((a,b)=>Math.abs(a.time-time)-Math.abs(b.time-time))[0];if(n&&Math.abs(n.time-time)<=200)mark(n,judgeTiming(n.time-time),now);else mark(undefined,'MISS',now)},{signal:events.signal})
 window.addEventListener('keyup',e=>held.delete(e.key),{signal:events.signal});window.addEventListener('blur',()=>held.clear(),{signal:events.signal})
 root.querySelector('[data-retry]')!.addEventListener('click',play,{signal:events.signal});root.querySelectorAll('[data-exit]').forEach(b=>b.addEventListener('click',close,{signal:events.signal}))
 async function choose(){
  clear();selected=undefined;buffer=undefined;picker.hidden=false;startButton.disabled=true;root.dataset.state='choosing';info.textContent='비트를 불러오는 중…'
  const token=epoch
  try{if(!beats.length){const r=await fetch('./rhythm/beats.json');if(!r.ok)throw Error();beats=await r.json()}if(!active||token!==epoch)return;info.textContent='패드를 누르면 미리 들을 수 있어요.';root.querySelectorAll<HTMLButtonElement>('[data-pad]').forEach((b,i)=>{b.disabled=false;b.title=beats[i]!.name;b.setAttribute('aria-label',`${i+1}. ${beats[i]!.name}`);b.setAttribute('aria-pressed','false')})}catch{if(active&&token===epoch)info.textContent='비트를 불러오지 못했어요. Back 후 다시 시도해주세요.'}
 }
 root.querySelectorAll<HTMLButtonElement>('[data-pad]').forEach(b=>b.addEventListener('click',async()=>{
  const token=++selection,life=epoch;player.stop();selected=beats[Number(b.dataset.pad)];buffer=undefined;startButton.disabled=true;info.textContent='음악을 준비하고 있어요…'
  root.querySelectorAll('[data-pad]').forEach(p=>p.setAttribute('aria-pressed',String(p===b)))
  try{const decoded=await player.load(selected!);if(!active||token!==selection||life!==epoch)return;buffer=decoded;player.play(buffer,selected!,0,5);info.replaceChildren();const a=document.createElement('a');a.href=selected!.url;a.target='_blank';a.rel='noopener';a.textContent=`${selected!.name} · ${selected!.bpm} BPM · ${selected!.artist} · CC0`;info.append(a);startButton.disabled=false}catch{if(active&&token===selection){info.textContent='재생하지 못했어요. 패드를 다시 눌러주세요.';startButton.disabled=true}}
 },{signal:events.signal}))
 startButton.addEventListener('click',play,{signal:events.signal})
 return {open,close,dispose(){close();fieldSize.disconnect();player.dispose();events.abort();root.remove()}}
}
