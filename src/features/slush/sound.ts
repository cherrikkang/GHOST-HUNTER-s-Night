import { effectAudio } from '../../core/effect-audio'
/** Original rounded gulp and a soft, wavering brain-freeze ring; no sampled audio. */
export function createSlushSound(signal:AbortSignal){
 let context:AudioContext|undefined,noise:AudioBuffer|undefined,disposed=false
 type Voice={sources:AudioScheduledSourceNode[];gain:GainNode;nodes:AudioNode[];stopping:boolean}
 const voices=new Map<'gulp'|'ring',Voice>()
 function stopKind(kind:'gulp'|'ring'){
  const voice=voices.get(kind);if(!voice||voice.stopping||!context)return
  voice.stopping=true;const at=context.currentTime
  voice.gain.gain.cancelScheduledValues(at);voice.gain.gain.setValueAtTime(voice.gain.gain.value,at);voice.gain.gain.linearRampToValueAtTime(0,at+.025)
  for(const source of voice.sources)try{source.stop(at+.03)}catch{}
 }
 function stop(){stopKind('gulp');stopKind('ring')}
 function unlock(){if(disposed||effectAudio.muted)return;try{context??=new AudioContext();if(context.state==='suspended')void context.resume().catch(()=>{})}catch{}}
 function begin(kind:'gulp'|'ring',sources:AudioScheduledSourceNode[],gain:GainNode,nodes:AudioNode[],duration:number){
  stopKind(kind);const voice={sources,gain,nodes,stopping:false};voices.set(kind,voice);let ended=0
  for(const source of sources){source.onended=()=>{if(++ended===sources.length){nodes.forEach(n=>n.disconnect());if(voices.get(kind)===voice)voices.delete(kind)}};source.start(context!.currentTime);source.stop(context!.currentTime+duration)}
 }
 function gulp(){
  if(disposed||effectAudio.muted||document.hidden||context?.state!=='running')return
  const c=context,at=c.currentTime,osc=c.createOscillator(),filter=c.createBiquadFilter(),gain=c.createGain(),wet=c.createGain(),air=c.createBufferSource(),low=c.createBiquadFilter()
  osc.type='sine';osc.frequency.setValueAtTime(260,at);osc.frequency.exponentialRampToValueAtTime(95,at+.065);osc.frequency.exponentialRampToValueAtTime(175,at+.13);osc.frequency.exponentialRampToValueAtTime(65,at+.25)
  filter.type='lowpass';filter.frequency.value=900;wet.gain.value=.17
  if(!noise){noise=c.createBuffer(1,Math.ceil(c.sampleRate*.32),c.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1}
  air.buffer=noise;low.type='bandpass';low.frequency.value=650;low.Q.value=.9
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.2,at+.018);gain.gain.linearRampToValueAtTime(.04,at+.09);gain.gain.linearRampToValueAtTime(.15,at+.13);gain.gain.exponentialRampToValueAtTime(.0001,at+.29)
  osc.connect(filter).connect(gain);air.connect(low).connect(wet).connect(gain);gain.connect(c.destination)
  begin('gulp',[osc,air],gain,[osc,filter,gain,wet,air,low],.32)
 }
 function ring(){
  if(disposed||effectAudio.muted||document.hidden||context?.state!=='running')return
  const c=context,at=c.currentTime,osc=c.createOscillator(),overtone=c.createOscillator(),gain=c.createGain(),soft=c.createGain(),vibrato=c.createOscillator(),depth=c.createGain()
  osc.type=overtone.type=vibrato.type='sine';osc.frequency.setValueAtTime(1250,at);osc.frequency.exponentialRampToValueAtTime(920,at+2.9);overtone.frequency.setValueAtTime(1875,at);overtone.frequency.exponentialRampToValueAtTime(1380,at+2.9)
  soft.gain.value=.12;vibrato.frequency.value=5.5;depth.gain.value=14;vibrato.connect(depth).connect(osc.frequency)
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.07,at+.06);gain.gain.exponentialRampToValueAtTime(.022,at+1.3);gain.gain.exponentialRampToValueAtTime(.0001,at+2.95)
  osc.connect(gain);overtone.connect(soft).connect(gain);gain.connect(c.destination)
  begin('ring',[osc,overtone,vibrato],gain,[osc,overtone,gain,soft,vibrato,depth],3)
 }
 effectAudio.subscribe(()=>{if(effectAudio.muted)stop()},signal)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});window.addEventListener('pagehide',stop,{signal})
 signal.addEventListener('abort',()=>{disposed=true;stop();void context?.close().catch(()=>{});noise=undefined},{once:true})
 return{unlock,gulp,ring,stop,stopRing:()=>stopKind('ring')}
}
