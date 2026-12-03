import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
dotenv.config({path:fileURLToPath(new URL('../.env',import.meta.url))});
export const root=fileURLToPath(new URL('../../',import.meta.url));
export const uploadDir=path.join(root,'server','uploads');
fs.mkdirSync(uploadDir,{recursive:true});
export const production=process.env.NODE_ENV==='production';
export const secret=process.env.JWT_SECRET;
export const maxVideoMB=Math.min(10240,Math.max(1,Number(process.env.MAX_VIDEO_MB)||1024));
export function validateConfig(){if(!process.env.MONGODB_URI)throw Error('Set MONGODB_URI in server/.env');if(!secret||secret.length<32||secret.startsWith('replace-with'))throw Error('Set a random JWT_SECRET (32+ characters) in server/.env');}
