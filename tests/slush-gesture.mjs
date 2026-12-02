import {readFile} from 'node:fs/promises'
import {stripTypeScriptTypes} from 'node:module'
import assert from 'node:assert/strict'
const code=stripTypeScriptTypes(await readFile(new URL('../src/features/slush/gesture.ts',import.meta.url),'utf8'))
const {DrinkingMotion,isFist}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const fist=()=>{
  const p=Array.from({length:21},()=>({x:0,y:0,z:0}));p[0]={x:0,y:1,z:0}
  for(const m of [5,9,13,17]){const x=(m-9)*.05;p[m]={x,y:0,z:0};p[m+1]={x,y:-.4,z:0};p[m+2]={x,y:-.15,z:.2};p[m+3]={x,y:.2,z:.15}}
  p[1]={x:-.4,y:.7,z:0};p[2]={x:-.6,y:.5,z:0};p[3]={x:-.5,y:.3,z:0};p[4]={x:-.3,y:.3,z:0};return p
}
const open=fist().map(p=>({...p}));for(const m of [5,9,13,17])for(let j=1;j<=3;j++)open[m+j]={x:open[m].x,y:-j*.45,z:0}
assert.equal(isFist(fist()),true);assert.equal(isFist(open),false)
function simulate(kind,scale=1){
  const tracker=new DrinkingMotion();let count=0
  for(let t=0;t<9000;t+=40){
    const f=fist(),phase=Math.max(0,t-500)/1000*Math.PI*2,vertical=kind==='shake'?Math.sin(phase)*.13*scale:kind==='jitter'?Math.sin(phase*9)*.004:0,horizontal=kind==='side'?Math.sin(phase)*.2:0
    const p=f.map(v=>({x:.5+v.x*.12*scale+horizontal,y:.5+v.y*.15*scale+vertical,z:v.z*.1*scale}))
    const world=kind==='open'?open:f
    const result=tracker.update({points:p,world,side:'Right',timestamp:t,width:1280,height:720});if(result.drink)count++
  }
  return count
}
for(const kind of ['still','jitter','side','open'])assert.equal(simulate(kind),0,kind)
for(const scale of [.5,1,1.6]){const n=simulate('shake',scale);assert.ok(n>=6&&n<=8,JSON.stringify({scale,n}))}
const tracker=new DrinkingMotion();assert.deepEqual(tracker.update({points:[],world:[],timestamp:1,width:1280,height:720,side:''}),{drink:false,fist:false})
console.log('PASS fist vs open; no count while still/jittering/horizontal; one count per full vertical cycle across hand sizes; lost hand resets.')
