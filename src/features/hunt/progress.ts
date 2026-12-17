import { ghostSettings } from './ghost-settings'
import { huntLocations } from './locations'

/** Independent progress for each room, retained for this page lifetime. */
const roomProgress = new Map(huntLocations.map(({ id }) => [id, { count: 0, target: ghostSettings.target }]))

export function getCaptureProgress(id: string | undefined) {
  return roomProgress.get(id ?? '') ?? roomProgress.get('my-room')!
}

export function allRoomsCleared() {
  return huntLocations.every(({ id }) => {
    const { count, target } = getCaptureProgress(id)
    return count >= target
  })
}

export function hasRoomGhosts(id: string | undefined) {
  return id !== undefined && roomProgress.has(id)
}

export const discoProgress = { captured: false }

export function captureDisco() {
  if (discoProgress.captured) return false
  discoProgress.captured = true
  return true
}
