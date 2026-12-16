import { createRobotScanSound } from './robot-scan-sound'
import { AtticRobotMotion } from './attic-robot-motion'
import './attic-robot.css'
/** One decorative PNG with a small whole-body gait, not articulated leg joints. */
export function mountAtticRobot(scene:HTMLElement){
 const events=new AbortController(),motion=matchMedia('(prefers-reduced-motion: reduce)'),walk=new AtticRobotMotion(),id=`robot-${crypto.randomUUID()}`
 const root=document.createElement('div');root.className='attic-robot';root.hidden=true;root.setAttribute('aria-hidden','true')
 root.innerHTML=`<svg class="attic-robot-world" viewBox="0 0 2880 1800" width="2880" height="1800">
  <defs><clipPath id="${id}">
   <path d="M64 7 Q88 -3 108 4 L109 0 Q122 -1 120 9 L124 11 L127 87 L131 104 L118 133 L104 149 L76 142 L52 116 L55 81 L60 43 Z"/>
   <path d="M50 81 L61 92 L48 122 L23 164 L21 175 L13 178 L0 174 L2 167 L8 160 L21 128 L38 94 Z"/>
   <path d="M54 100 L72 102 L75 129 L68 183 L71 197 L65 202 L54 201 L50 194 L54 182 L52 151 L51 132 Z"/>
   <path d="M118 86 L132 95 L144 124 L176 173 L186 185 L181 191 L169 190 L163 182 L161 173 L132 141 L115 116 Z"/>
  </clipPath><filter id="${id}-shadow"><feGaussianBlur stdDeviation="5"/></filter></defs>
  <ellipse class="robot-shadow" fill="#060b06" opacity=".4" filter="url(#${id}-shadow)"/>
  <g class="robot-figure"><svg class="robot-sprite" viewBox="0 0 186 202"><image href="./hunt/attic-robot/source.png" width="186" height="202" clip-path="url(#${id})"/></svg></g>
  <line class="robot-laser-halo" stroke="#a4ff40" stroke-width="5" style="filter:blur(1.5px)" opacity=".12"/>
  <line class="robot-laser-core" stroke="#caff74" stroke-width="1.8" opacity=".78"/>
  <g class="robot-spot"><ellipse rx="28" ry="10" fill="#8eff20" opacity=".13"/><ellipse rx="10" ry="3.7" fill="#b8ff61" opacity=".3"/><ellipse rx="3.5" ry="1.8" fill="#e9ffb7" opacity=".95"/></g>
  <circle class="robot-emitter-glow" r="13" fill="#c8ff5d" opacity="0"/>
 </svg>`
 scene.insertBefore(root,scene.querySelector('.room-capture-layer')??scene.querySelector('.hunt-hud'))
 const world=root.querySelector<SVGSVGElement>('.attic-robot-world')!,figure=root.querySelector<SVGGElement>('.robot-figure')!,sprite=root.querySelector<SVGSVGElement>('.robot-sprite')!,shadow=root.querySelector<SVGEllipseElement>('.robot-shadow')!,spot=root.querySelector<SVGGElement>('.robot-spot')!,lines=[...root.querySelectorAll('line')]
 const sound=createRobotScanSound(events.signal),glow=root.querySelector<SVGCircleElement>('.robot-emitter-glow')!
 const mute=document.createElement('button');mute.className='robot-scan-mute';mute.textContent='탐색음 끄기';mute.hidden=true;mute.type='button';mute.setAttribute('aria-label','로봇 탐색음 음소거');scene.append(mute);mute.addEventListener('click',()=>{const muted=sound.toggle();mute.textContent=muted?'탐색음 켜기':'탐색음 끄기';mute.setAttribute('aria-pressed',String(muted))},{signal:events.signal})
 let played=-1
 let wanted=false,disposed=false,frame=0,last=0
 function resize(){const r=scene.getBoundingClientRect(),scale=Math.max(r.width/2880,r.height/1800);world.style.transform=`translate(${(r.width-2880*scale)/2}px,${(r.height-1800*scale)/2}px) scale(${scale})`}
 function paint(){
  const p=walk.pose(),at=walk.point
  figure.setAttribute('transform',`translate(${at.x} ${at.y+p.bounce}) rotate(${p.angle})`)
  sprite.setAttribute('x',String(-p.width/2));sprite.setAttribute('y',String(-p.height));sprite.setAttribute('width',String(p.width));sprite.setAttribute('height',String(p.height))
  shadow.setAttribute('cx',String(at.x));shadow.setAttribute('cy',String(at.y-4));shadow.setAttribute('rx',String(p.width*.36));shadow.setAttribute('ry',String(p.width*.065))
  for(const line of lines){line.setAttribute('x1',String(p.emitter.x));line.setAttribute('y1',String(p.emitter.y));line.setAttribute('x2',String(p.target.x));line.setAttribute('y2',String(p.target.y))}
  for(const line of lines)line.style.opacity=String(p.strength*(line.classList.contains('robot-laser-halo')?.16:.85))
  spot.style.opacity=String(p.strength)
  glow.setAttribute('cx',String(p.emitter.x));glow.setAttribute('cy',String(p.emitter.y));glow.setAttribute('opacity',String(p.preglow));glow.setAttribute('r',String(10*p.scale))
  if(p.strength>0&&played!==p.scanId){played=p.scanId;if(!motion.matches)sound.play(p.scanRemaining)}
  root.dataset.scan=String(p.scanId);root.dataset.laser=String(p.strength)
  spot.setAttribute('transform',`translate(${p.target.x} ${p.target.y}) scale(${p.scale})`)
  root.dataset.state=walk.moving?'walking':'scanning';root.dataset.x=String(at.x);root.dataset.y=String(at.y)
 }
 function tick(now:number){frame=0;if(!wanted||disposed||document.hidden)return;const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;if(!motion.matches)walk.step(dt);paint();if(!motion.matches)frame=requestAnimationFrame(tick)}
 function start(){cancelAnimationFrame(frame);frame=0;if(!wanted||disposed||document.hidden)return;resize();paint();last=performance.now();frame=requestAnimationFrame(tick)}
 const observer=new ResizeObserver(()=>{if(wanted){resize();paint()}});observer.observe(scene)
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;root.dataset.running='false';sound.stop()}else if(wanted){root.dataset.running=String(!motion.matches);start()}},{signal:events.signal})
 motion.addEventListener('change',start,{signal:events.signal})
 function deactivate(){wanted=false;cancelAnimationFrame(frame);frame=0;root.hidden=true;mute.hidden=true;sound.stop();root.dataset.running='false'}
 return{
  activate(){
   // Never overlay a second robot on the original backdrop with its baked-in prop.
   const background=scene.querySelector<HTMLImageElement>('.hunt-background.is-current')
   if(disposed||wanted||!background?.src.includes('/hunt/attic-clean.png'))return
   wanted=true;root.hidden=false;mute.hidden=false;root.dataset.running=String(!motion.matches);start()},
  deactivate,
  dispose(){disposed=true;deactivate();events.abort();observer.disconnect();mute.remove();root.remove()},
 }
}
