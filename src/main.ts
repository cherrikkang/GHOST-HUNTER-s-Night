import './styles.css'
import { ghostArt, starIcon } from './components/art'
import { STAGES } from './core/stages'
import { createSessionStore } from './core/session'
import { createSound } from './core/sound'
import { mountAppointment } from './features/appointment/screen'

const sound=createSound(),store=createSessionStore()
document.querySelector('#app')!.innerHTML=`<div class="space-decor" aria-hidden="true">${Array.from({length:24},(_,i)=>`<span style="left:${(i*47+9)%99}%;top:${(i*37+6)%97}%;--twinkle:${i%4+2}s">${i%4===0?'✧':i%3===0?'✦':'·'}</span>`).join('')}</div>
<main class="headquarters"><header class="site-header"><div class="night-club"><span>★ NIGHT SHIFT CLUB ★</span><b>해가 뜨기 전,<br>우리의 밤이 시작된다!</b></div><a class="game-logo" href="./" aria-label="GHOST HUNTER’s Night 홈"><span class="logo-upper">GHOST HUNTER’s</span><span class="logo-night">Night<span>!</span></span><i aria-hidden="true">✦</i></a><div class="header-ghost"><span>나랑 친구 할래?</span>${ghostArt('header-ghost-art',true)}<i aria-hidden="true">✧</i></div></header>
<div class="game-console"><div class="console-top"><div class="console-lights" aria-hidden="true"><i></i><i></i><i></i></div><span class="terminal-label">G.H.N. HEADQUARTERS <b>ONLINE!</b></span><div class="console-tools"><button class="sound-toggle" aria-pressed="false" aria-label="효과음 켜기">♫ <span>SOUND OFF</span></button><button class="help-button" aria-haspopup="dialog">? <span>도움말</span></button></div></div>
<nav class="mission-progress" aria-label="임무 단계"><ol>${STAGES.map((s,i)=>`<li class="${s.available?'active':'locked'}" ${s.available?'aria-current="step"':'aria-disabled="true"'}><span class="step-number">${String(i+1).padStart(2,'0')}</span><span class="step-name">${s.label}<small>${s.available?'YOU ARE HERE!':'준비 중'}</small></span><span class="step-symbol" aria-hidden="true">${s.available?'★':'▴'}</span></li>`).join('')}</ol></nav>
<div class="screen-topline"><span>MISSION 01 <b>★</b> THE FIRST NIGHT</span><span>신입 헌터를 찾습니다!</span></div><div id="stage-outlet"></div>
<div class="console-footer"><span class="system-ready"><i></i> SYSTEM READY</span><p>본부 알림 <b>오늘 밤의 첫 번째 임무는? 나만의 헌터 임명장 발급받기!</b></p><span class="footer-star" aria-hidden="true">✦</span></div><i class="screw screw-bl" aria-hidden="true">⊕</i><i class="screw screw-br" aria-hidden="true">⊕</i></div>
<footer class="site-footer"><span>© GHOST HUNTER’s Night · MIDNIGHT DIVISION</span><span>조금 무섭고, 아주 즐거운 밤을 위하여. ${starIcon()}</span></footer></main>
<dialog class="help-dialog" aria-labelledby="help-title"><div class="dialog-heading"><b>본부 사용 설명서</b><button class="close-help" aria-label="도움말 닫기">×</button></div><div class="dialog-content">${ghostArt('help-ghost')}<h2 id="help-title">첫 번째 임무는 아주 쉬워요!</h2><ol><li>두 글자 이상의 <b>헌터 이름</b>을 적어요.</li><li>나를 닮은 <b>캐릭터</b>를 골라요.</li><li>헌터의 약속에 체크하고 <b>발급 버튼</b>을 눌러요.</li><li>완성한 임명장을 <b>이미지로 저장</b>할 수 있어요!</li></ol><p>지금은 임명장 발급 단계예요.<br>무기 만들기와 유령 사냥은 다음에 만나요!</p><button class="toy-button help-ok">알겠어요! ★</button></div></dialog>`
mountAppointment(document.querySelector('#stage-outlet')!,store,sound)
const audioButton=document.querySelector<HTMLButtonElement>('.sound-toggle')!
audioButton.addEventListener('click',()=>{const enabled=sound.toggle();audioButton.setAttribute('aria-pressed',String(enabled));audioButton.setAttribute('aria-label',enabled?'효과음 끄기':'효과음 켜기');audioButton.querySelector('span')!.textContent=enabled?'SOUND ON':'SOUND OFF'})
const dialog=document.querySelector<HTMLDialogElement>('.help-dialog')!,help=document.querySelector<HTMLButtonElement>('.help-button')!
help.addEventListener('click',()=>{sound.play();dialog.showModal()})
const close=()=>{dialog.close();help.focus()}
document.querySelector('.close-help')!.addEventListener('click',close);document.querySelector('.help-ok')!.addEventListener('click',close)
dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}})
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}})
