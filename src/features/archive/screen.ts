import './style.css'
import {mountDecoration} from './decorate'
import { mountWallPublish, type PublishedPhoto } from '../hunter-wall/publish'
import TrackingWorker from './tracking.worker?worker'
import {archivePhoto,boothWeapons,frames,PHOTO_W,PHOTO_H} from './config'
import type {HandSide,WeaponId} from './config'
import {angleLerp,associate,coverCrop,Dwell,handSlots,mapPoint,outwardWeaponTransform} from './geometry'
import type {Detection,HandSlot,Point,Pose,TrackedHands,WristTrack} from './geometry'

export function mountArchive(host:HTMLElement,options:{onClosed:(published?: PublishedPhoto)=>void}){
 host.innerHTML=`<section class="archive-scene" aria-label="헌터 아카이브 포토부스"><div class="archive-stage">
 <canvas class="archive-view" width="1440" height="900" aria-label="좌우 반전 카메라와 무기·프레임 미리보기"></canvas>
 <button class="archive-back" aria-label="Back — 메뉴로 돌아가기"><img src="./todo/back.png" alt="Back"></button>
 <button class="archive-arrow archive-prev" aria-label="이전 프레임"><img src="./archive/left.png" alt=""></button>
 <button class="archive-arrow archive-next" aria-label="다음 프레임"><img src="./archive/right.png" alt=""></button>
 <button class="archive-shutter" aria-label="3초 후 촬영" disabled><img src="./archive/shutter.png" alt="촬영"></button>
 <button class="archive-menu-toggle" aria-label="무기 방울 열기"><img src="./archive/weapon.png" alt="WEAPON"><span class="archive-ring"></span></button>
 <div class="archive-bubbles" hidden>${boothWeapons.map((w,i)=>`<button class="archive-bubble" data-weapon="${w.id}" aria-label="${w.name}" style="--i:${i}"><span class="archive-bubble-float"><img src="${w.bubble??w.src}" alt=""><span class="archive-ring"></span></span></button>`).join('')}</div>
 <div class="archive-hand-choice"><span>마우스 테스트 · 장착할 손</span><button data-hand="Left" aria-pressed="false">왼손</button><button data-hand="Right" aria-pressed="true">오른손</button><button class="archive-unequip">무기 해제</button></div>
 <output class="archive-countdown" aria-live="assertive"></output><i class="archive-flash"></i>
 <div class="archive-message"><p role="status" aria-live="polite">카메라를 준비하고 있어요.</p><button class="archive-retry-camera">카메라 재시도</button><button class="archive-retry-tracking" hidden>손 인식 재시도</button><small>검지를 무기 버튼에 0.4초, 방울에 0.5초 대세요. 영상은 기기에만 머물러요.</small></div>
 <div class="archive-preview" hidden><img class="archive-photo" alt="촬영된 헌터 사진"><div><button class="archive-retake">다시 찍기</button><button class="archive-decorate">DECORATE</button><a class="archive-download" download="ghost-hunter-photo.png">SAVE PHOTO</a><button class="archive-publish" type="button">ADD TO HUNTER WALL</button></div><p role="status"></p></div>
 </div></section>`
 const q=<T extends HTMLElement>(s:string)=>host.querySelector<T>(s)!
 const scene=q<HTMLElement>('.archive-scene'),stage=q<HTMLElement>('.archive-stage'),canvas=q<HTMLCanvasElement>('.archive-view'),ctx=canvas.getContext('2d')!
 const shutter=q<HTMLButtonElement>('.archive-shutter'),menuButton=q<HTMLButtonElement>('.archive-menu-toggle'),bubbleBox=q<HTMLElement>('.archive-bubbles'),message=q<HTMLElement>('.archive-message p'),preview=q<HTMLElement>('.archive-preview'),count=q<HTMLOutputElement>('.archive-countdown')
 const video=document.createElement('video');video.muted=true;video.playsInline=true
 const events=new AbortController(),images=new Map<string,HTMLImageElement>()
 const sides = ['Left', 'Right'] as const
 const slots = sides.flatMap(side => handSlots[side].map(slot => ({ side, slot, dwell: new Dwell() })))
 const poses: Partial<Record<HandSlot, Pose>> = {}
 const raw: Partial<Record<HandSlot, WristTrack>> = {}
 let editing=false
 let captureId = ''
 const publish = mountWallPublish(host, photo => close(photo))
 const editor=mountDecoration(stage,{onBack:()=>{editing=false;stopTick();stopCamera();preview.hidden=false;lock()},onCamera:()=>void startCamera(), onPublish: render => {
  editor.suspend()
  void publish.show(captureId, render)
 }})
 let active=false,disposed=false,epoch=0,stream:MediaStream|undefined,worker:Worker|undefined,workerReady=false,busy=false,raf=0,lastInference=0,lastVideoTime=-1,assetsReady=false,frame=archivePhoto.frame,deadline=0,capturePending=false,menuOpen=false,menuSince=0,selectedHand:HandSide='Right',mouseTest=false,cameraReady=false,loadingCamera=false,photoUrl='',lastTick=0
 const arrows=[q<HTMLButtonElement>('.archive-prev'),q<HTMLButtonElement>('.archive-next')]
 const bubbles=[...host.querySelectorAll<HTMLButtonElement>('.archive-bubble')]
 const rings = new Map([menuButton, ...bubbles].map(button => [button, button.querySelector<HTMLElement>('.archive-ring')!]))
 const litRings = new Map<HTMLElement, number>()
 const progress = new Map<HTMLElement, number>()
 let paintPending = true
 const fan=[[.16,.59],[.21,.46],[.3,.4],[.4,.46],[.46,.6]]
 bubbles.forEach((b,i)=>{b.style.left=fan[i]![0]*100+'%';b.style.top=fan[i]![1]*100+'%'})
 const loadImage=(src:string)=>{if(images.has(src))return Promise.resolve();return new Promise<void>((resolve,reject)=>{const img=new Image();img.onload=()=>{images.set(src,img);resolve()};img.onerror=()=>reject(Error(src));img.src=src})}
 let loadingAssets:Promise<void>|undefined
 function loadAssets(){return loadingAssets??=Promise.all([...frames.map(f=>f.src),...boothWeapons.map(w=>w.src),'./archive/title.png','./hunt/cupcake/body.png','./hunt/cupcake/cream.png','./hunt/cupcake/angry.png'].map(loadImage)).then(()=>{assetsReady=true;invalidatePreview()}).catch(e=>{loadingAssets=undefined;throw e})}
 function clearRings() {
  for (const ring of litRings.keys()) ring.style.setProperty('--progress', '0deg')
  litRings.clear()
 }
 function scheduleTick() {
  if (!raf && active && !document.hidden && (editing || (preview.hidden && (cameraReady || paintPending)))) {
   raf = requestAnimationFrame(tick)
  }
 }
 function invalidatePreview() {
  paintPending = true
  scheduleTick()
 }
 function stopTick() {
  cancelAnimationFrame(raf)
  raf = 0
 }
 function pausePreviewCamera() {
  video.pause()
  stream?.getVideoTracks().forEach(track => { track.enabled = false })
 }
 function resumePreviewCamera() {
  if (!cameraReady || !video.paused) return
  stream?.getVideoTracks().forEach(track => { track.enabled = true })
  const token = epoch
  void video.play().catch(() => { if (active && token === epoch) void startCamera() })
 }
 function setMenu(open:boolean){menuOpen=open;bubbleBox.hidden=!open;menuButton.setAttribute('aria-expanded',String(open));menuSince=performance.now();slots.forEach(({ dwell }) => dwell.reset());clearRings()}
 function chooseSide(side:HandSide){selectedHand=side;host.querySelectorAll<HTMLButtonElement>('[data-hand]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hand===side)))}
 function equip(side:HandSide,id:WeaponId){if(deadline||!active||!preview.hidden)return;archivePhoto.weapons[side]=id;chooseSide(side);stage.dataset.equipped=id;message.textContent=`${side==='Left'?'왼손':'오른손'}에 ${boothWeapons.find(w=>w.id===id)!.name} 장착!`;setMenu(false);menuButton.classList.remove('selected');void menuButton.offsetWidth;menuButton.classList.add('selected');invalidatePreview()}
 function lock(){shutter.disabled=!cameraReady||!assetsReady||!!deadline||capturePending||!preview.hidden;arrows.forEach(b=>b.disabled=!!deadline||capturePending||!preview.hidden);menuButton.disabled=!!deadline||capturePending}
 function stopCamera(){editor.suspend();epoch++;deadline=0;capturePending=false;count.textContent='';loadingCamera=false;cameraReady=false;workerReady=false;busy=false;worker?.terminate();worker=undefined;stream?.getTracks().forEach(t=>t.stop());stream=undefined;video.pause();video.srcObject=null;slots.forEach(({ slot }) => { delete poses[slot]; delete raw[slot] });slots.forEach(({ dwell }) => dwell.reset());clearRings();lock();invalidatePreview()}
 function beginTracking(token:number){worker?.terminate();workerReady=false;busy=false;lastVideoTime=-1
  try{worker=new TrackingWorker();worker.onmessage=({data})=>{
   if(!active||token!==epoch)return
   if(data.type==='ready'){workerReady=true;q<HTMLElement>('.archive-retry-tracking').hidden=true;message.textContent='두 사람의 손을 최대 네 개까지 인식해요. 무기 없이도 촬영할 수 있어요.'}
   if(data.type==='error'){busy=false;workerReady=false;worker?.terminate();worker=undefined;message.textContent='손 인식 모델을 불러오지 못했어요. 마우스 선택과 촬영은 계속 사용할 수 있어요.';q<HTMLElement>('.archive-retry-tracking').hidden=false}
   if(data.type==='result'){
    busy=false
    if(publish.open||(!editing&&!preview.hidden))return
    const now = performance.now()
    const assigned = trackHands(data.hands, now)
    if(editing)editor.onHands(assigned,video.videoWidth,video.videoHeight,now)
    else updateHands(assigned,now)
   }
   if(editing&&data.type!=='result')editor.cameraStatus(data.type==='ready'?'한 손의 검지를 접었다 펴주세요. 영상은 표시되지 않아요.':message.textContent??'')
  };worker.onerror=()=>{if(token!==epoch)return;busy=false;workerReady=false;message.textContent='손 인식 오류예요. 손 인식 재시도를 눌러주세요.';q<HTMLElement>('.archive-retry-tracking').hidden=false;if(editing)editor.cameraStatus(message.textContent??'')}
  worker.postMessage({type:'init',base:new URL('./hand-tracking/',document.baseURI).href})
  }catch{message.textContent='이 브라우저에서는 손 인식을 시작할 수 없어요. 마우스로 선택해주세요.';if(editing)editor.cameraStatus(message.textContent)}
 }
 async function startCamera(){if(loadingCamera||!active)return;stopCamera();loadingCamera=true;const token=epoch;message.textContent='카메라 권한을 허용해주세요.';if(editing)editor.cameraStatus(message.textContent);q<HTMLElement>('.archive-retry-camera').hidden=true
  try{if(!navigator.mediaDevices?.getUserMedia)throw Error('secure')
   const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}},audio:false})
   if(!active||token!==epoch){acquired.getTracks().forEach(t=>t.stop());return}stream=acquired;video.srcObject=acquired;await video.play();if(!active||token!==epoch)return
   cameraReady=video.videoWidth>0;loadingCamera=false;message.textContent='카메라 연결 완료. 손 인식 모델을 준비하고 있어요.';beginTracking(token);lock();invalidatePreview()
   acquired.getVideoTracks()[0]?.addEventListener('ended',()=>{if(active&&token===epoch){stopCamera();message.textContent='카메라 연결이 끊겼어요. 재시도해주세요.';q<HTMLElement>('.archive-retry-camera').hidden=false;if(editing)editor.cameraStatus(message.textContent??'')}},{once:true})
  }catch(error){if(!active||token!==epoch)return;loadingCamera=false;cameraReady=false;const name=error instanceof DOMException?error.name:'';message.textContent=name==='NotAllowedError'?'카메라 권한이 거부되었어요. 주소창의 카메라 권한을 허용한 뒤 재시도해주세요.':name==='NotFoundError'?'카메라를 찾지 못했어요. 연결한 뒤 재시도해주세요.':'카메라를 열 수 없어요. 다른 앱의 사용 여부와 HTTPS 연결을 확인한 뒤 재시도해주세요.';q<HTMLElement>('.archive-retry-camera').hidden=false;if(editing)editor.cameraStatus(message.textContent??'');lock()}
 }
 function trackHands(hands: Detection[], now: number): TrackedHands {
  const assigned = associate(hands, raw, now)
  for (const { slot } of slots) {
   const wrist = assigned[slot]?.points[0]
   if (!wrist) continue
   const old = raw[slot]
   const previous = old && now - old.seen < 550 ? old : undefined
   const dt = previous ? Math.max(1, now - previous.seen) : 1
   raw[slot] = {
    x: wrist.x, y: wrist.y, seen: now,
    vx: previous ? (wrist.x - previous.x) / dt : 0,
    vy: previous ? (wrist.y - previous.y) / dt : 0,
   }
  }
  return assigned
 }
 function updateHands(assigned: TrackedHands, now: number) {
  const rect = frames[frame]!.window
  for (const { slot } of slots) {
   const ps = assigned[slot]?.points
   if (!ps) continue
   const palm={x:(ps[0]!.x+ps[5]!.x+ps[9]!.x+ps[17]!.x)/4,y:(ps[0]!.y+ps[5]!.y+ps[9]!.y+ps[17]!.y)/4}
   const center=mapPoint(palm,video.videoWidth,video.videoHeight,rect),wrist=mapPoint(ps[0]!,video.videoWidth,video.videoHeight,rect),middle=mapPoint(ps[9]!,video.videoWidth,video.videoHeight,rect),a=mapPoint(ps[5]!,video.videoWidth,video.videoHeight,rect),b=mapPoint(ps[17]!,video.videoWidth,video.videoHeight,rect)
   const width=Math.max(22,Math.min(rect.w*.29,Math.hypot(a.x-b.x,a.y-b.y))),angle=Math.atan2(middle.y-wrist.y,middle.x-wrist.x)+Math.PI/2,tip=mapPoint(ps[8]!,video.videoWidth,video.videoHeight,rect),old=poses[slot]
   const k=old&&now-old.seen<350?1-Math.exp(-(now-old.seen)/45):1,sk=old&&now-old.seen<350?1-Math.exp(-(now-old.seen)/110):1
   poses[slot]={x:old?old.x+(center.x-old.x)*k:center.x,y:old?old.y+(center.y-old.y)*k:center.y,angle:old?angleLerp(old.angle,angle,k):angle,width:old?old.width+(width-old.width)*sk:width,tip,seen:now,vx:0,vy:0,appeared:!old||now-old.seen>400?now:old.appeared}
  }
 }
 function hit(point:Point,button:HTMLElement){const sr=stage.getBoundingClientRect(),r=button.getBoundingClientRect(),x=sr.x+point.x/PHOTO_W*sr.width,y=sr.y+point.y/PHOTO_H*sr.height;return Math.hypot((x-(r.x+r.width/2))/(r.width/2),(y-(r.y+r.height/2))/(r.height/2))<=1}
 function dwell(now:number){if(deadline||capturePending||!preview.hidden)return
  progress.clear()
  for(const { side, slot, dwell } of slots){const p=poses[slot];if(!p||now-p.seen>160){dwell.reset();continue}
   let target:HTMLButtonElement|undefined;if(menuOpen&&now-menuSince>550)target=bubbles.find(b=>hit(p.tip,b));else if(!menuOpen&&now-menuSince>450&&hit(p.tip,menuButton))target=menuButton
   const id=target?.dataset.weapon??(target?'open':''),d=dwell.update(id,now,menuOpen?500:400)
   if (target) {
    const ring = rings.get(target)!
    progress.set(ring, Math.max(progress.get(ring) ?? 0, d.progress * 360))
   }
   if(d.fire){if(id==='open'){chooseSide(side);setMenu(true)}else equip(side,id as WeaponId);return}
  }
  for (const ring of litRings.keys()) {
   if (!progress.get(ring)) { ring.style.setProperty('--progress','0deg'); litRings.delete(ring) }
  }
  for (const [ring, value] of progress) {
   if (value) {
    if (litRings.get(ring) !== value) ring.style.setProperty('--progress', value+'deg')
    litRings.set(ring, value)
   }
  }
 }
 function drawWeapon(c:CanvasRenderingContext2D,side:HandSide,p:Pose,now:number){
  const id=archivePhoto.weapons[side],w=boothWeapons.find(w=>w.id===id);if(!w)return
  const image=images.get(w.src);if(!image)return;const alpha=Math.max(0,Math.min(1,1-(now-p.seen-250)/300))*Math.min(1,(now-(p.appeared??(now-140)))/140);if(!alpha)return
  const width=p.width*w.scale,height=width*image.height/image.width
  const r=frames[frame]!.window
  const facing=outwardWeaponTransform(p.x,r.x+r.w/2,p.angle+w.angle,w.grip,w.end,image.height/image.width)
  c.save();c.globalAlpha=alpha;c.translate(p.x,p.y);c.rotate(facing.angle);c.scale(facing.mirror,1);c.drawImage(image,-width*w.grip[0],-height*w.grip[1],width,height);c.restore()
 }
 function render(c:CanvasRenderingContext2D,w:number,h:number,now:number){
  c.save();c.setTransform(w/PHOTO_W,0,0,h/PHOTO_H,0,0);c.clearRect(0,0,PHOTO_W,PHOTO_H);const f=frames[frame]!,r=f.window
  c.fillStyle='#142124';c.fillRect(0,0,PHOTO_W,PHOTO_H)
  c.save();c.beginPath();c.rect(r.x,r.y,r.w,r.h);c.clip()
  if(cameraReady&&video.readyState>=2){const crop=coverCrop(video.videoWidth,video.videoHeight,r.w,r.h);c.save();c.translate(r.x+r.w,r.y);c.scale(-1,1);c.drawImage(video,crop.x,crop.y,crop.w,crop.h,0,0,r.w,r.h);c.restore()}
  else{c.fillStyle='#1a2933';c.fillRect(r.x,r.y,r.w,r.h)}
  for (const side of sides) {
   for (const slot of handSlots[side]) {
    const pose = poses[slot]
    if (!pose || now - pose.seen >= 550) continue
    drawWeapon(c, side, pose, now)
   }
   if (mouseTest && archivePhoto.weapons[side] && handSlots[side].every(slot => !poses[slot])) {
    drawWeapon(c,side,{x:r.x+r.w*(side==='Left'?.27:.75),y:r.y+r.h*.68,width:r.w*.075,angle:side==='Left'?-.22:.22,tip:{x:0,y:0},seen:now,vx:0,vy:0},now)
   }
  }
  c.restore()
  const image=images.get(f.src);if(image)c.drawImage(image,0,0,PHOTO_W,PHOTO_H)
  if(frame===0){const title=images.get('./archive/title.png');if(title)c.drawImage(title,976,1342,929,106)}
  else{const body=images.get('./hunt/cupcake/body.png'),cream=images.get('./hunt/cupcake/cream.png'),angry=images.get('./hunt/cupcake/angry.png');if(body&&cream){c.drawImage(body,302,1210,690,391);c.drawImage(cream,405,970,483,380)}if(angry)c.drawImage(angry,1918,1180,704,439)}
  c.restore()
 }
 async function capture(now:number){if(capturePending||!active||!cameraReady)return;capturePending=true;deadline=0;count.textContent='';lock()
  const token=epoch,output=document.createElement('canvas');output.width=PHOTO_W;output.height=PHOTO_H;render(output.getContext('2d')!,PHOTO_W,PHOTO_H,now)
  q<HTMLElement>('.archive-flash').animate([{opacity:.8},{opacity:0}],{duration:250})
  const blob=await new Promise<Blob|null>(resolve=>output.toBlob(resolve,'image/png'))
  if(!active||token!==epoch)return;capturePending=false;if(!blob){message.textContent='사진 저장에 실패했어요. 다시 촬영해주세요.';lock();return}
  captureId = crypto.randomUUID()
  if(archivePhoto.url)URL.revokeObjectURL(archivePhoto.url);archivePhoto.blob=blob;archivePhoto.frame=frame;archivePhoto.url=URL.createObjectURL(blob);photoUrl=archivePhoto.url
  q<HTMLImageElement>('.archive-photo').src=photoUrl;q<HTMLAnchorElement>('.archive-download').href=photoUrl;preview.hidden=false;stopTick();pausePreviewCamera();message.textContent='찰칵! 사진이 완성됐어요.';stage.dataset.captures=String(Number(stage.dataset.captures??0)+1);lock()
 }
 function tick(now:number){raf=0;if(!active||document.hidden||(!editing&&!preview.hidden))return
  if(paintPending||now-lastTick>=1000/30){lastTick=now;paintPending=false;if(editing)editor.tick(now);else{render(ctx,canvas.width,canvas.height,now);dwell(now)}}
  if(deadline){const seconds=String(Math.max(1,Math.ceil((deadline-now)/1000)));if(count.textContent!==seconds)count.textContent=seconds;if(now>=deadline)void capture(now)}
  if(!publish.open&&cameraReady&&workerReady&&!busy&&(editing||preview.hidden)&&now-lastInference>65&&video.currentTime!==lastVideoTime){busy=true;lastInference=now;lastVideoTime=video.currentTime;const token=epoch
   void createImageBitmap(video,{resizeWidth:640,resizeHeight:Math.round(640*video.videoHeight/video.videoWidth)}).then(bitmap=>{if(!active||token!==epoch||!worker){bitmap.close();return}worker.postMessage({type:'frame',frame:bitmap,timestamp:now},[bitmap])}).catch(()=>{if(token===epoch)busy=false})
  }
  scheduleTick()
 }
 arrows.forEach(b=>b.addEventListener('click',()=>{if(b.disabled)return;frame=(frame+1)%2;archivePhoto.frame=frame;stage.dataset.frame=String(frame);slots.forEach(({ slot }) => { delete poses[slot] });lock();invalidatePreview()},{signal:events.signal}))
 menuButton.addEventListener('click',()=>{if(!deadline){mouseTest=true;setMenu(!menuOpen)}},{signal:events.signal})
 bubbles.forEach(b=>b.addEventListener('click',()=>{mouseTest=true;equip(selectedHand,b.dataset.weapon as WeaponId)},{signal:events.signal}))
 host.querySelectorAll<HTMLButtonElement>('[data-hand]').forEach(b=>b.addEventListener('click',()=>chooseSide(b.dataset.hand as HandSide),{signal:events.signal}))
 q<HTMLElement>('.archive-unequip').addEventListener('click',()=>{if(!deadline){archivePhoto.weapons[selectedHand]=null;invalidatePreview()}},{signal:events.signal})
 shutter.addEventListener('click',()=>{if(shutter.disabled)return;setMenu(false);deadline=performance.now()+3000;count.textContent='3';lock()},{signal:events.signal})
 q<HTMLElement>('.archive-retry-camera').addEventListener('click',()=>void startCamera(),{signal:events.signal})
 q<HTMLElement>('.archive-retry-tracking').addEventListener('click',()=>{if(cameraReady)beginTracking(epoch)},{signal:events.signal})
 q<HTMLElement>('.archive-retake').addEventListener('click',()=>{
  preview.hidden=true;preview.querySelector('p')!.textContent=''
  if(cameraReady){resumePreviewCamera();if(!worker)beginTracking(epoch)}else void startCamera()
  lock();invalidatePreview()
 },{signal:events.signal})
 q<HTMLElement>('.archive-decorate').addEventListener('click',()=>{if(!archivePhoto.blob||editing)return;editing=true;setMenu(false);preview.hidden=true;void editor.open(archivePhoto.url,frames[archivePhoto.frame]!.window).then(()=>{if(!active||!editing)return;if(cameraReady){resumePreviewCamera();if(!worker)beginTracking(epoch)}else editor.cameraStatus('마우스로 그리거나 손 인식 시작을 눌러주세요.');scheduleTick()})},{signal:events.signal})
 q<HTMLElement>('.archive-publish').addEventListener('click', () => {
  const blob = archivePhoto.blob
  if (active && blob && !preview.hidden) void publish.show(captureId, () => Promise.resolve(blob))
 }, { signal: events.signal })
 function close(published?: PublishedPhoto){if(!active)return;publish.close();editing=false;editor.close();active=false;deadline=0;capturePending=false;stopTick();stopCamera();setMenu(false);count.textContent='';host.hidden=true;options.onClosed(published)}
 q<HTMLElement>('.archive-back').addEventListener('click',()=>close(),{signal:events.signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&active){stopTick();deadline=0;capturePending=false;count.textContent='';stopCamera();message.textContent='카메라를 일시 중지했어요. 돌아오면 재시도해주세요.';q<HTMLElement>('.archive-retry-camera').hidden=false;if(editing)editor.cameraStatus(message.textContent??'')}else scheduleTick()},{signal:events.signal})
 return {
  async open(returnTo: 'menu' | 'wall' | 'hunt' = 'menu') {
   if (disposed || active) return
   active = true
   host.hidden = false
   preview.hidden = true
   frame = archivePhoto.frame
   stage.dataset.frame = String(frame)
   const back = q<HTMLButtonElement>('.archive-back')
   const destinations = { menu: '메뉴로', wall: 'Hunter Wall로', hunt: '사냥 화면으로' }
   back.setAttribute('aria-label', `Back — ${destinations[returnTo]} 돌아가기`)
   if (returnTo === 'hunt') back.focus({ preventScroll: true })
   scene.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 })
   void startCamera()
   invalidatePreview()
   try {
    await loadAssets()
    if (active) lock()
   } catch {
    if (active) message.textContent = '프레임 또는 무기 이미지를 불러오지 못했어요. Back으로 돌아갔다가 다시 열어주세요.'
   }
  },
  close,
  dispose(){disposed=true;publish.close();editing=false;editor.dispose();active=false;deadline=0;stopTick();stopCamera();events.abort();scene.getAnimations({subtree:true}).forEach(a=>a.cancel());host.innerHTML=''},
 }
}
