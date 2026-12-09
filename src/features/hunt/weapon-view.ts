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
 const effects=new Set<HTMLElement>()
 function reset(){swing=undefined;strike.style.transform='';root.dataset.striking='false';effects.forEach(e=>{e.getAnimations({subtree:true}).forEach(a=>a.cancel());e.remove()});effects.clear()}
 function sync(){reset();root.hidden=!loadout.weapon;root.dataset.weapon=loadout.weapon??'';if(loadout.weapon)image.src=`/weapons/${loadout.weapon}.png`}
 function step(now:number,aim:Point|undefined,dt:number){
  const blend=1-Math.exp(-dt*12);rx+=((aim?(aim.y/innerHeight-.5)*-8:0)-rx)*blend;ry+=((aim?(aim.x/innerWidth-.5)*10:0)-ry)*blend
  sway.style.transform=`rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${ry*.4}deg)`
  if(!swing)return
  const p=Math.min(1,(now-swing.start)/700),d=swing.direction
  const wind=p<.25?p/.25:Math.max(0,1-(p-.25)/.2),hit=p<.25?0:p<.46?(p-.25)/.21:Math.max(0,1-(p-.46)/.54)
  strike.style.transform=`translate(${d.x*110*hit+wind*15}px,${d.y*130*hit+wind*24}px) rotate(${wind*24+hit*(-52+d.x*24)}deg) scale(${1+wind*.04-hit*.16})`
  if(p>=1){swing=undefined;strike.style.transform='';root.dataset.striking='false'}
 }
 function impact(target:Point,size:number){
  const ns='http://www.w3.org/2000/svg',burst=document.createElement('div');burst.className='hammer-impact';burst.style.left=target.x+'px';burst.style.top=target.y+'px';scene.append(burst);effects.add(burst)
  for(let i=0;i<16;i++){
   const star=document.createElementNS(ns,'svg');star.setAttribute('viewBox','0 0 40 40');const path=document.createElementNS(ns,'polygon');path.setAttribute('points',Array.from({length:10},(_,k)=>{const a=k*Math.PI/5-Math.PI/2,r=k%2?8:19;return `${20+Math.cos(a)*r},${20+Math.sin(a)*r}`}).join(' '));path.setAttribute('fill',['#ffec69','#ff78c0','#a9ff61','#7de4ff'][i%4]!);star.append(path);burst.append(star)
   const angle=i*Math.PI*2/16,distance=size*(.4+Math.random()*.55);star.style.width=(12+Math.random()*15)+'px';star.animate([{transform:'translate(-50%,-50%) scale(.2)',opacity:1},{offset:.25,opacity:1},{transform:`translate(calc(-50% + ${Math.cos(angle)*distance}px),calc(-50% + ${Math.sin(angle)*distance+20}px)) rotate(${i*38}deg) scale(.6)`,opacity:0}],{duration:450,fill:'forwards'})
  }
  const cleanup=burst.animate([{opacity:1},{opacity:1}],{duration:460});void cleanup.finished.then(()=>{effects.delete(burst);burst.remove()}).catch(()=>{})
 }
 sync()
 return {sync,step,impact,reset,setVisible(visible:boolean){root.hidden=!visible||!loadout.weapon;if(!visible)reset()},busy:()=>!!swing,begin(target:Point,now:number){swing={start:now,direction:hammerDirection(target,innerWidth,innerHeight)};root.dataset.striking='true'},dispose(){reset();root.remove()}}
}
