import { effectAudio } from '../../core/effect-audio'

const voices = [247, 330, 196, 392, 277, 349]

export function createGhostBurstSound(signal: AbortSignal) {
  let context: AudioContext | undefined

  function stop() {
    const active = context
    context = undefined
    if (active && active.state !== 'closed') void active.close().catch(() => {})
  }

  effectAudio.subscribe(() => { if (effectAudio.muted) stop() }, signal)

  function play(delay: number, interval: number) {
    if (signal.aborted || effectAudio.muted || document.hidden || context) return

    try {
      const audio = new AudioContext()
      context = audio
      void audio.resume().catch(() => { if (context === audio) stop() })
      const start = audio.currentTime + .012

      const pop = audio.createOscillator()
      const popGain = audio.createGain()
      pop.type = 'sine'
      pop.frequency.setValueAtTime(460, start)
      pop.frequency.exponentialRampToValueAtTime(1050, start + .028)
      pop.frequency.exponentialRampToValueAtTime(570, start + .12)
      popGain.gain.setValueAtTime(.001, start)
      popGain.gain.exponentialRampToValueAtTime(.17, start + .012)
      popGain.gain.exponentialRampToValueAtTime(.001, start + .135)
      pop.connect(popGain).connect(audio.destination)
      pop.start(start)
      pop.stop(start + .14)

      voices.forEach((pitch, i) => {
        const at = start + (delay + i * interval) / 1000
        const duration = .56 + (i % 3) * .085
        const voice = audio.createOscillator()
        const vibrato = audio.createOscillator()
        const depth = audio.createGain()
        const mouth = audio.createBiquadFilter()
        const gain = audio.createGain()
        const pan = audio.createStereoPanner()
        voice.type = 'triangle'
        voice.frequency.setValueAtTime(pitch * .86, at)
        voice.frequency.exponentialRampToValueAtTime(pitch * 1.15, at + duration * .33)
        voice.frequency.exponentialRampToValueAtTime(pitch * .91, at + duration)
        vibrato.frequency.value = 4.3 + i * .47
        depth.gain.value = 3 + i * .8
        vibrato.connect(depth).connect(voice.frequency)
        mouth.type = 'lowpass'
        mouth.Q.value = 1.5
        mouth.frequency.setValueAtTime(460, at)
        mouth.frequency.linearRampToValueAtTime(730, at + duration * .36)
        mouth.frequency.linearRampToValueAtTime(400, at + duration)
        pan.pan.value = [-.65, -.3, .65, .2, -.5, .48][i]!
        gain.gain.setValueAtTime(.001, at)
        gain.gain.exponentialRampToValueAtTime(.050, at + .10)
        gain.gain.exponentialRampToValueAtTime(.033, at + duration * .66)
        gain.gain.exponentialRampToValueAtTime(.001, at + duration)
        voice.connect(mouth).connect(gain).connect(pan).connect(audio.destination)
        voice.start(at)
        vibrato.start(at)
        voice.stop(at + duration)
        vibrato.stop(at + duration)
        if (i === voices.length - 1) {
          voice.onended = () => { if (context === audio) stop() }
        }
      })
    } catch {
      stop()
    }
  }

  return { play, stop }
}
