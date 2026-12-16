import type {GhostPose,Point} from './capture-geometry'
import './crystal-shot.css'
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
/** All phases use the existing hunting clock; no independent timers. */
export function createCrystalShot(scene:HTMLElement,pose:GhostPose,id:string,mouth:()=>Point|null){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),uid='crystal-'+crypto.randomUUID()
 const node=(tag:string,attrs:Record<string,string|number>,parent:Element=svg)=>{const e=document.createElementNS(ns,tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,String(v));parent.append(e);return e}
 svg.classList.add('crystal-shot');svg.dataset.ghostId=id;svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`)
 const defs=node('defs',{}),gradient=node('linearGradient',{id:uid,x1:0,y1:0,x2:1,y2:1},defs)
 for(const[offset,color]of [['0%','#fff5ff'],['24%','#ff64d5'],['47%','#97faff'],['68%','#b991ff'],['86%','#ffdef8'],['100%','#f9ffad']])node('stop',{offset:offset!,'stop-color':color!},gradient)
 const bolts=Array.from({length:3},(_,i)=>node('ellipse',{rx:13,ry:6,fill:i===1?'#b767ff':'#ff46cd',stroke:'#ffdcff','stroke-width':1.4}))
 const flash=node('path',{fill:'#fff5c5',stroke:'#ff83e5','stroke-width':2})
 const burst=node('g',{}),stars=Array.from({length:12},(_,i)=>{
  const points=Array.from({length:10},(_,k)=>{const a=k*Math.PI/5-Math.PI/2,r=k%2?.42:1;return `${Math.cos(a)*r},${Math.sin(a)*r}`}).join(' ')
  return node('polygon',{points,fill:i%3===0?'#fff5bd':i%3===1?'#ff74da':'#be91ff',stroke:'#fff','stroke-width':.1},burst)
 })
 const bubble=node('g',{});node('circle',{r:1,fill:`url(#${uid})`,'fill-opacity':.17,stroke:`url(#${uid})`,'stroke-width':.045},bubble)
 node('path',{d:'M-.78 -.24 Q-.48 -.9 .12 -.88 M.74 .12 Q.8 .47 .5 .7',fill:'none',stroke:'#fff','stroke-width':.045,'stroke-linecap':'round',opacity:.9},bubble)
 node('path',{d:'M-.72 -.7 L.28 -.94 L.85 -.28 L.65 .7 L-.25 .95 L-.88 .3 Z M-.72 -.7 L.65 .7 M.28 -.94 L-.25 .95 M-.88 .3 L.85 -.28',fill:'none',stroke:'#ddcaff','stroke-width':.012,opacity:.65},bubble)
 const gem=node('path',{d:'M0 -1 L.65 -.45 L.5 .55 L0 1 L-.5 .55 L-.65 -.45 Z M0 -1 L-.22 -.25 L0 1 L.22 -.25 Z',fill:`url(#${uid})`,stroke:'#fff','stroke-width':.07})
 scene.append(svg);let origin=mouth()??{x:pose.x,y:pose.y},launched=false,disposed=false
 function starShape(cx:number,cy:number,r:number){return Array.from({length:10},(_,i)=>{const a=i*Math.PI/5-Math.PI/2,s=i%2?.4:1;return `${i?'L':'M'}${cx+Math.cos(a)*r*s} ${cy+Math.sin(a)*r*s}`}).join(' ')+'Z'}
 return {update(ms:number){
  if(disposed)return {done:false,scale:1,bounce:0,opacity:1}
  if(!launched){origin=mouth()??origin;if(ms>=100)launched=true}
  svg.dataset.originX=String(origin.x);svg.dataset.originY=String(origin.y)
  const dx=pose.x-origin.x,dy=pose.y-origin.y,len=Math.hypot(dx,dy)||1,p=clamp((ms-100)/300)
  svg.dataset.phase=ms<400?'flight':ms<880?'bubble':ms<1090?'gem':'sparkles'
  bolts.forEach((b,i)=>{const spread=(i-1)*Math.sin(p*Math.PI)*Math.min(30,len*.07),x=origin.x+dx*p-dy/len*spread,y=origin.y+dy*p+dx/len*spread;b.setAttribute('transform',`translate(${x} ${y}) rotate(${Math.atan2(dy,dx)*180/Math.PI}) scale(${1-p*.45})`);b.setAttribute('opacity',ms>=100&&ms<400?'1':'0')})
  flash.setAttribute('d',starShape(origin.x,origin.y,22));flash.setAttribute('opacity',String(ms>=90&&ms<200?1-(ms-90)/110:0))
  const trapped=clamp((ms-400)/480),shrink=clamp((ms-880)/210),radius=Math.max(pose.width,pose.height)*.61
  const pop=ms<480?Math.sin(clamp((ms-400)/80)*Math.PI/2)*1.08:1
  bubble.setAttribute('transform',`translate(${pose.x} ${pose.y}) scale(${Math.max(.001,radius*pop*(1-shrink*.96))}) rotate(${trapped*9})`)
  bubble.setAttribute('opacity',ms>=400&&ms<1060?'1':'0')
  gem.setAttribute('transform',`translate(${pose.x} ${pose.y}) scale(${pose.width*.075*(1-clamp((ms-1080)/170))}) rotate(${(ms-1000)*.15})`);gem.setAttribute('opacity',ms>=1000&&ms<1250?'1':'0')
  stars.forEach((star,i)=>{const finish=ms>=1050,t=finish?clamp((ms-1050)/200):clamp((ms-400)/260),a=i*Math.PI/6+.2,dist=(finish?pose.width*.55:pose.width*.8)*t;star.setAttribute('transform',`translate(${pose.x+Math.cos(a)*dist} ${pose.y+Math.sin(a)*dist}) rotate(${i*31+t*65}) scale(${pose.width*(i<4?.1:.045)*(1-t*.35)})`);star.setAttribute('opacity',String((ms>=400&&ms<660||finish)?1-t:0))})
  const bounce=ms>=400&&ms<880?-Math.abs(Math.sin(trapped*Math.PI*2))*pose.height*.1:0
  const squash=ms>=400&&ms<880?Math.abs(Math.sin(trapped*Math.PI*2))*.13:0
  return {done:ms>=1250,scale:1-shrink*.98,bounce,opacity:ms<1010?1:1-clamp((ms-1010)/70),squash}
 },dispose(){disposed=true;svg.remove()}}
}
