import { createGhostBurstSound } from './ghost-sound'

type Point = [x: number, y: number]
type Ghost = { color: string; width: number; duration: number; lean: number; route: [Point, Point, Point, Point] }

const emergenceDelay = 90
const ghostInterval = 100
const ghosts: Ghost[] = [
  { color: '#c6ff63', width: 14, duration: 2440, lean: -18, route: [[49, 49], [12, 42], [2, 2], [-11, -11]] },
  { color: '#54f9df', width: 12, duration: 2280, lean: 11, route: [[63, 49], [53, 5], [41, -16], [36, -33]] },
  { color: '#b58aff', width: 16, duration: 2590, lean: 19, route: [[81, 49], [99, 43], [116, 31], [124, 16]] },
  { color: '#ff66bd', width: 13, duration: 2360, lean: -12, route: [[58, 47], [71, 15], [60, -16], [63, -32]] },
  { color: '#54f9df', width: 11, duration: 2420, lean: -25, route: [[45, 62], [25, 63], [-9, 52], [-17, 28]] },
  { color: '#c6ff63', width: 12, duration: 2290, lean: 20, route: [[80, 44], [99, 12], [96, -12], [105, -27]] },
]

function drawGhost(ghost: Ghost, index: number) {
  const canvas = document.createElement('canvas')
  canvas.className = 'hunter-id-ghost'
  canvas.width = canvas.height = 128
  canvas.style.width = `${ghost.width}%`
  canvas.style.filter = `drop-shadow(0 0 .3rem ${ghost.color}b0) drop-shadow(0 0 .6rem ${ghost.color}65)`
  const context = canvas.getContext('2d')!
  const tail = index % 2 ? 7 : -3
  context.fillStyle = ghost.color
  context.beginPath()
  context.moveTo(26, 55)
  context.bezierCurveTo(24, 29, 41, 13, 63, 13)
  context.bezierCurveTo(85, 13, 102, 29, 101, 53)
  context.bezierCurveTo(102, 62, 117, 62, 116, 71)
  context.bezierCurveTo(115, 80, 103, 81, 98, 74)
  context.bezierCurveTo(94, 91, 112, 103, 99 + tail, 108)
  context.bezierCurveTo(91, 111, 83, 96, 74, 101)
  context.bezierCurveTo(65, 106, 71, 117, 62 + tail, 115)
  context.bezierCurveTo(50, 113, 53, 98, 44, 100)
  context.bezierCurveTo(35, 102, 29, 114, 23 + tail, 108)
  context.bezierCurveTo(17, 103, 30, 87, 29, 76)
  context.bezierCurveTo(20, 85, 9, 80, 11, 72)
  context.bezierCurveTo(12, 65, 25, 65, 26, 55)
  context.fill()

  const look = index % 3 - 1
  context.fillStyle = '#28143b'
  context.beginPath()
  context.ellipse(51 + look * 5, 50, 4.2, 6, -.15, 0, 2 * Math.PI)
  context.ellipse(75 + look * 5, 48, 4.5, 6.5, .13, 0, 2 * Math.PI)
  context.fill()
  context.beginPath()
  if (index % 3 === 1) {
    context.ellipse(64 + look * 4, 63, 3.6, 5, -.15, 0, 2 * Math.PI)
  } else {
    context.moveTo(57 + look * 4, 61)
    context.quadraticCurveTo(64, 65, 71 + look * 4, 59)
    context.quadraticCurveTo(68, 75, 57 + look * 4, 61)
  }
  context.fill()
  return canvas
}

function ghostFrames(ghost: Ghost, index: number, reduced: boolean): Keyframe[] {
  const [start, bend, drift, end] = ghost.route
  const frame = (time: number, offset = time): Keyframe => {
    // Move out from behind the card early, then drift more slowly.
    const t = 1 - (1 - time) ** 2
    const u = 1 - t
    const curve = (axis: 0 | 1) =>
      u ** 3 * start[axis] + 3 * u * u * t * bend[axis] + 3 * u * t * t * drift[axis] + t ** 3 * end[axis]
    const sway = Math.sin(time * Math.PI * (4 + index % 3))
    const x = curve(0) + sway * 2.2 * t
    const y = curve(1) + Math.sin(time * Math.PI * 6 + index) * 1.4 * t
    // Curl the far-right path back above the case on narrow screens.
    const edge = end[0] > 110 ? t ** 2 : 0
    const exit = Math.max(0, (offset - .79) / .21)
    const scale = reduced ? 1 : (1 - .87 * exit)
    const stretch = reduced ? 0 : Math.sin(time * Math.PI * 8 + index) * .09
    const turn = reduced ? ghost.lean * .5 : (ghost.lean + sway * 11) * t
    return {
      offset,
      left: `clamp(var(--ghost-left, -22%), ${x}% - ${edge} * var(--ghost-return, 0%), var(--ghost-right, 127%))`,
      top: `calc(${y}% - ${edge} * var(--ghost-rise, 0%))`,
      opacity: 1 - exit,
      transform: `translate(-50%, -50%) rotate(${turn}deg) scale(${scale * (1 - stretch)}, ${scale * (1 + stretch)})`,
    }
  }
  if (reduced) {
    const position = frame(.74, 0)
    return [{ ...position, opacity: 0 }, { ...position, offset: .12 }, { ...position, offset: .79 }, { ...position, offset: 1, opacity: 0 }]
  }
  return [...Array.from({ length: 16 }, (_, i) => i * .05), .79, .85, .9, .95, 1].map(time => frame(time))
}

export function mountGhostBurst(
  button: HTMLButtonElement,
  shake: HTMLElement,
  layer: HTMLElement,
  motion: MediaQueryList,
  signal: AbortSignal,
) {
  const sound = createGhostBurstSound(signal)
  const press = button.querySelector('span')!
  let running: Animation[] | undefined

  function stop() {
    const animations = running
    running = undefined
    animations?.forEach(animation => animation.cancel())
    layer.replaceChildren()
    sound.stop()
  }

  button.addEventListener('click', () => {
    if (running || button.hidden || button.disabled) return
    const reduced = motion.matches
    const animations = [press.animate([{ opacity: 1 }, { opacity: 1, offset: .25 }, { opacity: 0 }], {
      duration: 170,
    })]
    if (!reduced) {
      animations.push(shake.animate([0, -2.5, 2.5, -2, 1.5, -.8, 0].map((x, i) => ({
        transform: `translate(${x}px, ${i % 2 ? -1 : 0}px)`,
      })), { duration: 220 }))
    }
    ghosts.forEach((ghost, index) => {
      const sprite = drawGhost(ghost, index)
      layer.append(sprite)
      const animation = sprite.animate(ghostFrames(ghost, index, reduced), {
        delay: emergenceDelay + index * ghostInterval,
        duration: reduced ? 1050 : ghost.duration,
        fill: 'both',
      })
      animations.push(animation)
    })
    running = animations
    sound.play(emergenceDelay, ghostInterval)
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (running === animations) stop()
    })
  }, { signal })

  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() }, { signal })
  window.addEventListener('pagehide', stop, { signal })
  signal.addEventListener('abort', stop, { once: true })
  return { stop }
}
