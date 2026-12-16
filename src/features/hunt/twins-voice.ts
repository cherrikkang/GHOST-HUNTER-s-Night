import { effectAudio } from '../../core/effect-audio'
/** Original formant-like toy syllables, generated locally. No speech or sampled game audio. */
export function createTwinsVoice(signal:AbortSignal){
 let context:AudioContext|undefined,wave:PeriodicWave|undefined,letters=0,next=2,disposed=false
 const sounding=new Set<{osc:OscillatorNode;envelope:GainNode;nodes:AudioNode[]}>()
 function stop(){
  letters=0;next=2+Math.floor(Math.random()*2)
  for(const voice of sounding){try{const now=context!.currentTime;voice.envelope.gain.cancelScheduledValues(now);voice.envelope.gain.setValueAtTime(voice.envelope.gain.value,now);voice.envelope.gain.linearRampToValueAtTime(0,now+.006);voice.osc.stop(now+.009)}catch{voice.nodes.forEach(node=>node.disconnect());sounding.delete(voice)}}
 }
 function unlock(){
  if(disposed||effectAudio.muted)return
  try{if(!context){context=new AudioContext();const real=new Float32Array(9),imag=new Float32Array([0,1,.32,.17,.09,.055,.03,.018,.01]);wave=context.createPeriodicWave(real,imag)}if(context.state==='suspended')void context.resume().catch(()=>{})}catch{}
 }
 function syllable(speaker:number){
  if(disposed||effectAudio.muted||document.hidden||!context||context.state!=='running'||!wave)return
  try{
   const at=context.currentTime,duration=.072+Math.random()*.03,pitch=(speaker===0?295:216)*2**((Math.random()*4-2)/12)
   const vowel=Math.floor(Math.random()*4),forms=[[410,1350],[530,1520],[650,1100],[330,920]][vowel]!
   const osc=context.createOscillator(),low=context.createBiquadFilter(),first=context.createBiquadFilter(),second=context.createBiquadFilter(),round=context.createGain(),nasal=context.createGain(),envelope=context.createGain()
   osc.setPeriodicWave(wave);osc.frequency.setValueAtTime(pitch*.83,at);osc.frequency.exponentialRampToValueAtTime(pitch*1.1,at+duration*.32);osc.frequency.exponentialRampToValueAtTime(pitch*.91,at+duration)
   low.type='lowpass';low.frequency.value=2300;low.Q.value=.4
   first.type=second.type='bandpass';first.Q.value=2.2;second.Q.value=3.5
   first.frequency.setValueAtTime(forms[0]!*.75,at);first.frequency.linearRampToValueAtTime(forms[0]!,at+duration*.45);first.frequency.linearRampToValueAtTime(forms[0]!*.85,at+duration)
   second.frequency.setValueAtTime(forms[1]!,at);second.frequency.linearRampToValueAtTime(forms[1]!*.85,at+duration)
   round.gain.value=.85;nasal.gain.value=.24
   // +6 dB for clearer dialogue; preserve the soft attack and release.
   envelope.gain.setValueAtTime(0,at);envelope.gain.linearRampToValueAtTime(.104,at+.012);envelope.gain.setValueAtTime(.088,at+duration*.5);envelope.gain.linearRampToValueAtTime(0,at+duration)
   osc.connect(low);low.connect(first).connect(round).connect(envelope);low.connect(second).connect(nasal).connect(envelope);envelope.connect(context.destination)
   const voice={osc,envelope,nodes:[osc,low,first,second,round,nasal,envelope]};sounding.add(voice)
   osc.onended=()=>{voice.nodes.forEach(node=>node.disconnect());sounding.delete(voice)}
   osc.start(at);osc.stop(at+duration+.004)
  }catch{/* Audio unavailability must never interrupt dialogue. */}
 }
 effectAudio.onDialogueStop(stop,signal)
 effectAudio.subscribe(()=>{if(effectAudio.muted)stop()},signal)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal})
 window.addEventListener('pagehide',stop,{signal})
 signal.addEventListener('abort',()=>{disposed=true;stop();void context?.close().catch(()=>{})},{once:true})
 return{unlock,stop,character(char:string,speaker:number){if(!/[\p{L}\p{N}]/u.test(char)){stop();return}if(++letters<next)return;letters=0;next=2+Math.floor(Math.random()*2);syllable(speaker)}}
}
