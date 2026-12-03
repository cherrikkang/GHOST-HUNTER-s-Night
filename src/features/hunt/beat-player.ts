export type Beat={id:number;name:string;artist:string;license:string;url:string;audio:string;bpm:number;duration:number}
/** Audio is local CC0 preview material fetched by the server-side sync script. */
export class BeatPlayer{
 context:AudioContext|undefined
 source:AudioBufferSourceNode|undefined
 cache=new Map<number,AudioBuffer>()
 offset=0
 async load(beat:Beat){
  this.context??=new AudioContext();await this.context.resume()
  let buffer=this.cache.get(beat.id)
  if(!buffer){const r=await fetch(beat.audio);if(!r.ok)throw Error('audio');buffer=await this.context.decodeAudioData(await r.arrayBuffer());this.cache.set(beat.id,buffer)}
  return buffer
 }
 stop(){try{this.source?.stop()}catch{}this.source?.disconnect();this.source=undefined}
 play(buffer:AudioBuffer,beat:Beat,delay:number,duration:number){
  this.stop();const ctx=this.context!,source=ctx.createBufferSource();source.buffer=buffer
  // Trim leading silence; use a whole number of BPM-labelled beats for looping.
  const samples=buffer.getChannelData(0),window=Math.floor(buffer.sampleRate*.01);let peak=0;const energy=[]
  for(let i=0;i<Math.min(samples.length,buffer.sampleRate);i+=window){let sum=0;for(let j=i;j<Math.min(i+window,samples.length);j++)sum+=samples[j]!**2;const e=Math.sqrt(sum/window);energy.push(e);peak=Math.max(peak,e)}
  const onset=Math.max(0,energy.findIndex(e=>e>peak*.35))*.01,period=60/beat.bpm
  source.loop=true;source.loopStart=onset;source.loopEnd=Math.min(buffer.duration,onset+Math.max(1,Math.floor((buffer.duration-onset)/period))*period)
  const gain=ctx.createGain();gain.gain.value=.65;source.connect(gain);gain.connect(ctx.destination);source.onended=()=>{gain.disconnect();source.disconnect()};const when=ctx.currentTime+delay;source.start(when,onset);source.stop(when+duration);this.source=source;return when*1000
 }
 now(){return this.context!.currentTime*1000}
 dispose(){this.stop();void this.context?.close();this.cache.clear()}
}
