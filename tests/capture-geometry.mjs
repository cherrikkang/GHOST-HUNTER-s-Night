import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'

const code=stripTypeScriptTypes(await readFile(new URL('../src/features/hunt/capture-geometry.ts',import.meta.url),'utf8'))
const {opaqueAt,mirroredPoint,ghostBounds,overlaps}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const alpha=new Uint8Array(100)
alpha[4*10+3]=255;alpha[5*10+3]=79
for(const flip of [-1,1])for(const rotation of [0,.14,-.14,1.2]){
  const ghost={x:200,y:180,width:100,height:80,rotation,flip}
  const toWorld=(u,v)=>{
    const x=(u-.5)*ghost.width*flip,y=(v-.5)*ghost.height
    return {x:ghost.x+Math.cos(rotation)*x-Math.sin(rotation)*y,y:ghost.y+Math.sin(rotation)*x+Math.cos(rotation)*y}
  }
  assert.equal(opaqueAt(toWorld(.35,.45),ghost,alpha,10,10),true)
  assert.equal(opaqueAt(toWorld(.35,.55),ghost,alpha,10,10),false)
  assert.equal(opaqueAt(toWorld(.85,.45),ghost,alpha,10,10),false)
  assert.equal(opaqueAt(toWorld(-.1,.5),ghost,alpha,10,10),false)
  const b=ghostBounds(ghost)
  assert.ok(b.left<ghost.x&&b.right>ghost.x&&b.top<ghost.y&&b.bottom>ghost.y)
  assert.equal(overlaps(b,b),true)
  assert.equal(overlaps(b,{left:900,top:900,right:950,bottom:950}),false)
}
for(const [w,h] of [[1440,900],[390,844],[844,390]]){
  const center=mirroredPoint({x:.5,y:.5},w,h,1280,720)
  assert.equal(center.x,w/2);assert.equal(center.y,h/2)
  const left=mirroredPoint({x:.6,y:.5},w,h,1280,720)
  const right=mirroredPoint({x:.4,y:.5},w,h,1280,720)
  assert.ok(right.x>left.x)
}
console.log('PASS: alpha body vs transparent margin; inverse rotation/mirror; ghost bounds; mirrored cover coordinates.')
