import type { ProfileDraft } from '../../core/models'
import { CARD_ART, NAME_WINDOW, PHOTO_WINDOW, rectStyle } from './layout'
import { mountCardMotion } from './motion'

const FONT='"Arial Black", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
export function mountIdCard(host:HTMLElement){
  const abort=new AbortController(),signal=abort.signal
  const draft:ProfileDraft={name:'',photo:null}
  let photoUrl='',request=0
  const cutX=PHOTO_WINDOW.chamfer/PHOTO_WINDOW.width*100,cutY=PHOTO_WINDOW.chamfer/PHOTO_WINDOW.height*100
  const clip=`polygon(${cutX}% 0,${100-cutX}% 0,100% ${cutY}%,100% ${100-cutY}%,${100-cutX}% 100%,${cutX}% 100%,0 ${100-cutY}%,0 ${cutY}%)`
  host.innerHTML=`<div class="id-layout">
    <section class="profile-controls" aria-labelledby="profile-title"><div class="control-heading"><span class="square-light" aria-hidden="true"></span><h1 id="profile-title">헌터 ID 설정</h1></div><p class="setup-intro">사진과 이름을 입력하고<br>당신의 카드를 확인하세요.</p>
      <div class="control-group"><div class="control-label"><span>01</span><label for="hunter-photo">프로필 사진</label></div><input id="hunter-photo" class="file-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-describedby="photo-hint photo-status"><button class="upload-button" type="button"><span class="upload-symbol" aria-hidden="true">↑</span><span class="upload-label">사진 불러오기</span></button><p class="file-name">선택한 사진이 없습니다.</p><p id="photo-hint" class="control-hint">JPG · PNG · WEBP · AVIF<br>최대 20MB / 사진은 창에 맞춰 잘립니다.</p><button class="remove-photo" type="button" hidden>사진 지우기 ×</button><p id="photo-status" class="photo-status" role="status" aria-live="polite"></p></div>
      <div class="control-group"><div class="control-label"><span>02</span><label for="hunter-name">고스트헌터 이름</label></div><input id="hunter-name" type="text" maxlength="24" autocomplete="off" spellcheck="false" placeholder="헌터 이름을 입력하세요" aria-describedby="name-hint"><p id="name-hint" class="control-hint">입력한 이름이 카드에 바로 나타납니다.<br>최대 24자</p></div>
      <div class="inspection-hint"><span aria-hidden="true">↔</span><p>마우스를 카드 위에서 움직여<br>여러 각도로 살펴보세요.</p></div><div class="control-foot">G.H.N. / PERSONAL IDENTIFICATION</div>
    </section>
    <section class="card-workspace" aria-label="고스트헌터 ID 카드 미리보기"><div class="preview-heading"><span>HUNTER IDENTIFICATION CARD</span><span><i aria-hidden="true"></i> LIVE PREVIEW</span></div>
      <div class="card-scene"><div class="card-float"><div class="card-object"><img class="card-art" src="${CARD_ART.src}" width="${CARD_ART.width}" height="${CARD_ART.height}" alt="파란색 기계 장식과 금속판이 있는 고스트헌터 ID 카드 원본" draggable="false"><img class="card-photo" style="${rectStyle(PHOTO_WINDOW)}clip-path:${clip}" alt="업로드한 프로필 사진" hidden draggable="false"><output class="card-name" for="hunter-name" style="${rectStyle(NAME_WINDOW)}" aria-live="off"></output><span class="card-shadow" aria-hidden="true"></span><span class="card-reflection" aria-hidden="true"></span></div></div></div>
      <div class="preview-footer"><span>MOVE CURSOR TO INSPECT</span><span>PHOTO + NAME / REAL-TIME</span></div></section>
  </div>`
  const input=host.querySelector<HTMLInputElement>('#hunter-name')!,file=host.querySelector<HTMLInputElement>('#hunter-photo')!,photo=host.querySelector<HTMLImageElement>('.card-photo')!,label=host.querySelector<HTMLElement>('.card-name')!,upload=host.querySelector<HTMLButtonElement>('.upload-button')!,remove=host.querySelector<HTMLButtonElement>('.remove-photo')!,filename=host.querySelector<HTMLElement>('.file-name')!,status=host.querySelector<HTMLElement>('#photo-status')!
  const context=document.createElement('canvas').getContext('2d')!
  function fitName(){
    draft.name=input.value.trim();label.textContent=draft.name
    if(!draft.name){label.style.fontSize='';return}
    context.font=`900 100px ${FONT}`
    const width=context.measureText(draft.name).width,size=Math.min(NAME_WINDOW.maxFont,(NAME_WINDOW.width-28)/Math.max(1,width)*100)
    label.style.fontSize=`${size/CARD_ART.width*100}cqw`
  }
  input.addEventListener('input',fitName,{signal});void document.fonts.ready.then(fitName)
  upload.addEventListener('click',()=>file.click(),{signal})
  remove.addEventListener('click',()=>{
    request++;photo.hidden=true;photo.removeAttribute('src');draft.photo=null
    if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=''
    file.value='';filename.textContent='선택한 사진이 없습니다.';host.querySelector('.upload-label')!.textContent='사진 불러오기';remove.hidden=true;status.textContent='사진을 지웠습니다.'
  },{signal})
  file.addEventListener('change',async()=>{
    const candidate=file.files?.[0];if(!candidate)return
    const ticket=++request;status.textContent=''
    if(!['image/jpeg','image/png','image/webp','image/avif'].includes(candidate.type)){status.textContent='JPG, PNG, WEBP 또는 AVIF 사진을 선택해 주세요.';file.value='';return}
    if(candidate.size>20*1024*1024){status.textContent='20MB 이하의 사진을 선택해 주세요.';file.value='';return}
    const url=URL.createObjectURL(candidate),probe=new Image()
    try{
      probe.src=url;await probe.decode()
      if(ticket!==request||signal.aborted){URL.revokeObjectURL(url);return}
      if(!probe.naturalWidth||!probe.naturalHeight)throw new Error('empty image')
      const previous=photoUrl;photoUrl=url;draft.photo=candidate;photo.src=url;photo.hidden=false
      if(previous)URL.revokeObjectURL(previous)
      filename.textContent=candidate.name;host.querySelector('.upload-label')!.textContent='사진 교체하기';remove.hidden=false;status.textContent='사진을 불러왔습니다.'
    }catch{URL.revokeObjectURL(url);if(ticket===request)status.textContent='이 사진을 열 수 없습니다. 다른 사진을 선택해 주세요.'}
    finally{if(ticket===request)file.value=''}
  },{signal})
  const cleanupMotion=mountCardMotion(host.querySelector('.card-scene')!,host.querySelector('.card-object')!)
  return ()=>{abort.abort();request++;cleanupMotion();if(photoUrl)URL.revokeObjectURL(photoUrl)}
}
