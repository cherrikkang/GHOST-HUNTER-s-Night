import './style.css'
import TrackerWorker from './tracker.worker?worker&inline'
import { DrinkingMotion } from './gesture'
import type { HandSample } from './gesture'
import { SlushPouch } from './pouch'

type Options={onBeforeClose:()=>void;onClosed:(complete:boolean)=>void}
const KEY='ghost-hunters-night:slush:v1'
function savedAmount(){try{const n=Number(sessionStorage.getItem(KEY));return Number.isInteger(n)&&n>=0&&n<=10?n:0}catch{return 0}}

export function mountSlush(host:HTMLElement,options:Options){
  const events=new AbortController(),motion=new DrinkingMotion()
  host.innerHTML=`<section class="slush-detail" role="dialog" aria-modal="true" aria-label="슬러시 마시기" data-state="closed">
    <img class="slush-background" src="/todo/background.png" alt="" draggable="false">
    <div class="slush-composition">
      <div class="slush-pouch-position"><div class="slush-pouch-feedback"><canvas class="slush-pouch" width="1053" height="1743" role="img" aria-label="가득 찬 슬러시 파우치"></canvas></div></div>
      <img class="slush-prompt" src="/slush/prompt.png" alt="Make a fist and shake it up and down to chug your energy drink!" draggable="false">
      <button class="slush-back" type="button" aria-label="Back — 투두리스트로 돌아가기" disabled><img src="/todo/back.png" alt="" draggable="false"></button>
      <div class="slush-controls"><button class="slush-start" type="button">카메라 시작</button><button class="slush-stop" type="button" hidden>카메라 끄기</button><p class="slush-state" role="status" aria-live="polite">주먹을 쥐고 위아래로 흔들어주세요.</p><p class="slush-progress"></p><p class="slush-privacy">영상은 표시·저장·전송하지 않아요.</p></div>
      <p class="slush-complete" role="status" hidden>ENERGY CHARGED!</p>
    </div><video class="slush-video" muted playsinline aria-hidden="true" tabindex="-1"></video>
  </section>`
  const find=<T extends HTMLElement>(selector:string)=>host.querySelector<T>(selector)!
  const scene=find<HTMLElement>('.slush-detail'),canvas=find<HTMLCanvasElement>('.slush-pouch'),pouch=new SlushPouch(canvas)
  const back=find<HTMLButtonElement>('.slush-back'),start=find<HTMLButtonElement>('.slush-start'),stop=find<HTMLButtonElement>('.slush-stop'),video=find<HTMLVideoElement>('.slush-video')
  const status=find<HTMLElement>('.slush-state'),progress=find<HTMLElement>('.slush-progress'),complete=find<HTMLElement>('.slush-complete'),feedback=find<HTMLElement>('.slush-pouch-feedback')
  let drinks=savedAmount(),remaining=1-drinks/10
  let state:'closed'|'opening'|'open'|'closing'='closed',disposed=false,opening:Promise<void>|undefined,fadeAnimation:Animation|undefined,bounce:Animation|undefined
  let camera:'off'|'loading'|'running'='off',worker:Worker|undefined,stream:MediaStream|undefined,epoch=0,raf=0,lastVideo=-1,lastSent=0,lastResult=0,busy=false,timer=0,rejectReady:((e:Error)=>void)|undefined,lastDraw=0,lastTick=0
  const say=(text:string)=>{if(status.textContent!==text)status.textContent=text}
  const updateUI=()=>{
    scene.dataset.drinks=String(drinks);scene.dataset.remaining=String(10-drinks)
    progress.textContent=`${(10-drinks)*10}% 남음 · ${drinks}/10회`
    complete.hidden=drinks<10;start.disabled=drinks>=10||!pouch.canDrain
    canvas.setAttribute('aria-label',`슬러시 ${(10-drinks)*10}% 남음`)
    if(drinks>=10)say('다 마셨어요! Back으로 투두리스트에 돌아가세요.')
  }
  const stopCamera=()=>{
    epoch++;camera='off';scene.dataset.camera='off';clearTimeout(timer);rejectReady?.(Error('cancelled'));rejectReady=undefined
    worker?.terminate();worker=undefined;stream?.getTracks().forEach(t=>t.stop());stream=undefined
    video.pause();video.srcObject=null;motion.reset();busy=false;lastResult=0;lastVideo=-1
    start.hidden=false;stop.hidden=true;start.disabled=drinks>=10||!pouch.canDrain
  }
  function drink(){
    if(state!=='open'||drinks>=10)return
    drinks++;try{sessionStorage.setItem(KEY,String(drinks))}catch{/* In-memory state remains available. */}
    updateUI();bounce?.cancel()
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)bounce=feedback.animate([{transform:'translateY(0)'},{transform:'translateY(-5px)'},{transform:'translateY(3px)'},{transform:'translateY(0)'}],{duration:260,easing:'ease-out'})
    if(drinks===10)stopCamera()
    else say('한 모금! 주먹을 위아래로 한 번 더 왕복해주세요.')
  }
  function tick(now:number){
    if(disposed||state==='closed')return
    const dt=Math.min((now-lastTick)/1000,.05);lastTick=now
    const target=1-drinks/10
    if(Math.abs(remaining-target)>.0001){remaining+=(target-remaining)*(1-Math.exp(-dt*10));pouch.draw(remaining);lastDraw=now}
    else if(now-lastDraw>1000){remaining=target;pouch.draw(remaining);lastDraw=now}
    if(camera==='running'&&state==='open'){
      if(lastResult&&now-lastResult>300){motion.reset();say('손을 보여주세요. 남은 양은 그대로 유지돼요.')}
      if(worker&&!busy&&video.readyState>=2&&video.currentTime!==lastVideo&&now-lastSent>=45){
        busy=true;lastVideo=video.currentTime;lastSent=now;const token=epoch
        void createImageBitmap(video).then(frame=>{if(token!==epoch||!worker){frame.close();return}worker.postMessage({type:'frame',frame,timestamp:now},[frame])}).catch(()=>{if(token===epoch)busy=false})
      }
    }
    raf=requestAnimationFrame(tick)
  }
  async function startCamera(){
    if(state!=='open'||camera!=='off'||drinks>=10||!pouch.canDrain)return
    stopCamera();camera='loading';scene.dataset.camera='loading';start.disabled=true;stop.hidden=false;const token=epoch
    say('카메라 권한을 확인하고 있어요…');let stage='camera'
    try{
      if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('secure')
      const acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}})
      if(token!==epoch||state!=='open'){acquired.getTracks().forEach(t=>t.stop());return}
      stream=acquired;video.srcObject=stream;await video.play();if(token!==epoch)return
      stage='model';say('손 인식 모델을 불러오는 중이에요…')
      const tracker=new TrackerWorker();worker=tracker
      await new Promise<void>((resolve,reject)=>{
        rejectReady=reject;timer=window.setTimeout(()=>reject(Error('timeout')),45000)
        const failure=()=>{if(token!==epoch)return;if(camera==='loading')reject(Error('model'));else{stopCamera();say('손 인식이 중단됐어요. 카메라 시작으로 재시도해주세요.')}}
        tracker.onerror=failure
        tracker.onmessage=event=>{
          if(token!==epoch)return
          const data=event.data
          if(data.type==='ready'){clearTimeout(timer);rejectReady=undefined;resolve()}
          else if(data.type==='error')failure()
          else if(data.type==='result'){
            busy=false;if(camera!=='running'||state!=='open')return
            const now=performance.now();lastResult=now
            if(now-data.timestamp>250){motion.reset();return}
            const result=motion.update(data as HandSample)
            if(!data.points.length)say('손을 보여주세요. 남은 양은 그대로 유지돼요.')
            else if(!result.fist)say('주먹을 쥔 상태로 위아래로 흔들어주세요.')
            else if(result.drink)drink()
            else if(!status.textContent?.startsWith('한 모금'))say('주먹을 위아래로 왕복해 마셔보세요.')
          }
        }
        tracker.postMessage({type:'init',base:new URL('/hand-tracking/',location.href).href})
      })
      if(token!==epoch||state!=='open')return
      stream?.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{if(token===epoch){stopCamera();say('카메라 연결이 종료됐어요. 연결 후 카메라 시작을 다시 눌러주세요.')}},{once:true}))
      camera='running';scene.dataset.camera='running';start.hidden=true;start.disabled=false;lastResult=performance.now();say('주먹을 쥔 상태로 위아래로 흔들어주세요.')
    }catch(error){
      if(token!==epoch)return
      const e=error as Error;stopCamera()
      say(e.message==='secure'?'카메라는 HTTPS 또는 localhost에서 사용할 수 있어요. 해당 주소에서 다시 시작해주세요.':e.name==='NotAllowedError'?'카메라 권한이 거부됐어요. 브라우저 설정에서 허용한 뒤 카메라 시작을 눌러주세요.':e.name==='NotFoundError'?'카메라가 없어요. 카메라 연결 후 다시 시작해주세요.':stage==='model'?'손 인식 모델을 불러오지 못했어요. 연결을 확인하고 다시 시작해주세요.':'카메라를 열지 못했어요. 다른 앱의 카메라 사용 여부를 확인하고 재시도해주세요.')
    }
  }
  const fade=async(from:number,to:number)=>{
    fadeAnimation=scene.animate([{opacity:from},{opacity:to}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:300,easing:'ease-in-out',fill:'both'})
    await fadeAnimation.finished.catch(()=>undefined);if(disposed)return
    scene.style.opacity=String(to);fadeAnimation.cancel();fadeAnimation=undefined
  }
  async function close(){
    if(state!=='open')return
    state='closing';scene.dataset.state=state;scene.inert=true;back.disabled=true;stopCamera();motion.reset();options.onBeforeClose()
    await fade(1,0);if(disposed)return
    state='closed';scene.dataset.state=state;host.hidden=true;cancelAnimationFrame(raf);bounce?.cancel();options.onClosed(drinks===10)
  }
  start.addEventListener('click',()=>void startCamera(),{signal:events.signal})
  stop.addEventListener('click',()=>{stopCamera();say('카메라를 껐어요. 남은 양은 유지돼요.')},{signal:events.signal})
  back.addEventListener('click',event=>{event.stopPropagation();void close()},{signal:events.signal})
  scene.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||state!=='open')return
    const buttons=[back,start,stop].filter(b=>!b.hidden&&!b.disabled)
    const index=buttons.indexOf(document.activeElement as HTMLButtonElement);event.preventDefault();buttons[(index+(event.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus()
  },{signal:events.signal})
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopCamera();if(state==='open'&&drinks<10)say('화면을 벗어나 카메라를 껐어요. 다시 시작해주세요.')}},{signal:events.signal})
  window.addEventListener('pagehide',()=>{stopCamera();cancelAnimationFrame(raf)},{signal:events.signal})
  const size=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width??0;if(width)back.style.setProperty('--hover-scale',String(1+3/width))});size.observe(back)
  updateUI()
  return {
    isComplete:()=>drinks===10,
    open():Promise<void>{
      if(disposed||state==='open')return Promise.resolve();if(state==='opening')return opening!
      state='opening';scene.dataset.state=state;scene.inert=true;back.disabled=true;stopCamera();updateUI()
      opening=(async()=>{
        try{
          await Promise.all([pouch.load(),...[...host.querySelectorAll('img')].map(img=>img.decode())]);if(disposed)return
          remaining=1-drinks/10;pouch.draw(remaining);updateUI();host.hidden=false;scene.style.opacity='0';lastTick=performance.now();raf=requestAnimationFrame(tick)
          await fade(0,1);if(disposed)return
          state='open';scene.dataset.state=state;scene.inert=false;back.disabled=false;back.focus({preventScroll:true})
          if(!pouch.canDrain)say('내용물 분리 이미지가 필요해요. 현재는 원본 미리보기예요.')
          else if(drinks<10)say('카메라 시작을 누르고, 주먹을 위아래로 흔들어주세요.')
        }catch(error){stopCamera();cancelAnimationFrame(raf);state='closed';scene.dataset.state=state;host.hidden=true;throw error}
      })();return opening
    },
    dispose(){disposed=true;stopCamera();cancelAnimationFrame(raf);fadeAnimation?.cancel();bounce?.cancel();events.abort();size.disconnect();host.replaceChildren()}
  }
}
