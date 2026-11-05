export const AVATAR_IDS=['pip','max','lulu'] as const
export type AvatarId=typeof AVATAR_IDS[number]
export interface Appointment {id:string;nickname:string;avatar:AvatarId;issuedAt:string}
export interface GameSession {version:1;appointment:Appointment|null}
export type StageId='appointment'|'weapon'|'hunt'|'special'|'collection'|'result'
