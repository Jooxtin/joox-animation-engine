#!/usr/bin/env node
// Copyright 2026 Jooxtin. SPDX-License-Identifier: Apache-2.0
import http from 'node:http';
import {createReadStream} from 'node:fs';
import {realpath,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const help=`Usage: joox-animation-engine lab [--port <number>]

Start Character Rig Lab on 127.0.0.1 only.

  --port <number>   TCP port from 0 to 65535 (0 chooses a free port)
  -h, --help       Show this help

If --port is omitted, the launcher uses PORT, then 8080.
`;
function parseArgs(args,env){
 let a=args;
 if(a[0]==='lab')a=a.slice(1);
 if(a.length===1&&['-h','--help'].includes(a[0]))return {help:true};
 let candidate=env??'8080',source='PORT';
 if(a.length){
  if(a[0]!=='--port')throw new Error('Unknown argument: '+a[0]);
  if(a.length===1)throw new Error('--port requires a number.');
  if(a.length>2)throw new Error('Unexpected argument: '+a[2]);
  candidate=a[1];source='--port';
 }
 if(!/^[0-9]{1,5}$/.test(candidate)||Number(candidate)>65535)
  throw new Error(source+' must be a decimal integer between 0 and 65535.');
 return {port:Number(candidate)};
}
let options;
try{options=parseArgs(process.argv.slice(2),process.env.PORT);}
catch(e){console.error('joox-animation-engine: '+e.message+'\nRun joox-animation-engine --help for usage.');process.exit(2);}
if(options.help){console.log(help.trimEnd());process.exit(0);}
const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.ico':'image/x-icon'};
const allowed=/^\/(?:lab|engine|comun|demos)(?:\/|$)|^\/index\.mjs$/;
const peer=/^\/node_modules\/three\/build\/(?:three\.module|three\.core)\.js$/;
const {port}=options;
const portHost='127.0.0.1';
const server=http.createServer(async(req,res)=>{
 try{
  const host=req.headers.host??'';
  if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)){res.writeHead(403).end();return;}
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'}).end();return;}
  let url=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  if(url==='/'||url==='/lab')url='/lab/index.html';
  if(url.endsWith('/'))url+='index.html';
  if(url.includes('\\')||url.includes('\0')||url.split('/').some(p=>p.startsWith('.'))||!(allowed.test(url)||peer.test(url))){res.writeHead(404).end();return;}
  const actual=await realpath(path.join(root,url));
  if(!actual.startsWith(root+path.sep)||!(await stat(actual)).isFile()||!type[path.extname(actual)]){res.writeHead(404).end();return;}
  const headers={'Content-Type':type[path.extname(actual)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
  res.writeHead(200,headers);
  if(req.method==='HEAD')res.end();
  else createReadStream(actual).on('error',()=>res.destroy()).pipe(res);
 } catch {res.writeHead(404).end();}
});
server.on('error',e=>{
 if(e.code==='EADDRINUSE')console.error('joox-animation-engine: Port '+port+' is already in use on '+portHost+'. Try another --port or use --port 0.');
 else console.error('joox-animation-engine: Could not start Character Rig Lab on '+portHost+':'+port+' ('+(e.code??e.message)+').');
 process.exitCode=1;
});
server.listen(port,portHost,()=>console.log('Character Rig Lab: http://'+portHost+':'+server.address().port+'/lab/'));
