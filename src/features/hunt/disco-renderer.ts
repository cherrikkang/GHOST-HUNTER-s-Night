type Canvas = HTMLCanvasElement | OffscreenCanvas

export type DiscoViewport = {
  width: number
  height: number
  dpr: number
  sceneWidth: number
  sceneHeight: number
  offsetX: number
  offsetY: number
  origin: { x: number; y: number }
}
export type DiscoMessage =
  | { type: 'init'; light: OffscreenCanvas }
  | { type: 'resize'; viewport: DiscoViewport }
  | { type: 'paint'; phase: number }
  | { type: 'clear' }

const colors=['255,105,201','106,215,255','180,255,107','255,232,107']
const starColors = colors.map(color => `rgb(${color})`)

/** Identical drawing commands for transferred canvases and the fallback. */
function context(canvas: Canvas) {
 const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
 if (!ctx) throw Error('Disco canvas unavailable')
 return ctx
}

export function createDiscoSphere(surface: HTMLCanvasElement) {
 const sphere = context(surface)
 const pixels = sphere.createImageData(192, 192)
 let source: ImageData | undefined
 // The sphere's projection is static. Precompute it once, in double precision,
 // retaining the exact original sampling and rounding for every output pixel.
 const projection:{i:number;longitude:number;extent:number;row:number}[]=[]
 for(let y=0;y<192;y++){
  const ny=(y+.5-96)/96,extent=Math.sqrt(Math.max(0,1-ny*ny)),row=Math.round(301+ny*154)*382
  for(let x=0;x<192;x++){
   const nx=(x+.5-96)/96,i=(y*192+x)*4
   if(nx*nx+ny*ny>1)continue
   projection.push({i,longitude:Math.asin(Math.max(-1,Math.min(1,nx/Math.max(extent,.001)))),extent,row})
   pixels.data[i+3]=255
  }
 }
 function paintSurface(t:number){
  if(!source)return
  for(const {i,longitude,extent,row} of projection){
   const u=((longitude/Math.PI+.5+t/(Math.PI*2))%1+1)%1
   const sx=Math.round(171+((u*2)-1)*150*extent),si=(row+Math.max(0,Math.min(381,sx)))*4
   pixels.data[i]=source.data[si]!;pixels.data[i+1]=source.data[si+1]!;pixels.data[i+2]=source.data[si+2]!
  }
  sphere.putImageData(pixels,0,0)
 }
 return { setTexture(image: ImageData) { source = image }, paint: paintSurface }
}

/** The light paths, gradients, blur and compositing are shared with the fallback. */
export function createDiscoLights(light: Canvas) {
 const ctx = context(light)
 let viewport: DiscoViewport | undefined
 function star(x:number,y:number,size:number,flat:number,angle:number,color:string,alpha:number){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(1,flat);ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=17;ctx.filter='blur(2.2px)';ctx.beginPath()
  for(let k=0;k<10;k++){const a=k*Math.PI/5-Math.PI/2,r=k%2?size*.49:size;const px=Math.cos(a)*r,py=Math.sin(a)*r;k?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.closePath();ctx.fill();ctx.restore()
 }
 function paint(t:number){
  if (!viewport) return
  const { origin, sceneWidth, sceneHeight, offsetX, offsetY } = viewport
  ctx.clearRect(0,0,viewport.width,viewport.height)
  // Local cones retain the texture beneath them; no full-screen color wash.
  for(let i=0;i<5;i++){
   const a=t*.63+i*1.26,ex=offsetX+sceneWidth*(.5+Math.sin(a)*.49),ey=offsetY+sceneHeight*(.64+Math.cos(a*.81+i)*.23),spread=sceneWidth*(.045+.015*Math.sin(a+i))
   const g=ctx.createLinearGradient(origin.x,origin.y,ex,ey);g.addColorStop(0,`rgba(${colors[i%4]},.19)`);g.addColorStop(.55,`rgba(${colors[i%4]},.085)`);g.addColorStop(1,`rgba(${colors[i%4]},0)`)
   ctx.save();ctx.filter='blur(12px)';ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(origin.x-3,origin.y);ctx.lineTo(ex-spread,ey);ctx.quadraticCurveTo(ex,ey+spread*.3,ex+spread,ey);ctx.closePath();ctx.fill();ctx.restore()
  }
  for(let i=0;i<30;i++){
   const floor=i>=14,p=i*2.39996,a=t*(.32+(i%5)*.065)+p
   const x=offsetX+sceneWidth*(.5+.42*Math.sin(a)),y=offsetY+sceneHeight*(floor?.72+.16*Math.sin(a*.73+p):.28+.18*Math.sin(a*.57+p))
   const pulse=.5+.5*Math.sin(t*(.9+(i%4)*.2)+p),size=sceneWidth*(.011+.005*pulse)*(floor?1.5:1)
   star(x,y,size,floor?.29:.91,floor?-.2+Math.sin(a)*.13:Math.sin(a)*.25,starColors[i%4]!, .2+.23*pulse)
  }
 }

 return {
  supportsFilters: 'filter' in ctx,
  resize(next: DiscoViewport) {
   viewport = next
   const width = Math.round(next.width * next.dpr)
   const height = Math.round(next.height * next.dpr)
   if (light.width !== width || light.height !== height) {
    light.width = width
    light.height = height
   }
   ctx.setTransform(next.dpr, 0, 0, next.dpr, 0, 0)
  },
  paint,
  clear() { if (viewport) ctx.clearRect(0, 0, viewport.width, viewport.height) },
 }
}
