// Alpha.3 local browser smoke. Run only under the memory guard.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {setTimeout as pause} from 'node:timers/promises';
const chromeBin=process.argv[2];
if(!chromeBin)throw Error('Supply local Chromium');
const profile=await mkdtemp(join(tmpdir(),'jae-char-'));
const app=spawn(process.execPath,['scripts/serve-lab.mjs'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
let launch,ws;
const until=async(f,label)=>{for(let i=0;i<64;i++){const r=await f();if(r)return r;await pause(100);}throw Error('Timeout: '+label);};
try{
 let stdout='';app.stdout.on('data',b=>stdout+=b);
 const url=await until(()=>/http:\/\/127\.0\.0\.1:\d+\/lab\//.exec(stdout)?.[0],'local server');
 launch=spawn(chromeBin,['--headless','--no-sandbox','--disable-gpu','--disable-accelerated-2d-canvas','--disable-dev-shm-usage','--disable-background-networking','--no-proxy-server','--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
 const port=await until(async()=>{try{return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch{return false;}},'DevTools');
 const tab=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page');
 assert.ok(tab?.webSocketDebuggerUrl);
 ws=new WebSocket(tab.webSocketDebuggerUrl);await once(ws,'open');
 let id=0;const pending=new Map(),errors=[];
 ws.onmessage=ev=>{const x=JSON.parse(ev.data);if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.text);if(pending.has(x.id)){const [ok,no,t]=pending.get(x.id);pending.delete(x.id);clearTimeout(t);x.error?no(Error(x.error.message)):ok(x.result);}};
 const send=(method,params={})=>new Promise((ok,no)=>{const n=++id;pending.set(n,[ok,no,setTimeout(()=>{pending.delete(n);no(Error('CDP timeout: '+method));},8000)]);ws.send(JSON.stringify({id:n,method,params}));});
 const js=async expression=>{const q=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(q.exceptionDetails)throw Error(q.exceptionDetails.exception?.description??q.exceptionDetails.text);return q.result.value;};
 await send('Runtime.enable');await send('Page.navigate',{url});
 await until(()=>js("document.querySelector('#stage') && /ready/i.test(document.querySelector('#status').innerText)"),'Lab start');
 await js("document.querySelector('#new-scene').click(); true");
 await until(()=>js("!document.querySelector('#author').hidden"),'scene editor');
 const fixture=await readFile('lab/example-character.json','utf8');
 const inject=`(text)=>{const el=document.querySelector('#author-character-file'),transfer=new DataTransfer();transfer.items.add(new File([text],'actor.json',{type:'application/json'}));el.files=transfer.files;el.dispatchEvent(new Event('change'));return true;}`;
 await js('('+inject+')('+JSON.stringify(fixture)+')');
 await until(()=>js("document.querySelector('#author-status').innerText.includes('Character imported')"),'successful JSON import');
 assert.match(await js("document.querySelector('#author-list').innerText"),/Copper Scout/);
 const torax=await js("Number(document.querySelector('[name=anatomy-torax]').value)");
 assert.equal(torax,1.12);
 await js("(()=>{const e=document.querySelector('[name=anatomy-torax]');e.value='1.19';e.form.requestSubmit();return true;})()");
 await until(()=>js("document.querySelector('#author-status').innerText.includes('Actor updated')"),'edit saved');
 assert.equal(await js("Number(document.querySelector('[name=anatomy-torax]').value)"),1.19);
 await js('('+inject+')('+JSON.stringify('{"format":"bogus"}')+')');
 await until(()=>js("document.querySelector('#author-status').innerText.includes('import rejected')"),'bad file rejected');
 assert.match(await js("document.querySelector('#author-list').innerText"),/Copper Scout/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({url:'local-only',character:'Copper Scout',initialTorax:torax,savedTorax:1.19,invalidRejected:true,errors},null,2));
}finally{
 ws?.close();
 for(const p of [launch,app])if(p&&p.exitCode===null&&p.signalCode===null){const done=once(p,'exit');p.kill();const t=setTimeout(()=>p.kill('SIGKILL'),1800);await done.catch(()=>{});clearTimeout(t);}
 await rm(profile,{recursive:true,force:true});
}

