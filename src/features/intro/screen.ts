/** Intro only. A later stage can listen for `intro:dismissed` on the host. */
export function mountIntro(host: HTMLElement): () => void {
  const controller = new AbortController()
  host.innerHTML = `
    <main class="intro" aria-label="GHOST HUNTER’s Night 인트로">
      <img class="intro-room" src="/intro/room.png" width="2880" height="1800" alt="" fetchpriority="high" draggable="false" />
      <div class="intro-composition">
        <div class="intro-title-position">
          <img class="intro-title" src="/intro/title-ghosts.png" width="1891" height="1184" alt="Ghost Hunter’s Night!" fetchpriority="high" draggable="false" />
        </div>
        <img class="intro-prompt" src="/intro/click-anywhere.png" width="604" height="68" alt="Click anywhere on the screen!" draggable="false" />
      </div>
      <button class="intro-continue" type="button" aria-label="화면을 클릭하여 인트로 닫기"></button>
    </main>`

  const intro = host.querySelector<HTMLElement>('.intro')!
  const button = host.querySelector<HTMLButtonElement>('.intro-continue')!
  let leaving = false
  let finished = false
  let fallback: ReturnType<typeof setTimeout> | undefined

  const finish = () => {
    if (finished) return
    finished = true
    clearTimeout(fallback)
    intro.remove()
    host.dispatchEvent(new CustomEvent('intro:dismissed'))
  }

  button.addEventListener('click', () => {
    if (leaving) return
    leaving = true
    button.disabled = true
    intro.classList.add('intro--leaving')
    // Retain a blank dark stage; the next screen is intentionally not implemented.
    fallback = setTimeout(finish, 1000)
  }, { signal: controller.signal })

  intro.addEventListener('transitionend', (event) => {
    if (leaving && event.target === intro && event.propertyName === 'opacity') finish()
  }, { signal: controller.signal })

  return () => {
    controller.abort()
    clearTimeout(fallback)
    host.replaceChildren()
  }
}
