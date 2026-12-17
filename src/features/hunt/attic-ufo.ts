import './attic-ufo.css'

/** Surface-light rotation on the original still prop. The suspension never moves. */
export function mountAtticUfo(scene: HTMLElement) {
  const events = new AbortController(), reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const root = document.createElement('div')
  root.className = 'attic-ufo'; root.hidden = true; root.setAttribute('aria-hidden', 'true')
  root.innerHTML = '<canvas class="attic-ufo-surface" width="340" height="300"></canvas>'
  scene.insertBefore(root, scene.querySelector('.room-capture-layer') ?? scene.querySelector('.hunt-hud'))
  const canvas = root.querySelector<HTMLCanvasElement>('canvas')!, ctx = canvas.getContext('2d')!
  const original = new Image()
  const base = document.createElement('canvas'); base.width = 340; base.height = 300
  const b = base.getContext('2d')!
  // Local canvas starts at background (650,240), in the shared 2880×1800 frame.
  const bulbs = [{x:724,y:324},{x:795,y:322},{x:851,y:328},{x:900,y:331}]
  let loaded = false, active = false, disposed = false, frame = 0, last = 0, seconds = 0
  let ready: Promise<void> | undefined
  function load() {
    if (ready) return ready
    original.src = './hunt/attic-clean.png'
    ready = original.decode().then(() => {
      if (disposed) return
      b.drawImage(original, 0, 0, original.naturalWidth, original.naturalHeight, -650, -240, 2880, 1800)
      const pixels = b.getImageData(0, 0, 340, 300), source = new Uint8ClampedArray(pixels.data)
      // Replace only baked lamp apertures and the small star with neighboring
      // surface colors. All dome, rim outline, strings and architecture stay original.
      const patch = (left:number,top:number,width:number,height:number,ellipse=false) => {
        for (let y=top;y<top+height;y++) for(let x=left;x<left+width;x++) {
          if(ellipse && ((x-left-width/2)/(width/2))**2+((y-top-height/2)/(height/2))**2>1)continue
          const t=(x-left)/width, row=y*340*4, dest=row+x*4
          for(let k=0;k<3;k++)pixels.data[dest+k]=source[row+(left-1)*4+k]!*(1-t)+source[row+(left+width)*4+k]!*t
        }
      }
      for(const p of bulbs)patch(p.x-650-16,p.y-240-10,32,20,true)
      patch(787-650,398-240,59,53)
      b.putImageData(pixels,0,0); loaded=true
    }).catch(()=>{root.dataset.assetError='true';ready=undefined})
    return ready
  }
  function resize() {
    const r=scene.getBoundingClientRect(), s=Math.max(r.width/2880,r.height/1800)
    root.style.transform=`translate(${(r.width-2880*s)/2}px,${(r.height-1800*s)/2}px) scale(${s})`
  }
  function star(x:number,y:number) {
    ctx.beginPath()
    for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?10:23;const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;i?ctx.lineTo(px,py):ctx.moveTo(px,py)}
    ctx.closePath();ctx.fill()
  }
  function paint() {
    if(!loaded)return
    ctx.clearRect(0,0,340,300)
    // Redraw only tiny replaced areas, never a moving second copy of the UFO.
    for(const p of bulbs){ctx.save();ctx.beginPath();ctx.ellipse(p.x-650,p.y-240,16,10,0,0,Math.PI*2);ctx.clip();ctx.drawImage(base,0,0);ctx.restore()}
    ctx.drawImage(base,137,158,59,53,137,158,59,53)
    const phase=seconds*Math.PI*2/12
    ctx.save();ctx.translate(-650,-240)
    // A faint highlight travels across the dome; its silhouette stays fixed.
    ctx.save();ctx.beginPath();ctx.moveTo(769,284);ctx.quadraticCurveTo(785,245,821,251);ctx.quadraticCurveTo(863,253,887,289);ctx.closePath();ctx.clip()
    const h=785+Math.sin(phase)*65,glint=ctx.createLinearGradient(h-24,0,h+24,0)
    glint.addColorStop(0,'rgba(163,203,255,0)');glint.addColorStop(.5,'rgba(177,218,255,.13)');glint.addColorStop(1,'rgba(163,203,255,0)');ctx.fillStyle=glint;ctx.fillRect(755,245,145,50);ctx.restore()
    // Orbit around a horizontal ellipse. Back lamps are occluded by the dome.
    for(let i=0;i<6;i++){
      const a=phase+i*Math.PI/3,front=Math.sin(a)
      if(front<.08)continue
      const x=810+Math.cos(a)*131,y=311+front*16+(x-810)*.035,depth=.65+front*.35
      ctx.save();ctx.translate(x,y);ctx.scale(depth,depth)
      ctx.fillStyle='#14291c';ctx.beginPath();ctx.ellipse(0,0,12,7,0,0,Math.PI*2);ctx.fill()
      ctx.shadowColor='#bdff90';ctx.shadowBlur=4;ctx.fillStyle='#cbfdb0';ctx.beginPath();ctx.ellipse(0,2,7,4,0,0,Math.PI*2);ctx.fill();ctx.restore()
    }
    // The downward beam never rotates; just a restrained breathing light.
    ctx.save();ctx.beginPath();ctx.moveTo(798,357);ctx.lineTo(839,357);ctx.lineTo(868,468);ctx.lineTo(772,468);ctx.closePath();ctx.clip()
    const beam=ctx.createLinearGradient(0,357,0,468);beam.addColorStop(0,`rgba(183,223,62,${.07+Math.sin(seconds*Math.PI*2/6)*.025})`);beam.addColorStop(1,'rgba(151,192,40,0)');ctx.fillStyle=beam;ctx.fillRect(772,357,96,111)
    ctx.save();ctx.translate(811+Math.sin(seconds*1.2)*2,424+Math.sin(seconds*.85)*1.3);ctx.rotate(Math.sin(seconds*1.1)*.045);ctx.fillStyle='rgba(174,180,72,.8)';ctx.shadowColor='#bdce67';ctx.shadowBlur=3;star(0,0);ctx.restore();ctx.restore()
    ctx.restore();root.dataset.phase=String(phase)
  }
  function stop(){cancelAnimationFrame(frame);frame=0;root.dataset.running='false'}
  function tick(now:number){frame=0;if(!active||disposed||document.hidden)return;seconds+=Math.min(.06,Math.max(0,(now-last)/1000));last=now;paint();if(!reduced.matches)frame=requestAnimationFrame(tick)}
  function start(){stop();if(!active||disposed||document.hidden||!loaded)return;resize();paint();last=performance.now();root.dataset.running=String(!reduced.matches);if(!reduced.matches)frame=requestAnimationFrame(tick)}
  const observer=new ResizeObserver(()=>{if(active)resize()});observer.observe(scene)
  document.addEventListener('visibilitychange',start,{signal:events.signal});reduced.addEventListener('change',start,{signal:events.signal})
  return {
    activate(){if(active||disposed||scene.dataset.locationId!=='attic')return;active=true;void load().then(()=>{if(active&&!disposed&&loaded){root.hidden=false;start()}})},
    deactivate(){active=false;stop();root.hidden=true},
    dispose(){disposed=true;active=false;stop();events.abort();observer.disconnect();root.remove()},
  }
}
