/** All timing values are in milliseconds of active hunt time. */
export const ghostSettings = {
  target: 5,
  maxVisible: 2,
  spawnInterval: [1500, 3000],
  fadeIn: 400,
  visibleFor: [4000, 6000],
  departure: 700,
  placementRetry: 500,
} as const

export function randomDuration([min, max]: readonly [number, number]) {
  return min + Math.random() * (max - min)
}
