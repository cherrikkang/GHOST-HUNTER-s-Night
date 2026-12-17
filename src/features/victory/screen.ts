import { effectAudio } from '../../core/effect-audio'
import './style.css'

const celebrationTime = 3400
const colors = ['#caff61', '#bc83ff', '#ff73cd']
const notes = [523.25, 659.25, 783.99, 1046.5]

export function mountVictory(host: HTMLElement, onPhoto: () => void) {
  const events = new AbortController()
  const { signal } = events
  const dialog = document.createElement('dialog')
  dialog.className = 'victory'
  dialog.setAttribute('aria-labelledby', 'victory-title')
  dialog.setAttribute('aria-describedby', 'victory-message victory-invitation')
  dialog.innerHTML = `
    <div class="victory-particles" aria-hidden="true"></div>
    <div class="victory-copy">
      <h1 id="victory-title">CLEAR!!</h1>
      <p id="victory-message">YOU ARE THE BEST HUNTER!</p>
      <p id="victory-invitation">Time for a victory photo!</p>
      <button type="button" class="victory-photo" autofocus>TAKE A PHOTO</button>
    </div>`
  host.append(dialog)
  const particles = dialog.querySelector('.victory-particles')!
  let timer: ReturnType<typeof setTimeout> | undefined
  let autoReady = false
  let audio: AudioContext | undefined
  let played = false
  void document.fonts.load('400 32px "duality"').catch(() => {})

  function stopSound() {
    const active = audio
    audio = undefined
    if (active && active.state !== 'closed') void active.close().catch(() => {})
  }

  function prepareSound() {
    if (played || effectAudio.muted || audio) return
    try {
      const context = new AudioContext()
      audio = context
      void context.resume().then(() => {
        if (audio === context && !played) return context.suspend()
      }).catch(() => {})
    } catch { /* Audio support is optional. */ }
  }

  function playSound() {
    prepareSound()
    played = true
    const context = audio
    if (!context) return
    try {
      if (context.state === 'suspended') void context.resume().catch(() => {})
      const start = context.currentTime + .02
      notes.forEach((frequency, index) => {
        const at = start + index * .115
        const duration = index === notes.length - 1 ? .48 : .28
        const tone = context.createOscillator()
        const envelope = context.createGain()
        tone.type = index % 2 ? 'sine' : 'triangle'
        tone.frequency.value = frequency
        envelope.gain.setValueAtTime(.001, at)
        envelope.gain.exponentialRampToValueAtTime(.13, at + .018)
        envelope.gain.exponentialRampToValueAtTime(.001, at + duration)
        tone.connect(envelope).connect(context.destination)
        tone.start(at)
        tone.stop(at + duration)
        if (index === notes.length - 1) tone.onended = stopSound
      })
    } catch { stopSound() }
  }

  function decorate() {
    for (let i = 0; i < 36; i++) {
      const star = i < 10
      const angle = i * Math.PI * 2 / (star ? 10 : 26)
      const distance = 66 + Math.random() * 29
      const particle = document.createElement('span')
      particle.className = star ? 'victory-star' : 'victory-confetti'
      particle.style.setProperty('--color', colors[i % colors.length]!)
      particle.style.setProperty('--x', `${Math.cos(angle) * distance}%`)
      particle.style.setProperty('--y', `${Math.sin(angle) * distance}%`)
      particle.style.setProperty('--turn', `${Math.random() * 430 - 215}deg`)
      particle.style.setProperty('--delay', `${i % 8 * 52}ms`)
      particles.append(particle)
    }
  }

  function openPhoto() {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    dialog.close()
    particles.replaceChildren()
    onPhoto()
  }

  document.addEventListener('click', prepareSound, { signal, capture: true })
  document.addEventListener('keydown', prepareSound, { signal, capture: true })
  effectAudio.subscribe(() => { if (effectAudio.muted) stopSound() }, signal)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && autoReady) openPhoto()
  }, { signal })
  dialog.addEventListener('cancel', event => event.preventDefault(), { signal })
  dialog.querySelector('button')!.addEventListener('click', openPhoto, { signal })

  return {
    show() {
      if (dialog.open || played) return
      decorate()
      dialog.showModal()
      playSound()
      timer = setTimeout(() => {
        autoReady = true
        if (!document.hidden) openPhoto()
      }, celebrationTime)
    },
    dispose() {
      events.abort()
      clearTimeout(timer)
      timer = undefined
      stopSound()
      dialog.close()
      dialog.remove()
    },
  }
}
