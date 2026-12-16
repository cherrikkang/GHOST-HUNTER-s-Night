import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const contexts=[],oscillators=[]
class Param{value=0;events=[];setValueAtTime(v,t){this.value=v;this.events.push([v,t])}linearRampToValueAtTime(v,t){this.value=v;this.events.push([v,t])}exponentialRampToValueAtTime(v,t){this.value=v;this.events.push([v,t])}cancelScheduledValues(){}}
class Node{frequency=new Param;gain=new Param;Q=new Param;threshold=new Param;knee=new Param;ratio=new Param;attack=new Param;release=new Param;connect(n){return n}disconnect(){this.disconnected=true}}
class Context{state='running';currentTime=0;destination=new Node;nodes=[];constructor(){contexts.push(this)}node(){const n=new Node;this.nodes.push(n);return n}createPeriodicWave(){return{}}createGain(){return this.node()}createBiquadFilter(){return this.node()}createDynamicsCompressor(){return this.node()}createOscillator(){const n=this.node();oscillators.push(n);n.setPeriodicWave=()=>n.main=true;n.start=t=>n.started=t;n.stops=[];n.stop=t=>n.stops.push(t);return n}resume(){return Promise.resolve()}close(){this.state='closed';return Promise.resolve()}}
globalThis.AudioContext=Context;globalThis.document=new EventTarget;document.hidden=false;globalThis.window=new EventTarget
const read=p=>stripTypeScriptTypes(fs.readFileSync(new URL(p,import.meta.url),'utf8'))
const source=read('../src/core/effect-audio.ts')+'\n'+read('../src/features/hunt/cupcake-panic-sound.ts').replace(/^import .*\n/,'')
const {createCupcakePanicSound,effectAudio}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
let dialogueStops=0;const events=new AbortController;effectAudio.onDialogueStop(()=>dialogueStops++,events.signal)
const sound=createCupcakePanicSound(events.signal);assert.equal(contexts.length,0);sound.unlock();sound.unlock();assert.equal(contexts.length,1)
sound.play();sound.play();assert.equal(oscillators.length,2,'one voice and one vibrato only');assert.equal(dialogueStops,1)
const main=oscillators.find(n=>n.main);assert(main.frequency.events.some(([v])=>v===920));assert(main.frequency.events.some(([v])=>v===180));assert.equal(main.stops[0],2.84)
contexts[0].currentTime=1.8;sound.flee();assert(Math.abs(main.stops.at(-1)-3.7)<.0001,'wail follows turn and full retreat');const stops=main.stops.length;sound.flee();assert.equal(main.stops.length,stops,'flee cannot stack');assert(main.frequency.events.some(([v])=>v===310));contexts[0].currentTime=0;effectAudio.toggle();assert.equal(main.stops.at(-1),.016,'mute interrupts');main.onended();assert.equal(contexts[0].state,'closed');assert(contexts[0].nodes.every(n=>n.disconnected));effectAudio.toggle();events.abort();sound.unlock();assert.equal(contexts.length,1)
const mutedEvents=new AbortController;const muted=createCupcakePanicSound(mutedEvents.signal);effectAudio.toggle();muted.unlock();muted.play();effectAudio.toggle();muted.unlock();muted.play();assert.equal(contexts.length,1,'muted completion never plays later');mutedEvents.abort()
const exitEvents=new AbortController,exit=createCupcakePanicSound(exitEvents.signal);exit.unlock();exit.play();exitEvents.abort();const exitMain=oscillators.filter(n=>n.main).at(-1);assert.equal(exitMain.stops.at(-1),.016);exitMain.onended();assert.equal(contexts.at(-1).state,'closed')
console.log('PASS single scream/wail, pitch envelope, dialogue interruption, flee fade, mute, no late replay, node/context cleanup on exit')
