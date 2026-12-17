import { createDiscoLights, type DiscoMessage } from './disco-renderer'

let renderer: ReturnType<typeof createDiscoLights> | undefined

self.onmessage = ({ data }: MessageEvent<DiscoMessage>) => {
  switch (data.type) {
    case 'init':
      renderer = createDiscoLights(data.light)
      if (!renderer.supportsFilters) self.postMessage('unsupported')
      break
    case 'resize':
      renderer?.resize(data.viewport)
      break
    case 'paint':
      renderer?.paint(data.phase)
      self.postMessage('painted')
      break
    case 'clear':
      renderer?.clear()
      break
  }
}
