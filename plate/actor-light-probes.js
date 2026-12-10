const cellSize=116,rayReach=144;
const snap=value=>Math.round(value*256)/256;
const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];

// The native tracer uses plate coordinates and linear pigment. Feed the nearest
// static source meshes. A distant impostor, moving sprite or screen never casts.
export function actorSceneTriangles(T,point,neighbors){
  const center=point.clone().set(...[point.x,point.y,point.z].map(n=>(Math.floor(n/cellSize)+.5)*cellSize));
  const radius=rayReach+Math.sqrt(3)*cellSize/2;
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3(),span=new T.Vector3();
  const triangle=new T.Triangle(a,b,c),faces=[];
  const near=neighbors(center,radius).map(item=>({item,range:item.box.distanceToPoint(center)}))
    .filter(({item,range})=>range<=radius && item.object.isMesh && !item.object.isSkinnedMesh && !item.object.isInstancedMesh)
    .sort((l,r)=>l.range-r.range).slice(0,64);
  for(const {item:{object,box}} of near){
    const {geometry,material}=object.bounceLightBake?.originals.get(object)??object.environmentLod??object;
    if(!material?.visible || !material.color || material.map || material.isShaderMaterial || material.opacity<=0)continue;
    box.getSize(span);
    const opacity=snap(material.opacity),thickness=snap(Math.max(0,Math.min(span.x,span.y,span.z)));
    const {position,color:paint}=geometry.attributes,index=geometry.index,start=geometry.drawRange.start;
    const count=Math.floor(Math.min(geometry.drawRange.count,(index?.count??position.count)-start)/3);
    const limit=Math.min(64,count);
    for(let j=0;j<limit;j++){
      const offset=start+3*Math.floor(j*count/limit);
      const ids=[0,1,2].map(k=>index?index.getX(offset+k):offset+k);
      for(const [k,v] of [a,b,c].entries())v.fromBufferAttribute(position,ids[k]).applyMatrix4(object.matrixWorld);
      const area=triangle.getArea();if(area<.001)continue;
      const distance=triangle.closestPointToPoint(center,hit).distanceToSquared(center);
      if(distance>radius*radius)continue;
      const color=material.color.toArray();
      if(paint && material.vertexColors)for(const [k,read] of ['getX','getY','getZ'].entries()){
        color[k]*=(paint[read](ids[0])+paint[read](ids[1])+paint[read](ids[2]))/3;
      }
      faces.push({score:area/(cellSize*cellSize/16+distance),face:{
        vertices:[...a.toArray(),...b.toArray(),...c.toArray()].map(snap),
        color:color.map(channel=>snap(Math.max(0,Math.min(1,channel)))),opacity,thickness
      }});
    }
  }
  return faces.sort((l,r)=>r.score-l.score).slice(0,512).map(entry=>entry.face);
}

// One native request in flight. A scene revision owns a bounded acceleration
// structure on the local host, while motion within the scene sends probes only.
export function createNativeActorLight(T,fetchLocal,trianglesNear){
  const endpoint='/local-api/actor-light';
  let active,scene,available=false,checking=false,headRetry=0,postRetry=0,lastPost=-Infinity;
  let recent=null,sentRevision,generation=0;
  const cache=new Map();
  const stats={backend:'cpu-rays',posts:0,completed:0,applied:0,triangles:0};
  function detect(now){
    if(checking || available || now<headRetry)return;
    checking=true;headRetry=now+30000;
    void fetchLocal(endpoint,{method:'HEAD'}).then(r=>{available=r.status===204;})
      .catch(()=>{}).finally(()=>{checking=false;});
  }
  function clear(){
    generation++;active?.abort();active=null;scene=recent=sentRevision=null;cache.clear();
    postRetry=0;lastPost=-Infinity;stats.backend='cpu-rays';
  }
  async function trace(point,cell,key,token,controller){
    if(token!==generation || controller.signal.aborted)return;
    if(scene?.cell!==cell){
      const triangles=trianglesNear(point);
      if(!triangles.length)return;
      const bytes=new TextEncoder().encode(JSON.stringify(triangles));
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      if(token!==generation)return;
      const revision=Array.from(digest.slice(0,8),n=>n.toString(16).padStart(2,'0')).join('');
      scene={cell,revision,triangles};
    }
    const {revision,triangles}=scene;
    const probes=axes.map(normal=>[point.x,point.y,point.z,...normal]);
    const post=full=>{
      stats.posts++;
      return fetchLocal(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({revision,probes,...(full?{triangles}:{})})});
    };
    const full=sentRevision!==revision;
    let response=await post(full);
    if(!full && response.status===409 && token===generation)response=await post(true);
    if(!response.ok)throw Error('Native light HTTP '+response.status);
    const value=await response.json();
    if(token!==generation)return;
    if(value.backend!=='vulkan-ray-query' || value.rgb?.length!==axes.length ||
      !value.rgb.every(row=>Array.isArray(row) && row.length===3 && row.every(n=>Number.isFinite(n) && n>=0 && n<=1)))
      throw Error('Invalid native irradiance');
    sentRevision=revision;stats.completed++;stats.triangles=triangles.length;stats.adapter=value.adapter;
    // Keep the direct key light. The measured six-hemisphere average modulates
    // the ambient contribution, including loss of energy under overhangs.
    const light=new T.Color(.35,.35,.35);
    for(const [r,g,b] of value.rgb){
      light.r+=.65*r/axes.length;light.g+=.65*g/axes.length;light.b+=.65*b/axes.length;
    }
    recent={cell,light};
    if(cache.size>=128)cache.delete(cache.keys().next().value);
    cache.set(key,light);
  }
  function sample(point,key,now){
    detect(now);
    if(!available)return null;
    const cell=[point.x,point.y,point.z].map(n=>Math.floor(n/cellSize)).join(',');
    if(!cache.has(key) && !active && now>=postRetry && now-lastPost>=250){
      const snapshot=point.clone(),token=generation,controller=new AbortController();
      active=controller;lastPost=now;
      const timeout=setTimeout(()=>controller.abort(),45000);
      const run=()=>{void trace(snapshot,cell,key,token,controller)
        .catch(()=>{if(token===generation)postRetry=lastPost+15000;})
        .finally(()=>{clearTimeout(timeout);if(active===controller)active=null;});};
      if(typeof globalThis.requestIdleCallback==='function')globalThis.requestIdleCallback(run,{timeout:150});
      else setTimeout(run,0);
    }
    const light=cache.get(key)??(recent?.cell===cell?recent.light:null);
    if(light){stats.applied++;stats.backend='vulkan-ray-query';}else stats.backend='cpu-rays';
    return light;
  }
  return {sample,clear,inspect:()=>({...stats})};
}
