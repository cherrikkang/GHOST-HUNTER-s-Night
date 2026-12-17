import './decorate.css'
import {PHOTO_W,PHOTO_H} from './config'
import {Dwell,handSlots,mapPoint} from './geometry'
import type {HandSlot,Point,TrackedHands} from './geometry'
import {GlitterBrush,glueColors} from './glitter-brush'
import type {GlueColor} from './glitter-brush'
import {DrawingGate,indexExtended} from './index-gesture'
type Rect={x:number;y:number;w:number;h:number}
const names=['연두','청록','보라','핫핑크'],inks=['#b0f72f','#22d9e3','#b568f6','#ff3db5']
export function mountDecoration(stage:HTMLElement,options:{onBack:()=>void;onCamera:()=>void;onPublish?: (render: () => Promise<Blob>) => void}){
 const root=document.createElement('section');root.className='glue-editor';root.hidden=true;root.setAttribute('aria-label','반짝이풀 사진 꾸미기')
 root.innerHTML=`<img class="glue-original" alt="촬영 당시 무기와 프레임이 합성된 원본 사진" draggable="false"><div class="glue-ink"></div>
 <div class="glue-toolbar"><button data-glue="back">사진으로 돌아가기</button><span>굵기</span><button data-glue="thin" aria-pressed="false">가늘게</button><button data-glue="normal" aria-pressed="true">보통</button><button data-glue="thick" aria-pressed="false">굵게</button><button data-glue="undo">UNDO</button><button data-glue="clear">CLEAR</button><button data-glue="save">SAVE</button>${options.onPublish ? '<button data-glue="publish">ADD TO HUNTER WALL</button>' : ''}</div>
 <p class="glue-hint" role="status">검지를 펴서 그리기 · 접어서 멈추기</p>
 <div class="glue-camera"><button data-glue="camera">손 인식 시작 / 재시도</button><small>사진은 고정되어 있어요. 카메라는 손 인식에만 사용해요.</small></div>
 <div class="glue-bottles">${glueColors.map((color,i)=>`<button data-glue="color-${color}" class="glue-bottle" aria-label="${names[i]} 반짝이풀" aria-pressed="${i===0}" style="--i:${i};--ink:${inks[i]}"><span><img src="./archive/glitter/${color}.png" alt="${names[i]} 반짝이풀 병" draggable="false" loading="lazy" decoding="async"></span></button>`).join('')}</div>
 <button class="glue-tab" data-glue="palette" aria-label="반짝이풀 색 메뉴 펼치기">색<br>선택</button>
 <div class="glue-confirm" hidden role="dialog" aria-label="반짝이풀 모두 지우기 확인"><p>반짝이풀을 모두 지울까요?<br>원본 사진은 그대로 남아요.</p><button data-glue="confirm">모두 지우기</button><button data-glue="cancel">취소</button></div>
 <div class="glue-pointer" hidden><i></i></div>`
 stage.append(root)
 const q=<T extends HTMLElement>(s:string)=>root.querySelector<T>(s)!,original=q<HTMLImageElement>('.glue-original'),ink=q<HTMLElement>('.glue-ink'),pointer=q<HTMLElement>('.glue-pointer'),hint=q<HTMLElement>('.glue-hint'),confirmation=q<HTMLElement>('.glue-confirm')
 const brush=new GlitterBrush(PHOTO_W,PHOTO_H);ink.append(brush.committed,brush.live);brush.committed.className='glue-committed';brush.live.className='glue-live'
 const controller=new AbortController(),gate=new DrawingGate(),dwell=new Dwell(),buttons=[...root.querySelectorAll<HTMLButtonElement>('[data-glue]')]
 let opening=0
 let rect:Rect={x:0,y:0,w:PHOTO_W,h:PHOTO_H},color:GlueColor='lime',size=30,owner:'mouse'|'hand'|null=null,hand:HandSlot|null=null,extended=false,lastHand=0,smoothed:Point|null=null,isOpen=false,menuOpen=true,exportUrl='',saving=false,openedAt=0,lastMouse=0,mouseId:number|null=null,savedCount=0
 const urls:string[]=[]
 // Crop only transparent padding, preserving the supplied PNG pixels and aspect ratio.
 for(const img of root.querySelectorAll<HTMLImageElement>('.glue-bottle img'))img.addEventListener('load',()=>{
  if(img.dataset.cropped)return;const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d',{willReadFrequently:true})!;x.drawImage(img,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let l=c.width,t=c.height,r=0,b=0
  for(let y=0;y<c.height;y++)for(let a=Math.floor(c.width*.2);a<c.width*.8;a++)if(d[(y*c.width+a)*4+3]!>30){l=Math.min(l,a);r=Math.max(r,a);t=Math.min(t,y);b=Math.max(b,y)}
  if(r<=l)return;const cropped=document.createElement('canvas');cropped.width=r-l+1;cropped.height=b-t+1;cropped.getContext('2d')!.drawImage(c,l,t,r-l+1,b-t+1,0,0,r-l+1,b-t+1);img.dataset.cropped='true';cropped.toBlob(blob=>{if(blob&&!controller.signal.aborted){const u=URL.createObjectURL(blob);urls.push(u);img.src=u}},'image/png')
 },{signal:controller.signal})
 function status(text:string){if(hint.textContent!==text)hint.textContent=text}
 function end(){brush.end();owner=null;root.dataset.strokes=String(brush.strokes.length)}
 function rearm(){gate.reset();if(owner==='hand')end();status('사진 위에서 검지를 접었다 펴면 시작!')}
 function palette(open:boolean){menuOpen=open;root.classList.toggle('palette-closed',!open);q<HTMLElement>('.glue-bottles').inert=!open;root.dataset.palette=open?'open':'closed'}
 function updatePointer(p:Point,progress=0){pointer.hidden=false;pointer.style.left=p.x/PHOTO_W*100+'%';pointer.style.top=p.y/PHOTO_H*100+'%';pointer.style.setProperty('--brush',size/PHOTO_W*100+'cqw');pointer.style.setProperty('--ink',inks[glueColors.indexOf(color)]!);pointer.style.setProperty('--progress',progress*360+'deg')}
 function point(event:PointerEvent):Point{const r=root.getBoundingClientRect();return{x:(event.clientX-r.x)/r.width*PHOTO_W,y:(event.clientY-r.y)/r.height*PHOTO_H}}
 function screenPoint(p:Point){const r=root.getBoundingClientRect();return{x:r.x+p.x/PHOTO_W*r.width,y:r.y+p.y/PHOTO_H*r.height}}
 function at(p:Point,element:HTMLElement){const a=screenPoint(p),b=element.getBoundingClientRect();return a.x>=b.left&&a.x<=b.right&&a.y>=b.top&&a.y<=b.bottom}
 function buttonAt(p:Point){return buttons.find(b=>!b.disabled&&!b.closest('[hidden]')&&!b.closest('[inert]')&&at(p,b))}
 function onPhoto(p:Point){const margin=size*.55;return p.x>=rect.x+margin&&p.x<=rect.x+rect.w-margin&&p.y>=rect.y+margin&&p.y<=rect.y+rect.h-margin&&!at(p,q('.glue-toolbar'))&&!at(p,q('.glue-camera'))&&!(menuOpen&&at(p,q('.glue-bottles')))&&!at(p,q('.glue-tab'))&&confirmation.hidden===true}
 function start(p:Point,input:'hand'|'mouse'){if(owner&&owner!==input)return;if(!owner){owner=input;brush.begin(p,size,color)}else brush.move(p);root.dataset.strokes=String(brush.strokes.length+(brush.current?1:0));status('검지를 펴서 그리기 · 접어서 멈추기')}
 function renderPhoto() {
  const canvas = document.createElement('canvas')
  canvas.width = PHOTO_W
  canvas.height = PHOTO_H
  const context = canvas.getContext('2d')!
  context.drawImage(original, 0, 0, PHOTO_W, PHOTO_H)
  brush.draw(context)
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
   if (blob) resolve(blob)
   else reject(Error('사진을 합성하지 못했어요.'))
  }, 'image/png'))
 }
 async function save() {
  if (saving || !isOpen) return
  end(); saving = true
  const token = opening
  try {
   const blob = await renderPhoto()
   if (!isOpen || token !== opening) return
   if (exportUrl) URL.revokeObjectURL(exportUrl)
   exportUrl = URL.createObjectURL(blob)
   const link = document.createElement('a')
   link.href = exportUrl
   link.download = 'ghost-hunter-glitter-photo.png'
   link.click()
   root.dataset.saved = String(++savedCount)
   root.dataset.export = exportUrl
   status('PNG 사진을 저장했어요. 계속 수정하거나 다시 저장할 수 있어요.')
  } catch {
   if (isOpen && token === opening) status('사진을 저장하지 못했어요.')
  } finally { saving = false }
 }
 function action(id:string){if(!isOpen)return;end();rearm();
  if(id.startsWith('color-')){color=id.slice(6) as GlueColor;root.querySelectorAll<HTMLButtonElement>('.glue-bottle').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.glue===id)));palette(false)}
  else if(['thin','normal','thick'].includes(id)){size={thin:17,normal:30,thick:52}[id]!;for(const b of buttons)if(['thin','normal','thick'].includes(b.dataset.glue!))b.setAttribute('aria-pressed',String(b.dataset.glue===id))}
  else if(id==='palette')palette(true)
  else if(id==='undo'){brush.undo();root.dataset.strokes=String(brush.strokes.length)}
  else if(id==='clear')confirmation.hidden=false
  else if(id==='cancel')confirmation.hidden=true
  else if(id==='confirm'){brush.clear();confirmation.hidden=true;root.dataset.strokes='0'}
  else if(id==='save')void save()
  else if(id==='publish')options.onPublish?.(renderPhoto)
  else if(id==='back'){close();options.onBack()}
  else if(id==='camera')options.onCamera()
 }
 buttons.forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();action(b.dataset.glue!)},{signal:controller.signal}))
 root.addEventListener('pointerdown',event=>{if(!isOpen||event.button!==0||owner==='hand')return;lastMouse=performance.now();const p=point(event);if(!onPhoto(p)||buttonAt(p))return;event.preventDefault();mouseId=event.pointerId;root.setPointerCapture(mouseId);start(p,'mouse');updatePointer(p)},{signal:controller.signal})
 root.addEventListener('pointermove',event=>{if(!isOpen||event.pointerType==='touch'&&mouseId===null)return;lastMouse=performance.now();const p=point(event);if(owner==='hand')return;updatePointer(p);const wasDrawing=owner==='mouse';if(wasDrawing){if(onPhoto(p))start(p,'mouse');else end()}else if(!event.buttons&&!menuOpen&&at(p,q('.glue-tab')))palette(true)},{signal:controller.signal})
 const release=()=>{if(owner==='mouse')end();mouseId=null}
 root.addEventListener('pointerup',release,{signal:controller.signal});root.addEventListener('pointercancel',release,{signal:controller.signal});root.addEventListener('lostpointercapture',release,{signal:controller.signal});root.addEventListener('pointerleave',()=>{release();pointer.hidden=true},{signal:controller.signal})
 function onHands(detections:TrackedHands,vw:number,vh:number,now:number){if(!isOpen)return
  if (!hand) {
   const first = (Object.keys(detections) as HandSlot[]).find(slot => detections[slot]!.score > .5)
   if (first) hand = first
  } else if (!detections[hand] && now - lastHand >= 550) {
   const side = handSlots.Left.some(slot => slot === hand) ? 'Left' : 'Right'
   const replacement = handSlots[side].find(slot => (detections[slot]?.score ?? 0) > .5)
   if (replacement) {
    lost()
    hand = replacement
   }
  }
  const found = hand ? detections[hand] : undefined
  if(!found){lost();return}lastHand=now;if(owner==='mouse'||now-lastMouse<250)return
  const next=mapPoint(found.points[8]!,vw,vh,{x:0,y:0,w:PHOTO_W,h:PHOTO_H}),k=smoothed? .76:1;smoothed=smoothed?{x:smoothed.x+(next.x-smoothed.x)*k,y:smoothed.y+(next.y-smoothed.y)*k}:next
  const p=smoothed;extended=indexExtended(found.points,extended);const target=buttonAt(p),wasDrawing=owner==='hand'
  if(!menuOpen&&at(p,q('.glue-tab'))&&!wasDrawing&&!extended){palette(true);rearm()}
  if(target){if(owner==='hand')end();gate.reset();const d=dwell.update(target.dataset.glue!,now,target.classList.contains('glue-bottle')?500:600);updatePointer(p,d.progress);if(d.fire)action(target.dataset.glue!);return}
  dwell.update('',now,600);updatePointer(p);const inside=onPhoto(p)
  if(gate.update(extended,inside)){if(!owner||owner==='hand')start(p,'hand')}else{if(owner==='hand')end();if(!inside)status('사진 위에서 검지를 접었다 펴면 시작!')}
 }
 function lost(){if(owner==='hand')end();gate.reset();dwell.reset();smoothed=null;extended=false;pointer.hidden=true}
 function close(){opening++;if(!isOpen)return;isOpen=false;end();lost();root.hidden=true;root.classList.remove('glue-enter');confirmation.hidden=true}
 return{
  root,brush,
  async open(url:string,photoRect:Rect){close();const token=opening;if(original.src!==url){brush.clear();original.src=url;try{await original.decode()}catch{return}}if(token!==opening)return;rect=photoRect;isOpen=true;root.hidden=false;root.classList.add('glue-enter');hand=null;lastHand=0;lastMouse=0;openedAt=performance.now();palette(true);rearm();root.dataset.strokes=String(brush.strokes.length)},
  onHands,
  tick(now:number){if(isOpen&&lastHand&&now-lastHand>180)lost();if(isOpen&&!lastHand&&now-openedAt>1000&&owner!=='mouse')pointer.hidden=true},
  cameraStatus(text:string){q<HTMLElement>('.glue-camera small').textContent=text},
  suspend(){end();lost()},close,
  dispose(){close();controller.abort();brush.clear();urls.forEach(u=>URL.revokeObjectURL(u));if(exportUrl)URL.revokeObjectURL(exportUrl);root.remove()},
 }
}
