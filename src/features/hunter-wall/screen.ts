import { wallClient, type WallPage, type WallPhoto } from './client'
import type { PublishedPhoto } from './publish'
import './style.css'

const colors = ['#bbf44a', '#a765e3', '#ff459f', '#45e2dd']

export function mountHunterWall(host: HTMLElement, options: { onBack: () => void; onPhoto: () => void }) {
  host.innerHTML = `
    <section class="wall-screen" aria-label="Hunter Wall 공개 사진 게시판">
      <div class="wall-board">
        <img class="wall-board-art" src="./hunter-wall/board.jpg" alt="" loading="lazy">
        <div class="wall-photos"></div>
        <button class="wall-art-button wall-back" type="button" aria-label="사냥 화면으로 돌아가기"><img src="./todo/back.png" alt=""></button>
        <button class="wall-art-button wall-previous" type="button" aria-label="이전 사진 페이지" disabled><img src="./archive/left.png" alt=""></button>
        <button class="wall-art-button wall-next" type="button" aria-label="다음 사진 페이지" disabled><img src="./archive/right.png" alt=""></button>
        <button class="wall-art-button wall-camera" type="button" aria-label="Take a Photo — 포토부스 열기"><img src="./hunter-wall/take-photo.png" alt=""></button>
        <p class="wall-empty" hidden>아직 게시된 사진이 없어요.</p>
        <p class="wall-page" aria-live="polite"></p>
      </div>
      <div class="wall-information">
        <p class="wall-status" role="status" hidden></p><button class="wall-retry" type="button" hidden>다시 불러오기</button>
        <p>같은 브라우저에서 내 사진을 관리할 수 있어요. 다른 기기를 쓰거나 브라우저 데이터를 지우면 작성자를 확인할 수 없어요.</p>
      </div>
      <dialog class="wall-dialog wall-preview" aria-label="Hunter Wall 사진 미리보기">
        <div class="wall-preview-toolbar">
          <button class="wall-download" type="button">저장하기</button>
          <button class="wall-close-preview" type="button" autofocus>닫기</button>
        </div>
        <p class="wall-dialog-status" role="status" hidden></p>
        <img alt="Hunter Wall에 게시된 헌터 사진">
        <p class="wall-preview-owner" hidden>내 사진</p>
        <div class="wall-dialog-actions">
          <button class="wall-delete" type="button" hidden>사진 삭제</button>
        </div>
        <div class="wall-confirm-delete" hidden>
          <p>내 사진을 Hunter Wall에서 삭제할까요?</p>
          <div class="wall-dialog-actions"><button type="button" data-delete>삭제하기</button><button type="button" data-keep>취소</button></div>
        </div>
      </dialog>
    </section>`
  const q = <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector)!
  const events = new AbortController()
  const { signal } = events
  const photos = q('.wall-photos')
  const back = q<HTMLButtonElement>('.wall-back')
  const previous = q<HTMLButtonElement>('.wall-previous')
  const next = q<HTMLButtonElement>('.wall-next')
  const retry = q<HTMLButtonElement>('.wall-retry')
  const status = q('.wall-status')
  const dialog = q<HTMLDialogElement>('.wall-preview')
  const previewImage = q<HTMLImageElement>('.wall-preview img')
  const closePreview = q<HTMLButtonElement>('.wall-close-preview')
  const save = q<HTMLButtonElement>('.wall-download')
  const remove = q<HTMLButtonElement>('.wall-delete')
  const confirm = q('.wall-confirm-delete')
  const deleteButton = q<HTMLButtonElement>('[data-delete]')
  const keep = q<HTMLButtonElement>('[data-keep]')
  const previewStatus = q('.wall-preview [role=status]')
  let current: WallPage | undefined
  let request: AbortController | undefined
  let targetPage: number | undefined
  let freshId: string | undefined
  let selected: WallPhoto | undefined
  let downloadRequest: AbortController | undefined
  let deleting = false
  let returnPage: number | undefined

  function report(message: string, allowRetry = false) {
    status.textContent = message
    status.hidden = !message
    retry.hidden = !allowRetry
  }

  function reportPreview(message: string) {
    previewStatus.textContent = message
    previewStatus.hidden = !message
  }

  function preview(photo: WallPhoto) {
    stopDownload()
    selected = photo
    previewImage.src = photo.imageUrl
    q('.wall-preview-owner').hidden = !photo.mine
    remove.hidden = !photo.mine
    confirm.hidden = true
    reportPreview('')
    dialog.showModal()
    // Renew the link if the board has been open longer than its signed URL.
    void wallClient.image(photo.filePath).then(url => {
      if (dialog.open && selected === photo) previewImage.src = url
    }).catch(() => {
      if (dialog.open && selected === photo && previewImage.complete && !previewImage.naturalWidth) {
        reportPreview('사진을 다시 불러오지 못했어요. 게시판을 다시 열어 주세요.')
      }
    })
  }

  function setPage(data: WallPage) {
    current = data
    const tiles = data.photos.map(photo => {
      const tile = document.createElement('button')
      tile.type = 'button'
      tile.className = 'wall-tile'
      tile.dataset.photo = photo.id
      tile.setAttribute('aria-label', photo.mine ? '내 사진 크게 보기' : '헌터 사진 크게 보기')
      tile.style.left = `${photo.x}%`
      tile.style.top = `${photo.y}%`
      tile.style.rotate = `${photo.tilt}deg`
      tile.style.setProperty('--pin', colors[photo.color] ?? colors[0]!)
      const image = document.createElement('img')
      image.alt = ''
      image.decoding = 'async'
      const pin = document.createElement('span')
      pin.className = `wall-pin wall-pin--${photo.shape}`
      pin.setAttribute('aria-hidden', 'true')
      tile.append(image, pin)
      if (photo.mine) {
        const label = document.createElement('span')
        label.className = 'wall-mine'
        label.textContent = '내 사진'
        tile.append(label)
      }
      if (photo.id === freshId) {
        tile.classList.add('wall-tile-arriving')
        image.addEventListener('load', () => {
          tile.classList.replace('wall-tile-arriving', 'wall-tile-new')
        }, { once: true })
        image.addEventListener('error', () => tile.classList.remove('wall-tile-arriving'), { once: true })
      }
      image.src = photo.imageUrl
      return tile
    })
    photos.replaceChildren(...tiles)
    if (freshId && data.photos.some(photo => photo.id === freshId)) freshId = undefined
    q('.wall-empty').hidden = data.photos.length > 0
    q('.wall-page').textContent = data.photos.length ? `${data.position} / ${data.total} 페이지` : ''
    previous.disabled = data.previous === null
    next.disabled = data.next === null
  }

  async function load(page?: number) {
    targetPage = page
    request?.abort()
    if (!wallClient.connected) {
      report('로컬 미리보기 · 공개 저장소가 아직 연결되지 않았어요.')
      return
    }
    const controller = new AbortController()
    request = controller
    previous.disabled = next.disabled = true
    report('사진을 불러오고 있어요…')
    try {
      const data = await wallClient.list(page, controller.signal)
      if (request !== controller || controller.signal.aborted) return
      setPage(data)
      report('')
    } catch {
      if (request !== controller || controller.signal.aborted) return
      report('게시판을 불러오지 못했어요.', true)
    }
  }

  function dismiss() {
    if (!deleting) dialog.close()
  }

  function stopDownload() {
    downloadRequest?.abort()
    downloadRequest = undefined
    save.disabled = false
    save.textContent = '저장하기'
  }

  photos.addEventListener('click', event => {
    const tile = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-photo]')
    const photo = current?.photos.find(entry => entry.id === tile?.dataset.photo)
    if (photo) preview(photo)
  }, { signal })
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return
    const bounds = dialog.getBoundingClientRect()
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dismiss()
  }, { signal })
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss() }, { signal })
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    stopDownload()
    previewImage.removeAttribute('src')
    selected = undefined
  }, { signal })
  closePreview.addEventListener('click', dismiss, { signal })
  save.addEventListener('click', async () => {
    const photo = selected
    if (!photo || downloadRequest || deleting) return
    const controller = new AbortController()
    downloadRequest = controller
    save.disabled = true
    save.textContent = '저장 중…'
    reportPreview('')
    try {
      const blob = await wallClient.download(photo.filePath, controller.signal)
      if (controller.signal.aborted || !dialog.open || selected !== photo) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `ghost-hunter-wall-${photo.id}.jpg`
      dialog.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      if (!controller.signal.aborted && dialog.open && selected === photo) {
        reportPreview('사진을 저장하지 못했어요. 다시 시도해 주세요.')
      }
    } finally {
      if (downloadRequest === controller) stopDownload()
    }
  }, { signal })
  remove.addEventListener('click', () => {
    if (!selected?.mine) return
    confirm.hidden = false
    remove.hidden = true
    keep.focus()
  }, { signal })
  keep.addEventListener('click', () => {
    confirm.hidden = true
    remove.hidden = false
    remove.focus()
    reportPreview('')
  }, { signal })
  deleteButton.addEventListener('click', async () => {
    if (!selected?.mine || deleting) return
    stopDownload()
    deleting = save.disabled = deleteButton.disabled = keep.disabled = closePreview.disabled = true
    reportPreview('사진을 삭제하고 있어요…')
    try {
      await wallClient.remove(selected.id)
      if (signal.aborted) return
      dialog.close()
      void load(current?.page)
      back.focus()
    } catch (error) {
      if (!signal.aborted) reportPreview(error instanceof Error ? error.message : '삭제하지 못했어요. 다시 시도해 주세요.')
    } finally {
      deleting = save.disabled = deleteButton.disabled = keep.disabled = closePreview.disabled = false
    }
  }, { signal })

  previous.addEventListener('click', () => { if (current?.previous != null) void load(current.previous) }, { signal })
  next.addEventListener('click', () => { if (current?.next != null) void load(current.next) }, { signal })
  retry.addEventListener('click', () => void load(targetPage), { signal })
  back.addEventListener('click', options.onBack, { signal })
  q('.wall-camera').addEventListener('click', () => { returnPage = current?.page; options.onPhoto() }, { signal })

  return {
    open(published?: PublishedPhoto, returning = false) {
      host.hidden = false
      if (!returning) {
        photos.replaceChildren()
        current = undefined
        q('.wall-page').textContent = ''
        q('.wall-empty').hidden = true
      }
      freshId = published?.id
      void load(published?.page ?? (returning ? returnPage : undefined))
      back.focus({ preventScroll: true })
    },
    hide() { request?.abort(); stopDownload(); dialog.close(); host.hidden = true },
    dispose() { request?.abort(); stopDownload(); events.abort(); dialog.close(); host.replaceChildren() },
  }
}
