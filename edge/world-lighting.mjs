const origin='https://backupstrats.com';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});

// The public courtyard uses the same procedure as a directly selected world.
// The deployment supplies its self-hosted database URL, never a player URL.
export async function publicLighting(request,env){
  if(request.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
  if(request.headers.get('Origin') && request.headers.get('Origin')!==origin ||
      request.headers.get('Sec-Fetch-Site')==='cross-site')return reply({error:'Wrong game origin.'},403);
  if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return reply({error:'Expected a lighting packet.'},415);
  if(Number(request.headers.get('Content-Length'))>16000)return reply({error:'Lighting batch is too large.'},413);
  const reader=request.body?.getReader();
  if(!reader)return reply({error:'Missing lighting packet.'},400);
  const chunks=[];let length=0;
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      length+=value.byteLength;
      if(length>16000){await reader.cancel();return reply({error:'Lighting batch is too large.'},413);}
      chunks.push(value);
    }
    const bytes=new Uint8Array(length);let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const packet=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    JSON.parse(packet);
    let upstream;
    if(env.LIGHTING_DATABASE_URL){
      const url=new URL(env.LIGHTING_DATABASE_URL);
      if(url.protocol!=='https:' || url.username || url.password || url.search || url.hash ||
          !/^\/v1\/database\/[\w-]+\/?$/.test(url.pathname))return reply({error:'Lighting host is unavailable.'},503);
      url.pathname=url.pathname.replace(/\/$/,'')+'/call/world_lighting';
      upstream=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify([packet]),redirect:'error',signal:request.signal});
    }else if(env.MAX_GAME){
      upstream=await env.MAX_GAME.fetch(new Request(origin+'/first-party/v1/api/world/lighting',{
        method:'POST',headers:{'Content-Type':'application/json'},body:packet,redirect:'manual',signal:request.signal}));
    }
    if(!upstream?.ok)return reply({error:'Lighting host is unavailable.'},503);
    const data=await upstream.json(),result=typeof data==='string'?JSON.parse(data):data;
    if(result?.status===400)return reply({error:result.error},400);
    if(!Array.isArray(result?.tiles)||!Array.isArray(result?.missing))return reply({error:'Lighting host is unavailable.'},503);
    return reply(result);
  }catch(error){
    return error instanceof SyntaxError?reply({error:'Invalid lighting packet or response.'},400):reply({error:'Lighting host is unavailable.'},503);
  }
}
