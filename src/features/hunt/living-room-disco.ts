import { discoProgress } from './progress'
import './living-room-disco.css'
import DiscoWorker from './disco-renderer.worker?worker'
import { createDiscoLights, createDiscoSphere, type DiscoMessage, type DiscoViewport } from './disco-renderer'
/** PNG surface reprojection, not rotation of the hanger or whole photograph. */
export function mountLivingRoomDisco(scene:HTMLElement,onPlay:()=>void=()=>{}){
 const events=new AbortController(),motion=matchMedia('(prefers-reduced-motion: reduce)')
 const root=document.createElement('div');root.className='living-disco';root.hidden=true;root.setAttribute('aria-hidden','true')
 root.innerHTML=`<canvas class="disco-light"></canvas>
  <div class="disco-object"><img class="disco-hanger" src="./disco/ball.png" alt="" draggable="false" /><div class="disco-sphere"><canvas width="192" height="192"></canvas></div></div>
  <div class="disco-dj"><button class="disco-dj-trigger" type="button" aria-label="디스코 리듬게임 시작"></button>
   <img class="disco-dj-ghost" src="./disco/dj-ghost.png" width="410" height="386" alt="" draggable="false" />
   <img class="disco-dj-booth" src="./disco/booth.png" width="580" height="405" alt="" draggable="false" />
   <img class="disco-dj-ghost disco-dj-hand disco-dj-hand--left" src="./disco/dj-ghost.png" width="410" height="386" alt="" draggable="false" />
   <img class="disco-dj-ghost disco-dj-hand disco-dj-hand--right" src="./disco/dj-ghost.png" width="410" height="386" alt="" draggable="false" />
  </div>`
 scene.insertBefore(root,scene.querySelector('.room-capture-layer')??scene.querySelector('.hunt-hud'))
 root.querySelector('button')!.addEventListener('click',()=>{if(!discoProgress.captured)onPlay()},{signal:events.signal})
 let light = root.querySelector<HTMLCanvasElement>('.disco-light')!
 const surface = root.querySelector<HTMLCanvasElement>('.disco-sphere canvas')!
 const image = root.querySelector<HTMLImageElement>('.disco-hanger')!
 let renderer: ReturnType<typeof createDiscoLights> | undefined
 let worker: Worker | undefined
 let viewport: DiscoViewport | undefined
 let sphere: ReturnType<typeof createDiscoSphere> | undefined
 let texturePromise: Promise<void> | undefined
 let pendingPaint: number | undefined, paintingPhase: number | undefined
 let transferred = false
 let gaming=false,wanted=false,disposed=false,frame=0,last=0,phase=0

 function loadTexture() {
  return texturePromise ??= image.decode().then(() => {
   if (disposed) return
   const canvas = document.createElement('canvas')
   canvas.width = 382
   canvas.height = 475
   const texture = canvas.getContext('2d')!
   texture.drawImage(image, 0, 0, 382, 475)
   sphere ??= createDiscoSphere(surface)
   sphere.setTexture(texture.getImageData(0, 0, 382, 475))
   if (wanted && !gaming && !document.hidden) paint(phase)
  }).catch(() => {
   root.dataset.assetError = 'true'
   texturePromise = undefined
  })
 }

 function send(message: DiscoMessage, transfer: Transferable[] = []) {
  worker?.postMessage(message, transfer)
 }

 function fallback() {
  worker?.terminate()
  worker = undefined
  paintingPhase = undefined
  pendingPaint = undefined
  if (transferred) {
   const freshLight = light.cloneNode() as HTMLCanvasElement
   light.replaceWith(freshLight)
   light = freshLight
   transferred = false
  }
  renderer = createDiscoLights(light)
  if (viewport) renderer.resize(viewport)
  if (wanted && !gaming && !document.hidden) paint(phase)
 }

 function initializeRenderer() {
  if (worker || renderer) return
  if (typeof light.transferControlToOffscreen === 'function') {
   try {
    worker = new DiscoWorker()
    const active = worker
    worker.onmessage = ({ data }) => {
     if (worker !== active || disposed) return
     if (data === 'unsupported') { fallback(); return }
     if (data !== 'painted') return
     if (paintingPhase !== undefined && wanted && !gaming && !document.hidden) sphere?.paint(paintingPhase)
     paintingPhase = undefined
     if (pendingPaint !== undefined && wanted && !gaming && !document.hidden) paint(pendingPaint)
    }
    worker.onerror = () => { if (worker === active && !disposed) fallback() }
    const offscreenLight = light.transferControlToOffscreen()
    transferred = true
    send({ type:'init', light:offscreenLight }, [offscreenLight])
    return
   } catch { /* The same renderer stays available on the main thread. */ }
  }
  fallback()
 }

 function paint(value: number) {
  if (renderer) { renderer.paint(value); sphere?.paint(value); return }
  if (paintingPhase !== undefined) { pendingPaint = value; return }
  pendingPaint = undefined
  paintingPhase = value
  send({ type:'paint', phase:value })
 }

 function clear() {
  pendingPaint = undefined
  if (worker) send({ type:'clear' })
  else renderer?.clear()
 }

 function resize(){
  const widthPx = innerWidth, heightPx = innerHeight
  const dpr = Math.min(devicePixelRatio || 1, 1.5)
  if (viewport?.width === widthPx && viewport.height === heightPx && viewport.dpr === dpr) return
  const scale=Math.max(widthPx/2880,heightPx/1800),sceneWidth=2880*scale,sceneHeight=1800*scale
  const offsetX=(widthPx-sceneWidth)/2,offsetY=(heightPx-sceneHeight)/2
  const width=Math.min(sceneWidth*.125,widthPx*.23,250)
  root.style.setProperty('--disco-width',width+'px')
  const origin={x:widthPx/2,y:(widthPx/heightPx<.8?120:32)+width*301/382}
  viewport = { width:widthPx, height:heightPx, dpr, sceneWidth, sceneHeight, offsetX, offsetY, origin }
  if (worker) send({ type:'resize', viewport })
  else renderer?.resize(viewport)
  // Anchor to the same cover-scaled room as the furniture. On narrow screens,
  // keep the entire pair visible, preserving all coordinates inside the group.
  const djWidth=Math.min(sceneWidth*.203,innerWidth*.44,innerHeight*.47)
  const djHeight=djWidth*700/580,margin=innerWidth*.025
  const left=Math.max(margin,Math.min(offsetX+sceneWidth*.595,innerWidth-djWidth-margin))
  const top=Math.max(innerHeight*(innerWidth/innerHeight<.8?.43:.28),Math.min(offsetY+sceneHeight*.294,innerHeight*.82-djHeight))
  root.style.setProperty('--dj-width',djWidth+'px')
  root.style.setProperty('--dj-left',left+'px')
  root.style.setProperty('--dj-top',top+'px')
  root.style.setProperty('--dj-bounce',Math.min(12,djWidth/429*10)+'px')
 }
 function tick(now:number){
  frame=0;if(gaming||!wanted||disposed||document.hidden||motion.matches)return
  if(now-last>=33){phase+=(now-last<200?now-last:33)/12000*Math.PI*2;last=now;paint(phase)}
  frame=requestAnimationFrame(tick)
 }
 function start(){cancelAnimationFrame(frame);frame=0;if(gaming||!wanted||disposed||document.hidden)return;resize();paint(phase);last=performance.now();if(!motion.matches)frame=requestAnimationFrame(tick)}
 function deactivate(){wanted=false;cancelAnimationFrame(frame);frame=0;root.hidden=true;clear();root.dataset.running='false'}
 window.addEventListener('resize',()=>{if(wanted)start()},{signal:events.signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;pendingPaint=undefined}else start()},{signal:events.signal})
 motion.addEventListener('change',start,{signal:events.signal})
 function refresh(){root.dataset.captured=String(discoProgress.captured);root.querySelector<HTMLButtonElement>('button')!.disabled=discoProgress.captured}
 refresh()
 return {
  refresh,
  activate(){if(disposed||wanted)return;wanted=true;refresh();root.hidden=false;root.dataset.running='true';initializeRenderer();start();void loadTexture()},
  game(active:boolean){gaming=active;if(active){cancelAnimationFrame(frame);frame=0;clear()}else start()},
  deactivate,
  dispose(){disposed=true;deactivate();worker?.terminate();events.abort();root.remove()},
 }
}
