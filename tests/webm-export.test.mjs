// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {getWebMType,recordWebM} from '../lab/webm-export.mjs';

class Encoder extends EventTarget{
  static isTypeSupported(t){return t==='video/webm;codecs=vp8';}
  state='inactive';
  start(){this.state='recording';}
  stop(){
    this.state='inactive';
    queueMicrotask(()=>{
      const event=new Event('dataavailable');
      event.data=new Blob(['sample']);
      this.dispatchEvent(event);
      this.dispatchEvent(new Event('stop'));
    });
  }
}
function setup(){
  const track={frames:0,stops:0,requestFrame(){this.frames++;},stop(){this.stops++;}};
  const canvas={captureStream:()=>({getVideoTracks:()=>[track],getTracks:()=>[track]})};
  return {canvas,track};
}
test('uses a supported WebM codec and rejects unsupported or empty scenes',async()=>{
  const {canvas}=setup();
  assert.equal(getWebMType(canvas,Encoder),'video/webm;codecs=vp8');
  assert.equal(getWebMType({},Encoder),'');
  await assert.rejects(recordWebM({canvas,duration:Infinity,draw(){}},Encoder),/no animation/i);
});
test('bounded browser recorder returns a blob and releases the track',async()=>{
  const {canvas,track}=setup(),times=[];
  const blob=await recordWebM({canvas,duration:.07,draw:t=>times.push(t)},Encoder);
  assert.equal(blob.type,'video/webm');
  assert.equal(await blob.text(),'sample');
  assert.equal(track.stops,1);
  assert.ok(track.frames>=2);
  assert.equal(times[0],0);
  assert.ok(times.at(-1)<=.07);
});
test('cancel aborts an in-progress export and releases the track',async()=>{
  const {canvas,track}=setup(),cancel=new AbortController();
  await assert.rejects(recordWebM({canvas,duration:1,draw(){},signal:cancel.signal,onProgress(){cancel.abort();}},Encoder),{name:'AbortError'});
  assert.equal(track.stops,1);
});

