export type HandSide = 'Left' | 'Right'
export type WeaponId = 'yoyo' | 'blaster' | 'horn' | 'hammer' | 'shotgun'
/** Grip is normalized in the ORIGINAL image, before mirroring/rotation. */
export const boothWeapons: {id:WeaponId;name:string;src:string;bubble?:string;grip:[number,number];end:[number,number];scale:number;angle:number}[] = [
 {id:'yoyo',name:'Soul Catcher Yo-Yo',src:'./weapons/yoyo.png',grip:[.4,.35],end:[.15,.15],scale:1.65,angle:0},
 {id:'blaster',name:'Ghost Blaster',src:'./archive/blaster.png',bubble:'./archive/blaster-bubble.png',grip:[.68,.75],end:[.04,.49],scale:3.7,angle:0},
 {id:'horn',name:'Ghost Horn',src:'./weapons/horn.png',bubble:'./archive/horn-bubble.png',grip:[.48,.74],end:[.78,.19],scale:2.8,angle:0},
 {id:'hammer',name:'Soul Hammer',src:'./weapons/hammer.png',bubble:'./archive/hammer-bubble.png',grip:[.56,.8],end:[.25,.19],scale:3.2,angle:-.15},
 {id:'shotgun',name:'Special Ghost Shotgun',src:'./weapons/shotgun.png',bubble:'./archive/shotgun-bubble.png',grip:[.66,.75],end:[.08,.43],scale:4.5,angle:0},
]
export const PHOTO_W=2880, PHOTO_H=1800
export const frames = [
 {src:'./archive/room-frame.png',name:'BEST HUNTER EVER',window:{x:297,y:232,w:2348,h:1288}},
 {src:'./archive/yard-frame.png',name:'Cupcake Backyard',window:{x:293,y:256,w:2348,h:1288}},
]
/** Page-lifetime hand equipment and finished image, ready for a future glitter editor. */
export const archivePhoto: {blob:Blob|null;url:string;frame:number;weapons:Record<HandSide,WeaponId|null>} = {
 blob:null,url:'',frame:0,weapons:{Left:null,Right:null},
}
