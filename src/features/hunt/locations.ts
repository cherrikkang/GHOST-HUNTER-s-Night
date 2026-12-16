/** Location-specific artwork only; shared HUD geometry lives in styles.css. */
export type HuntLocation = {
  id: string
  name: string
  background: string
  label: { src: string; width: number; height: number }
}

export const myRoom: HuntLocation = {
  id: 'my-room',
  name: 'My Room',
  background: './hunt/my-room-no-beads.png',
  label: { src: './hunt/my-room-label.png', width: 246, height: 122 },
}

/** Arrow order; wrapping is handled by the shared scene, never by page copies. */
export const huntLocations: readonly HuntLocation[] = [
  myRoom,
  {
    id: 'living-room', name: 'Living Room', background: './hunt/living-room.png',
    label: { src: './hunt/living-room-label.png', width: 267, height: 122 },
  },
  {
    id: 'attic', name: 'Attic', background: './hunt/attic-clean.png',
    label: { src: './hunt/attic-label.png', width: 246, height: 122 },
  },
  {
    id: 'backyard', name: 'Backyard', background: './hunt/backyard.png',
    label: { src: './hunt/backyard-label.png', width: 246, height: 122 },
  },
]
