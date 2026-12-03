import {createHash} from 'node:crypto';

function configError(message){return Object.assign(new Error(message),{status:400});}
export function cloudCredentials(env=process.env){
 let cloud_name,api_key,api_secret;
 if(env.CLOUDINARY_URL?.trim()){
  let u;try{u=new URL(env.CLOUDINARY_URL.trim());}catch{throw configError('Invalid CLOUDINARY_URL in server/.env. Copy the API environment variable from Cloudinary.');}
  if(u.protocol!=='cloudinary:'||!u.hostname||!u.username||!u.password||!['','/'].includes(u.pathname)||u.search||u.hash)throw configError('CLOUDINARY_URL must use cloudinary://API_KEY:API_SECRET@CLOUD_NAME.');
  try{cloud_name=u.hostname;api_key=decodeURIComponent(u.username);api_secret=decodeURIComponent(u.password);}catch{throw configError('Invalid encoded Cloudinary credentials.');}
 }else{
  cloud_name=env.CLOUDINARY_CLOUD_NAME?.trim();api_key=env.CLOUDINARY_API_KEY?.trim();api_secret=env.CLOUDINARY_API_SECRET?.trim();
 }
 if(!cloud_name||!api_key||!api_secret||[cloud_name,api_key,api_secret].some(x=>/^(?:your[_ -]|replace[_ -]|<)/i.test(x)))throw configError('Cloudinary credentials are missing or still contain example values. Update server/.env using the same product environment.');
 if(!/^[a-zA-Z0-9_-]+$/.test(cloud_name)||/\s/.test(api_key)||/\s/.test(api_secret))throw configError('Invalid Cloudinary credentials: cloud name must be the name only, without a URL or trailing dot.');
 return {cloud_name,api_key,api_secret,secure:true};
}
export function redact(message,credentials={}){
 let s=String(message||'');
 for(const v of [credentials.api_secret,credentials.api_key])if(v){s=s.split(v).join('[redacted]');s=s.split(encodeURIComponent(v)).join('[redacted]');}
 return s.replace(/cloudinary:\/\/[^\s]+/gi,'[redacted]')
 .replace(/(?:api_secret|api_key|signature|authorization)\s*[=:]\s*[^\s&,;]+/gi,'[redacted]')
 .replace(/[\x00-\x1f\x7f]/g,' ').slice(0,400);
}
export function signature(params,secret){
 const canonical=Object.keys(params).sort().map(k=>`${k}=${params[k]}`).join('&');
 return createHash('sha1').update(canonical+secret).digest('hex');
}
export function providerError(status,detail,credentials){
 const reason=redact(detail,credentials);
 const generic={400:'Invalid upload parameters or media.',401:'Credentials or signature rejected. Check the API key and secret.',403:'Upload forbidden. Check account activation and upload permissions, or try a different network if the response is from a proxy.',404:'Cloud or endpoint not found. Check your cloud name.',413:'File exceeds the provider size limit.',420:'Rate limit reached. Retry later.',429:'Rate limit reached. Retry later.'};
 return Object.assign(Error(`Cloudinary upload failed (${status||'network'}): ${reason||generic[status]||'Request could not be completed.'}`),{status:422,providerStatus:status||null});
}
export async function uploadPoster({bytes,filename,mime,publicId,credentials,fetcher=fetch,now=Date.now}){
 const params={overwrite:'false',public_id:publicId,timestamp:String(Math.floor(now()/1000)),type:'upload'};
 const form=new FormData();
 for(const [k,v] of Object.entries(params))form.set(k,v);
 form.set('api_key',credentials.api_key);
 form.set('signature',signature(params,credentials.api_secret));
 form.set('file',new Blob([bytes],{type:mime}),filename);
 let response;
 try{response=await fetcher(`https://api.cloudinary.com/v1_1/${encodeURIComponent(credentials.cloud_name)}/image/upload`,{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(120000)});}catch(e){throw providerError(null,`Connection failed (${e?.cause?.code||e?.name||'network error'}). Check internet access to api.cloudinary.com.`,credentials);}
 const raw=await response.text();let data;try{data=JSON.parse(raw);}catch{}
 if(!response.ok){const detail=response.headers.get('x-cld-error')||data?.error?.message||(!data?'Non-JSON response from upload endpoint; check VPN, proxy, firewall or provider restrictions.':'');throw providerError(response.status,detail,credentials);}
 if(!data?.secure_url)throw providerError(response.status,'Cloudinary did not return a completed image upload.',credentials);
 return data;
}
