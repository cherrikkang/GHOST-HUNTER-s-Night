export function createSound(){
  let enabled=false,context:AudioContext|null=null
  function play(kind:'tap'|'issue'='tap'){
    if(!enabled)return
    try{context??=new AudioContext();void context.resume();const base=context.currentTime
      const notes=kind==='issue'?[523.25,659.25,783.99,1046.5]:[680,940]
      notes.forEach((frequency,i)=>{const oscillator=context!.createOscillator(),gain=context!.createGain();oscillator.type='triangle';oscillator.frequency.value=frequency;gain.gain.setValueAtTime(.0001,base+i*.09);gain.gain.exponentialRampToValueAtTime(.055,base+i*.09+.01);gain.gain.exponentialRampToValueAtTime(.0001,base+i*.09+.16);oscillator.connect(gain).connect(context!.destination);oscillator.start(base+i*.09);oscillator.stop(base+i*.09+.18)})
    }catch{}
  }
  return {play,toggle(){enabled=!enabled;if(enabled)play();return enabled}}
}
