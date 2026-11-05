import { AVATARS, avatarArt, starIcon } from '../../components/art'
import { createAppointment, validateNickname } from '../../core/session'
import type { SessionStore } from '../../core/session'
import type { Appointment, AvatarId } from '../../core/models'
import type { createSound } from '../../core/sound'
import { downloadAppointment } from './download'

export function mountAppointment(host:HTMLElement,store:SessionStore,sound:ReturnType<typeof createSound>){
  const abort=new AbortController(),signal=abort.signal
  let issued=store.get().appointment,avatar:AvatarId=issued?.avatar||'pip',busy=false,timer:ReturnType<typeof setTimeout>|undefined
  host.innerHTML=`<div class="appointment-layout">
    <section class="registration-panel"><div class="panel-title"><span class="little-star">✦</span> 신입 헌터 등록소 <small>REGISTRATION DESK</small><span class="panel-bolt">⊕</span></div>
      <div class="registration-content"><div class="hello-label">★ 처음 오셨군요, 예비 헌터!</div><h1>밤을 지킬 준비,<br><span>됐나요?</span></h1><p class="intro-copy">유령들이 깨어나는 밤, 우리에겐 당신이 필요해요!<br>이름과 얼굴을 등록하고 <b>공식 헌터 임명장</b>을 받아요.</p>
      <form class="hunter-form" novalidate><div class="field-heading"><span class="number-bubble">1</span><label for="hunter-name">헌터의 이름은?</label><small>2~12글자</small></div>
      <div class="name-input-wrap"><span aria-hidden="true">✎</span><input id="hunter-name" name="nickname" maxlength="12" minlength="2" required placeholder="멋진 헌터 이름을 적어주세요" autocomplete="off" aria-describedby="name-error"></div><p class="field-error" id="name-error" aria-live="polite"></p>
      <fieldset class="avatar-field"><legend><span class="number-bubble pink">2</span> 나를 닮은 헌터를 골라요!</legend><div class="avatar-options">${AVATARS.map((a,i)=>`<label class="avatar-option" style="--avatar-color:${a.color}"><input type="radio" name="avatar" value="${a.id}" ${i===0?'checked':''}><span class="avatar-option-inner"><span class="avatar-check" aria-hidden="true">✓</span><span class="avatar-portrait">${avatarArt(a.id,`select-${a.id}`)}</span><b>${a.name}</b><small>${a.title}</small></span></label>`).join('')}</div></fieldset>
      <label class="oath"><input type="checkbox" id="hunter-oath" required aria-describedby="oath-error"><span>나는 씩씩한 마음으로<br><b>밤을 지키는 헌터</b>가 되겠습니다!</span><span class="oath-star" aria-hidden="true">✧</span></label><p class="field-error" id="oath-error" aria-live="polite"></p>
      <button class="toy-button issue-button" type="submit"><span>임명장 발급받기!</span><span class="button-arrow" aria-hidden="true">▶</span></button>
      <div class="issued-banner" role="status" hidden><b>★ 정식 헌터가 된 것을 환영해요!</b><span>오른쪽 임명장에 본부의 도장이 찍혔어요.</span></div>
      <p class="form-footnote"><span aria-hidden="true">♧</span> 이름은 이 브라우저에만 보관돼요. 실명은 필요 없어요!</p></form>
      </div></section>
    <aside class="preview-panel" aria-label="고스트헌터 임명장 미리보기"><div class="preview-tab">나만의 헌터 임명장 <span>LIVE PREVIEW ●</span></div>
      <div class="certificate-scene"><div class="sticker-new" aria-hidden="true">나도 이제<br><b>헌터!</b></div><span class="certificate-spark s1" aria-hidden="true">✧</span><span class="certificate-spark s2" aria-hidden="true">✦</span>
      <article class="certificate" aria-label="헌터 임명장"><div class="cert-top"><span>GHOST HUNTER’s Night</span><b>OFFICIAL</b></div><h2>고스트헌터 임명장</h2><div class="cert-subtitle">YOUR VERY OWN HUNTER LICENSE</div><div class="cert-avatar"></div><div class="cert-name">예비 고스트헌터</div><p class="cert-description">위 대원을 멋진 고스트헌터로 임명합니다!</p><div class="cert-details"><div><span>HUNTER ID</span><b class="cert-id">GH-????????</b></div><div><span>CLASS</span><b>ROOKIE ★</b></div></div><div class="cert-bottom"><div class="barcode" aria-hidden="true"></div><span>MIDNIGHT DIVISION<br>GHOST HUNTING HEADQUARTERS</span><div class="cert-seal" aria-hidden="true">${starIcon()}<b>GHN</b></div></div><div class="cert-stamp" aria-hidden="true">헌터 임명<br><b>APPROVED!</b></div></article>
      <div class="preview-note"><span aria-hidden="true">↖</span> 왼쪽에서 이름을 적으면<br>임명장에 바로 나타나요!</div></div>
      <div class="receipt-actions" hidden><button class="toy-button save-button" type="button">임명장 이미지 저장 <span aria-hidden="true">↓</span></button><button class="reset-button" type="button">↻ 다시 작성하기</button><p class="download-status" role="status"></p><div class="next-stage-note">다음 단계 <b>무기 만들기</b>는 준비 중이에요! <span aria-hidden="true">⚒</span></div></div>
      <div class="preview-bottom"><span class="green-light"></span><b>본부 승인 대기 중</b><span>NO GHOSTS WERE HARMED ♡</span></div>
    </aside></div>`
  const form=host.querySelector<HTMLFormElement>('form')!,name=host.querySelector<HTMLInputElement>('#hunter-name')!,oath=host.querySelector<HTMLInputElement>('#hunter-oath')!,fieldset=host.querySelector<HTMLFieldSetElement>('fieldset')!,issue=host.querySelector<HTMLButtonElement>('.issue-button')!,save=host.querySelector<HTMLButtonElement>('.save-button')!,banner=host.querySelector<HTMLElement>('.issued-banner')!,nameError=host.querySelector<HTMLElement>('#name-error')!,oathError=host.querySelector<HTMLElement>('#oath-error')!
  if(issued){name.value=issued.nickname;oath.checked=true;host.querySelector<HTMLInputElement>(`input[value="${avatar}"]`)!.checked=true}
  function paint(){
    host.classList.toggle('is-issued',!!issued)
    const value=issued?.nickname||name.value.trim(),title=host.querySelector<HTMLElement>('.cert-name')!
    title.textContent=value?`${value} 헌터`:'예비 고스트헌터';title.classList.toggle('long-name',Array.from(value).length>7)
    host.querySelector('.cert-avatar')!.innerHTML=avatarArt(avatar,'license')
    host.querySelector('.cert-id')!.textContent=issued?.id||'GH-????????'
    host.querySelector<HTMLElement>('.receipt-actions')!.hidden=!issued;banner.hidden=!issued;issue.hidden=!!issued
    name.disabled=!!issued||busy;fieldset.disabled=!!issued||busy;oath.disabled=!!issued||busy;issue.disabled=busy
    host.querySelector('.preview-bottom b')!.textContent=issued?'정식 헌터 등록 완료!':'본부 승인 대기 중'
    host.querySelector('.preview-note')!.textContent=issued?'이제 당신도 미드나잇 본부의 정식 헌터!':'↖ 왼쪽에서 이름을 적으면\n임명장에 바로 나타나요!'
  }
  paint()
  name.addEventListener('input',()=>{nameError.textContent='';name.removeAttribute('aria-invalid');paint()},{signal})
  form.addEventListener('change',e=>{if(e.target instanceof HTMLInputElement&&e.target.name==='avatar'){avatar=e.target.value as AvatarId;sound.play();paint()}if(e.target===oath){oathError.textContent='';oath.removeAttribute('aria-invalid');sound.play()}},{signal})
  form.addEventListener('submit',e=>{
    e.preventDefault();if(busy||issued)return
    const problem=validateNickname(name.value);nameError.textContent=problem
    if(problem){name.setAttribute('aria-invalid','true');name.focus();return}
    if(!oath.checked){oathError.textContent='약속에 체크하면 본부에서 도장을 찍어줄 거예요!';oath.setAttribute('aria-invalid','true');oath.focus();return}
    const appointment=createAppointment(name.value,avatar);busy=true;paint();issue.querySelector('span')!.textContent='도장 찍는 중…';host.classList.add('is-stamping')
    timer=setTimeout(()=>{issued=appointment;busy=false;store.issue(appointment);host.classList.remove('is-stamping');paint();sound.play('issue');save.focus({preventScroll:true});host.dispatchEvent(new CustomEvent<Appointment>('ghn:appointment-issued',{bubbles:true,detail:appointment}));celebrate()},matchMedia('(prefers-reduced-motion: reduce)').matches?0:650)
  },{signal})
  function celebrate(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const area=host.querySelector('.certificate-scene')!;for(let i=0;i<18;i++){const star=document.createElement('span');star.className='confetti-star';star.textContent=i%3?'✦':'●';star.style.cssText=`--x:${Math.cos(i*1.7)*190}px;--y:${Math.sin(i*1.7)*160-120}px;--r:${i*51}deg;color:${['#faca55','#f877b2','#b4de72','#fff2ce'][i%4]}`;area.append(star);setTimeout(()=>star.remove(),1600)}}
  save.addEventListener('click',async()=>{if(!issued)return;sound.play();save.disabled=true;save.textContent='이미지 만드는 중…';const status=host.querySelector<HTMLElement>('.download-status')!;try{await downloadAppointment(issued);status.textContent='임명장 이미지가 다운로드되었어요!'}catch(e){status.textContent=e instanceof Error?e.message:'저장을 다시 시도해 주세요.'}finally{save.disabled=false;save.innerHTML='임명장 이미지 저장 <span aria-hidden="true">↓</span>'}},{signal})
  host.querySelector('.reset-button')!.addEventListener('click',()=>{if(timer)clearTimeout(timer);issued=null;busy=false;store.reset();oath.checked=false;nameError.textContent='';oathError.textContent='';host.querySelector('.download-status')!.textContent='';issue.querySelector('span')!.textContent='임명장 발급받기!';paint();name.focus();sound.play()},{signal})
  return ()=>{abort.abort();if(timer)clearTimeout(timer)}
}
