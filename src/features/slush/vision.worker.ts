import { FaceLandmarker, HandLandmarker, ImageSegmenter, FilesetResolver } from '@mediapipe/tasks-vision'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
let face:FaceLandmarker|undefined,hand:HandLandmarker|undefined,segmenter:ImageSegmenter|undefined
let vision:Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,base=''
const dist=(a:NormalizedLandmark,b:NormalizedLandmark)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
function handSample(points:NormalizedLandmark[]|undefined){
  if(!points)return null
  const wrist=points[0]!,scale=Math.hypot(wrist.x-points[9]!.x,wrist.y-points[9]!.y)
  const folded=[5,9,13,17].every(mcp=>{
    const a=points[mcp]!,b=points[mcp+1]!,c=points[mcp+3]!
    const u=[a.x-b.x,a.y-b.y,a.z-b.z],v=[c.x-b.x,c.y-b.y,c.z-b.z]
    const cosine=(u[0]!*v[0]!+u[1]!*v[1]!+u[2]!*v[2]!)/(Math.hypot(...u)*Math.hypot(...v)+1e-8)
    return Math.acos(Math.max(-1,Math.min(1,cosine)))*180/Math.PI<135&&dist(c,wrist)<dist(b,wrist)*1.3
  })
  return{x:(wrist.x+points[9]!.x)/2,y:(wrist.y+points[9]!.y)/2,scale,fist:folded}
}
self.onmessage=async(event:MessageEvent)=>{
 const data=event.data
 if(data.type==='init'){
  base=data.base
  try{
   vision=await FilesetResolver.forVisionTasks(base+'hand-tracking/wasm',false)
   // Segmentation is prepared once, but is run only during the finale.
   face=await FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:base+'slush/vision/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,minTrackingConfidence:.6})
   try{segmenter=await ImageSegmenter.createFromOptions(vision,{baseOptions:{modelAssetPath:base+'slush/vision/selfie_segmenter.tflite',delegate:'CPU'},runningMode:'VIDEO',outputConfidenceMasks:true,outputCategoryMask:false})}
   catch{self.postMessage({type:'mask-unavailable'})}
   self.postMessage({type:'ready'})
  }catch(error){self.postMessage({type:'error',message:String(error)})}
  return
 }
 if(data.type!=='frame')return
 const frame=data.frame as ImageBitmap,started=performance.now()
 try{
  const payload:{type:string;mode:string;epoch:number;timestamp:number;elapsed:number;mouth?:number|null;hand?:ReturnType<typeof handSample>;mask?:Float32Array;width?:number;height?:number;maskError?:boolean}={type:'result',mode:data.mode,epoch:data.epoch,timestamp:data.timestamp,elapsed:0}
  if(data.finale){
   if(segmenter){const result=segmenter.segmentForVideo(frame,data.timestamp);try{const mask=result.confidenceMasks?.[0];if(mask){payload.mask=mask.getAsFloat32Array().slice();payload.width=mask.width;payload.height=mask.height}}finally{result.close()}}
   else payload.maskError=true
  }else if(data.mode==='mouth'){
   const points=face?.detectForVideo(frame,data.timestamp).faceLandmarks[0]
   const center=points?.[1]
   payload.mouth=points&&center&&Math.hypot(center.x-.5,center.y-.5)<.36?Math.hypot(points[13]!.x-points[14]!.x,points[13]!.y-points[14]!.y)/Math.max(.02,Math.hypot(points[61]!.x-points[291]!.x,points[61]!.y-points[291]!.y)):null
  }else if(data.mode==='hand'){
   hand??=await HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:base+'hand-tracking/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.6})
   payload.hand=handSample(hand.detectForVideo(frame,data.timestamp).landmarks[0])
  }
  payload.elapsed=performance.now()-started
  if(payload.mask)self.postMessage(payload,{transfer:[payload.mask.buffer as ArrayBuffer]});else self.postMessage(payload)
 }catch(error){self.postMessage({type:'frame-error',epoch:data.epoch,message:String(error)})}
 finally{frame.close()}
}
