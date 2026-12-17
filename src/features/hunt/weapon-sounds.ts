import { effectAudio } from '../../core/effect-audio'
/** Bounded, reusable one-shot players; timing is driven by capture animation progress. */
export function createWeaponSounds(signal:AbortSignal){
 const files={hammer:'soul-hammer-star-shower',throw:'soul-catch-yoyo-throw',catch:'soul-catch-yoyo-catch',slimeLaunch:'ghost-blaster-slime-launch',slimeImpact:'ghost-blaster-slime-impact'} as const
 const players=Object.fromEntries(Object.entries(files).map(([key,file])=>{const audio=new Audio(`./audio/${file}.wav`);audio.preload='auto';audio.volume=.5;audio.loop=false;return [key,audio]})) as Record<keyof typeof files,HTMLAudioElement>
 let disposed=false
 function stop(){for(const audio of Object.values(players)){audio.pause();audio.currentTime=0}}
 effectAudio.subscribe(()=>{if(effectAudio.muted)stop()},signal)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal})
 window.addEventListener('pagehide',stop,{signal})
 signal.addEventListener('abort',()=>{disposed=true;stop();for(const audio of Object.values(players)){audio.removeAttribute('src');audio.load()}},{once:true})
 return{stop,play(kind:keyof typeof files){if(disposed||effectAudio.muted||document.hidden)return;const audio=players[kind];audio.pause();audio.currentTime=0;void audio.play().catch(()=>{/* Failed audio must never block capture. */})}}
}
