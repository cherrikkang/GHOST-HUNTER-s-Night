export type Landmark={x:number;y:number;z:number}
export type HandSample={points:Landmark[];world:Landmark[];side:string;timestamp:number;width:number;height:number}
const dist=(a:Landmark,b:Landmark)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
function angle(a:Landmark,b:Landmark,c:Landmark){
  const u={x:a.x-b.x,y:a.y-b.y,z:a.z-b.z},v={x:c.x-b.x,y:c.y-b.y,z:c.z-b.z}
  return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y+u.z*v.z)/(Math.hypot(u.x,u.y,u.z)*Math.hypot(v.x,v.y,v.z)||1))))*180/Math.PI
}
export function isFist(p:Landmark[]){
  if(p.length!==21||p.some(v=>![v.x,v.y,v.z].every(Number.isFinite)))return false
  const scale=dist(p[0]!,p[9]!);if(scale<.00001)return false
  return [5,9,13,17].every(m=>angle(p[m]!,p[m+1]!,p[m+2]!)<148&&(dist(p[m+3]!,p[m]!)<scale*.95||dist(p[0]!,p[m+3]!)<dist(p[0]!,p[m+1]!)*1.1))
}

/** A full out-and-back vertical cycle, measured in palm-size units. */
export class DrinkingMotion {
  private last: {x:number;y:number;scale:number;time:number;side:string}|undefined
  private stableSince=-1
  private x=0;private y=0;private anchorX=0;private anchorY=0;private extreme=0
  private direction=0;private returning=false;private startTime=0;private travelX=0;private travelY=0
  private calibrated=false
  reset(){this.last=undefined;this.stableSince=-1;this.calibrated=false;this.reanchor(0)}
  private reanchor(now:number){this.anchorX=this.x;this.anchorY=this.y;this.extreme=this.y;this.direction=0;this.returning=false;this.startTime=now;this.travelX=this.travelY=0}
  update(sample:HandSample):{drink:boolean;fist:boolean}{
    if(!isFist(sample.world)||sample.points.length!==21){this.reset();return{drink:false,fist:false}}
    const {points:p,timestamp:now,width,height,side}=sample
    const x=[0,5,9,13,17].reduce((s,i)=>s+p[i]!.x,0)/5*width,y=[0,5,9,13,17].reduce((s,i)=>s+p[i]!.y,0)/5*height
    const palm=Math.hypot((p[0]!.x-p[9]!.x)*width,(p[0]!.y-p[9]!.y)*height)
    if(!Number.isFinite(x+y+palm)||palm<8){this.reset();return{drink:false,fist:false}}
    const old=this.last
    if(!old||now-old.time>250||now<=old.time||side!==old.side||palm/old.scale>1.6||palm/old.scale<.625||Math.hypot(x-old.x,y-old.y)>old.scale*3){
      this.reset();this.stableSince=now;this.last={x,y,scale:palm,time:now,side};this.x=this.y=0;this.reanchor(now);return{drink:false,fist:true}
    }
    const blend=1-Math.exp(-(now-old.time)/45),smoothX=old.x+(x-old.x)*blend,smoothY=old.y+(y-old.y)*blend
    const dx=(smoothX-old.x)/((palm+old.scale)/2),dy=(smoothY-old.y)/((palm+old.scale)/2)
    this.last={x:smoothX,y:smoothY,scale:palm,time:now,side};this.x+=dx;this.y+=dy
    if(now-this.stableSince<120){this.reanchor(now);return{drink:false,fist:true}}
    this.travelX+=Math.abs(dx);this.travelY+=Math.abs(dy)
    if(now-this.startTime>2400||Math.abs(this.x-this.anchorX)>.85){this.reanchor(now);return{drink:false,fist:true}}
    if(!this.direction){
      if(Math.abs(this.y-this.anchorY)>=.65){this.direction=Math.sign(this.y-this.anchorY);this.extreme=this.y}
    }else{
      if(this.direction*(this.y-this.extreme)>0)this.extreme=this.y
      if(this.direction*(this.extreme-this.y)>.2){
        if(!this.calibrated){
          this.calibrated=true;this.anchorX=this.x;this.anchorY=this.extreme;this.direction=-this.direction;this.extreme=this.y;this.startTime=now;this.travelX=0;this.travelY=Math.abs(this.y-this.anchorY)
          return{drink:false,fist:true}
        }
        this.returning=true
      }
      if(this.returning&&this.direction*(this.y-this.anchorY)<=.12){
        const drink=now-this.startTime>=320&&this.travelY>=1.05&&this.travelX<this.travelY*.6&&Math.abs(this.x-this.anchorX)<.6
        this.reanchor(now);return{drink,fist:true}
      }
    }
    return{drink:false,fist:true}
  }
}
