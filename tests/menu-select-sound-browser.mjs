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
 const {stripTypeScriptTypes}=await import('node:module');
 const files=['src/core/effect-audio.ts','src/features/menu/select-sound.ts','src/features/menu/screen.ts'];
 let code='';for(const file of files)code+=stripTypeScriptTypes(await fs.readFile(root+'/'+file,'utf8')).replace(/^import .*$/gm,'')+'\n';
 const url='data:text/javascript;base64,'+Buffer.from(code).toString('base64');
 await run(`(async()=>{window.menuSoundPlays=0;window.menuSoundPlayers=[];const OriginalAudio=window.Audio;window.Audio=function(...args){const a=new OriginalAudio(...args);if(args[0]&&new URL(args[0],document.baseURI).pathname.endsWith('/audio/menu-hover.wav')){window.menuSoundPlayers.push(a);const play=a.play.bind(a);a.play=()=>{window.menuSoundPlays++;return play()}}return a};window.menuModule=await import(${JSON.stringify(url)});window.menuTestHost=document.createElement('div');document.body.append(window.menuTestHost);window.menuActions=[];window.menuFixture=window.menuModule.mountMenu(window.menuTestHost,{onSelect:a=>window.menuActions.push(a)});})()`);
 assert.equal(await run('window.menuSoundPlays'),0,'no autoplay');
 const hover=async (action='hunter-id',pointerType='mouse')=>run(`window.menuTestHost.querySelector('[data-action="${action}"]').dispatchEvent(new PointerEvent('pointerenter',{pointerType:${JSON.stringify(pointerType)}}))`);
 await hover();assert.equal(await run('window.menuSoundPlays'),0,'inactive menu silent');
 await run('window.menuFixture.resume()');
 for(const action of ['hunter-id','weapon','hunt','archive']){
   await hover(action);
   await run(`window.menuTestHost.querySelector('[data-action="${action}"]').click()`);
 }
 assert.equal(await run('window.menuSoundPlays'),4,'one sound per mouse entry and none on click');assert.equal(await run('window.menuActions.length'),4);assert.equal(await run('window.menuSoundPlayers.length'),1,'single reusable player');
 await hover('hunter-id','touch');assert.equal(await run('window.menuSoundPlays'),4,'touch entry stays silent');
 await run('window.menuModule.effectAudio.toggle()');assert(await run('window.menuSoundPlayers[0].paused'),'mute stops active effect');
 await hover();assert.equal(await run('window.menuSoundPlays'),4,'muted entry silent');
 await run('window.menuModule.effectAudio.toggle();window.menuFixture.suspend()');await hover();assert.equal(await run('window.menuSoundPlays'),4,'transition entry silent');
 await run('window.menuFixture.resume()');await hover();assert.equal(await run('window.menuSoundPlays'),5,'return to menu sound once');
 const decoded=await run("(async()=>{const c=new AudioContext;const r=await fetch('/audio/menu-hover.wav');const b=await c.decodeAudioData(await r.arrayBuffer());await c.close();return b.duration})()");assert(decoded>0&&decoded<.25,'short hover WAV decodes');
 await run('window.menuFixture.dispose()');assert(await run('window.menuSoundPlayers[0].paused'));assert.equal(errors.length,0,JSON.stringify(errors));console.log('PASS four menu buttons, inactive/transition guard, single player, mute/restore, WAV decode ('+decoded+'s), dispose');
}finally{ws?.close();chrome.kill()}
