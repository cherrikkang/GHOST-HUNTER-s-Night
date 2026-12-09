import { mountWeaponView } from './weapon-view'
import './my-room-capture.css'
import { loadout } from '../../core/loadout'
import { createYoyoLasso } from './yoyo-lasso'
import { getCaptureProgress, hasRoomGhosts } from './progress'
import CaptureWorker from './capture.worker?worker&inline'
import { ghostBounds, mirroredPoint, opaqueAt, overlaps } from './capture-geometry'
import type { Box, GhostPose, Point } from './capture-geometry'

type Ghost = GhostPose & { node:HTMLDivElement; born:number; phase:number; contact:number; caught:number|null; id:string; lifecycle:'appearing'|'floating'|'capturing'|'captured'|'departing';captureStart?:number;frozen?:GhostPose;lasso?:ReturnType<typeof createYoyoLasso>; duration:number; expires:number;captureWeapon?:string;impacted?:boolean }

/** Owned by the room shell. Activation never requests camera permission. */
export function mountMyRoomCapture(scene:HTMLElement) {
  const weaponView=mountWeaponView(scene)
  let equipped=loadout.weapon
  const roomProgress=()=>getCaptureProgress(scene.dataset.locationId)
  const events=new AbortController()
  const layer=document.createElement('div')
  layer.className='room-capture-layer';layer.setAttribute('aria-hidden','true')
  scene.insertBefore(layer,scene.querySelector('.hunt-hud'))
  const controls=document.createElement('section')
  controls.className='room-capture-controls';controls.hidden=true;controls.setAttribute('aria-label','손으로 유령 잡기')
  controls.innerHTML='<button class="room-capture-start" type="button">손으로 유령 잡기 시작</button><button class="room-capture-stop" type="button" hidden>핸드트래킹 종료</button><p class="room-capture-note">카메라 영상은 표시되지 않아요. 브라우저 안에서만 처리해요.</p><p class="room-capture-state" role="status" aria-live="polite"></p>'
  scene.append(controls)
  const start=controls.querySelector<HTMLButtonElement>('.room-capture-start')!,stop=controls.querySelector<HTMLButtonElement>('.room-capture-stop')!,message=controls.querySelector<HTMLElement>('.room-capture-state')!
  const video=document.createElement('video');video.className='room-capture-video';video.muted=true;video.playsInline=true;video.setAttribute('aria-hidden','true');video.tabIndex=-1;scene.append(video)
  const cursor=document.createElement('div');cursor.className='room-capture-aim';cursor.hidden=true;cursor.setAttribute('aria-hidden','true');scene.append(cursor)
  const image=new Image();image.src='/hunt/my-room-ghost.png'
  let alpha:Uint8Array|undefined, assetPromise:Promise<void>|undefined
  let pausedAt:number|null=null
  let active=false,disposed=false,ghosts:Ghost[]=[],replacements:{id:string;at:number}[]=[],animationFrame=0,lastTick=0
  let state:'off'|'loading'|'running'='off',worker:Worker|undefined,stream:MediaStream|undefined
  let session=0,busy=false,lastVideoTime=-1,lastSent=0,lastResult=0,modelTimeout=0,rejectReady:((reason:Error)=>void)|undefined
  const recent:{x:number;y:number;time:number}[]=[]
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
    return [...scene.querySelectorAll<HTMLElement>('.hunt-id,.hunt-counter,.hunt-logo,.hunt-detector,.hunt-todo,.hunt-location,.hunt-arrow,.room-capture-controls,.disco-dj,.disco-object')].filter(node=>!node.hidden).map(node=>{
      const r=node.getBoundingClientRect();return {left:r.left-12,top:r.top-12,right:r.right+12,bottom:r.bottom+12}
    })
  }
  function spawn(now:number) {
    if(!active||!alpha||ghosts.length>=3||roomProgress().count>=roomProgress().target)return false
    const avoid=reserved(),w=innerWidth,h=innerHeight
    for(let attempt=0;attempt<500;attempt++){
      const y=h*(.17+Math.random()*.65),depth=Math.max(0,Math.min(1,(y/h-.17)/.65))
      const size=w*(.07+.06*depth),id=crypto.randomUUID()
      const ghost:Ghost={id,lifecycle:'appearing',duration:900+Math.random()*300,expires:now+22000+Math.random()*11000,x:w*(.06+Math.random()*.88),y,width:size,height:size*image.naturalHeight/image.naturalWidth,rotation:(Math.random()-.5)*.28,flip:Math.random()<.5?-1:1,node:document.createElement('div'),born:now,phase:Math.random()*Math.PI*2,contact:0,caught:null}
      const box=ghostBounds(ghost,loadout.weapon==='yoyo'?Math.max(size*.32,ghost.height*.24)+18:22)
      if(box.left<12||box.top<12||box.right>w-12||box.bottom>h-12||avoid.some(r=>overlaps(box,r))||ghosts.some(other=>overlaps(box,ghostBounds(other,24))))continue
      if(recent.some(p=>now-p.time<30000&&Math.hypot(p.x-ghost.x,p.y-ghost.y)<Math.min(w,h)*.16))continue
      ghost.node.className='room-ghost';ghost.node.dataset.ghostId=id;ghost.node.dataset.state='appearing'
      ghost.node.style.width=`${ghost.width}px`;ghost.node.style.height=`${ghost.height}px`;ghost.node.style.opacity='0'
      ghost.node.dataset.depth=String(depth)
      const sprite=image.cloneNode() as HTMLImageElement;sprite.alt='';sprite.draggable=false;ghost.node.append(sprite);layer.append(ghost.node);ghosts.push(ghost)
      recent.push({x:ghost.x,y:ghost.y,time:now});if(recent.length>4)recent.shift()
      return true
    }
    return false
  }
  function poseAt(ghost:Ghost,now:number):GhostPose {
    if(ghost.frozen)return ghost.frozen
    const time=(now-ghost.born)/1000,t=Math.min(1,Math.max(0,(now-ghost.born)/ghost.duration))
    return {...ghost,x:ghost.x+(motion.matches?0:Math.sin(time*.65+ghost.phase)*3),y:ghost.y+(motion.matches?0:8*Math.pow(1-t,2)+Math.sin(time*.8+ghost.phase)*4)}
  }
  function catchGhost(ghost:Ghost,now:number) {
    if(ghost.caught!==null||ghost.lifecycle==='capturing'||roomProgress().count>=roomProgress().target)return
    if(loadout.weapon==='hammer'){
      if(weaponView.busy())return
      ghost.frozen=poseAt(ghost,now);ghost.lifecycle='capturing';ghost.captureWeapon='hammer';ghost.captureStart=now;ghost.contact=0;ghost.node.dataset.state='capturing';weaponView.begin(ghost.frozen,now);return
    }
    if(loadout.weapon==='yoyo'){
      if(ghosts.some(g=>g.lifecycle==='capturing'&&g.captureWeapon==='yoyo'))return
      ghost.captureWeapon='yoyo'
      ghost.frozen=poseAt(ghost,now);ghost.lifecycle='capturing';ghost.captureStart=now;ghost.contact=0;ghost.node.dataset.state='capturing'
      ghost.lasso=createYoyoLasso(layer,ghost.frozen,ghost.id);ghost.lasso.update(0);return
    }
    finishCapture(ghost,now)
  }
  function finishCapture(ghost:Ghost,now:number) {
    if(ghost.caught!==null||roomProgress().count>=roomProgress().target)return
    if(ghost.lifecycle==='capturing')ghost.node.hidden=true
    ghost.lasso?.dispose();ghost.lasso=undefined
    ghost.caught=now;ghost.lifecycle='captured';ghost.node.dataset.state='captured';ghost.contact=0;ghost.node.classList.add('is-captured')
    roomProgress().count++
    scene.dispatchEvent(new CustomEvent('capture:success',{bubbles:true,detail:{count:roomProgress().count}}))
    if(roomProgress().count===roomProgress().target){replacements=[];for(const other of ghosts)if(other.caught===null){other.lasso?.dispose();other.lasso=undefined;other.caught=now;other.lifecycle='departing';other.node.dataset.state='departing';other.node.classList.add('is-departing')}stopTracking();controls.hidden=true}
    else replacements.push({id:ghost.id,at:now+2000+Math.random()*2000})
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
    if(equipped!==loadout.weapon){equipped=loadout.weapon;weaponView.sync();resetField()}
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
    weaponView.step(now,aim,dt)
    if(roomProgress().count>=roomProgress().target){replacements=[];for(const g of ghosts)if(g.caught===null){g.lasso?.dispose();g.lasso=undefined;g.caught=now;g.lifecycle='departing';g.node.classList.add('is-departing')}if(state!=='off')stopTracking();controls.hidden=true}
    for(const ghost of ghosts){
      const pose=poseAt(ghost,now)
      ghost.node.style.transform=`translate(${pose.x-ghost.width/2}px,${pose.y-ghost.height/2}px) rotate(${ghost.rotation}rad) scaleX(${ghost.flip})`
      const progress=Math.min(1,(now-ghost.born)/ghost.duration)
      ghost.node.style.opacity=String(progress)
      ghost.node.dataset.emerged=String(progress>=1)
      if(progress>=1&&ghost.lifecycle==='appearing'){ghost.lifecycle='floating';ghost.node.dataset.state='floating'}
      if(ghost.lifecycle==='capturing'&&ghost.captureWeapon==='hammer'){
        const p=Math.min(1,(now-ghost.captureStart!)/700),sprite=ghost.node.querySelector('img')!
        if(p>=.46&&!ghost.impacted){ghost.impacted=true;weaponView.impact(ghost.frozen!,ghost.width)}
        const shrink=Math.max(0,(p-.46)/.54);sprite.style.transform=`scale(${1-shrink*.95})`;sprite.style.opacity=String(1-shrink);sprite.style.filter=p>=.46?'brightness(1.8)':''
        if(p>=1)finishCapture(ghost,now)
        continue
      }
      if(ghost.lifecycle==='capturing'){
        const progress=Math.min(1,(now-ghost.captureStart!)/1250)
        ghost.lasso?.update(progress)
        const shrink=1-Math.max(0,Math.min(1,(progress-.69)/.18))*.97
        const sprite=ghost.node.querySelector('img')!;sprite.style.transform=`scale(${shrink})`;sprite.style.opacity=String(progress>.72?Math.max(0,1-(progress-.72)/.15):1)
        if(progress>=1)finishCapture(ghost,now)
        continue
      }
      if(ghost.caught===null&&now>=ghost.expires&&roomProgress().count<roomProgress().target){ghost.caught=now;ghost.lifecycle='departing';ghost.node.dataset.state='departing';ghost.node.classList.add('is-departing');replacements.push({id:ghost.id,at:now+2000+Math.random()*2000})}
      if(ghost.caught!==null){if(now-ghost.caught>=300)ghost.node.remove();continue}
      const touching=state==='running'&&aim&&now-ghost.born>=ghost.duration&&alpha&&opaqueAt(aim,pose,alpha,image.naturalWidth,image.naturalHeight)
      if(touching){if(!ghost.contact)ghost.contact=now;if(now-ghost.contact>=150)catchGhost(ghost,now)}else ghost.contact=0
    }
    ghosts=ghosts.filter(ghost=>ghost.caught===null||now-ghost.caught<300)
    for(let i=replacements.length-1;i>=0;i--)if(now>=replacements[i]!.at){
      if(spawn(now))replacements.splice(i,1)
      else replacements[i]!.at=now+500
    }
    animationFrame=requestAnimationFrame(tick)
  }
  function resetField() {
    ghosts.forEach(ghost=>{ghost.lasso?.dispose();ghost.node.remove()});ghosts=[];replacements=[];loseHand()
    if(!active||!alpha||roomProgress().count>=roomProgress().target)return
    const now=performance.now();spawn(now);for(let i=1;i<3;i++)replacements.push({id:`initial-${i}`,at:now+i*(450+Math.random()*300)});if(!ghosts.length)replacements.push({id:'initial-0',at:now+500})
  }
  function pause() {
    if(!active||pausedAt!==null)return
    weaponView.setVisible(false)
    for(const g of ghosts)if((g.captureWeapon==='hammer'||g.captureWeapon==='yoyo')&&g.lifecycle==='capturing'){g.lasso?.dispose();g.lasso=undefined;g.lifecycle='floating';g.node.dataset.state='floating';g.frozen=undefined;g.captureWeapon=undefined;g.captureStart=undefined;g.impacted=false;g.node.querySelector('img')!.removeAttribute('style')}
    pausedAt=performance.now();active=false;cancelAnimationFrame(animationFrame);animationFrame=0
    layer.hidden=true;controls.hidden=true;stopTracking()
  }
  function resume() {
    if(pausedAt===null){activate();return}
    weaponView.setVisible(true)
    const delta=performance.now()-pausedAt;pausedAt=null
    for(const g of ghosts){g.born+=delta;g.expires+=delta;if(g.caught!==null)g.caught+=delta;if(g.captureStart!==undefined)g.captureStart+=delta}
    replacements.forEach(r=>{r.at+=delta});active=true;layer.hidden=false;controls.hidden=roomProgress().count>=roomProgress().target;lastTick=performance.now();animationFrame=requestAnimationFrame(tick)
  }
  function deactivate() {
    weaponView.setVisible(false)
    pausedAt=null;layer.hidden=false

    active=false;cancelAnimationFrame(animationFrame);animationFrame=0
    stopTracking();ghosts.forEach(ghost=>{ghost.lasso?.dispose();ghost.node.remove()});ghosts=[];replacements=[];controls.hidden=true;say('')
  }
  function activate() {
    if(active||disposed)return
    equipped=loadout.weapon;weaponView.sync();weaponView.setVisible(true)
    active=true;controls.hidden=roomProgress().count>=roomProgress().target;lastTick=performance.now();animationFrame=requestAnimationFrame(tick)
    say(loadout.weapon==='yoyo'?'요요 장착! 검지로 닿거나 유령을 클릭해 올가미로 잡으세요.':'검지로 닿거나 유령을 클릭하면 잡을 수 있어요.')
    void loadSprite().then(()=>{if(active&&!disposed)resetField()}).catch(()=>{if(active){start.disabled=true;say('유령 이미지를 불러오지 못했어요. 새로고침 후 다시 시도해주세요.')}})
  }
  async function startTracking() {
    if(!active||state!=='off'||roomProgress().count>=roomProgress().target)return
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
  scene.addEventListener('pointermove',event=>{if(!active||state!=='off')return;aim=goal={x:event.clientX,y:event.clientY};cursor.hidden=false;cursor.style.transform=`translate(${aim.x}px,${aim.y}px)`},{signal:events.signal})
  scene.addEventListener('pointerleave',()=>{if(state==='off')loseHand()},{signal:events.signal})
  window.addEventListener('resize',()=>{if(active)resetField()},{signal:events.signal})
  // Text changes after one capture must never delete or relocate other ghosts.
  // Resize is the only layout change that rebuilds positions.
  scene.addEventListener('click',event=>{
    if(!active||roomProgress().count>=roomProgress().target)return
    if((event.target as Element).closest('button,.room-capture-controls'))return
    const point={x:event.clientX,y:event.clientY},now=performance.now();if(state==='off'){aim=goal=point;cursor.hidden=false;cursor.style.transform=`translate(${point.x}px,${point.y}px)`}
    const hit=[...ghosts].reverse().find(g=>g.caught===null&&g.lifecycle!=='capturing'&&now-g.born>=g.duration&&alpha&&opaqueAt(point,poseAt(g,now),alpha,image.naturalWidth,image.naturalHeight))
    if(hit){event.stopPropagation();catchGhost(hit,now)}
  },{signal:events.signal})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){deactivate()}
    else if(hasRoomGhosts(scene.dataset.locationId)&&scene.classList.contains('hunt--visible')&&!scene.closest('[hidden]')&&!scene.querySelector<HTMLElement>('.hunt-hud')?.inert){activate()}
  },{signal:events.signal})
  window.addEventListener('pagehide',deactivate,{signal:events.signal})
  window.addEventListener('pageshow',event=>{if(event.persisted&&hasRoomGhosts(scene.dataset.locationId)&&!scene.closest('[hidden]')&&!scene.querySelector<HTMLElement>('.hunt-hud')?.inert)activate()},{signal:events.signal})
  return {activate,deactivate,pause,resume,dispose(){disposed=true;deactivate();weaponView.dispose();events.abort();layer.remove();controls.remove();video.remove();cursor.remove()}}
}
