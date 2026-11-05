import type { StageId } from './models'
export const STAGES: {id:StageId;label:string;available:boolean;symbol:string}[]=[
  {id:'appointment',label:'ID 카드 설정',available:true,symbol:'★'},
  {id:'weapon',label:'무기 만들기',available:false,symbol:'⚡'},
  {id:'hunt',label:'유령 사냥',available:false,symbol:'⌂'},
  {id:'special',label:'스페셜 유령',available:false,symbol:'✦'},
  {id:'collection',label:'유령 컬렉션',available:false,symbol:'▦'},
  {id:'result',label:'임무 결과',available:false,symbol:'⚑'},
]
