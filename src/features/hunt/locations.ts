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
  background: '/hunt/my-room.png',
  label: { src: '/hunt/my-room-label.png', width: 246, height: 122 },
}
