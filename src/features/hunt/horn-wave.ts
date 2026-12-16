import type {GhostPose,Point} from './capture-geometry'
import './horn-wave.css'
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
/** Four bounded waves; the shared capture clock also drives the target reaction. */
export function createHornWave(scene:HTMLElement,pose:GhostPose,id:string,mouth:()=>Point|null){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg')
 svg.classList.add('horn-wave');svg.dataset.ghostId=id;svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`)
 const rings=Array.from({length:4},(_,i)=>{const g=document.createElementNS(ns,'g'),ring=document.createElementNS(ns,'ellipse'),shine=document.createElementNS(ns,'ellipse');ring.setAttribute('fill',i%2?'#b369ee15':'#c3ff5a15');ring.setAttribute('stroke',i%2?'#c087ff':'#c5ff68');ring.setAttribute('stroke-width','3');shine.setAttribute('fill','none');shine.setAttribute('stroke','#f7ffe9');shine.setAttribute('stroke-width','.9');shine.setAttribute('stroke-dasharray','16 100');shine.setAttribute('opacity','.8');g.append(ring,shine);g.style.opacity='0';svg.append(g);return {g,ring,shine}})
 scene.append(svg);let disposed=false,origin=mouth()??{x:pose.x,y:pose.y}
 return {update(elapsed:number){
  if(disposed)return {done:false,impact:0,suction:0,origin}
  origin=mouth()??origin
  svg.dataset.originX=String(origin.x);svg.dataset.originY=String(origin.y)
  const angle=Math.atan2(pose.y-origin.y,pose.x-origin.x)*180/Math.PI
  rings.forEach(({g,ring,shine},i)=>{
   const t=(elapsed-70-i*95)/390,p=clamp(t),x=origin.x+(pose.x-origin.x)*p,y=origin.y+(pose.y-origin.y)*p
   const radius=8+p*pose.width*.63
   g.style.opacity=t<0||t>1?'0':String(.9*(1-p*.8))
   g.setAttribute('transform',`translate(${x} ${y}) rotate(${angle})`)
   for(const e of [ring,shine]){e.setAttribute('rx',String(radius*.32));e.setAttribute('ry',String(radius))}
  })
  const impact=clamp((elapsed-290)/470),suction=clamp((elapsed-770)/400)
  svg.dataset.phase=elapsed<290?'waves':elapsed<770?'jelly':'suction'
  return {done:elapsed>=1200,impact,suction,origin}
 },dispose(){if(disposed)return;disposed=true;svg.remove()}}
}
