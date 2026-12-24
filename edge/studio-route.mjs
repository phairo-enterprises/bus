const path='/api/world/level-one/';
const cookie='__Host-max-studio';
const options='; Path=/; Secure; SameSite=Strict; Max-Age=28800';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const error=status=>Response.json({error:'MAX Studio admission unavailable.'},{status,headers});
const bytes=s=>new TextEncoder().encode(s);
async function mac(secret){
  return crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
async function sign(secret,message){
  const sig=await crypto.subtle.sign('HMAC',await mac(secret),bytes(message));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}
async function matches(secret,message,signature){
  try{return await crypto.subtle.verify('HMAC',await mac(secret),Uint8Array.from(atob(signature),c=>c.charCodeAt(0)),bytes(message));}
  catch{return false;}
}

export async function studioRoute(request,env,send=fetch){
  const op=new URL(request.url).pathname.slice(path.length);
  if(op==='visit' && request.method==='GET'){
    return new Response(`<!doctype html><title>MAX Studio</title><h1>MAX Studio</h1>
      <form method="post"><label>Private seat code <input type="password" name="code" autocomplete="off"></label>
      <button>Enter MAX</button><button name="exit" value="1">Leave Studio</button></form>`,
      {headers:{...headers,'Content-Type':'text/html; charset=utf-8',
        'Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'"}});
  }
  if(request.method!=='POST'||request.headers.get('origin')!=='https://backupstrats.com')return error(403);
  const secrets=[env.STUDIO_EDITOR,env.STUDIO_PLAYER,env.STUDIO_KEY];
  if(new Set(secrets).size!==3 || secrets.some(s=>!/^[a-f0-9]{64}$/.test(s)))return error(503);
  if(op==='visit'){
    if(request.headers.get('content-type')!=='application/x-www-form-urlencoded' ||
       !(Number(request.headers.get('content-length')??Infinity)<=512))return error(400);
    const form=new URLSearchParams(await request.text());
    const out=new Headers({...headers,Location:'/'});
    if(form.get('exit')==='1'){
      for(const name of [cookie,'__Host-max-level'])out.append('Set-Cookie',name+'=; Path=/; Secure; Max-Age=0');
    }else{
      const code=form.get('code');
      if(!/^[a-f0-9]{64}$/.test(code))return error(403);
      const proof=await sign(code,'visit');
      const role=await matches(env.STUDIO_EDITOR,'visit',proof)?'editor':
        await matches(env.STUDIO_PLAYER,'visit',proof)?'player':null;
      if(!role)return error(403);
      const message=role+'.'+(Date.now()+28800000);
      out.append('Set-Cookie',cookie+'='+message+'.'+await sign(code,message)+options+'; HttpOnly');
      out.append('Set-Cookie','__Host-max-level=1'+options);
    }
    return new Response(null,{status:303,headers:out});
  }
  const token=request.headers.get('cookie')?.split(/; */).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1);
  const [role,expiry,sig]=(token??'').split('.');
  if(!['editor','player'].includes(role)||!(Number(expiry)>Date.now())||
     !await matches(role==='editor'?env.STUDIO_EDITOR:env.STUDIO_PLAYER,role+'.'+expiry,sig))return error(403);
  if(op==='session')return Response.json({role},{headers});
  if(op!=='sync'||request.headers.get('content-type')!=='application/json')return error(400);
  try{
    const url=new URL(env.STUDIO_ORIGIN);
    if(url.protocol!=='https:'||url.origin!==env.STUDIO_ORIGIN)return error(503);
    const result=await send(new Request(url.origin+'/sync',{method:'POST',redirect:'error',
      headers:{'Content-Type':'application/json','X-Studio-Role':role,Authorization:'Bearer '+env.STUDIO_KEY},
      body:request.body,duplex:'half',signal:AbortSignal.timeout(5000)}));
    if(result.headers.get('content-type')!=='application/json')return error(503);
    return new Response(result.body,{status:result.status,headers:{...headers,'Content-Type':'application/json'}});
  }catch{return error(503);}
}
