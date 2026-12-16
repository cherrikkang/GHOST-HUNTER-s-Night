import { createTwinsVoice } from './twins-voice'
import './backyard-twins.css'
const LINES=['Who are you?','You’ll have to defeat the Cupcake Spider to get past us!']
/** Page-lifetime story state; no score mutation and mission handoff event. */
export function mountBackyardTwins(scene:HTMLElement,onTalking:(talking:boolean)=>void){
 const events=new AbortController(),reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const voice=createTwinsVoice(events.signal)
 const root=document.createElement('section');root.className='backyard-twins';root.hidden=true;root.setAttribute('aria-label','쌍둥이 유령과 대화')
 root.innerHTML='<div class="twins-stage"><div class="twins-position"><div class="twins-float"><button type="button" class="twins-character" disabled aria-label="쌍둥이 유령과 대화"><img class="twins-art" src="./hunt/twins/ghosts.png" width="956" height="602" alt="파티 모자를 쓴 쌍둥이 유령" draggable="false"><img class="twins-click" src="./hunt/twins/click.png" width="127" height="131" alt="Click!" hidden></button></div></div><button class="twins-dialogue" type="button" aria-label="다음 대사" hidden><span class="twins-reserve" aria-hidden="true"></span><span class="twins-words"></span><span class="twins-next" hidden aria-hidden="true">▼</span></button><p class="twins-live" aria-live="polite"></p></div>'
 scene.append(root)
 const position=root.querySelector<HTMLElement>('.twins-position')!,character=root.querySelector<HTMLButtonElement>('.twins-character')!,hint=root.querySelector<HTMLImageElement>('.twins-click')!,dialogue=root.querySelector<HTMLButtonElement>('.twins-dialogue')!,reserve=root.querySelector<HTMLElement>('.twins-reserve')!,words=root.querySelector<HTMLElement>('.twins-words')!,next=root.querySelector<HTMLElement>('.twins-next')!,live=root.querySelector<HTMLElement>('.twins-live')!
 let seen=false,arrived=false,complete=false,talking=false,active=false,disposed=false,index=0,chars=0,lastInput=-Infinity,typing:ReturnType<typeof setTimeout>|undefined,arrival:Animation|undefined,epoch=0
 function status(){root.dataset.state=complete?'complete':talking?'talking':arrived?'ready':'approaching';root.dataset.line=String(index);root.dataset.typing=String(talking&&chars<LINES[index]!.length);scene.dataset.backyardDialogue=String(active&&talking);scene.dataset.backyardTwinsComplete=String(complete)}
 function render(){const line=LINES[index]!;reserve.textContent=line;if(words.dataset.line!==line){words.dataset.line=line;words.replaceChildren(...Array.from(line,char=>{const span=document.createElement('span');span.textContent=char;return span}));words.setAttribute('aria-hidden','true')}
  ;[...words.children].forEach((span,i)=>{(span as HTMLElement).style.visibility=i<chars?'visible':'hidden'});root.dataset.characters=String(chars);next.hidden=chars<line.length;status()}
 function type(){clearTimeout(typing);if(document.hidden||!active||!talking||complete||chars>=LINES[index]!.length)return;typing=setTimeout(()=>{voice.character(LINES[index]![chars]!,index);chars++;render();if(chars===LINES[index]!.length){live.textContent=LINES[index]!;voice.stop()}type()},40)}
 function advance(){
  if(!active||!arrived||complete)return
  const now=performance.now();if(now-lastInput<140)return;lastInput=now;voice.unlock()
  if(!talking){voice.stop();talking=true;hint.hidden=true;dialogue.hidden=false;onTalking(true);render();type();return}
  const line=LINES[index]!;if(chars<line.length){clearTimeout(typing);voice.stop();chars=line.length;live.textContent=line;render();return}
  if(index===0){voice.stop();index=1;chars=0;live.textContent='';render();type();return}
  const r=root.querySelector('.twins-art')!.getBoundingClientRect(),source={left:r.left,top:r.top,width:r.width,height:r.height};complete=true;talking=false;clearTimeout(typing);voice.stop();dialogue.hidden=true;character.disabled=true;root.hidden=true;status();onTalking(false);scene.dispatchEvent(new CustomEvent('backyard:twins-complete',{detail:{readyForCupcakeSpider:true,source}}))
 }
 root.addEventListener('click',e=>{e.stopPropagation();if((e.target as Element).closest('button'))advance()},{signal:events.signal})
 scene.addEventListener('click',e=>{if(!active||!talking||root.contains(e.target as Node)||(e.target as Element).closest('button,.hunt-dial'))return;e.stopImmediatePropagation();advance()},{signal:events.signal,capture:true})
 // Capture phase prevents Space/Enter from also activating the focused button.
 document.addEventListener('keydown',e=>{if(!active||!talking||![' ','Enter'].includes(e.key))return;if(e.target instanceof Element&&e.target.closest('input,textarea,select'))return;e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)advance()},{signal:events.signal,capture:true})
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(typing);voice.stop()}else if(active&&talking&&!complete)type()},{signal:events.signal})
 return{
  activate(){
   if(active||disposed||scene.dataset.locationId!=='backyard')return
   active=true;root.hidden=complete;const token=++epoch
   if(!seen){seen=true;arrived=false;status();arrival=position.animate([{left:'65%',top:'35%',width:'10%',opacity:.4},{left:'50%',top:matchMedia('(max-aspect-ratio: 4/5)').matches?'44%':'45%',width:matchMedia('(max-aspect-ratio: 4/5)').matches?'75%':'34%',opacity:.95}],{duration:reduced.matches?0:2800,easing:'cubic-bezier(.25,.1,.25,1)'})
    void arrival.finished.then(()=>{if(!active||disposed||token!==epoch)return;arrived=true;character.disabled=false;hint.hidden=false;status()}).catch(()=>{})
   }else{arrived=true;character.disabled=complete;hint.hidden=talking||complete;dialogue.hidden=!talking;if(talking){onTalking(true);render();type()}status()}
  },
  deactivate(){voice.stop();active=false;++epoch;arrival?.cancel();arrival=undefined;clearTimeout(typing);root.hidden=true;scene.dataset.backyardDialogue='false'},
  dispose(){disposed=true;active=false;++epoch;arrival?.cancel();clearTimeout(typing);events.abort();root.remove()},
 }
}
