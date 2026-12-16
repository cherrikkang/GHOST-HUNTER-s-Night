import type {Point} from './geometry'
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
function angle(a:Point,b:Point,c:Point){const ux=a.x-b.x,uy=a.y-b.y,vx=c.x-b.x,vy=c.y-b.y;return Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/(Math.hypot(ux,uy)*Math.hypot(vx,vy)||1))))*180/Math.PI}
/** Only index joints participate: thumb and other fingers are deliberately ignored. */
export function indexExtended(p:Point[],previous=false){if(p.length<21)return false;const pip=angle(p[5]!,p[6]!,p[7]!),dip=angle(p[6]!,p[7]!,p[8]!),reach=distance(p[8]!,p[0]!)/Math.max(.01,distance(p[6]!,p[0]!));return pip>(previous?143:155)&&dip>(previous?140:150)&&reach>(previous?1.08:1.16)}
/** A fresh bend/extend is required after UI, tracking loss or leaving the photo. */
export class DrawingGate{
 folded=false;armed=false
 reset(){this.folded=false;this.armed=false}
 update(extended:boolean,inside:boolean){if(!inside){this.reset();return false}if(!extended){this.folded=true;this.armed=false;return false}if(this.folded)this.armed=true;return this.armed}
}
