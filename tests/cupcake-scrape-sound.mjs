import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const contexts=[],sources=[]
class Param{value=0;setValueAtTime(v){this.value=v}linearRampToValueAtTime(v){this.value=v}exponentialRampToValueAtTime(v){this.value=v}cancelScheduledValues(){}}
class Node{frequency=new Param;gain=new Param;Q=new Param;playbackRate=new Param;connect(n){return n}disconnect(){this.disconnected=true}}
class Context{state='running';currentTime=0;sampleRate=48000;destination=new Node;constructor(){contexts.push(this)}createGain(){return new Node}createBiquadFilter(){return new Node}createBuffer(ch,length){return{getChannelData:()=>new Float32Array(length)}}source(){const n=new Node;n.stops=[];n.start=t=>n.started=t;n.stop=t=>n.stops.push(t);sources.push(n);return n}createBufferSource(){return this.source()}createOscillator(){return this.source()}decodeAudioData(){return Promise.resolve({duration:10.86})}resume(){return Promise.resolve()}close(){this.state='closed';return Promise.resolve()}}
globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});globalThis.AudioContext=Context;globalThis.document=new EventTarget;document.hidden=false;globalThis.window=new EventTarget;window.setTimeout=setTimeout
const read=p=>stripTypeScriptTypes(fs.readFileSync(new URL(p,import.meta.url),'utf8'))
const source=read('../src/core/effect-audio.ts')+'\n'+read('../src/features/hunt/cupcake-scrape-sound.ts').replace(/^import .*\n/,'')
const {createCupcakeScrapeSound,effectAudio}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const events=new AbortController,sound=createCupcakeScrapeSound(events.signal)
sound.stroke();assert.equal(contexts.length,0);sound.unlock();sound.unlock();assert.equal(contexts.length,1)
await new Promise(r=>setTimeout(r,0));sound.stroke();assert.equal(sources.length,1);assert(sources[0].loop);for(let i=0;i<50;i++)sound.stroke();assert.equal(sources.length,1,'continuous strokes share one player')
await new Promise(r=>setTimeout(r,115));assert.equal(sources[0].stops.at(-1),.025,'idle fades within 110ms')
contexts[0].currentTime=.2;sound.stroke();assert.equal(sources.length,2);effectAudio.toggle();assert.equal(sources[1].stops.at(-1),.225);const count=sources.length;contexts[0].currentTime=.5;sound.stroke();assert.equal(sources.length,count,'mute prevents strokes');effectAudio.toggle()
sound.suspend();assert.equal(contexts[0].state,'closed');sound.unlock();assert.equal(contexts.length,2);sound.stroke();events.abort();assert.equal(contexts[1].state,'closed');sound.unlock();assert.equal(contexts.length,2)
console.log('PASS supplied MP3 load, gesture unlock, single voice/no queue, idle fade, mute, teardown and reentry')
