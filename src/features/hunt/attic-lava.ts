import './attic-lava.css'

/** Replaces only the photographed liquid; the cap, bezel and stand stay in the background. */
export function mountAtticLava(scene: HTMLElement) {
  const events = new AbortController()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const id = `lava-${crypto.randomUUID()}`
  const root = document.createElement('div')
  root.className = 'attic-lava'
  root.hidden = true
  root.setAttribute('aria-hidden', 'true')
  root.innerHTML = `<svg class="attic-lava-world" viewBox="0 0 2880 1800" width="2880" height="1800">
    <defs>
      <clipPath id="${id}-glass"><path d="M1804 720 L1831 720 L1848 824 Q1849 830 1844 833 Q1820 837 1792 833 Q1788 831 1790 824 Z"/></clipPath>
      <linearGradient id="${id}-fluid" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#4b0649"/><stop offset=".25" stop-color="#88106f"/><stop offset=".64" stop-color="#57104e"/><stop offset="1" stop-color="#3a0b45"/></linearGradient>
      <linearGradient id="${id}-wax" x1="0" y1="0" x2="1" y2=".25"><stop stop-color="#ed10ac"/><stop offset=".48" stop-color="#ff40d8"/><stop offset=".78" stop-color="#ff61dd"/><stop offset="1" stop-color="#c70a95"/></linearGradient>
      <linearGradient id="${id}-shine"><stop stop-color="#ffd4f5" stop-opacity=".72"/><stop offset=".2" stop-color="#ffc8f3" stop-opacity=".13"/><stop offset=".75" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#ffc7f7" stop-opacity=".36"/></linearGradient>
      <filter id="${id}-goo" x="-45%" y="-25%" width="190%" height="150%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="2.2"/><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8"/></filter>
    </defs>
    <g class="attic-lava-glass" clip-path="url(#${id}-glass)">
      <path fill="url(#${id}-fluid)" d="M1786 718 H1852 V839 H1786 Z"/>
      <g class="lava-wax" fill="url(#${id}-wax)" filter="url(#${id}-goo)">
        <ellipse cx="1819" cy="835" rx="27" ry="8"/>
        ${Array.from({ length: 5 }, () => '<ellipse class="lava-blob"/>').join('')}
      </g>
      <path fill="url(#${id}-shine)" d="M1786 718 H1852 V839 H1786 Z"/>
      <path d="M1805 725 Q1802 754 1798 783 M1830 733 Q1835 775 1843 817" fill="none" stroke="#ffe3fa" stroke-width="1.4" stroke-opacity=".43" stroke-linecap="round"/>
      <ellipse cx="1818" cy="833" rx="25" ry="3.2" fill="#ffa0f3" opacity=".47"/>
    </g>
  </svg>`
  scene.insertBefore(root, scene.querySelector('.room-capture-layer') ?? scene.querySelector('.hunt-hud'))
  const world = root.querySelector<SVGSVGElement>('.attic-lava-world')!
  const blobs = [...root.querySelectorAll<SVGEllipseElement>('.lava-blob')]
  let active = false, disposed = false, frame = 0, previous = 0, seconds = 0
  function resize() {
    const r = scene.getBoundingClientRect(), scale = Math.max(r.width / 2880, r.height / 1800)
    world.style.transform = `translate(${(r.width - 2880 * scale) / 2}px,${(r.height - 1800 * scale) / 2}px) scale(${scale})`
  }
  function paint() {
    blobs.forEach((blob, i) => {
      const phase = seconds * Math.PI * 2 / (4.7 + i * .71) + i * 1.43
      const rise = Math.sin(phase), stretch = Math.sin(phase + .85)
      const y = 781 + rise * (35 + i % 2 * 5)
      const x = 1818 + Math.sin(phase * .63 + i * 2.2) * (6 + i % 3 * 2)
      const rx = 8.5 + i % 3 * 1.6 - stretch * 2
      const ry = 13.5 + stretch * 5.5 + Math.cos(phase * 1.7 + i) * 2
      blob.setAttribute('cx', String(x)); blob.setAttribute('cy', String(y))
      blob.setAttribute('rx', String(rx)); blob.setAttribute('ry', String(ry))
      blob.setAttribute('transform', `rotate(${Math.sin(phase + i) * 13} ${x} ${y})`)
    })
  }
  function tick(now: number) {
    frame = 0
    if (!active || disposed || document.hidden) return
    seconds += Math.min(.06, Math.max(0, (now - previous) / 1000)); previous = now
    paint()
    if (!reduced.matches) frame = requestAnimationFrame(tick)
  }
  function stop() { cancelAnimationFrame(frame); frame = 0; root.dataset.running = 'false' }
  function start() {
    stop()
    if (!active || disposed || document.hidden) return
    previous = performance.now(); resize(); paint()
    root.dataset.running = String(!reduced.matches)
    if (!reduced.matches) frame = requestAnimationFrame(tick)
  }
  const observer = new ResizeObserver(() => { if (active) resize() })
  observer.observe(scene)
  document.addEventListener('visibilitychange', start, { signal: events.signal })
  reduced.addEventListener('change', start, { signal: events.signal })
  return {
    activate() {
      if (disposed || active || scene.dataset.locationId !== 'attic') return
      active = true; root.hidden = false; start()
    },
    deactivate() { active = false; stop(); root.hidden = true },
    dispose() { disposed = true; active = false; stop(); events.abort(); observer.disconnect(); root.remove() },
  }
}
