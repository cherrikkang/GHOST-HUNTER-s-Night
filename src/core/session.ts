import { AVATAR_IDS } from './models'
import type { Appointment, GameSession } from './models'
export const SESSION_KEY='ghost-hunters-night:session:v1'
export function validateNickname(value:string){const name=value.trim();if(Array.from(name).length<2)return '헌터 이름을 두 글자 이상 입력해 주세요!';if(Array.from(name).length>12)return '헌터 이름은 열두 글자까지 쓸 수 있어요!';if(/[\u0000-\u001f\u007f]/.test(name))return '이름에는 줄바꿈이나 특수 제어 문자를 쓸 수 없어요!';return ''}
function validAppointment(value:unknown):value is Appointment {if(!value||typeof value!=='object')return false;const a=value as Appointment;return typeof a.nickname==='string'&&!validateNickname(a.nickname)&&AVATAR_IDS.includes(a.avatar)&&typeof a.id==='string'&&/^GH-[A-F0-9]{8}$/.test(a.id)&&typeof a.issuedAt==='string'&&Number.isFinite(Date.parse(a.issuedAt))}
export function createAppointment(nickname:string,avatar:Appointment['avatar']):Appointment {
  const error=validateNickname(nickname);if(error)throw new Error(error)
  if(!AVATAR_IDS.includes(avatar))throw new Error('캐릭터를 골라주세요!')
  const bytes=crypto.getRandomValues(new Uint8Array(4)),id='GH-'+Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
  return {id,nickname:nickname.trim(),avatar,issuedAt:new Date().toISOString()}
}
export function createSessionStore(){
  let storage:Storage|null=null
  try{storage=window.localStorage}catch{}
  let session:GameSession={version:1,appointment:null}
  try{const raw=storage?.getItem(SESSION_KEY);if(raw){const parsed=JSON.parse(raw);if(parsed.version===1&&validAppointment(parsed.appointment))session=parsed}}catch{}
  return {
    get():GameSession{return structuredClone(session)},
    issue(appointment:Appointment){session={version:1,appointment};try{storage?.setItem(SESSION_KEY,JSON.stringify(session))}catch{}},
    reset(){session={version:1,appointment:null};try{storage?.removeItem(SESSION_KEY)}catch{}},
  }
}
export type SessionStore=ReturnType<typeof createSessionStore>
