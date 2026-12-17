import type { HandSide } from './config'
export type Point={x:number;y:number}
export type Detection={points:Point[];side:HandSide;score:number}
export type Pose={x:number;y:number;angle:number;width:number;tip:Point;seen:number;vx:number;vy:number;appeared?:number}
export const handSlots = {
 Left: ['Left', 'Left2'],
 Right: ['Right', 'Right2'],
} as const
export type HandSlot = (typeof handSlots)[HandSide][number]
export type TrackedHands = Partial<Record<HandSlot, Detection>>
export type WristTrack = Point & { seen: number; vx: number; vy: number }
export function coverCrop(vw:number,vh:number,w:number,h:number){
 const scale=Math.max(w/vw,h/vh);return {x:(vw-w/scale)/2,y:(vh-h/scale)/2,w:w/scale,h:h/scale}
}
export function mapPoint(p:Point,vw:number,vh:number,rect:{x:number;y:number;w:number;h:number}):Point{
 const crop=coverCrop(vw,vh,rect.w,rect.h)
 return {x:rect.x+(vw-p.x*vw-crop.x)/crop.w*rect.w,y:rect.y+(p.y*vh-crop.y)/crop.h*rect.h}
}
export function angleLerp(a:number,b:number,k:number){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k}
/** Aim the working end away from the centre of the mirrored photo, while keeping
 * the original grip on the palm. Equipment identity remains tied to handedness. */
export function outwardWeaponTransform(x:number,centerX:number,wristAngle:number,
 grip:[number,number],end:[number,number],aspect:number){
 const outward=x<centerX?-1:1
 const dx=end[0]-grip[0],dy=(end[1]-grip[1])*aspect
 const mirror=(dx<0?-1:1)===outward?1:-1
 const tilt=Math.max(-.22,Math.min(.22,Math.atan2(Math.sin(wristAngle),Math.cos(wristAngle))))
 const target=outward===-1?-Math.PI+.55+tilt:-.55+tilt
 return {mirror,angle:target-Math.atan2(dy,dx*mirror)}
}
/** Match the two hands of each handedness by predicted wrist position. */
export function associate(detections:Detection[],old:Partial<Record<HandSlot,WristTrack>>,now:number):TrackedHands{
 const assigned: TrackedHands = {}
 const cost = (hand: Detection, slot: HandSlot) => {
  const previous = old[slot]
  if (!previous || now - previous.seen >= 550) return .24
  const dt = Math.min(180, now - previous.seen)
  const wrist = hand.points[0]!
  return Math.hypot(wrist.x - previous.x - previous.vx * dt, wrist.y - previous.y - previous.vy * dt)
 }
 for (const side of ['Left', 'Right'] as const) {
  const [first, second] = handSlots[side]
  const [a, b] = detections.filter(hand => hand.side === side && hand.points.length >= 21)
  if (!a) continue
  if (!b) {
   const aTrack = old[first], bTrack = old[second]
   const firstActive = !!aTrack && now - aTrack.seen < 550
   const secondActive = !!bTrack && now - bTrack.seen < 550
   const slot = firstActive === secondActive
    ? (cost(a, first) <= cost(a, second) ? first : second)
    : (firstActive ? first : second)
   assigned[slot] = a
   continue
  }
  const direct = cost(a, first) + cost(b, second) <= cost(a, second) + cost(b, first)
  assigned[first] = direct ? a : b
  assigned[second] = direct ? b : a
 }
 return assigned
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
