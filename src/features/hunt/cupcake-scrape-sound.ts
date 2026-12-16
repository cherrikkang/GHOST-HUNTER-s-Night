import { effectAudio } from '../../core/effect-audio'
/** Supplied MP3, gated by actual newly erased cream; never queues strokes. */
export function createCupcakeScrapeSound(signal:AbortSignal){
 let context:AudioContext|undefined,buffer:AudioBuffer|undefined,loading:Promise<void>|undefined,disposed=false,timer=0
 let voice:{source:AudioBufferSourceNode;gain:GainNode;stopping:boolean}|undefined
 function stop(){
  clearTimeout(timer);timer=0
  const current=voice;if(!current||current.stopping||!context)return
  current.stopping=true
  const at=context.currentTime
  current.gain.gain.cancelScheduledValues(at);current.gain.gain.setValueAtTime(current.gain.gain.value,at);current.gain.gain.linearRampToValueAtTime(0,at+.02)
  try{current.source.stop(at+.025)}catch{}
 }
 async function prepare(ctx:AudioContext){
  try{const response=await fetch('./audio/cupcake-cream-scrape.mp3');if(!response.ok)throw Error('scrape audio');const decoded=await ctx.decodeAudioData(await response.arrayBuffer());if(!disposed)buffer=decoded}catch{/* Allow a later gesture to retry; never delay a stroke. */}finally{loading=undefined}
 }
 function unlock(){
  if(disposed||effectAudio.muted)return
  try{context??=new AudioContext();if(context.state==='suspended')void context.resume().catch(()=>{});if(!buffer&&!loading)loading=prepare(context)}catch{}
 }
 function stroke(){
  if(disposed||effectAudio.muted||document.hidden||context?.state!=='running'||!buffer){stop();return}
  clearTimeout(timer);timer=window.setTimeout(stop,85)
  if(voice&&!voice.stopping)return
  const at=context.currentTime,source=context.createBufferSource(),gain=context.createGain()
  source.buffer=buffer;source.loop=true;gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.45,at+.015)
  source.connect(gain).connect(context.destination)
  const current={source,gain,stopping:false};voice=current
  source.onended=()=>{source.disconnect();gain.disconnect();if(voice===current)voice=undefined}
  source.start(at)
 }
 function suspend(){stop();if(voice){try{voice.source.stop()}catch{}voice.source.disconnect();voice.gain.disconnect();voice=undefined}const old=context;context=undefined;if(old)void old.close().catch(()=>{})}
 effectAudio.subscribe(()=>{if(effectAudio.muted)stop()},signal)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()},{signal})
 window.addEventListener('pagehide',suspend,{signal})
 signal.addEventListener('abort',()=>{disposed=true;suspend();buffer=undefined},{once:true})
 return{unlock,stroke,stop,suspend}
}
