import {effectAudio} from '../../core/effect-audio'
/** Original energy shot, crystal chime and soft pop synthesis. One voice only, released on mute/exit. */
export function createCrystalSound(signal:AbortSignal){
 let context:AudioContext|undefined,voice:GainNode|undefined
 let sources:OscillatorNode[]=[]
 function stop(){const c=context;if(!c)return;const old=voice;voice=undefined;old?.gain.cancelScheduledValues(c.currentTime);old?.gain.setTargetAtTime(0,c.currentTime,.012);for(const s of sources){try{s.stop(c.currentTime+.05)}catch{}}sources=[]}
 function play(){
  stop();if(signal.aborted||effectAudio.muted||document.hidden)return
  try{
   const c=context??=new AudioContext();void c.resume();const t=c.currentTime,g=c.createGain(),filter=c.createBiquadFilter();voice=g
   filter.type='lowpass';filter.frequency.value=1650;filter.Q.value=.6;g.connect(filter).connect(c.destination)
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.09,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+.35);g.gain.setValueAtTime(.001,t+.4);g.gain.linearRampToValueAtTime(.1,t+.412);g.gain.exponentialRampToValueAtTime(.001,t+.88);g.gain.setValueAtTime(.001,t+1.08);g.gain.linearRampToValueAtTime(.09,t+1.09);g.gain.linearRampToValueAtTime(0,t+1.23)
   const tone=c.createOscillator(),vibrato=c.createOscillator(),depth=c.createGain();tone.type='sine'
   tone.frequency.setValueAtTime(1050,t);tone.frequency.exponentialRampToValueAtTime(220,t+.34)
   tone.frequency.setValueAtTime(1318,t+.4);tone.frequency.exponentialRampToValueAtTime(1975,t+.46);tone.frequency.exponentialRampToValueAtTime(988,t+.79)
   tone.frequency.setValueAtTime(330,t+1.08);tone.frequency.exponentialRampToValueAtTime(85,t+1.25)
   vibrato.frequency.value=7;depth.gain.value=6;vibrato.connect(depth).connect(tone.frequency);tone.connect(g)
   sources=[tone,vibrato];for(const s of sources){s.start(t);s.stop(t+1.25)}
   tone.onended=()=>{g.disconnect();filter.disconnect();depth.disconnect();tone.disconnect();vibrato.disconnect();if(voice===g){voice=undefined;sources=[]}}
  }catch{/* Sound must never block capture. */}
 }
 effectAudio.subscribe(()=>{if(effectAudio.muted)stop()},signal)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal})
 signal.addEventListener('abort',()=>{stop();void context?.close().catch(()=>{})},{once:true})
 return {play,stop}
}
