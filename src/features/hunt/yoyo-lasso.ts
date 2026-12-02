import type { GhostPose } from './capture-geometry'
/** Two SVG planes straddle the sprite. The paths grow from a travelling end. */
export function createYoyoLasso(layer:HTMLElement,pose:GhostPose,id:string) {
 const rx=pose.width*.8,ry=pose.height*.72,pad=14,w=2*(rx+pad),h=2*(ry+pad)
 const make=(side:string)=>{
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('yoyo-lasso',`yoyo-lasso-${side}`);svg.dataset.ghostId=id
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`);Object.assign(svg.style,{left:`${pose.x-w/2}px`,top:`${pose.y-h/2}px`,width:`${w}px`,height:`${h}px`})
  const path=document.createElementNS(svg.namespaceURI,'path');svg.append(path);layer.append(svg);return {svg,path}
 }
 const back=make('back'),front=make('front')
 return {
  update(progress:number){
   const end=Math.min(1,progress/.44)*Math.PI*2,shrink=Math.max(.035,1-Math.max(0,(progress-.44)/.56)*.965)
   let rear='',near='',lastRear=false
   for(let i=0;i<=100;i++){
    const angle=-Math.PI/2+end*i/100,x=w/2+Math.cos(angle)*rx*shrink,y=h/2+Math.sin(angle)*ry*shrink
    const behind=Math.sin(angle)<0
    const command=i===0||behind!==lastRear?'M':'L'
    if(behind)rear+=`${command}${x.toFixed(2)},${y.toFixed(2)} `;else near+=`${command}${x.toFixed(2)},${y.toFixed(2)} `
    lastRear=behind
   }
   back.path.setAttribute('d',rear);front.path.setAttribute('d',near)
   const opacity=String(progress>.88?(1-progress)/.12:1);back.svg.style.opacity=front.svg.style.opacity=opacity
  },
  dispose(){back.svg.remove();front.svg.remove()},
 }
}
