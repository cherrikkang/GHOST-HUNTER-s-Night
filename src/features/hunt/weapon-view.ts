import { fitWeapon } from './weapon-fit'
import { loadout } from '../../core/loadout'
import type { Point } from './capture-geometry'
import './weapon-view.css'
export function hammerDirection(target:Point,width:number,height:number){
 return {x:Math.max(-1,Math.min(1,(target.x-width*.82)/(width*.7))),y:Math.max(-1,Math.min(1,(target.y-height*.9)/(height*.8)))}
}
export function mountWeaponView(scene:HTMLElement){
 const root=document.createElement('div');root.className='first-person-weapon';root.setAttribute('aria-hidden','true');root.innerHTML='<div class="weapon-sway"><div class="weapon-strike"><img draggable="false" alt=""/></div></div>';scene.append(root)
 const sway=root.querySelector<HTMLElement>('.weapon-sway')!,strike=root.querySelector<HTMLElement>('.weapon-strike')!,image=root.querySelector<HTMLImageElement>('img')!
 let swing:{start:number;direction:ReturnType<typeof hammerDirection>}|undefined,rx=0,ry=0
 let horn:{start:number;direction:ReturnType<typeof hammerDirection>}|undefined
 let fitting=0
 let blaster:{start:number;direction:ReturnType<typeof hammerDirection>;angle:number}|undefined
 const plane=document.createElement('div');plane.className='weapon-muzzle-plane';plane.innerHTML='<i class="weapon-muzzle-point"></i><i class="weapon-breech-point"></i>';strike.append(plane)
 const muzzlePoint=plane.firstElementChild as HTMLElement
 const effects=new Set<HTMLElement>()
 function reset(){swing=undefined;blaster=undefined;horn=undefined;strike.style.transform='';root.dataset.striking='false';effects.forEach(e=>{e.getAnimations({subtree:true}).forEach(a=>a.cancel());e.remove()});effects.clear()}
 function sync(){
  reset();const id=loadout.weapon,token=++fitting;root.hidden=!id;root.dataset.weapon=id??''
  if(!id){image.removeAttribute('src');return}
  image.style.visibility='hidden';image.src=`./weapons/${id}.png`
  void fitWeapon(id).then(fit=>{if(token!==fitting)return;for(const [key,value] of Object.entries(fit)){image.style.setProperty(key,value+'%');plane.style.setProperty(key,value+'%')}image.style.visibility='visible'}).catch(()=>{if(token===fitting){image.style.cssText='width:100%;height:100%;left:0;top:0';image.style.visibility='visible';plane.style.cssText='width:100%;height:100%;left:0;top:0'}})
 }
 function step(now:number,aim:Point|undefined,dt:number){
  if(root.hidden)return
  const blend=1-Math.exp(-dt*12);rx+=((aim?(aim.y/innerHeight-.5)*-8:0)-rx)*blend;ry+=((aim?(aim.x/innerWidth-.5)*10:0)-ry)*blend
  sway.style.transform=`rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${ry*.4}deg)`
  if(horn){
   const t=now-horn.start,d=horn.direction,envelope=Math.max(0,1-t/380),shake=Math.sin(t*.16)*1.7*envelope
   strike.style.transform=`translate(${envelope*10+shake+d.x*7}px,${envelope*9+d.y*6}px) rotate(${shake*.8}deg) scale(${1-envelope*.025})`
   if(t>=1200){horn=undefined;strike.style.transform='';root.dataset.striking='false'}
   return
  }
  if(blaster){
   const t=now-blaster.start,d=blaster.direction,aim=Math.min(1,t/110),recoil=t<110?0:Math.max(0,1-(t-110)/240),settle=t>550?Math.max(0,1-(t-550)/450):1
   strike.style.transform=`translate(${d.x*24*aim*settle+recoil*13}px,${d.y*20*aim*settle+recoil*14}px) rotate(${blaster.angle*aim*settle+recoil*4}deg) scale(${1-recoil*.035})`
   if(t>=(root.dataset.weapon==='shotgun'?1250:1000)){blaster=undefined;strike.style.transform='';root.dataset.striking='false'}
   return
  }
  if(!swing)return
  const p=Math.min(1,(now-swing.start)/700),d=swing.direction
  const wind=p<.25?p/.25:Math.max(0,1-(p-.25)/.2),hit=p<.25?0:p<.46?(p-.25)/.21:Math.max(0,1-(p-.46)/.54)
  strike.style.transform=`translate(${d.x*110*hit+wind*15}px,${d.y*130*hit+wind*24}px) rotate(${wind*24+hit*(-52+d.x*24)}deg) scale(${1+wind*.04-hit*.16})`
  if(p>=1){swing=undefined;strike.style.transform='';root.dataset.striking='false'}
 }
 function impact(target:Point,size:number){
  const ns='http://www.w3.org/2000/svg',burst=document.createElement('div');burst.className='hammer-impact';burst.style.left=target.x+'px';burst.style.top=target.y+'px';scene.append(burst);effects.add(burst)
  const points=Array.from({length:10},(_,k)=>{const a=k*Math.PI/5-Math.PI/2,r=k%2?8:18;return `${20+Math.cos(a)*r},${20+Math.sin(a)*r}`}).join(' ')
  const palette=['#ff168f','#f4ff24','#57d8ff']
  for(let i=0;i<14;i++){
   const large=i<4,wave=i%3,color=palette[i%3]!,id=`hammer-${crypto.randomUUID()}`
   const star=document.createElementNS(ns,'svg');star.setAttribute('viewBox','0 0 40 40');star.dataset.size=large?'large':'small';star.dataset.wave=String(wave);star.setAttribute('aria-hidden','true')
   const defs=document.createElementNS(ns,'defs'),gradient=document.createElementNS(ns,'radialGradient');gradient.id=id;gradient.setAttribute('cx','44%');gradient.setAttribute('cy','38%');gradient.setAttribute('r','65%')
   for(const [offset,shade] of [['0%','#fff'],['24%','#fff8e7'],['65%',color],['100%',color]]){const stop=document.createElementNS(ns,'stop');stop.setAttribute('offset',offset!);stop.setAttribute('stop-color',shade!);gradient.append(stop)}
   defs.append(gradient);star.append(defs)
   const outline=document.createElementNS(ns,'polygon');outline.setAttribute('points',points);outline.setAttribute('fill',`url(#${id})`);outline.setAttribute('stroke','#32133e');outline.setAttribute('stroke-width','2.8');outline.setAttribute('stroke-linejoin','miter');outline.setAttribute('paint-order','stroke fill');star.append(outline)
   const rim=document.createElementNS(ns,'polygon');rim.setAttribute('points',points);rim.setAttribute('fill','none');rim.setAttribute('stroke',color);rim.setAttribute('stroke-width','.9');star.append(rim);burst.append(star)
   const angle=i*Math.PI*2/14+wave*.23,distance=size*(large?.75+Math.random()*.25:.45+Math.random()*.65),width=large?size*(.22+Math.random()*.08):Math.max(8,size*(.08+Math.random()*.06))
   star.style.width=width+'px';star.style.opacity='0'
   const x=Math.cos(angle)*distance,y=Math.sin(angle)*distance,rotation=(i%2?1:-1)*(45+Math.random()*65)
   const pose=(f:number,drop:number,scale:number,turn:number)=>`translate(calc(-50% + ${x*f}px),calc(-50% + ${y*f+drop}px)) rotate(${rotation*turn}deg) scale(${scale})`
   star.animate([
    {offset:0,transform:pose(0,0,.75,0),opacity:1,easing:'cubic-bezier(.12,.75,.25,1)'},
    {offset:.28,transform:pose(.75,0,1,.35),opacity:1,easing:'ease-out'},
    {offset:.65,transform:pose(.94,10,.96,.72),opacity:1,easing:'ease-in'},
    {offset:1,transform:pose(1,35,.83,1),opacity:0},
   ],{delay:wave*100,duration:800,fill:'forwards'})
  }
  const cleanup=burst.animate([{opacity:1},{opacity:1}],{duration:1020});void cleanup.finished.then(()=>{effects.delete(burst);burst.remove()}).catch(()=>{})
 }
 sync()
 return {sync,step,impact,reset,setVisible(visible:boolean){
  root.hidden = !visible || !root.dataset.weapon
  for (const effect of effects) {
   for (const animation of effect.getAnimations({ subtree:true })) {
    if (!visible && animation.playState === 'running') animation.pause()
    if (visible && animation.playState === 'paused') animation.play()
   }
  }
 },busy:()=>!!swing||!!blaster||!!horn,
 beginHorn(target:Point,now:number){horn={start:now,direction:hammerDirection(target,innerWidth,innerHeight)};root.dataset.striking='true'},
 muzzle(){if(root.hidden||image.style.visibility==='hidden'||!image.complete||!['blaster','horn','shotgun'].includes(root.dataset.weapon??''))return null;const r=muzzlePoint.getBoundingClientRect();return{x:r.x,y:r.y}},
 beginBlaster(target:Point,now:number){const tip=muzzlePoint.getBoundingClientRect(),rear=plane.lastElementChild!.getBoundingClientRect(),heading=Math.atan2(tip.y-rear.y,tip.x-rear.x),desired=Math.atan2(target.y-tip.y,target.x-tip.x),delta=Math.atan2(Math.sin(desired-heading),Math.cos(desired-heading))*180/Math.PI;blaster={start:now,direction:hammerDirection(target,innerWidth,innerHeight),angle:Math.max(-14,Math.min(14,delta))};root.dataset.striking='true'},begin(target:Point,now:number){swing={start:now,direction:hammerDirection(target,innerWidth,innerHeight)};root.dataset.striking='true'},dispose(){fitting++;reset();root.remove()}}
}
