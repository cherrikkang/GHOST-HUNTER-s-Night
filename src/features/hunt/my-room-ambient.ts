import './my-room-ambient.css'

// Coordinates are in the original 2880 × 1800 background, not the HUD's
// contain-scaled composition. Inverse sampling replaces baked-in bead pixels;
// translated transparent copies would leave a second stationary bead string.
const patch = { x: 1712, y: 264, width: 256, height: 620 }
const strings = [
  [864, 862, 204, 419], [875, 873, 178, 421],
  [886, 884, 161, 422], [896, 894, 150, 424],
  [907, 905, 142, 425], [917, 915, 137, 427],
  [928, 926, 136, 429], [939, 936, 138, 432],
  [950, 947, 144, 435], [960, 958, 154, 437],
  [971, 968, 168, 390], [981, 978, 191, 385],
] as const

export function mountMyRoomAmbient(scene: HTMLElement) {
  const events = new AbortController()
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const root = document.createElement('div')
  root.className = 'my-room-ambient'
  root.hidden = true
  root.setAttribute('aria-hidden', 'true')
  root.innerHTML = '<canvas class="bead-sway" width="256" height="620"></canvas><canvas class="crt-surface" width="132" height="138"></canvas>'
  scene.insertBefore(root, scene.querySelector('.room-capture-layer') ?? scene.querySelector('.hunt-hud'))
  const beads = root.querySelector<HTMLCanvasElement>('.bead-sway')!
  const crt = root.querySelector<HTMLCanvasElement>('.crt-surface')!
  const beadContext = beads.getContext('2d')!
  const screen = crt.getContext('2d')!
  const image = new Image()
  image.src = '/hunt/my-room.png'
  let source: ImageData | undefined
  const output = beadContext.createImageData(patch.width, patch.height)
  // Cache the fixed support, depth, edge feather and phase of every pixel.
  const map: { index: number; x: number; y: number; amplitude: number; period: number; phase: number }[] = []
  for (let y = 0; y < patch.height; y++) {
    const worldY = (patch.y + y) / 2
    for (let x = 0; x < patch.width; x++) {
      const worldX = (patch.x + x) / 2
      for (let i = 0; i < strings.length; i++) {
        const [topX, bottomX, top, bottom] = strings[i]!
        const depth = (worldY - top) / (bottom - top)
        if (depth <= 0 || depth >= 1) continue
        const center = topX + (bottomX - topX) * depth
        const distance = Math.abs(worldX - center)
        if (distance >= 4.9) continue
        const edge = Math.min(1, (4.9 - distance) / 1.7)
        const bottomEdge = Math.min(1, (1 - depth) * 35)
        map.push({ index: (y * patch.width + x) * 4, x, y,
          amplitude: 2.4 * depth ** 1.6 * edge * bottomEdge,
          period: 3.15 + (i * .371) % 1.8, phase: i * 1.73 })
        break
      }
    }
  }
  const ready = image.decode().then(() => {
    if (disposed) return
    const scratch = document.createElement('canvas')
    scratch.width = patch.width; scratch.height = patch.height
    const context = scratch.getContext('2d')!
    context.drawImage(image, patch.x, patch.y, patch.width, patch.height, 0, 0, patch.width, patch.height)
    source = context.getImageData(0, 0, patch.width, patch.height)
  }).catch(() => { root.dataset.assetError = 'true' })
  let wanted = false, disposed = false, frame = 0, last = 0
  let nextGlitch = 0, glitchUntil = 0
  function resize() {
    const { width, height } = scene.getBoundingClientRect()
    const scale = Math.max(width / 2880, height / 1800)
    root.style.width = '2880px'; root.style.height = '1800px'
    root.style.transform = `translate(${(width - 2880 * scale) / 2}px, ${(height - 1800 * scale) / 2}px) scale(${scale})`
  }
  function paintBeads(seconds: number) {
    if (!source) return
    const original = source.data, target = output.data
    for (const pixel of map) {
      const sampleX = Math.max(0, Math.min(patch.width - 1.001,
        pixel.x - Math.sin(seconds * Math.PI * 2 / pixel.period + pixel.phase) * pixel.amplitude))
      const left = Math.floor(sampleX), fraction = sampleX - left
      const index = (pixel.y * patch.width + left) * 4
      for (let channel = 0; channel < 3; channel++) {
        target[pixel.index + channel] = original[index + channel]! * (1 - fraction) + original[index + 4 + channel]! * fraction
      }
      target[pixel.index + 3] = 255
    }
    beadContext.putImageData(output, 0, 0)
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
      glitchUntil = now + 150 + Math.random() * 150
      nextGlitch = glitchUntil + 3000 + Math.random() * 4000
    }
    const glitch = !motion.matches && now < glitchUntil
    root.dataset.glitch = String(glitch)
    if (glitch) {
      for (let i = 0; i < 18; i++) {
        const y = Math.random() * 138
        screen.fillStyle = `rgba(147,167,140,${.035 + Math.random() * .11})`
        screen.fillRect(Math.random() * 20, y, 105 + Math.random() * 27, .4 + Math.random() * 2)
      }
      // A moving, discontinuous horizontal sync band inside the display only.
      const band = (now * .21) % 138
      screen.fillStyle = 'rgba(143,170,135,.11)'
      screen.fillRect(9 + Math.sin(now) * 3, band, 114, 4)
      screen.fillStyle = 'rgba(0,0,0,.22)'
      screen.fillRect(0, band + 4, 132, 3)
    }
    screen.restore()
  }
  function tick(now: number) {
    frame = 0
    if (!wanted || disposed || document.hidden) return
    root.dataset.running = String(!motion.matches)
    if (motion.matches) beadContext.clearRect(0, 0, beads.width, beads.height)
    if (now - last >= 1000 / 30 || motion.matches) {
      last = now
      if (!motion.matches) paintBeads(now / 1000)
      paintScreen(now)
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
      wanted = true; resize()
      void ready.then(() => { if (wanted && !disposed) { root.hidden = false; start() } })
    },
    deactivate() { wanted = false; stop(); root.hidden = true; glitchUntil = 0; root.dataset.glitch = 'false' },
    dispose() { disposed = true; wanted = false; stop(); events.abort(); root.remove() },
  }
}
