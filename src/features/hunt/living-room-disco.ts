import { discoProgress } from './progress'
import './living-room-disco.css'
const colors=['255,105,201','106,215,255','180,255,107','255,232,107']
/** PNG surface reprojection, not rotation of the hanger or whole photograph. */
export function mountLivingRoomDisco(scene:HTMLElement,onPlay:()=>void=()=>{}){
 const events=new AbortController(),motion=matchMedia('(prefers-reduced-motion: reduce)')
 const root=document.createElement('div');root.className='living-disco';root.hidden=true;root.setAttribute('aria-hidden','true')
 root.innerHTML=`<canvas class="disco-light"></canvas>
  <div class="disco-object"><img class="disco-hanger" src="./disco/ball.png" alt="" draggable="false" /><div class="disco-sphere"><canvas width="192" height="192"></canvas></div></div>
  <div class="disco-dj"><button class="disco-dj-trigger" type="button" aria-label="디스코 리듬게임 시작"></button>
   <img class="disco-dj-ghost" src="./disco/dj-ghost.png" width="410" height="386" alt="" draggable="false" />
   <img class="disco-dj-booth" src="./disco/booth.png" width="580" height="405" alt="" draggable="false" />
   <img class="disco-dj-ghost disco-dj-hand disco-dj-hand--left" src="./disco/dj-ghost.png" width="410" height="386" alt="" draggable="false" />
   <img class="disco-dj-ghost disco-dj-hand disco-dj-hand--right" src="./disco/dj-ghost.png" width="410" height="386" alt="" draggable="false" />
  </div>`
 scene.insertBefore(root,scene.querySelector('.room-capture-layer')??scene.querySelector('.hunt-hud'))
 root.querySelector('button')!.addEventListener('click',()=>{if(!discoProgress.captured)onPlay()},{signal:events.signal})
 const light=root.querySelector<HTMLCanvasElement>('.disco-light')!,surface=root.querySelector<HTMLCanvasElement>('.disco-sphere canvas')!,image=root.querySelector<HTMLImageElement>('img')!
 const ctx=light.getContext('2d')!,sphere=surface.getContext('2d')!,pixels=sphere.createImageData(192,192)
 let gaming=false
 let source:ImageData|undefined,wanted=false,disposed=false,frame=0,last=0,phase=0,origin={x:0,y:0},sceneWidth=0,sceneHeight=0,offsetX=0,offsetY=0
 const ready=image.decode().then(()=>{if(disposed)return;const c=document.createElement('canvas');c.width=382;c.height=475;const x=c.getContext('2d')!;x.drawImage(image,0,0,382,475);source=x.getImageData(0,0,382,475)}).catch(()=>{root.dataset.assetError='true'})
 function resize(){
  const dpr=Math.min(devicePixelRatio||1,1.5);light.width=Math.round(innerWidth*dpr);light.height=Math.round(innerHeight*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)
  const scale=Math.max(innerWidth/2880,innerHeight/1800);sceneWidth=2880*scale;sceneHeight=1800*scale;offsetX=(innerWidth-sceneWidth)/2;offsetY=(innerHeight-sceneHeight)/2
  const width=Math.min(sceneWidth*.125,innerWidth*.23,250);root.style.setProperty('--disco-width',width+'px');origin={x:innerWidth/2,y:(innerWidth/innerHeight<.8?120:32)+width*301/382}
  // Anchor to the same cover-scaled room as the furniture. On narrow screens,
  // keep the entire pair visible, preserving all coordinates inside the group.
  const djWidth=Math.min(sceneWidth*.203,innerWidth*.44,innerHeight*.47)
  const djHeight=djWidth*700/580,margin=innerWidth*.025
  const left=Math.max(margin,Math.min(offsetX+sceneWidth*.595,innerWidth-djWidth-margin))
  const top=Math.max(innerHeight*(innerWidth/innerHeight<.8?.43:.28),Math.min(offsetY+sceneHeight*.294,innerHeight*.82-djHeight))
  root.style.setProperty('--dj-width',djWidth+'px')
  root.style.setProperty('--dj-left',left+'px')
  root.style.setProperty('--dj-top',top+'px')
  root.style.setProperty('--dj-bounce',Math.min(12,djWidth/429*10)+'px')
 }
 // The sphere's projection is static. Precompute it once, in double precision,
 // retaining the exact original sampling and rounding for every output pixel.
 const projection:{i:number;longitude:number;extent:number;row:number}[]=[]
 for(let y=0;y<192;y++){
  const ny=(y+.5-96)/96,extent=Math.sqrt(Math.max(0,1-ny*ny)),row=Math.round(301+ny*154)*382
  for(let x=0;x<192;x++){
   const nx=(x+.5-96)/96,i=(y*192+x)*4
   if(nx*nx+ny*ny>1)continue
   projection.push({i,longitude:Math.asin(Math.max(-1,Math.min(1,nx/Math.max(extent,.001)))),extent,row})
   pixels.data[i+3]=255
  }
 }
 function paintSurface(t:number){
  if(!source)return
  for(const {i,longitude,extent,row} of projection){
   const u=((longitude/Math.PI+.5+t/(Math.PI*2))%1+1)%1
   const sx=Math.round(171+((u*2)-1)*150*extent),si=(row+Math.max(0,Math.min(381,sx)))*4
   pixels.data[i]=source.data[si]!;pixels.data[i+1]=source.data[si+1]!;pixels.data[i+2]=source.data[si+2]!
  }
  sphere.putImageData(pixels,0,0)
 }
 function star(x:number,y:number,size:number,flat:number,angle:number,color:string,alpha:number){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(1,flat);ctx.globalAlpha=alpha;ctx.fillStyle=`rgb(${color})`;ctx.shadowColor=`rgb(${color})`;ctx.shadowBlur=17;ctx.filter='blur(2.2px)';ctx.beginPath()
  for(let k=0;k<10;k++){const a=k*Math.PI/5-Math.PI/2,r=k%2?size*.49:size;const px=Math.cos(a)*r,py=Math.sin(a)*r;k?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.closePath();ctx.fill();ctx.restore()
 }
 function paint(t:number){
  ctx.clearRect(0,0,innerWidth,innerHeight)
  // Local cones retain the texture beneath them; no full-screen color wash.
  for(let i=0;i<5;i++){
   const a=t*.63+i*1.26,ex=offsetX+sceneWidth*(.5+Math.sin(a)*.49),ey=offsetY+sceneHeight*(.64+Math.cos(a*.81+i)*.23),spread=sceneWidth*(.045+.015*Math.sin(a+i))
   const g=ctx.createLinearGradient(origin.x,origin.y,ex,ey);g.addColorStop(0,`rgba(${colors[i%4]},.19)`);g.addColorStop(.55,`rgba(${colors[i%4]},.085)`);g.addColorStop(1,`rgba(${colors[i%4]},0)`)
   ctx.save();ctx.filter='blur(12px)';ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(origin.x-3,origin.y);ctx.lineTo(ex-spread,ey);ctx.quadraticCurveTo(ex,ey+spread*.3,ex+spread,ey);ctx.closePath();ctx.fill();ctx.restore()
  }
  for(let i=0;i<30;i++){
   const floor=i>=14,p=i*2.39996,a=t*(.32+(i%5)*.065)+p
   const x=offsetX+sceneWidth*(.5+.42*Math.sin(a)),y=offsetY+sceneHeight*(floor?.72+.16*Math.sin(a*.73+p):.28+.18*Math.sin(a*.57+p))
   const pulse=.5+.5*Math.sin(t*(.9+(i%4)*.2)+p),size=sceneWidth*(.011+.005*pulse)*(floor?1.5:1)
   star(x,y,size,floor?.29:.91,floor?-.2+Math.sin(a)*.13:Math.sin(a)*.25,colors[i%4]!, .2+.23*pulse)
  }
  paintSurface(t)
 }
 function tick(now:number){
  frame=0;if(gaming||!wanted||disposed||document.hidden||motion.matches)return
  if(now-last>=33){phase+=(now-last<200?now-last:33)/12000*Math.PI*2;last=now;paint(phase)}
  frame=requestAnimationFrame(tick)
 }
 function start(){cancelAnimationFrame(frame);frame=0;if(gaming||!wanted||disposed||document.hidden)return;resize();paint(phase);last=performance.now();if(!motion.matches)frame=requestAnimationFrame(tick)}
 function deactivate(){wanted=false;cancelAnimationFrame(frame);frame=0;root.hidden=true;ctx.clearRect(0,0,innerWidth,innerHeight);root.dataset.running='false'}
 window.addEventListener('resize',()=>{if(wanted)start()},{signal:events.signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0}else start()},{signal:events.signal})
 motion.addEventListener('change',start,{signal:events.signal})
 function refresh(){root.dataset.captured=String(discoProgress.captured);root.querySelector<HTMLButtonElement>('button')!.disabled=discoProgress.captured}
 refresh()
 return {
  refresh,
  activate(){if(disposed||wanted)return;wanted=true;refresh();root.hidden=false;root.dataset.running='true';start();void ready.then(()=>{if(wanted&&!disposed)start()})},
  game(active:boolean){gaming=active;if(active){cancelAnimationFrame(frame);frame=0;ctx.clearRect(0,0,innerWidth,innerHeight)}else start()},
  deactivate,
  dispose(){disposed=true;deactivate();events.abort();root.remove()},
 }
}
