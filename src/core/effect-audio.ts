/** Shared page-lifetime preference for synthesized effects; no new autoplay. */
let muted=false
const changes=new EventTarget()
export const effectAudio={
 get muted(){return muted},
 toggle(){muted=!muted;changes.dispatchEvent(new Event('change'));return muted},
 subscribe(listener:()=>void,signal:AbortSignal){changes.addEventListener('change',listener,{signal})},
}
