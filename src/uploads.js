import multer from 'multer';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {uploadDir,maxVideoMB} from './config.js';
import {validateMediaFormat} from './media-format.js';
import {qualityFields} from './downloads.js';
const fields=['poster','video',...qualityFields];
// Stage under a neutral extension; never trust browser MIME or original extension.
const storage=multer.diskStorage({destination:uploadDir,filename(req,file,cb){cb(null,randomUUID()+'.upload');}});
export const upload=multer({storage,limits:{fileSize:maxVideoMB*1024*1024,files:fields.length,fields:20,fieldSize:200000,parts:fields.length+20}}).fields(fields.map(name=>({name,maxCount:1})));
export async function removeMedia(url){if(typeof url!=='string'||!/^\/media\/[a-f0-9-]+\.(jpg|png|webp|avif|mp4|webm|upload)$/.test(url))return;await fs.unlink(path.join(uploadDir,path.basename(url))).catch(e=>{if(e.code!=='ENOENT')console.error('Media cleanup failed:',e.message);});}
export async function cleanup(files){await Promise.all(Object.values(files||{}).flat().map(f=>removeMedia('/media/'+f.filename)));}
export async function checkFiles(files={}){
 for(const f of Object.values(files).flat()){
  if(f.fieldname==='poster'&&f.size>5*1024*1024)throw Object.assign(Error('Poster must be 5 MB or smaller.'),{status:400});
  const handle=await fs.open(f.path,'r');const b=Buffer.alloc(4096);let bytesRead;try{({bytesRead}=await handle.read(b,0,b.length,0));}finally{await handle.close();}
  const format=validateMediaFormat(b.subarray(0,bytesRead),f.fieldname,f.originalname);
  const filename=path.basename(f.filename,'.upload')+'.'+format;const destination=path.join(uploadDir,filename);
  await fs.rename(f.path,destination);f.filename=filename;f.path=destination;
 }
}
