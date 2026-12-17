import fs from 'node:fs/promises';import path from 'node:path';import {spawn}from'node:child_process';import assert from'node:assert/strict';
const root=new URL('../',import.meta.url).pathname.replace(/\/$/,''),dir=await fs.mkdtemp('/tmp/logo-qa-'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--no-first-run','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});let ws;
try{
 let port;for(let i=0;i<80;i++){try{port=(await fs.readFile(dir+'/DevToolsActivePort','utf8')).split('\n')[0];break}catch{}await sleep(100)}
 const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(pages[0].webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));let next=0;const pending=new Map(),errors=[];
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 ws.addEventListener('message',async event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);else if(m.method==='Fetch.requestPaused'){const q=m.params;try{const p=path.join(root,'dist',decodeURIComponent(new URL(q.request.url).pathname)),data=await fs.readFile(p);await cdp('Fetch.fulfillRequest',{requestId:q.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.wasm':'application/wasm'})[path.extname(p)]||'application/octet-stream'}],body:data.toString('base64')})}catch{await cdp('Fetch.fulfillRequest',{requestId:q.requestId,responseCode:404,body:''})}}});
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 const wait=async expression=>{for(let i=0;i<160;i++){if(await run(expression))return;await sleep(70)}throw Error('timeout '+expression)};
 await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Fetch.enable',{patterns:[{urlPattern:'https://test.local/*'}]});await cdp('Emulation.setDeviceMetricsOverride',{width:3444,height:1772,deviceScaleFactor:1,mobile:false});await cdp('Page.navigate',{url:'https://test.local/index.html'});




 await wait("!!document.querySelector('.intro-continue')");
 await run(`window.cameraCalls=0;window.cameraStops=0;window.mockHands=[];window.photoWorkers=[];
 Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{cameraCalls++;if(window.denyCamera)throw new DOMException('denied','NotAllowedError');const c=document.createElement('canvas');c.width=1280;c.height=720;const x=c.getContext('2d');x.fillStyle='#ff0000';x.fillRect(0,0,640,720);x.fillStyle='#0000ff';x.fillRect(640,0,640,720);const s=c.captureStream(30);let f=0;const paint=setInterval(()=>{x.fillStyle=(f++%2)?'#0000fe':'#0000ff';x.fillRect(1279,719,1,1)},35);const t=s.getTracks()[0],stop=t.stop.bind(t);t.stop=()=>{clearInterval(paint);cameraStops++;stop()};return s}}});
 window.Worker=class {constructor(){this.dead=false;photoWorkers.push(this)}postMessage(data){if(this.dead)return;if(data.type==='init')setTimeout(()=>!this.dead&&this.onmessage?.({data:{type:'ready'}}),0);if(data.type==='frame'){data.frame.close();setTimeout(()=>!this.dead&&this.onmessage?.({data:{type:'result',hands:mockHands}}),2)}}terminate(){this.dead=true}};
 document.querySelector('.intro-continue').click()`);
 await wait("!document.querySelector('.menu-button[data-action=archive]').disabled");await run("document.querySelector('[data-action=archive]').click()");
 await wait("!document.querySelector('.archive-shutter').disabled");
 assert.equal(await run('cameraCalls'),1);
 // The live and captured crop must be the same mirror image.
 assert(await run("(()=>{const p=document.querySelector('.archive-view').getContext('2d').getImageData(500,250,1,1).data;return p[0]<5&&p[2]>250})()"));
 await run("document.querySelector('.archive-next').click()");assert.equal(await run("document.querySelector('.archive-stage').dataset.frame"),'1');await run("document.querySelector('.archive-prev').click()");assert.equal(await run("document.querySelector('.archive-stage').dataset.frame"),'0');assert.equal(await run('cameraCalls'),1);
 // Place an actual mocked index tip at a DOM control using the inverse video cover map.
 await run(`window.pointHand=(selector,side='Right')=>{const s=document.querySelector('.archive-stage').getBoundingClientRect(),r=document.querySelector(selector).getBoundingClientRect(),px=(r.x+r.width/2-s.x)/s.width*2880,py=(r.y+r.height/2-s.y)/s.height*1800;
 const cropH=1288/(2348/1280),cy=(720-cropH)/2;const points=Array.from({length:21},()=>({x:.5,y:.65}));points[5]={x:.46,y:.57};points[17]={x:.54,y:.57};points[9]={x:.5,y:.54};points[8]={x:1-(px-297)/2348,y:(cy+(py-232)/1288*cropH)/720};mockHands=[{side,score:.99,points}]};pointHand('.archive-menu-toggle')`);
 await wait("!document.querySelector('.archive-bubbles').hidden");await sleep(600);await run("pointHand('.archive-bubble[data-weapon=hammer]')");await wait("document.querySelector('.archive-stage').dataset.equipped==='hammer'");assert(await run("document.querySelector('.archive-bubbles').hidden"));
 await run("mockHands=[];document.querySelector('[data-hand=Left]').click();document.querySelector('.archive-menu-toggle').click();document.querySelector('.archive-bubble[data-weapon=shotgun]').click()");assert.equal(await run("document.querySelector('.archive-stage').dataset.equipped"),'shotgun');

 await run(`window.makePalm=(side,x,spread)=>{const p=Array.from({length:21},()=>({x,y:.6}));p[0]={x,y:.68};p[5]={x:x-spread,y:.57};p[17]={x:x+spread,y:.57};p[9]={x,y:.52};p[8]={x,y:.48};return {side,score:.99,points:p}};
 window.colorPixels=()=>{const c=document.querySelector('.archive-view'),d=c.getContext('2d').getImageData(160,180,1150,460).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i+1]>90&&d[i+1]>d[i]*.65&&d[i+1]>d[i+2]*.65)n++;return n};mockHands=[makePalm('Left',.7,.018),makePalm('Right',.3,.018)]`);
 await sleep(900);const small=await run('colorPixels()');await run("mockHands=[makePalm('Right',.3,.04),makePalm('Left',.7,.04)]");await sleep(900);const large=await run('colorPixels()');assert(large>small*1.3,`palm-relative size ${small} -> ${large}`);
 await run(`{
  const {drawImage,clearRect}=CanvasRenderingContext2D.prototype;
  CanvasRenderingContext2D.prototype.clearRect=function(...args){
   if(this.canvas.classList.contains('archive-view'))window.liveWeapons=[];
   return clearRect.apply(this,args);
  };
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
   if(image instanceof HTMLImageElement&&/\\/weapons\\/[^/]+\\.png$/.test(image.src)){
    if(this.canvas.classList.contains('archive-view'))liveWeapons.push(image.src);
    else if(this.canvas.width===2880&&this.canvas.height===1800)(window.capturedWeapons??=[]).push(image.src);
   }
   return drawImage.call(this,image,...args);
  };
  mockHands=[makePalm('Left',.2,.028),makePalm('Right',.34,.028),makePalm('Left',.66,.028),makePalm('Right',.8,.028)];
 }`);
 await wait("window.liveWeapons?.length===4");await run("mockHands.reverse()");
 await sleep(700);assert.equal(await run("liveWeapons.length"),4);
 await cdp('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFile('/tmp/archive-live.png',Buffer.from(r.data,'base64')));
 await run("window.captureStarted=performance.now();document.querySelector('.archive-shutter').click();document.querySelector('.archive-shutter').click();document.querySelector('.archive-next').click()");assert.equal(await run("document.querySelector('.archive-stage').dataset.frame"),'0');assert.equal(await run("document.querySelector('.archive-countdown').textContent"),'3');await sleep(2200);assert(await run("document.querySelector('.archive-preview').hidden"));
 await wait("!document.querySelector('.archive-preview').hidden");const elapsed=await run('performance.now()-captureStarted');assert(elapsed>=3000&&elapsed<3900,String(elapsed));assert.equal(await run("document.querySelector('.archive-stage').dataset.captures"),'1');
 assert.equal(await run("capturedWeapons.length"),4);
 assert.equal(await run("new Set(capturedWeapons).size"),2);
 const captured=await run(`(async()=>{const im=document.querySelector('.archive-photo');await im.decode();const c=document.createElement('canvas');c.width=2880;c.height=1800;const x=c.getContext('2d');x.drawImage(im,0,0);return [im.naturalWidth,im.naturalHeight,...x.getImageData(1000,500,1,1).data]})()`);assert.deepEqual(captured.slice(0,2),[2880,1800]);assert(captured[2]<5&&captured[4]>250);
 // Shutter is absent from the output: its center equals the original blank frame.
 assert(await run(`(async()=>{const im=new Image();im.src='/archive/room-frame.png';await im.decode();const a=document.createElement('canvas'),b=document.createElement('canvas');a.width=b.width=2880;a.height=b.height=1800;const x=a.getContext('2d'),y=b.getContext('2d');x.drawImage(im,0,0);y.drawImage(document.querySelector('.archive-photo'),0,0);return Array.from(x.getImageData(1440,1660,1,1).data).join()===Array.from(y.getImageData(1440,1660,1,1).data).join()})()`));
 await run("document.querySelector('.archive-retake').click()");assert.equal(await run('cameraCalls'),1);assert(await run("document.querySelector('.archive-preview').hidden"));
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await sleep(100);assert(await run("(()=>{const s=document.querySelector('.archive-stage').getBoundingClientRect();return s.left>=0&&s.right<=innerWidth&&s.bottom<=innerHeight})()"));
 await run("document.querySelector('.archive-back').click()");assert.equal(await run('cameraStops'),1);assert(await run('photoWorkers.every(w=>w.dead)'));
 await run("window.denyCamera=true;document.querySelector('[data-action=archive]').click()");await wait("document.querySelector('.archive-message p').textContent.includes('거부')");assert(await run("document.querySelector('.archive-shutter').disabled"));await run("document.querySelector('.archive-back').click()");
 assert.equal(errors.length,0,JSON.stringify(errors));console.log('PASS Archive menu, mirrored live/capture pixels, two frame cycle without camera restart, index dwell open/equip, independent mouse hand selection, exact 3s/one capture/frame lock, 2880×1800 composition without shutter, preview/retake, mobile bounds, denied camera and stream/worker cleanup. Camera/hand inference mocked.');
}finally{ws?.close();chrome.kill()}
