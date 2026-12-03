/** Shared for this page lifetime, including rebuilt room shells. */
export const captureProgress = { count: 0, target: 10 }

export const discoProgress = { captured: false }
export function captureDisco(){
 if(discoProgress.captured)return false
 discoProgress.captured=true
 captureProgress.count=Math.min(captureProgress.target,captureProgress.count+1)
 return true
}
export function hasRoomGhosts(id:string|undefined){return id==='my-room'||id==='living-room'}
