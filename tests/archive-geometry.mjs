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
assert(Math.abs(angleLerp(Math.PI-.01,-Math.PI+.01,.5)-Math.PI)<.001);
console.log('PASS mirrored cover mapping including portrait camera, dwell thresholds/latching, crossing identities, absent hand isolation and angle wrap');
