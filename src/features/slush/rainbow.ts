/** An opaque rainbow only inside the smoothed person mask; background stays live. */
export class RainbowSilhouette {
 private mask=document.createElement('canvas')
 private context=this.mask.getContext('2d')!
 private previous:Float32Array|undefined
 private width=0
 private height=0
 private canvas:HTMLCanvasElement
 private output:CanvasRenderingContext2D
 constructor(canvas:HTMLCanvasElement){this.canvas=canvas;this.output=canvas.getContext('2d')!}
 reset(){this.previous=undefined;this.width=this.height=0;this.output.clearRect(0,0,this.canvas.width,this.canvas.height)}
 accept(values:Float32Array,width:number,height:number){
  if(width!==this.width||height!==this.height){this.width=width;this.height=height;this.mask.width=width;this.mask.height=height;this.previous=undefined}
  const image=this.context.createImageData(width,height)
  const smooth=new Float32Array(values.length)
  for(let i=0;i<values.length;i++){
   const value=this.previous?values[i]!*.72+this.previous[i]!*.28:values[i]!
   smooth[i]=value
   const t=Math.max(0,Math.min(1,(value-.28)/.44))
   image.data[i*4]=image.data[i*4+1]=image.data[i*4+2]=255
   image.data[i*4+3]=Math.round(t*t*(3-2*t)*255)
  }
  this.previous=smooth;this.context.putImageData(image,0,0)
 }
 draw(elapsed:number){
  const ctx=this.output,w=this.canvas.width,h=this.canvas.height
  ctx.clearRect(0,0,w,h);if(!this.previous)return
  ctx.save()
  ctx.filter='blur(1px)';ctx.drawImage(this.mask,0,0,w,h);ctx.filter='none'
  ctx.globalCompositeOperation='source-in'
  const gradient=ctx.createRadialGradient(w*.5,h*.6,0,w*.5,h*.6,w*.9)
  const colors=['#ff414c','#ff9b24','#f9ff2e','#97ff38','#37f3b5','#13dcff','#7073ff','#aa3aff','#ff42b7','#ff414c']
  const phase=(elapsed/1900)%1
  for(let i=0;i<=60;i++){const index=((i/60*2.1-phase)%1+1)%1*(colors.length-1),a=Math.floor(index),f=index-a
   // Interpolated color stops give visible, flowing concentric bands.
   const c1=colors[a]!,c2=colors[a+1]!
   const color=[1,3,5].map(offset=>Math.round(parseInt(c1.slice(offset,offset+2),16)*(1-f)+parseInt(c2.slice(offset,offset+2),16)*f))
   gradient.addColorStop(i/60,`rgb(${color.join(',')})`)
  }
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);ctx.restore()
 }
}
