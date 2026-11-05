import { avatarArt } from '../../components/art'
import type { Appointment } from '../../core/models'
export async function downloadAppointment(appointment:Appointment){
  await document.fonts.ready
  const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=950
  const c=canvas.getContext('2d')!;c.fillStyle='#713dc0';c.fillRect(0,0,1400,950)
  c.fillStyle='#ffcd56';c.strokeStyle='#29244b';c.lineWidth=10;c.beginPath();c.roundRect(45,45,1310,860,55);c.fill();c.stroke()
  c.fillStyle='#fff5d6';c.beginPath();c.roundRect(80,80,1240,790,35);c.fill();c.stroke()
  c.textAlign='center';c.fillStyle='#723bbc';c.font='bold 32px "Noto Sans KR", sans-serif';c.fillText('GHOST HUNTER’s Night',700,150)
  c.font='72px Jua, sans-serif';c.fillStyle='#29244b';c.fillText('공식 고스트헌터 임명장',700,235)
  c.fillStyle='#d1c5f2';c.beginPath();c.roundRect(140,285,360,420,25);c.fill();c.stroke()
  const image=new Image();const blob=new Blob([avatarArt(appointment.avatar,'export')],{type:'image/svg+xml;charset=utf-8'});const svgUrl=URL.createObjectURL(blob)
  try{await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(new Error('캐릭터 이미지를 저장하지 못했어요.'));image.src=svgUrl});c.drawImage(image,145,305,350,365)}finally{URL.revokeObjectURL(svgUrl)}
  c.textAlign='left';c.fillStyle='#ad8ab8';c.font='bold 22px sans-serif';c.fillText('THIS CERTIFIES THAT',570,330)
  c.fillStyle='#29244b';c.font='52px Jua, sans-serif';c.fillText(`${appointment.nickname} 헌터`,570,415,655)
  c.font='26px "Noto Sans KR",sans-serif';c.fillText('위 대원을 정식 고스트헌터로 임명합니다.',570,485)
  c.fillStyle='#76598d';c.font='bold 24px sans-serif';c.fillText(`HUNTER ID   ${appointment.id}`,570,555);c.fillText('RANK   ROOKIE / 신입 헌터',570,605)
  c.font='23px "Noto Sans KR",sans-serif';c.fillText(`발급일   ${appointment.issuedAt.slice(0,10)}`,570,655)
  c.textAlign='center';c.fillStyle='#df4d86';c.font='45px Jua, sans-serif';c.fillText('★ 밤을 지키는 멋진 헌터가 될 것을 약속합니다! ★',700,770)
  c.fillStyle='#77608c';c.font='20px sans-serif';c.fillText('MIDNIGHT DIVISION · OFFICIAL APPOINTMENT · GHN HQ',700,825)
  const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('이미지 저장에 실패했어요.')),'image/png'))
  const url=URL.createObjectURL(png),link=document.createElement('a');link.href=url;link.download=`${appointment.id}-appointment.png`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
