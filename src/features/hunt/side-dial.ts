import './side-dial.css'
export type DialAction = 'id' | 'weapon' | 'hand'
type Tracking = { state: 'off' | 'loading' | 'running'; message: string }

/** Selection is a UI state, independent of equipped weapon and camera state. */
export function mountSideDial(hud: HTMLElement, onSelect: (action: DialAction) => void, onHand: () => void) {
  const events = new AbortController(), motion = matchMedia('(prefers-reduced-motion: reduce)')
  const root = document.createElement('aside')
  root.className = 'hunt-dial'; root.setAttribute('aria-label', '사냥 사이드 메뉴')
  root.dataset.open = 'true'; root.dataset.selected = 'weapon'
  const kinds: DialAction[] = ['id', 'weapon', 'hand']
  const labels = ['내 ID 카드 보기', '무기 선택', 'Catch by Hand! — 손으로 잡기 시작·종료']
  root.innerHTML = `<div class="dial-surface" aria-hidden="true"><img src="./hunt/dial/circle.png" alt="" /></div>
    <div class="dial-items">${kinds.map((kind, i) => `<button class="dial-item" data-kind="${kind}" type="button" aria-label="${labels[i]}" aria-pressed="${kind === 'weapon'}"><img src="./hunt/dial/${kind}.png" alt="" draggable="false" />${kind === 'hand' ? '<span class="dial-camera-state" hidden aria-label="카메라 작동 중"></span>' : ''}</button>`).join('')}</div>
    <button class="dial-toggle" type="button" aria-label="사이드 메뉴 닫기" aria-expanded="true"><img src="./hunt/dial/close.png" alt="" /></button>
    <p class="dial-message" role="status" aria-live="polite" hidden></p>`
  hud.append(root)
  const items = root.querySelector<HTMLElement>('.dial-items')!, buttons = [...root.querySelectorAll<HTMLButtonElement>('.dial-item')]
  const toggle = root.querySelector<HTMLButtonElement>('.dial-toggle')!, art = toggle.querySelector('img')!
  const message = root.querySelector<HTMLElement>('.dial-message')!, indicator = root.querySelector<HTMLElement>('.dial-camera-state')!
  let selected: DialAction = 'weapon', opened = true, enabled = false, disposed = false
  let angle = -120, target = angle, frame = 0, epoch = 0
  let tracking: Tracking = { state: 'off', message: '' }
  function paint() {
    buttons.forEach((button, i) => {
      const radians = (i * 120 + angle) * Math.PI / 180
      // Project the same dial arc into the visible half-circle. Only positions
      // turn; the icon artwork and its lettering always stay upright.
      button.style.left = `${(0.23 + .13 * Math.cos(radians)) * 100 / (410 / 700)}%`
      button.style.top = `${(0.5 + .32 * Math.sin(radians)) * 100}%`
      button.dataset.selected = String(button.dataset.kind === selected)
      button.setAttribute('aria-pressed', String(button.dataset.kind === selected))
    })
    root.dataset.selected = selected
  }
  function hint() {
    const show = opened && selected === 'hand' && enabled
    message.hidden = !show
    message.textContent = '영상은 표시·저장하지 않아요. ' + (tracking.message || '검지로 유령에 닿으세요. 다시 누르면 종료돼요.')
    root.dataset.camera = tracking.state
    indicator.hidden = tracking.state === 'off'
    indicator.classList.toggle('is-loading', tracking.state === 'loading')
  }
  function cancel() { epoch++; cancelAnimationFrame(frame); frame = 0; angle = target; paint() }
  function select(kind: DialAction) {
    if (!enabled || !opened || disposed) return
    const token = ++epoch
    cancelAnimationFrame(frame); frame = 0
    selected = kind
    const base = -kinds.indexOf(kind) * 120
    target = base + Math.round((angle - base) / 360) * 360
    const from = angle, started = performance.now(), duration = motion.matches ? 0 : 400
    paint(); hint()
    // Request camera access in this direct click, never after an animation.
    if (kind === 'hand') onHand()
    function tick(now: number) {
      if (disposed || token !== epoch) return
      const p = duration ? Math.min(1, (now - started) / duration) : 1
      const ease = p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2
      angle = from + (target - from) * ease; paint()
      if (p < 1) frame = requestAnimationFrame(tick)
      else { frame = 0; if (kind !== 'hand' && enabled) onSelect(kind) }
    }
    frame = requestAnimationFrame(tick)
  }
  buttons.forEach(button => button.addEventListener('click', event => {
    event.stopPropagation(); select(button.dataset.kind as DialAction)
  }, { signal: events.signal }))
  toggle.addEventListener('click', event => {
    event.stopPropagation(); if (!enabled) return
    cancel(); opened = !opened; root.dataset.open = String(opened)
    items.inert = !opened; toggle.setAttribute('aria-expanded', String(opened))
    toggle.setAttribute('aria-label', `사이드 메뉴 ${opened ? '닫기' : '열기'}`)
    art.src = `./hunt/dial/${opened ? 'close' : 'open'}.png`; hint()
  }, { signal: events.signal })
  // The painted green surface blocks capture; its collapsed/off-screen part
  // has no fixed overlay over the playing area.
  root.addEventListener('click', event => event.stopPropagation(), { signal: events.signal })
  paint(); hint()
  return {
    setEnabled(value: boolean) { enabled = value; if (!value) cancel(); root.inert = !value; hint() },
    tracking(value: Tracking) { tracking = value; hint() },
    focus(kind: DialAction) { if (opened) buttons[kinds.indexOf(kind)]?.focus({ preventScroll: true }); else toggle.focus({ preventScroll: true }) },
    dispose() { disposed = true; cancel(); events.abort(); root.remove() },
  }
}
