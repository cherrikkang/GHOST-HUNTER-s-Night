import { compressWallPhoto, wallClient } from './client'
import './style.css'

export type PublishedPhoto = { id: string; page: number }

export function mountWallPublish(host: HTMLElement, onPublished: (photo: PublishedPhoto) => void) {
  const dialog = document.createElement('dialog')
  dialog.className = 'wall-dialog wall-publish'
  dialog.setAttribute('aria-label', 'Hunter Wall에 사진 게시')
  dialog.innerHTML = `
    <img alt="게시할 최종 사진" hidden>
    <p>이 사진을 Hunter Wall에 남길까요?<br>게시하면 다른 방문자도 사진을 볼 수 있어요.</p>
    <div class="wall-dialog-actions"><button type="button" data-publish>게시하기</button><button type="button" data-cancel autofocus>취소</button></div>
    <p class="wall-dialog-status" role="status" hidden></p>`
  host.append(dialog)
  const image = dialog.querySelector('img')!
  const submit = dialog.querySelector<HTMLButtonElement>('[data-publish]')!
  const cancel = dialog.querySelector<HTMLButtonElement>('[data-cancel]')!
  const status = dialog.querySelector<HTMLElement>('[role=status]')!
  let url = '', pending = false, epoch = 0
  let photo: { id: string; image: Blob } | undefined

  function report(message: string) {
    status.textContent = message
    status.hidden = !message
  }

  function close() {
    epoch++
    if (dialog.open) dialog.close()
    pending = false
    photo = undefined
    image.removeAttribute('src')
    image.hidden = true
    if (url) URL.revokeObjectURL(url)
    url = ''
  }

  cancel.addEventListener('click', close)
  dialog.addEventListener('cancel', event => {
    event.preventDefault()
    if (!pending) close()
  })
  submit.addEventListener('click', async () => {
    if (!photo || pending) return
    const attempt = epoch
    pending = submit.disabled = cancel.disabled = true
    report('사진을 게시하고 있어요…')
    try {
      const result = await wallClient.publish(photo.id, photo.image)
      if (epoch !== attempt) return
      close()
      onPublished(result)
    } catch (error) {
      if (epoch !== attempt) return
      report(error instanceof Error ? error.message : '게시하지 못했어요. 다시 시도해 주세요.')
      pending = submit.disabled = cancel.disabled = false
    }
  })

  return {
    get open() { return dialog.open },
    async show(id: string, render: () => Promise<Blob>) {
      if (dialog.open) return
      const attempt = ++epoch
      submit.disabled = true
      cancel.disabled = false
      report('최종 사진을 준비하고 있어요…')
      dialog.showModal()
      try {
        const original = await render()
        if (epoch !== attempt) return
        const prepared = wallClient.connected ? await compressWallPhoto(original) : original
        if (epoch !== attempt) return
        url = URL.createObjectURL(prepared)
        image.src = url
        image.hidden = false
        photo = { id, image: prepared }
        submit.disabled = !wallClient.connected
        report(wallClient.connected ? '' : '로컬 미리보기 · 공개 저장소가 아직 연결되지 않았어요.')
      } catch {
        if (epoch === attempt) report('사진을 준비하지 못했어요. 취소 후 다시 시도해 주세요.')
      }
    },
    close,
  }
}
