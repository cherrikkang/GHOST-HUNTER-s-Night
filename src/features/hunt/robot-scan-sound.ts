/** Quiet synthesized scan. No recordings, network audio or automatic unlock. */
export function createRobotScanSound(signal:AbortSignal){
 let context:AudioContext|undefined,unlocked=false,muted=false,osc:OscillatorNode|undefined,gain:GainNode|undefined
 const stop=()=>{if(osc){try{osc.stop()}catch{}osc.disconnect();osc=undefined}gain?.disconnect();gain=undefined}
 const unlock=()=>{unlocked=true;try{context??=new AudioContext();void context.resume()}catch{}}
 document.addEventListener('pointerdown',unlock,{signal,capture:true});document.addEventListener('keydown',unlock,{signal,capture:true})
 signal.addEventListener('abort',()=>{stop();void context?.close()},{once:true})
 return {stop,get muted(){return muted},toggle(){muted=!muted;if(muted)stop();return muted},
 play(duration:number){if(!unlocked||muted||!context||context.state!=='running')return;stop();const at=context.currentTime;osc=context.createOscillator();gain=context.createGain();osc.type='sine';osc.frequency.setValueAtTime(155,at);osc.frequency.linearRampToValueAtTime(205,at+duration*.45);osc.frequency.linearRampToValueAtTime(145,at+duration);gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.025,at+.12);gain.gain.setValueAtTime(.025,at+Math.max(.12,duration-.18));gain.gain.linearRampToValueAtTime(0,at+duration);osc.connect(gain).connect(context.destination);osc.start(at);osc.stop(at+duration+.02)}
 }
}
