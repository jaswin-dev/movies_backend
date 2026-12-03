import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTrailerUrl} from './trailer.js';
import {movieFields} from './validation.js';
const id='dQw4w9WgXcQ', expected=`https://www.youtube-nocookie.com/embed/${id}`;
test('YouTube URL formats normalize to safe embed',()=>{
 for(const url of [`https://www.youtube.com/watch?v=${id}&t=20`, `https://youtu.be/${id}?si=abc`, `https://www.youtube.com/embed/${id}`, `https://www.youtube.com/shorts/${id}`,expected])assert.equal(normalizeTrailerUrl(url),expected);
});
test('arbitrary frames, HTML, wrong IDs, credentials and non-HTTPS are rejected',()=>{
 for(const url of [`https://youtube.com.evil.test/embed/${id}`,`http://youtu.be/${id}`,`https://user@youtu.be/${id}`,`https://youtu.be/short`, `<iframe src="${expected}"></iframe>`, `javascript:alert(1)`, `https://www.youtube.com/watch?v=${id}%3C`, `https://youtu.be:444/${id}`])assert.throws(()=>normalizeTrailerUrl(url),{status:400});
});
test('trailer metadata preserves absent fields and clears explicit blank',()=>{
 assert.deepEqual(movieFields({title:'Test'}),{title:'Test'});
 assert.deepEqual(movieFields({trailerUrl:'  '}),{trailerUrl:''});
 assert.deepEqual(movieFields({trailerUrl:`https://youtu.be/${id}`}),{trailerUrl:expected});
});
