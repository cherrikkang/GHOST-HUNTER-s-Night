export type CalibrationPhase = 'closed' | 'open' | 'ready'
const percentile = (values: number[], p: number) => [...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(values.length*p))] ?? 0

/** Fast hysteretic closed → open → closed cycle; face loss disarms it. */
export class MouthCycle {
  phase: CalibrationPhase = 'closed'
  closed = 0
  opened = .3
  value = 0
  sensitivity = 1
  private samples: number[] = []
  private phaseStart: number | undefined
  private previous = 0
  private stableSince: number | undefined
  private stage: 'wait-closed' | 'armed' | 'open' = 'wait-closed'
  private openingSince: number | undefined
  private closingSince: number | undefined
  get openThreshold(){return this.closed+(this.opened-this.closed)*.76*this.sensitivity}
  get closeThreshold(){return this.closed+(this.opened-this.closed)*.24}
  get stageName(){return this.stage}
  recalibrate(){this.phase='closed';this.phaseStart=undefined;this.samples=[];this.resetCycle()}
  resetCycle(){this.stage='wait-closed';this.stableSince=this.openingSince=this.closingSince=undefined;this.previous=0;this.value=0}
  lost(){this.resetCycle();if(this.phase!=='ready'){this.phase='closed';this.phaseStart=undefined;this.samples=[]}}
  update(raw:number,now:number):boolean {
    if(!Number.isFinite(raw)||raw<0||raw>1){this.lost();return false}
    if(this.previous&&now-this.previous>350)this.resetCycle()
    const dt=this.previous?Math.min(.15,(now-this.previous)/1000):.1;this.previous=now
    this.value+= (raw-this.value)*(1-Math.exp(-dt*50))
    if(this.phase!=='ready'){
      if(this.phaseStart===undefined)this.phaseStart=now
      const elapsed=now-this.phaseStart
      if(elapsed>450)this.samples.push(raw)
      if(elapsed>=1800&&this.samples.length>=10){
        if(this.phase==='closed'){this.closed=percentile(this.samples,.5);this.phase='open'}
        else{
          const open=percentile(this.samples,.7)
          if(open-this.closed>=.08){this.opened=open;this.phase='ready';this.resetCycle()}
        }
        this.phaseStart=undefined;this.samples=[]
      }
      return false
    }
    if(this.stage==='wait-closed'){
      if(this.value<=this.closeThreshold){
        this.stableSince??=now
        if(now-this.stableSince>=80){this.stage='armed';this.openingSince=undefined}
      }else this.stableSince=undefined
    }else if(this.stage==='armed'){
      if(this.value>=this.openThreshold){this.openingSince??=now;if(now-this.openingSince>=80){this.stage='open';this.closingSince=undefined}}
      else this.openingSince=undefined
    }else if(this.value<=this.closeThreshold){
      this.closingSince??=now
      if(now-this.closingSince>=60){this.stage='armed';this.openingSince=this.closingSince=undefined;return true}
    }else this.closingSince=undefined
    return false
  }
}
