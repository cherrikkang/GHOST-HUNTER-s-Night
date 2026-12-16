import { createCupcakeScrapeSound } from './cupcake-scrape-sound'
import { createCupcakePanicSound } from './cupcake-panic-sound'
import { CreamCoverage } from './cream-mask'
import type { Point } from './capture-geometry'
import './cupcake-mission.css'
type Tracker={beginInteraction:(callback:(point:Point|null)=>void)=>void;endInteraction:()=>void;startInteractionTracking:()=>void;trackingStatus:()=>{state:string;message:string}}
type Stage='dormant'|'growing'|'waiting'|'question'|'tool'|'scraping'|'panic'|'fleeing'|'complete'
export function mountCupcakeMission(scene:HTMLElement,tracker:Tracker,onBusy:(busy:boolean)=>void){
 const events=new AbortController(),reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const panicSound=createCupcakePanicSound(events.signal),scrapeSound=createCupcakeScrapeSound(events.signal)
 const root=document.createElement('section');root.className='cupcake-mission';root.hidden=true;root.setAttribute('aria-label','컵케이크 스파이더 크림 지우기 미션')
 root.innerHTML=`<div class="cupcake-stage"><div class="cupcake-position"><div class="cupcake-character"><img class="cupcake-body" src="./hunt/cupcake/body.png" alt="컵케이크 스파이더" draggable="false"><canvas class="cupcake-cream" width="805" height="634" aria-label="삽으로 긁어낼 크림"></canvas><img class="cupcake-reaction" src="./hunt/cupcake/angry.png" alt="크림이 사라져 화난 거미" hidden draggable="false"><img class="cupcake-rear" src="./hunt/cupcake/back.png" alt="도망가는 거미의 뒷모습" hidden draggable="false"></div></div><button type="button" class="cupcake-discovery" aria-label="함 안의 물건 확인" hidden><svg viewBox="0 0 50 70" aria-hidden="true"><text x="25" y="54" text-anchor="middle">?</text></svg></button><button type="button" class="cupcake-tool-pickup" aria-label="삽 획득 및 카메라 시작" hidden><img src="./hunt/cupcake/trowel.png" alt="원예용 삽" draggable="false"></button><p class="cupcake-instruction" hidden>Scrape off the Cupcake Spider’s cream with your trowel to defeat it!</p><div class="cupcake-controls" hidden><p class="cupcake-status" role="status" aria-live="polite"></p><div><button class="cupcake-camera" type="button">카메라 다시 시작</button><button class="cupcake-camera-off" type="button">카메라 끄기</button><button class="cupcake-mouse" type="button">마우스로 테스트</button></div><p>삽날 끝으로 긁어주세요 · 마우스는 누른 채 드래그</p><output class="cupcake-progress">0%</output></div></div><img class="cupcake-held-tool" src="./hunt/cupcake/trowel.png" alt="" draggable="false" hidden>`
 scene.append(root)
 const get=<T extends HTMLElement>(selector:string)=>root.querySelector<T>(selector)!
 const position=get<HTMLElement>('.cupcake-position'),character=get<HTMLElement>('.cupcake-character'),canvas=get<HTMLCanvasElement>('.cupcake-cream'),context=canvas.getContext('2d')!
 const body=get<HTMLImageElement>('.cupcake-body'),angry=get<HTMLImageElement>('.cupcake-reaction'),rear=get<HTMLImageElement>('.cupcake-rear'),question=get<HTMLButtonElement>('.cupcake-discovery'),tool=get<HTMLButtonElement>('.cupcake-tool-pickup'),held=get<HTMLImageElement>('.cupcake-held-tool'),instruction=get<HTMLElement>('.cupcake-instruction'),controls=get<HTMLElement>('.cupcake-controls'),status=get<HTMLElement>('.cupcake-status'),progress=get<HTMLOutputElement>('.cupcake-progress')
 const cream=new Image();cream.src='./hunt/cupcake/cream.png'
 let coverage:CreamCoverage|undefined,loaded:Promise<void>|undefined,stage:Stage='dormant',active=false,disposed=false,epoch=0,timer=0,lastInput=-Infinity,last:Point|undefined,drag:number|undefined,mode:'hand'|'mouse'='hand'
 let origin:{left:number;top:number;width:number;height:number}|undefined
 const animations=new Set<Animation>()
 function setStage(next:Stage){stage=next;root.dataset.stage=stage;scene.dataset.cupcakeMissionComplete=String(stage==='complete');render()}
 function render(){root.dataset.stage=stage;root.hidden=!active||stage==='dormant'||stage==='complete';question.hidden=stage!=='question';tool.hidden=stage!=='tool';instruction.hidden=controls.hidden=stage!=='scraping';canvas.hidden=body.hidden=stage==='panic'||stage==='fleeing';angry.hidden=stage!=='panic';rear.hidden=stage!=='fleeing';if(stage!=='scraping')held.hidden=true}
 function after(ms:number,fn:()=>void){clearTimeout(timer);const token=epoch;timer=window.setTimeout(()=>{timer=0;if(active&&!disposed&&epoch===token)fn()},ms)}
 function animate(node:HTMLElement,frames:Keyframe[],ms:number,done?:()=>void){const token=epoch,a=node.animate(frames,{duration:reduced.matches?0:ms,easing:'ease-in-out',fill:'both'});animations.add(a);void a.finished.then(()=>{if(!active||disposed||epoch!==token)return;done?.();animations.delete(a);a.cancel()}).catch(()=>animations.delete(a));return a}
 function load(){return loaded??=(async()=>{await Promise.all([cream.decode(),...[...root.querySelectorAll('img')].map(img=>img.decode())]);context.drawImage(cream,0,0);const mask=document.createElement('canvas');mask.width=202;mask.height=159;const ctx=mask.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(cream,0,0,202,159);const pixels=ctx.getImageData(0,0,202,159).data,alpha=new Uint8Array(202*159);for(let i=0;i<alpha.length;i++)alpha[i]=pixels[i*4+3]!;coverage=new CreamCoverage(202,159,alpha)})().catch(error=>{loaded=undefined;throw error})}
 const acceptClick=()=>{const now=performance.now();if(now-lastInput<350)return false;lastInput=now;return true}
 function move(point:Point|null,erase:boolean){
  if(!active||stage!=='scraping'||!point){scrapeSound.stop();last=undefined;held.hidden=true;return}
  // Tip of the blade in the original 247×205 image, not its handle or center.
  held.hidden=false;held.style.left=point.x+'px';held.style.top=point.y+'px'
  if(!erase){scrapeSound.stop();last=undefined;return}
  const r=canvas.getBoundingClientRect(),p={x:(point.x-r.left)/r.width*805,y:(point.y-r.top)/r.height*634}
  if(p.x<0||p.y<0||p.x>805||p.y>634){scrapeSound.stop();last=undefined;return}
  const from=last??p;last=p;if(Math.hypot(p.x-from.x,p.y-from.y)<1.5){scrapeSound.stop();return}
  const radius=42
  context.save();context.globalCompositeOperation='destination-out';context.lineCap='round';context.lineJoin='round';context.lineWidth=radius*2;context.beginPath();context.moveTo(from.x,from.y);context.lineTo(p.x,p.y);context.stroke();context.restore()
  const before=coverage!.fraction
  const fraction=coverage!.erase(from.x/805*202,from.y/634*159,p.x/805*202,p.y/634*159,radius/805*202)
  progress.value=`${Math.min(100,Math.floor(fraction*100))}%`;root.dataset.progress=String(fraction)
  if(fraction>=.95)finishCream();else if(fraction>before)scrapeSound.stroke();else scrapeSound.stop()
 }
 function beginInput(){scrapeSound.stop();last=undefined;held.hidden=true;tracker.beginInteraction(point=>{if(mode==='hand')move(point,true)});status.textContent=mode==='mouse'?'마우스를 누른 채 크림 위를 드래그해주세요.':'카메라를 허용한 뒤 검지를 보여주세요. 마우스로도 테스트할 수 있어요.'}
 function startScraping(){if(stage!=='tool'||tool.disabled||!acceptClick())return;panicSound.unlock();scrapeSound.unlock();setStage('scraping');mode='hand';beginInput();tracker.startInteractionTracking()}
 function finishCream(){if(stage!=='scraping')return;scrapeSound.suspend();context.clearRect(0,0,805,634);last=undefined;drag=undefined;tracker.endInteraction();setStage('panic');panicSound.play();runPanic()}
 function runPanic(){animate(character,[{transform:'scale(1)'},{transform:'translateY(-10px) rotate(-3deg) scale(.88,1.16)',offset:.16},{transform:'translateY(5px) rotate(3deg) scale(1.15,.86)',offset:.32},{transform:'translateY(-12px) rotate(-3deg) scale(.88,1.16)',offset:.5},{transform:'translateY(5px) rotate(3deg) scale(1.15,.86)',offset:.67},{transform:'translateY(-8px) scale(.93,1.1)',offset:.83},{transform:'scale(1)'}],1800,()=>{setStage('fleeing');runFlee()})}
 const finalPose=()=>matchMedia('(max-aspect-ratio:4/5)').matches?{top:'50%',width:'73%'}:{top:'53%',width:'39%'}
 function runFlee(){panicSound.flee();animate(character,[{transform:'scaleX(.96)'},{transform:'scaleX(.72)'},{transform:'scaleX(1)'}],180,()=>{root.classList.add('is-fleeing');animate(position,[{left:'50%',...finalPose(),opacity:1},{left:'65%',top:'34%',width:'6%',opacity:0}],1750,()=>{root.classList.remove('is-fleeing');panicSound.stop();setStage('complete');scene.dataset.cupcakeMissionActive='false';root.hidden=true;onBusy(false);scene.dispatchEvent(new CustomEvent('backyard:cupcake-complete'))})})}
 function runStage(){render();if(stage==='tool')tool.disabled=false;if(stage==='growing'){const tiny=origin,parent=get<HTMLElement>('.cupcake-stage').getBoundingClientRect();const x=tiny?(tiny.left+tiny.width*.9-parent.left)/parent.width*100:62,y=tiny?(tiny.top+tiny.height*.35-parent.top)/parent.height*100:44;animate(position,[{left:x+'%',top:y+'%',width:'6%',opacity:.8},{left:'50%',...finalPose(),opacity:1}],850,()=>{setStage('waiting');after(1000,()=>setStage('question'))})}else if(stage==='waiting')after(1000,()=>setStage('question'));else if(stage==='scraping')beginInput();else if(stage==='panic')runPanic();else if(stage==='fleeing')runFlee()}
 function activate(){if(active||disposed||stage==='dormant'||stage==='complete'||scene.dataset.locationId!=='backyard')return;active=true;const token=++epoch;scene.dataset.cupcakeMissionActive='true';onBusy(true);void load().then(()=>{if(active&&token===epoch)runStage()}).catch(()=>{if(active){status.textContent='미션 이미지를 불러오지 못했어요. 다른 구역에 갔다가 다시 시도해주세요.';controls.hidden=false}})}
 function deactivate(){scrapeSound.suspend();panicSound.stop();if(!active)return;active=false;++epoch;clearTimeout(timer);timer=0;animations.forEach(a=>a.cancel());animations.clear();root.classList.remove('is-fleeing');last=undefined;drag=undefined;tracker.endInteraction();root.hidden=true;scene.dataset.cupcakeMissionActive='false'}
 question.addEventListener('click',event=>{event.stopPropagation();if(stage!=='question'||!acceptClick())return;setStage('tool');tool.disabled=true;animate(tool,[{transform:'translate(-50%,calc(-50% + 45px)) scale(.7)',opacity:0},{transform:'translate(-50%,calc(-50% - 18px)) scale(1.06)',opacity:1,offset:.6},{transform:'translate(-50%,-50%) scale(1)',opacity:1}],650,()=>{tool.disabled=false;lastInput=performance.now()})},{signal:events.signal})
 tool.addEventListener('click',event=>{event.stopPropagation();startScraping()},{signal:events.signal})
 get<HTMLButtonElement>('.cupcake-camera').addEventListener('click',()=>{if(stage!=='scraping')return;scrapeSound.stop();scrapeSound.unlock();mode='hand';last=undefined;tracker.startInteractionTracking()},{signal:events.signal})
 get<HTMLButtonElement>('.cupcake-camera-off').addEventListener('click',()=>{if(stage!=='scraping')return;tracker.endInteraction();beginInput();mode='mouse';status.textContent='카메라를 껐어요. 마우스를 누르고 드래그해 긁을 수 있어요.'},{signal:events.signal})
 get<HTMLButtonElement>('.cupcake-mouse').addEventListener('click',()=>{if(stage!=='scraping')return;tracker.endInteraction();beginInput();mode='mouse';status.textContent='마우스를 누른 채 크림 위를 드래그해주세요.'},{signal:events.signal})
 root.addEventListener('pointerdown',()=>{if(active){panicSound.unlock();scrapeSound.unlock()}},{signal:events.signal,capture:true})
 root.addEventListener('pointerdown',e=>{if(stage!=='scraping'||(e.target as Element).closest('button,.cupcake-controls'))return;mode='mouse';drag=e.pointerId;last=undefined;root.setPointerCapture(e.pointerId);move({x:e.clientX,y:e.clientY},true);e.preventDefault()},{signal:events.signal})
 root.addEventListener('pointermove',e=>{if(stage==='scraping'&&mode==='mouse')move({x:e.clientX,y:e.clientY},drag===e.pointerId)},{signal:events.signal})
 const release=()=>{scrapeSound.stop();drag=undefined;last=undefined};root.addEventListener('pointerup',release,{signal:events.signal});root.addEventListener('pointercancel',release,{signal:events.signal});root.addEventListener('lostpointercapture',release,{signal:events.signal})
 root.addEventListener('click',e=>e.stopPropagation(),{signal:events.signal})
 scene.addEventListener('capture:tracking',()=>{if(active&&stage==='scraping'&&mode==='hand')status.textContent=tracker.trackingStatus().message},{signal:events.signal})
 window.addEventListener('resize',()=>{scrapeSound.stop();last=undefined},{signal:events.signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)deactivate();else if(scene.dataset.locationId==='backyard'&&!scene.closest('[hidden]')&&!scene.querySelector<HTMLElement>('.hunt-hud')?.inert)activate()},{signal:events.signal})
 window.addEventListener('pagehide',deactivate,{signal:events.signal})
 return{start(source?:typeof origin){if(stage!=='dormant')return;origin=source;setStage('growing');activate()},activate,deactivate,isBusy:()=>active&&stage!=='complete'&&stage!=='dormant',hasStarted:()=>stage!=='dormant',dispose(){disposed=true;deactivate();events.abort();root.remove()}}
}
