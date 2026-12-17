import './my-room-ambient.css'

// All decoration coordinates share the cover-scaled room background.
// Separate transparent strings replace the old baked-background displacement.
const curtain = { width: 300, height: 660, scale: .44, sourceLeft: 270 }
const centers = [295, 337, 379, 419, 462, 504, 545, 587, 630, 673, 714, 757]
const tops = [238, 168, 115, 78, 49, 34, 22, 34, 48, 77, 107, 161]

export function mountMyRoomAmbient(scene: HTMLElement) {
  const events = new AbortController()
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const root = document.createElement('div')
  root.className = 'my-room-ambient'
  root.hidden = true
  root.setAttribute('aria-hidden', 'true')
  root.innerHTML = '<canvas class="bead-sway" width="300" height="660"></canvas><canvas class="crt-surface" width="132" height="138"></canvas>'
  scene.insertBefore(root, scene.querySelector('.room-capture-layer') ?? scene.querySelector('.hunt-hud'))
  const beads = root.querySelector<HTMLCanvasElement>('.bead-sway')!
  const crt = root.querySelector<HTMLCanvasElement>('.crt-surface')!
  const beadContext = beads.getContext('2d')!
  const screen = crt.getContext('2d')!
  const image = new Image(), ghost = new Image()
  let assetsReady = false
  let assets: Promise<void> | undefined
  const seam = new Path2D('M0 0H300V520H246V660H0Z')
  const strings = centers.map((center, i) => {
    const left = i === 0 ? 270 : (centers[i - 1]! + center) / 2
    const right = i === centers.length - 1 ? 790 : (center + centers[i + 1]!) / 2
    return {
      index: i, left, width: right - left, x:35.6 + (left - curtain.sourceLeft) * curtain.scale,
      period:3.15 + (i * .371) % 1.8, top:tops[i]!, slices:[] as { y:number; h:number; dy:number; dh:number; depth:number }[],
    }
  })
  function load() {
    if (assets) return assets
    image.src = './hunt/bead-curtain.png'
    ghost.src = './hunt/my-room-ghost.png'
    assets = Promise.all([image.decode(), ghost.decode()]).then(() => {
      if (disposed) return
      for (const string of strings) {
        for (let y = 0; y < image.height; y += 3) {
          const h = Math.min(3, image.height - y)
          const depth = Math.max(0, (y - string.top) / (image.height - string.top)) ** 1.6
          string.slices.push({ y, h, dy:y * curtain.scale, dh:h * curtain.scale + .05, depth })
        }
      }
      assetsReady = true
    }).catch(() => { root.dataset.assetError = 'true'; assets = undefined })
    return assets
  }
  let wanted = false, disposed = false, frame = 0, last = 0
  let nextGlitch = 0, glitchUntil = 0, glitchStart = 0
  let visibleBeads = strings
  let visibleCrt = true
  function resize() {
    if (!wanted || root.hidden) return
    const { width, height } = scene.getBoundingClientRect()
    const scale = Math.max(width / 2880, height / 1800)
    if (!scale) return
    const left = (2880 - width / scale) / 2
    const top = (1800 - height / scale) / 2
    const right = 2880 - left
    const bottom = 1800 - top
    const edge = 2 / scale
    const clipped = (x: number, y: number, w: number, h: number) =>
      x + w < left - edge || x > right + edge || y + h < top - edge || y > bottom + edge
    const beadLeft = beads.offsetLeft, beadTop = beads.offsetTop
    visibleBeads = strings.filter(string =>
      !clipped(beadLeft + string.x - 6, beadTop, string.width * curtain.scale + 12, beads.height))
    visibleCrt = !clipped(crt.offsetLeft, crt.offsetTop, crt.width, crt.height)
    root.style.width = '2880px'; root.style.height = '1800px'
    root.style.transform = `translate(${(width - 2880 * scale) / 2}px, ${(height - 1800 * scale) / 2}px) scale(${scale})`
    if (motion.matches && assetsReady) {
      paintBeads(0)
      if (visibleCrt) paintScreen(performance.now())
    }
  }
  function paintBeads(seconds: number) {
    if (!assetsReady || !visibleBeads.length) return
    beadContext.clearRect(0, 0, beads.width, beads.height)
    beadContext.save()
    // The desk/seat remains in front of the final two hanging strings.
    beadContext.clip(seam)
    const reduced = motion.matches
    for (const string of visibleBeads) {
      const wave = reduced ? 0 : Math.sin(seconds * Math.PI * 2 / string.period + string.index * 1.73) * 6
      // Fine horizontal slices bend each string, with its top pinned exactly.
      // No wall pixels are sampled; the clean background stays untouched.
      for (const slice of string.slices) {
        beadContext.drawImage(image, string.left, slice.y, string.width, slice.h,
          string.x + wave * slice.depth, slice.dy, string.width * curtain.scale, slice.dh)
      }
    }
    beadContext.restore()
  }
  function paintScreen(now: number) {
    screen.clearRect(0, 0, crt.width, crt.height)
    screen.save()
    // Inset of the black display: each corner follows the photographed CRT.
    // Quadratic corners keep noise away from the rounded beige bezel.
    screen.beginPath()
    screen.moveTo(24, 17); screen.quadraticCurveTo(24, 13, 28, 13)
    screen.lineTo(121, 13); screen.quadraticCurveTo(125, 13, 124, 17)
    screen.lineTo(107, 121); screen.quadraticCurveTo(106, 125, 102, 125)
    screen.lineTo(16, 121); screen.quadraticCurveTo(12, 120, 13, 116)
    screen.closePath(); screen.clip()
    screen.fillStyle = `rgba(36,55,35,${.035 + Math.sin(now / 1100) * .012})`
    screen.fillRect(0, 0, 132, 138)
    screen.fillStyle = 'rgba(132,160,132,.045)'
    for (let y = 1; y < 138; y += 4) screen.fillRect(0, y, 132, 1)
    if (!motion.matches && now >= nextGlitch) {
      glitchStart = now
      glitchUntil = now + 420 + Math.random() * 200
      nextGlitch = glitchUntil + 3000 + Math.random() * 4000
    }
    const glitch = !motion.matches && now < glitchUntil
    const glitchStatus = String(glitch)
    if (root.dataset.glitch !== glitchStatus) root.dataset.glitch = glitchStatus
    const apparition = glitch && now - glitchStart > 60 && now < glitchUntil - 55
    const apparitionStatus = String(apparition)
    if (root.dataset.apparition !== apparitionStatus) root.dataset.apparition = apparitionStatus
    if (apparition && assetsReady) {
      screen.save()
      screen.globalAlpha = .65 + Math.sin(now * .075) * .13
      screen.filter = 'grayscale(1) sepia(.7) hue-rotate(42deg) saturate(2)'
      // One existing character, split into offset scan bands for analog slip.
      const width = 88, height = width * ghost.height / ghost.width
      for (let y = 0; y < ghost.height; y += 24) {
        const h = Math.min(24, ghost.height - y)
        const slip = Math.sin(y * .09 + now * .09) * 3
        screen.drawImage(ghost, 0, y, ghost.width, h,
          23 + slip, 39 + y / ghost.height * height, width, h / ghost.height * height + .2)
      }
      screen.restore()
    }
    if (glitch) {
      for (let i = 0; i < 28; i++) {
        const y = Math.random() * 138
        screen.fillStyle = `rgba(147,167,140,${.10 + Math.random() * .24})`
        screen.fillRect(Math.random() * 20, y, 105 + Math.random() * 27, .4 + Math.random() * 2)
      }
      // A moving, discontinuous horizontal sync band inside the display only.
      const band = (now * .21) % 138
      screen.fillStyle = 'rgba(167,211,145,.3)'
      screen.fillRect(9 + Math.sin(now) * 3, band, 114, 4)
      screen.fillStyle = 'rgba(0,0,0,.22)'
      screen.fillRect(0, band + 4, 132, 3)
    }
    screen.restore()
  }
  function tick(now: number) {
    frame = 0
    if (!wanted || disposed || document.hidden) return
    if (motion.matches) paintBeads(0)
    if (now - last >= 1000 / 30 || motion.matches) {
      last = now
      if (!motion.matches) paintBeads(now / 1000)
      if (visibleCrt) paintScreen(now)
    }
    if (!motion.matches) frame = requestAnimationFrame(tick)
  }
  function stop() { cancelAnimationFrame(frame); frame = 0; root.dataset.running = 'false' }
  function start() {
    if (!wanted || disposed || document.hidden || frame) return
    nextGlitch = performance.now() + 3000 + Math.random() * 4000
    glitchUntil = 0; last = 0
    root.dataset.running = String(!motion.matches)
    tick(performance.now())
  }
  document.addEventListener('visibilitychange', () => { stop(); start() }, { signal: events.signal })
  window.addEventListener('resize', resize, { signal: events.signal })
  motion.addEventListener('change', () => {
    stop(); beadContext.clearRect(0, 0, beads.width, beads.height); start()
  }, { signal: events.signal })
  return {
    activate() {
      if (disposed || wanted || scene.dataset.locationId !== 'my-room') return
      wanted = true
      void load().then(() => { if (wanted && !disposed) { root.hidden = false; resize(); paintBeads(performance.now() / 1000); start() } })
    },
    deactivate() { wanted = false; stop(); root.hidden = true; glitchUntil = 0; root.dataset.glitch = 'false'; root.dataset.apparition = 'false'; screen.clearRect(0, 0, crt.width, crt.height) },
    dispose() { disposed = true; wanted = false; stop(); events.abort(); root.remove() },
  }
}
