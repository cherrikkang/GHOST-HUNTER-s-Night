export type SeparatedArtwork={frameSrc:string;contentSrc:string}

/**
 * Never derives or repaints missing artwork. The supplied full PNG is the safe
 * preview until matching transparent frame/print and liquid layers are supplied.
 */
export class SlushPouch {
  private full=new Image()
  private frame:HTMLImageElement|undefined
  private content:HTMLImageElement|undefined
  private pending:Promise<void>|undefined
  private loaded=false
  private canvas:HTMLCanvasElement
  readonly width=1053
  readonly height=1743
  constructor(canvas:HTMLCanvasElement,artwork?:SeparatedArtwork){
    this.canvas=canvas;canvas.width=this.width;canvas.height=this.height
    this.full.src='/slush/full.png'
    if(artwork){this.frame=new Image();this.content=new Image();this.frame.src=artwork.frameSrc;this.content.src=artwork.contentSrc}
  }
  get canDrain(){return this.loaded&&!!this.frame&&!!this.content}
  load(){
    if(!this.pending)this.pending=Promise.all([this.full.decode(),...(this.frame&&this.content?[this.frame.decode(),this.content.decode()]:[])]).then(()=>{
      if(this.frame&&this.content&&([this.frame,this.content].some(image=>image.naturalWidth!==this.width||image.naturalHeight!==this.height)))throw Error('파우치 레이어는 동일한 1053×1743 좌표여야 합니다.')
      this.loaded=true
    }).catch(error=>{this.pending=undefined;throw error})
    return this.pending
  }
  draw(remaining:number){
    if(!this.loaded)return
    const context=this.canvas.getContext('2d')!,w=this.width,h=this.height
    context.clearRect(0,0,w,h)
    if(!this.canDrain){context.drawImage(this.full,0,0,w,h);return}
    const surface=560+(1-Math.max(0,Math.min(1,remaining)))*1140
    context.save();context.beginPath();context.rect(0,surface,w,h-surface);context.clip();context.drawImage(this.content!,0,0,w,h);context.restore()
    // The whole pouch outline, folds, straw and print remain in this fixed layer.
    context.drawImage(this.frame!,0,0,w,h)
  }
}
