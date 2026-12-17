import { createIdEntranceSound } from './entrance-sound'
import { renderHunterIdPng } from './export'
import { mountGhostBurst } from './ghost-burst'
import './style.css'

type Options = { onBeforeClose: () => void; onClosed: () => void }
type Draft = { name: string; birth: string; codename: string; fear: string; photo: string; issued: boolean }
/** Keep this page's draft in memory: menu visits preserve it; reload starts fresh. */
export function mountHunterId(host: HTMLElement, options: Options) {
  const abort = new AbortController()
  const entranceSound=createIdEntranceSound(abort.signal)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const draft: Draft = { name: '', birth: '', codename: '', fear: '', photo: '', issued: false }
  // Remove only the previous version's persisted ID data; other game state stays intact.
  try { sessionStorage.removeItem('ghost-hunters-night:hunter-id:v1') } catch { /* Storage may be blocked. */ }
  host.innerHTML = `
    <section class="hunter-id-scene" role="dialog" aria-modal="true" aria-label="고스트헌터 ID 카드 발급" inert>
      <img class="intro-room" src="./intro/room.png" alt="" width="2880" height="1800" draggable="false" />
      <div class="hunter-id-layout">
        <div class="hunter-id-position"><div class="hunter-id-float"><div class="hunter-id-shake"><div class="hunter-id-turn">
          <div class="hunter-id-front">
            <div class="hunter-id-ghosts" aria-hidden="true"></div>
            <div class="hunter-id-card" hidden>
              <img class="hunter-id-card-art" src="./hunter-id/card.png" width="1589" height="990" alt="LICENSED TO HUNT. Authorized to explore all haunted areas. Valid until sunrise." draggable="false" />
              <input class="hunter-id-field hunter-id-field--name" name="name" aria-label="NAME — 이름" maxlength="12" autocomplete="off" spellcheck="false" />
              <input class="hunter-id-field hunter-id-field--birth" name="birth" aria-label="BIRTH — 생일 YYYY-MM-DD" maxlength="10" inputmode="numeric" autocomplete="off" spellcheck="false" />
              <input class="hunter-id-field hunter-id-field--codename" name="codename" aria-label="CODENAME — 코드네임" maxlength="12" autocomplete="off" spellcheck="false" />
              <input class="hunter-id-field hunter-id-field--fear" name="fear" aria-label="FEAR LEVEL — 무서움 레벨 0부터 100" maxlength="3" inputmode="numeric" autocomplete="off" />
              <button class="hunter-id-photo" type="button" aria-label="사진 등록 또는 교체"><img hidden alt="등록한 헌터 사진" /></button>
            </div>
            <img class="hunter-id-case" src="./hunter-id/case.png" width="1434" height="1097" alt="GhostHunter 카드 케이스" draggable="false" />
            <button class="hunter-id-ghost-button" type="button" aria-label="카드의 보라색 버튼" hidden><span aria-hidden="true"></span></button>
          </div>
          <div class="hunter-id-reverse" aria-hidden="true">
            <img class="hunter-id-reverse-card" src="./hunter-id/card-back.png" width="1589" height="990" alt="" draggable="false" />
            <img class="hunter-id-reverse-case" src="./hunter-id/case-back.png" width="1435" height="1096" alt="" draggable="false" />
          </div>
        </div></div></div></div>
        <div class="hunter-id-instruction">
          <img class="hunter-id-prompt" src="./hunter-id/prompt.png" width="388" height="59" alt="Fill out the ID card." />
          <button class="hunter-id-finish" type="button" aria-label="Are you finished? — 작성 완료" hidden><img src="./hunter-id/finish.png" width="368" height="66" alt="" /></button>
          <div class="hunter-id-actions" hidden>
            <button class="hunter-id-edit" type="button">수정하기</button>
            <button class="hunter-id-save" type="button">PNG 저장</button>
          </div>
        </div>
        <p class="hunter-id-message" role="status" aria-live="polite"></p>
        <button class="hunter-id-back" type="button" aria-label="Back — 메뉴로 돌아가기"><img src="./todo/back.png" width="160" height="174" alt="" draggable="false" /></button>
        <input class="hunter-id-file" type="file" accept="image/jpeg,image/png,image/webp" hidden />
      </div>
    </section>`
  const get = <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector)!
  const scene=get<HTMLElement>('.hunter-id-scene'), float=get<HTMLElement>('.hunter-id-float'), turn=get<HTMLElement>('.hunter-id-turn'), card=get<HTMLElement>('.hunter-id-card')
  const photo=get<HTMLButtonElement>('.hunter-id-photo'), photoImage=get<HTMLImageElement>('.hunter-id-photo img'), file=get<HTMLInputElement>('.hunter-id-file')
  const prompt=get<HTMLElement>('.hunter-id-prompt'), finish=get<HTMLButtonElement>('.hunter-id-finish'), edit=get<HTMLButtonElement>('.hunter-id-edit'), back=get<HTMLButtonElement>('.hunter-id-back'), message=get<HTMLElement>('.hunter-id-message')
  const actions = get<HTMLElement>('.hunter-id-actions')
  const save = get<HTMLButtonElement>('.hunter-id-save')
  const caseArt = get<HTMLImageElement>('.hunter-id-case')
  const cardArt = get<HTMLImageElement>('.hunter-id-card-art')
  const ghostButton = get<HTMLButtonElement>('.hunter-id-ghost-button')
  const ghostBurst = mountGhostBurst(
    ghostButton, get('.hunter-id-shake'), get('.hunter-id-ghosts'), motion, abort.signal,
  )
  const inputs=[...host.querySelectorAll<HTMLInputElement>('.hunter-id-field')]
  let state:'closed'|'opening'|'open'|'closing'='closed', disposed=false, spinning=false, choosing=false, loadingPhoto=false
  let saving = false
  let epoch=0, photoEpoch=0, fadeAnimation:Animation|undefined, slide:Animation|undefined, spin:Animation|undefined
  let delayTimer:ReturnType<typeof setTimeout>|undefined, focusTimer:ReturnType<typeof setTimeout>|undefined
  let releaseDelay:(()=>void)|undefined
  const pauseFloat=()=>float.classList.toggle('is-paused',state==='closed'||spinning||choosing||loadingPhoto||inputs.includes(document.activeElement as HTMLInputElement)||document.activeElement===photo)
  const sync=()=>{
    const filled=!!draft.photo&&inputs.every(input=>input.value.trim().length>0)
    prompt.hidden=draft.issued||filled; finish.hidden=draft.issued||!filled; actions.hidden=!draft.issued
    edit.disabled = save.disabled = saving || state !== 'open'
    finish.disabled=spinning||loadingPhoto||state!=='open'; back.disabled=spinning||state!=='open'
    photo.disabled=draft.issued||spinning||state!=='open'
    ghostButton.hidden = !draft.issued
    ghostButton.disabled = spinning || state !== 'open'
    inputs.forEach(input=>{input.readOnly=draft.issued||spinning;input.disabled=state!=='open'})
    scene.dataset.issued=String(draft.issued);scene.dataset.spinning=String(spinning)
    pauseFloat()
  }
  inputs.forEach(input=>{
    input.value=draft[input.name as 'name'|'birth'|'codename'|'fear']
    input.addEventListener('input',event=>{
      if(input.name==='birth'&&!(event as InputEvent).isComposing){
        const digits=input.value.replace(/\D/g,'').slice(0,8)
        input.value=digits.slice(0,4)+(digits.length>4?'-'+digits.slice(4,6):'')+(digits.length>6?'-'+digits.slice(6):'')
      }
      draft[input.name as 'name'|'birth'|'codename'|'fear']=input.value
      message.textContent='';sync()
    },{signal:abort.signal})
  })
  if(draft.photo){photoImage.src=draft.photo;photoImage.hidden=false}
  scene.addEventListener('focusin',pauseFloat,{signal:abort.signal})
  scene.addEventListener('focusout',()=>{clearTimeout(focusTimer);focusTimer=setTimeout(pauseFloat,0)},{signal:abort.signal})
  const endChoosing=()=>{choosing=false;pauseFloat()}
  file.addEventListener('cancel',endChoosing,{signal:abort.signal})
  window.addEventListener('focus',()=>{clearTimeout(focusTimer);focusTimer=setTimeout(endChoosing,250)},{signal:abort.signal})
  photo.addEventListener('click',()=>{if(state!=='open'||draft.issued||spinning)return;choosing=true;pauseFloat();file.value='';file.click()},{signal:abort.signal})
  file.addEventListener('change',async()=>{
    choosing=false
    const selected=file.files?.[0];if(!selected){pauseFloat();return}
    const token=++photoEpoch
    loadingPhoto=true;sync();message.textContent=''
    const url=URL.createObjectURL(selected)
    try{
      if(!['image/png','image/jpeg','image/webp'].includes(selected.type))throw Error('PNG, JPG, WebP 사진을 선택해 주세요.')
      if(selected.size>20*1024*1024)throw Error('20MB 이하의 사진을 선택해 주세요.')
      const image=new Image();image.src=url;await image.decode()
      if(disposed||token!==photoEpoch)return
      const ratio=Math.min(1,900/Math.max(image.naturalWidth,image.naturalHeight))
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio))
      const context=canvas.getContext('2d')!;context.drawImage(image,0,0,canvas.width,canvas.height)
      draft.photo=canvas.toDataURL('image/jpeg',.88);photoImage.src=draft.photo;photoImage.hidden=false
    }catch(error){if(!disposed&&token===photoEpoch)message.textContent=error instanceof Error&&error.message.includes('선택')?error.message:'사진을 열지 못했어요. PNG 또는 JPG 파일로 다시 선택해 주세요.'}
    finally{URL.revokeObjectURL(url);if(token===photoEpoch){loadingPhoto=false;sync()}}
  },{signal:abort.signal})
  const validate=()=>{
    if(!draft.photo)return '사진을 등록해 주세요.'
    if(!draft.name.trim())return '이름을 입력해 주세요.'
    const parts=/^(\d{4})-(\d{2})-(\d{2})$/.exec(draft.birth)
    if(!parts)return '생일을 YYYY-MM-DD 형식으로 입력해 주세요.'
    const year=Number(parts[1]),month=Number(parts[2]),day=Number(parts[3]),date=new Date(0)
    date.setUTCFullYear(year,month-1,day)
    if(year<1||date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return '생일에 실제 날짜를 입력해 주세요.'
    if(!draft.codename.trim())return '코드네임을 입력해 주세요.'
    if(!/^\d{1,3}$/.test(draft.fear)||Number(draft.fear)>100)return '무서움 레벨을 0부터 100 사이의 정수로 입력해 주세요.'
    return ''
  }
  finish.addEventListener('click',async()=>{
    if(state!=='open'||spinning||loadingPhoto||draft.issued)return
    const error=validate();if(error){message.textContent=error;return}
    spinning=true;scene.inert=true;sync()
    spin=turn.animate([{transform:'rotateY(0deg)'},{transform:'rotateY(360deg)'}],{duration:motion.matches?0:2000,easing:'cubic-bezier(.45,0,.25,1)',fill:'both'})
    await spin.finished.catch(()=>undefined)
    if(disposed)return
    spin.cancel();spin=undefined;spinning=false;draft.issued=true;scene.inert=false;sync()
    message.textContent='발급 완료';edit.focus({preventScroll:true})
  },{signal:abort.signal})
  edit.addEventListener('click',()=>{if(spinning||state!=='open')return;ghostBurst.stop();draft.issued=false;message.textContent='';sync();inputs[0]!.focus({preventScroll:true})},{signal:abort.signal})
  save.addEventListener('click', async () => {
    if (state !== 'open' || !draft.issued || saving) return
    const token = epoch
    const isCurrent = () => !disposed && state === 'open' && epoch === token
    const restoreFocus = document.activeElement === save
    saving = true
    sync()
    try {
      await photoImage.decode()
      if (!isCurrent()) return
      const blob = await renderHunterIdPng(caseArt, cardArt, photoImage, inputs)
      if (!isCurrent()) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'ghost-hunter-id.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
      message.textContent = 'PNG 다운로드를 시작했어요.'
    } catch {
      if (isCurrent()) message.textContent = 'PNG를 저장하지 못했어요. 다시 시도해 주세요.'
    } finally {
      saving = false
      if (!disposed) sync()
      if (isCurrent() && restoreFocus && document.activeElement === document.body) save.focus({preventScroll:true})
    }
  }, {signal:abort.signal})
  const fade=async(from:number,to:number)=>{
    fadeAnimation=scene.animate([{opacity:from},{opacity:to}],{duration:motion.matches?0:300,easing:'ease-in-out',fill:'both'})
    await fadeAnimation.finished.catch(()=>undefined)
    if(disposed)return
    scene.style.opacity=String(to);fadeAnimation.cancel();fadeAnimation=undefined
  }
  back.addEventListener('click',async event=>{
    event.stopPropagation();if(state!=='open'||spinning)return
    entranceSound.stop();ghostBurst.stop();state='closing';sync();scene.inert=true;options.onBeforeClose();await fade(1,0)
    if(disposed)return
    host.hidden=true;state='closed';scene.dataset.state=state;sync();options.onClosed()
  },{signal:abort.signal})
  // Trap keyboard focus within the active scene without interfering with IME input.
  scene.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||state!=='open')return
    const nodes=[...scene.querySelectorAll<HTMLElement>('input:not([hidden]):not(:disabled),button:not([hidden]):not(:disabled)')].filter(node=>node.getClientRects().length>0)
    const first=nodes[0],last=nodes.at(-1)
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
  },{signal:abort.signal})
  const size=new ResizeObserver(()=>{const w=back.getBoundingClientRect().width;if(w)back.style.setProperty('--hover-scale',String(1+3/w))});size.observe(back)
  sync()
  return {
    async open(){
      if(disposed||state!=='closed')return
      if(!draft.issued)entranceSound.play()
      state='opening';scene.dataset.state=state;scene.inert=true;sync();const token=++epoch
      try{
        await Promise.all([document.fonts.load('16px \"Akron Sans NBP\"'), ...[...host.querySelectorAll<HTMLImageElement>('img[src]')].map(image=>image.decode())])
        if(disposed||token!==epoch)return
        card.hidden=!draft.issued;scene.style.opacity='0';host.hidden=false;pauseFloat()
        const entrance=fade(0,1)
        // Drafts replay the insertion on every visit until issuance is confirmed.
        if(!draft.issued){
          await new Promise<void>(resolve=>{releaseDelay=resolve;delayTimer=setTimeout(resolve,motion.matches?0:600)})
          releaseDelay=undefined
          if(disposed||token!==epoch)return
          card.hidden=false
          const distance=innerWidth-card.getBoundingClientRect().left+40
          slide=card.animate([{transform:`translateX(${distance}px)`},{transform:'translateX(0)'}],{duration:motion.matches?0:1000,easing:'cubic-bezier(.2,.75,.25,1)',fill:'both'})
          await slide.finished.catch(()=>undefined)
          if(disposed||token!==epoch)return
          slide.cancel();slide=undefined
        }
        await entrance
        if(disposed||token!==epoch)return
        state='open';scene.dataset.state=state;scene.inert=false;sync();back.focus({preventScroll:true})
      }catch(error){entranceSound.stop();state='closed';host.hidden=true;sync();throw error}
    },
    dispose(){disposed=true;epoch++;photoEpoch++;clearTimeout(delayTimer);clearTimeout(focusTimer);releaseDelay?.();fadeAnimation?.cancel();slide?.cancel();spin?.cancel();abort.abort();size.disconnect();host.replaceChildren()},
  }
}
