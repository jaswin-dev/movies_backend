// Only accept known YouTube video URL shapes. Store a canonical privacy-enhanced embed URL.
export function normalizeTrailerUrl(raw) {
  const fail=()=>{throw Object.assign(new Error('Enter a valid HTTPS YouTube video or embed URL.'),{status:400});};
  if(typeof raw!=='string'||raw.length>2048) return fail();
  const value=raw.trim();
  if(!value)return '';
  if(/[\x00-\x20\x7f]/.test(value))return fail();
  let url;try{url=new URL(value)}catch{return fail()}
  if(url.protocol!=='https:'||url.username||url.password||url.port)return fail();
  const host=url.hostname;
  let id;
  if(host==='youtu.be')id=url.pathname.match(/^\/([\w-]{11})\/?$/)?.[1];
  else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(host)){
    if(url.pathname==='/watch')id=url.searchParams.get('v');
    else id=url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/)?.[1];
  }else if(['youtube-nocookie.com','www.youtube-nocookie.com'].includes(host))id=url.pathname.match(/^\/embed\/([\w-]{11})\/?$/)?.[1];
  if(!id||!/^[-_A-Za-z0-9]{11}$/.test(id))return fail();
  return `https://www.youtube-nocookie.com/embed/${id}`;
}
