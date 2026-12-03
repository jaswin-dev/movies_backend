import test from 'node:test';
import assert from 'node:assert/strict';
import {playbackSources} from './gdflix.js';
import {movieFields} from './validation.js';
const uploaded='https://res.cloudinary.com/example/video/upload/v123/cinewave/videos/demo.mp4';
const external='https://media.example.com/demo.mp4';
const movie={video:uploaded,watchUrl:external,downloads:[{quality:'720p',path:'/media/a.mp4'}]};
test('uploaded Cloudinary video and local variants are playable in upload mode',()=>{
 assert.deepEqual(playbackSources({...movie,playbackMode:'upload'}),[{label:'Cloudinary video',url:uploaded},{label:'720p',url:'/media/a.mp4'}]);
});
test('existing URL mode selects only the external playback source',()=>{
 assert.deepEqual(playbackSources({...movie,playbackMode:'url'}),[{label:'External stream',url:external}]);
 assert.deepEqual(playbackSources({...movie,watchUrl:'',playbackMode:'url'}),[]);
});
test('legacy movies retain automatic playback options',()=>{
 assert.deepEqual(playbackSources(movie).map(x=>x.url),[uploaded,'/media/a.mp4',external]);
 assert.deepEqual(playbackSources({video:'https://res.cloudinary.com.evil.example/video/upload/demo.mp4'}),[]);
});
test('playback mode is validated and cloud asset ownership is server-controlled',()=>{
 assert.deepEqual(movieFields({playbackMode:'url',watchUrl:external,posterCloudId:'bad',videoCloudId:'bad',video:uploaded}),{playbackMode:'url',watchUrl:external});
 assert.throws(()=>movieFields({playbackMode:'unknown'}),{status:400});
});
test('multiple uploaded versions of the same quality remain distinct playback options',()=>{
 assert.deepEqual(playbackSources({downloads:[{quality:'2160p',path:'/media/a.mp4'},{quality:'2160p',version:2,path:'/media/b.mp4'}]}),[{label:'2160p',url:'/media/a.mp4'},{label:'2160p · Version 2',url:'/media/b.mp4'}]);
});
