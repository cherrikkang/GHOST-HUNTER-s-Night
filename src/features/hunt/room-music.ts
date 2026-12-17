import { effectAudio } from '../../core/effect-audio'
export const ROOM_MUSIC_BPM=110
/** Eight original bars, rendered once; the live graph is just one seamless loop. */
export async function renderRoomMusic(){
 const rate=22050,beat=60/ROOM_MUSIC_BPM,duration=32*beat
 const ctx=new OfflineAudioContext(1,Math.round(rate*duration),rate)
 const noise=ctx.createBuffer(1,Math.ceil(rate*.12),rate),data=noise.getChannelData(0)
 let seed=4937;for(let i=0;i<data.length;i++){seed=(seed*16807)%2147483647;data[i]=seed/1073741824-1}
 function tone(at:number,midi:number,length:number,level:number,type:OscillatorType='sine'){
  const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=type;osc.frequency.value=440*2**((midi-69)/12)
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(level,at+.008);gain.gain.exponentialRampToValueAtTime(.0001,at+length);gain.gain.linearRampToValueAtTime(0,at+length+.006)
  osc.connect(gain).connect(ctx.destination);osc.start(at);osc.stop(at+length+.01)
 }
 function drum(at:number,kind:'kick'|'snare'|'hat'){
  const gain=ctx.createGain()
  if(kind==='kick'){const osc=ctx.createOscillator();osc.frequency.setValueAtTime(115,at);osc.frequency.exponentialRampToValueAtTime(48,at+.13);gain.gain.setValueAtTime(.22,at);gain.gain.exponentialRampToValueAtTime(.0001,at+.18);osc.connect(gain).connect(ctx.destination);osc.start(at);osc.stop(at+.19)}
  else{const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();source.buffer=noise;filter.type='bandpass';filter.frequency.value=kind==='snare'?1250:4200;filter.Q.value=.6;const length=kind==='snare'?.09:.035;gain.gain.setValueAtTime(kind==='snare'?.11:.035,at);gain.gain.exponentialRampToValueAtTime(.0001,at+length);source.connect(filter).connect(gain).connect(ctx.destination);source.start(at);source.stop(at+length+.005)}
 }
 const roots=[48,48,53,55,48,57,53,55],melody=[72,76,79,76,74,77,81,79,76,79,84,81,77,76,74,71]
 for(let b=0;b<32;b++){
  const at=b*beat,root=roots[Math.floor(b/4)]!
  tone(at,root-12,.24,.21,'triangle');if(b%2===0)tone(at+beat*.65,root-12,.12,.10,'triangle')
  drum(at,b%2===0?'kick':'snare');drum(at+beat*.5,'hat')
  if(b%4!==3){tone(at+beat*.25,melody[b%16]!,.18,.12);tone(at+beat*.27,melody[b%16]!+12,.10,.025)}
  if(b%8===6){tone(at+beat*.5,88,.09,.055);tone(at+beat*.75,91,.08,.045)}
 }
 return ctx.startRendering()
}
export function createRoomMusic(scene:HTMLElement,signal:AbortSignal){
 let context:AudioContext|undefined,source:AudioBufferSourceNode|undefined,filter:BiquadFilterNode|undefined,gain:GainNode|undefined,buffer:Promise<AudioBuffer>|undefined
 let room='',game=false,dialogue=false,disposed=false,beadTimer=0,beadNoise:AudioBuffer|undefined
 let bedroomBuffer:Promise<AudioBuffer>|undefined,bedroomSource:AudioBufferSourceNode|undefined,bedroomGain:GainNode|undefined,transportStart=0
 let atticBuffer:Promise<AudioBuffer>|undefined,atticSource:AudioBufferSourceNode|undefined,atticGain:GainNode|undefined
 let backyardBuffer:Promise<AudioBuffer>|undefined,backyardSource:AudioBufferSourceNode|undefined,backyardGain:GainNode|undefined
 const beads=new Set<AudioBufferSourceNode>()
 function stopBeads(){clearTimeout(beadTimer);beadTimer=0;for(const n of beads){try{n.stop()}catch{}n.disconnect()}beads.clear()}
 function scheduleBeads(){
  if(disposed||room!=='my-room'||game||dialogue||effectAudio.muted||document.hidden||context?.state!=='running'){stopBeads();return}
  if(beadTimer)return
  beadTimer=window.setTimeout(()=>{beadTimer=0;playBeads();scheduleBeads()},4000+Math.random()*5000)
 }
 function playBeads(){
  if(!context||room!=='my-room'||game||dialogue||effectAudio.muted||document.hidden||scene.querySelector<HTMLElement>('.my-room-ambient')?.dataset.running!=='true')return
  if(!beadNoise){beadNoise=context.createBuffer(1,Math.ceil(context.sampleRate*.04),context.sampleRate);const a=beadNoise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1}
  for(let i=0;i<4;i++){
   const node=context.createBufferSource(),band=context.createBiquadFilter(),amp=context.createGain(),at=context.currentTime+i*.045+Math.random()*.015
   node.buffer=beadNoise;node.playbackRate.value=.7+Math.random()*.5;band.type='bandpass';band.frequency.value=650+Math.random()*750;band.Q.value=1.4
   amp.gain.setValueAtTime(0,at);amp.gain.linearRampToValueAtTime(.025,at+.003);amp.gain.exponentialRampToValueAtTime(.0001,at+.032)
   node.connect(band).connect(amp).connect(context.destination);beads.add(node);node.onended=()=>{node.disconnect();band.disconnect();amp.disconnect();beads.delete(node)};node.start(at);node.stop(at+.04)
  }
 }
 async function prepareBedroom(){
  if(disposed||!context||bedroomSource)return
  try{
   const ctx=context
   bedroomBuffer??=(async()=>{const response=await fetch('./audio/ghost-disco-my-room.wav');if(!response.ok)throw Error('bedroom audio');return ctx.decodeAudioData(await response.arrayBuffer())})().catch(error=>{bedroomBuffer=undefined;throw error})
   const decoded=await bedroomBuffer;if(disposed||bedroomSource||!context)return
   bedroomSource=context.createBufferSource();bedroomGain=context.createGain();bedroomGain.gain.value=0;bedroomSource.buffer=decoded;bedroomSource.loop=true;bedroomSource.connect(bedroomGain).connect(context.destination)
   // Align the supplied room loop with the existing uninterrupted room transport.
   bedroomSource.start(0,Math.max(0,context.currentTime-transportStart)%decoded.duration);scene.dataset.bedroomMusicTransport='started';update()
  }catch{scene.dataset.bedroomMusicTransport='unavailable'}
 }
 async function prepareAttic(){
  if(disposed||!context||atticSource)return
  try{
   const ctx=context
   atticBuffer??=(async()=>{const response=await fetch('./audio/secret-attic-lamp-on.wav');if(!response.ok)throw Error('attic audio');return ctx.decodeAudioData(await response.arrayBuffer())})().catch(error=>{atticBuffer=undefined;throw error})
   const decoded=await atticBuffer;if(disposed||atticSource||!context)return
   atticSource=context.createBufferSource();atticGain=context.createGain();atticGain.gain.value=0;atticSource.buffer=decoded;atticSource.loop=true;atticSource.connect(atticGain).connect(context.destination)
   // Align the supplied room loop with the existing uninterrupted room transport.
   atticSource.start(0,Math.max(0,context.currentTime-transportStart)%decoded.duration);scene.dataset.atticMusicTransport='started';update()
  }catch{scene.dataset.atticMusicTransport='unavailable'}
 }
 async function prepareBackyard(){
  if(disposed||!context||backyardSource)return
  try{
   const ctx=context
   backyardBuffer??=(async()=>{const response=await fetch('./audio/backyard-v3-cupcake-sneak.wav');if(!response.ok)throw Error('backyard audio');return ctx.decodeAudioData(await response.arrayBuffer())})().catch(error=>{backyardBuffer=undefined;throw error})
   const decoded=await backyardBuffer;if(disposed||backyardSource||!context)return
   backyardSource=context.createBufferSource();backyardGain=context.createGain();backyardGain.gain.value=0;backyardSource.buffer=decoded;backyardSource.loop=true;backyardSource.connect(backyardGain).connect(context.destination)
   // Align the supplied room loop with the existing uninterrupted room transport.
   backyardSource.start(0,Math.max(0,context.currentTime-transportStart)%decoded.duration);scene.dataset.backyardMusicTransport='started';update()
  }catch{scene.dataset.backyardMusicTransport='unavailable'}
 }
 function update(){
  const audible=!game&&!effectAudio.muted&&!document.hidden&&(room==='living-room'||room==='my-room'||room==='attic'||room==='backyard')
  const level=audible&&room==='living-room'?.12*(dialogue?.25:1):0
  const bedroomLevel=audible&&room==='my-room'?.08*(dialogue?.25:1):0
  const atticLevel=audible&&room==='attic'?.04*(dialogue?.25:1):0
  const backyardLevel=audible&&room==='backyard'?.04*(dialogue?.25:1):0
  scene.dataset.roomMusic=audible?room:'silent';scene.dataset.roomMusicLevel=String(room==='my-room'?bedroomLevel:room==='attic'?atticLevel:room==='backyard'?backyardLevel:level)
  if(context&&gain&&filter){const at=context.currentTime;gain.gain.cancelScheduledValues(at);gain.gain.setValueAtTime(gain.gain.value,at);gain.gain.linearRampToValueAtTime(level,at+(effectAudio.muted?.06:1));filter.frequency.cancelScheduledValues(at);filter.frequency.setValueAtTime(filter.frequency.value,at);filter.frequency.linearRampToValueAtTime(room==='my-room'?600:4200,at+1)}
  if(context&&bedroomGain){const at=context.currentTime;bedroomGain.gain.cancelScheduledValues(at);bedroomGain.gain.setValueAtTime(bedroomGain.gain.value,at);bedroomGain.gain.linearRampToValueAtTime(bedroomLevel,at+(effectAudio.muted?.06:1))}
  if(context&&atticGain){const at=context.currentTime;atticGain.gain.cancelScheduledValues(at);atticGain.gain.setValueAtTime(atticGain.gain.value,at);atticGain.gain.linearRampToValueAtTime(atticLevel,at+(effectAudio.muted?.06:1))}
  if(context&&backyardGain){const at=context.currentTime;backyardGain.gain.cancelScheduledValues(at);backyardGain.gain.setValueAtTime(backyardGain.gain.value,at);backyardGain.gain.linearRampToValueAtTime(backyardLevel,at+(effectAudio.muted?.06:1))}
  scheduleBeads()
 }
 async function unlock(){
  if(disposed||effectAudio.muted||(source&&bedroomSource&&atticSource&&backyardSource&&context?.state==='running'))return
  try{
   context??=new AudioContext();await context.resume();if(disposed)return
   if(!source){buffer??=renderRoomMusic();const rendered=await buffer;if(disposed||source)return
    source=context.createBufferSource();filter=context.createBiquadFilter();gain=context.createGain();filter.type='lowpass';filter.Q.value=.4;gain.gain.value=0;source.buffer=rendered;source.loop=true;source.connect(filter).connect(gain).connect(context.destination);transportStart=context.currentTime;source.start(transportStart);scene.dataset.roomMusicTransport='started'
   }
   void prepareBedroom();void prepareAttic();void prepareBackyard()
   update()
  }catch{scene.dataset.roomMusic='unavailable'}
 }
 document.addEventListener('pointerdown',unlock,{signal,capture:true});document.addEventListener('keydown',unlock,{signal,capture:true})
 effectAudio.subscribe(update,signal)
 document.addEventListener('visibilitychange',()=>{update();if(document.hidden)void context?.suspend();else if(context)void context.resume().then(update).catch(()=>{})},{signal})
 function dispose(){disposed=true;stopBeads();try{backyardSource?.stop()}catch{}backyardSource?.disconnect();backyardGain?.disconnect();backyardSource=undefined;backyardBuffer=undefined;try{atticSource?.stop()}catch{}atticSource?.disconnect();atticGain?.disconnect();atticSource=undefined;atticBuffer=undefined;try{bedroomSource?.stop()}catch{}bedroomSource?.disconnect();bedroomGain?.disconnect();bedroomSource=undefined;bedroomBuffer=undefined;try{source?.stop()}catch{}source?.disconnect();filter?.disconnect();gain?.disconnect();void context?.close().catch(()=>{});source=undefined;beadNoise=undefined}
 window.addEventListener('pagehide',dispose,{signal});signal.addEventListener('abort',dispose,{once:true})
 return{unlock,setRoom(id:string){room=id;update()},setGame(active:boolean){game=active;update()},setDialogue(active:boolean){dialogue=active;update()}}
}
