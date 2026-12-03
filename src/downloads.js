import {gdflixPath,gdflixUrl} from './gdflix.js';
export const qualities=['480p','720p','1080p','2160p'];
export const maxVersions=5;
export const versionOf=row=>row.version??1;
export const validVersion=v=>Number.isInteger(v)&&v>=1&&v<=maxVersions;
export const slotOf=row=>`${row.quality}:${versionOf(row)}`;
export const qualityFields=qualities.flatMap(q=>Array.from({length:maxVersions},(_,i)=>fileField(q,i+1)));
function fileField(q,v){return `download_${q}${v===1?'':'_'+v}`;}
export function mergeDownloads(existing=[],files={},removals=[]){
 const variants=new Map(existing.filter(v=>qualities.includes(v.quality)&&validVersion(versionOf(v))).map(v=>[slotOf(v),{quality:v.quality,version:versionOf(v),path:v.path,bytes:v.bytes,format:v.format}]));
 for(const slot of removals)variants.delete(slot.includes(':')?slot:slot+':1');
 for(const quality of qualities)for(let version=1;version<=maxVersions;version++){
  const file=files[fileField(quality,version)]?.[0];
  if(file)variants.set(slotOf({quality,version}),{quality,version,path:'/media/'+file.filename,bytes:file.size,format:file.filename.split('.').pop().toUpperCase()});
 }
 return [...variants.values()].sort((a,b)=>qualities.indexOf(a.quality)-qualities.indexOf(b.quality)||a.version-b.version);
}
export function publicDownloads(variants=[]){return variants.map(({quality,version=1,bytes,format})=>({quality,version,bytes,format}));}
export function findVersion(rows,quality,version=1,source){return rows?.find(v=>v.quality===quality&&versionOf(v)===version&&(!source||v.source===source));}
export function downloadName(title,quality,ext,version=1){const safe=String(title).replace(/[^\p{L}\p{N} _-]/gu,' ').trim().replace(/\s+/g,'-').slice(0,100)||'movie';return `${safe}-${quality}${version===1?'':'-v'+version}.${ext}`;}
export const linkSources=['direct','gdflix'];
export function parseDownloadLinks(raw){
 const fail=message=>{throw Object.assign(new Error(message),{status:400});};let rows;
 try{rows=JSON.parse(raw);}catch{fail('Invalid download links.');}
 if(!Array.isArray(rows)||rows.length>qualities.length*maxVersions*2)fail('Too many download links.');
 const seen=new Set();return rows.map(row=>{
  if(!row||!qualities.includes(row.quality)||!validVersion(versionOf(row))||!linkSources.includes(row.source))fail('Invalid download quality, version or source.');
  const version=versionOf(row),key=`${slotOf(row)}:${row.source}`;if(seen.has(key))fail('Duplicate download source within the same version.');seen.add(key);
  if(typeof row.url!=='string'||row.url.length>4096||/[\x00-\x20\x7f]/.test(row.url.trim()))fail('Enter a valid HTTPS download URL.');
  let url;if(row.source==='gdflix'){try{url=gdflixPath(row.url);}catch(e){fail(e.message);}}else{try{const parsed=new URL(row.url.trim());if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw Error();url=parsed.href;}catch{fail('Use an HTTPS URL without embedded login credentials.');}}
  const bytes=row.bytes==null?null:row.bytes;if(bytes!==null&&(!Number.isSafeInteger(bytes)||bytes<=0))fail('Enter a positive file size or leave it blank.');
  return {quality:row.quality,version,source:row.source,url,bytes};
 });
}
export function publicDownloadLinks(rows=[],origin='https://gdflix.dev'){
 if(!Array.isArray(rows))return [];
 return rows.flatMap(row=>{try{const [link]=parseDownloadLinks(JSON.stringify([{quality:row.quality,version:versionOf(row),source:row.source,url:row.url,bytes:row.bytes??null}]));return [link.source==='gdflix'?{...link,path:link.url,url:gdflixUrl(origin,link.url)}:link];}catch{return [];}});
}
