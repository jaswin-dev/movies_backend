import {watchUrl} from './gdflix.js';
import {normalizeTrailerUrl} from './trailer.js';
export const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export const bool=v=>v===true||v==='true'||v==='1';
export function paging(query){return {page:Math.min(10000,Math.max(1,parseInt(query.page,10)||1)),limit:Math.min(48,Math.max(1,parseInt(query.limit,10)||12))};}
export function movieFields(body={}){const out={};for(const k of ['title','description','genre','year','duration','rating','languages'])if(Object.hasOwn(body,k))out[k]=body[k];if(Object.hasOwn(body,'playbackMode')){if(!['auto','upload','url'].includes(body.playbackMode))throw Object.assign(Error('Invalid playback method.'),{status:400});out.playbackMode=body.playbackMode;}if(Object.hasOwn(body,'watchUrl'))out.watchUrl=watchUrl(body.watchUrl);if(Object.hasOwn(body,'trailerUrl'))out.trailerUrl=normalizeTrailerUrl(body.trailerUrl);for(const k of ['featured','published'])if(Object.hasOwn(body,k))out[k]=bool(body[k]);return out;}
export function isImage(buf){return (buf[0]===0xff&&buf[1]===0xd8&&buf[2]===0xff)||buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||(buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP');}
export function isVideo(buf){return buf.toString('ascii',4,8)==='ftyp'||buf.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));}
