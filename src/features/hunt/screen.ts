import { createRoomMusic } from './room-music'
import { mountCupcakeMission } from './cupcake-mission'
import { mountBackyardTwins } from './backyard-twins'
import { mountBackyardAmbient } from './backyard-ambient'
import { mountAtticUfo } from './attic-ufo'
import { mountAtticLava } from './attic-lava'
import { mountAtticRobot } from './attic-robot'
import { mountSideDial } from './side-dial'
import { mountMyRoomAmbient } from './my-room-ambient'
import { mountRhythm } from './rhythm'
import { mountLivingRoomDisco } from './living-room-disco'
import { allRoomsCleared, getCaptureProgress, hasRoomGhosts, captureDisco } from './progress'
import { huntLocations, myRoom, type HuntLocation } from './locations'
import { mountMyRoomCapture } from './my-room-capture'

export type HuntAction = 'id' | 'weapon' | 'home' | 'detector' | 'todo' | 'wall' | 'previous' | 'next'
export type HuntActionDetail = { action: HuntAction; locationId: string }
export type HuntOptions = { onAction?: (detail: HuntActionDetail) => void; onVictory?: () => void }

/** One persistent HUD; paired image layers crossfade without replacing controls. */
export function mountHunt(host: HTMLElement, options: HuntOptions = {}) {
  const controller = new AbortController()
  const initial = getCaptureProgress(myRoom.id)
  host.innerHTML = `
    <main class="hunt" aria-label="유령 사냥 — My Room" data-location-id="my-room" data-transitioning="false">
      <img class="hunt-background is-current" data-location-id="my-room" src="${myRoom.background}" width="2880" height="1800" alt="" draggable="false" />
      <img class="hunt-background" src="${myRoom.background}" width="2880" height="1800" alt="" draggable="false" hidden />
      <div class="hunt-hud" inert aria-hidden="true">
        <div class="hunt-composition">
          <button class="hunt-button hunt-logo" data-action="home" type="button" aria-label="처음 시작 장면으로 돌아가기" disabled><img src="./intro/title-ghosts.png" width="1891" height="1184" alt="Ghost Hunter’s Night!" draggable="false" /></button>
          <output class="hunt-counter" aria-label="일반 유령 포획 수">${initial.count}/${initial.target}</output>
          <p class="hunt-clear" role="status" hidden>모든 구역의 일반 유령 포획 완료!</p>
          <button class="hunt-button hunt-detector" data-action="detector" type="button" aria-label="Ghost Detector" disabled><img src="./hunt/detector.png" width="347" height="369" alt="" draggable="false" /></button>
          <button class="hunt-button hunt-todo" data-action="todo" type="button" aria-label="To do list" disabled><img src="./hunt/todo.png" width="231" height="247" alt="" draggable="false" /></button>
          <button class="hunt-button hunt-wall" data-action="wall" type="button" aria-label="Hunter Wall" disabled><img src="./hunter-wall/icon.png" width="239" height="183" alt="" draggable="false" /></button>
          <button class="hunt-button hunt-arrow hunt-previous" data-action="previous" type="button" aria-label="이전 장소" disabled><span class="hunt-arrow-art hunt-arrow-art--left" aria-hidden="true"></span></button>
          <div class="hunt-location" role="status" aria-live="polite" aria-atomic="true">
            <img class="hunt-location-image is-current" data-location-id="my-room" src="${myRoom.label.src}" width="${myRoom.label.width}" height="${myRoom.label.height}" alt="My Room" draggable="false" />
            <img class="hunt-location-image" src="${myRoom.label.src}" width="${myRoom.label.width}" height="${myRoom.label.height}" alt="" aria-hidden="true" draggable="false" hidden />
          </div>
          <button class="hunt-button hunt-arrow hunt-next" data-action="next" type="button" aria-label="다음 장소" disabled><span class="hunt-arrow-art hunt-arrow-art--right" aria-hidden="true"></span></button>
        </div>
      </div>
    </main>`
  const scene = host.querySelector<HTMLElement>('.hunt')!
  const hud = host.querySelector<HTMLElement>('.hunt-hud')!
  const roomMusic=createRoomMusic(scene,controller.signal)
  const ambient = mountMyRoomAmbient(scene)
  const atticRobot = mountAtticRobot(scene)
  const atticLava = mountAtticLava(scene)
  const atticUfo = mountAtticUfo(scene)
  const backyardAmbient = mountBackyardAmbient(scene)
  const capture = mountMyRoomCapture(scene)
  const backyardTwins = mountBackyardTwins(scene,talking=>{roomMusic.setDialogue(talking);if(talking)capture.pause(true);else if(!suspended&&ready&&scene.dataset.locationId==='backyard')capture.resume()})
  const cupcake = mountCupcakeMission(scene,capture,busy=>{if(busy)capture.pause(true);else if(!suspended&&ready&&scene.dataset.locationId==='backyard')capture.resume()})
  scene.addEventListener('backyard:twins-complete',event=>cupcake.start((event as CustomEvent).detail?.source),{signal:controller.signal})
  const dial = mountSideDial(hud, action => {
    if (!ready || suspended || scene.dataset.transitioning === 'true') return
    const detail: HuntActionDetail = { action: action as 'id' | 'weapon', locationId: location.id }
    options.onAction?.(detail)
    host.dispatchEvent(new CustomEvent<HuntActionDetail>('hunt:action', { detail }))
  }, () => { if (ready && !suspended && scene.dataset.transitioning !== 'true') capture.toggleTracking() })
  scene.addEventListener('capture:tracking', event => dial.tracking((event as CustomEvent).detail), { signal: controller.signal })
  dial.tracking(capture.trackingStatus())
  dial.setEnabled(false)
  const disco = mountLivingRoomDisco(scene,()=>{void rhythm.open()})
  const rhythm = mountRhythm(scene, active => {
    roomMusic.setGame(active)
    if (!suspended && !disposed) {
      hud.inert = active
      dial.setEnabled(!active)
      if (!active) capture.resume()
    }
    disco.game(active)
    if (active) capture.pause()
  }, () => { if (captureDisco()) disco.refresh() })
  const counter = scene.querySelector<HTMLOutputElement>('.hunt-counter')!
  const clear = scene.querySelector<HTMLElement>('.hunt-clear')!
  let victoryStarted = false
  function updateCounter() {
    const { count, target } = getCaptureProgress(scene.dataset.locationId)
    counter.textContent = `${count}/${target}`
    const cleared = allRoomsCleared()
    clear.hidden = !cleared
    scene.dataset.cleared = String(cleared)
  }
  updateCounter()
  scene.addEventListener('capture:success', () => {
    updateCounter()
    if (victoryStarted || scene.dataset.cleared !== 'true' || !options.onVictory) return
    victoryStarted = true
    scene.inert = true
    const lastEffects = [...scene.querySelectorAll('.room-ghost.is-captured img, .hammer-impact')]
      .flatMap(element => element.getAnimations({ subtree: true }).map(animation => animation.finished))
    void Promise.allSettled(lastEffects).then(() => {
      if (!disposed) options.onVictory?.()
    })
  }, { signal: controller.signal })
  const backgrounds = [...host.querySelectorAll<HTMLImageElement>('.hunt-background')]
  const labels = [...host.querySelectorAll<HTMLImageElement>('.hunt-location-image')]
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
  let suspended = false
  let disposed = false
  let revealing: Promise<void> | undefined
  let revealTimer: ReturnType<typeof setTimeout> | undefined
  let resolveReveal: (() => void) | undefined
  let activeLayer = 0
  let requestedIndex = 0
  let locationQueue = Promise.resolve()
  let navigationEpoch = 0
  let locationAnimations: Animation[] = []
  const preloadCache = new Map<string, Promise<void>>()

  const preload = (next: HuntLocation): Promise<void> => {
    const key = `${next.background}|${next.label.src}`
    const existing = preloadCache.get(key)
    if (existing) return existing
    const background = new Image()
    const label = new Image()
    background.src = next.background
    label.src = next.label.src
    const pending = Promise.all([background.decode(), label.decode()]).then(() => undefined)
    preloadCache.set(key, pending)
    // A failed request can be retried; it never removes the displayed room.
    void pending.catch(() => preloadCache.delete(key))
    return pending
  }
  // Warm the rooms reachable from the current arrows when the hunt is visible.
  function preloadNeighbors() {
    const index = huntLocations.findIndex(room => room.id === location.id)
    for (const offset of [-1, 1]) {
      const neighbor = huntLocations[(index + offset + huntLocations.length) % huntLocations.length]!
      void preload(neighbor).catch(() => undefined)
    }
  }

  const changeLocation = async (next: HuntLocation, epoch: number): Promise<void> => {
    if (disposed || suspended || epoch !== navigationEpoch || next.id === location.id) return
    capture.deactivate()
    disco.deactivate()
    ambient.deactivate()
    atticRobot.deactivate()
    atticLava.deactivate()
    atticUfo.deactivate()
    backyardAmbient.deactivate()
    backyardTwins.deactivate()
    cupcake.deactivate()
    dial.setEnabled(false)
    scene.dataset.transitioning = 'true'
    try {
      await preload(next)
      if (disposed || suspended || epoch !== navigationEpoch) return
      const incoming = 1 - activeLayer
      const nextBackground = backgrounds[incoming]!
      const nextLabel = labels[incoming]!
      const oldBackground = backgrounds[activeLayer]!
      const oldLabel = labels[activeLayer]!
      nextBackground.src = next.background
      nextLabel.src = next.label.src
      nextLabel.width = next.label.width
      nextLabel.height = next.label.height
      nextLabel.alt = next.name
      nextBackground.dataset.locationId = next.id
      nextLabel.dataset.locationId = next.id
      await Promise.all([nextBackground.decode(), nextLabel.decode()])
      if (disposed || suspended || epoch !== navigationEpoch) return
      nextBackground.style.zIndex = '1'
      oldBackground.style.zIndex = '0'
      nextLabel.style.zIndex = '1'
      oldLabel.style.zIndex = '0'
      nextBackground.hidden = false
      nextLabel.hidden = false
      const timing: KeyframeAnimationOptions = {
        duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300,
        easing: 'ease-in-out', fill: 'both',
      }
      // Keep the old background fully opaque underneath. This avoids a dark dip
      // halfway through the fade, while both incoming images use the same clock.
      locationAnimations = [
        nextBackground.animate([{ opacity: 0 }, { opacity: 1 }], timing),
        nextLabel.animate([{ opacity: 0 }, { opacity: 1 }], timing),
        oldLabel.animate([{ opacity: 1 }, { opacity: 0 }], timing),
      ]
      const start = document.timeline.currentTime
      if (start !== null) locationAnimations.forEach(animation => { animation.startTime = start })
      await Promise.all(locationAnimations.map(animation => animation.finished.catch(() => undefined)))
      if (disposed || suspended || epoch !== navigationEpoch) return
      oldBackground.hidden = true
      oldLabel.hidden = true
      oldBackground.classList.remove('is-current')
      oldLabel.classList.remove('is-current')
      oldLabel.setAttribute('aria-hidden', 'true')
      nextBackground.classList.add('is-current')
      nextLabel.classList.add('is-current')
      nextLabel.removeAttribute('aria-hidden')
      locationAnimations.forEach(animation => animation.cancel())
      locationAnimations = []
      activeLayer = incoming
      location = next
      scene.dataset.locationId = next.id
      preloadNeighbors()
      roomMusic.setDialogue(false);roomMusic.setRoom(ready?next.id:'')
      updateCounter()
      counter.setAttribute('aria-label', `${next.name} 일반 유령 포획 수`)
      scene.setAttribute('aria-label', `유령 사냥 — ${next.name}`)
      if (ready && hasRoomGhosts(next.id)) capture.activate()
      if (ready && next.id === 'living-room') disco.activate()
      if (ready && next.id === 'my-room') ambient.activate()
      if (ready && next.id === 'attic') atticRobot.activate()
      if (ready && next.id === 'attic') atticLava.activate()
      if (ready && next.id === 'attic') atticUfo.activate()
      if (ready && next.id === 'backyard') backyardAmbient.activate()
      if (ready && next.id === 'backyard') {backyardTwins.activate();cupcake.activate()}
      host.dispatchEvent(new CustomEvent('hunt:locationchange', { detail: { locationId: next.id, name: next.name } }))
    } finally {
      if (!disposed && epoch === navigationEpoch) {
        scene.dataset.transitioning = 'false'
        dial.setEnabled(ready && !suspended)
        if (ready && !suspended && hasRoomGhosts(location.id) && scene.dataset.backyardDialogue !== 'true' && scene.dataset.cupcakeMissionActive !== 'true') capture.activate()
        if (ready && !suspended && location.id === 'living-room') disco.activate()
        if (ready && !suspended && location.id === 'my-room') ambient.activate()
        if (ready && !suspended && location.id === 'attic') atticRobot.activate()
        if (ready && !suspended && location.id === 'attic') atticLava.activate()
        if (ready && !suspended && location.id === 'attic') atticUfo.activate()
        if (ready && !suspended && location.id === 'backyard') backyardAmbient.activate()
        if (ready && !suspended && location.id === 'backyard') {backyardTwins.activate();cupcake.activate()}
      }
    }
  }

  const enqueueLocation = (next: HuntLocation): Promise<void> => {
    // Every click retains its place in order, including mixed left/right bursts.
    // A slower image decode can never overtake another background/label pair.
    const epoch = navigationEpoch
    const change = locationQueue.then(() => changeLocation(next, epoch))
    locationQueue = change.catch(() => undefined)
    return change
  }

  const enable = () => {
    if (disposed || ready) return
    ready = true
    preloadNeighbors()
    roomMusic.setRoom(location.id)
    dial.setEnabled(true)
    if (hasRoomGhosts(location.id)) capture.activate()
    if (location.id === 'living-room') disco.activate()
    if (location.id === 'my-room') ambient.activate()
    if (location.id === 'attic') atticRobot.activate()
    if (location.id === 'attic') atticLava.activate()
    if (location.id === 'attic') atticUfo.activate()
    if (location.id === 'backyard') backyardAmbient.activate()
    if (location.id === 'backyard') {backyardTwins.activate();cupcake.activate()}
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
    if (!ready || suspended) return
    const detail: HuntActionDetail = {
      action: button.dataset.action as HuntAction,
      locationId: location.id,
    }
    options.onAction?.(detail)
    host.dispatchEvent(new CustomEvent<HuntActionDetail>('hunt:action', { detail }))
    if (detail.action === 'previous' || detail.action === 'next') {
      const delta = detail.action === 'next' ? 1 : -1
      requestedIndex = (requestedIndex + delta + huntLocations.length) % huntLocations.length
      const next = huntLocations[requestedIndex]!
      void enqueueLocation(next).catch(() => {
        host.dispatchEvent(new CustomEvent('hunt:locationerror', { detail: { locationId: next.id } }))
      })
    }
  }, { signal: controller.signal }))

  function resume(focusAction: 'id' | 'weapon' | 'detector' | 'todo' | 'wall' = 'todo') {
    if (disposed) return
    suspended = false
    scene.inert = false
    roomMusic.setRoom(location.id)
    if (hasRoomGhosts(location.id)) capture.resume()
    dial.setEnabled(true)
    if (location.id === 'living-room') disco.activate()
    if (location.id === 'my-room') ambient.activate()
    if (location.id === 'attic') atticRobot.activate()
    if (location.id === 'attic') atticLava.activate()
    if (location.id === 'attic') atticUfo.activate()
    if (location.id === 'backyard') backyardAmbient.activate()
    if (location.id === 'backyard') {backyardTwins.activate();cupcake.activate()}
    hud.inert = false
    hud.removeAttribute('aria-hidden')
    buttons.forEach(button => { button.disabled = false })
    if (focusAction === 'id' || focusAction === 'weapon') dial.focus(focusAction)
    else host.querySelector<HTMLButtonElement>(`.hunt-${focusAction}`)?.focus({ preventScroll: true })
  }

  return {
    suspend(preserveCamera = false) {
      suspended = true
      roomMusic.setDialogue(false);roomMusic.setRoom('')
      dial.setEnabled(false)
      capture.pause(preserveCamera)
      disco.deactivate()
      ambient.deactivate()
      atticRobot.deactivate()
      atticLava.deactivate()
      atticUfo.deactivate()
      backyardAmbient.deactivate()
      backyardTwins.deactivate()
      cupcake.deactivate()
      // Freeze the last displayed location when opening a detail screen, even
      // if rapid arrow inputs have left a transition or queued moves pending.
      navigationEpoch++
      locationAnimations.forEach(animation => animation.cancel())
      locationAnimations = []
      backgrounds.forEach((image, index) => { image.hidden = index !== activeLayer })
      labels.forEach((image, index) => { image.hidden = index !== activeLayer })
      requestedIndex = huntLocations.findIndex(item => item.id === location.id)
      scene.dataset.transitioning = 'false'
      hud.inert = true
      hud.setAttribute('aria-hidden', 'true')
      buttons.forEach(button => { button.disabled = true })
    },
    resume,
    reveal(): Promise<void> {
      if (disposed) return Promise.resolve()
      if (revealing) {
        if (ready && suspended) {
          host.hidden = false
          resume()
        }
        return revealing
      }
      // The opening gesture may be what mounted this screen and its audio listeners.
      void roomMusic.unlock()
      revealing = new Promise<void>(resolve => { resolveReveal = resolve })
      const arrows = new Image()
      arrows.src = './hunt/arrows.png'
      const roomArtwork = [...scene.querySelectorAll('img')].filter(image => {
        const hidden = image.closest('[hidden]')
        return !hidden || hidden === host
      })
      void Promise.all([...roomArtwork, arrows].map(image => image.decode().catch(() => undefined))).then(() => {
        if (disposed) return
        host.hidden = false
        // Establish opacity:0 before the visible class, including cached images.
        void scene.offsetWidth
        scene.classList.add('hunt--visible')
        revealTimer = setTimeout(enable, matchMedia('(prefers-reduced-motion: reduce)').matches ? 220 : 800)
      })
      return revealing
    },
    setLocation(next: HuntLocation): Promise<void> {
      const index = huntLocations.findIndex(item => item.id === next.id)
      if (index >= 0) requestedIndex = index
      return enqueueLocation(next)
    },
    dispose() {
      disposed = true
      dial.dispose()
      capture.dispose()
      rhythm.dispose()
      disco.dispose()
      ambient.dispose()
      atticRobot.dispose()
      atticLava.dispose()
      atticUfo.dispose()
      backyardAmbient.dispose()
      backyardTwins.dispose()
      cupcake.dispose()
      controller.abort()
      buttonSizes.disconnect()
      clearTimeout(revealTimer)
      locationAnimations.forEach(animation => animation.cancel())
      preloadCache.clear()
      resolveReveal?.()
      host.replaceChildren()
    },
  }
}
