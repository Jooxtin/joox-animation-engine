// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {crearPintorGPU} from '../index.mjs';

test('GPU rejects more than 65,535 material slots before touching WebGL',async()=>{
  const prop={tipo:'caja',color:'#b4412c',color2:'#5e936f'};
  const objetos=Object.fromEntries(Array.from({length:9363},(_,i)=>['prop'+i,prop]));
  await assert.rejects(crearPintorGPU({actores:{},objetos},{three:{}}),/65,535 materials/);
});

const browser=process.env.JAE_TEST_CHROMIUM,peer=process.env.JAE_TEST_THREE,physical=process.env.JAE_MATERIALS_RTX==='1',full=process.env.JAE_MATERIALS_SCALE==='full';
test('native WebGL preserves high material IDs and silhouettes',{
  skip:!browser||!peer?'set JAE_TEST_CHROMIUM and JAE_TEST_THREE to local Chromium and Three r180 files':false,timeout:90000
},async()=>{
  const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
  const profile=await mkdtemp(join(tmpdir(),'jae-materials-'));
  const server=createServer(async(req,res)=>{
    try{
      const {pathname}=new URL(req.url,'http://127.0.0.1');
      if(pathname==='/'){res.writeHead(200,{'Content-Type':'text/html'}).end('<title>JAE material test</title>');return;}
      let path;
      if(pathname==='/peer/three.module.js')path=peer;
      else if(pathname==='/peer/three.core.js')path=join(dirname(peer),'three.core.js');
      else {
        if(!/^\/(?:index\.mjs|engine\/.*\.mjs|comun\/.*\.mjs)$/.test(pathname))throw Error('unserved path');
        path=await realpath(resolve(root,'.'+pathname));
        if(!path.startsWith(root+sep))throw Error('outside package');
      }
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end(await readFile(path));
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  let chrome,ws;
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const origin='http://127.0.0.1:'+server.address().port;
    chrome=spawn(browser,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-proxy-server',
      '--use-gl=angle',...(physical?['--use-angle=vulkan','--disable-software-rasterizer','--enable-gpu','--ignore-gpu-blocklist']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']),'--user-data-dir='+profile,
      '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
    let port,spawnError;chrome.on('error',err=>{spawnError=err;});
    for(let i=0;i<100&&!port;i++){
      if(spawnError)throw spawnError;
      if(chrome.exitCode!==null)throw Error('Chromium exited before DevTools');
      try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch{}
      if(!port)await delay(100);
    }
    assert.ok(port,'DevTools did not start');
    const tab=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page');
    ws=new WebSocket(tab.webSocketDebuggerUrl);
    await Promise.race([once(ws,'open'),delay(5000,null,{ref:false}).then(()=>{throw Error('Chromium connection timeout');})]);
    let id=0;const errors=[],pending=new Map();
    ws.addEventListener('message',e=>{
      const msg=JSON.parse(e.data),p=pending.get(msg.id);
      if(p){clearTimeout(p.timer);pending.delete(msg.id);msg.error?p.fail(Error(msg.error.message)):p.done(msg.result);}
      if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text);
      if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')errors.push(msg.params.args.map(a=>a.value??a.description).join(' '));
    });
    ws.addEventListener('close',()=>{for(const p of pending.values()){clearTimeout(p.timer);p.fail(Error('CDP closed'));}pending.clear();});
    const cmd=(method,params={})=>new Promise((done,fail)=>{
      const n=++id;
      pending.set(n,{done,fail,timer:setTimeout(()=>{pending.delete(n);fail(Error('Timed out '+method));},30000)});
      ws.send(JSON.stringify({id:n,method,params}));
    });
    await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Page.navigate',{url:origin});
    let title;
    for(let i=0;i<50&&title!=='JAE material test';i++){
      title=(await cmd('Runtime.evaluate',{expression:'document.title',returnByValue:true})).result.value;
      if(title!=='JAE material test')await delay(70);
    }
    assert.equal(title,'JAE material test');
    const result=await cmd('Runtime.evaluate',{expression:'('+verify.toString()+')('+JSON.stringify(full)+')',awaitPromise:true,returnByValue:true});
    assert.ok(!result.exceptionDetails,result.exceptionDetails?.exception?.description);
    assert.deepEqual(errors,[]);
    const info=result.result.value;
    if(physical)assert.match(info.renderer,/NVIDIA.*RTX 3060/i);
    assert.ok(info.materialSlots>255,JSON.stringify(info));
    assert.ok(info.maxVisibleId>255&&info.visibleIds>=2,JSON.stringify(info));
    if(full)assert.ok(info.visibleIds>255,JSON.stringify(info));
    assert.ok(info.highIdPixels>100&&info.highIdContourPixels>0,JSON.stringify(info));
    assert.ok(info.zeroToHighEdges>0&&info.highToHighEdges>0,JSON.stringify(info));
    assert.equal(info.glError,0,JSON.stringify(info));
    console.log('WebGL material evidence:',JSON.stringify(info));
  } finally {
    ws?.close();server.close();
    if(chrome?.pid&&chrome.exitCode===null&&chrome.signalCode===null){
      const exited=once(chrome,'exit');chrome.kill();
      const timer=setTimeout(()=>chrome.kill('SIGKILL'),2000);
      await exited;clearTimeout(timer);
    }
    await rm(profile,{recursive:true,force:true,maxRetries:3});
  }
});

async function verify(full){
  const [{compilar,crearRig,crearPintorGPU},three]=await Promise.all([import('/index.mjs'),import('/peer/three.module.js')]);
  // A grid of independent boxes with one group per face, yawed so visible faces use distinct materials.
  const objs=Object.fromEntries(Array.from({length:full?132:6},(_,i)=>[
    'prop'+i,{tipo:'caja',medidas:[.21,.3,.21],en:full?[(i%12-5.5)*.48,(Math.floor(i/12)-5)*.48]:[(i%3-1)*.48,(Math.floor(i/3)-.5)*.48],
      giro:(i%2?.35:-.36),color:i%2?'#af6633':'#53a4b7',color2:'#83794a',fijo:true}
  ]));
  const plan=compilar({actores:{},objetos:objs,acciones:[]});
  // Lightweight path: reserve unseen actor materials without solving or drawing those actors.
  // Live boxes now use high IDs, but avoid a large browser scene on memory-limited hosts.
  const rig=crearRig({id:'material-reservation',estatura:1.6});
  const reserved=full?{}:Object.fromEntries(Array.from({length:24},(_,n)=>['r'+n,{id:'r'+n,rig,n}]));
  const demo={...plan,actores:{...reserved,...plan.actores},en:plan.en.bind(plan)};
  const W=full?698:240,H=full?552:180;let mask;
  class ProbedRenderer extends three.WebGLRenderer{
    constructor(options){
      super(options);
      const draw=this.render.bind(this);
      this.render=(...args)=>{
        const result=draw(...args),rt=this.getRenderTarget();
        if(rt?.textures?.length===2){
          mask=new Uint8Array(W*H*4);this.readRenderTargetPixels(rt,0,0,W,H,mask,undefined,1);
          this.getContext().readBuffer(this.getContext().COLOR_ATTACHMENT0);
        }
        return result;
      };
    }
  }
  const canvas=document.createElement('canvas');
  const painter=await crearPintorGPU(demo,{
    W,H,ss:1,escala:85,centro:[0,.16,0],picado:.85,canvas,three:{...three,WebGLRenderer:ProbedRenderer}
  });
  try{
    const out=painter.pintar(0);
    if(!mask)throw Error('No MRT material id target');
    const ids=new Set();let highIdPixels=0,highIdContourPixels=0,zeroToHighEdges=0,highToHighEdges=0;
    const idAt=(x,y)=>{const k=(y*W+x)*4;return mask[k]+256*mask[k+1];};
    for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
      const id=idAt(x,y),pix=((H-y-1)*W+x)*4;
      if(id)ids.add(id);
      if(id<256)continue;
      highIdPixels++;
      let zero=false,anotherBeyond255=false;
      for(const [u,v] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
        const n=idAt(u,v);if(n===0)zero=true;else if(n>255&&n!==id)anotherBeyond255=true;
      }
      if(zero)zeroToHighEdges++;
      if(anotherBeyond255)highToHighEdges++;
      if((zero||anotherBeyond255)&&out.rgba[pix+3]&&out.rgba[pix]<=45&&out.rgba[pix+1]<=40&&out.rgba[pix+2]<=44)highIdContourPixels++;
    }
    const gl=canvas.getContext('webgl2');
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    const renderer=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    return {renderer,full,materialSlots:painter.mats.length-1,visibleIds:ids.size,maxVisibleId:Math.max(...ids),highIdPixels,
      highIdContourPixels,zeroToHighEdges,highToHighEdges,glError:gl.getError(),browser:navigator.userAgent};
  }finally{painter.dispose();}
}
