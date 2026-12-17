import type { GhostPose, Point } from './capture-geometry'
import './slime-shot.css'
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
const ns='http://www.w3.org/2000/svg'
function node(tag:string,attrs:Record<string,string|number>={}){
 const element=document.createElementNS(ns,tag)
 for(const [key,value] of Object.entries(attrs))element.setAttribute(key,String(value))
 return element
}
/** Transparent vector gel; one owned effect per frozen capture target. */
export function createSlimeShot(scene:HTMLElement,pose:GhostPose,id:string,muzzle:()=>Point|null,playSound:(sound:'slimeLaunch'|'slimeImpact')=>void){
 const svg=node('svg',{viewBox:`0 0 ${innerWidth} ${innerHeight}`});svg.classList.add('slime-shot');svg.dataset.ghostId=id;svg.setAttribute('aria-hidden','true')
 const gradientId=`gel-${id}`,defs=node('defs'),gradient=node('radialGradient',{id:gradientId,cx:'.33',cy:'.22',r:'.85'})
 for(const [offset,color] of [['0%','#edffad'],['18%','#baff35'],['49%','#91ee00'],['79%','#63cb00'],['100%','#2d8109']])gradient.append(node('stop',{'offset':offset!,'stop-color':color!}))
 defs.append(gradient);svg.append(defs)
 const gel={fill:`url(#${gradientId})`,stroke:'#4aa509','stroke-width':1.1,'stroke-linejoin':'round'}
 const flight=node('g'),body=node('path',gel),glint=node('path',{fill:'none',stroke:'#f5ffd8','stroke-width':4,'stroke-linecap':'round',opacity:.9})
 flight.append(body,glint);svg.append(flight)
 const droplets=Array.from({length:4},(_,i)=>{const g=node('g');g.append(node('ellipse',{...gel,rx:6-i*.6,ry:4-i*.25}),node('ellipse',{cx:-1,cy:-1.4,rx:2.5,ry:1.1,fill:'#f4ffd2',opacity:.9}));svg.append(g);return g})
 const splat=node('g'),splash=node('path',gel),shine=node('path',{fill:'none',stroke:'#f2ffb5','stroke-width':3,'stroke-linecap':'round',opacity:.85}),drips=node('g')
 const points=Array.from({length:18},(_,i)=>{const a=i*Math.PI/9,r=i%2?25+Math.sin(i*4)*5:49+Math.sin(i*3.7)*12;return{x:Math.cos(a)*r,y:Math.sin(a)*r}})
 let path='';for(let i=0;i<points.length;i++){const p=points[i]!,next=points[(i+1)%points.length]!,mid={x:(p.x+next.x)/2,y:(p.y+next.y)/2};if(!i){const prev=points.at(-1)!;path=`M${(p.x+prev.x)/2},${(p.y+prev.y)/2}`}path+=` Q${p.x},${p.y} ${mid.x},${mid.y}`}splash.setAttribute('d',path+' Z')
 shine.setAttribute('d','M-32,-12 Q-27,-31 -13,-23 M-7,-36 Q4,-46 10,-29 M12,-8 Q24,-15 30,-5')
 const runs=[-23,3,24].map((x,i)=>{const g=node('g'),p=node('path',{...gel,d:`M${x-5} 9 Q${x-9} 29 ${x-4} ${40+i*5} Q${x} ${48+i*5} ${x+4} ${40+i*5} Q${x+7} 26 ${x+5} 9 Z`});g.append(p,node('path',{d:`M${x-2} 18 L${x-1} ${34+i*5}`,stroke:'#deff96','stroke-width':1.8,'stroke-linecap':'round',opacity:.7}));drips.append(g);return g})
 splat.append(drips,splash,shine);svg.append(splat)
 const sprays=Array.from({length:9},(_,i)=>{const g=node('g');g.append(node('ellipse',{...gel,rx:3+i%3,ry:4+i%2}),node('ellipse',{cx:-1,cy:-1.5,rx:1.3,ry:1.8,fill:'#e9ffb1'}));svg.append(g);return g})
 scene.append(svg)
 let origin:Point|undefined,flightMs=300,launchedAt=0,disposed=false,impacted=false
 const aimMs=110,impactMs=480
 flight.setAttribute('visibility','hidden');splat.setAttribute('visibility','hidden');[...droplets,...sprays].forEach(g=>g.setAttribute('visibility','hidden'))
 function flightPoint(t:number){const from=origin!,bend=Math.sin(t*Math.PI)*Math.min(38,Math.abs(from.x-pose.x)*.035);return{x:from.x+(pose.x-from.x)*t,y:from.y+(pose.y-from.y)*t-bend}}
 return{
  update(elapsed:number){
   if(disposed)return {done:false,impact:0}
   if(elapsed<aimMs)return {done:false,impact:0}
   if(!origin){const point=muzzle();if(!point)return {done:elapsed>1000,impact:0};origin=point;launchedAt=elapsed;flightMs=clamp(200+Math.hypot(pose.x-origin.x,pose.y-origin.y)/Math.hypot(innerWidth,innerHeight)*230,200,400);svg.dataset.originX=String(origin.x);svg.dataset.originY=String(origin.y);svg.dataset.targetX=String(pose.x);svg.dataset.targetY=String(pose.y);svg.dataset.flightMs=String(flightMs);playSound('slimeLaunch')}
   const travel=elapsed-launchedAt,t=clamp(travel/flightMs,0,1),hit=travel-flightMs
   if(t<1){
    svg.dataset.phase='flight';const point=flightPoint(t),ahead=flightPoint(Math.min(1,t+.01)),angle=Math.atan2(ahead.y-point.y,ahead.x-point.x)*180/Math.PI,scale=clamp(pose.width*.15,13,30)/20*(1.35-t*.5),wobble=Math.sin(t*26)*3
    flight.setAttribute('visibility','visible');flight.setAttribute('transform',`translate(${point.x} ${point.y}) rotate(${angle}) scale(${scale})`)
    body.setAttribute('d',`M22 0 C22 -19 -6 ${-23-wobble} -36 -10 Q-67 ${-3+wobble} -83 0 Q-55 ${6+wobble} -34 11 C-5 ${24+wobble} 20 19 22 0 Z`)
    glint.setAttribute('d',`M13 -8 Q3 -17 -15 -12 M17 -3 Q19 2 16 5`)
    droplets.forEach((g,i)=>{const delay=.045*(i+1),q=t-delay;g.setAttribute('visibility',q>0?'visible':'hidden');if(q<=0)return;const p=flightPoint(q),side=Math.sin(i*3+t*17)*(5+i*2);g.setAttribute('transform',`translate(${p.x} ${p.y+side}) rotate(${angle}) scale(${scale*(.9-i*.08)})`)})
    return {done:false,impact:0}
   }
   if(!impacted){impacted=true;playSound('slimeImpact')}
   svg.dataset.phase='impact';flight.setAttribute('visibility','hidden');droplets.forEach(g=>g.setAttribute('visibility','hidden'))
   const p=clamp(hit/impactMs,0,1),spread=Math.min(1,p/.18),shrink=1-Math.pow(clamp((p-.35)/.65,0,1),1.4)*.96,size=pose.width*.011
   splat.setAttribute('visibility','visible');splat.setAttribute('transform',`translate(${pose.x} ${pose.y+p*pose.height*.07}) scale(${size*(.3+.7*spread)*shrink})`);splat.setAttribute('opacity',String(p<.72?1:(1-p)/.28))
   runs.forEach((g,i)=>g.setAttribute('transform',`translate(0 ${Math.max(0,p-.15)*(12+i*4)}) scale(1 ${.3+Math.min(1,p*2)*.9})`))
   sprays.forEach((g,i)=>{const a=i*Math.PI*2/9+.2,r=pose.width*(.18+.38*Math.min(1,p*2.6)),drop=p*p*30;g.setAttribute('visibility','visible');g.setAttribute('transform',`translate(${pose.x+Math.cos(a)*r} ${pose.y+Math.sin(a)*r+drop}) rotate(${i*35+p*160}) scale(${Math.max(.1,1-p)*pose.width/160})`);g.setAttribute('opacity',String(p<.4?1:Math.max(0,(.9-p)/.5)))})
   return {done:hit>=impactMs,impact:p}
  },
  dispose(){if(disposed)return;disposed=true;svg.remove()},
 }
}
