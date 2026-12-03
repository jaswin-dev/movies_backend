// Container sniffing is not full media decoding or malware scanning.
export function detectMediaFormat(b){
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'jpg';
 if(b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png';
 if(b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'webp';
 if(b.length>=16&&b.toString('ascii',4,8)==='ftyp'){
  const length=b.readUInt32BE(0);if(length<16||length>b.length)return null;
  const brands=[b.toString('ascii',8,12)];for(let i=16;i+4<=length;i+=4)brands.push(b.toString('ascii',i,i+4));
  if(brands.some(x=>['avif','avis'].includes(x)))return 'avif';
  if(brands.some(x=>['heic','heix','hevc','hevx','mif1','msf1','heis','heim','hevm','hevs'].includes(x)))return null;
  if(brands.some(x=>/^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash|MSNV|mp71)$/.test(x)))return 'mp4';
 }
 // EBML document type distinguishes WebM from Matroska (.mkv).
 if(b.length>=5&&b.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))){
  const vint=(pos,strip)=>{if(pos>=b.length||!b[pos])return null;let n=1,mask=128;while(!(b[pos]&mask)){n++;mask>>=1;}if(n>6||pos+n>b.length)return null;let value=strip?b[pos]&(mask-1):b[pos];for(let i=1;i<n;i++)value=value*256+b[pos+i];return {n,value};};
  const header=vint(4,true);if(!header)return null;let pos=4+header.n;const end=pos+header.value;if(end>b.length)return null;
  while(pos<end){const id=vint(pos,false);if(!id)return null;pos+=id.n;const size=vint(pos,true);if(!size)return null;pos+=size.n;if(pos+size.value>end)return null;if(id.value===0x4282)return b.toString('ascii',pos,pos+size.value)==='webm'?'webm':null;pos+=size.value;}
 }
 return null;
}
export const posterFormats=new Set(['jpg','png','webp','avif']);
export const videoFormats=new Set(['mp4','webm']);
export function validateMediaFormat(header,field,originalName='file'){
 const format=detectMediaFormat(header);const poster=field==='poster';const allowed=poster?posterFormats:videoFormats;
 if(!allowed.has(format)){
  const name=String(originalName).replace(/[\x00-\x1f\x7f]/g,'').slice(0,160);
  throw Object.assign(Error(`${name} (${poster?'poster':field==='video'?'playback video':field}): ${format?'Detected '+format.toUpperCase()+', which is not valid for this field.':'Unsupported or unreadable file format.'} ${poster?'Use an actual JPG, PNG, WebP or AVIF image.':'Use an actual MP4 or WebM video; MKV/MOV must be converted.'}`),{status:400});
 }
 return format;
}
