import type { Point } from './capture-geometry'
// Coordinates share the original 2880 × 1800 background's cover transform.
export const furniture: Point[][] = [
 [[.347,.04],[.482,.07],[.493,.5],[.372,.52],[.34,.46]].map(([x,y])=>({x:x!,y:y!})),
 [[.216,.75],[.238,.69],[.295,.661],[.354,.68],[.397,.727],[.433,.8],[.438,.89],[.408,.951],[.34,.975],[.268,.952],[.223,.87]].map(([x,y])=>({x:x!,y:y!})),
]
export const sites = [
 {x:.51,y:.265,size:.085,dx:-.075,dy:0,rotation:-.5,flip:-1},
 {x:.432,y:.48,size:.09,dx:0,dy:.09,rotation:.1,flip:1},
 {x:.262,y:.65,size:.11,dx:0,dy:.105,rotation:.2,flip:1},
 {x:.755,y:.77,size:.115,dx:0,dy:.055,rotation:-.12,flip:-1},
]
export function roomView(){const scale=Math.max(innerWidth/2880,innerHeight/1800);return {w:2880*scale,h:1800*scale,left:(innerWidth-2880*scale)/2,top:(innerHeight-1800*scale)/2}}
export function behindFurniture(p:Point){const r=roomView(),x=(p.x-r.left)/r.w,y=(p.y-r.top)/r.h;return furniture.some(poly=>{let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i]!,b=poly[j]!;if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside}return inside})}
