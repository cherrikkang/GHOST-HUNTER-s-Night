import { myRoom, type HuntLocation } from './locations'

export type HuntAction = 'detector' | 'todo' | 'previous' | 'next'
export type HuntActionDetail = { action: HuntAction; locationId: string }
export type HuntOptions = { onAction?: (detail: HuntActionDetail) => void }

/** Reusable room scene. Future location changes replace only background + label. */
export function mountHunt(host: HTMLElement, options: HuntOptions = {}) {
  const controller = new AbortController()
  host.innerHTML = `
    <main class="hunt" aria-label="유령 사냥 — My Room">
      <img class="hunt-background" src="${myRoom.background}" width="2880" height="1800" alt="" draggable="false" />
      <div class="hunt-hud" inert aria-hidden="true">
        <div class="hunt-composition">
          <img class="hunt-logo" src="/intro/title-ghosts.png" width="1891" height="1184" alt="Ghost Hunter’s Night!" draggable="false" />
          <button class="hunt-button hunt-detector" data-action="detector" type="button" aria-label="Ghost Detector" disabled><img src="/hunt/detector.png" width="347" height="369" alt="" draggable="false" /></button>
          <button class="hunt-button hunt-todo" data-action="todo" type="button" aria-label="To do list" disabled><img src="/hunt/todo.png" width="231" height="247" alt="" draggable="false" /></button>
          <button class="hunt-button hunt-arrow hunt-previous" data-action="previous" type="button" aria-label="이전 장소" disabled><span class="hunt-arrow-art hunt-arrow-art--left" aria-hidden="true"></span></button>
          <img class="hunt-location" src="${myRoom.label.src}" width="${myRoom.label.width}" height="${myRoom.label.height}" alt="My Room" draggable="false" />
          <button class="hunt-button hunt-arrow hunt-next" data-action="next" type="button" aria-label="다음 장소" disabled><span class="hunt-arrow-art hunt-arrow-art--right" aria-hidden="true"></span></button>
        </div>
      </div>
    </main>`
  const scene = host.querySelector<HTMLElement>('.hunt')!
  const hud = host.querySelector<HTMLElement>('.hunt-hud')!
  const background = host.querySelector<HTMLImageElement>('.hunt-background')!
  const label = host.querySelector<HTMLImageElement>('.hunt-location')!
  const buttons = [...host.querySelectorAll<HTMLButtonElement>('.hunt-button')]
  const buttonSizes = new ResizeObserver(entries => {
    for (const entry of entries) {
      if (entry.contentRect.width > 0) {
        (entry.target as HTMLElement).style.setProperty('--hover-scale', String(1 + 3 / entry.contentRect.width))
      }
    }
  })
  buttons.forEach(button => buttonSizes.observe(button))
  let location = myRoom
  let ready = false
  let disposed = false
  let revealing: Promise<void> | undefined
  let revealTimer: ReturnType<typeof setTimeout> | undefined
  let resolveReveal: (() => void) | undefined
  let locationRequest = 0

  const enable = () => {
    if (disposed || ready) return
    ready = true
    clearTimeout(revealTimer)
    hud.inert = false
    hud.removeAttribute('aria-hidden')
    buttons.forEach(button => { button.disabled = false })
    // Move keyboard focus off the disabled menu item without scrolling.
    buttons[0]?.focus({ preventScroll: true })
    resolveReveal?.()
  }
  scene.addEventListener('transitionend', (event) => {
    if (revealing && event.target === scene && event.propertyName === 'opacity') enable()
  }, { signal: controller.signal })

  buttons.forEach(button => button.addEventListener('click', (event) => {
    event.stopPropagation()
    if (!ready) return
    const detail: HuntActionDetail = {
      action: button.dataset.action as HuntAction,
      locationId: location.id,
    }
    options.onAction?.(detail)
    host.dispatchEvent(new CustomEvent<HuntActionDetail>('hunt:action', { detail }))
  }, { signal: controller.signal }))

  return {
    reveal(): Promise<void> {
      if (revealing) return revealing
      if (disposed) return Promise.resolve()
      revealing = new Promise<void>(resolve => { resolveReveal = resolve })
      const arrows = new Image()
      arrows.src = '/hunt/arrows.png'
      void Promise.all([...host.querySelectorAll('img'), arrows].map(image => image.decode().catch(() => undefined))).then(() => {
        if (disposed) return
        host.hidden = false
        // Establish opacity:0 before the visible class, including cached images.
        void scene.offsetWidth
        scene.classList.add('hunt--visible')
        revealTimer = setTimeout(enable, matchMedia('(prefers-reduced-motion: reduce)').matches ? 220 : 800)
      })
      return revealing
    },
    async setLocation(next: HuntLocation): Promise<void> {
      const request = ++locationRequest
      const nextBackground = new Image()
      const nextLabel = new Image()
      nextBackground.src = next.background
      nextLabel.src = next.label.src
      await Promise.all([nextBackground.decode(), nextLabel.decode()])
      if (disposed || request !== locationRequest) return
      background.src = next.background
      label.src = next.label.src
      label.width = next.label.width
      label.height = next.label.height
      label.alt = next.name
      scene.setAttribute('aria-label', `유령 사냥 — ${next.name}`)
      location = next
    },
    dispose() {
      disposed = true
      controller.abort()
      buttonSizes.disconnect()
      clearTimeout(revealTimer)
      resolveReveal?.()
      host.replaceChildren()
    },
  }
}
