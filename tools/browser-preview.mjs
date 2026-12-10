import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=path.dirname(fileURLToPath(import.meta.url));
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
  '.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain'};
const host='127.0.0.1',port=3191,origin='http://'+host+':'+port;
const server=createServer(async(req,res)=>{
  try{
    if(req.headers.host!==host+':'+port || !['GET','HEAD'].includes(req.method))return res.writeHead(403).end();
    const name=decodeURIComponent(new URL(req.url,origin).pathname);
    const parts=name.split('/').filter(Boolean);
    if(parts.some(part=>part.startsWith('.') || /[:\\\0]/.test(part)))return res.writeHead(400).end();
    if(name.endsWith('/'))parts.push('index.html');
    const file=path.join(root,...parts),info=await stat(file);
    if(info.isDirectory())return res.writeHead(308,{Location:new URL(req.url,origin).pathname+'/'}).end();
    if(!info.isFile())return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Content-Length':info.size,
      'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    if(req.method==='HEAD')return res.end();
    createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
server.on('error',error=>{console.error(error.message);process.exitCode=1;});
server.listen(port,host,()=>{
  console.log('World Desktop browser build at '+origin+'/');
  if(process.platform==='win32' && !process.argv.includes('--no-open')){
    const browser=spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/'],{windowsHide:true,detached:true,stdio:'ignore'});
    browser.on('error',()=>{});browser.unref();
  }
});
