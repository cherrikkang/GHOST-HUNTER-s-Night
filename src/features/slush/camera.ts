import SlushVisionWorker from './vision.worker?worker'
import { MouthCycle } from './gestures'
import { RainbowSilhouette } from './rainbow'
type Options={onSip:()=>void;onStatus:(message:string)=>void;onFinale?:()=>void;onFinaleEnd?:()=>void}

/** One stream, one worker, at most one in-flight frame; skip busy frames and capture the newest video frame. */
export function mountSlushCamera(scene:HTMLElement,options:Options){
 const get=<T extends HTMLElement>(s:string)=>scene.querySelector<T>(s)!
 const video=get<HTMLVideoElement>('.slush-camera-video'),canvas=get<HTMLCanvasElement>('.slush-rainbow')
 const window=get<HTMLElement>('.slush-camera-window'),placeholder=get<HTMLElement>('.slush-camera-placeholder')
 const start=get<HTMLButtonElement>('.slush-camera-start'),stopButton=get<HTMLButtonElement>('.slush-camera-stop'),recalibrate=get<HTMLButtonElement>('.slush-recalibrate')
 const debug=get<HTMLElement>('.slush-debug'),value=get<HTMLOutputElement>('.slush-debug-value'),sensitivity=get<HTMLInputElement>('.slush-sensitivity')
 const mouth=new MouthCycle(),rainbow=new RainbowSilhouette(canvas),events=new AbortController()
 const input=document.createElement('canvas');input.width=input.height=320
 const context=input.getContext('2d',{willReadFrequently:true})!
 const mode='mouth'
 let state:'off'|'loading'|'running'='off',active=false,disposed=false,canDrink=true
 let stream:MediaStream|undefined,worker:Worker|undefined,session=0,epoch=0,frame=0,timeout=0
 let busy=false,lastVideo=-1,lastSent=0,lastResult=0,interval=33,finaleStart:number|null=null,hasMask=false,lastStatus=''
 debug.hidden=!new URLSearchParams(location.search).has('slushDebug')
 function say(message:string){if(message!==lastStatus){lastStatus=message;options.onStatus(message)}}
 function sync(){
  scene.dataset.camera=state;scene.dataset.drinkMode=mode
  start.hidden=state!=='off';stopButton.hidden=state==='off'
  recalibrate.disabled=state!=='running'||!canDrink
  window.dataset.live=String(!!stream);placeholder.hidden=!!stream
 }
 function clearFinale(){options.onFinaleEnd?.();finaleStart=null;hasMask=false;rainbow.reset();canvas.hidden=true;window.classList.remove('is-charged');scene.dataset.finale='false'}
 function stop(message='카메라를 껐어요. 다시 시작해주세요.'){
  session++;epoch++;clearTimeout(timeout);cancelAnimationFrame(frame);frame=0
  worker?.terminate();worker=undefined;stream?.getTracks().forEach(track=>track.stop());stream=undefined
  video.pause();video.srcObject=null;video.hidden=true;state='off';busy=false;lastVideo=-1;lastResult=0
  mouth.lost();clearFinale();sync();say(message)
 }
 async function startCamera(){
  if(!active||disposed||state!=='off')return
  const token=++session;state='loading';sync();say('카메라 권한을 확인하고 있어요…')
  try{
   if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('secure')
   const acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}})
   if(token!==session||!active){acquired.getTracks().forEach(track=>track.stop());return}
   stream=acquired;video.srcObject=stream;video.hidden=false;sync()
   for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(token===session)stop('카메라 연결이 끊겼어요. 연결을 확인하고 다시 시작해주세요.')},{once:true})
   await video.play();if(token!==session)return
   say('입 인식 모델을 불러오는 중이에요…')
   mouth.recalibrate();lastVideo=-1;lastSent=0;interval=33
   const tracker=new SlushVisionWorker();worker=tracker
   timeout=globalThis.setTimeout(()=>{if(token===session)stop('모델을 불러오지 못했어요. 연결을 확인해 다시 시작해주세요.')},45000)
   tracker.onerror=()=>{if(token===session)stop('인식 작업이 중단됐어요. 카메라를 다시 시작해주세요.')}
   tracker.onmessage=event=>{
    if(token!==session||!active)return
    const data=event.data
    if(data.type==='ready'){
     clearTimeout(timeout);state='running';lastResult=performance.now();sync()
     say('보정 1/2 · 입을 편하게 다물고 잠시 유지해주세요.')
     frame=requestAnimationFrame(loop)
    }else if(data.type==='error'){
     stop('입 인식 모델을 불러오지 못했어요. 연결을 확인하고 다시 시작해주세요.')
    }else if(data.type==='frame-error'){
     busy=false;mouth.lost()
     if(data.epoch===epoch)say('동작을 읽지 못했어요. 원 안에 맞추거나 다시 보정해주세요. 반복되면 카메라를 다시 시작해주세요.')
    }else if(data.type==='result'){
     busy=false
     if(data.maskError)say('사람 마스크를 불러오지 못했어요. 카메라를 다시 시작해주세요.')
     if(data.epoch!==epoch||data.mode!==mode||!active)return
     const now=performance.now();lastResult=now
     scene.dataset.inferenceMs=String(Math.round(data.elapsed))
     scene.dataset.frameAgeMs=String(Math.round(now-data.timestamp))
     if(data.mask){if(finaleStart!==null&&!hasMask)options.onFinale?.();rainbow.accept(data.mask,data.width,data.height);hasMask=true}
     if(finaleStart!==null||!canDrink)return
     if(now-data.timestamp>250){mouth.lost();say('인식이 느려요. 조명을 밝게 하거나 카메라를 다시 시작해주세요.');return}
     if(mode==='mouth'){
      if(data.mouth==null){mouth.lost();say('얼굴을 원 안에 맞춰주세요.');return}
      const sip=mouth.update(data.mouth,data.timestamp)
      value.value=`처리 ${Math.round(data.elapsed)}ms · 프레임 ${Math.round(now-data.timestamp)}ms · 입 ${mouth.value.toFixed(3)} · 열림 ${mouth.openThreshold.toFixed(3)} · 닫힘 ${mouth.closeThreshold.toFixed(3)}`
      scene.dataset.calibration=mouth.phase;scene.dataset.mouthStage=mouth.stageName
      if(sip)options.onSip()
      else if(mouth.phase==='closed')say('보정 1/2 · 입을 편하게 다물고 잠시 유지해주세요.')
      else if(mouth.phase==='open')say('보정 2/2 · 입을 편하게 크게 벌려 잠시 유지해주세요.')
      else if(mouth.stageName==='open')say('좋아요! 이제 입을 다물어주세요.')
      else if(mouth.stageName==='armed')say('입을 열었다 닫아주세요.')
      else say('입을 다물면 시작할 수 있어요.')
     }
    }
   }
   tracker.postMessage({type:'init',base:new URL('./',document.baseURI).href})
  }catch(error){
   if(token!==session)return
   const e=error as Error
   stop(e.message==='secure'?'카메라는 HTTPS 또는 localhost에서 사용할 수 있어요. HTTPS 주소에서 다시 시작해주세요.':e.name==='NotAllowedError'?'카메라 권한이 거부됐어요. 브라우저에서 허용한 뒤 다시 시작해주세요.':e.name==='NotFoundError'?'카메라를 찾지 못했어요. 연결 후 다시 시작해주세요.':'카메라를 열지 못했어요. 다른 앱의 사용 여부를 확인한 뒤 다시 시작해주세요.')
  }
 }
 function loop(now:number){
  frame=0;if(!active||disposed||state!=='running')return
  if(finaleStart!==null){
   const elapsed=now-finaleStart
   if(elapsed>=3000){clearFinale();say('충전 완료! Retry로 다시 마실 수 있어요.')}
   else{rainbow.draw(elapsed);canvas.hidden=!hasMask}
  }
  const need=finaleStart!==null||canDrink
  if(need&&lastResult&&now-lastResult>450){mouth.lost()}
  const every=finaleStart!==null?Math.max(140,interval):interval
  if(need&&!busy&&video.readyState>=2&&video.currentTime!==lastVideo&&now-lastSent>=every){
   lastVideo=video.currentTime;lastSent=now
   const side=Math.min(video.videoWidth,video.videoHeight)
   context.drawImage(video,(video.videoWidth-side)/2,(video.videoHeight-side)/2,side,side,0,0,320,320)
   const pixels=context.getImageData(104,80,112,112).data
   let brightness=0;for(let i=0;i<pixels.length;i+=64)brightness+=pixels[i]!*.2126+pixels[i+1]!*.7152+pixels[i+2]!*.0722
   brightness/=pixels.length/64
   if(brightness<24&&finaleStart===null){mouth.lost();lastResult=now;say('화면이 너무 어두워요. 얼굴 앞의 조명을 확인해주세요.')}
   else{
    busy=true;const token=session,generation=epoch,currentMode=mode,finale=finaleStart!==null
    void createImageBitmap(input).then(bitmap=>{
     if(token!==session||!worker||!active){bitmap.close();return}
     worker.postMessage({type:'frame',frame:bitmap,timestamp:now,mode:currentMode,epoch:generation,finale},[bitmap])
    }).catch(()=>{if(token===session){busy=false;mouth.lost()}})
   }
  }
  if(canDrink||finaleStart!==null)frame=requestAnimationFrame(loop)
 }
 start.addEventListener('click',event=>{event.stopPropagation();void startCamera()},{signal:events.signal})
 stopButton.addEventListener('click',()=>stop(),{signal:events.signal})
 recalibrate.addEventListener('click',()=>{if(state==='running'&&canDrink){epoch++;mouth.recalibrate();say('다시 보정합니다. 입을 편하게 다물어주세요.')}},{signal:events.signal})
 sensitivity.addEventListener('input',()=>{mouth.sensitivity=Number(sensitivity.value);mouth.resetCycle()},{signal:events.signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&state!=='off')stop('화면을 벗어나 카메라를 껐어요. 다시 시작해주세요.')},{signal:events.signal})
 globalThis.addEventListener('pagehide',()=>stop(),{signal:events.signal})
 sync()
 return{
  open(complete:boolean){active=true;canDrink=!complete;sync()},
  close(){active=false;stop();},
  reset(){clearFinale();canDrink=true;epoch++;mouth.resetCycle();sync();if(active&&state==='running'&&!frame)frame=requestAnimationFrame(loop)},
  celebrate(){canDrink=false;epoch++;mouth.resetCycle();sync();if(state==='running'){clearFinale();finaleStart=performance.now();window.classList.add('is-charged');scene.dataset.finale='true'}},
  dispose(){disposed=true;active=false;stop();events.abort()},
 }
}
