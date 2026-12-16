// All coordinates refer to the untouched PNG, including the original white margins.
export const CARD_ART={src:'./hunter-id-original.png',width:3312,height:2480} as const
export const PHOTO_WINDOW={x:771,y:643,width:690,height:1064,chamfer:30} as const
// Clear silver area, between the left bolt and the right diagonal vent.
export const NAME_WINDOW={x:2130,y:448,width:520,height:120,maxFont:76} as const
export function percent(value:number,axis:'x'|'y'){return `${value/(axis==='x'?CARD_ART.width:CARD_ART.height)*100}%`}
export function rectStyle(r:{x:number;y:number;width:number;height:number}){return `left:${percent(r.x,'x')};top:${percent(r.y,'y')};width:${percent(r.width,'x')};height:${percent(r.height,'y')};`}
