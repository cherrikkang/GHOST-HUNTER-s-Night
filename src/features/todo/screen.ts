type TodoOptions = {
  onBeforeClose: () => void
  onClosed: () => void
}

/** A dedicated scene, shared by all rooms; the memo is one unmodified image. */
export function mountTodo(host: HTMLElement, options: TodoOptions) {
  const controller = new AbortController()
  host.innerHTML = `
    <section class="todo-detail" role="dialog" aria-modal="true" aria-label="To do list">
      <img class="todo-background" src="/todo/background.png" width="2880" height="1800" alt="" draggable="false" />
      <div class="todo-composition">
        <div class="todo-note-position"><img class="todo-note" src="/todo/note.png" width="1119" height="1207" alt="To do list. Checked: 1. Watch Ghostbusters! 2. Check if my ghost detector works. 3. Drink an energy drink. Unchecked: 4. Start ghost hunting at 9 PM!! P.S. DON'T FALL ASLEEP!!!" draggable="false" /></div>
        <button class="todo-back" type="button" aria-label="Back — 이전 장소로 돌아가기" disabled><img src="/todo/back.png" width="160" height="174" alt="" draggable="false" /></button>
      </div>
    </section>`
  const scene = host.querySelector<HTMLElement>('.todo-detail')!
  const back = host.querySelector<HTMLButtonElement>('.todo-back')!
  let state: 'closed' | 'opening' | 'open' | 'closing' = 'closed'
  let disposed = false
  let opening: Promise<void> | undefined
  let animation: Animation | undefined
  const size = new ResizeObserver(entries => {
    const width = entries[0]?.contentRect.width ?? 0
    if (width > 0) back.style.setProperty('--hover-scale', String(1 + 3 / width))
  })
  size.observe(back)

  const fade = async (from: number, to: number) => {
    animation = scene.animate([{ opacity: from }, { opacity: to }], {
      duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300,
      easing: 'ease-in-out', fill: 'both',
    })
    await animation.finished.catch(() => undefined)
    if (disposed) return
    scene.style.opacity = String(to)
    animation.cancel()
    animation = undefined
  }

  const close = async () => {
    if (disposed || state !== 'open') return
    state = 'closing'
    back.disabled = true
    scene.inert = true
    options.onBeforeClose()
    await fade(1, 0)
    if (disposed) return
    host.hidden = true
    state = 'closed'
    scene.dataset.state = state
    options.onClosed()
  }
  back.addEventListener('click', (event) => {
    event.stopPropagation()
    void close()
  }, { signal: controller.signal })
  scene.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
      event.preventDefault()
      if (state === 'open') back.focus({ preventScroll: true })
    }
  }, { signal: controller.signal })

  return {
    open(): Promise<void> {
      if (disposed || state === 'open') return Promise.resolve()
      if (state === 'opening') return opening!
      state = 'opening'
      scene.dataset.state = state
      scene.inert = true
      back.disabled = true
      opening = (async () => {
        try {
          await Promise.all([...host.querySelectorAll('img')].map(image => image.decode()))
          if (disposed) return
          scene.style.opacity = '0'
          host.hidden = false
          await fade(0, 1)
          if (disposed) return
          state = 'open'
          scene.dataset.state = state
          scene.inert = false
          back.disabled = false
          back.focus({ preventScroll: true })
        } catch (error) {
          host.hidden = true
          state = 'closed'
          throw error
        }
      })()
      return opening
    },
    dispose() {
      disposed = true
      animation?.cancel()
      controller.abort()
      size.disconnect()
      host.replaceChildren()
    },
  }
}
