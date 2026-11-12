export type Point = { x: number; y: number }
export type Box = { left: number; top: number; right: number; bottom: number }
export type GhostPose = { x: number; y: number; width: number; height: number; rotation: number; flip: number }

/** Inverse of translate → rotate → mirror, retaining the PNG's original margins. */
export function spritePoint(point: Point, ghost: GhostPose): Point {
  const dx=point.x-ghost.x, dy=point.y-ghost.y
  const c=Math.cos(ghost.rotation), s=Math.sin(ghost.rotation)
  return { x:((c*dx+s*dy)*ghost.flip/ghost.width+.5), y:((-s*dx+c*dy)/ghost.height+.5) }
}
export function opaqueAt(point: Point, ghost: GhostPose, alpha: Uint8Array, width: number, height: number) {
  const local=spritePoint(point,ghost)
  if(local.x<0||local.x>=1||local.y<0||local.y>=1)return false
  return alpha[Math.floor(local.y*height)*width+Math.floor(local.x*width)]!>=80
}
export function ghostBounds(ghost: GhostPose, margin=10): Box {
  const c=Math.abs(Math.cos(ghost.rotation)), s=Math.abs(Math.sin(ghost.rotation))
  const rx=(ghost.width*c+ghost.height*s)/2+margin, ry=(ghost.width*s+ghost.height*c)/2+margin
  return {left:ghost.x-rx,right:ghost.x+rx,top:ghost.y-ry,bottom:ghost.y+ry}
}
export function overlaps(a:Box,b:Box){return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top}

/** Same cover crop as a virtual mirrored camera, although video itself stays hidden. */
export function mirroredPoint(point:Point, viewWidth:number,viewHeight:number,videoWidth:number,videoHeight:number):Point {
  const scale=Math.max(viewWidth/videoWidth,viewHeight/videoHeight)
  return {x:(1-point.x)*videoWidth*scale-(videoWidth*scale-viewWidth)/2,y:point.y*videoHeight*scale-(videoHeight*scale-viewHeight)/2}
}
