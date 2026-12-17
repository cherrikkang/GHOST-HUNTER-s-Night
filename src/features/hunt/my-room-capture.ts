import { createCrystalShot } from './crystal-shot'
import { createCrystalSound } from './crystal-sound'
import { createHornWave } from './horn-wave'
import { createHornSound } from './horn-sound'
import { createWeaponSounds } from './weapon-sounds'
import { mountWeaponView } from './weapon-view'
import './my-room-capture.css'
import { loadout } from '../../core/loadout'
import { createSlimeShot } from './slime-shot'
import { createYoyoLasso } from './yoyo-lasso'
import { getCaptureProgress, hasRoomGhosts } from './progress'
import CaptureWorker from './capture.worker?worker'
import { ghostBounds, mirroredPoint, opaqueAt, overlaps } from './capture-geometry'
import type { Box, GhostPose, Point } from './capture-geometry'

type Ghost = GhostPose & { node:HTMLDivElement; born:number; phase:number; contact:number; caught:number|null; id:string; lifecycle:'appearing'|'floating'|'capturing'|'captured'|'departing';captureStart?:number;frozen?:GhostPose;lasso?:ReturnType<typeof createYoyoLasso>; shot?:ReturnType<typeof createSlimeShot>; crystal?:ReturnType<typeof createCrystalShot>;horn?:ReturnType<typeof createHornWave>;duration:number; expires:number;captureWeapon?:string;impacted?:boolean;throwSounded?:boolean;catchSounded?:boolean }

/** Owned by the room shell. Activation never requests camera permission. */
export function mountMyRoomCapture(scene:HTMLElement) {
  const weaponView=mountWeaponView(scene)
  let interaction:((point:Point|null)=>void)|undefined
  let equipped=loadout.weapon
  const roomProgress=()=>getCaptureProgress(scene.dataset.locationId)
  const events=new AbortController()
  const weaponSounds=createWeaponSounds(events.signal)
  const hornSound=createHornSound(events.signal)
  const crystalSound=createCrystalSound(events.signal)
  const layer=document.createElement('div')
  layer.className='room-capture-layer';layer.setAttribute('aria-hidden','true')
  scene.insertBefore(layer,scene.querySelector('.hunt-hud'))
  const video=document.createElement('video');video.className='room-capture-video';video.muted=true;video.playsInline=true;video.setAttribute('aria-hidden','true');video.tabIndex=-1;scene.append(video)
  const cursor=document.createElement('div');cursor.className='room-capture-aim';cursor.hidden=true;cursor.setAttribute('aria-hidden','true');scene.append(cursor)
  const image=new Image();image.src='./hunt/my-room-ghost.png'
  let alpha:Uint8Array|undefined, assetPromise:Promise<void>|undefined
  let pausedAt:number|null=null
  let active=false,disposed=false,ghosts:Ghost[]=[],replacements:{id:string;at:number}[]=[],animationFrame=0,lastTick=0
  let state:'off'|'loading'|'running'='off',worker:Worker|undefined,stream:MediaStream|undefined
  let session=0,busy=false,lastVideoTime=-1,lastSent=0,lastResult=0,modelTimeout=0,rejectReady:((reason:Error)=>void)|undefined
  const recent:{x:number;y:number;time:number}[]=[]
  let aim:Point|undefined,goal:Point|undefined
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  let statusMessage=''
  const notify=()=>scene.dispatchEvent(new CustomEvent('capture:tracking',{detail:{state,message:statusMessage}}))
  const say=(text:string)=>{if(statusMessage!==text){statusMessage=text;notify()}}
  const overMenu=(point:Point)=>!!document.elementFromPoint(point.x,point.y)?.closest('.hunt-dial,button,.backyard-twins')
  const loseHand=()=>{aim=goal=undefined;cursor.hidden=true;interaction?.(null);ghosts.forEach(ghost=>{ghost.contact=0})}

  function stopTracking() {
    session++;state='off';busy=false;clearTimeout(modelTimeout);rejectReady?.(Error('cancelled'));rejectReady=undefined
    worker?.terminate();worker=undefined
    stream?.getTracks().forEach(track=>track.stop());stream=undefined
    video.pause();video.srcObject=null;lastVideoTime=-1;lastResult=0;loseHand()
    notify()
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
    return [...scene.querySelectorAll<HTMLElement>('.hunt-id,.hunt-counter,.hunt-logo,.hunt-detector,.hunt-todo,.hunt-location,.hunt-arrow,.dial-surface,.disco-dj,.disco-object')].filter(node=>!node.hidden).map(node=>{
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
    return {width:ghost.width,height:ghost.height,rotation:ghost.rotation,flip:ghost.flip,x:ghost.x+(motion.matches?0:Math.sin(time*.65+ghost.phase)*3),y:ghost.y+(motion.matches?0:8*Math.pow(1-t,2)+Math.sin(time*.8+ghost.phase)*4)}
  }
  function catchGhost(ghost:Ghost,now:number) {
    if(ghost.caught!==null||ghost.lifecycle==='capturing'||roomProgress().count>=roomProgress().target)return
    if(loadout.weapon==='shotgun'){
      if(weaponView.busy()||!weaponView.muzzle())return
      ghost.frozen=poseAt(ghost,now);ghost.lifecycle='capturing';ghost.captureWeapon='shotgun';ghost.captureStart=now;ghost.contact=0;ghost.node.dataset.state='capturing'
      weaponView.beginBlaster(ghost.frozen,now);ghost.crystal=createCrystalShot(scene,ghost.frozen,ghost.id,weaponView.muzzle);crystalSound.play();return
    }
    if(loadout.weapon==='horn'){
      if(weaponView.busy()||!weaponView.muzzle())return
      ghost.frozen=poseAt(ghost,now);ghost.lifecycle='capturing';ghost.captureWeapon='horn';ghost.captureStart=now;ghost.contact=0;ghost.node.dataset.state='capturing'
      weaponView.beginHorn(ghost.frozen,now);ghost.horn=createHornWave(scene,ghost.frozen,ghost.id,weaponView.muzzle);hornSound.play();return
    }
    if(loadout.weapon==='blaster'){
      if(weaponView.busy()||!weaponView.muzzle())return
      ghost.frozen=poseAt(ghost,now);ghost.lifecycle='capturing';ghost.captureWeapon='blaster';ghost.captureStart=now;ghost.contact=0;ghost.node.dataset.state='capturing'
      weaponView.beginBlaster(ghost.frozen,now);ghost.shot=createSlimeShot(scene,ghost.frozen,ghost.id,weaponView.muzzle,weaponSounds.play);return
    }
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
    ghost.crystal?.dispose();ghost.crystal=undefined;ghost.horn?.dispose();ghost.horn=undefined;ghost.shot?.dispose();ghost.shot=undefined
    ghost.lasso?.dispose();ghost.lasso=undefined
    ghost.caught=now;ghost.lifecycle='captured';ghost.node.dataset.state='captured';ghost.contact=0;ghost.node.classList.add('is-captured')
    roomProgress().count++
    scene.dispatchEvent(new CustomEvent('capture:success',{bubbles:true,detail:{count:roomProgress().count}}))
    if(roomProgress().count===roomProgress().target){replacements=[];for(const other of ghosts)if(other.caught===null){other.crystal?.dispose();other.crystal=undefined;other.horn?.dispose();other.horn=undefined;other.shot?.dispose();other.shot=undefined;other.lasso?.dispose();other.lasso=undefined;other.caught=now;other.lifecycle='departing';other.node.dataset.state='departing';other.node.classList.add('is-departing')}stopTracking()}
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
    if(!interaction&&equipped!==loadout.weapon){equipped=loadout.weapon;weaponView.sync();resetField()}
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
    if(interaction){cursor.hidden=true;interaction(state==='running'&&aim?aim:null);animationFrame=state==='running'?requestAnimationFrame(tick):0;return}
    weaponView.step(now,aim,dt)
    if(roomProgress().count>=roomProgress().target){replacements=[];for(const g of ghosts)if(g.caught===null){g.crystal?.dispose();g.crystal=undefined;g.horn?.dispose();g.horn=undefined;g.shot?.dispose();g.shot=undefined;g.lasso?.dispose();g.lasso=undefined;g.caught=now;g.lifecycle='departing';g.node.classList.add('is-departing')}if(state!=='off')stopTracking()}
    const handCanCapture=state==='running'&&!!aim&&!overMenu(aim)
    for(const ghost of ghosts){
      const pose=poseAt(ghost,now)
      ghost.node.style.transform=`translate(${pose.x-ghost.width/2}px,${pose.y-ghost.height/2}px) rotate(${ghost.rotation}rad) scaleX(${ghost.flip})`
      const progress=Math.min(1,(now-ghost.born)/ghost.duration)
      const opacity=String(progress),emerged=String(progress>=1)
      if(ghost.node.style.opacity!==opacity)ghost.node.style.opacity=opacity
      if(ghost.node.dataset.emerged!==emerged)ghost.node.dataset.emerged=emerged
      if(progress>=1&&ghost.lifecycle==='appearing'){ghost.lifecycle='floating';ghost.node.dataset.state='floating'}
      if(ghost.lifecycle==='capturing'&&ghost.captureWeapon==='shotgun'){
        const result=ghost.crystal!.update(now-ghost.captureStart!),sprite=ghost.node.querySelector('img')!,s=result.scale,q=result.squash??0
        sprite.style.transform=`translateY(${result.bounce}px) scale(${s*(1+q)},${s*(1-q)})`;sprite.style.opacity=String(result.opacity)
        if(result.done)finishCapture(ghost,now)
        continue
      }
      if(ghost.lifecycle==='capturing'&&ghost.captureWeapon==='horn'){
        const elapsed=now-ghost.captureStart!,result=ghost.horn!.update(elapsed),sprite=ghost.node.querySelector('img')!,p=result.suction,f=ghost.frozen!
        const pull=p*p*(3-2*p),x=f.x+(result.origin.x-f.x)*pull,y=f.y+(result.origin.y-f.y)*pull
        ghost.node.style.transform=`translate(${x-ghost.width/2}px,${y-ghost.height/2}px) rotate(${ghost.rotation}rad) scaleX(${ghost.flip})`
        const reacting=elapsed>=290&&elapsed<770,jelly=reacting?Math.sin((elapsed-290)*.045):0,scale=1-p*.98
        sprite.style.transform=`translateX(${reacting?Math.sin(elapsed*.12)*3:0}px) scale(${scale*(1+.25*Math.abs(jelly))},${scale*(1-.22*Math.abs(jelly))})`
        sprite.style.opacity=String(p<.8?1:(1-p)/.2)
        if(result.done)finishCapture(ghost,now)
        continue
      }
      if(ghost.lifecycle==='capturing'&&ghost.captureWeapon==='blaster'){
        const result=ghost.shot!.update(now-ghost.captureStart!),p=result.impact,sprite=ghost.node.querySelector('img')!
        const squash=Math.sin(Math.min(1,p/.3)*Math.PI)*.17,shrink=1-Math.max(0,(p-.35)/.65)*.97
        sprite.style.transform=`scale(${shrink*(1+squash)},${shrink*(1-squash)})`;sprite.style.opacity=String(p<.5?1:Math.max(0,(1-p)/.5))
        if(result.done)finishCapture(ghost,now)
        continue
      }
      if(ghost.lifecycle==='capturing'&&ghost.captureWeapon==='hammer'){
        const p=Math.min(1,(now-ghost.captureStart!)/700),sprite=ghost.node.querySelector('img')!
        if(p>=.46&&!ghost.impacted){ghost.impacted=true;weaponSounds.play('hammer');weaponView.impact(ghost.frozen!,ghost.width)}
        const shrink=Math.max(0,(p-.46)/.54);sprite.style.transform=`scale(${1-shrink*.95})`;sprite.style.opacity=String(1-shrink);sprite.style.filter=p>=.46?'brightness(1.8)':''
        if(p>=1)finishCapture(ghost,now)
        continue
      }
      if(ghost.lifecycle==='capturing'){
        const progress=Math.min(1,(now-ghost.captureStart!)/1250)
        if(progress>=.12&&!ghost.throwSounded){ghost.throwSounded=true;weaponSounds.play('throw')}
        if(progress>=.69&&!ghost.catchSounded){ghost.catchSounded=true;weaponSounds.play('catch')}
        ghost.lasso?.update(progress)
        const shrink=1-Math.max(0,Math.min(1,(progress-.69)/.18))*.97
        const sprite=ghost.node.querySelector('img')!;sprite.style.transform=`scale(${shrink})`;sprite.style.opacity=String(progress>.72?Math.max(0,1-(progress-.72)/.15):1)
        if(progress>=1)finishCapture(ghost,now)
        continue
      }
      if(ghost.caught===null&&now>=ghost.expires&&roomProgress().count<roomProgress().target){ghost.caught=now;ghost.lifecycle='departing';ghost.node.dataset.state='departing';ghost.node.classList.add('is-departing');replacements.push({id:ghost.id,at:now+2000+Math.random()*2000})}
      if(ghost.caught!==null){if(now-ghost.caught>=300)ghost.node.remove();continue}
      const touching=handCanCapture&&aim&&now-ghost.born>=ghost.duration&&alpha&&opaqueAt(aim,pose,alpha,image.naturalWidth,image.naturalHeight)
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
    weaponSounds.stop();hornSound.stop();crystalSound.stop()
    weaponView.reset()
    ghosts.forEach(ghost=>{ghost.crystal?.dispose();ghost.crystal=undefined;ghost.horn?.dispose();ghost.horn=undefined;ghost.shot?.dispose();ghost.lasso?.dispose();ghost.node.remove()});ghosts=[];replacements=[];loseHand()
    if(!active||!alpha||roomProgress().count>=roomProgress().target)return
    const now=performance.now();spawn(now);for(let i=1;i<3;i++)replacements.push({id:`initial-${i}`,at:now+i*(450+Math.random()*300)});if(!ghosts.length)replacements.push({id:'initial-0',at:now+500})
  }
  function pause(keepCamera=false) {
    if(!active||pausedAt!==null)return
    weaponSounds.stop();hornSound.stop();crystalSound.stop()
    weaponView.setVisible(false)
    for(const g of ghosts)if((g.captureWeapon==='hammer'||g.captureWeapon==='yoyo'||g.captureWeapon==='blaster'||g.captureWeapon==='horn'||g.captureWeapon==='shotgun')&&g.lifecycle==='capturing'){g.crystal?.dispose();g.crystal=undefined;g.horn?.dispose();g.horn=undefined;g.shot?.dispose();g.shot=undefined;g.lasso?.dispose();g.lasso=undefined;g.lifecycle='floating';g.node.dataset.state='floating';g.frozen=undefined;g.captureWeapon=undefined;g.captureStart=undefined;g.impacted=false;g.throwSounded=false;g.catchSounded=false;g.node.querySelector('img')!.removeAttribute('style')}
    pausedAt=performance.now();active=false;cancelAnimationFrame(animationFrame);animationFrame=0
    layer.hidden=true;if(!keepCamera||state!=='running')stopTracking();else loseHand()
  }
  function resume() {
    if((scene.dataset.backyardDialogue==='true'||scene.dataset.cupcakeMissionActive==='true'))return
    if(pausedAt===null){activate();return}
    weaponView.setVisible(true)
    const delta=performance.now()-pausedAt;pausedAt=null
    for(const g of ghosts){g.born+=delta;g.expires+=delta;if(g.caught!==null)g.caught+=delta;if(g.captureStart!==undefined)g.captureStart+=delta}
    replacements.forEach(r=>{r.at+=delta});active=true;layer.hidden=false;lastTick=performance.now();animationFrame=requestAnimationFrame(tick)
  }
  function deactivate() {
    weaponSounds.stop();hornSound.stop();crystalSound.stop()
    weaponView.setVisible(false)
    pausedAt=null;layer.hidden=false

    active=false;cancelAnimationFrame(animationFrame);animationFrame=0
    stopTracking();ghosts.forEach(ghost=>{ghost.crystal?.dispose();ghost.crystal=undefined;ghost.horn?.dispose();ghost.horn=undefined;ghost.shot?.dispose();ghost.lasso?.dispose();ghost.node.remove()});ghosts=[];replacements=[];say('')
  }
  function activate() {
    if(active||disposed||(scene.dataset.backyardDialogue==='true'||scene.dataset.cupcakeMissionActive==='true'))return
    equipped=loadout.weapon;weaponView.sync();weaponView.setVisible(true)
    active=true;lastTick=performance.now();animationFrame=requestAnimationFrame(tick)
    say(loadout.weapon==='yoyo'?'요요 장착! 검지로 닿거나 유령을 클릭해 올가미로 잡으세요.':'검지로 닿거나 유령을 클릭하면 잡을 수 있어요.')
    void loadSprite().then(()=>{if(active&&!disposed)resetField()}).catch(()=>{if(active){say('유령 이미지를 불러오지 못했어요. 새로고침 후 다시 시도해주세요.')}})
  }
  async function startTracking() {
    if(!active||state!=='off'||(!interaction&&roomProgress().count>=roomProgress().target))return
    stopTracking();state='loading';const token=session
    say('카메라 권한을 확인하고 있어요…')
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
          else{stopTracking();say('손 인식이 중단됐어요. 손 아이콘을 눌러 다시 시도해주세요.')}
        }
        tracker.onerror=fail
        tracker.onmessage=event=>{
          if(token!==session)return
          const data=event.data
          if(data.type==='ready'){clearTimeout(modelTimeout);rejectReady=undefined;resolve()}
          else if(data.type==='result'){busy=false;if(state==='running'&&active)consumeResult(data.tip,data.timestamp)}
          else if(data.type==='error')fail()
        }
        tracker.postMessage({type:'init',base:new URL('./hand-tracking/',document.baseURI).href})
      })
      if(token!==session||!active)return
      stream?.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{
        if(token===session){stopTracking();say('카메라 연결이 끊겼어요. 연결을 확인하고 손 아이콘을 다시 눌러주세요.')}
      },{once:true}))
      state='running';lastResult=performance.now();if(interaction&&!animationFrame){lastTick=performance.now();animationFrame=requestAnimationFrame(tick)}say('손을 보여주세요. 검지 끝으로 유령에 닿아보세요.')
    }catch(error){
      if(token!==session)return
      const e=error as Error;stopTracking()
      say(e.message==='secure'?'카메라는 HTTPS 또는 localhost에서 사용할 수 있어요. 해당 주소에서 다시 시작해주세요.':e.name==='NotAllowedError'?'카메라 권한이 거부됐어요. 브라우저 설정에서 허용한 뒤 손 아이콘을 다시 눌러주세요.':e.name==='NotFoundError'?'카메라가 없어요. 카메라 연결 후 손 아이콘을 다시 눌러주세요.':stage==='model'?'손 인식 모델 로딩에 실패했어요. 연결을 확인하고 손 아이콘을 다시 눌러주세요.':'카메라를 열지 못했어요. 다른 앱의 사용 여부와 연결을 확인한 뒤 다시 시작해주세요.')
    }
  }
  scene.addEventListener('pointermove',event=>{if(!active||interaction||state!=='off')return;if(overMenu({x:event.clientX,y:event.clientY})){loseHand();return}aim=goal={x:event.clientX,y:event.clientY};cursor.hidden=false;cursor.style.transform=`translate(${aim.x}px,${aim.y}px)`},{signal:events.signal})
  scene.addEventListener('pointerleave',()=>{if(state==='off')loseHand()},{signal:events.signal})
  window.addEventListener('resize',()=>{if(active&&!interaction)resetField();else if(interaction)loseHand()},{signal:events.signal})
  // Text changes after one capture must never delete or relocate other ghosts.
  // Resize is the only layout change that rebuilds positions.
  scene.addEventListener('click',event=>{
    if(!active||interaction||(scene.dataset.backyardDialogue==='true'||scene.dataset.cupcakeMissionActive==='true')||roomProgress().count>=roomProgress().target)return
    if((event.target as Element).closest('button,.hunt-dial'))return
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
  return {activate,deactivate,pause,resume,beginInteraction(callback:(point:Point|null)=>void){if(interaction){interaction=callback;return}pause(true);interaction=callback;active=true;layer.hidden=true;weaponView.setVisible(false);lastTick=performance.now();cancelAnimationFrame(animationFrame);animationFrame=state==='running'?requestAnimationFrame(tick):0},endInteraction(){if(interaction){interaction(null);interaction=undefined;active=false;cancelAnimationFrame(animationFrame);animationFrame=0}stopTracking()},startInteractionTracking(){if(interaction)void startTracking()},trackingStatus:()=>({state,message:statusMessage}),toggleTracking(){if(state==='off'){void startTracking()}else{stopTracking();say('핸드트래킹을 종료했어요. 손 아이콘을 눌러 다시 켤 수 있어요.')}},dispose(){disposed=true;deactivate();weaponView.dispose();events.abort();layer.remove();video.remove();cursor.remove()}}
}
