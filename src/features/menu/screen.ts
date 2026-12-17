import { createMenuSelectSound } from './select-sound'

export const menuItems = [
  { id: 'hunter-id', image: 'hunter-id.png', label: 'GET YOUR HUNTER ID' },
  { id: 'weapon', image: 'weapon.png', label: 'CHOOSE YOUR WEAPON' },
  { id: 'hunt', image: 'hunt.png', label: 'GO GHOST HUNTING' },
  { id: 'archive', image: 'archive.png', label: 'HUNTER ARCHIVE' },
] as const

export type MenuAction = typeof menuItems[number]['id']
export type MenuOptions = { onSelect?: (action: MenuAction) => void }

/** Independent hooks for destinations. Unconnected actions leave the menu intact. */
export function mountMenu(host: HTMLElement, options: MenuOptions = {}) {
  const controller = new AbortController()
  const selectSound = createMenuSelectSound(controller.signal)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  host.innerHTML = `
    <main class="menu" aria-label="GHOST HUNTER’s Night 메인 메뉴">
      <img class="intro-room" src="./intro/room.png" width="2880" height="1800" alt="" draggable="false" />
      <div class="menu-foreground" inert aria-hidden="true">
        <div class="menu-composition">
          <img class="menu-title" src="./intro/title-ghosts.png" width="1891" height="1184" alt="Ghost Hunter’s Night!" draggable="false" />
          <nav class="menu-controls" aria-label="헌터 메뉴">
            <div class="menu-signal" aria-hidden="true">
              <img class="menu-signal-fixed" src="./menu/signal.png" width="614" height="204" alt="" draggable="false" />
              <img class="menu-signal-wave" src="./menu/signal.png" width="614" height="204" alt="" draggable="false" />
            </div>
            <div class="menu-buttons">
              ${menuItems.map(item => `<button class="menu-button" type="button" data-action="${item.id}" aria-label="${item.label}" disabled><img src="./menu/${item.image}" width="962" height="187" alt="" draggable="false" /></button>`).join('')}
            </div>
          </nav>
        </div>
      </div>
    </main>`
  const foreground = host.querySelector<HTMLElement>('.menu-foreground')!
  const wave = host.querySelector<HTMLElement>('.menu-signal-wave')!
  const buttons = [...host.querySelectorAll<HTMLButtonElement>('.menu-button')]
  let ready = false
  let revealed = false
  let disposed = false
  let revealTimer: ReturnType<typeof setTimeout> | undefined
  let signalTimer: ReturnType<typeof setTimeout> | undefined
  let glitch: Animation | undefined

  const scheduleSignal = () => {
    clearTimeout(signalTimer)
    if (!ready || disposed || motion.matches || document.hidden) return
    signalTimer = setTimeout(() => {
      glitch = wave.animate([
        { transform: 'translate(0, 0)', filter: 'brightness(1)', offset: 0 },
        { transform: 'translate(0.7px, -0.5px)', filter: 'brightness(1.16)', offset: 0.16 },
        { transform: 'translate(-0.8px, 0)', filter: 'brightness(0.9)', offset: 0.3 },
        { transform: 'translate(0, 0)', filter: 'brightness(1)', offset: 0.49 },
        { transform: 'translate(0.4px, 0.4px)', filter: 'brightness(1.1)', offset: 0.68 },
        { transform: 'translate(0, 0)', filter: 'brightness(1)', offset: 1 },
      ], { duration: 180 + Math.random() * 100, easing: 'linear' })
      scheduleSignal()
    }, 2400 + Math.random() * 4800)
  }
  const updateMotion = () => {
    glitch?.cancel()
    scheduleSignal()
  }
  motion.addEventListener('change', updateMotion, { signal: controller.signal })
  document.addEventListener('visibilitychange', updateMotion, { signal: controller.signal })

  const enable = () => {
    if (disposed || ready) return
    ready = true
    clearTimeout(revealTimer)
    foreground.inert = false
    foreground.removeAttribute('aria-hidden')
    buttons.forEach(button => { button.disabled = false })
    scheduleSignal()
  }
  foreground.addEventListener('transitionend', (event) => {
    if (revealed && event.target === foreground && event.propertyName === 'opacity') enable()
  }, { signal: controller.signal })

  buttons.forEach(button => {
    button.addEventListener('pointerenter', (event) => {
      if (ready && event.pointerType === 'mouse') selectSound.play()
    }, { signal: controller.signal })
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      if (!ready) return
      const action = button.dataset.action as MenuAction
      options.onSelect?.(action)
      host.dispatchEvent(new CustomEvent<MenuAction>('menu:select', { detail: action }))
    }, { signal: controller.signal })
  })

  const suspend = () => {
    ready = false
    selectSound.stop()
    clearTimeout(revealTimer)
    clearTimeout(signalTimer)
    glitch?.cancel()
    foreground.inert = true
    foreground.setAttribute('aria-hidden', 'true')
    buttons.forEach(button => { button.disabled = true })
  }

  return {
    suspend,
    resetForIntro() {
      suspend()
      revealed = false
      foreground.classList.remove('menu-foreground--visible')
    },
    resume(action?: MenuAction) {
      if (disposed) return
      enable()
      if (action) buttons.find(button => button.dataset.action === action)?.focus({preventScroll:true})
    },
    async reveal() {
      if (revealed || disposed) return
      revealed = true
      // Wait for all menu artwork before revealing it; a click cannot activate a
      // destination during loading or the reveal, including a delayed touch click.
      await Promise.all([...host.querySelectorAll('img')].map(image => image.decode().catch(() => undefined)))
      if (disposed) return
      foreground.classList.add('menu-foreground--visible')
      revealTimer = setTimeout(enable, motion.matches ? 220 : 800)
    },
    dispose() {
      disposed = true
      controller.abort()
      clearTimeout(revealTimer)
      clearTimeout(signalTimer)
      glitch?.cancel()
      host.replaceChildren()
    },
  }
}
