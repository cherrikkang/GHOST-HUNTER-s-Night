import {FilesetResolver,HandLandmarker} from '@mediapipe/tasks-vision'
let tracker:HandLandmarker|undefined
self.onmessage=async({data}:MessageEvent)=>{
 if(data.type==='init'){
  try{const vision=await FilesetResolver.forVisionTasks(data.base+'wasm',false)
   tracker=await HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:data.base+'hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:4,minHandDetectionConfidence:.55,minHandPresenceConfidence:.55,minTrackingConfidence:.55})
   self.postMessage({type:'ready'})
  }catch(e){self.postMessage({type:'error',message:String(e)})}return
 }
 if(data.type==='frame'){
  const bitmap=data.frame as ImageBitmap
  try{if(!tracker)throw Error('not ready');const r=tracker.detectForVideo(bitmap,data.timestamp)
   self.postMessage({type:'result',hands:r.landmarks.map((points,i)=>({points,side:r.handedness[i]?.[0]?.categoryName??'Right',score:r.handedness[i]?.[0]?.score??0}))})
  }catch(e){self.postMessage({type:'error',message:String(e)})}finally{bitmap.close()}
 }
}
