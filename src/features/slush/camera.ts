import SlushVisionWorker from './vision.worker?worker&inline'
import { FistCycle, MouthCycle } from './gestures'
import type { HandSample } from './gestures'
import { RainbowSilhouette } from './rainbow'
export type DrinkMode='mouth'|'hand'|'mouse'
type Options={onSip:()=>void;onStatus:(message:string)=>void;onMode:(mode:DrinkMode)=>void}

/** One stream, one worker, at most one in-flight frame for all three tasks. */
export function mountSlushCamera(scene:HTMLElement,options:Options){
 const get=<T extends HTMLElement>(s:string)=>scene.querySelector<T>(s)!
 const video=get<HTMLVideoElement>('.slush-camera-video'),canvas=get<HTMLCanvasElement>('.slush-rainbow')
 const window=get<HTMLElement>('.slush-camera-window'),placeholder=get<HTMLElement>('.slush-camera-placeholder')
 const start=get<HTMLButtonElement>('.slush-camera-start'),stopButton=get<HTMLButtonElement>('.slush-camera-stop'),recalibrate=get<HTMLButtonElement>('.slush-recalibrate')
 const modes=[...scene.querySelectorAll<HTMLButtonElement>('[data-drink-mode]')]
 const debug=get<HTMLElement>('.slush-debug'),value=get<HTMLOutputElement>('.slush-debug-value'),sensitivity=get<HTMLInputElement>('.slush-sensitivity')
 const mouth=new MouthCycle(),fist=new FistCycle(),rainbow=new RainbowSilhouette(canvas),events=new AbortController()
 const input=document.createElement('canvas');input.width=input.height=320
 const context=input.getContext('2d',{willReadFrequently:true})!
 let mode:DrinkMode='mouth',state:'off'|'loading'|'running'='off',active=false,disposed=false,canDrink=true
 let stream:MediaStream|undefined,worker:Worker|undefined,session=0,epoch=0,frame=0,timeout=0
 let busy=false,lastVideo=-1,lastSent=0,lastResult=0,interval=85,finaleStart:number|null=null,hasMask=false,lastStatus=''
 debug.hidden=!new URLSearchParams(location.search).has('slushDebug')
 function say(message:string){if(message!==lastStatus){lastStatus=message;options.onStatus(message)}}
 function sync(){
  scene.dataset.camera=state;scene.dataset.drinkMode=mode
  modes.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.drinkMode===mode)))
  start.hidden=state!=='off';stopButton.hidden=state==='off'
  recalibrate.disabled=state!=='running'||mode!=='mouth'||!canDrink
  window.dataset.live=String(!!stream);placeholder.hidden=!!stream
 }
 function clearFinale(){finaleStart=null;hasMask=false;rainbow.reset();canvas.hidden=true;window.classList.remove('is-charged');scene.dataset.finale='false'}
 function stop(message='카메라를 껐어요. 다시 시작하거나 마우스로 테스트할 수 있어요.'){
  session++;epoch++;clearTimeout(timeout);cancelAnimationFrame(frame);frame=0
  worker?.terminate();worker=undefined;stream?.getTracks().forEach(track=>track.stop());stream=undefined
  video.pause();video.srcObject=null;video.hidden=true;state='off';busy=false;lastVideo=-1;lastResult=0
  mouth.lost();fist.reset();clearFinale();sync();say(message)
 }
 function setMode(next:DrinkMode){
  if(!active||disposed)return
  mode=next;epoch++;mouth.resetCycle();fist.reset();lastResult=performance.now();options.onMode(mode);sync()
  if(mode==='mouse')say('파우치를 클릭한 채 위아래로 왕복해 마셔보세요.')
  else if(state==='off')say('카메라 시작을 눌러주세요. 얼굴과 어깨를 원 안에 맞춰주세요.')
  else if(mode==='hand')say('주먹을 쥐고 위아래로 충분히 왕복해주세요.')
  else say(mouth.phase==='ready'?'입을 다문 상태부터 시작해주세요.':'입 보정을 시작합니다. 입을 편하게 다물어주세요.')
 }
 async function startCamera(){
  if(!active||disposed||state!=='off')return
  if(mode==='mouse')setMode('mouth')
  const token=++session;state='loading';sync();say('카메라 권한을 확인하고 있어요…')
  try{
   if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('secure')
   const acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}})
   if(token!==session||!active){acquired.getTracks().forEach(track=>track.stop());return}
   stream=acquired;video.srcObject=stream;video.hidden=false;sync()
   for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(token===session)stop('카메라 연결이 끊겼어요. 연결을 확인하고 다시 시작해주세요.')},{once:true})
   await video.play();if(token!==session)return
   say('입·사람 인식 모델을 불러오는 중이에요…')
   mouth.recalibrate();fist.reset();lastVideo=-1;lastSent=0;interval=85
   const tracker=new SlushVisionWorker();worker=tracker
   timeout=globalThis.setTimeout(()=>{if(token===session)stop('모델을 불러오지 못했어요. 연결을 확인해 다시 시작하거나 마우스 테스트를 선택해주세요.')},45000)
   tracker.onerror=()=>{if(token===session)stop('인식 작업이 중단됐어요. 카메라를 다시 시작하거나 마우스로 테스트해주세요.')}
   tracker.onmessage=event=>{
    if(token!==session||!active)return
    const data=event.data
    if(data.type==='ready'){
     clearTimeout(timeout);state='running';lastResult=performance.now();sync()
     say(mode==='mouth'?'보정 1/2 · 입을 편하게 다물고 잠시 유지해주세요.':'주먹을 쥐고 위아래로 왕복해주세요.')
     frame=requestAnimationFrame(loop)
    }else if(data.type==='frame-error'){
     busy=false;mouth.lost();fist.reset()
     if(data.epoch===epoch)say('동작을 읽지 못했어요. 원 안에 맞추거나 다시 보정해주세요. 반복되면 마우스 테스트를 선택해주세요.')
    }else if(data.type==='result'){
     busy=false
     if(data.epoch!==epoch||data.mode!==mode||!active)return
     const now=performance.now();lastResult=now
     interval=Math.max(85,Math.min(280,data.elapsed*1.35))
     if(data.mask){rainbow.accept(data.mask,data.width,data.height);hasMask=true}
     if(finaleStart!==null||!canDrink)return
     if(now-data.timestamp>700){mouth.lost();fist.reset();say('인식이 느려요. 조명을 밝게 하거나 마우스 테스트를 선택해주세요.');return}
     if(mode==='mouth'){
      if(data.mouth==null){mouth.lost();say('얼굴을 원 안에 맞춰주세요.');return}
      const sip=mouth.update(data.mouth,now)
      value.value=`입 ${mouth.value.toFixed(3)} · 열림 ${mouth.openThreshold.toFixed(3)} · 닫힘 ${mouth.closeThreshold.toFixed(3)}`
      scene.dataset.calibration=mouth.phase;scene.dataset.mouthStage=mouth.stageName
      if(sip)options.onSip()
      else if(mouth.phase==='closed')say('보정 1/2 · 입을 편하게 다물고 잠시 유지해주세요.')
      else if(mouth.phase==='open')say('보정 2/2 · 입을 편하게 크게 벌려 잠시 유지해주세요.')
      else if(mouth.stageName==='open')say('좋아요! 이제 입을 다물어주세요.')
      else if(mouth.stageName==='armed')say('입을 크게 열어 잠깐 유지한 뒤 닫아주세요.')
      else say('입을 다물고 잠깐 기다려주세요.')
     }else if(mode==='hand'){
      const sample=data.hand as HandSample|null
      if(fist.update(sample,now))options.onSip()
      else say(!sample?'손을 원 안에 보여주세요.':!sample.fist?'주먹을 쥐어주세요.':'주먹을 잡은 채 위아래로 크게 왕복해주세요.')
     }
    }
   }
   tracker.postMessage({type:'init',base:new URL('/',location.href).href})
  }catch(error){
   if(token!==session)return
   const e=error as Error
   stop(e.message==='secure'?'카메라는 HTTPS 또는 localhost에서 사용할 수 있어요. 마우스 테스트도 가능해요.':e.name==='NotAllowedError'?'카메라 권한이 거부됐어요. 브라우저에서 허용한 뒤 다시 시작하거나 마우스로 테스트해주세요.':e.name==='NotFoundError'?'카메라를 찾지 못했어요. 연결 후 다시 시작하거나 마우스로 테스트해주세요.':'카메라를 열지 못했어요. 다른 앱의 사용 여부를 확인하거나 마우스로 테스트해주세요.')
  }
 }
 function loop(now:number){
  frame=0;if(!active||disposed||state!=='running')return
  if(finaleStart!==null){
   const elapsed=now-finaleStart
   if(elapsed>=3000){clearFinale();say('충전 완료! Retry로 다시 마실 수 있어요.')}
   else{rainbow.draw(elapsed);canvas.hidden=!hasMask}
  }
  const need=finaleStart!==null||canDrink&&mode!=='mouse'
  if(need&&lastResult&&now-lastResult>450){mouth.lost();fist.reset()}
  const every=finaleStart!==null?Math.max(140,interval):interval
  if(need&&!busy&&video.readyState>=2&&video.currentTime!==lastVideo&&now-lastSent>=every){
   lastVideo=video.currentTime;lastSent=now
   const side=Math.min(video.videoWidth,video.videoHeight)
   context.drawImage(video,(video.videoWidth-side)/2,(video.videoHeight-side)/2,side,side,0,0,320,320)
   const pixels=context.getImageData(104,80,112,112).data
   let brightness=0;for(let i=0;i<pixels.length;i+=64)brightness+=pixels[i]!*.2126+pixels[i+1]!*.7152+pixels[i+2]!*.0722
   brightness/=pixels.length/64
   if(brightness<24&&finaleStart===null){mouth.lost();fist.reset();lastResult=now;say('화면이 너무 어두워요. 얼굴과 손 앞의 조명을 확인해주세요.')}
   else{
    busy=true;const token=session,generation=epoch,currentMode=mode,finale=finaleStart!==null
    void createImageBitmap(input).then(bitmap=>{
     if(token!==session||!worker||!active){bitmap.close();return}
     worker.postMessage({type:'frame',frame:bitmap,timestamp:now,mode:currentMode,epoch:generation,finale},[bitmap])
    }).catch(()=>{if(token===session){busy=false;mouth.lost();fist.reset()}})
   }
  }
  frame=requestAnimationFrame(loop)
 }
 start.addEventListener('click',event=>{event.stopPropagation();void startCamera()},{signal:events.signal})
 stopButton.addEventListener('click',()=>stop(),{signal:events.signal})
 modes.forEach(button=>button.addEventListener('click',()=>setMode(button.dataset.drinkMode as DrinkMode),{signal:events.signal}))
 recalibrate.addEventListener('click',()=>{if(state==='running'&&mode==='mouth'&&canDrink){epoch++;mouth.recalibrate();say('다시 보정합니다. 입을 편하게 다물어주세요.')}},{signal:events.signal})
 sensitivity.addEventListener('input',()=>{mouth.sensitivity=Number(sensitivity.value);mouth.resetCycle()},{signal:events.signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&state!=='off')stop('화면을 벗어나 카메라를 껐어요. 다시 시작해주세요.')},{signal:events.signal})
 globalThis.addEventListener('pagehide',()=>stop(),{signal:events.signal})
 sync()
 return{
  get mode(){return mode},
  open(complete:boolean){active=true;canDrink=!complete;sync();options.onMode(mode)},
  close(){active=false;stop();},
  reset(){clearFinale();canDrink=true;epoch++;mouth.resetCycle();fist.reset();sync()},
  celebrate(){canDrink=false;epoch++;mouth.resetCycle();fist.reset();sync();if(state==='running'){clearFinale();finaleStart=performance.now();window.classList.add('is-charged');scene.dataset.finale='true'}},
  dispose(){disposed=true;active=false;stop();events.abort()},
 }
}
