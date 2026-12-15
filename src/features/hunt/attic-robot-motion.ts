export type FloorPoint={x:number;y:number}
/** Foot centers: a conservative convex patch within the clear rug, inset from
 * the front chair, tent and right-hand table. Coordinates match the 2880×1800 art. */
export const ROBOT_FLOOR:readonly FloorPoint[]=[{x:1090,y:1215},{x:1260,y:1175},{x:1390,y:1215},{x:1420,y:1320},{x:1260,y:1360},{x:1130,y:1300}]
export function insideRobotFloor(p:FloorPoint){
 let sign=0
 for(let i=0;i<ROBOT_FLOOR.length;i++){
  const a=ROBOT_FLOOR[i]!,b=ROBOT_FLOOR[(i+1)%ROBOT_FLOOR.length]!,cross=(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
  if(Math.abs(cross)<.00001)continue
  if(sign&&Math.sign(cross)!==sign)return false
  sign=Math.sign(cross)
 }
 return true
}
export function floorRay(from:FloorPoint,to:FloorPoint){
 if(insideRobotFloor(to))return to
 let lo=0,hi=1
 for(let i=0;i<24;i++){const t=(lo+hi)/2,p={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t};if(insideRobotFloor(p))lo=t;else hi=t}
 const t=lo*.96
 return{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t}
}
export class AtticRobotMotion{
 point:FloorPoint={x:1200,y:1260}
 direction:FloorPoint={x:1,y:0}
 moving=false
 private from={...this.point}
 private to={...this.point}
 private elapsed=0
 private duration=1.1
 clock=0
 private random:()=>number
 constructor(random:()=>number=Math.random){this.random=random}
 step(dt:number){
  this.clock+=dt;this.elapsed+=dt
  if(this.elapsed>=this.duration){
   if(this.moving){this.point={...this.to};this.moving=false;this.duration=.65+this.random()*1.1}
   else{
    const angle=this.random()*Math.PI*2,distance=75+this.random()*95
    let target=floorRay(this.point,{x:this.point.x+Math.cos(angle)*distance,y:this.point.y+Math.sin(angle)*distance})
    // Turn inward if a proposed short step runs into the walkable boundary.
    if(Math.hypot(target.x-this.point.x,target.y-this.point.y)<40)target={x:1200+this.random()*100,y:1240+this.random()*40}
    this.from={...this.point};this.to=target;const length=Math.hypot(target.x-this.point.x,target.y-this.point.y)
    this.direction={x:(target.x-this.point.x)/Math.max(1,length),y:(target.y-this.point.y)/Math.max(1,length)}
    this.duration=Math.max(.32,length/(240+this.random()*80));this.moving=true
   }
   this.elapsed=0
  }
  if(this.moving){const t=Math.min(1,this.elapsed/this.duration),e=.5-Math.cos(t*Math.PI)/2;this.point={x:this.from.x+(this.to.x-this.from.x)*e,y:this.from.y+(this.to.y-this.from.y)*e}}
 }
 pose(){
  const scale=.92+(this.point.y-1175)/(1360-1175)*.16,beat=this.clock*Math.PI*2/ .115
  const bounce=this.moving?-Math.abs(Math.sin(beat))*4:Math.sin(this.clock*2)*.6
  const angle=this.moving?this.direction.x*2+Math.sin(beat)*1.3:Math.sin(this.clock*1.8)*.65
  const width=250*scale,height=width*202/186,a=angle*Math.PI/180
  // The original green emitter is at source pixel (109,39); apply precisely
  // the same foot-anchored scale, bounce and rotation as the single PNG.
  const lx=(109/186-.5)*width,ly=(39/202-1)*height
  const emitter={x:this.point.x+lx*Math.cos(a)-ly*Math.sin(a),y:this.point.y+bounce+lx*Math.sin(a)+ly*Math.cos(a)}
  // A 250 ms emitter preglow precedes one 1.8 s left-to-right sweep.
  const cycle=3.3,phase=this.clock%cycle,sweep=Math.max(0,Math.min(1,(phase-.25)/1.8))
  const strength=phase<.25?0:phase<.4?(phase-.25)/.15:phase<1.85?1:phase<2.05?(2.05-phase)/.2:0
  const preglow=phase<.25?Math.sin(phase/.25*Math.PI)*.55:strength*.3
  const target=floorRay(this.point,{x:this.point.x-115+230*sweep,y:this.point.y+65})
  return{width,height,bounce,angle,scale,emitter,target,strength,preglow,scanId:Math.floor(this.clock/cycle),scanRemaining:Math.max(0,2.05-phase)}
 }
}
