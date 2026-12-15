import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const source=stripTypeScriptTypes(fs.readFileSync(new URL('../src/features/hunt/cream-mask.ts',import.meta.url),'utf8'))
const {CreamCoverage}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const alpha=new Uint8Array(100*100)
for(let y=20;y<80;y++)for(let x=20;x<80;x++)alpha[y*100+x]=x<50?255:100
const c=new CreamCoverage(100,100,alpha)
assert.equal(c.erase(0,0,0,99,5),0,'transparent margin is not progress')
const first=c.erase(30,10,30,90,9);assert(first>0&&first<.5)
assert.equal(c.erase(30,10,30,90,9),first,'repeat path does not double count')
for(let x=20;x<85;x+=7)c.erase(x,15,x,85,8)
assert(c.fraction>=.95,'connected paths clear original alpha area')
assert.equal(c.fraction,1)
assert.equal(new CreamCoverage(1,1,new Uint8Array(1)).fraction,1)
console.log('PASS cream: alpha-weighted original area, transparent margins, repeated strokes, continuous paths, 95% completion')
