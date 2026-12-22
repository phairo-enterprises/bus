import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';

// Keep a stable, loopback-only origin for the browser's Workshop storage.
const host='127.0.0.1',port=41736,origin='http://'+host+':'+port;
const studio=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,origin).pathname;
    const file=path==='/'||path==='/plate/'?path+'index.html':path;
    const page=file==='/index.html'||file==='/plate/index.html';
    const module=/^\/(plate|axiom-gauge)\/([a-z0-9-]+\/)*[a-z0-9-]+\.m?js$/.test(file);
    if(req.headers.host!==host+':'+port || req.method!=='GET' ||
      (!page&&!module&&file!=='/vendor/three-r128.min.js')){
      res.writeHead(404).end();return;
    }
    const body=await readFile(new URL('.'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':(page?'text/html':'text/javascript')+'; charset=utf-8',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
    res.end(body);
  }catch{res.writeHead(404).end();}
});
studio.on('error',error=>{
  console.error(error.message);
  process.exitCode=1;
});
studio.listen(port,host,()=>{
  const url=origin+'/plate/';
  console.log('MAX Studio   '+url+'   Ctrl+C to close');
  if(process.platform==='win32'&&!process.argv.includes('--serve'))
    execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true},error=>{
      if(error)console.error('Open '+url);
    });
});
