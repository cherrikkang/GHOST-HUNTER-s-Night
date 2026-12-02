import './my-room-capture.css'
import { captureProgress } from './progress'
import { sites, furniture, roomView } from './room-staging'
import CaptureWorker from './capture.worker?worker&inline'
import { ghostBounds, mirroredPoint, opaqueAt, overlaps } from './capture-geometry'
import type { Box, GhostPose, Point } from './capture-geometry'

type Ghost = GhostPose & { node:HTMLDivElement; born:number; phase:number; contact:number; caught:number|null; site:number; duration:number; group:HTMLDivElement; occluder:HTMLElement; expires:number }

/** Owned by the room shell. Activation never requests camera permission. */
export function mountMyRoomCapture(scene:HTMLElement) {
  const events=new AbortController()
  const layer=document.createElement('div')
  layer.className='room-capture-layer';layer.setAttribute('aria-hidden','true')
  scene.insertBefore(layer,scene.querySelector('.hunt-hud'))
  const foreground=document.createElement('div');foreground.className='room-furniture';foreground.hidden=true
  const pieces=furniture.map(poly=>{const img=document.createElement('img');img.src='/hunt/my-room.png';img.alt='';img.style.clipPath=`polygon(${poly.map(p=>`${p.x*100}% ${p.y*100}%`).join(',')})`;foreground.append(img);return img})
  layer.append(foreground)
  function alignFurniture(){const r=roomView();for(const img of pieces){Object.assign(img.style,{left:r.left+'px',top:r.top+'px',width:r.w+'px',height:r.h+'px'})}}

  const controls=document.createElement('section')
  controls.className='room-capture-controls';controls.hidden=true;controls.setAttribute('aria-label','My Room 손으로 유령 잡기')
  controls.innerHTML='<button class="room-capture-start" type="button">손으로 유령 잡기 시작</button><button class="room-capture-stop" type="button" hidden>핸드트래킹 종료</button><p class="room-capture-note">카메라 영상은 표시되지 않아요. 브라우저 안에서만 처리해요.</p><p class="room-capture-state" role="status" aria-live="polite"></p>'
  scene.append(controls)
  const start=controls.querySelector<HTMLButtonElement>('.room-capture-start')!,stop=controls.querySelector<HTMLButtonElement>('.room-capture-stop')!,message=controls.querySelector<HTMLElement>('.room-capture-state')!
  const video=document.createElement('video');video.className='room-capture-video';video.muted=true;video.playsInline=true;video.setAttribute('aria-hidden','true');video.tabIndex=-1;scene.append(video)
  const cursor=document.createElement('div');cursor.className='room-capture-aim';cursor.hidden=true;cursor.setAttribute('aria-hidden','true');scene.append(cursor)
  const image=new Image();image.src='/hunt/my-room-ghost.png'
  let alpha:Uint8Array|undefined, assetPromise:Promise<void>|undefined
  let active=false,disposed=false,ghosts:Ghost[]=[],replacements:number[]=[],animationFrame=0,lastTick=0
  let state:'off'|'loading'|'running'='off',worker:Worker|undefined,stream:MediaStream|undefined
  let session=0,busy=false,lastVideoTime=-1,lastSent=0,lastResult=0,modelTimeout=0,rejectReady:((reason:Error)=>void)|undefined
  let siteBag:number[]=[]
  let aim:Point|undefined,goal:Point|undefined
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  const say=(text:string)=>{if(message.textContent!==text)message.textContent=text}
  const loseHand=()=>{aim=goal=undefined;cursor.hidden=true;ghosts.forEach(ghost=>{ghost.contact=0})}

  function stopTracking() {
    session++;state='off';busy=false;clearTimeout(modelTimeout);rejectReady?.(Error('cancelled'));rejectReady=undefined
    worker?.terminate();worker=undefined
    stream?.getTracks().forEach(track=>track.stop());stream=undefined
    video.pause();video.srcObject=null;lastVideoTime=-1;lastResult=0;loseHand()
    start.hidden=false;start.disabled=false;stop.hidden=true
  }
  async function loadSprite() {
    if(alpha)return
    if(!assetPromise)assetPromise=(async()=>{
      await image.decode()
      const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
      const context=canvas.getContext('2d',{willReadFrequently:true})!
      context.drawImage(image,0,0)
      const data=context.getImageData(0,0,canvas.width,canvas.height).data
      alpha=new Uint8Array(canvas.width*canvas.height)
      for(let i=0;i<alpha.length;i++)alpha[i]=data[i*4+3]!
    })().catch(error=>{assetPromise=undefined;throw error})
    await assetPromise
  }
  function reserved():Box[] {
    return [...scene.querySelectorAll<HTMLElement>('.hunt-id,.hunt-counter,.hunt-logo,.hunt-detector,.hunt-todo,.hunt-location,.hunt-arrow,.room-capture-controls')].filter(node=>!node.hidden).map(node=>{
      const r=node.getBoundingClientRect();return {left:r.left-12,top:r.top-12,right:r.right+12,bottom:r.bottom+12}
    })
  }
  function spawn(now:number) {
    if(!active||!alpha||ghosts.length>=3||captureProgress.count>=captureProgress.target)return false
    const avoid=reserved(),w=innerWidth,h=innerHeight,r=roomView()
    if(!siteBag.length)siteBag=sites.map((_,i)=>i).sort(()=>Math.random()-.5)
    const candidates=[...new Set([...siteBag,...sites.map((_,i)=>i)])]
    for(let attempt=0;attempt<80;attempt++){
      const index=candidates[attempt%candidates.length]!,site=sites[index]!
      if(ghosts.some(g=>g.site===index&&g.caught===null))continue
      const size=Math.min(r.w*site.size,w*.13)
      const ghost:Ghost={group:document.createElement('div'),occluder:foreground.cloneNode(true) as HTMLElement,expires:now+10000+Math.random()*4000,site:index,duration:800+Math.random()*400,x:r.left+r.w*(site.x+(Math.random()-.5)*.012),y:r.top+r.h*(site.y+(w/h<.8&&index===0?.035:0)+(Math.random()-.5)*.008),width:size,height:size*image.naturalHeight/image.naturalWidth,rotation:site.rotation+(Math.random()-.5)*.12,flip:site.flip,node:document.createElement('div'),born:now,phase:Math.random()*Math.PI*2,contact:0,caught:null}
      const box=ghostBounds(ghost,11)
      if(box.left<14||box.top<14||box.right>w-14||box.bottom>h-14||avoid.some(r=>overlaps(box,r))||ghosts.some(other=>overlaps(box,ghostBounds(other,18))))continue
      ghost.node.className='room-ghost';ghost.node.style.width=`${ghost.width}px`;ghost.node.style.height=`${ghost.height}px`;ghost.node.style.opacity='0'
      siteBag=siteBag.filter(i=>i!==index)
      ghost.node.dataset.site=String(index)
      ghost.group.className='room-ghost-group';ghost.occluder.hidden=false;ghost.occluder.classList.add('room-ghost-occluder')
      const sprite=image.cloneNode() as HTMLImageElement;sprite.alt='';sprite.draggable=false;ghost.node.append(sprite);ghost.group.append(ghost.node,ghost.occluder);layer.insertBefore(ghost.group,foreground);ghosts.push(ghost);return true
    }
    return false
  }
  function poseAt(ghost:Ghost,now:number):GhostPose {
    const time=(now-ghost.born)/1000
    const r=roomView(),site=sites[ghost.site]!,t=Math.min(1,(now-ghost.born)/ghost.duration),remaining=Math.pow(1-t,3)
    return {...ghost,x:ghost.x+site.dx*r.w*remaining+(motion.matches?0:Math.sin(time*.8+ghost.phase)*4),y:ghost.y+site.dy*r.h*remaining+(motion.matches?0:Math.sin(time*1.05+ghost.phase)*7)}
  }
  function catchGhost(ghost:Ghost,now:number) {
    if(ghost.caught!==null||captureProgress.count>=captureProgress.target)return
    ghost.caught=now;ghost.contact=0;ghost.node.classList.add('is-captured')
    captureProgress.count++
    scene.dispatchEvent(new CustomEvent('capture:success',{bubbles:true,detail:{count:captureProgress.count}}))
    if(captureProgress.count===captureProgress.target){replacements=[];for(const other of ghosts)if(other.caught===null){other.caught=now;other.node.classList.add('is-captured')}stopTracking();controls.hidden=true}
    else replacements.push(now+2000+Math.random()*2000)
    say('유령을 잡았어요! 다른 유령에 검지를 가져가세요.')
  }
  function consumeResult(tip:Point|null,timestamp:number) {
    const now=performance.now();lastResult=now
    if(!tip||now-timestamp>300||!Number.isFinite(tip.x)||!Number.isFinite(tip.y)){
      loseHand();say('손을 보여주세요. 검지 끝으로 유령에 닿아보세요.');return
    }
    const next=mirroredPoint(tip,innerWidth,innerHeight,video.videoWidth,video.videoHeight)
    if(next.x<0||next.x>innerWidth||next.y<0||next.y>innerHeight){loseHand();say('검지 끝을 화면 안으로 옮겨주세요.');return}
    if(!goal)say('검지 조준점을 유령 몸체에 잠깐 대세요.')
    goal=next;if(!aim)aim={...goal};cursor.hidden=false
  }
  function tick(now:number) {
    if(!active||disposed)return
    const dt=Math.min((now-lastTick)/1000,.05);lastTick=now
    if(state==='running'){
      if(lastResult&&now-lastResult>320){loseHand();say('손을 보여주세요. 검지 끝으로 유령에 닿아보세요.')}
      if(aim&&goal){
        const blend=1-Math.exp(-dt*20);aim.x+=(goal.x-aim.x)*blend;aim.y+=(goal.y-aim.y)*blend
        cursor.style.transform=`translate(${aim.x}px,${aim.y}px)`
      }
      if(!busy&&worker&&video.readyState>=2&&video.currentTime!==lastVideoTime&&now-lastSent>=50){
        busy=true;lastSent=now;lastVideoTime=video.currentTime;const token=session
        void createImageBitmap(video).then(frame=>{
          if(token!==session||!worker){frame.close();return}
          worker.postMessage({type:'frame',frame,timestamp:now},[frame])
        }).catch(()=>{if(token===session)busy=false})
      }
    }
    for(const ghost of ghosts){
      const pose=poseAt(ghost,now)
      ghost.node.style.transform=`translate(${pose.x-ghost.width/2}px,${pose.y-ghost.height/2}px) rotate(${ghost.rotation}rad) scaleX(${ghost.flip})`
      const progress=Math.min(1,(now-ghost.born)/ghost.duration)
      ghost.node.style.opacity=String(progress)
      ghost.occluder.style.opacity=String(Math.max(0,1-Math.max(0,progress-.55)/.45))
      ghost.occluder.hidden=progress>=1
      ghost.node.dataset.emerged=String(progress>=1)
      if(ghost.caught===null&&now>=ghost.expires&&captureProgress.count<captureProgress.target){ghost.caught=now;ghost.node.classList.add('is-departing');replacements.push(now+2000+Math.random()*2000)}
      if(ghost.caught!==null){if(now-ghost.caught>=300)ghost.group.remove();continue}
      const touching=state==='running'&&aim&&now-ghost.born>=ghost.duration&&alpha&&opaqueAt(aim,pose,alpha,image.naturalWidth,image.naturalHeight)
      if(touching){if(!ghost.contact)ghost.contact=now;if(now-ghost.contact>=150)catchGhost(ghost,now)}else ghost.contact=0
    }
    ghosts=ghosts.filter(ghost=>ghost.caught===null||now-ghost.caught<300)
    for(let i=replacements.length-1;i>=0;i--)if(now>=replacements[i]!){
      if(spawn(now))replacements.splice(i,1)
      else replacements[i]=now+500
    }
    animationFrame=requestAnimationFrame(tick)
  }
  function resetField() {
    ghosts.forEach(ghost=>ghost.group.remove());ghosts=[];replacements=[];loseHand()
    if(!active||!alpha||captureProgress.count>=captureProgress.target)return
    const now=performance.now();for(let i=0;i<3;i++)if(!spawn(now))replacements.push(now+500)
  }
  function deactivate() {
    foreground.hidden=true;active=false;cancelAnimationFrame(animationFrame);animationFrame=0
    stopTracking();ghosts.forEach(ghost=>ghost.group.remove());ghosts=[];replacements=[];controls.hidden=true;say('')
  }
  function activate() {
    if(active||disposed)return
    active=true;foreground.hidden=true;alignFurniture();controls.hidden=captureProgress.count>=captureProgress.target;lastTick=performance.now();animationFrame=requestAnimationFrame(tick)
    say('검지 끝이 유령에 닿으면 잡을 수 있어요.')
    void loadSprite().then(()=>{if(active&&!disposed)resetField()}).catch(()=>{if(active){start.disabled=true;say('유령 이미지를 불러오지 못했어요. 새로고침 후 다시 시도해주세요.')}})
  }
  async function startTracking() {
    if(!active||state!=='off'||captureProgress.count>=captureProgress.target)return
    stopTracking();state='loading';const token=session
    start.disabled=true;stop.hidden=false;say('카메라 권한을 확인하고 있어요…')
    let stage:'camera'|'model'='camera'
    try{
      if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('secure')
      const acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}})
      if(token!==session||!active){acquired.getTracks().forEach(track=>track.stop());return}
      stream=acquired;video.srcObject=stream;await video.play();if(token!==session)return
      stage='model';say('손 인식 모델을 불러오는 중이에요…')
      const tracker=new CaptureWorker();worker=tracker
      await new Promise<void>((resolve,reject)=>{
        rejectReady=reject;modelTimeout=window.setTimeout(()=>reject(Error('timeout')),45000)
        const fail=()=>{
          if(token!==session)return
          if(state==='loading')reject(Error('model'))
          else{stopTracking();say('손 인식이 중단됐어요. 시작 버튼을 눌러 다시 시도해주세요.')}
        }
        tracker.onerror=fail
        tracker.onmessage=event=>{
          if(token!==session)return
          const data=event.data
          if(data.type==='ready'){clearTimeout(modelTimeout);rejectReady=undefined;resolve()}
          else if(data.type==='result'){busy=false;if(state==='running')consumeResult(data.tip,data.timestamp)}
          else if(data.type==='error')fail()
        }
        tracker.postMessage({type:'init',base:new URL('/hand-tracking/',location.href).href})
      })
      if(token!==session||!active)return
      stream?.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{
        if(token===session){stopTracking();say('카메라 연결이 끊겼어요. 연결을 확인하고 시작 버튼을 다시 눌러주세요.')}
      },{once:true}))
      state='running';start.hidden=true;start.disabled=false;lastResult=performance.now();say('손을 보여주세요. 검지 끝으로 유령에 닿아보세요.')
    }catch(error){
      if(token!==session)return
      const e=error as Error;stopTracking()
      say(e.message==='secure'?'카메라는 HTTPS 또는 localhost에서 사용할 수 있어요. 해당 주소에서 다시 시작해주세요.':e.name==='NotAllowedError'?'카메라 권한이 거부됐어요. 브라우저 설정에서 허용한 뒤 시작 버튼을 다시 눌러주세요.':e.name==='NotFoundError'?'카메라가 없어요. 카메라 연결 후 시작 버튼을 다시 눌러주세요.':stage==='model'?'손 인식 모델 로딩에 실패했어요. 연결을 확인하고 시작 버튼을 다시 눌러주세요.':'카메라를 열지 못했어요. 다른 앱의 사용 여부와 연결을 확인한 뒤 다시 시작해주세요.')
    }
  }
  start.addEventListener('click',event=>{event.stopPropagation();void startTracking()},{signal:events.signal})
  stop.addEventListener('click',event=>{event.stopPropagation();stopTracking();say('핸드트래킹을 종료했어요. 시작 버튼으로 다시 켤 수 있어요.')},{signal:events.signal})
  window.addEventListener('resize',()=>{alignFurniture();if(active)resetField()},{signal:events.signal})
  // Error/help text can change panel height; keep existing ghosts out of its new bounds.
  const layoutObserver=new ResizeObserver(()=>{
    if(!active)return
    const avoid=reserved(),now=performance.now()
    ghosts=ghosts.filter(ghost=>{
      if(ghost.caught!==null||!avoid.some(box=>overlaps(ghostBounds(ghost,11),box)))return true
      ghost.group.remove();replacements.push(now);return false
    })
  })
  scene.querySelectorAll('.hunt-id,.hunt-counter,.hunt-logo,.hunt-detector,.hunt-todo,.hunt-location,.hunt-arrow,.room-capture-controls').forEach(node=>layoutObserver.observe(node))
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){deactivate()}
    else if(scene.dataset.locationId==='my-room'&&scene.classList.contains('hunt--visible')&&!scene.closest('[hidden]')&&!scene.querySelector<HTMLElement>('.hunt-hud')?.inert){activate()}
  },{signal:events.signal})
  window.addEventListener('pagehide',deactivate,{signal:events.signal})
  window.addEventListener('pageshow',event=>{if(event.persisted&&scene.dataset.locationId==='my-room'&&!scene.closest('[hidden]')&&!scene.querySelector<HTMLElement>('.hunt-hud')?.inert)activate()},{signal:events.signal})
  return {activate,deactivate,dispose(){disposed=true;deactivate();layoutObserver.disconnect();events.abort();layer.remove();controls.remove();video.remove();cursor.remove()}}
}
