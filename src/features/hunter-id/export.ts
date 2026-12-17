export function renderHunterIdPng(
  caseArt: HTMLImageElement,
  cardArt: HTMLImageElement,
  photo: HTMLImageElement,
  fields: HTMLInputElement[],
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = caseArt.naturalWidth
  canvas.height = caseArt.naturalHeight
  const context = canvas.getContext('2d')
  const bounds = caseArt.getBoundingClientRect()
  if (!context || !bounds.width || !bounds.height) throw Error('Card is unavailable')

  // The card and its overlays share the case's plane. Map their current
  // layout to the original image resolution so the export works at any size.
  const scale = canvas.width / bounds.width
  const locate = (element: HTMLElement) => {
    const rect = element.getBoundingClientRect()
    return {
      x: (rect.left - bounds.left) * scale,
      y: (rect.top - bounds.top) * scale,
      width: rect.width * scale,
      height: rect.height * scale,
    }
  }

  const card = locate(cardArt)
  context.drawImage(cardArt, card.x, card.y, card.width, card.height)

  const portrait = locate(photo)
  const cover = Math.max(portrait.width / photo.naturalWidth, portrait.height / photo.naturalHeight)
  const cropWidth = portrait.width / cover
  const cropHeight = portrait.height / cover
  context.drawImage(photo, (photo.naturalWidth - cropWidth) / 2, (photo.naturalHeight - cropHeight) / 2,
    cropWidth, cropHeight, portrait.x, portrait.y, portrait.width, portrait.height)

  context.textBaseline = 'middle'
  for (const field of fields) {
    const rect = locate(field)
    const style = getComputedStyle(field)
    const paddingLeft = parseFloat(style.paddingLeft) * scale
    const paddingRight = parseFloat(style.paddingRight) * scale
    context.font = `${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`
    context.fillStyle = style.color
    context.fillText(field.value, rect.x + paddingLeft, rect.y + rect.height / 2,
      rect.width - paddingLeft - paddingRight)
  }

  context.drawImage(caseArt, 0, 0)
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(Error('PNG export failed'))
    }, 'image/png')
  })
}
