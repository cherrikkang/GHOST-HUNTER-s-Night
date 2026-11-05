export function mountCardMotion(scene:HTMLElement,object:HTMLElement){
  const abort=new AbortController(),signal=abort.signal,reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let targetX=0,targetY=0,targetLight=0,x=0,y=0,light=0,frame=0,last=0
  function draw(now:number){
    frame=0
    const dt=last?Math.min(64,now-last):16;last=now
    const blend=1-Math.exp(-dt/155)
    x+=(targetX-x)*blend;y+=(targetY-y)*blend;light+=(targetLight-light)*blend
    object.style.setProperty('--rotate-x',`${-y*4}deg`)
    object.style.setProperty('--rotate-y',`${x*4}deg`)
    object.style.setProperty('--light-x',`${50+x*28}%`)
    object.style.setProperty('--light-y',`${50+y*28}%`)
    object.style.setProperty('--light-opacity',String(light*.035))
    object.style.setProperty('--shadow-x',`${x*4}px`)
    object.style.setProperty('--shadow-y',`${y*2}px`)
    if(Math.abs(targetX-x)+Math.abs(targetY-y)+Math.abs(targetLight-light)>.001)frame=requestAnimationFrame(draw)
  }
  function start(){if(!frame){last=0;frame=requestAnimationFrame(draw)}}
  function reset(){targetX=targetY=targetLight=0;start()}
  scene.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch'||reduced.matches)return
    const rect=scene.getBoundingClientRect()
    targetX=Math.max(-1,Math.min(1,(event.clientX-rect.left)/rect.width*2-1))
    targetY=Math.max(-1,Math.min(1,(event.clientY-rect.top)/rect.height*2-1))
    targetLight=1;start()
  },{signal})
  scene.addEventListener('pointerleave',reset,{signal});scene.addEventListener('pointercancel',reset,{signal});window.addEventListener('blur',reset,{signal})
  reduced.addEventListener('change',()=>{if(reduced.matches){targetX=targetY=targetLight=x=y=light=0;start()}},{signal})
  return ()=>{abort.abort();cancelAnimationFrame(frame)}
}
