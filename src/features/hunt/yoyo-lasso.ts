import type { GhostPose } from './capture-geometry'
import './yoyo-flight.css'
type Point={x:number;y:number}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
function cubic(a:Point,b:Point,c:Point,d:Point,t:number){const q=1-t;return {x:q*q*q*a.x+3*q*q*t*b.x+3*q*t*t*c.x+t*t*t*d.x,y:q*q*q*a.y+3*q*q*t*b.y+3*q*t*t*c.y+t*t*t*d.y}}
/** One flying cropped body; separate rear/front rope planes straddle the ghost. */
export function createYoyoLasso(layer:HTMLElement,pose:GhostPose,id:string) {
 const scene=layer.parentElement!,equipped=scene.querySelector<HTMLElement>('.first-person-weapon')!,art=equipped.querySelector<HTMLImageElement>('img')!,r=art.getBoundingClientRect(),style=getComputedStyle(art),w=parseFloat(style.width),h=parseFloat(style.height),angle=-22*Math.PI/180,ox=w*.7,oy=h*.92
 const rotate=(x:number,y:number)=>({x:ox+(x-ox)*Math.cos(angle)-(y-oy)*Math.sin(angle),y:oy+(x-ox)*Math.sin(angle)+(y-oy)*Math.cos(angle)})
 const corners=[rotate(0,0),rotate(w,0),rotate(0,h),rotate(w,h)],body=rotate(w*166/423,h*164/448)
 const origin={x:r.left+body.x-Math.min(...corners.map(p=>p.x)),y:r.top+body.y-Math.min(...corners.map(p=>p.y))}
 const startSize=clamp(w*330/423,70,innerHeight*.43),endSize=clamp(pose.width*.37,24,65),margin=endSize*.6+9
 const rx=Math.max(12,Math.min(pose.width*.78,pose.x-margin,innerWidth-pose.x-margin)),ry=Math.max(12,Math.min(pose.height*.76,pose.y-margin,innerHeight-pose.y-margin))
 const startAngle=-Math.PI*.7,orbit=(a:number,shrink=1)=>({x:pose.x+Math.cos(a)*rx*shrink,y:pose.y+Math.sin(a)*ry*shrink}),arrival=orbit(startAngle)
 const safe=(p:Point)=>({x:clamp(p.x,margin,innerWidth-margin),y:clamp(p.y,margin,innerHeight-margin)})
 const wind=safe({x:origin.x+25,y:origin.y+25}),control1=safe({x:origin.x-innerWidth*.28,y:origin.y-innerHeight*.33}),control2=safe({x:arrival.x-innerWidth*.17,y:arrival.y-ry*1.4})
 const ns='http://www.w3.org/2000/svg',make=(side:string)=>{const svg=document.createElementNS(ns,'svg');svg.classList.add('yoyo-lasso',`yoyo-lasso-${side}`);svg.dataset.ghostId=id;svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);Object.assign(svg.style,{left:'0',top:'0',width:'100%',height:'100%'});const path=document.createElementNS(ns,'path');svg.append(path);layer.append(svg);return {svg,path}}
 const back=make('back'),front=make('front'),tether=document.createElementNS(ns,'path');front.svg.append(tether)
 const bodies=Array.from({length:3},(_,i)=>{const node=document.createElement('div');node.className=`yoyo-flight-body${i?' yoyo-flight-trail':''}`;node.dataset.ghostId=id;node.innerHTML='<img src="./weapons/yoyo.png" alt="" draggable="false" />';layer.append(node);return node})
 equipped.dataset.flying='true';let disposed=false
 function sample(p:number){
  p=clamp(p,0,1)
  if(p<.12){const t=p/.12;return {point:{x:mix(origin.x,wind.x,t),y:mix(origin.y,wind.y,t)},size:startSize*(1+.04*t)}}
  if(p<.34){const t=1-Math.pow(1-(p-.12)/.22,2);return {point:cubic(wind,control1,control2,arrival,t),size:mix(startSize*1.04,endSize,t)}}
  if(p<.87){const turn=clamp((p-.34)/.38,0,1),shrink=p<.72?1:mix(1,.055,(p-.72)/.15);return {point:orbit(startAngle+turn*Math.PI*2,shrink),size:mix(endSize,endSize*.72,clamp((p-.72)/.15,0,1))}}
  const t=1-Math.pow(1-(p-.87)/.13,2),from=orbit(startAngle+Math.PI*2,.055)
  return {point:cubic(from,safe({x:pose.x+innerWidth*.15,y:pose.y-ry}),safe({x:origin.x-innerWidth*.1,y:origin.y-innerHeight*.2}),origin,t),size:mix(endSize*.72,startSize,t)}
 }
 return {
  update(p:number){if(disposed)return;const current=sample(p),turn=clamp((p-.34)/.38,0,1),shrink=p<.72?1:mix(1,.055,clamp((p-.72)/.15,0,1));let rear='',near='',previous=false
   if(p>=.34&&p<.96)for(let i=0;i<=120;i++){const a=startAngle+turn*Math.PI*2*i/120,point=orbit(a,shrink),behind=Math.sin(a)<0,command=i===0||behind!==previous?'M':'L';if(behind)rear+=`${command}${point.x},${point.y} `;else near+=`${command}${point.x},${point.y} `;previous=behind}
   back.path.setAttribute('d',rear);front.path.setAttribute('d',near);const fade=p>.87?1-(p-.87)/.09:1;back.path.style.opacity=front.path.style.opacity=String(Math.max(0,fade))
   const bend=safe({x:mix(origin.x,current.point.x,.45)+Math.sin(p*Math.PI*3)*rx*.7,y:mix(origin.y,current.point.y,.5)-Math.sin(p*Math.PI)*Math.min(innerHeight*.22,180)})
   tether.setAttribute('d',`M${origin.x},${origin.y} Q${bend.x},${bend.y} ${current.point.x},${current.point.y}`)
   for(let i=0;i<bodies.length;i++){const s=sample(p-i*.018),node=bodies[i]!;node.style.width=s.size+'px';node.style.height=s.size+'px';node.style.transform=`translate(${s.point.x-s.size/2}px,${s.point.y-s.size/2}px) rotate(${-22+p*2160}deg)`;node.style.opacity=String(i?(p>.12&&p<.97?.22/i:0):1)}
  },
  dispose(){if(disposed)return;disposed=true;back.svg.remove();front.svg.remove();bodies.forEach(b=>b.remove());delete equipped.dataset.flying},
 }
}
