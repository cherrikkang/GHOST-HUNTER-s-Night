import { FaceLandmarker, ImageSegmenter, FilesetResolver } from '@mediapipe/tasks-vision'
let face:FaceLandmarker|undefined,segmenter:ImageSegmenter|undefined
let maskFailed=false
let vision:Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,base=''
self.onmessage=async(event:MessageEvent)=>{
 const data=event.data
 if(data.type==='init'){
  base=data.base
  try{
   vision=await FilesetResolver.forVisionTasks(base+'hand-tracking/wasm',false)
   face=await FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:base+'slush/vision/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,minTrackingConfidence:.6})
   self.postMessage({type:'ready'})
  }catch(error){self.postMessage({type:'error',message:String(error)})}
  return
 }
 if(data.type!=='frame')return
 const frame=data.frame as ImageBitmap,started=performance.now()
 try{
  const payload:{type:string;mode:string;epoch:number;timestamp:number;elapsed:number;mouth?:number|null;mask?:Float32Array;width?:number;height?:number;maskError?:boolean}={type:'result',mode:data.mode,epoch:data.epoch,timestamp:data.timestamp,elapsed:0}
  if(data.finale){
   if(!segmenter&&!maskFailed){try{segmenter=await ImageSegmenter.createFromOptions(vision,{baseOptions:{modelAssetPath:base+'slush/vision/selfie_segmenter.tflite',delegate:'CPU'},runningMode:'VIDEO',outputConfidenceMasks:true,outputCategoryMask:false})}catch{maskFailed=true}}
   if(segmenter){const result=segmenter.segmentForVideo(frame,data.timestamp);try{const mask=result.confidenceMasks?.[0];if(mask){payload.mask=mask.getAsFloat32Array().slice();payload.width=mask.width;payload.height=mask.height}}finally{result.close()}}
   else payload.maskError=true
  }else if(data.mode==='mouth'){
   const points=face?.detectForVideo(frame,data.timestamp).faceLandmarks[0]
   const center=points?.[1]
   payload.mouth=points&&center&&Math.hypot(center.x-.5,center.y-.5)<.36?Math.hypot(points[13]!.x-points[14]!.x,points[13]!.y-points[14]!.y)/Math.max(.02,Math.hypot(points[61]!.x-points[291]!.x,points[61]!.y-points[291]!.y)):null
  }
  payload.elapsed=performance.now()-started
  if(payload.mask)self.postMessage(payload,{transfer:[payload.mask.buffer as ArrayBuffer]});else self.postMessage(payload)
 }catch(error){self.postMessage({type:'frame-error',epoch:data.epoch,message:String(error)})}
 finally{frame.close()}
}
