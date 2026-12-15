/** Weighted coverage of the original cream alpha only, independent of the surrounding rectangle. */
export class CreamCoverage {
 readonly left:Uint8Array
 readonly width:number
 readonly height:number
 readonly total:number
 private removed=0
 constructor(width:number,height:number,alpha:Uint8Array){this.width=width;this.height=height;this.left=alpha.slice();this.total=alpha.reduce((sum,a)=>sum+a,0)}
 get fraction(){return this.total?this.removed/this.total:1}
 erase(ax:number,ay:number,bx:number,by:number,radius:number){
  const dx=bx-ax,dy=by-ay,length=dx*dx+dy*dy
  for(let y=Math.max(0,Math.floor(Math.min(ay,by)-radius));y<Math.min(this.height,Math.ceil(Math.max(ay,by)+radius));y++)
   for(let x=Math.max(0,Math.floor(Math.min(ax,bx)-radius));x<Math.min(this.width,Math.ceil(Math.max(ax,bx)+radius));x++){
    const t=length?Math.max(0,Math.min(1,((x+.5-ax)*dx+(y+.5-ay)*dy)/length)):0
    if(Math.hypot(x+.5-ax-t*dx,y+.5-ay-t*dy)>radius)continue
    const i=y*this.width+x;this.removed+=this.left[i]!;this.left[i]=0
   }
  return this.fraction
 }
}
