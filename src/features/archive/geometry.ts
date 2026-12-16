import type { HandSide } from './config'
export type Point={x:number;y:number}
export type Detection={points:Point[];side:HandSide;score:number}
export type Pose={x:number;y:number;angle:number;width:number;tip:Point;seen:number;vx:number;vy:number;appeared?:number}
export function coverCrop(vw:number,vh:number,w:number,h:number){
 const scale=Math.max(w/vw,h/vh);return {x:(vw-w/scale)/2,y:(vh-h/scale)/2,w:w/scale,h:h/scale}
}
export function mapPoint(p:Point,vw:number,vh:number,rect:{x:number;y:number;w:number;h:number}):Point{
 const crop=coverCrop(vw,vh,rect.w,rect.h)
 return {x:rect.x+(vw-p.x*vw-crop.x)/crop.w*rect.w,y:rect.y+(p.y*vh-crop.y)/crop.h*rect.h}
}
export function angleLerp(a:number,b:number,k:number){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k}
/** Label + predicted palm association. Never sort by screen x: hands can cross. */
export function associate(detections:Detection[],old:Partial<Record<HandSide,Pose>>,now:number):Partial<Record<HandSide,Detection>>{
 const cost=(d:Detection,s:HandSide)=>{
  const p=old[s],center=d.points[0]!,label=d.side===s?0:4*Math.max(.1,d.score)**2
  const dt=p?Math.min(180,now-p.seen):0
  return label+(p&&now-p.seen<700?Math.hypot(center.x-p.x-p.vx*dt,center.y-p.y-p.vy*dt)*3:0)
 }
 if(detections.length>=2){const [a,b]=detections as [Detection,Detection];return cost(a,'Left')+cost(b,'Right')<=cost(a,'Right')+cost(b,'Left')?{Left:a,Right:b}:{Left:b,Right:a}}
 const d=detections[0];return d?{[cost(d,'Left')<=cost(d,'Right')?'Left':'Right']:d}:{}
}
export class Dwell {
 target='';since=0;latched=false
 update(target:string,now:number,duration:number){
  if(target!==this.target){this.target=target;this.since=now;this.latched=false}
  const progress=target?Math.min(1,(now-this.since)/duration):0
  const fire=progress===1&&!this.latched;if(fire)this.latched=true
  return {progress,fire}
 }
 reset(){this.target='';this.since=0;this.latched=false}
}
