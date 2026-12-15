import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const contexts=[],notes=[]
class Param{value=0;setValueAtTime(v){this.value=v}linearRampToValueAtTime(v){this.value=v}exponentialRampToValueAtTime(v){this.value=v}cancelScheduledValues(){}}
class Node{frequency=new Param;gain=new Param;Q=new Param;connect(node){return node}disconnect(){this.disconnected=true}}
class Context{state='running';currentTime=0;destination=new Node;constructor(){contexts.push(this)}createPeriodicWave(){return{}}createGain(){return new Node}createBiquadFilter(){return new Node}createOscillator(){const node=new Node;node.setPeriodicWave=()=>{};node.start=()=>{node.started=true;notes.push(node)};node.stop=()=>{node.stopped=true};return node}resume(){return Promise.resolve()}close(){this.state='closed';return Promise.resolve()}}
globalThis.AudioContext=Context;globalThis.document=new EventTarget;document.hidden=false;globalThis.window=new EventTarget
const read=p=>stripTypeScriptTypes(fs.readFileSync(new URL(p,import.meta.url),'utf8'))
const source=read('../src/core/effect-audio.ts')+'\n'+read('../src/features/hunt/twins-voice.ts').replace(/^import .*\n/,'')
const {createTwinsVoice,effectAudio}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const events=new AbortController,voice=createTwinsVoice(events.signal)
voice.character('a',0);voice.character('b',0);assert.equal(contexts.length,0,'no context before user input')
voice.unlock();assert.equal(contexts.length,1);voice.unlock();assert.equal(contexts.length,1)
const random=Math.random;Math.random=()=>.5
try{
 voice.stop();for(const c of 'abcdef')voice.character(c,0);assert.equal(notes.length,2,'one syllable per 3 letters')
 const high=notes.at(-1).frequency.value
 voice.character(' ',0);assert(notes.every(n=>n.stopped),'whitespace stops current syllable')
 const count=notes.length;for(const c of '.,!?— ')voice.character(c,0);assert.equal(notes.length,count,'punctuation is silent')
 for(const c of 'abc')voice.character(c,1);assert(notes.at(-1).frequency.value<high,'second twin lower')
 voice.stop();const skipped=notes.length;assert(notes.every(n=>n.stopped));assert.equal(notes.length,skipped,'skip schedules no backlog')
 effectAudio.toggle();for(const c of 'abcdef')voice.character(c,0);assert.equal(notes.length,skipped,'shared mute respected');effectAudio.toggle()
 for(const c of 'abc')voice.character(c,0);assert(notes.length>skipped)
 document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));assert(notes.every(n=>n.stopped));const hidden=notes.length;for(const c of 'abcdef')voice.character(c,0);assert.equal(notes.length,hidden)
 events.abort();assert.equal(contexts[0].state,'closed');voice.unlock();assert.equal(contexts.length,1)
 console.log('PASS toy voice: gesture unlock, single context, 2–3-letter cadence, whitespace/punctuation silence, lower second voice, skip/no backlog, shared mute, hidden/abort cleanup')
}finally{Math.random=random}
