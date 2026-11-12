import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
let tracker: HandLandmarker | undefined
self.onmessage=async(event:MessageEvent)=>{
  if(event.data.type==='init'){
    try{
      const vision=await FilesetResolver.forVisionTasks(event.data.base+'wasm',false)
      tracker=await HandLandmarker.createFromOptions(vision,{
        baseOptions:{modelAssetPath:event.data.base+'hand_landmarker.task',delegate:'CPU'},
        runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.55,minHandPresenceConfidence:.55,minTrackingConfidence:.55,
      })
      self.postMessage({type:'ready'})
    }catch(error){self.postMessage({type:'error',message:String(error)})}
    return
  }
  if(event.data.type!=='frame')return
  const frame=event.data.frame as ImageBitmap
  try{
    if(!tracker)throw Error('Tracker not ready')
    const result=tracker.detectForVideo(frame,event.data.timestamp)
    self.postMessage({type:'result',timestamp:event.data.timestamp,tip:result.landmarks[0]?.[8]??null})
  }catch(error){self.postMessage({type:'error',message:String(error)})}
  finally{frame.close()}
}
