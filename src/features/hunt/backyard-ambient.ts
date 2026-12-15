import './backyard-ambient.css'

type Spark = { x:number; y:number; depth:number; radius:number; age:number; life:number; drift:number; phase:number; dot:boolean }
/** Local, decorative atmosphere in the same cover-scaled frame as the yard art. */
export function mountBackyardAmbient(scene:HTMLElement){
 const events=new AbortController(),reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const root=document.createElement('div');root.className='backyard-ambient';root.hidden=true;root.setAttribute('aria-hidden','true')
 root.innerHTML='<canvas width="1440" height="900" class="backyard-atmosphere"></canvas>'
 scene.insertBefore(root,scene.querySelector('.room-capture-layer')??scene.querySelector('.hunt-hud'))
 const canvas=root.querySelector('canvas')!,ctx=canvas.getContext('2d')!
 const create=(i:number):Spark=>{const depth=Math.random();return{x:430+Math.random()*1880,y:970+depth*570,depth,radius:(5+Math.random()*4)*( .7+depth*.8),age:0,life:3+Math.random()*3,drift:(Math.random()-.5)*55,phase:Math.random()*Math.PI*2,dot:i>=6}}
 const sparks=Array.from({length:8},(_,i)=>{const s=create(i);s.age=s.life*i/8;return s})
 let active=false,disposed=false,frame=0,last=0,paintAt=0,clock=0
 function resize(){const r=scene.getBoundingClientRect(),scale=Math.max(r.width/2880,r.height/1800);root.style.transform=`translate(${(r.width-2880*scale)/2}px,${(r.height-1800*scale)/2}px) scale(${scale})`}
 function fog(){
  // Smooth periodic motion, rather than a translated tile that jumps back.
  for(let layer=0;layer<3;layer++){
   const phase=clock*Math.PI*2/(8+layer*2.4),y=900+layer*235
   for(let i=0;i<6;i++){
    const x=130+i*520+Math.sin(phase+i*1.7)*280+Math.sin(phase*1.6+i)*35
    const cy=y+Math.sin(phase*.79+i*2.1)*30
    const width=370+layer*125+Math.sin(phase+i)*85,height=55+layer*28+Math.sin(phase*.93+i)*18
    ctx.save();ctx.translate(x,cy);ctx.scale(width,height)
    const cloud=ctx.createRadialGradient(0,0,.02,0,0,1)
    const alpha=(.085+layer*.018)*( .8+Math.sin(phase+i*.8)*.2)
    cloud.addColorStop(0,`rgba(170,193,207,${alpha})`);cloud.addColorStop(.45,`rgba(145,173,192,${alpha*.66})`);cloud.addColorStop(1,'rgba(126,151,171,0)')
    ctx.fillStyle=cloud;ctx.fillRect(-1,-1,2,2);ctx.restore()
   }
  }
 }
 function shape(x:number,y:number,r:number,angle:number,dot:boolean){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.beginPath()
  if(dot)ctx.arc(0,0,r*.32,0,Math.PI*2)
  else{for(let n=0;n<10;n++){const a=-Math.PI/2+n*Math.PI/5,l=n%2?r*.44:r;const px=Math.cos(a)*l,py=Math.sin(a)*l;n?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.closePath()}
  ctx.fill();ctx.restore()
 }
 function paint(){
  ctx.setTransform(.5,0,0,.5,0,0);ctx.clearRect(0,0,2880,1800);fog()
  let visible=0
  for(const s of sparks){
   const t=s.age/s.life,alpha=Math.min(1,t/.2,(1-t)/.28)*(.38+s.depth*.42)
   if(alpha>.08)visible++
   const x=s.x+s.drift*t+Math.sin(s.phase+t*2.8)*22*t,y=s.y-t*(80+s.depth*65)
   ctx.fillStyle=s.depth>.5?'#eef4a7':'#c9f49d';ctx.globalAlpha=Math.max(0,alpha)
   ctx.shadowColor='#c9ed96';ctx.shadowBlur=s.dot?4:5
   shape(x,y,s.radius,Math.sin(s.phase+t*1.6)*.22,s.dot)
   ctx.shadowBlur=0
   if(!s.dot&&s.phase>Math.PI){ctx.globalAlpha=Math.max(0,alpha)*.11;shape(x-2,y+7,s.radius*.55,0,false)}
  }
  ctx.globalAlpha=1;root.dataset.visible=String(visible);root.dataset.clock=String(clock)
 }
 function stop(){cancelAnimationFrame(frame);frame=0;root.dataset.running='false'}
 function tick(now:number){frame=0;if(!active||disposed||document.hidden)return;const dt=Math.min(.07,Math.max(0,(now-last)/1000));last=now;clock+=dt;for(let i=0;i<sparks.length;i++){const s=sparks[i]!;s.age+=dt;if(s.age>=s.life)sparks[i]=create(i)}if(now-paintAt>=1000/30){paintAt=now;paint()}frame=requestAnimationFrame(tick)}
 function start(){stop();if(!active||disposed||document.hidden)return;resize();paint();last=performance.now();paintAt=0;root.dataset.running=String(!reduced.matches);if(!reduced.matches)frame=requestAnimationFrame(tick)}
 const observer=new ResizeObserver(()=>{if(active)resize()});observer.observe(scene)
 document.addEventListener('visibilitychange',start,{signal:events.signal});reduced.addEventListener('change',start,{signal:events.signal})
 return{activate(){if(disposed||active||scene.dataset.locationId!=='backyard')return;active=true;root.hidden=false;start()},deactivate(){active=false;stop();root.hidden=true},dispose(){disposed=true;active=false;stop();events.abort();observer.disconnect();root.remove()}}
}
