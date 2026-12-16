import {effectAudio} from '../../core/effect-audio'
/** Original toy-horn synthesis. One voice only, released on mute/exit. */
export function createHornSound(signal:AbortSignal){
 let context:AudioContext|undefined,voice:GainNode|undefined
 let sources:OscillatorNode[]=[]
 function stop(){const c=context;if(!c)return;const old=voice;voice=undefined;old?.gain.cancelScheduledValues(c.currentTime);old?.gain.setTargetAtTime(0,c.currentTime,.012);for(const s of sources){try{s.stop(c.currentTime+.05)}catch{}}sources=[]}
 function play(){
  stop();if(signal.aborted||effectAudio.muted||document.hidden)return
  try{
   const c=context??=new AudioContext();void c.resume();const t=c.currentTime,g=c.createGain(),filter=c.createBiquadFilter();voice=g
   filter.type='lowpass';filter.frequency.value=1650;filter.Q.value=.6;g.connect(filter).connect(c.destination)
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.12,t+.035);g.gain.setValueAtTime(.095,t+.65);g.gain.linearRampToValueAtTime(.02,t+.91);g.gain.linearRampToValueAtTime(.065,t+1.01);g.gain.linearRampToValueAtTime(0,t+1.19)
   const tone=c.createOscillator(),vibrato=c.createOscillator(),depth=c.createGain();tone.type='triangle';tone.frequency.setValueAtTime(210,t);tone.frequency.exponentialRampToValueAtTime(340,t+.16);tone.frequency.exponentialRampToValueAtTime(245,t+.7);tone.frequency.setValueAtTime(820,t+.96);tone.frequency.exponentialRampToValueAtTime(1250,t+1.04);tone.frequency.exponentialRampToValueAtTime(620,t+1.18)
   vibrato.frequency.value=19;depth.gain.value=13;vibrato.connect(depth).connect(tone.frequency);tone.connect(g)
   sources=[tone,vibrato];for(const s of sources){s.start(t);s.stop(t+1.21)}
   tone.onended=()=>{g.disconnect();filter.disconnect();depth.disconnect();tone.disconnect();vibrato.disconnect();if(voice===g){voice=undefined;sources=[]}}
  }catch{/* Sound must never block capture. */}
 }
 effectAudio.subscribe(()=>{if(effectAudio.muted)stop()},signal)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal})
 signal.addEventListener('abort',()=>{stop();void context?.close().catch(()=>{})},{once:true})
 return {play,stop}
}
