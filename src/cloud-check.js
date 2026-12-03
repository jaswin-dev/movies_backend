import {fileURLToPath} from 'node:url';
import {stat} from 'node:fs/promises';
import {uploadCloud,destroyCloud} from './cloud-media.js';
import {cloudCredentials} from './cloud-request.js';
const filePath=process.argv[2]||fileURLToPath(new URL('../../samples/cloud-test.png',import.meta.url));
let asset;
try{
 cloudCredentials();console.log('Cloudinary credential format: OK (not yet authenticated).');
 const {size}=await stat(filePath);
 if(size>5*1024*1024)throw Error('Test image must be 5 MB or smaller.');
 asset=await uploadCloud({path:filePath,size},'poster');
 console.log('Cloudinary poster upload: SUCCESS.');
} catch(e){console.error(e.message);process.exitCode=1;}
finally{if(asset){await destroyCloud(asset.publicId,'poster');console.log('Test asset cleanup attempted. Check Media Library if needed.');}}
