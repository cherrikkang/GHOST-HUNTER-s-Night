type DetectorOptions = { onBeforeClose: () => void; onClosed: () => void }

/** One timer and one fixed circular hit area, independent of the shaking art. */
export function mountDetector(host: HTMLElement, options: DetectorOptions) {
  const controller = new AbortController()
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  host.innerHTML = `
    <section class="detector-detail" role="dialog" aria-modal="true" aria-label="Ghost Detector" data-state="closed">
      <img class="detector-background" src="./detector/background.png" width="2880" height="1800" alt="" draggable="false" />
      <div class="detector-composition">
        <div class="detector-device-position">
          <div class="detector-rise">
            <div class="detector-shake">
              <img class="detector-body" src="./detector/body.png" width="1418" height="2464" alt="Ghost Detector 기본 레이더" draggable="false" />
              <div class="detector-ghosts detector-circle" aria-hidden="true"></div>
            </div>
            <button class="detector-hit detector-circle" type="button" aria-label="레이더 화면 살펴보기" disabled></button>
          </div>
        </div>
        <img class="detector-title" src="./detector/title.png" width="728" height="348" alt="Ghost Detector" draggable="false" />
        <div class="detector-prompt-position"><img class="detector-prompt" src="./detector/prompt.png" width="474" height="61" alt="Hover over the detector!" draggable="false" /></div>
        <button class="todo-back detector-back" type="button" aria-label="Back — 이전 장소로 돌아가기" disabled><img src="./todo/back.png" width="160" height="174" alt="" draggable="false" /></button>
      </div>
    </section>`
  const scene = host.querySelector<HTMLElement>('.detector-detail')!
  const rise = host.querySelector<HTMLElement>('.detector-rise')!
  const shake = host.querySelector<HTMLElement>('.detector-shake')!
  const ghosts = host.querySelector<HTMLElement>('.detector-ghosts')!
  const hit = host.querySelector<HTMLButtonElement>('.detector-hit')!
  const back = host.querySelector<HTMLButtonElement>('.detector-back')!
  const size = new ResizeObserver(entries => {
    const width = entries[0]?.contentRect.width ?? 0
    if (width) back.style.setProperty('--hover-scale', String(1 + 3 / width))
  })
  size.observe(back)
  const ghostSource = new Image()
  ghostSource.src = './detector/ghost.png'
  let state: 'closed' | 'opening' | 'open' | 'closing' = 'closed'
  let disposed = false
  let opening: Promise<void> | undefined
  let sceneFade: Animation | undefined
  let entrance: Animation | undefined
  let ghostFade: Animation | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let active = false
  let pointerInside = false
  let focusInside = false
  let touchInside = false
  let signalEpoch = 0

  const clearSignals = (immediate: boolean) => {
    active = false
    const epoch = ++signalEpoch
    clearTimeout(timer)
    timer = undefined
    shake.classList.remove('detector-shake--active')
    ghostFade?.cancel()
    ghostFade = undefined
    if (immediate || !ghosts.childElementCount) {
      ghosts.replaceChildren()
      ghosts.style.opacity = '1'
      return
    }
    ghosts.getAnimations({ subtree: true }).forEach(animation => animation.pause())
    const fade = ghosts.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: motion.matches ? 0 : 160, fill: 'both', easing: 'ease-out',
    })
    ghostFade = fade
    void fade.finished.then(() => {
      if (disposed || epoch !== signalEpoch) return
      ghosts.replaceChildren()
      fade.cancel()
      ghostFade = undefined
    }).catch(() => undefined)
  }

  const emitSignal = () => {
    if (!active || state !== 'open' || disposed) return
    const lifetime = 600 + Math.random() * 400
    const fragment = document.createDocumentFragment()
    const count = 1 + Math.floor(Math.random() * 4)
    for (let index = 0; index < count; index++) {
      const image = ghostSource.cloneNode() as HTMLImageElement
      image.className = 'detector-ghost'
      image.alt = ''
      image.draggable = false
      const width = 11 + Math.random() * 3
      const height = width * 131 / 109
      // Restrict all four corners of each sprite to the circular glass, leaving
      // a small margin for its glow. Positions scale with the original artwork.
      const radius = Math.sqrt(Math.random()) * (47 - Math.hypot(width, height) / 2)
      const angle = Math.random() * Math.PI * 2
      image.style.cssText = `width:${width}%;left:${50 + Math.cos(angle) * radius - width / 2}%;top:${50 + Math.sin(angle) * radius - height / 2}%;--signal-life:${lifetime}ms`
      fragment.append(image)
    }
    ghosts.replaceChildren(fragment)
    timer = setTimeout(emitSignal, lifetime)
  }

  const updateInspection = () => {
    const shouldInspect = state === 'open' && !disposed && !document.hidden && (pointerInside || focusInside || touchInside)
    if (shouldInspect === active) return
    if (!shouldInspect) { clearSignals(false); return }
    active = true
    signalEpoch++
    ghostFade?.cancel()
    ghostFade = undefined
    ghosts.style.opacity = '1'
    shake.classList.add('detector-shake--active')
    emitSignal()
  }
  hit.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'touch') return
    pointerInside = true
    updateInspection()
  }, { signal: controller.signal })
  hit.addEventListener('pointerleave', () => { pointerInside = false; updateInspection() }, { signal: controller.signal })
  hit.addEventListener('focus', () => {
    // Pointer focus must not latch a hover effect after the pointer leaves.
    focusInside = hit.matches(':focus-visible')
    updateInspection()
  }, { signal: controller.signal })
  hit.addEventListener('blur', () => { focusInside = false; updateInspection() }, { signal: controller.signal })
  hit.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return
    event.preventDefault()
    touchInside = true
    updateInspection()
  }, { signal: controller.signal })
  const releaseTouch = () => { touchInside = false; updateInspection() }
  window.addEventListener('pointerup', releaseTouch, { signal: controller.signal })
  window.addEventListener('pointercancel', releaseTouch, { signal: controller.signal })
  window.addEventListener('blur', () => {
    pointerInside = focusInside = touchInside = false
    clearSignals(true)
  }, { signal: controller.signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pointerInside = focusInside = touchInside = false
      clearSignals(true)
    }
  }, { signal: controller.signal })

  const fadeScene = async (from: number, to: number) => {
    sceneFade = scene.animate([{ opacity: from }, { opacity: to }], {
      duration: motion.matches ? 0 : 300, easing: 'ease-in-out', fill: 'both',
    })
    await sceneFade.finished.catch(() => undefined)
    if (disposed) return
    scene.style.opacity = String(to)
    sceneFade.cancel()
    sceneFade = undefined
  }
  const close = async () => {
    if (disposed || state !== 'open') return
    state = 'closing'
    scene.dataset.state = state
    pointerInside = focusInside = touchInside = false
    clearSignals(true)
    entrance?.cancel()
    entrance = undefined
    hit.disabled = back.disabled = true
    scene.inert = true
    options.onBeforeClose()
    await fadeScene(1, 0)
    if (disposed) return
    host.hidden = true
    state = 'closed'
    scene.dataset.state = state
    options.onClosed()
  }
  back.addEventListener('click', (event) => { event.stopPropagation(); void close() }, { signal: controller.signal })
  scene.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || state !== 'open') return
    event.preventDefault()
    ;(document.activeElement === back ? hit : back).focus({ preventScroll: true })
  }, { signal: controller.signal })

  return {
    open(): Promise<void> {
      if (disposed || state === 'open') return Promise.resolve()
      if (state === 'opening') return opening!
      state = 'opening'
      scene.dataset.state = state
      scene.inert = true
      hit.disabled = back.disabled = true
      pointerInside = focusInside = touchInside = false
      clearSignals(true)
      opening = (async () => {
        try {
          await Promise.all([...host.querySelectorAll('img'), ghostSource].map(image => image.decode()))
          if (disposed) return
          scene.style.opacity = '0'
          host.hidden = false
          const distance = innerHeight - rise.getBoundingClientRect().top + 24
          entrance = rise.animate([{ transform: `translateY(${distance}px)` }, { transform: 'translateY(0)' }], {
            duration: motion.matches ? 0 : 700, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both',
          })
          await Promise.all([fadeScene(0, 1), entrance.finished.catch(() => undefined)])
          if (disposed) return
          entrance?.cancel()
          entrance = undefined
          state = 'open'
          scene.dataset.state = state
          scene.inert = false
          hit.disabled = back.disabled = false
          back.focus({ preventScroll: true })
          updateInspection()
        } catch (error) {
          clearSignals(true)
          entrance?.cancel()
          entrance = undefined
          host.hidden = true
          state = 'closed'
          throw error
        }
      })()
      return opening
    },
    dispose() {
      disposed = true
      clearSignals(true)
      entrance?.cancel()
      sceneFade?.cancel()
      controller.abort()
      size.disconnect()
      host.replaceChildren()
    },
  }
}
