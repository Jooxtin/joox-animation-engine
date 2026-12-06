// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
// Browser-only export. Keep the scene on the local machine and bound recorder work.
export const VIDEO_FPS=24;
export const VIDEO_MAX_SECONDS=15;
const BYTE_LIMIT=12*1024*1024;
const TYPES=['video/webm;codecs=vp8','video/webm;codecs=vp9','video/webm'];

export function getWebMType(canvas,Recorder=globalThis.MediaRecorder){
  if(typeof canvas?.captureStream!=='function'||typeof Recorder!=='function'||typeof Recorder.isTypeSupported!=='function')return '';
  return TYPES.find(type=>Recorder.isTypeSupported(type))??'';
}
function getAbort(signal){
  return signal?.reason??new DOMException('Export cancelled.','AbortError');
}
function sleep(ms,signal){
  if(signal?.aborted)return Promise.reject(getAbort(signal));
  return new Promise((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(getAbort(signal));};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},Math.max(0,ms));
    signal?.addEventListener('abort',abort,{once:true});
  });
}

export async function recordWebM({canvas,duration,draw,signal,onProgress=()=>{}},Recorder=globalThis.MediaRecorder){
  const mimeType=getWebMType(canvas,Recorder);
  if(!mimeType)throw new Error('This browser cannot export WebM. Try a recent version of Chromium.');
  if(!Number.isFinite(duration)||duration<=0||typeof draw!=='function')throw new RangeError('There is no animation to export.');
  if(signal?.aborted)throw getAbort(signal);
  const seconds=Math.min(duration,VIDEO_MAX_SECONDS);
  const frameMs=1000/VIDEO_FPS;
  const parts=[];let stream,track,recorder,bytes=0,stopTimer,fail;
  let handleAbort,handlePause,handleData,handleStop,handleError;
  let started=0,complete=false,working=true;
  try{
    draw(0);
    stream=canvas.captureStream(0);
    track=stream.getVideoTracks()[0];
    if(typeof track?.requestFrame!=='function'){
      stream.getTracks().forEach(t=>t.stop());
      stream=canvas.captureStream(VIDEO_FPS);
      track=stream.getVideoTracks()[0];
    }
    if(!track)throw new Error('The browser did not create a video track.');
    recorder=new Recorder(stream,{mimeType,videoBitsPerSecond:2400000});
    const ended=new Promise((resolve,reject)=>{
      fail=reject;
      handleData=e=>{
        if(!e.data?.size)return;
        bytes+=e.data.size;
        if(bytes>BYTE_LIMIT){reject(new Error('Export exceeded the video size limit.'));return;}
        parts.push(e.data);
      };
      handleStop=()=>resolve();
      handleError=e=>reject(e.error??new Error('The browser could not encode the clip.'));
      handleAbort=()=>reject(getAbort(signal));
      handlePause=()=>reject(new Error('Recording was paused by the browser.'));
      recorder.addEventListener('dataavailable',handleData);
      recorder.addEventListener('stop',handleStop,{once:true});
      recorder.addEventListener('error',handleError,{once:true});
      recorder.addEventListener('pause',handlePause,{once:true});
      signal?.addEventListener('abort',handleAbort,{once:true});
    });
    // Race failures against the rendering loop, even if a recorder fails early.
    const failed=ended.then(()=>{if(!complete)throw new Error('The encoder stopped before recording.');});
    failed.catch(()=>{});
    async function renderFrames(){
      recorder.start(250);
      started=performance.now();
      const count=Math.max(1,Math.ceil(seconds*VIDEO_FPS));
      for(let index=0;index<count;index++){
        await sleep(started+index*frameMs-performance.now(),signal);
        if(!working||recorder.state!=='recording')throw new Error('Recording stopped before the clip was complete.');
        if(performance.now()-started>seconds*1000+4500)throw new Error('This scene is too slow to record at this resolution.');
        draw(Math.min(index/VIDEO_FPS,seconds));
        track.requestFrame?.();
        onProgress((index+1)/count);
      }
      await sleep(started+Math.max(seconds*1000,frameMs*2)-performance.now(),signal);
      stopTimer=setTimeout(()=>fail(new Error('The browser did not finish encoding the clip.')),5000);
      complete=true;
      recorder.stop();
      await ended;
    }
    await Promise.race([renderFrames(),failed]);
    if(signal?.aborted)throw getAbort(signal);
    if(!bytes||bytes>BYTE_LIMIT)throw new Error('No playable video was recorded.');
    return new Blob(parts,{type:'video/webm'});
  }finally{
    working=false;
    clearTimeout(stopTimer);
    signal?.removeEventListener('abort',handleAbort);
    if(recorder){
      recorder.removeEventListener('dataavailable',handleData);
      recorder.removeEventListener('stop',handleStop);
      recorder.removeEventListener('error',handleError);
      recorder.removeEventListener('pause',handlePause);
      if(recorder.state!=='inactive')try{recorder.stop();}catch{}
    }
    stream?.getTracks().forEach(t=>t.stop());
  }
}

