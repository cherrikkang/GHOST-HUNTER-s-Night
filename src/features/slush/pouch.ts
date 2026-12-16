/** Non-destructive composition of the user's empty pouch and liquid PNGs. */
export class SlushPouch {
  private empty=new Image()
  private material=new Image()
  private content=new Image()
  private liquid=document.createElement('canvas')
  private pending:Promise<void>|undefined
  private loaded=false
  private hitAlpha:Uint8ClampedArray|undefined
  private canvas:HTMLCanvasElement
  readonly width=1036
  readonly height=1718
  readonly surfaceTop=575
  readonly surfaceBottom=1660
  constructor(canvas:HTMLCanvasElement){
    this.canvas=canvas;canvas.width=this.width;canvas.height=this.height
    this.empty.src='./slush/empty.png';this.material.src='./slush/material.png';this.content.src='./slush/content.png'
  }
  get canDrain(){return this.loaded}
  contains(u:number,v:number){
    if(!this.hitAlpha||u<0||v<0||u>=1||v>=1)return false
    return this.hitAlpha[(Math.floor(v*this.height)*this.width+Math.floor(u*this.width))]!>40
  }
  load(){
    if(!this.pending)this.pending=Promise.all([this.empty.decode(),this.material.decode(),this.content.decode()]).then(()=>{
      if([this.empty,this.material].some(image=>image.naturalWidth!==this.width||image.naturalHeight!==this.height))throw Error('파우치 외피와 재질의 좌표가 일치하지 않습니다.')
      this.prepare();this.loaded=true
    }).catch(error=>{this.pending=undefined;throw error})
    return this.pending
  }
  private prepare(){
    const w=this.width,h=this.height,original=document.createElement('canvas'),base=document.createElement('canvas'),fixed=document.createElement('canvas')
    for(const canvas of [original,base,fixed,this.liquid]){canvas.width=w;canvas.height=h}
    const emptyCtx=original.getContext('2d',{willReadFrequently:true})!,materialCtx=base.getContext('2d',{willReadFrequently:true})!,maskCtx=fixed.getContext('2d')!,liquidCtx=this.liquid.getContext('2d')!
    emptyCtx.drawImage(this.empty,0,0);materialCtx.drawImage(this.material,0,0)
    const empty=emptyCtx.getImageData(0,0,w,h),material=materialCtx.getImageData(0,0,w,h),mask=maskCtx.createImageData(w,h)
    this.hitAlpha=new Uint8ClampedArray(w*h)
    for(let i=0;i<this.hitAlpha.length;i++)this.hitAlpha[i]=empty.data[i*4+3]!
    // These two same-coordinate exports differ only at the supplied print.
    // Preserve those exact original pixels, plus the original yellow straw.
    for(let i=0;i<empty.data.length;i+=4){
      const a=empty.data,b=material.data,x=(i/4)%w,y=Math.floor(i/4/w)
      const changed=Math.max(Math.abs(a[i]!-b[i]!),Math.abs(a[i+1]!-b[i+1]!),Math.abs(a[i+2]!-b[i+2]!),Math.abs(a[i+3]!-b[i+3]!))>2
      const nearStraw=Math.abs(x-(594-y*.166))<55
      const yellow=a[i]!>150&&a[i+1]!>105&&a[i+2]!<120
      const dark=Math.max(a[i]!,a[i+1]!,a[i+2]!)<100
      mask.data[i]=mask.data[i+1]=mask.data[i+2]=255
      const strawBody=y>5&&y<1634&&Math.abs(x-(594-y*.166))<43
      mask.data[i+3]=changed||strawBody||(nearStraw&&(yellow||dark))?255:0
    }
    maskCtx.putImageData(mask,0,0)
    const source=document.createElement('canvas');source.width=this.content.naturalWidth;source.height=this.content.naturalHeight
    const sourceCtx=source.getContext('2d',{willReadFrequently:true})!;sourceCtx.drawImage(this.content,0,0)
    const pixels=sourceCtx.getImageData(0,0,source.width,source.height).data
    let left=source.width,top=source.height,right=0,bottom=0
    for(let y=0;y<source.height;y++)for(let x=0;x<source.width;x++)if(pixels[(y*source.width+x)*4+3]!>16){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
    if(right<=left||bottom<=top)throw Error('슬러시 내용물 이미지가 비어 있습니다.')
    const scale=850/(right-left+1)
    liquidCtx.drawImage(this.content,93-left*scale,this.surfaceTop-top*scale,this.content.naturalWidth*scale,this.content.naturalHeight*scale)
    // Reapply the original foil shading without changing the source PNGs.
    const shape=document.createElement('canvas');shape.width=w;shape.height=h;shape.getContext('2d')!.drawImage(this.liquid,0,0)
    liquidCtx.globalCompositeOperation='multiply';liquidCtx.drawImage(this.material,0,0)
    liquidCtx.globalCompositeOperation='destination-in';liquidCtx.drawImage(shape,0,0)
    const interior=document.createElement('canvas');interior.width=w;interior.height=h
    const interiorCtx=interior.getContext('2d')!;interiorCtx.fillStyle='white'
    interiorCtx.fill(new Path2D('M65 575 Q525 580 970 580 C978 760 895 890 901 1030 L885 1610 Q883 1650 835 1654 L175 1660 Q130 1650 128 1610 L132 1040 C125 880 85 760 65 575 Z'))
    liquidCtx.globalCompositeOperation='destination-in';liquidCtx.drawImage(interior,0,0)
    liquidCtx.globalCompositeOperation='destination-out';liquidCtx.drawImage(fixed,0,0);liquidCtx.globalCompositeOperation='source-over'
  }
  draw(remaining:number){
    if(!this.loaded)return
    const context=this.canvas.getContext('2d')!,w=this.width,h=this.height
    context.clearRect(0,0,w,h);context.drawImage(this.empty,0,0)
    if(remaining<=.0001)return
    const surface=this.surfaceTop+(1-Math.max(0,Math.min(1,remaining)))*(this.surfaceBottom-this.surfaceTop)
    // Only the liquid is clipped. The entire empty pouch is fixed underneath.
    context.save();context.beginPath();context.rect(0,surface,w,h-surface);context.clip();context.drawImage(this.liquid,0,0);context.restore()
  }
}
