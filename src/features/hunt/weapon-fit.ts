type Art={width:number;height:number;left:number;top:number;right:number;bottom:number}
const cache=new Map<string,Promise<Art>>()
function measure(id:string){
 let pending=cache.get(id)
 if(!pending){pending=(async()=>{const image=new Image();image.src=`./weapons/${id}.png`;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const c=canvas.getContext('2d',{willReadFrequently:true})!;c.drawImage(image,0,0);const pixels=c.getImageData(0,0,canvas.width,canvas.height).data;let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;const angle=(id==='hammer'?-28:id==='shotgun'?33.5:id==='blaster'?34:id==='horn'?-12:-22)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle),ox=canvas.width*.7,oy=canvas.height*.92;for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(pixels[(y*canvas.width+x)*4+3]!>24){const dx=(x-ox)*(id==='horn'?-1:1),px=ox+dx*cos-(y-oy)*sin,py=oy+dx*sin+(y-oy)*cos;left=Math.min(left,px);top=Math.min(top,py);right=Math.max(right,px+1);bottom=Math.max(bottom,py+1)}return {width:canvas.width,height:canvas.height,left,top,right,bottom}})();cache.set(id,pending)}
 return pending
}
/** Fit visible alpha bounds after rotation to the existing hammer's reference. */
export async function fitWeapon(id:string){
 const [art,hammer]=await Promise.all([measure(id),measure('hammer')]);const target=hammer,box=art
 const scale=Math.min((target.right-target.left)/(box.right-box.left),(target.bottom-target.top)/(box.bottom-box.top))
 return {width:art.width*scale/hammer.width*100,height:art.height*scale/hammer.height*100,left:((target.left+target.right)/2-(box.left+box.right)/2*scale)/hammer.width*100,top:(target.top-box.top*scale)/hammer.height*100}
}
