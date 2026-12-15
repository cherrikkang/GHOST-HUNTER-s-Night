import { effectAudio } from '../../core/effect-audio'
/** Soft filtered noise + a rounded, falling bubble tone; no recordings or queued strokes. */
export function createCupcakeScrapeSound(signal:AbortSignal){
 let context:AudioContext|undefined,noise:AudioBuffer|undefined,disposed=false,timer=0,last=-Infinity,variant=0
 let voice:{sources:AudioScheduledSourceNode[];gain:GainNode;nodes:AudioNode[];stopping:boolean}|undefined
 function stop(){
  clearTimeout(timer);timer=0
  const current=voice;if(!current||current.stopping||!context)return
  current.stopping=true
  const at=context.currentTime
  current.gain.gain.cancelScheduledValues(at);current.gain.gain.setValueAtTime(current.gain.gain.value,at);current.gain.gain.linearRampToValueAtTime(0,at+.02)
  current.sources.forEach(source=>{try{source.stop(at+.025)}catch{}})
 }
 function unlock(){
  if(disposed||effectAudio.muted)return
  try{context??=new AudioContext();if(context.state==='suspended')void context.resume().catch(()=>{})}catch{}
 }
 function stroke(){
  if(disposed||effectAudio.muted||document.hidden||context?.state!=='running'){stop();return}
  clearTimeout(timer);timer=window.setTimeout(stop,85)
  const at=context.currentTime;if(at-last<.16)return;last=at
  stop();timer=window.setTimeout(stop,85)
  if(!noise){noise=context.createBuffer(1,Math.ceil(context.sampleRate*.24),context.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.65}
  const index=variant++%3,source=context.createBufferSource(),bubble=context.createOscillator(),filter=context.createBiquadFilter(),wet=context.createGain(),gain=context.createGain()
  source.buffer=noise;source.playbackRate.value=[.85,1.12,.96][index]!
  filter.type='lowpass';filter.Q.value=.65;filter.frequency.setValueAtTime([1050,750,1250][index]!,at);filter.frequency.exponentialRampToValueAtTime(340,at+.14)
  bubble.type='sine';bubble.frequency.setValueAtTime([135,190,110][index]!,at);bubble.frequency.exponentialRampToValueAtTime(55,at+.14);wet.gain.value=.3
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.065,at+.015);gain.gain.linearRampToValueAtTime(.04,at+.065);gain.gain.linearRampToValueAtTime(0,at+.15)
  source.connect(filter).connect(gain);bubble.connect(wet).connect(gain);gain.connect(context.destination)
  const current={sources:[source,bubble],gain,nodes:[source,bubble,filter,wet,gain],stopping:false};voice=current
  let ended=0;const cleanup=()=>{if(++ended!==2)return;current.nodes.forEach(node=>node.disconnect());if(voice===current)voice=undefined}
  source.onended=cleanup;bubble.onended=cleanup
  source.start(at);bubble.start(at);source.stop(at+.17);bubble.stop(at+.17)
 }
 function suspend(){stop();voice?.nodes.forEach(node=>node.disconnect());voice=undefined;const old=context;context=undefined;noise=undefined;last=-Infinity;if(old)void old.close().catch(()=>{})}
 effectAudio.subscribe(()=>{if(effectAudio.muted)stop()},signal)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()},{signal})
 window.addEventListener('pagehide',suspend,{signal})
 signal.addEventListener('abort',()=>{disposed=true;suspend()},{once:true})
 return{unlock,stroke,stop,suspend}
}
