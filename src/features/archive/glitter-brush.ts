import type {Point} from './geometry'
export type GlueColor='lime'|'teal'|'purple'|'pink'
export const glueColors:GlueColor[]=['lime','teal','purple','pink']
const palettes:Record<GlueColor,[string,string,string]>={lime:['#458900','#a5ed1e','#e2ff8a'],teal:['#006c80','#16c7d7','#acffff'],purple:['#512099','#ad4fe7','#ead1ff'],pink:['#950759','#ec20a7','#ffc7ed']}
export type GlueStroke={points:Point[];width:number;color:GlueColor;seed:number}
function random(seed:number){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
function canvas(w:number,h:number){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
/** Texture is baked once per stroke seed and remains fixed during redraw/undo/export. */
export class GlitterBrush{
 readonly committed:HTMLCanvasElement;readonly live:HTMLCanvasElement
 strokes:GlueStroke[]=[];current:GlueStroke|null=null
 private textures=new Map<string,CanvasPattern>();private serial=0;private pending=0
 readonly width:number;readonly height:number
 constructor(width:number,height:number){this.width=width;this.height=height;this.committed=canvas(width,height);this.live=canvas(width,height)}
 private texture(c:CanvasRenderingContext2D,s:GlueStroke){
  const variant=s.seed%8,key=s.color+':'+variant;let pattern=this.textures.get(key);if(pattern)return pattern
  const tile=canvas(192,192),t=tile.getContext('2d')!,rng=random(variant),p=palettes[s.color]
  t.fillStyle=p[1];t.fillRect(0,0,192,192)
  // Dense, fixed reflective flakes; never sampled afresh every animation frame.
  for(let i=0;i<2700;i++){const x=rng()*192,y=rng()*192,r=.35+rng()*1.05;t.globalAlpha=.18+rng()*.55;t.fillStyle=[p[0],p[2],'#fff6db',p[1]][Math.floor(rng()*4)]!;t.beginPath();t.moveTo(x,y-r);t.lineTo(x+r,y);t.lineTo(x,y+r);t.lineTo(x-r,y);t.fill()}
  for(let i=0;i<27;i++){const x=rng()*192,y=rng()*192,r=1.4+rng()*2.4;t.globalAlpha=.85;t.save();t.translate(x,y);t.rotate(rng()*6.28);t.beginPath();for(let n=0;n<6;n++){const a=n*Math.PI/3;t.lineTo(Math.cos(a)*r,Math.sin(a)*r)}t.closePath();t.fillStyle=['#f8f6c4','#a6f6ff','#ffd4ee','#cbb3ff'][i%4]!;t.fill();t.beginPath();t.moveTo(-r,0);t.lineTo(0,-r);t.lineTo(r*.4,0);t.fillStyle='#fff';t.globalAlpha=.5;t.fill();t.restore()}
  pattern=c.createPattern(tile,'repeat')!;this.textures.set(key,pattern);return pattern
 }
 private paint(c:CanvasRenderingContext2D,s:GlueStroke){
  const ps=s.points;if(!ps.length)return;const p=palettes[s.color],path=new Path2D();path.moveTo(ps[0]!.x,ps[0]!.y);if(ps.length===1)path.lineTo(ps[0]!.x+.01,ps[0]!.y);else for(let i=1;i<ps.length;i++)path.lineTo(ps[i]!.x,ps[i]!.y)
  c.save();c.lineJoin='round';c.lineCap='round';c.strokeStyle=p[0];c.lineWidth=s.width;c.stroke(path)
  c.lineWidth=s.width*.88;c.strokeStyle=this.texture(c,s);c.stroke(path)
  // Offset translucent gel core and narrow wet highlight follow the freehand path.
  c.translate(-s.width*.1,-s.width*.14);c.lineWidth=s.width*.34;c.strokeStyle=p[2]+'60';c.stroke(path)
  c.translate(-s.width*.04,-s.width*.05);c.lineWidth=Math.max(1.2,s.width*.055);c.strokeStyle='#ffffffb0';c.stroke(path);c.restore()
 }
 begin(point:Point,width:number,color:GlueColor){if(this.current)return;this.current={points:[{...point}],width,color,seed:++this.serial*173+937};this.redrawLive()}
 move(point:Point){const s=this.current;if(!s)return;const p=s.points.at(-1)!;if(Math.hypot(point.x-p.x,point.y-p.y)<Math.max(1,s.width*.045))return;s.points.push({...point});if(!this.pending)this.pending=requestAnimationFrame(()=>{this.pending=0;this.redrawLive()})}
 private redrawLive(){const c=this.live.getContext('2d')!;c.clearRect(0,0,this.width,this.height);if(this.current)this.paint(c,this.current)}
 end(){cancelAnimationFrame(this.pending);this.pending=0;if(!this.current)return;this.strokes.push(this.current);this.paint(this.committed.getContext('2d')!,this.current);this.current=null;this.live.getContext('2d')!.clearRect(0,0,this.width,this.height)}
 undo(){this.end();this.strokes.pop();const c=this.committed.getContext('2d')!;c.clearRect(0,0,this.width,this.height);for(const s of this.strokes)this.paint(c,s)}
 clear(){cancelAnimationFrame(this.pending);this.pending=0;this.current=null;this.strokes=[];this.textures.clear();for(const c of [this.committed,this.live])c.getContext('2d')!.clearRect(0,0,this.width,this.height)}
 draw(c:CanvasRenderingContext2D){c.drawImage(this.committed,0,0);c.drawImage(this.live,0,0)}
}
