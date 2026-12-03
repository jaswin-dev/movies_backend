import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cloudCredentials,redact,signature,uploadPoster} from './cloud-request.js';
const credentials={cloud_name:'sample-cloud',api_key:'123456789',api_secret:'test-secret'};
const base={bytes:Buffer.from('test'),filename:'poster.png',mime:'image/png',publicId:'cinewave/posters/test',credentials,now:()=>1700000000000};
test('reads console environment URL and trims separate values',()=>{
 assert.deepEqual(cloudCredentials({CLOUDINARY_URL:'cloudinary://123456789:test-secret@sample-cloud'}),{...credentials,secure:true});
 assert.equal(cloudCredentials({CLOUDINARY_CLOUD_NAME:' sample-cloud ',CLOUDINARY_API_KEY:'123456789',CLOUDINARY_API_SECRET:'test-secret'}).cloud_name,'sample-cloud');
});
test('rejects placeholders and incorrect cloud names',()=>{
 assert.throws(()=>cloudCredentials({CLOUDINARY_CLOUD_NAME:'your_cloud_name',CLOUDINARY_API_KEY:'a',CLOUDINARY_API_SECRET:'b'}));
 assert.throws(()=>cloudCredentials({CLOUDINARY_CLOUD_NAME:'sample-cloud.',CLOUDINARY_API_KEY:'a',CLOUDINARY_API_SECRET:'b'}));
});
test('signs sorted parameters',()=>assert.equal(signature({timestamp:'123',public_id:'abc'},'secret'),createHash('sha1').update('public_id=abc&timestamp=123secret').digest('hex')));
test('sends signed multipart image upload, not secret',async()=>{
 const result=await uploadPoster({...base,fetcher:async(url,options)=>{
 assert.equal(url,'https://api.cloudinary.com/v1_1/sample-cloud/image/upload');
 assert.equal(options.body.get('file').type,'image/png');
 assert.equal(options.body.get('timestamp'),'1700000000');
 assert.equal(options.body.get('signature'),signature({overwrite:'false',public_id:base.publicId,timestamp:'1700000000',type:'upload'},credentials.api_secret));
 assert.equal(options.body.has('api_secret'),false);
 return new Response(JSON.stringify({secure_url:'https://res.cloudinary.com/sample-cloud/image/upload/test.png'}));
 }});assert.ok(result.secure_url);
});
test('reads Cloudinary error header and redacts credentials',async()=>{
 await assert.rejects(uploadPoster({...base,fetcher:async()=>new Response('Forbidden',{status:403,headers:{'x-cld-error':'Upload restricted test-secret'}})}),e=>e.providerStatus===403&&e.message.includes('Upload restricted [redacted]')&&!e.message.includes('test-secret'));
});
test('reads provider JSON errors and handles non-JSON responses',async()=>{
 await assert.rejects(uploadPoster({...base,fetcher:async()=>new Response(JSON.stringify({error:{message:'Cloud name disabled'}}),{status:403})}),/Cloud name disabled/);
 await assert.rejects(uploadPoster({...base,fetcher:async()=>new Response('<html>blocked</html>',{status:403})}),/Non-JSON response/);
});
test('does not log raw network exception',async()=>{
 await assert.rejects(uploadPoster({...base,fetcher:async()=>{throw Error('test-secret');}}),e=>!e.message.includes('test-secret')&&e.message.includes('Connection failed'));
});
