/** Explicitly held pointer motion, measured in visible-pouch units. */
export class DragShake {
  private held=false
  private threshold=30
  private anchorX=0
  private anchorY=0
  private extreme=0
  private direction=0
  private returning=false
  private lastX=0
  private lastY=0
  private travelX=0
  private travelY=0
  private since=0
  begin(x:number,y:number,now:number,threshold:number){
    this.held=true;this.threshold=Math.max(18,threshold);this.lastX=x;this.lastY=y;this.anchor(x,y,now)
  }
  end(){this.held=false;this.direction=0;this.returning=false}
  private anchor(x:number,y:number,now:number){this.anchorX=x;this.anchorY=y;this.extreme=y;this.direction=0;this.returning=false;this.travelX=this.travelY=0;this.since=now}
  move(x:number,y:number,now:number){
    if(!this.held)return false
    this.travelX+=Math.abs(x-this.lastX);this.travelY+=Math.abs(y-this.lastY);this.lastX=x;this.lastY=y
    if(now-this.since>3000||Math.abs(x-this.anchorX)>this.threshold*2){this.anchor(x,y,now);return false}
    if(!this.direction){if(Math.abs(y-this.anchorY)>=this.threshold){this.direction=Math.sign(y-this.anchorY);this.extreme=y}}
    else{
      if(this.direction*(y-this.extreme)>0)this.extreme=y
      if(this.direction*(this.extreme-y)>=this.threshold*.25)this.returning=true
      if(this.returning&&this.direction*(y-this.anchorY)<=this.threshold*.12){
        const drink=now-this.since>=220&&this.travelY>=this.threshold*1.75&&this.travelX<this.travelY*.65
        this.anchor(x,y,now);return drink
      }
    }
    return false
  }
}
