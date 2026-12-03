/** Independent progress for each room, retained for this page lifetime. */
const roomProgress:Record<string,{count:number;target:number}> = Object.fromEntries(
 ['my-room','living-room','attic','backyard'].map(id=>[id,{count:0,target:10}]),
)
export function getCaptureProgress(id:string|undefined){return roomProgress[id??'my-room']??roomProgress['my-room']!}
export const discoProgress = { captured: false }
export function captureDisco(){
 if(discoProgress.captured)return false
 discoProgress.captured=true
 const progress=getCaptureProgress('living-room')
 progress.count=Math.min(progress.target,progress.count+1)
 return true
}
export function hasRoomGhosts(id:string|undefined){return !!id&&Object.hasOwn(roomProgress,id)}
