/** Shared page-lifetime preference for synthesized effects; no new autoplay. */
let muted=false
const changes=new EventTarget()
export const effectAudio={
 get muted(){return muted},
 toggle(){muted=!muted;changes.dispatchEvent(new Event('change'));return muted},
 stopDialogue(){changes.dispatchEvent(new Event('dialogue-stop'))},
 onDialogueStop(listener:()=>void,signal:AbortSignal){changes.addEventListener('dialogue-stop',listener,{signal})},
 subscribe(listener:()=>void,signal:AbortSignal){changes.addEventListener('change',listener,{signal})},
}
