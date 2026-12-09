import fs from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
const source = stripTypeScriptTypes((await fs.readFile(new URL('../src/features/slush/gestures.ts', import.meta.url),'utf8')).replace(/export /g,''),{mode:'strip'});
const MouthCycle=new Function(source+';return MouthCycle')();
function harness(step=33){
 const mouth=new MouthCycle();let now=100,hits=0;
 const feed=(raw,ms)=>{const end=now+ms;while(now<end){now+=step;if(mouth.update(raw,now))hits++}};
 const calibrate=()=>{feed(.02,2000);assert.equal(mouth.phase,'open');feed(.38,2000);assert.equal(mouth.phase,'ready');feed(.02,200)};
 return{mouth,feed,calibrate,get hits(){return hits},get now(){return now}};
}
const latencies=[];
for(const step of [16,33,50,85]){
 const h=harness(step);h.calibrate();
 h.feed(.39,1200);assert.equal(h.hits,0,'held open does not drink');
 const start=h.now;while(!h.hits&&h.now-start<500)h.feed(.02,step);
 const latency=h.now-start;latencies.push({frameMs:step,closeToSipMs:latency});
 assert.ok(latency<=60+step*2+30,`closure latency ${latency} at ${step}ms frames`);
 h.feed(.02,1500);assert.equal(h.hits,1,'held closed cannot duplicate');
 for(let i=0;i<4;i++){h.feed(.39,260);h.feed(.02,230)}
 assert.equal(h.hits,5,'five fast cycles; no 950ms cooldown');
}
const h=harness(20);h.calibrate();
for(let i=0;i<8;i++){h.feed(.12,140);h.feed(.02,180)}assert.equal(h.hits,0,'small speech-like values');
for(let i=0;i<4;i++){h.feed(.39,20);h.feed(.02,200)}assert.equal(h.hits,0,'one-frame opening jitter');
h.feed(.39,300);h.mouth.lost();h.feed(.39,500);h.feed(.02,200);assert.equal(h.hits,0,'face loss disarms open cycle');
h.feed(.39,220);h.feed(.02,180);assert.equal(h.hits,1);
h.feed(.39,250);h.feed(.18,200);assert.equal(h.hits,1,'hysteresis band is not closed');h.feed(.02,180);assert.equal(h.hits,2);
h.feed(.39,300);h.mouth.update(.39,h.now+500);h.feed(.02,200);assert.equal(h.hits,2,'stale input gap disarms');
h.mouth.resetCycle();h.feed(.39,300);h.feed(.02,200);assert.equal(h.hits,2,'Retry needs closed state first');
h.mouth.recalibrate();assert.equal(h.mouth.phase,'closed');
console.log('PASS mouth-only: calibration, fast five cycles, held opening/closing, jitter, hysteresis, face loss, stale gap, Retry');
console.table(latencies);
