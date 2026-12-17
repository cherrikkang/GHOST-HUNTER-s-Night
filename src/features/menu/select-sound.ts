import { effectAudio } from '../../core/effect-audio'
/** Short hover effect with a single reusable player. */
export function createMenuSelectSound(signal:AbortSignal){
 const audio=new Audio('./audio/menu-hover.wav');audio.preload='auto';audio.volume=.5;audio.loop=false
 let disposed=false
 function stop(){audio.pause();audio.currentTime=0}
 effectAudio.subscribe(()=>{if(effectAudio.muted)stop()},signal)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal})
 window.addEventListener('pagehide',stop,{signal})
 signal.addEventListener('abort',()=>{disposed=true;stop();audio.removeAttribute('src');audio.load()},{once:true})
 return{play(){stop();if(disposed||effectAudio.muted||document.hidden)return;void audio.play().catch(()=>{/* Permission or device failure does not block navigation. */})},stop}
}
