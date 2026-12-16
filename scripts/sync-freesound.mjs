// Run locally with: node --env-file=.env.local scripts/sync-freesound.mjs
// Only CC0 previews and public metadata are shipped; the API key stays local.
import fs from 'node:fs/promises';
const key=process.env.FREESOUND_API_KEY;if(!key)throw Error('FREESOUND_API_KEY is required');
const u=new URL('https://freesound.org/apiv2/search/text/');u.search=new URLSearchParams({query:'drum loop',filter:'license:"Creative Commons 0" duration:[3 TO 20]',fields:'id,name,username,license,url,previews,duration,description',page_size:'100',sort:'downloads_desc'});
const r=await fetch(u,{headers:{Authorization:`Token ${key}`}});if(!r.ok)throw Error(`Freesound status ${r.status}`);const data=await r.json();
const tracks=[];await fs.mkdir('public/rhythm/beats',{recursive:true});
for(const s of data.results){const m=(s.name+' '+s.description).match(/\b(\d{2,3})\s*bpm\b/i);if(!m||+m[1]<70||+m[1]>165)continue;
const preview=s.previews['preview-hq-mp3'];if(!preview)continue;const a=await fetch(preview);if(!a.ok)continue;const file=`rhythm/beats/${s.id}.mp3`;await fs.writeFile('public/'+file,Buffer.from(await a.arrayBuffer()));tracks.push({id:s.id,name:s.name,artist:s.username,license:s.license,url:s.url,audio:'./'+file,bpm:+m[1],duration:s.duration});if(tracks.length===8)break;}
if(tracks.length!==8)throw Error('Not enough licensed BPM-labelled loops');await fs.writeFile('public/rhythm/beats.json',JSON.stringify(tracks,null,2)+'\n');console.log('Saved eight CC0 loops with creator/source credits.');
