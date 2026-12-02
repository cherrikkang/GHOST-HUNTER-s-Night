import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {stripTypeScriptTypes} from 'node:module'
const code=stripTypeScriptTypes(await readFile(new URL('../src/features/slush/drag.ts',import.meta.url),'utf8'))
const {DragShake}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const shake=new DragShake()
assert.equal(shake.move(0,100,300),false)
shake.begin(0,0,0,30)
for(let t=0;t<1000;t+=50)assert.equal(shake.move(Math.sin(t)*3,Math.sin(t)*3,t),false)
shake.end();shake.begin(0,0,1000,30)
for(let t=1050;t<2000;t+=50)assert.equal(shake.move(Math.sin(t/100)*80,0,t),false)
shake.end();shake.begin(0,0,2000,30)
assert.equal(shake.move(0,-40,2200),false)
assert.equal(shake.move(0,-20,2300),false)
assert.equal(shake.move(0,0,2400),true)
assert.equal(shake.move(0,0,2600),false)
shake.move(0,-40,2800);shake.end()
assert.equal(shake.move(0,0,3000),false)
shake.begin(0,0,3100,30);assert.equal(shake.move(0,0,3400),false)
let total=0
for(let n=0;n<10;n++){const t=4000+n*500;shake.begin(0,0,t,30);shake.move(0,45,t+150);shake.move(0,20,t+300);if(shake.move(0,0,t+450))total++;shake.end()}
assert.equal(total,10)
console.log('PASS held vertical round trips; hover/still/jitter/horizontal rejection; release clears incomplete cycle; ten separate cycles.')
