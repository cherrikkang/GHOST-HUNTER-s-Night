import fs from 'node:fs/promises';import path from 'node:path';import {spawn}from'node:child_process';import assert from'node:assert/strict';
const root=new URL('../',import.meta.url).pathname.replace(/\/$/,''),dir=await fs.mkdtemp('/tmp/logo-qa-'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--no-first-run','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});let ws;
try{
 let port;for(let i=0;i<80;i++){try{port=(await fs.readFile(dir+'/DevToolsActivePort','utf8')).split('\n')[0];break}catch{}await sleep(100)}
 const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(pages[0].webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));let next=0;const pending=new Map(),errors=[];
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 ws.addEventListener('message',async event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);else if(m.method==='Fetch.requestPaused'){const q=m.params;try{const p=path.join(root,'dist',decodeURIComponent(new URL(q.request.url).pathname)),data=await fs.readFile(p);await cdp('Fetch.fulfillRequest',{requestId:q.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.wasm':'application/wasm'})[path.extname(p)]||'application/octet-stream'}],body:data.toString('base64')})}catch{await cdp('Fetch.fulfillRequest',{requestId:q.requestId,responseCode:404,body:''}).catch(()=>{})}}});
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 const wait=async expression=>{for(let i=0;i<160;i++){if(await run(expression))return;await sleep(70)}throw Error('timeout '+expression)};
 await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`window.weaponAudio=[];const OriginalAudio=window.Audio;window.Audio=function(...args){const a=new OriginalAudio(...args);if(String(args[0]).includes('/audio/soul-')){const play=a.play.bind(a);a.play=()=>{window.weaponAudio.push({src:a.src,time:performance.now()});return play()}}return a};`});await cdp('Fetch.enable',{patterns:[{urlPattern:'https://test.local/*'}]});await cdp('Emulation.setDeviceMetricsOverride',{width:3444,height:1772,deviceScaleFactor:1,mobile:false});await cdp('Page.navigate',{url:'https://test.local/index.html'});



 const enterMenu=async()=>{await wait("!!document.querySelector('.intro-continue')");await run("document.querySelector('.intro-continue').click()");await wait("!document.querySelector('.menu-button[data-action=weapon]').disabled")};
 const equip=async id=>{await run("document.querySelector('.menu-button[data-action=weapon]').click()");await wait("document.querySelector('.weapons-scene').dataset.state==='open'");await run(`document.querySelector('.weapon-${id}').click();document.querySelector('.weapons-hunt').click()`);await wait("!document.querySelector('.hunt-hud').inert");await wait("!!document.querySelector('.room-ghost[data-emerged=true]')")};
 const hit=(state='floating')=>run(`(()=>{const g=document.querySelector('.room-ghost[data-emerged=true][data-state=${state}]');if(!g)throw Error('no ghost');const w=parseFloat(g.style.width),h=parseFloat(g.style.height),m=new DOMMatrix(getComputedStyle(g).transform),scene=document.querySelector('.hunt');window.hitAt=performance.now();for(let y=.15;y<.85;y+=.15)for(let x=.15;x<.85;x+=.15){const r=g.getBoundingClientRect(),dx=w*(x-.5),dy=h*(y-.5),p={x:r.left+r.width/2+m.a*dx+m.c*dy,y:r.top+r.height/2+m.b*dx+m.d*dy};scene.dispatchEvent(new MouseEvent('click',{clientX:p.x,clientY:p.y,bubbles:true}));if(g.dataset.state==='capturing')return g.dataset.ghostId}throw Error('no opaque hit')})()`);

 await enterMenu();await equip('horn');
 await run(`(()=>{const marker=document.querySelector('.weapon-muzzle-point'),read=marker.getBoundingClientRect.bind(marker);marker.getBoundingClientRect=()=>{const r=read();window.lastHornMouth={x:r.x,y:r.y};return r}})()`);
 const before=await run("document.querySelector('.hunt-counter').textContent");
 await wait("!!document.querySelector('.room-ghost[data-state=leaving]')");
 await sleep(370);
 const id=await hit('leaving');
 await wait("!!document.querySelector('.horn-wave')?.dataset.originX");
 assert.equal(await run("document.querySelector('.horn-wave').querySelectorAll('ellipse').length"),8);
 assert(await run("(()=>{const e=document.querySelector('.horn-wave'),p=window.lastHornMouth;return Math.hypot(Number(e.dataset.originX)-p.x,Number(e.dataset.originY)-p.y)<0.01})()"),'waves start at transformed opening');
 await sleep(350);
 assert.equal(await run("document.querySelector('.horn-wave').dataset.phase"),'jelly');
 assert.equal(await run("document.querySelector('.hunt-counter').textContent"),before,'no count before finish');
 await run("document.querySelector('.hunt-wall').click()");
 await sleep(1400);
 assert.equal(await run("document.querySelector('.hunt-counter').textContent"),before,'no count while the wall is open');
 assert.equal(await run("document.querySelector('.horn-wave').dataset.phase"),'jelly','capture effect freezes with the hunt');
 await run("document.querySelector('.wall-back').click()");
 // Clicks during capture cannot re-enter this target.
 await run(`(()=>{const g=document.querySelector('.room-ghost[data-state=capturing]'),r=g.getBoundingClientRect();document.querySelector('.hunt').dispatchEvent(new MouseEvent('click',{clientX:r.x+r.width/2,clientY:r.y+r.height/2,bubbles:true}))})()`);
 await wait("document.querySelector('.horn-wave')?.dataset.phase==='suction'");
 await sleep(550);assert.equal(await run("document.querySelector('.hunt-counter').textContent"),'1/3');assert.equal(await run("document.querySelectorAll('.horn-wave').length"),0);
 await wait(`!document.querySelector('.room-ghost[data-ghost-id="${id}"]')`);
 await wait("document.querySelectorAll('.room-ghost').length>=1");
 await wait("!!document.querySelector('.room-ghost[data-emerged=true][data-state=floating]')");await hit();await sleep(150);await run("document.querySelector('.hunt-next').click()");await sleep(1400);
 assert.equal(await run("document.querySelectorAll('.horn-wave').length"),0,'exit clears effects');assert.equal(await run("document.querySelector('.hunt-counter').textContent"),'0/3','next room retains own counter');
 await run("document.querySelector('.hunt-previous').click()");await sleep(1000);assert.equal(await run("document.querySelector('.hunt-counter').textContent"),'1/3','cancelled capture does not count');
 assert.equal(errors.length,0,JSON.stringify(errors));console.log('PASS Horn opening anchor, four rings, jelly/suction phases, deferred single count, duplicate-click guard, other ghosts survive, exit cancellation and room counter preservation');
}finally{ws?.close();chrome.kill()}
