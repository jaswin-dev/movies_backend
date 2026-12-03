import express from 'express';
import mongoose from 'mongoose';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import {root,uploadDir,production,validateConfig} from './config.js';
import {Movie,genres,Settings} from './models.js';
import {login,logout,requireAdmin,requireWriteHeader} from './auth.js';
import {upload,cleanup,checkFiles,removeMedia} from './uploads.js';
import {paging,movieFields,bool} from './validation.js';
import {qualities,mergeDownloads,publicDownloads,downloadName,parseDownloadLinks,publicDownloadLinks,findVersion,validVersion} from './downloads.js';
import {cloudConfigured,localAllowed,uploadCloud,destroyCloud} from './cloud-media.js';
import {gdflixPath,gdflixOrigin,gdflixUrl,playbackSources} from './gdflix.js';
validateConfig();
await mongoose.connect(process.env.MONGODB_URI);
const defaultOrigin=gdflixOrigin(process.env.GDFLIX_BASE_URL||'https://gdflix.dev');
async function currentOrigin(){return (await Settings.findById('downloads').lean())?.gdflixOrigin||defaultOrigin;}
// Normalize legacy GDFlix rows without rewriting direct links or invalid legacy rows.
let migrated=0;
for await(const movie of Movie.find({'downloadLinks.source':'gdflix'}).select('downloadLinks').cursor()){
 for(let i=0;i<movie.downloadLinks.length;i++){const link=movie.downloadLinks[i];if(link.source!=='gdflix')continue;let normalized;try{normalized=gdflixPath(link.url);}catch{continue;}if(normalized===link.url)continue;
 const field=`downloadLinks.${i}`;const result=await Movie.updateOne({_id:movie._id,[field+'.source']:'gdflix',[field+'.url']:link.url},{$set:{[field+'.url']:normalized}});migrated+=result.modifiedCount;}
}
if(migrated)console.log(`Normalized ${migrated} legacy GDFlix links.`);
const app=express();app.disable('x-powered-by');if(process.env.TRUST_PROXY==='1')app.set('trust proxy',1);
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],imgSrc:["'self'",'blob:','data:','https://res.cloudinary.com'],mediaSrc:["'self'",'blob:','https:'],frameSrc:['https://www.youtube-nocookie.com','https://player.vimeo.com'],connectSrc:["'self'",'https:'],workerSrc:["'self'",'blob:'],styleSrc:["'self'","'unsafe-inline'"],scriptSrc:["'self'"],upgradeInsecureRequests:production?[]:null}},crossOriginResourcePolicy:{policy:'same-origin'},strictTransportSecurity:production?undefined:false}));
app.use(express.json({limit:'32kb'}));app.use(cookieParser());
app.use('/api',rateLimit({windowMs:60_000,limit:180,standardHeaders:'draft-8',legacyHeaders:false,message:{message:'Too many requests. Try again shortly.'}}));
app.use('/api',requireWriteHeader);
const loginLimiter=rateLimit({windowMs:15*60_000,limit:10,standardHeaders:'draft-8',legacyHeaders:false,message:{message:'Too many sign-in attempts. Try again in 15 minutes.'}});
app.use('/api/auth',(req,res,next)=>{res.set('Cache-Control','no-store');next();});
app.post('/api/auth/login',loginLimiter,login);app.post('/api/auth/logout',logout);app.get('/api/auth/me',requireAdmin,(req,res)=>res.json({email:req.admin.email}));
app.get('/api/health',(req,res)=>res.json({status:'ok',version:'6.3',downloadLinks:true}));
app.get('/api/genres',(req,res)=>res.json(genres));
function validId(req,res,next){if(!mongoose.isValidObjectId(req.params.id))return res.status(404).json({message:'Movie not found.'});next();}
async function listMovies(req,res,admin=false){const {page,limit}=paging(req.query);const filter=admin?{}:{published:true};if(genres.includes(req.query.genre))filter.genre=req.query.genre;if(req.query.featured==='true')filter.featured=true;if(admin&&['true','false'].includes(req.query.published))filter.published=bool(req.query.published);const q=typeof req.query.q==='string'?req.query.q.trim().slice(0,100):'';if(q)filter.$text={$search:q};const sort=req.query.sort==='rating'?{rating:-1,createdAt:-1}:req.query.sort==='year'?{year:-1,createdAt:-1}:{createdAt:-1};const [movies,total]=await Promise.all([Movie.find(filter).select(admin?'-__v':'-__v -video -downloads -downloadLinks -trailerUrl -watchUrl -playbackMode').sort(sort).skip((page-1)*limit).limit(limit).lean(),Movie.countDocuments(filter)]);res.json({movies,total,page,pages:Math.max(1,Math.ceil(total/limit))});}
app.get('/api/movies',(req,res)=>listMovies(req,res));
app.get('/api/movies/:id',validId,async(req,res)=>{const movie=await Movie.findOne({_id:req.params.id,published:true}).select('-__v').lean();if(!movie)return res.status(404).json({message:'Movie not found.'});res.set('Cache-Control','no-store');res.json({...movie,downloads:publicDownloads(movie.downloads),downloadLinks:publicDownloadLinks(movie.downloadLinks,await currentOrigin()),playbackSources:playbackSources(movie)});});
app.get(['/api/movies/:id/gdflix/:quality','/api/movies/:id/gdflix/:quality/:version'],validId,async(req,res)=>{
 const movie=await Movie.findOne({_id:req.params.id,published:true}).select('downloadLinks').lean();
 const version=Number(req.params.version??1);
 const link=validVersion(version)?findVersion(movie?.downloadLinks,req.params.quality,version,'gdflix'):null;
 if(!link)return res.status(404).json({message:'Download not found.'});
 let destination;try{destination=gdflixUrl(await currentOrigin(),link.url);}catch{return res.status(404).json({message:'Download not configured.'});}
 res.set('Cache-Control','no-store');res.redirect(302,destination);
});
app.get(['/api/movies/:id/download/:quality','/api/movies/:id/download/:quality/:version'],validId,async(req,res,next)=>{
  const {quality}=req.params;const version=Number(req.params.version??1);
  if(!qualities.includes(quality)||!validVersion(version))return res.status(404).json({message:'Download not found.'});
  const movie=await Movie.findOne({_id:req.params.id,published:true}).select('title downloads').lean();
  const variant=findVersion(movie?.downloads,quality,version);
  if(!variant||!/^\/media\/[a-f0-9-]+\.(mp4|webm)$/.test(variant.path))return res.status(404).json({message:'Download not found.'});
  const filename=path.basename(variant.path);
  res.set('Cache-Control','private, no-store');
  res.download(filename,downloadName(movie.title,quality,path.extname(filename).slice(1),version),{root:uploadDir,acceptRanges:true},err=>{if(err)next(err);});
});
// Draft assets are only accessible to signed-in admins. Public media uses HTTP range support.
app.use('/media',async(req,res,next)=>{const filename=req.path.slice(1);if(!/^[a-f0-9-]+\.(jpg|png|webp|avif|mp4|webm)$/.test(filename))return res.sendStatus(404);const url='/media/'+filename;const publicMovie=await Movie.exists({published:true,$or:[{poster:url},{video:url},{'downloads.path':url}]});if(publicMovie){res.set('Cache-Control','public, max-age=300');return next();}return requireAdmin(req,res,()=>{res.set('Cache-Control','private, no-store');next();});},express.static(uploadDir,{index:false,fallthrough:false,cacheControl:false,acceptRanges:true}));
app.use('/api/admin',requireAdmin,(req,res,next)=>{res.set('Cache-Control','no-store');next();});
app.get('/api/admin/settings',async(req,res)=>res.json({gdflixOrigin:await currentOrigin()}));
app.put('/api/admin/settings',async(req,res)=>{const origin=gdflixOrigin(req.body?.gdflixOrigin);await Settings.findOneAndUpdate({_id:'downloads'},{$set:{gdflixOrigin:origin}},{upsert:true,runValidators:true});res.json({gdflixOrigin:origin});});
app.get('/api/admin/media-config',(req,res)=>res.json({storage:localAllowed()?'local':'cloudinary',configured:localAllowed()||cloudConfigured()}));
app.get('/api/admin/stats',async(req,res)=>{const [total,published,featured]=await Promise.all([Movie.countDocuments(),Movie.countDocuments({published:true}),Movie.countDocuments({featured:true})]);res.json({total,published,drafts:total-published,featured});});
app.get('/api/admin/movies',(req,res)=>listMovies(req,res,true));
app.get('/api/admin/movies/:id',validId,async(req,res)=>{const m=await Movie.findById(req.params.id).lean();if(!m)return res.status(404).json({message:'Movie not found.'});res.json(m);});
function receive(req,res,next){upload(req,res,async err=>{if(err){await cleanup(req.files);return next(err);}next();});}
async function saveMovie(req,res){
 let saved=false;const created=[];
 try{
  await checkFiles(req.files);
  const existing=req.params.id?await Movie.findById(req.params.id).select('+posterCloudId +videoCloudId'):null;
  if(req.params.id&&!existing){await cleanup(req.files);return res.status(404).json({message:'Movie not found.'});}
  const old={poster:existing?.poster,video:existing?.video,posterCloudId:existing?.posterCloudId,videoCloudId:existing?.videoCloudId};
  const oldDownloads=existing?.downloads||[];const data=movieFields(req.body);
  const mode=data.playbackMode??existing?.playbackMode??'auto';
  if(mode==='url'&&!(data.watchUrl??existing?.watchUrl))throw Object.assign(Error('Enter a playable HTTPS video URL.'),{status:400});
  if(mode==='url'&&req.files?.video?.[0])throw Object.assign(Error('Select Upload video before submitting a video file.'),{status:400});
  const removals=typeof req.body.removeDownloads==='string'?req.body.removeDownloads.split(',').filter(q=>{const [quality,version='1',extra]=q.split(':');return !extra&&qualities.includes(quality)&&validVersion(Number(version));}):[];
  data.downloads=mergeDownloads(oldDownloads,req.files,removals);
  if(Object.hasOwn(req.body,'downloadLinks'))data.downloadLinks=parseDownloadLinks(req.body.downloadLinks);
  const movie=existing||new Movie();movie.set(data);await movie.validate();
  for(const key of ['poster','video']){
   const file=req.files?.[key]?.[0];if(!file)continue;
   if(localAllowed()){movie.set(key,'/media/'+file.filename);movie.set(key+'CloudId','');}
   else{const asset=await uploadCloud(file,key);created.push({...asset,kind:key});movie.set(key,asset.url);movie.set(key+'CloudId',asset.publicId);}
  }
  await movie.save();saved=true;
  // Remove staged cloud uploads only after the database commit. Keep independent downloads.
  if(!localAllowed())await Promise.all(['poster','video'].map(k=>req.files?.[k]?.[0]).filter(Boolean).map(f=>removeMedia('/media/'+f.filename)));
  for(const k of ['poster','video'])if(old[k]&&old[k]!==movie[k]){await removeMedia(old[k]);if(old[k+'CloudId']!==movie[k+'CloudId'])await destroyCloud(old[k+'CloudId'],k);}
  await Promise.all(oldDownloads.filter(v=>!data.downloads.some(n=>n.path===v.path)).map(v=>removeMedia(v.path)));
  const response=movie.toObject();delete response.posterCloudId;delete response.videoCloudId;
  res.status(existing?200:201).json(response);
 }catch(e){if(!saved){await cleanup(req.files);await Promise.all(created.map(a=>destroyCloud(a.publicId,a.kind)));}throw e;}
}
app.post('/api/admin/movies',receive,saveMovie);app.put('/api/admin/movies/:id',validId,receive,saveMovie);
app.delete('/api/admin/movies/:id',validId,async(req,res)=>{const movie=await Movie.findByIdAndDelete(req.params.id).select('+posterCloudId +videoCloudId');if(!movie)return res.status(404).json({message:'Movie not found.'});await Promise.all([removeMedia(movie.poster),removeMedia(movie.video),...movie.downloads.map(v=>removeMedia(v.path)),destroyCloud(movie.posterCloudId,'poster'),destroyCloud(movie.videoCloudId,'video')]);res.json({message:'Movie deleted.'});});
app.use('/api',(req,res)=>res.status(404).json({message:'Endpoint not found.'}));
const dist=path.join(root,'client','dist');if(fs.existsSync(path.join(dist,'index.html'))){app.use(express.static(dist));app.get('/{*splat}',(req,res)=>res.sendFile(path.join(dist,'index.html')));}
app.use((err,req,res,next)=>{if(res.headersSent)return next(err);const status=err.name==='VersionError'?409:err.name==='ValidationError'||err.name==='CastError'||err.name==='MulterError'?400:err.status||err.statusCode||500;if(status>=500)console.error(err);res.status(status).json({message:status>=500?'Unexpected server error.':err.name==='VersionError'?'Movie was changed by another request. Reopen it before saving.':err.code==='LIMIT_FILE_SIZE'?'Upload exceeds the configured size limit.':err.message});});
const port=Number(process.env.PORT)||5001;const server=app.listen(port,()=>console.log(`Cinewave API running on http://localhost:${port}`));server.requestTimeout=30*60*1000;server.headersTimeout=60_000;