const invalid = message => Object.assign(new Error(message), {status:400});
export function gdflixPath(value) {
  if(typeof value!=='string'||value.length>4096)throw invalid('Enter a GDFlix file URL or file/ID.');
  let p=value.trim();
  if(/^https:\/\//i.test(p)) {
    const u=new URL(p);if(u.username||u.password||u.search||u.hash)throw invalid('Use a GDFlix file URL without credentials, query or fragment.');p=u.pathname;
  }
  const match=p.match(/^\/?file\/([A-Za-z0-9_-]{1,200})\/?$/);
  if(!match)throw invalid('Enter a GDFlix file URL or file/ID.');
  return `file/${match[1]}`;
}
export function gdflixOrigin(value) {
  try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||u.port)throw Error();return u.origin;}catch{throw invalid('Enter an HTTPS domain only, e.g. https://gdflix.dev');}
}
export function gdflixUrl(origin,p){return `${gdflixOrigin(origin)}/${gdflixPath(p)}`;}
export function watchUrl(value){if(typeof value==='string'&&!value.trim()||value==null)return '';try{const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password||value.length>4096)throw Error();return u.href;}catch{throw invalid('Enter a valid HTTPS streaming URL.');}}
export function playbackSources(movie){
 const valid=p=>typeof p==='string'&&/^\/media\/[a-f0-9-]+\.(mp4|webm)$/.test(p);
 const cloud=p=>{try{const u=new URL(p);return u.protocol==='https:'&&u.hostname==='res.cloudinary.com'&&!u.username&&!u.password&&/\/video\/upload\//.test(u.pathname);}catch{return false;}};
 const out=[];
 if(movie.playbackMode!=='url'){
  if(valid(movie.video)||movie.video==='/art/demo.mp4'||cloud(movie.video))out.push({label:cloud(movie.video)?'Cloudinary video':'Original video',url:movie.video});
  for(const q of ['720p','1080p','480p','2160p']){for(const v of (movie.downloads||[]).filter(x=>x.quality===q)){if(valid(v.path)&&!out.some(x=>x.url===v.path))out.push({label:(v.version??1)===1?q:`${q} · Version ${v.version}`,url:v.path});}}
 }
 if(movie.playbackMode!=='upload'){try{const url=watchUrl(movie.watchUrl);if(url&&!out.some(x=>x.url===url))out.push({label:'External stream',url});}catch{}}
 return out;
}
