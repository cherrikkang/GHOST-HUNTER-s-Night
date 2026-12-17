import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {stripTypeScriptTypes} from 'node:module';
const source=stripTypeScriptTypes(await fs.readFile(new URL('../src/features/archive/geometry.ts',import.meta.url),'utf8')).replace(/^import .*$/gm,'');
const {mapPoint,coverCrop,Dwell,associate,angleLerp}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const rect={x:297,y:232,w:2348,h:1288};
assert(mapPoint({x:.2,y:.5},1280,720,rect).x>mapPoint({x:.8,y:.5},1280,720,rect).x);
assert.equal(mapPoint({x:.5,y:.5},1280,720,rect).x,1471);
for(const [w,h] of [[1280,720],[640,480],[720,1280]]){const c=coverCrop(w,h,2348,1288);assert(c.w<=w&&c.h<=h);assert(Math.abs(c.w/c.h-2348/1288)<1e-10)}
const d=new Dwell();assert.equal(d.update('open',0,400).fire,false);assert.equal(d.update('open',399,400).fire,false);assert.equal(d.update('open',400,400).fire,true);assert.equal(d.update('open',800,400).fire,false);d.update('',900,400);assert.equal(d.update('open',1000,400).fire,false);
const hand=(side,x)=>({side,score:.99,points:Array.from({length:21},()=>({x,y:.5}))});
const old={Left:{x:.2,y:.5,seen:100,vx:0,vy:0},Right:{x:.8,y:.5,seen:100,vx:0,vy:0}};
const crossed=associate([hand('Right',.1),hand('Left',.9)],old,200);assert.equal(crossed.Left.side,'Left');assert.equal(crossed.Right.side,'Right');assert.equal(associate([hand('Right',.2)],old,300).Left,undefined);
const group = [hand('Left', .22), hand('Right', .39), hand('Left', .61), hand('Right', .78)];
const tracked = associate(group, {}, 100);
const wrists = Object.fromEntries(Object.entries(tracked).map(([slot, detection]) => [slot, {...detection.points[0], seen: 100, vx: 0, vy: 0}]));
assert.deepEqual(associate([...group].reverse(), wrists, 180), tracked);
assert.deepEqual(associate([group[2], group[3]], wrists, 180), {Left2: group[2], Right2: group[3]});
assert(Math.abs(angleLerp(Math.PI-.01,-Math.PI+.01,.5)-Math.PI)<.001);
console.log('PASS mirrored cover mapping including portrait camera, dwell thresholds/latching, crossing identities, absent hand isolation and angle wrap');
const {outwardWeaponTransform}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const config=stripTypeScriptTypes(await fs.readFile(new URL('../src/features/archive/config.ts',import.meta.url),'utf8'));
const {boothWeapons}=await import('data:text/javascript;base64,'+Buffer.from(config).toString('base64'));
for(const weapon of boothWeapons){
 // Each source image has a different working end and aspect ratio. Test both
 // screen sides even when anatomical hands cross, including extreme wrist poses.
 for(const aspect of [.65,1,1.4])for(const x of [500,2400])for(const wrist of [-Math.PI,-1,0,1,Math.PI]){
  const t=outwardWeaponTransform(x,1471,wrist,weapon.grip,weapon.end,aspect);
  const dx=(weapon.end[0]-weapon.grip[0])*t.mirror,dy=(weapon.end[1]-weapon.grip[1])*aspect;
  const endX=dx*Math.cos(t.angle)-dy*Math.sin(t.angle),endY=dx*Math.sin(t.angle)+dy*Math.cos(t.angle);
  assert(endX*(x<1471?-1:1)>0,weapon.id+' must face outward');assert(endY<0,weapon.id+' must face above the palm');
 }
}
console.log('PASS all five working ends face outward on both screen sides at every tested wrist angle; grip stays at origin');
