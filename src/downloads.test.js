import test from 'node:test';import assert from 'node:assert/strict';import {mergeDownloads,publicDownloads,downloadName,findVersion,qualityFields,maxVersions} from './downloads.js';
const existing=[{quality:'480p',path:'/media/old.mp4',bytes:100,format:'MP4'},{quality:'720p',path:'/media/keep.mp4',bytes:200,format:'MP4'}];
test('replacement, deletion and preservation work independently',()=>{assert.deepEqual(mergeDownloads(existing,{download_480p:[{filename:'new.webm',size:150}],download_1080p:[{filename:'hd.mp4',size:400}]},['720p']),[{quality:'480p',version:1,path:'/media/new.webm',bytes:150,format:'WEBM'},{quality:'1080p',version:1,path:'/media/hd.mp4',bytes:400,format:'MP4'}]);assert.deepEqual(mergeDownloads(existing),existing.map(v=>({...v,version:1})));});
test('public metadata excludes stored paths',()=>assert.deepEqual(publicDownloads(existing),[{quality:'480p',version:1,bytes:100,format:'MP4'},{quality:'720p',version:1,bytes:200,format:'MP4'}]));
test('filename excludes path and control characters',()=>assert.equal(downloadName('../../Film\r\nName','720p','mp4'),'Film-Name-720p.mp4'));

import {parseDownloadLinks} from './downloads.js';
const validLink={quality:'720p',version:1,source:'direct',url:'https://example.com/file.mp4',bytes:1000};
test('accepts independent authorized link slots and unknown sizes',()=>{
 assert.deepEqual(parseDownloadLinks(JSON.stringify([validLink,{...validLink,source:'gdflix',url:'https://gdflix.dev/file/demo123',bytes:null}])),[validLink,{...validLink,source:'gdflix',url:'file/demo123',bytes:null}]);
 assert.deepEqual(parseDownloadLinks('[]'),[]);
});
test('rejects dangerous schemes, embedded credentials and malformed links',()=>{
 for(const url of ['javascript:alert(1)','data:text/html,hello','http://example.com','https://user:pass@example.com','https://example.com/a\nb','not a URL']) assert.throws(()=>parseDownloadLinks(JSON.stringify([{...validLink,url}])),{status:400});
});
test('rejects duplicate slots and invalid qualities, sources, sizes and input',()=>{
 for(const rows of [[validLink,validLink],[{...validLink,quality:'123p'}],[{...validLink,source:'unknown'}],[{...validLink,bytes:-1}],[{...validLink,bytes:'100'}],null,[null]]) assert.throws(()=>parseDownloadLinks(JSON.stringify(rows)),{status:400});
 assert.throws(()=>parseDownloadLinks('{'),{status:400});
});

import {publicDownloadLinks} from './downloads.js';
test('public details retain both link sources without exposing unrelated fields',()=>{
 const second={...validLink,source:'gdflix',url:'file/demo123',bytes:null};
 assert.deepEqual(publicDownloadLinks([{...validLink,private:'ignored'},second,{...validLink,url:'javascript:alert(1)'},null]),[validLink,{...second,path:'file/demo123',url:'https://gdflix.dev/file/demo123'}]);
 assert.deepEqual(publicDownloadLinks(undefined),[]);
});
test('later same-quality upload preserves previous file, and replacement/removal targets its own slot',()=>{
 const first=mergeDownloads([],{download_2160p:[{filename:'a.mp4',size:100}]});
 const two=mergeDownloads(first,{download_2160p_2:[{filename:'b.webm',size:200}]});
 assert.equal(two.length,2);assert.equal(findVersion(two,'2160p',1).path,'/media/a.mp4');assert.equal(findVersion(two,'2160p',2).path,'/media/b.webm');
 const replaced=mergeDownloads(two,{download_2160p_2:[{filename:'c.mp4',size:300}]});assert.equal(findVersion(replaced,'2160p',1).path,'/media/a.mp4');assert.equal(findVersion(replaced,'2160p',2).path,'/media/c.mp4');assert.deepEqual(mergeDownloads(replaced,{},['2160p:2']),first);
 assert.equal(downloadName('Film','2160p','mp4',2),'Film-2160p-v2.mp4');assert.equal(qualityFields.length,4*maxVersions);assert.ok(qualityFields.includes('download_2160p_5'));
});
test('multiple external releases keep independent direct and GDFlix destinations',()=>{
 const first={quality:'2160p',source:'gdflix',url:'https://old.example/file/first',bytes:100};
 const second={...first,version:2,url:'file/second',bytes:200};
 const rows=parseDownloadLinks(JSON.stringify([first,second,{...validLink,quality:'2160p',version:2}]));
 assert.equal(rows[0].version,1);assert.equal(findVersion(rows,'2160p',2,'gdflix').url,'file/second');
 const published=publicDownloadLinks(rows,'https://new.example');assert.equal(findVersion(published,'2160p',1,'gdflix').url,'https://new.example/file/first');assert.equal(findVersion(published,'2160p',2,'gdflix').url,'https://new.example/file/second');
 for(const version of [0,6,1.5,'2'])assert.throws(()=>parseDownloadLinks(JSON.stringify([{...second,version}])),{status:400});
 assert.throws(()=>parseDownloadLinks(JSON.stringify([second,second])),{status:400});
});
