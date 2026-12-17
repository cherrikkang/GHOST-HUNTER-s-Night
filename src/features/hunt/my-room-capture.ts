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
import { ghostSettings, randomDuration } from './ghost-settings'
import CaptureWorker from './capture.worker?worker'
import { ghostBounds, mirroredPoint, opaqueAt, overlaps } from './capture-geometry'
import type { Box, GhostPose, Point } from './capture-geometry'

type Ghost = GhostPose & { node:HTMLDivElement; born:number; phase:number; contact:number; caught:number|null; id:string; lifecycle:'appearing'|'floating'|'leaving'|'capturing'|'captured'|'departing';captureStart?:number;frozen?:GhostPose;lasso?:ReturnType<typeof createYoyoLasso>; shot?:ReturnType<typeof createSlimeShot>; crystal?:ReturnType<typeof createCrystalShot>;horn?:ReturnType<typeof createHornWave>;leaveAt:number;captureWeapon?:string;impacted?:boolean;throwSounded?:boolean;catchSounded?:boolean }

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
  let pausedAt: number | null = null
  let pausedTime = 0, nextSpawn = Infinity, needsLayout = false
  let active=false,disposed=false,ghosts:Ghost[]=[],animationFrame=0,lastTick=0
  const huntTime = (now: number) => now - pausedTime
  let state:'off'|'loading'|'running'='off',worker:Worker|undefined,stream:MediaStream|undefined
  let session=0,busy=false,lastVideoTime=-1,lastSent=0,lastResult=0,modelTimeout=0,rejectReady:((reason:Error)=>void)|undefined
  const recent: Point[] = []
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
  function reserved(): Box[] {
    const selector = '.hunt-hud button,.hunt-counter,.hunt-location,.hunt-clear,.dial-surface,.dial-message,.disco-dj,.disco-object,.backyard-twins button,.first-person-weapon'
    return [...scene.querySelectorAll<HTMLElement>(selector)].flatMap(node => {
      if (node.closest('[hidden], .dial-items[inert]')) return []
      const rect = node.getBoundingClientRect()
      if (!rect.width || !rect.height) return []
      return [{ left:rect.left-12, top:rect.top-12, right:rect.right+12, bottom:rect.bottom+12 }]
    })
  }

  function placement(others: Ghost[], avoid: Box[], rotation: number, flip: number, avoidRecent = true) {
    const w = innerWidth, h = innerHeight, short = Math.min(w, h)
    let fallback: GhostPose | undefined
    for (let attempt = 0; attempt < 180; attempt++) {
      const depth = Math.random()
      const y = h * (.17 + depth * .65)
      const width = Math.min(short * .24, Math.max(92, w * (.07 + .06 * depth)))
      const pose: GhostPose = {
        x: w * (.08 + Math.random() * .84), y, width,
        height: width * image.naturalHeight / image.naturalWidth, rotation, flip,
      }
      const margin = loadout.weapon === 'yoyo' ? Math.max(22, width * .26) : 22
      const box = ghostBounds(pose, margin)
      if (box.left < 12 || box.top < 12 || box.right > w - 12 || box.bottom > h - 12 ||
          avoid.some(rect => overlaps(box, rect)) || others.some(other => overlaps(box, ghostBounds(other, 22)))) continue
      if (!avoidRecent || !recent.some(point => Math.hypot(point.x - pose.x, point.y - pose.y) < short * .1)) return pose
      fallback ??= pose
    }
    return fallback
  }

  function sizeGhost(ghost: Ghost) {
    ghost.node.style.width = `${ghost.width}px`
    ghost.node.style.height = `${ghost.height}px`
  }

  function spawn(now: number) {
    const avoid = reserved()
    const rotation = (Math.random() - .5) * .28, flip = Math.random() < .5 ? -1 : 1
    const pose = placement(ghosts, avoid, rotation, flip)
    if (!pose) return false
    const ghost: Ghost = {
      ...pose, id:crypto.randomUUID(), lifecycle:'appearing', node:document.createElement('div'),
      born:now, leaveAt:now + ghostSettings.fadeIn + randomDuration(ghostSettings.visibleFor),
      phase:Math.random() * Math.PI * 2, contact:0, caught:null,
    }
    ghost.node.className = 'room-ghost'
    ghost.node.dataset.ghostId = ghost.id
    ghost.node.dataset.state = 'appearing'
    ghost.node.style.opacity = '0'
    sizeGhost(ghost)
    const sprite = image.cloneNode() as HTMLImageElement
    sprite.alt = ''
    sprite.draggable = false
    ghost.node.append(sprite)
    layer.append(ghost.node)
    ghosts.push(ghost)
    recent.push({ x:ghost.x, y:ghost.y })
    if (recent.length > 3) recent.shift()
    return true
  }

  function reflowGhosts() {
    const avoid = reserved()
    const placed = ghosts.filter(ghost => ghost.lifecycle === 'capturing' || ghost.caught !== null)
    for (const ghost of ghosts) {
      if (placed.includes(ghost)) continue
      const pose = placement(placed, avoid, ghost.rotation, ghost.flip, false)
      if (!pose) { ghost.node.remove(); continue }
      Object.assign(ghost, pose)
      sizeGhost(ghost)
      placed.push(ghost)
    }
    ghosts = ghosts.filter(ghost => placed.includes(ghost))
  }

  function canCatch(ghost: Ghost, now: number) {
    return ghost.caught === null && ghost.lifecycle !== 'capturing' &&
      now >= ghost.born + ghostSettings.fadeIn && now < ghost.leaveAt + ghostSettings.departure
  }

  function paintLifetime(ghost: Ghost, now: number) {
    const fadeIn = Math.max(0, Math.min(1, (now - ghost.born) / ghostSettings.fadeIn))
    let opacity = fadeIn
    if (ghost.lifecycle === 'capturing' || ghost.caught !== null) return
    if (now >= ghost.leaveAt) {
      const p = Math.min(1, (now - ghost.leaveAt) / ghostSettings.departure)
      const blink = motion.matches ? 0 : .23 * Math.sin(Math.min(1, p / .73) * 2 * Math.PI) ** 2
      opacity = (1 - blink) * Math.min(1, (1 - p) / .27)
      if (ghost.lifecycle !== 'leaving') {
        ghost.lifecycle = 'leaving'
        ghost.node.dataset.state = 'leaving'
      }
    } else if (fadeIn === 1 && ghost.lifecycle === 'appearing') {
      ghost.lifecycle = 'floating'
      ghost.node.dataset.state = 'floating'
    }
    const emerged = String(fadeIn === 1)
    if (ghost.node.dataset.emerged !== emerged) ghost.node.dataset.emerged = emerged
    if (ghost.node.style.opacity !== String(opacity)) ghost.node.style.opacity = String(opacity)
  }
  function poseAt(ghost:Ghost,now:number):GhostPose {
    if(ghost.frozen)return ghost.frozen
    const time=(now-ghost.born)/1000,t=Math.min(1,Math.max(0,(now-ghost.born)/ghostSettings.fadeIn))
    return {width:ghost.width,height:ghost.height,rotation:ghost.rotation,flip:ghost.flip,x:ghost.x+(motion.matches?0:Math.sin(time*.65+ghost.phase)*3),y:ghost.y+(motion.matches?0:8*Math.pow(1-t,2)+Math.sin(time*.8+ghost.phase)*4)}
  }
  function catchGhost(ghost: Ghost, now: number) {
    const { count, target } = roomProgress()
    if (!canCatch(ghost, now) || equipped !== loadout.weapon || count >= target ||
        ghosts.some(other => other.lifecycle === 'capturing')) return
    if ((equipped === 'shotgun' || equipped === 'horn' || equipped === 'blaster') &&
        (weaponView.busy() || !weaponView.muzzle())) return
    if (equipped === 'hammer' && weaponView.busy()) return
    ghost.node.style.opacity = '1'
    if (!equipped) { finishCapture(ghost, now); return }
    const frozen = poseAt(ghost, now)
    ghost.frozen = frozen
    ghost.lifecycle = 'capturing'
    ghost.captureWeapon = equipped
    ghost.captureStart = now
    ghost.contact = 0
    ghost.node.dataset.state = 'capturing'
    if (equipped === 'shotgun') {
      weaponView.beginBlaster(frozen, now)
      ghost.crystal = createCrystalShot(scene, frozen, ghost.id, weaponView.muzzle)
      crystalSound.play()
    } else if (equipped === 'horn') {
      weaponView.beginHorn(frozen, now)
      ghost.horn = createHornWave(scene, frozen, ghost.id, weaponView.muzzle)
      hornSound.play()
    } else if (equipped === 'blaster') {
      weaponView.beginBlaster(frozen, now)
      ghost.shot = createSlimeShot(scene, frozen, ghost.id, weaponView.muzzle, weaponSounds.play)
    } else if (equipped === 'hammer') {
      weaponView.begin(frozen, now)
    } else {
      ghost.lasso = createYoyoLasso(layer, frozen, ghost.id)
      ghost.lasso.update(0)
    }
  }
  function finishCapture(ghost:Ghost,now:number) {
    if(ghost.caught!==null||roomProgress().count>=roomProgress().target)return
    if(ghost.lifecycle==='capturing')ghost.node.hidden=true
    ghost.crystal?.dispose();ghost.crystal=undefined;ghost.horn?.dispose();ghost.horn=undefined;ghost.shot?.dispose();ghost.shot=undefined
    ghost.lasso?.dispose();ghost.lasso=undefined
    ghost.caught=now;ghost.lifecycle='captured';ghost.node.dataset.state='captured';ghost.contact=0;ghost.node.classList.add('is-captured')
    roomProgress().count++
    if (roomProgress().count === roomProgress().target) {
      nextSpawn = Infinity
      for (const other of ghosts) {
        if (other.caught !== null) continue
        other.caught = now
        other.lifecycle = 'departing'
        other.node.dataset.state = 'departing'
        other.node.classList.add('is-departing')
      }
      stopTracking()
      say('이 구역의 일반 유령을 모두 잡았어요!')
    } else say('유령을 잡았어요! 다른 유령에 검지를 가져가세요.')
    scene.dispatchEvent(new CustomEvent('capture:success',{bubbles:true,detail:{count:roomProgress().count}}))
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
  function tick() {
    if(!active||disposed)return
    const realNow = performance.now()
    const dt=Math.min((realNow-lastTick)/1000,.05);lastTick=realNow
    if(state==='running'){
      if(lastResult&&realNow-lastResult>320){loseHand();say('손을 보여주세요. 검지 끝으로 유령에 닿아보세요.')}
      if(aim&&goal){
        const blend=1-Math.exp(-dt*20);aim.x+=(goal.x-aim.x)*blend;aim.y+=(goal.y-aim.y)*blend
        cursor.style.transform=`translate(${aim.x}px,${aim.y}px)`
      }
      if(!busy&&worker&&video.readyState>=2&&video.currentTime!==lastVideoTime&&realNow-lastSent>=50){
        busy=true;lastSent=realNow;lastVideoTime=video.currentTime;const token=session
        void createImageBitmap(video).then(frame=>{
          if(token!==session||!worker){frame.close();return}
          worker.postMessage({type:'frame',frame,timestamp:realNow},[frame])
        }).catch(()=>{if(token===session)busy=false})
      }
    }
    if(interaction){cursor.hidden=true;interaction(state==='running'&&aim?aim:null);animationFrame=state==='running'?requestAnimationFrame(tick):0;return}
    const now = huntTime(realNow)
    if (equipped !== loadout.weapon && !ghosts.some(ghost => ghost.lifecycle === 'capturing')) {
      equipped = loadout.weapon
      weaponView.sync()
    }
    if (needsLayout) { needsLayout = false; reflowGhosts() }
    weaponView.step(now,aim,dt)
    const handCanCapture=state==='running'&&!!aim&&!overMenu(aim)
    for(const ghost of ghosts){
      if (ghost.caught !== null) {
        if (now - ghost.caught >= 300) ghost.node.remove()
        continue
      }
      if (ghost.lifecycle !== 'capturing' && now >= ghost.leaveAt + ghostSettings.departure) {
        ghost.node.remove()
        continue
      }
      const pose=poseAt(ghost,now)
      ghost.node.style.transform=`translate(${pose.x-ghost.width/2}px,${pose.y-ghost.height/2}px) rotate(${ghost.rotation}rad) scaleX(${ghost.flip})`
      paintLifetime(ghost, now)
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
      const touching=handCanCapture&&aim&&canCatch(ghost,now)&&alpha&&opaqueAt(aim,pose,alpha,image.naturalWidth,image.naturalHeight)
      if(touching){if(!ghost.contact)ghost.contact=now;if(now-ghost.contact>=150)catchGhost(ghost,now)}else ghost.contact=0
    }
    ghosts = ghosts.filter(ghost => ghost.node.parentNode === layer)
    if (alpha && now >= nextSpawn && ghosts.length < ghostSettings.maxVisible) {
      nextSpawn = now + (spawn(now) ? randomDuration(ghostSettings.spawnInterval) : ghostSettings.placementRetry)
    }
    const idleAfterClear = ghosts.length === 0 && !equipped && state === 'off' &&
      roomProgress().count >= roomProgress().target
    animationFrame = idleAfterClear ? 0 : requestAnimationFrame(tick)
  }

  function pause(keepCamera = false) {
    if (pausedAt === null && active) {
      pausedAt = performance.now()
      active = false
      cancelAnimationFrame(animationFrame)
      animationFrame = 0
      scene.dataset.capturePaused = 'true'
      layer.hidden = true
      weaponView.setVisible(false)
      weaponSounds.stop(); hornSound.stop(); crystalSound.stop()
    }
    if (!keepCamera || state !== 'running') stopTracking()
    else loseHand()
  }

  function resume() {
    if (active || disposed || document.hidden || scene.dataset.backyardDialogue === 'true' || scene.dataset.cupcakeMissionActive === 'true') return
    if (pausedAt === null) { activate(); return }
    const now = performance.now()
    pausedTime += now - pausedAt
    pausedAt = null
    scene.dataset.capturePaused = 'false'
    weaponView.setVisible(true)
    layer.hidden = false
    active = true
    lastTick = now
    animationFrame = requestAnimationFrame(tick)
  }

  function deactivate() {
    weaponSounds.stop(); hornSound.stop(); crystalSound.stop()
    weaponView.setVisible(false)
    weaponView.reset()
    pausedAt = null; pausedTime = 0; nextSpawn = Infinity; needsLayout = false
    scene.dataset.capturePaused = 'false'
    layer.hidden = false
    active = false
    cancelAnimationFrame(animationFrame)
    animationFrame = 0
    stopTracking()
    for (const ghost of ghosts) {
      ghost.crystal?.dispose(); ghost.horn?.dispose(); ghost.shot?.dispose(); ghost.lasso?.dispose()
      ghost.node.remove()
    }
    ghosts = []
    recent.length = 0
    say('')
  }

  function activate() {
    if (active || disposed || document.hidden || scene.dataset.backyardDialogue === 'true' || scene.dataset.cupcakeMissionActive === 'true') return
    if (pausedAt !== null) { resume(); return }
    equipped=loadout.weapon;weaponView.sync();weaponView.setVisible(true)
    active = true
    lastTick = performance.now()
    const { count, target } = roomProgress()
    if (count < target) {
      nextSpawn = huntTime(lastTick) + randomDuration(ghostSettings.spawnInterval)
      say(loadout.weapon === 'yoyo' ? '요요 장착! 검지로 닿거나 유령을 클릭해 올가미로 잡으세요.' : '검지로 닿거나 유령을 클릭하면 잡을 수 있어요.')
      void loadSprite().catch(() => { if (active) say('유령 이미지를 불러오지 못했어요. 새로고침 후 다시 시도해주세요.') })
    } else say('이 구역의 일반 유령을 모두 잡았어요!')
    animationFrame = requestAnimationFrame(tick)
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
  window.addEventListener('resize',()=>{needsLayout=true;loseHand()},{signal:events.signal})
  scene.addEventListener('click',event=>{
    if(!active||interaction||(scene.dataset.backyardDialogue==='true'||scene.dataset.cupcakeMissionActive==='true')||roomProgress().count>=roomProgress().target)return
    const point={x:event.clientX,y:event.clientY}
    if((event.target as Element).closest('button,.hunt-dial')||overMenu(point))return
    const now=huntTime(performance.now());if(state==='off'){aim=goal=point;cursor.hidden=false;cursor.style.transform=`translate(${point.x}px,${point.y}px)`}
    const hit=[...ghosts].reverse().find(g=>canCatch(g,now)&&alpha&&opaqueAt(point,poseAt(g,now),alpha,image.naturalWidth,image.naturalHeight))
    if(hit){event.stopPropagation();catchGhost(hit,now)}
  },{signal:events.signal})
  function background() {
    if (interaction) {
      stopTracking()
      cancelAnimationFrame(animationFrame)
      animationFrame = 0
    } else pause()
  }
  function foreground() {
    if (hasRoomGhosts(scene.dataset.locationId) && scene.classList.contains('hunt--visible') &&
        !scene.closest('[hidden]') && !scene.querySelector<HTMLElement>('.hunt-hud')?.inert) resume()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) background()
    else foreground()
  }, { signal:events.signal })
  window.addEventListener('pagehide', background, { signal:events.signal })
  window.addEventListener('pageshow', event => { if (event.persisted) foreground() }, { signal:events.signal })
  return {activate,deactivate,pause,resume,beginInteraction(callback:(point:Point|null)=>void){if(interaction){interaction=callback;return}pause(true);interaction=callback;active=true;layer.hidden=true;weaponView.setVisible(false);lastTick=performance.now();cancelAnimationFrame(animationFrame);animationFrame=state==='running'?requestAnimationFrame(tick):0},endInteraction(){if(interaction){interaction(null);interaction=undefined;active=false;cancelAnimationFrame(animationFrame);animationFrame=0}stopTracking()},startInteractionTracking(){if(interaction)void startTracking()},trackingStatus:()=>({state,message:statusMessage}),toggleTracking(){if(state==='off'){void startTracking()}else{stopTracking();say('핸드트래킹을 종료했어요. 손 아이콘을 눌러 다시 켤 수 있어요.')}},dispose(){disposed=true;deactivate();weaponView.dispose();events.abort();layer.remove();video.remove();cursor.remove()}}
}
