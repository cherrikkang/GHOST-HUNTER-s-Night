import './style.css'
import {mountDecoration} from './decorate'
import { mountWallPublish, type PublishedPhoto } from '../hunter-wall/publish'
import TrackingWorker from './tracking.worker?worker'
import {archivePhoto,boothWeapons,frames,PHOTO_W,PHOTO_H} from './config'
import type {HandSide,WeaponId} from './config'
import {angleLerp,associate,coverCrop,Dwell,mapPoint,outwardWeaponTransform} from './geometry'
import type {Detection,Point,Pose} from './geometry'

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
 const events=new AbortController(),images=new Map<string,HTMLImageElement>(),poses:Partial<Record<HandSide,Pose>>={},raw:Partial<Record<HandSide,Pose>>={}
 const dwells={Left:new Dwell(),Right:new Dwell()}
 let editing=false
 let captureId = ''
 const publish = mountWallPublish(host, photo => close(photo))
 const editor=mountDecoration(stage,{onBack:()=>{editing=false;stopCamera();cancelAnimationFrame(raf);preview.hidden=false;lock()},onCamera:()=>void startCamera(), onPublish: render => {
  editor.suspend()
  void publish.show(captureId, render)
 }})
 let active=false,disposed=false,epoch=0,stream:MediaStream|undefined,worker:Worker|undefined,workerReady=false,busy=false,raf=0,lastInference=0,lastVideoTime=-1,assetsReady=false,frame=archivePhoto.frame,deadline=0,capturePending=false,menuOpen=false,menuSince=0,selectedHand:HandSide='Right',mouseTest=false,cameraReady=false,loadingCamera=false,photoUrl='',lastTick=0
 const arrows=[q<HTMLButtonElement>('.archive-prev'),q<HTMLButtonElement>('.archive-next')]
 const bubbles=[...host.querySelectorAll<HTMLButtonElement>('.archive-bubble')]
 const fan=[[.16,.59],[.21,.46],[.3,.4],[.4,.46],[.46,.6]]
 bubbles.forEach((b,i)=>{b.style.left=fan[i]![0]*100+'%';b.style.top=fan[i]![1]*100+'%'})
 const loadImage=(src:string)=>{if(images.has(src))return Promise.resolve();return new Promise<void>((resolve,reject)=>{const img=new Image();img.onload=()=>{images.set(src,img);resolve()};img.onerror=()=>reject(Error(src));img.src=src})}
 let loadingAssets:Promise<void>|undefined
 function loadAssets(){return loadingAssets??=Promise.all([...frames.map(f=>f.src),...boothWeapons.map(w=>w.src),'./archive/title.png','./hunt/cupcake/body.png','./hunt/cupcake/cream.png','./hunt/cupcake/angry.png'].map(loadImage)).then(()=>{assetsReady=true}).catch(e=>{loadingAssets=undefined;throw e})}
 function setMenu(open:boolean){menuOpen=open;bubbleBox.hidden=!open;menuButton.setAttribute('aria-expanded',String(open));menuSince=performance.now();dwells.Left.reset();dwells.Right.reset();host.querySelectorAll<HTMLElement>('.archive-ring').forEach(r=>r.style.setProperty('--progress','0deg'))}
 function chooseSide(side:HandSide){selectedHand=side;host.querySelectorAll<HTMLButtonElement>('[data-hand]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hand===side)))}
 function equip(side:HandSide,id:WeaponId){if(deadline||!active||!preview.hidden)return;archivePhoto.weapons[side]=id;chooseSide(side);stage.dataset.equipped=id;message.textContent=`${side==='Left'?'왼손':'오른손'}에 ${boothWeapons.find(w=>w.id===id)!.name} 장착!`;setMenu(false);menuButton.classList.remove('selected');void menuButton.offsetWidth;menuButton.classList.add('selected')}
 function lock(){shutter.disabled=!cameraReady||!assetsReady||!!deadline||capturePending||!preview.hidden;arrows.forEach(b=>b.disabled=!!deadline||capturePending||!preview.hidden);menuButton.disabled=!!deadline||capturePending}
 function stopCamera(){editor.suspend();epoch++;deadline=0;capturePending=false;count.textContent='';loadingCamera=false;cameraReady=false;workerReady=false;busy=false;worker?.terminate();worker=undefined;stream?.getTracks().forEach(t=>t.stop());stream=undefined;video.pause();video.srcObject=null;delete poses.Left;delete poses.Right;delete raw.Left;delete raw.Right;dwells.Left.reset();dwells.Right.reset();lock()}
 function beginTracking(token:number){worker?.terminate();workerReady=false;busy=false;lastVideoTime=-1
  try{worker=new TrackingWorker();worker.onmessage=({data})=>{
   if(!active||token!==epoch)return
   if(data.type==='ready'){workerReady=true;q<HTMLElement>('.archive-retry-tracking').hidden=true;message.textContent='양손을 보여주세요. 무기 없이도 촬영할 수 있어요.'}
   if(data.type==='error'){busy=false;workerReady=false;worker?.terminate();worker=undefined;message.textContent='손 인식 모델을 불러오지 못했어요. 마우스 선택과 촬영은 계속 사용할 수 있어요.';q<HTMLElement>('.archive-retry-tracking').hidden=false}
   if(data.type==='result'){busy=false;if(publish.open)return;if(editing)editor.onHands(data.hands,video.videoWidth,video.videoHeight,performance.now());else updateHands(data.hands,performance.now())}
   if(editing&&data.type!=='result')editor.cameraStatus(data.type==='ready'?'한 손의 검지를 접었다 펴주세요. 영상은 표시되지 않아요.':message.textContent??'')
  };worker.onerror=()=>{if(token!==epoch)return;busy=false;workerReady=false;message.textContent='손 인식 오류예요. 손 인식 재시도를 눌러주세요.';q<HTMLElement>('.archive-retry-tracking').hidden=false;if(editing)editor.cameraStatus(message.textContent??'')}
  worker.postMessage({type:'init',base:new URL('./hand-tracking/',document.baseURI).href})
  }catch{message.textContent='이 브라우저에서는 손 인식을 시작할 수 없어요. 마우스로 선택해주세요.';if(editing)editor.cameraStatus(message.textContent)}
 }
 async function startCamera(){if(loadingCamera||!active)return;stopCamera();loadingCamera=true;const token=epoch;message.textContent='카메라 권한을 허용해주세요.';if(editing)editor.cameraStatus(message.textContent);q<HTMLElement>('.archive-retry-camera').hidden=true
  try{if(!navigator.mediaDevices?.getUserMedia)throw Error('secure')
   const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}},audio:false})
   if(!active||token!==epoch){acquired.getTracks().forEach(t=>t.stop());return}stream=acquired;video.srcObject=acquired;await video.play();if(!active||token!==epoch)return
   cameraReady=video.videoWidth>0;loadingCamera=false;message.textContent='카메라 연결 완료. 양손 인식 모델을 준비하고 있어요.';beginTracking(token);lock()
   acquired.getVideoTracks()[0]?.addEventListener('ended',()=>{if(active&&token===epoch){stopCamera();message.textContent='카메라 연결이 끊겼어요. 재시도해주세요.';q<HTMLElement>('.archive-retry-camera').hidden=false;if(editing)editor.cameraStatus(message.textContent??'')}},{once:true})
  }catch(error){if(!active||token!==epoch)return;loadingCamera=false;cameraReady=false;const name=error instanceof DOMException?error.name:'';message.textContent=name==='NotAllowedError'?'카메라 권한이 거부되었어요. 주소창의 카메라 권한을 허용한 뒤 재시도해주세요.':name==='NotFoundError'?'카메라를 찾지 못했어요. 연결한 뒤 재시도해주세요.':'카메라를 열 수 없어요. 다른 앱의 사용 여부와 HTTPS 연결을 확인한 뒤 재시도해주세요.';q<HTMLElement>('.archive-retry-camera').hidden=false;if(editing)editor.cameraStatus(message.textContent??'');lock()}
 }
 function updateHands(hands:Detection[],now:number){
  const assigned=associate(hands,raw,now),rect=frames[frame]!.window
  for(const side of ['Left','Right'] as HandSide[]){const hand=assigned[side];if(!hand)continue;const ps=hand.points;if(ps.length<21)continue
   const palm={x:(ps[0]!.x+ps[5]!.x+ps[9]!.x+ps[17]!.x)/4,y:(ps[0]!.y+ps[5]!.y+ps[9]!.y+ps[17]!.y)/4}
   const previous=raw[side],dt=previous?Math.max(1,now-previous.seen):1
   raw[side]={x:ps[0]!.x,y:ps[0]!.y,seen:now,width:0,angle:0,tip:ps[8]!,vx:previous?(ps[0]!.x-previous.x)/dt:0,vy:previous?(ps[0]!.y-previous.y)/dt:0}
   const center=mapPoint(palm,video.videoWidth,video.videoHeight,rect),wrist=mapPoint(ps[0]!,video.videoWidth,video.videoHeight,rect),middle=mapPoint(ps[9]!,video.videoWidth,video.videoHeight,rect),a=mapPoint(ps[5]!,video.videoWidth,video.videoHeight,rect),b=mapPoint(ps[17]!,video.videoWidth,video.videoHeight,rect)
   const width=Math.max(22,Math.min(rect.w*.29,Math.hypot(a.x-b.x,a.y-b.y))),angle=Math.atan2(middle.y-wrist.y,middle.x-wrist.x)+Math.PI/2,tip=mapPoint(ps[8]!,video.videoWidth,video.videoHeight,rect),old=poses[side]
   const k=old&&now-old.seen<350?1-Math.exp(-(now-old.seen)/45):1,sk=old&&now-old.seen<350?1-Math.exp(-(now-old.seen)/110):1
   poses[side]={x:old?old.x+(center.x-old.x)*k:center.x,y:old?old.y+(center.y-old.y)*k:center.y,angle:old?angleLerp(old.angle,angle,k):angle,width:old?old.width+(width-old.width)*sk:width,tip,seen:now,vx:0,vy:0,appeared:!old||now-old.seen>400?now:old.appeared}
  }
 }
 function hit(point:Point,button:HTMLElement){const sr=stage.getBoundingClientRect(),r=button.getBoundingClientRect(),x=sr.x+point.x/PHOTO_W*sr.width,y=sr.y+point.y/PHOTO_H*sr.height;return Math.hypot((x-(r.x+r.width/2))/(r.width/2),(y-(r.y+r.height/2))/(r.height/2))<=1}
 function dwell(now:number){if(deadline||capturePending||!preview.hidden)return
  host.querySelectorAll<HTMLElement>('.archive-ring').forEach(r=>r.style.setProperty('--progress','0deg'))
  for(const side of ['Left','Right'] as HandSide[]){const p=poses[side];if(!p||now-p.seen>160){dwells[side].reset();continue}
   let target:HTMLElement|undefined;if(menuOpen&&now-menuSince>550)target=bubbles.find(b=>hit(p.tip,b));else if(!menuOpen&&now-menuSince>450&&hit(p.tip,menuButton))target=menuButton
   const id=target?.dataset.weapon??(target?'open':''),d=dwells[side].update(id,now,menuOpen?500:400)
   target?.querySelector<HTMLElement>('.archive-ring')?.style.setProperty('--progress',d.progress*360+'deg')
   if(d.fire){if(id==='open'){chooseSide(side);setMenu(true)}else equip(side,id as WeaponId);break}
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
  for(const side of ['Left','Right'] as HandSide[]){const p=poses[side];if(p)drawWeapon(c,side,p,now);else if(mouseTest&&archivePhoto.weapons[side])drawWeapon(c,side,{x:r.x+r.w*(side==='Left'?.27:.75),y:r.y+r.h*.68,width:r.w*.075,angle:side==='Left'?-.22:.22,tip:{x:0,y:0},seen:now,vx:0,vy:0},now)}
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
  q<HTMLImageElement>('.archive-photo').src=photoUrl;q<HTMLAnchorElement>('.archive-download').href=photoUrl;preview.hidden=false;workerReady=false;cancelAnimationFrame(raf);message.textContent='찰칵! 사진이 완성됐어요.';stage.dataset.captures=String(Number(stage.dataset.captures??0)+1);lock()
 }
 function tick(now:number){if(!active)return;raf=requestAnimationFrame(tick);if(document.hidden)return
  if(now-lastTick>=1000/30){lastTick=now;if(editing)editor.tick(now);else{render(ctx,canvas.width,canvas.height,now);dwell(now)}}
  if(deadline){count.textContent=String(Math.max(1,Math.ceil((deadline-now)/1000)));if(now>=deadline)void capture(now)}
  if(!publish.open&&cameraReady&&workerReady&&!busy&&(editing||preview.hidden)&&now-lastInference>65&&video.currentTime!==lastVideoTime){busy=true;lastInference=now;lastVideoTime=video.currentTime;const token=epoch
   void createImageBitmap(video,{resizeWidth:640,resizeHeight:Math.round(640*video.videoHeight/video.videoWidth)}).then(bitmap=>{if(!active||token!==epoch||!worker){bitmap.close();return}worker.postMessage({type:'frame',frame:bitmap,timestamp:now},[bitmap])}).catch(()=>{if(token===epoch)busy=false})
  }
 }
 arrows.forEach(b=>b.addEventListener('click',()=>{if(b.disabled)return;frame=(frame+1)%2;archivePhoto.frame=frame;stage.dataset.frame=String(frame);delete poses.Left;delete poses.Right;lock()},{signal:events.signal}))
 menuButton.addEventListener('click',()=>{if(!deadline){mouseTest=true;setMenu(!menuOpen)}},{signal:events.signal})
 bubbles.forEach(b=>b.addEventListener('click',()=>{mouseTest=true;equip(selectedHand,b.dataset.weapon as WeaponId)},{signal:events.signal}))
 host.querySelectorAll<HTMLButtonElement>('[data-hand]').forEach(b=>b.addEventListener('click',()=>chooseSide(b.dataset.hand as HandSide),{signal:events.signal}))
 q<HTMLElement>('.archive-unequip').addEventListener('click',()=>{if(!deadline)archivePhoto.weapons[selectedHand]=null},{signal:events.signal})
 shutter.addEventListener('click',()=>{if(shutter.disabled)return;setMenu(false);deadline=performance.now()+3000;count.textContent='3';lock()},{signal:events.signal})
 q<HTMLElement>('.archive-retry-camera').addEventListener('click',()=>void startCamera(),{signal:events.signal})
 q<HTMLElement>('.archive-retry-tracking').addEventListener('click',()=>{if(cameraReady)beginTracking(epoch)},{signal:events.signal})
 q<HTMLElement>('.archive-retake').addEventListener('click',()=>{preview.hidden=true;preview.querySelector('p')!.textContent='';cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);if(cameraReady)beginTracking(epoch);else void startCamera();lock()},{signal:events.signal})
 q<HTMLElement>('.archive-decorate').addEventListener('click',()=>{if(!archivePhoto.blob||editing)return;editing=true;setMenu(false);preview.hidden=true;void editor.open(archivePhoto.url,frames[archivePhoto.frame]!.window).then(()=>{if(!active||!editing)return;cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);if(cameraReady)beginTracking(epoch);else editor.cameraStatus('마우스로 그리거나 손 인식 시작을 눌러주세요.')})},{signal:events.signal})
 q<HTMLElement>('.archive-publish').addEventListener('click', () => {
  const blob = archivePhoto.blob
  if (active && blob && !preview.hidden) void publish.show(captureId, () => Promise.resolve(blob))
 }, { signal: events.signal })
 function close(published?: PublishedPhoto){if(!active)return;publish.close();editing=false;editor.close();active=false;deadline=0;capturePending=false;cancelAnimationFrame(raf);stopCamera();setMenu(false);count.textContent='';host.hidden=true;options.onClosed(published)}
 q<HTMLElement>('.archive-back').addEventListener('click',()=>close(),{signal:events.signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&active){deadline=0;capturePending=false;count.textContent='';stopCamera();message.textContent='카메라를 일시 중지했어요. 돌아오면 재시도해주세요.';q<HTMLElement>('.archive-retry-camera').hidden=false;if(editing)editor.cameraStatus(message.textContent??'')}},{signal:events.signal})
 return {
  async open(){if(disposed||active)return;active=true;host.hidden=false;preview.hidden=true;frame=archivePhoto.frame;stage.dataset.frame=String(frame);scene.animate([{opacity:0},{opacity:1}],{duration:300});void startCamera();cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);try{await loadAssets();if(active)lock()}catch{if(active)message.textContent='프레임 또는 무기 이미지를 불러오지 못했어요. Back으로 돌아갔다가 다시 열어주세요.'}},
  close,
  dispose(){disposed=true;publish.close();editing=false;editor.dispose();active=false;deadline=0;cancelAnimationFrame(raf);stopCamera();events.abort();scene.getAnimations({subtree:true}).forEach(a=>a.cancel());host.innerHTML=''},
 }
}
