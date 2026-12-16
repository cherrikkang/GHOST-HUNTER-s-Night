import { effectAudio } from '../../core/effect-audio'
/** One original, locally synthesized comic scream → quivering wail per mission. */
export function createCupcakePanicSound(signal:AbortSignal){
 let context:AudioContext|undefined,played=false,disposed=false,fleeing=false
 let voice:{osc:OscillatorNode;lfo:OscillatorNode;output:GainNode;envelope:GainNode;mouth:BiquadFilterNode;vibrato:GainNode;nodes:AudioNode[]}|undefined
 function close(){const old=context;context=undefined;if(old)void old.close().catch(()=>{})}
 function stop(){
  if(!voice){close();return}
  try{const at=context!.currentTime;voice.output.gain.cancelScheduledValues(at);voice.output.gain.setValueAtTime(voice.output.gain.value,at);voice.output.gain.linearRampToValueAtTime(0,at+.012);voice.osc.stop(at+.016);voice.lfo.stop(at+.016)}catch{voice.nodes.forEach(node=>node.disconnect());voice=undefined;close()}
 }
 function unlock(){if(disposed||played||effectAudio.muted)return;try{context??=new AudioContext();if(context.state==='suspended')void context.resume().catch(()=>{})}catch{}}
 function play(){
  if(played||disposed)return;played=true;effectAudio.stopDialogue()
  if(effectAudio.muted||document.hidden||!context||context.state!=='running'){close();return}
  try{
   const at=context.currentTime,osc=context.createOscillator(),lfo=context.createOscillator(),vibrato=context.createGain(),low=context.createBiquadFilter(),mouth=context.createBiquadFilter(),nasal=context.createBiquadFilter(),mix=context.createGain(),body=context.createGain(),envelope=context.createGain(),output=context.createGain(),limiter=context.createDynamicsCompressor()
   const nodes:AudioNode[]=[osc,lfo,vibrato,low,mouth,nasal,mix,body,envelope,output,limiter]
   osc.setPeriodicWave(context.createPeriodicWave(new Float32Array(8),new Float32Array([0,1,.43,.22,.13,.08,.05,.025])))
   // A quick upward yelp, then a lower, melodramatic "waaah". This is not speech.
   const pitch:[[number,number],...[number,number][]]=[[0,320],[.13,920],[.3,590],[.48,260],[.6,280],[.94,220],[1.3,240],[1.8,180],[2.8,145]]
   osc.frequency.setValueAtTime(pitch[0][1],at);for(const [time,hz] of pitch.slice(1))osc.frequency.exponentialRampToValueAtTime(hz,at+time)
   lfo.type='sine';lfo.frequency.setValueAtTime(7.5,at);lfo.frequency.linearRampToValueAtTime(11,at+1.6)
   vibrato.gain.setValueAtTime(3,at);vibrato.gain.linearRampToValueAtTime(7,at+.4);vibrato.gain.linearRampToValueAtTime(25,at+.65);vibrato.gain.linearRampToValueAtTime(33,at+1.7);lfo.connect(vibrato).connect(osc.frequency)
   low.type='lowpass';low.frequency.value=2700;low.Q.value=.4
   mouth.type=nasal.type='bandpass';mouth.Q.value=2;nasal.Q.value=3;mix.gain.value=.82;body.gain.value=.28
   mouth.frequency.setValueAtTime(720,at);mouth.frequency.linearRampToValueAtTime(1250,at+.15);mouth.frequency.linearRampToValueAtTime(620,at+.55);mouth.frequency.linearRampToValueAtTime(830,at+1);mouth.frequency.linearRampToValueAtTime(480,at+2.8)
   nasal.frequency.setValueAtTime(1800,at);nasal.frequency.linearRampToValueAtTime(1150,at+.6);nasal.frequency.linearRampToValueAtTime(950,at+2.8)
   envelope.gain.setValueAtTime(0,at);for(const [time,gain] of [[.028,.08],[.18,.072],[.42,.025],[.5,0],[.6,.09],[1,.075],[1.5,.065],[1.8,.055],[2.3,.035],[2.8,0]])envelope.gain.linearRampToValueAtTime(gain!,at+time!)
   output.gain.value=.85;limiter.threshold.value=-18;limiter.knee.value=12;limiter.ratio.value=3;limiter.attack.value=.005;limiter.release.value=.12
   osc.connect(low);low.connect(mouth).connect(mix).connect(envelope);low.connect(nasal).connect(body).connect(envelope);envelope.connect(output).connect(limiter).connect(context.destination)
   const current={osc,lfo,output,envelope,mouth,vibrato,nodes};voice=current
   osc.onended=()=>{nodes.forEach(node=>node.disconnect());if(voice===current){voice=undefined;close()}}
   osc.start(at);lfo.start(at);osc.stop(at+2.84);lfo.stop(at+2.84)
  }catch{stop()}
 }
 /** The turn takes 180ms; the wail then follows the entire 1.75s retreat. */
 function flee(){
  if(fleeing||disposed||!voice||!context||effectAudio.muted||document.hidden)return
  fleeing=true
  try{
   const at=context.currentTime+.18,end=at+1.7
   const pitch=voice.osc.frequency;pitch.cancelScheduledValues(at);pitch.setValueAtTime(pitch.value,at);pitch.exponentialRampToValueAtTime(310,at+.09);pitch.exponentialRampToValueAtTime(235,at+.5);pitch.exponentialRampToValueAtTime(165,end)
   voice.envelope.gain.cancelScheduledValues(at);voice.envelope.gain.setValueAtTime(.05,at);voice.envelope.gain.linearRampToValueAtTime(.075,at+.04);voice.envelope.gain.linearRampToValueAtTime(.055,at+.65);voice.envelope.gain.linearRampToValueAtTime(.035,end)
   voice.mouth.frequency.cancelScheduledValues(at);voice.mouth.frequency.setValueAtTime(720,at);voice.mouth.frequency.linearRampToValueAtTime(480,end)
   voice.lfo.frequency.cancelScheduledValues(at);voice.lfo.frequency.setValueAtTime(12,at);voice.lfo.frequency.linearRampToValueAtTime(9,end);voice.vibrato.gain.setValueAtTime(38,at)
   voice.output.gain.cancelScheduledValues(at);voice.output.gain.setValueAtTime(.85,at);voice.output.gain.linearRampToValueAtTime(0,end)
   voice.osc.stop(end+.02);voice.lfo.stop(end+.02)
  }catch{stop()}
 }
 effectAudio.subscribe(()=>{if(effectAudio.muted)stop()},signal)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal})
 window.addEventListener('pagehide',stop,{signal})
 signal.addEventListener('abort',()=>{disposed=true;stop()},{once:true})
 return{unlock,play,flee,stop}
}
