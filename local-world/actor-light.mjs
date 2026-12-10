import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('./lighting/bake.py',import.meta.url));
const bundled=fileURLToPath(new URL('./runtime/lighting-python/python.exe',import.meta.url));
const array=(value,size)=>Array.isArray(value) && value.length===size;
const vector=(value,size,max)=>array(value,size) && value.every(n=>Number.isFinite(n) && Math.abs(n)<=max);
const isColor=value=>vector(value,3,1) && value.every(n=>n>=0);
const validTriangle=t=>t && vector(t.vertices,9,1e9) && isColor(t.color) &&
  Number.isFinite(t.opacity) && t.opacity>=0 && t.opacity<=1 && Number.isFinite(t.thickness) && t.thickness>=0 && t.thickness<=1e7;
const validProbe=p=>vector(p,6,1e9) && Math.hypot(...p.slice(3))>1e-6;

export function createActorLight(game,python=process.env.MAX_WORLD_NATIVE_HOST==='1' && existsSync(bundled)?bundled:null){
  let child=null,currentRevision=null,active=null,busy=false,unavailableUntil=0,idleTimer;
  function close(){
    clearTimeout(idleTimer);
    const instance=child;child=null;currentRevision=null;
    if(active){active.reject(Error('GPU worker stopped'));active=null;}
    instance?.kill();
  }
  function dispatch(job){
    if(!child){
      const instance=child=spawn(python,['-B','-u',script],{windowsHide:true,stdio:['pipe','pipe','inherit']});
      const failed=()=>{
        if(child===instance){unavailableUntil=Date.now()+60000;close();}
      };
      instance.once('error',failed);instance.once('exit',failed);instance.stdin.on('error',failed);
      instance.stdout.setEncoding('utf8');
      instance.stdout.on('data',data=>{
        if(child!==instance || !active)return;
        active.line+=data;
        if(active.line.length>8192){failed();return;}
        if(active.line.includes('\n')){
          try{active.resolve(JSON.parse(active.line));}catch{failed();}
        }
      });
    }
    return new Promise((resolve,reject)=>{
      active={resolve,reject,line:''};
      child.stdin.write(JSON.stringify(job)+'\n');
    });
  }
  async function handle(req,res){
    const origin=req.headers.origin;
    res.setHeader('Cache-Control','no-store');
    if(req.headers.host!==new URL(game).host || (origin && origin!==game)){res.writeHead(403).end();return;}
    if(!python || Date.now()<unavailableUntil){res.writeHead(503).end();return;}
    if(req.method==='HEAD'){res.writeHead(204).end();return;}
    if(req.method!=='POST'){res.writeHead(405,{Allow:'HEAD, POST'}).end();return;}
    if(origin!==game){res.writeHead(403).end();return;}
    if(req.headers['content-type']?.split(';')[0]!=='application/json'){res.writeHead(415).end();return;}
    if(busy){res.writeHead(429,{'Retry-After':'1'}).end();return;}
    busy=true;clearTimeout(idleTimer);
    let timer;
    try{
      const chunks=[];let length=0;
      for await(const chunk of req){
        length+=chunk.length;
        if(length>384*1024){res.writeHead(413).end();return;}
        chunks.push(chunk);
      }
      const job=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!/^[0-9a-f]{16}$/i.test(job?.revision) || !Array.isArray(job.probes) || job.probes.length<1 ||
          job.probes.length>16 || !job.probes.every(validProbe) ||
          (job.triangles!==undefined && (!Array.isArray(job.triangles) || job.triangles.length>512 || !job.triangles.every(validTriangle)))){
        res.writeHead(400).end();return;
      }
      if(job.revision!==currentRevision && !job.triangles){res.writeHead(409).end();return;}
      timer=setTimeout(close,15000);
      const result=await dispatch({revision:job.revision,probes:job.probes,triangles:job.triangles});
      if(!array(result.rgb,job.probes.length) || !result.rgb.every(isColor) || typeof result.adapter!=='string' ||
          result.backend!=='vulkan-ray-query'){res.writeHead(422).end();return;}
      currentRevision=job.revision;
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));
    }catch(error){
      if(!res.headersSent)res.writeHead(error instanceof SyntaxError?400:503);
      res.end();
    }finally{
      clearTimeout(timer);active=null;busy=false;
      if(child)idleTimer=setTimeout(close,60000).unref();
    }
  }
  return {handle,close};
}
