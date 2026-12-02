import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
let tracker:HandLandmarker|undefined
self.onmessage=async(event:MessageEvent)=>{
  if(event.data.type==='init'){
    try{
      const files=await FilesetResolver.forVisionTasks(event.data.base+'wasm',false)
      tracker=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:event.data.base+'hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.55,minHandPresenceConfidence:.55,minTrackingConfidence:.55})
      self.postMessage({type:'ready'})
    }catch(error){self.postMessage({type:'error',message:String(error)})}
    return
  }
  if(event.data.type!=='frame')return
  const frame=event.data.frame as ImageBitmap
  try{
    if(!tracker)throw Error('Not ready')
    const result=tracker.detectForVideo(frame,event.data.timestamp)
    self.postMessage({type:'result',points:result.landmarks[0]??[],world:result.worldLandmarks[0]??[],side:result.handedness[0]?.[0]?.categoryName??'',width:frame.width,height:frame.height,timestamp:event.data.timestamp})
  }catch(error){self.postMessage({type:'error',message:String(error)})}
  finally{frame.close()}
}
