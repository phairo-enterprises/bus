// The display camera projects the shared, source-visible world geometry.
globalThis.ObservationMap=(()=>{
  const modes=['cinematic','second','projection'];
  const layers=[
    {label:'Both views',normal:1,hologram:.74},
    {label:'Bright hologram',normal:.42,hologram:1},
    {label:'Bright regular view',normal:1,hologram:.32},
    {label:'Hologram only',normal:0,hologram:1},
    {label:'Regular view only',normal:1,hologram:0}
  ];
  let mode='second',automatic=true,visibility=0;
  const sizes=['off','small','medium','large'];
  const maxPanes=8,paneKey='max.plate.minimaps.v2';
  const validList=(values,allowed)=>Array.isArray(values) && values.length>0 &&
    values.length<=maxPanes && values.every(value=>allowed.includes(value));
  function readPaneSizes(){
    try{
      const saved=JSON.parse(globalThis.localStorage?.getItem(paneKey)??'null');
      if(validList(saved,sizes))return saved;
    }catch{}
    // The previous list described sources. Only its count carries over.
    // Leave both original preferences intact, including a deliberate Off.
    let initial='small',count=1;
    try{
      const saved=globalThis.localStorage?.getItem('max.minimap-display-size');
      if(sizes.includes(saved))initial=saved;
    }catch{}
    try{
      const saved=JSON.parse(globalThis.localStorage?.getItem('max.plate.minimaps.v1')??'null');
      if(validList(saved,[1,.55,1.75,'first','regular']))count=saved.length;
    }catch{}
    return Array(count).fill(initial);
  }
  const paneSizes=readPaneSizes();
  // The dock reserves space once. Individual panes keep their own sizes.
  const largestSize=()=>sizes[Math.max(...paneSizes.map(value=>sizes.indexOf(value)))];
  let size=largestSize();
  function storePanes(){
    size=largestSize();
    try{globalThis.localStorage?.setItem(paneKey,JSON.stringify(paneSizes));}catch{}
  }
  const validPane=index=>Number.isInteger(index) && index>=0 && index<paneSizes.length;
  function setPaneSize(index,value){
    if(!validPane(index) || !sizes.includes(value))return false;
    paneSizes[index]=value;storePanes();return true;
  }
  function setSize(value){return setPaneSize(0,value);}
  function addPane(){
    if(paneSizes.length>=maxPanes)return false;
    paneSizes.push(size==='off'?'small':size);select('second');storePanes();return true;
  }
  function removePane(index){
    if(!validPane(index) || paneSizes.length===1)return false;
    paneSizes.splice(index,1);storePanes();return true;
  }
  function select(value){
    if(!modes.includes(value))return;
    mode=value;automatic=false;
  }
  function moved(){
    if(!automatic)return false;
    automatic=false;mode='second';return true;
  }
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  const difference=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
  function cameraFor(snapshot,projection,angle=0,unit=29){
    let basis=snapshot.cameraBasis;
    if(!basis)return null;
    // Follow and first person share a close camera stop. Past the stop both
    // images use the same complete optical frame, including pitch and bank.
    if(!projection && basis.secondEye)basis={...basis,eye:basis.secondEye};
    if(!angle)return basis;
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const rotate=({x,y,z})=>({x:x*cos+z*sin,y,z:z*cos-x*sin});
    const pivot={x:snapshot.primary.x*unit,y:snapshot.primary.y*unit,z:snapshot.primary.z*unit};
    const offset=rotate(difference(basis.eye,pivot));
    return {...basis,eye:{x:pivot.x+offset.x,y:pivot.y+offset.y,z:pivot.z+offset.z},
      right:rotate(basis.right),up:rotate(basis.up),forward:rotate(basis.forward)};
  }
  function makeLens(b,w,h,unit){
    const {eye,right,up,forward,projection:p}=b;
    const fy=h*.5*p.y,fx=w*.5*p.x;
    const cx=w*.5*(1-p.offsetX),cy=h*.5*(1+p.offsetY);
    const inMetres={x:eye.x/unit,y:eye.y/unit,z:eye.z/unit};
    const near=.035;
    function camera(point){return components(point.x,point.y,point.z);}
    function worldPoint(p){return components(p.x/unit,p.y/unit,p.z/unit);}
    function components(px,py,pz){
      const dx=px-inMetres.x,dy=py-inMetres.y,dz=pz-inMetres.z;
      const x=dx*right.x+dy*right.y+dz*right.z,y=dx*up.x+dy*up.y+dz*up.z,z=dx*forward.x+dy*forward.y+dz*forward.z;
      const code=(z<near?1:0)|(cx*z+fx*x<0?2:0)|((w-cx)*z-fx*x<0?4:0)|
        (cy*z-fy*y<0?8:0)|((h-cy)*z+fy*y<0?16:0);
      return {x,y,z,code};
    }
    function screen(v){return v.screen??={x:cx+fx*v.x/v.z,y:cy-fy*v.y/v.z};}
    const planes=[p=>p.z-near,p=>cx*p.z+fx*p.x,p=>(w-cx)*p.z-fx*p.x,
      p=>cy*p.z-fy*p.y,p=>(h-cy)*p.z+fy*p.y];
    function clip(points,line){
      let anyOutside=0,commonOutside=31;
      for(const p of points){anyOutside|=p.code;commonOutside&=p.code;}
      if(!anyOutside || commonOutside)return commonOutside?[]:points;
      let poly=points;
      for(const distance of planes){
        let previous=poly[poly.length-1],a=distance(previous);
        const ds=poly.map(distance);
        if(ds.every(d=>d>=0))continue;
        if(ds.every(d=>d<0))return [];
        const next=[];
        for(let i=0;i<poly.length;i++){
          const current=poly[i],b=ds[i];
          if((a<0)!==(b<0) && (!line || i)){
            const t=a/(a-b);
            next.push({x:previous.x+(current.x-previous.x)*t,y:previous.y+(current.y-previous.y)*t,z:previous.z+(current.z-previous.z)*t});
          }
          if(b>=0)next.push(current);
          previous=current;a=b;
        }
        poly=next;
      }
      return poly;
    }
    function visible(center,radius){
      if(center.z+radius<near)return false;
      // An enlarged camera cone cheaply rejects an entire model before selecting LOD.
      const extent=Math.max(near,center.z+radius);
      return center.x+radius>=-cx*extent/fx && center.x-radius<=(w-cx)*extent/fx &&
        center.y+radius>=-(h-cy)*extent/fy && center.y-radius<=cy*extent/fy;
    }
    function bounds(c,r){
      const z0=Math.max(near,c.z-r),z1=Math.max(z0,c.z+r);
      const projectMin=(v,f,origin)=>origin+f*v/(v<0?z0:z1);
      const projectMax=(v,f,origin)=>origin+f*v/(v>0?z0:z1);
      return [projectMin(c.x-r,fx,cx),projectMin(-c.y-r,fy,cy),
        projectMax(c.x+r,fx,cx),projectMax(-c.y+r,fy,cy)];
    }
    return {camera,worldPoint,screen,clip,visible,bounds,fy};
  }
  // Only fully covered cells accumulate depth layers. Gaps, silhouettes,
  // lines and portrait transparency cannot hide geometry farther down a ray.
  // Shared blind-spot budget, in distinct transparent fills per pixel ray.
  // The coarse rejection below can only skip a fully covered footprint.
  // Partially covered faces use the same limit in projectionCuts.
  const layerLimit=8;
  const maxCoverageEvents=4096;
  // The transparent local survey admits all layers and never writes depth.
  const clearGlass={hidden:()=>false,cover:()=>{},occupied:false};
  function coverageBuffer(frame,width,height,opaque=false){
    const limit=opaque?1:layerLimit,cell=opaque?2:4,cols=Math.ceil(width/cell),rows=Math.ceil(height/cell);
    const size=cols*rows;
    // Keep only the latest panel's workspace. The count is the validity bit
    // for the other arrays, so one byte per cell resets the whole frame.
    // Publish a reusable sequence only after a complete coverage pass.
    const history=frame?.coverage;
    if(history)frame.coverage=null;
    let grid=frame?.grid;
    if(!grid || grid.counts.length!==size){
      grid={counts:new Uint8Array(size),source:new Int32Array(size),
        lastDepth:new Float64Array(size)};
      if(frame)frame.grid=grid;
      if(history)history.length=0;
    }else if(!history?.length)grid.counts.fill(0);
    const {counts,source,lastDepth}=grid;
    let saturated=0;
    function hidden(box,near){
      if(!saturated)return false;
      const left=Math.max(0,Math.floor((box[0]-1)/cell)),right=Math.min(cols-1,Math.floor((box[2]+1)/cell));
      const top=Math.max(0,Math.floor((box[1]-1)/cell)),bottom=Math.min(rows-1,Math.floor((box[3]+1)/cell));
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const i=y*cols+x;
        if(counts[i]<limit || lastDepth[i]>=near)return false;
      }
      return true;
    }
    function cover(points,box,far,order){
      // Prove coverage at all four corners, leaving an antialiasing margin.
      const left=Math.max(0,Math.ceil((box[0]+.5)/cell)),right=Math.min(cols,Math.floor((box[2]-.5)/cell));
      const top=Math.max(0,Math.ceil((box[1]+.5)/cell)),bottom=Math.min(rows,Math.floor((box[3]-.5)/cell));
      if(left>=right || top>=bottom)return;
      // Each edge is a half-plane. Intersect horizontal intervals once
      // per row instead of testing every corner of every covered cell.
      for(let y=top;y<bottom;y++){
        let lo=left,hi=right-1;
        for(let i=0,j=points.length-1;i<points.length;j=i++){
          const p=points[j],q=points[i],a=p.y-q.y,b=q.x-p.x;
          const k=b*(y*cell-p.y)-a*p.x+Math.min(a,0)*cell+Math.min(b,0)*cell-(Math.abs(a)+Math.abs(b))*.5;
          if(a>0)lo=Math.max(lo,Math.ceil(-k/(a*cell)));
          else if(a<0)hi=Math.min(hi,Math.floor(-k/(a*cell)));
          else if(k<0){hi=-1;break;}
        }
        for(let i=y*cols+lo,end=y*cols+hi;i<=end;i++){
          const n=counts[i];
          if(n && (n>=limit || source[i]===order))continue;
          source[i]=order;
          lastDepth[i]=n?Math.max(lastDepth[i],far):far;
          counts[i]=n+1;
          if(n+1===limit)saturated++;
        }
      }
    }
    // A held cinematic can repeat the same occlusion pass even while
    // portraits move. Match every query and every projected face in order.
    // Each triple is [box,near,hidden] or [cached face,order,saturation].
    if(!history)return {hidden,cover,get occupied(){return saturated>0;}};
    let next=0,replay=history.length>0,record=true;
    function append(ref,value,result){
      if(!record)return;
      if(!ref || next>=maxCoverageEvents*3){
        record=false;
        history.length=0;
        return;
      }
      history[next++]=ref;
      history[next++]=value;
      history[next++]=result;
    }
    // Restore the exact prefix before testing any changed blocker.
    function reconstruct(){
      replay=false;
      counts.fill(0);
      saturated=0;
      for(let i=0;i<next;i+=3){
        const item=history[i];
        if(item.points)cover(item.points,item.box,item.far,history[i+1]);
      }
    }
    function query(box,near){
      if(replay){
        const before=history[next];
        if(before && !before.points && history[next+1]===near &&
            (before===box || before[0]===box[0] && before[1]===box[1] && before[2]===box[2] && before[3]===box[3])){
          next+=3;
          return history[next-1];
        }
        reconstruct();
      }
      const result=hidden(box,near);
      append(box,near,result);
      return result;
    }
    function write(points,box,far,order,item){
      if(replay){
        if(item && history[next]===item && history[next+1]===order){
          next+=3;
          saturated=history[next-1];
          return;
        }
        reconstruct();
      }
      cover(points,box,far,order);
      append(item,order,saturated);
    }
    function finish(){
      if(replay && next!==history.length)reconstruct();
      if(record){
        history.length=next;
        frame.coverage=history;
      }
    }
    return {hidden:query,cover:write,finish,get occupied(){return saturated>0;}};
  }
  const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
  const empty=Object.freeze([]),terrainCache=new WeakMap();
  const previousFrames=new WeakMap(),copiedFrames=new WeakMap(),terrainSurveys=new WeakMap();
  function samePaint(a,b){
    return a && !a.where && !b.where && a.mark===b.mark && a.color===b.color &&
      a.line===b.line && a.edge===b.edge && a.opacity===b.opacity;
  }
  // A registered mesh can contain dozens of disconnected panels. The broad
  // box test cannot discard half a polygon or count different sheets inside
  // the same mesh. Apply the existing saturation limit to actual fill paths.
  function projectionCuts(queue,w,h,frame){
    let head=-1,layers=0;
    const faces=[],prior=frame?.sheets;
    let exact=!!prior;
    for(let i=0;i<queue.length;i++){
      const q=queue[i];
      if(!samePaint(queue[i-1],q))head=i;
      if(!q.sheet)continue;
      // Same winding in one native path paints the overlap only once.
      if(!faces.length || faces[faces.length-1].id!==head)layers++;
      const old=prior?.faces[faces.length];
      if(!old || old.points!==q.points || old.id!==head)exact=false;
      faces.push(exact?old:{id:head,points:q.points,end:0,l:0,r:0,z:0,dz:0});
    }
    if(layers<=layerLimit)return null;
    if(exact && faces.length===prior.faces.length)return prior.cuts;
    const cuts=new Map(),starts=[],active=[],row=[],hits=[],ids=[];
    if(frame?.surfaces)frame.sheets={faces,cuts};
    for(const f of faces){
      let top=h,bottom=0;
      for(const p of f.points){top=Math.min(p.y,top);bottom=Math.max(p.y,bottom);}
      const start=Math.max(0,Math.ceil(top-.5));
      f.end=Math.min(h,Math.ceil(bottom-.5));
      if(start<f.end)(starts[start]??=[]).push(f);
    }
    // Rank overlapping paints by their nearest face at the first sample.
    // Reciprocal camera depth is affine along a clipped triangle's row.
    // A winning face ahead of a loser at both ends wins throughout.
    const depth=new Float64Array(queue.length),last=new Float64Array(queue.length);
    const wins=new Uint8Array(queue.length);
    // Keep the nearest paints at the front. The nearest later paint
    // wins coincident depths, matching the stable native draw order.
    const behind=(a,b)=>depth[a]<depth[b] || (depth[a]===depth[b] && a<b);
    function furthest(){
      let k=0;
      for(let i=1;i<layerLimit;i++)if(behind(ids[i],ids[k]))k=i;
      return k;
    }
    function mask(x,end,y){
      ids.length=0;
      for(const f of hits){
        const i=f.id,d=f.z+(x-f.l)*f.dz;
        if(!depth[i])ids.push(i);
        if(d>depth[i]){
          depth[i]=d;
          last[i]=f.z+(end-1-f.l)*f.dz;
        }
      }
      let split=false;
      if(ids.length>layerLimit){
        let far=furthest();
        for(let i=layerLimit;i<ids.length;i++)if(behind(ids[far],ids[i])){
          const out=ids[far];ids[far]=ids[i];ids[i]=out;
          far=furthest();
        }
        if(end>x+1){
          let back=ids[0];
          for(let k=0;k<layerLimit;k++){
            const i=ids[k];wins[i]=1;
            if(last[i]<last[back] || last[i]===last[back] && i<back)back=i;
          }
          for(const f of hits){
            if(wins[f.id])continue;
            const d=f.z+(end-1-f.l)*f.dz;
            if(d>last[back] || d===last[back] && f.id>back){split=true;break;}
          }
        }
        if(!split)for(let k=layerLimit;k<ids.length;k++){
          const id=ids[k];
          let holes=cuts.get(id);
          if(!holes)cuts.set(id,holes=[]);
          const n=holes.length;
          if(n && holes[n-2]===y && holes[n-1]===x)holes[n-1]=end;
          else holes.push(x,y,end);
        }
      }
      for(const i of ids){depth[i]=0;wins[i]=0;}
      if(split){
        const mid=(x+end)>>1;
        mask(x,mid,y);mask(mid,end,y);
      }
    }
    // Sweep polygon edges, resolving depth only in oversubscribed spans.
    const edges=new Uint32Array(faces.length*2);
    for(let y=0;y<h;y++){
      if(starts[y])for(const f of starts[y])active.push(f);
      row.length=0;
      const Y=y+.5;
      let n=0;
      for(let j=active.length-1;j>=0;j--){
        const f=active[j];
        if(f.end<=y){active[j]=active[active.length-1];active.pop();continue;}
        if(active.length<=layerLimit)continue;
        const p=f.points;
        let l=Infinity,r=-Infinity,a,b;
        for(let i=0,k=p.length-1;i<p.length;k=i++){
          const u=p[k],v=p[i];
          if((u.y>Y)===(v.y>Y))continue;
          const t=(Y-u.y)/(v.y-u.y),x=u.x+t*(v.x-u.x);
          const d=u.iz+t*(v.iz-u.iz);
          if(x<l){l=x;a=d;}
          if(x>r){r=x;b=d;}
        }
        f.l=Math.max(0,Math.ceil(l-.5));f.r=Math.min(w,Math.ceil(r-.5));
        if(f.l>=f.r)continue;
        f.dz=(b-a)/(r-l);
        f.z=a+f.dz*(f.l+.5-l);
        edges[n++]=f.l*2;
        edges[n++]=f.r*2+1;
        row.push(f);
      }
      if(row.length<=layerLimit)continue;
      edges.subarray(0,n).sort();
      let count=0,start=0;
      for(let i=0;i<n;i++){
        const edge=edges[i],x=edge>>>1;
        if(count>layerLimit && x>start){
          hits.length=0;
          for(const f of row)if(f.l<=start && f.r>=x)hits.push(f);
          mask(start,x,y);
        }
        count+=(edge&1)?-1:1;
        start=x;
      }
    }
    return cuts;
  }
  function slab(p,unit){
    if(!p.drifting && terrainCache.has(p))return terrainCache.get(p);
    const corners=p.corners??[[p.minX,p.minZ],[p.maxX,p.minZ],[p.maxX,p.maxZ],[p.minX,p.maxZ]];
    const top=corners.map(([x,z],i)=>{
      const floor=p.nookTrack?p.nookTrack[i===0 || i===3?'from':'to'][1]:p.floor+
        (p.gradeX||0)*(x-p.minX)/(p.maxX-p.minX||1)+(p.gradeZ||0)*(z-p.minZ)/(p.maxZ-p.minZ||1);
      return {x:x/unit,y:-floor/unit,z:z/unit};
    });
    const points=[...top,...top.map(v=>({...v,y:v.y-(p.thickness||0)/unit}))];
    const center=points.reduce((s,v)=>({x:s.x+v.x/8,y:s.y+v.y/8,z:s.z+v.z/8}),{x:0,y:0,z:0});
    const radius=Math.max(...points.map(v=>Math.hypot(v.x-center.x,v.y-center.y,v.z-center.z)));
    const winding=(top[1].x-top[0].x)*(top[2].z-top[0].z)-(top[1].z-top[0].z)*(top[2].x-top[0].x);
    const sample={center,radius,points,side:Math.sign(winding)};
    if(!p.drifting)terrainCache.set(p,sample);
    return sample;
  }
  // One spatial index serves every lens. Streaming may append to a live
  // array or replace a plate without changing its length.
  function compactTerrain(terrain,preview,unit){
    let saved=terrainSurveys.get(terrain);
    function unchanged(plates,references){
      if(plates.length!==references.length)return false;
      for(let i=0;i<plates.length;i++)if(plates[i]!==references[i])return false;
      return true;
    }
    if(saved && saved.unit===unit && unchanged(terrain,saved.terrain) && preview.length===saved.preview.length &&
      preview.every((batch,i)=>unchanged(batch.plates,saved.preview[i])))return saved;
    const cells=new Map(),moving=[],ids=new Set();
    let hasTrack=false;
    function add(p){
      if(p.workshop)return;
      ids.add(p.id);hasTrack||=Boolean(p.nookTrack);
      if(p.drifting){moving.push(p);return;}
      const shape=slab(p,unit),c=shape.center;
      const x=Math.floor(c.x/64),z=Math.floor(c.z/64),key=x+','+z;
      let cell=cells.get(key);
      if(!cell){
        cell={center:{x:64*x+32,y:c.y,z:64*z+32},radius:0,records:[]};cells.set(key,cell);
      }
      cell.radius=Math.max(cell.radius,shape.radius+Math.hypot(c.x-cell.center.x,c.y-cell.center.y,c.z-cell.center.z));
      cell.records.push({p,shape});
    }
    for(const p of terrain)add(p);
    for(const batch of preview)for(const p of batch.plates)add(p);
    saved={terrain:terrain.slice(),preview:preview.map(batch=>batch.plates.slice()),unit,cells:[...cells.values()],moving,ids,hasTrack};
    terrainSurveys.set(terrain,saved);return saved;
  }
  const swatches=new Map();
  function swatch(value){
    if(swatches.has(value))return swatches.get(value);
    let rgb=typeof value==='number'?value:parseInt(String(value).replace('#',''),16);
    if(!Number.isFinite(rgb))rgb=0x62adb2;
    const r=Math.round(25+.57*((rgb>>16)&255)),g=Math.round(64+.69*((rgb>>8)&255)),b=Math.round(65+.67*(rgb&255));
    const color='rgb('+r+','+g+','+b+')';swatches.set(value,color);return color;
  }
  function meshLimit(pixels){return pixels>=160?384:pixels>=64?128:pixels>=20?48:24;}
  const retroSwatches=new WeakMap();
  function retroSwatch(value,palette){
    let cache=retroSwatches.get(palette);
    if(!cache){cache=new Map();retroSwatches.set(palette,cache);}
    if(cache.has(value))return cache.get(value);
    const rgb=typeof value==='number'?value:parseInt(String(value).replace('#',''),16);
    const r=(rgb>>16)&255,g=(rgb>>8)&255,b=rgb&255;
    const hi=Math.max(r,g,b),lo=Math.min(r,g,b),chroma=hi-lo;
    let ink;
    if(chroma<Math.max(18,hi*.17))ink=hi>175?palette.wire:hi>48?palette.neutral:palette.cave;
    else{
      const hue=hi===r?(g-b)/chroma:hi===g?2+(b-r)/chroma:4+(r-g)/chroma;
      const h=(hue+6)%6;
      ink=h<.26 || h>=5.5?palette.red:h<.76?palette.orange:h<1.5?palette.yellow:h<2.5?palette.green:
        h<3.5?palette.cyan:h<4.55?palette.blue:palette.purple;
    }
    const color='#'+ink.toString(16).padStart(6,'0');
    cache.set(value,color);return color;
  }
  // The main lens and the dock are independent. An inset Demo camera and
  // ordinary play both keep the full registered projection under the main
  // picture while the pin selector draws into the separate dock.
  const backdrops=new WeakMap();
  function blindSpots(scene,readSolids,time,{stand=false,normal=1,feeds=[]}={}){
    return {scene,readSolids,time,stand,normal,feeds,projection:true,cinematic:true,hidePortrait:true,
      terrain:scene.space?.plates,terrainPreview:scene.space?.terrainPreview};
  }
  function clearBackdrop(canvas){
    const layer=backdrops.get(canvas);
    if(!layer)return;
    backdrops.delete(canvas);
    layer.remove();
  }
  function drawBackdrop(canvas,surface,snapshot,projection,opacity,palette){
    let layer=backdrops.get(canvas);
    if(!layer){
      layer=canvas.ownerDocument.createElement('canvas');
      layer.className='demo-projection';
      layer.setAttribute('aria-hidden','true');
      canvas.before(layer);
      backdrops.set(canvas,layer);
    }
    const {clientWidth:width,clientHeight:height}=surface;
    const alpha=String(opacity);
    if(layer.style.opacity!==alpha)layer.style.opacity=alpha;
    return this.draw(layer,snapshot,{...projection,palette,viewport:{width,height}});
  }
  function draw(canvas,snapshot,{viewport,projection=false,cinematic=false,stand=false,scene,readSolids,terrain=empty,terrainPreview=empty,terrainColor,unitsPerMetre:unit=29,
      actorColor,plainTint=false,hidePortrait=false,normal=1,time,compact=false,scale=1,palette,selection,angle=0}={}){
    if(!snapshot?.primary || !snapshot.cameraBasis || !viewport?.width || !viewport.height){hide(canvas);return;}
    copiedFrames.delete(canvas);
    const {width,height}=viewport;
    let basis=cameraFor(snapshot,projection,angle,unit);
    // Preserve the eye and vertical field on the shallow pane. Recompute the
    // horizontal field for its aspect so a circular marker stays circular.
    if(compact && !selection?.localReach){
      const p=basis.projection,fx=p.y*height/width,fy=p.y;
      const a=snapshot.primary;
      const delta=difference({x:a.x*unit,y:a.y*unit,z:a.z*unit},basis.eye);
      const depth=dot(delta,basis.forward);
      // Magnify the entire pin layer about the player's unscaled position.
      // At the close stop, translate the layer only enough to fit the disk.
      function anchor(f,axis,offset){
        if(hidePortrait || depth<=.035*unit)return offset;
        const center=f*dot(delta,axis)/depth-offset;
        const edge=Math.max(0,1-16*f*scale/depth);
        const shift=center-Math.max(-edge,Math.min(edge,center));
        return offset+(center+offset)*(scale-1)+shift;
      }
      basis={...basis,projection:{...p,x:fx*scale,y:fy*scale,
        offsetX:anchor(fx,basis.right,p.offsetX*(p.y/p.x)*height/width),
        offsetY:anchor(fy,basis.up,p.offsetY)}};
    }
    if(compact && selection?.localReach){
      // One and a half times the old horizontal span, with an independent
      // light radius. Preserve the elevated eye, live axes and uniform scale.
      // Keep the local avatar centred even at the first-person stop.
      const reach=selection.localReach,at=snapshot.primary,forward=basis.forward;
      const pivot={x:at.x*unit,y:at.y*unit,z:at.z*unit};
      const offset=difference(pivot,basis.eye),distance=dot(offset,forward);
      const span=.75*reach,depth=Math.max(span,distance),back=depth-distance;
      const eye=back?{x:basis.eye.x-forward.x*back,y:basis.eye.y-forward.y*back,z:basis.eye.z-forward.z*back}:basis.eye;
      const x=2*scale*depth/span,y=x*width/height;
      basis={...basis,eye,projection:{x,y,offsetX:dot(offset,basis.right)*x/depth,offsetY:dot(offset,basis.up)*y/depth}};
    }
    let cap=compact?Math.min(320,Math.max(128,height*1.75)):stand?1120:640,record;
    if(Number.isFinite(time)){
      const a=snapshot.primary,p=basis.projection;
      const layout=[width,height,projection,cinematic,stand,scene,scene?.space?.terrainRevision,actorColor,plainTint,hidePortrait,terrain,terrainPreview,terrain?.length,terrainColor,compact,scale,palette,selection?.revision,angle,
        p.x,p.y,p.offsetX,p.offsetY,basis.right.x,basis.right.y,basis.right.z,basis.up.x,basis.up.y,basis.up.z];
      const pose=[basis.eye.x,basis.eye.y,basis.eye.z];
      // During a fixed shot the live sphere is already in the foreground.
      // Its pose changes the sight cut, never the underlay's projection.
      if(!cinematic || !hidePortrait || selection)pose.push(a.x,a.y,a.z,a.yaw,a.pitch,a.roll);
      const prev=previousFrames.get(canvas);
      // Sample movement at 10 Hz. A resized pane, source change or explicit
      // control change invalidates the previous raster immediately.
      if(compact && prev?.compact && !canvas.hidden && time>=prev.time && time-prev.time<100 &&
          prev.width===width && prev.height===height && prev.scale===scale && prev.terrain===terrain && prev.scene===scene &&
          prev.selection===selection?.revision && prev.angle===angle && prev.projection===projection)return {visionOpacity:normal,drawn:0};
      const sameLayout=prev && !canvas.hidden && layout.every((value,i)=>value===prev.layout[i]);
      const same=sameLayout && pose.every((value,i)=>value===prev.pose[i]);
      if(same && (selection || time-prev.time<100))return {visionOpacity:normal,drawn:0};
      // Reuse a costly panel during a small translation only while its optical
      // axes match. Turning either pane must update the landmark bearing.
      if(sameLayout && !projection && prev.cost>12 && time-prev.time<50 &&
        Math.hypot(basis.eye.x-prev.eye.x,basis.eye.y-prev.eye.y,basis.eye.z-prev.eye.z)<unit*.4 &&
        Math.hypot(a.x-prev.actor.x,a.y-prev.actor.y,a.z-prev.actor.z)<.4){
        return {visionOpacity:normal};
      }
      // Moving eyes keep a fresh, registered frame. When the preceding
      // survey used a frame's paint budget, reduce only its raster and
      // projected LOD. Restore the full survey as soon as the eye settles.
      // A held cinematic amortizes its full raster across the whole shot.
      // A cut from a cached shot starts fresh. A sustained pan still adapts.
      if(!stand && !compact && prev && !prev.compact && !same && !(cinematic && prev.surfaces) && !canvas.hidden && time-prev.time<250){
        const cost=prev.cost;
        cap=cost>12?Math.max(320,prev.cap-160):cost<4?Math.min(640,prev.cap+80):prev.cap;
      }
      record={layout,pose,time,cap,cost:0,eye:{...basis.eye},actor:{x:a.x,y:a.y,z:a.z},width,height,scale,terrain,scene,projection,compact,cinematic,selection:selection?.revision,angle};
      // A new or moving lens cannot reuse projected faces. Build the
      // cache only after the lens settles, at the retained raster size.
      if(cinematic && !selection && same){
        record.surfaces=cap===prev.cap && prev.surfaces || new WeakMap();
        if(!compact)record.coverage=record.surfaces===prev.surfaces ? prev.coverage : [];
        if(!compact && record.surfaces===prev.surfaces)record.sheets=prev.sheets;
      }
      if(!selection?.localReach)record.grid=prev?.grid;
      previousFrames.set(canvas,record);
    }
    const started=performance.now();
    const density=Math.min(1,cap/Math.max(width,height));
    const w=Math.max(1,Math.round(width*density)),h=Math.max(1,Math.round(height*density));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=!compact;
    canvas.hidden=false;
    ctx.clearRect(0,0,w,h);
    const lens=makeLens(basis,w,h,unit);
    const localGlass=compact && Boolean(selection?.localReach);
    if(canvas.dataset && canvas.dataset.localGlass!==String(localGlass))canvas.dataset.localGlass=String(localGlass);
    const queue=[],candidates=[],coverage=localGlass?clearGlass:coverageBuffer(record,w,h,compact);
    const portraitMasks=new Map();
    const ink=compact && palette?value=>retroSwatch(value,palette):swatch;
    let skippedModels=0,skippedFaces=0,sourceOrder=0,recording,glassOrder=false,faceNear;
    // Cache the screen-space faces for a stationary shot. Re-run coverage
    // against the current neighbours, so moving an occluder exposes the
    // correctly clipped faces immediately, including previously hidden ones.
    function projectedSurface(shape,paint,project){
      if(!record?.surfaces || !shape.points && !shape.matrix)return project(shape,paint);
      const matrix=shape.matrix;
      let saved=record.surfaces.get(shape);
      if(!saved || saved.paint!==paint || matrix && (!saved.matrix?.equals(matrix) ||
          saved.side!==shape.material.side || saved.colorVersion!==shape.colorVersion || saved.vertexPaint!==shape.vertexPaint)){
        recording=[];
        project(shape,paint);
        saved={paint,matrix:matrix?.clone(),side:shape.material?.side,colorVersion:shape.colorVersion,
          vertexPaint:shape.vertexPaint,faces:recording};
        record.surfaces.set(shape,saved);
        recording=null;
      }
      for(const item of saved.faces){
        if(coverage.hidden(item.box,item.near)){skippedFaces++;continue;}
        if(!item.line && !item.mark)coverage.cover(item.points,item.box,item.far,sourceOrder,item);
        item.sourceOrder=sourceOrder;
        queue.push(item);
      }
    }
    function primitive(points,color,line=false,edge=false,side=0,opacity=1,portrait,occludes=true,mark=false){
      const clipped=lens.clip(points,line);
      if(clipped.length<(line?2:3))return;
      const projected=clipped.map(lens.screen);
      // Local glass has no depth grid. The normal cut and area tests still apply.
      let box,z0=Infinity,z1=-Infinity;
      if(!localGlass){
        let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
        for(let i=0;i<projected.length;i++){
          const {x,y}=projected[i],z=clipped[i].z;
          x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
          z0=Math.min(z0,z);z1=Math.max(z1,z);
        }
        box=[x0,y0,x1,y1];
        if(!recording && coverage.hidden(box,z0)){skippedFaces++;return;}
      }
      if(!line){
        let area=0;
        for(let i=0,j=projected.length-1;i<projected.length;j=i++)area+=projected[j].x*projected[i].y-projected[i].x*projected[j].y;
        const minArea=selection||mark ? .01 : cap<640 ? 1.5 : .6;
        if(Math.abs(area)<minArea || side && side*area<=0)return;
        if(area<0)projected.reverse();
        if(!recording && occludes)coverage.cover(projected,box,z1,sourceOrder);
      }
      if(portrait){
        let layers=portraitMasks.get(portrait);
        if(!layers)portraitMasks.set(portrait,layers=new Map());
        let item=layers.get(opacity);
        if(!item){
          const at=lens.camera({x:portrait.x/unit,y:portrait.y/unit,z:portrait.z/unit});
          if(at.z<=.035)return;
          const scale=lens.fy/(at.z*unit);
          item={where:lens.screen(at),z:at.z,rx:portrait.hw*scale,ry:portrait.hh*scale,radius:16*scale,
            character:portrait.character,image:portrait.image,color,sourceOrder,opacity,clips:[]};
          layers.set(opacity,item);queue.push(item);
        }
        item.clips.push(projected);
      }else{
        const item={z:clipped.reduce((sum,p)=>sum+p.z,0)/clipped.length,points:projected,color,line,edge,sourceOrder,opacity,mark};
        // Even faint non-occluding pin fragments spend a visible layer.
        // Opaque number strokes, wire edges and portrait cutouts are separate.
        if(projection && !compact && !line && !mark && opacity>0){
          item.sheet=true;
          for(const vertex of clipped)vertex.screen.iz??=1/vertex.z;
        }
        if(glassOrder)item.near=faceNear;
        if(recording){item.box=box;item.near=z0;item.far=z1;recording.push(item);}
        else queue.push(item);
      }
    }
    if(selection){
      const visible=selection.geometry.map(fragment=>{
        const vertices=fragment.points.map(lens.worldPoint);
        return {fragment,vertices,near:Math.min(vertices[0].z,vertices[1].z,vertices[2]?.z??Infinity)};
      });
      const orders=new Map();
      // Clear glass has no front-to-back coverage writes. A source ranks by
      // the nearest original face, then its first such occurrence, even when
      // fully clipped. Portrait masks still collect clips in near order.
      if(localGlass && visible.every(face=>Number.isFinite(face.near))){
        glassOrder=true;
        const portraits=[];
        let count=0;
        for(let i=0;i<visible.length;i++){
          const face=visible[i],mesh=face.fragment.mesh;
          const rank=orders.get(mesh);
          if(!rank)orders.set(mesh,{near:face.near,index:i});
          else if(face.near<rank.near){rank.near=face.near;rank.index=i;}
          if(mesh?.portrait)portraits.push(face);
          else visible[count++]=face;
        }
        portraits.sort((a,b)=>a.near-b.near);
        for(const face of portraits)visible[count++]=face;
      }else visible.sort((a,b)=>a.near-b.near);
      for(const {fragment,vertices,near} of visible){
        const portrait=fragment.mesh?.portrait;
        if(portrait?.character && hidePortrait)continue;
        if(!orders.has(fragment.mesh))orders.set(fragment.mesh,orders.size);
        sourceOrder=orders.get(fragment.mesh);faceNear=near;
        const {material,opacityScale}=fragment;
        const occludes=!portrait && opacityScale===1 && material.opacity===1 && !material.transparent &&
          material.depthWrite!==false && !material.alphaMap && !material.alphaTest;
        primitive(vertices,fragment.color,vertices.length===2,false,0,opacityScale*material.opacity,portrait,!localGlass && occludes);
      }
    }
    function projectPlate(plate,color){
      const verts=plate.points.map(lens.camera);
      for(const ids of faces)primitive(ids.map(i=>verts[i]),color,false,true,plate.side);
    }
    function projectPart(part){
      const verts=part.vertices.map(lens.camera);
      const {indices,step}=part;
      const mark=stand && !!part.mesh?.userData?.startingEnds;
      const side=part.material.side===2?0:(part.material.side===1?1:-1)*(part.mirrored?-1:1);
      for(let i=0;i<indices.length;i+=step){
        const points=[verts[indices[i]],verts[indices[i+1]]];
        if(step===3)points.push(verts[indices[i+2]]);
        primitive(points,part.paint[i/step]??part.base,step===2,false,side,1,null,!mark,mark);
      }
    }
    const survey=!selection && (compact || cinematic)?compactTerrain(terrain??empty,terrainPreview??empty,unit):null;
    const physicalPlates=survey?.ids??new Set();
    function plate(p,s){
      if(!survey){
        if(p.workshop)return;
        physicalPlates.add(p.id);
      }
      s??=slab(p,unit);
      const center=lens.camera(s.center);
      if(!lens.visible(center,s.radius) || s.radius*lens.fy<(compact?1.2:.35)*(center.z-s.radius))return;
      const color=p.nookTrack?.ink??terrainColor?.(p)??p.color??0x527d85;
      candidates.push({plate:s,color,center,radius:s.radius,near:center.z-s.radius,order:candidates.length});
    }
    if(survey){
      for(const cell of survey.cells){
        if(!lens.visible(lens.camera(cell.center),cell.radius))continue;
        for(const {p,shape} of cell.records)plate(p,shape);
      }
      for(const p of survey.moving)plate(p);
    }else if(!selection){
      for(const p of terrain??[])plate(p);
      for(const batch of terrainPreview??[])for(const p of batch.plates)plate(p);
    }
    const filter=survey?{physicalPlates,hasTrack:survey.hasTrack}:undefined;
    const solids=selection?empty:readSolids?.(undefined,filter)??snapshot.solids??empty;
    for(const solid of solids){
      // Landmark labels belong to the live sightline. A distant canvas
      // sign sampled into the underlay collapses to a dark bar of pixels.
      if(cinematic && solid.model?.isSprite && solid.model.userData?.hitUv &&
          solid.model.material.map?.isCanvasTexture)continue;
      if(solid.model?.userData?.surveyWalkGlass || (solid.terrainSurface && physicalPlates.has(solid.plateId)))continue;
      // Track cells batch many disconnected rails. The authored track slabs
      // above carry the route; filling a cell's box makes a wall across empty air.
      if(survey?.hasTrack && solid.model?.userData?.nookTrackCell)continue;
      const center=lens.camera(solid),radius=Math.hypot(solid.w,solid.h,solid.d)*.5;
      if(!lens.visible(center,radius))continue;
      candidates.push({solid,center,radius,near:center.z-radius,order:candidates.length});
    }
    candidates.sort((a,b)=>a.near-b.near);
    for(const {solid,plate,color,center,radius,near,order} of candidates){
      sourceOrder=order;
      // A portrait may extend past its body's collision bounds.
      if(coverage.occupied && !solid?.round && !solid?.model?.isSprite && coverage.hidden(lens.bounds(center,radius),near)){
        skippedModels++;continue;
      }
      if(plate){
        projectedSurface(plate,color,projectPlate);
        continue;
      }
      const span=lens.fy*Math.max(solid.w,solid.h,solid.d)/Math.max(.035,near);
      const root=solid.model??solid.cabinetRoot;
      const geometry=root?.geometry;
      const sphere=compact && /^(Sphere|SphereBuffer)Geometry$/.test(geometry?.type) &&
        geometry.parameters.thetaLength===Math.PI && geometry.parameters.phiLength===Math.PI*2;
      if(root?.isSprite || solid.round || sphere){
        const m=root?.isSprite?root.matrixWorld.elements:null;
        const at=m?lens.camera({x:m[12]/unit,y:m[13]/unit,z:m[14]/unit}):center;
        if(at.z<=.035)continue;
        const where=lens.screen(at);
        const image=compact?null:m?root.material.map?.image:solid.portrait?.detail;
        const scale=compact?1:solid.portrait?.frameRatio??1;
        const rx=lens.fy*(m?Math.hypot(m[0],m[1],m[2])/unit:solid.w*scale)/(at.z*2);
        const ry=lens.fy*(m?Math.hypot(m[4],m[5],m[6])/unit:solid.h*scale)/(at.z*2);
        queue.push({z:at.z,where,rx,ry,image,color:solid.color??root?.material?.color?.getHex?.()??0xffffff,sourceOrder,opacity:solid.ghost ? .45 : (root?.material?.opacity??1)});
      }else if(root && snapshot.cabinetHologram && (!compact || root.isMesh && !root.children?.length &&
          (geometry?.index?.count??geometry?.attributes.position?.count)<=72)){
        if(span<(cap<640?1.25:.65))continue;
        // One indexed mesh holds the hundred numbered rims. Clustering
        // across the whole run drops the small marks inside each block.
        const marks=stand && root.userData?.startingEnds;
        const model=snapshot.cabinetHologram(root,unit,marks?Infinity:compact?24:meshLimit(span));
        for(const part of model.parts)projectedSurface(part,part.tint,projectPart);
      }else{
        if(compact && span<1.25)continue;
        const hw=solid.w/2,hh=solid.h/2,hd=solid.d/2;
        const verts=[hh,-hh].flatMap(dy=>[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(([dx,dz])=>
          lens.camera({x:solid.x+dx,y:solid.y+dy,z:solid.z+dz})));
        const tint=solid.color??root?.userData?.enamelAccent??root?.material?.color?.getHex?.()??0x555555;
        for(const ids of faces)primitive(ids.map(i=>verts[i]),tint,false,true,compact?1:0);
      }
    }
    coverage.finish?.();
    // Use the physical radius in both views; the compact map needs one disk.
    const actor=lens.camera(snapshot.primary);
    if(!selection && !hidePortrait && actor.z>.035){
      queue.push({z:actor.z,character:true,where:lens.screen(actor),radius:lens.fy*(16/unit)/actor.z,sourceOrder:candidates.length});
    }
    // Within one mesh, equal painted depths keep the original near order,
    // with exact ties resolved by the stable source sequence.
    if(glassOrder)queue.sort((a,b)=>b.z-a.z || a.sourceOrder.near-b.sourceOrder.near ||
      a.sourceOrder.index-b.sourceOrder.index || (a.near??0)-(b.near??0));
    else queue.sort((a,b)=>b.z-a.z || a.sourceOrder-b.sourceOrder);
    ctx.lineWidth=.7;ctx.lineJoin='round';
    const cuts=projection && !compact && ctx.rect && ctx.clip ? projectionCuts(queue,w,h,record) : null;
    let batch=null,clip=null;
    function flush(){
      if(!batch)return;
      const color=batch.mark?batch.color:ink(batch.color);
      if(!batch.line){ctx.fillStyle=color;ctx.globalAlpha=(batch.mark ? 1 : localGlass ? .26 : compact?1:.42)*batch.opacity;ctx.fill();}
      if(clip){ctx.restore();clip=null;}
      if(batch.line || batch.edge){ctx.strokeStyle=color;ctx.globalAlpha=.78*batch.opacity;ctx.stroke();}
      batch=null;
    }
    for(let index=0;index<queue.length;index++){
      const item=queue[index];
      if(item.clips){
        flush();ctx.save();ctx.beginPath();
        for(const polygon of item.clips){
          ctx.moveTo(polygon[0].x,polygon[0].y);
          for(let i=1;i<polygon.length;i++)ctx.lineTo(polygon[i].x,polygon[i].y);
          ctx.closePath();
        }
        ctx.clip();
      }
      if(item.character){
        flush();
        if(compact){
          const r=Math.max(1.25,item.radius);
          ctx.globalAlpha=.48*(item.opacity??1);ctx.fillStyle=ink(actorColor??0xffffff);
          ctx.beginPath();ctx.ellipse(item.where.x,item.where.y,r,r,0,0,Math.PI*2);ctx.fill();
        }else{
          ctx.globalAlpha=.8*(item.opacity??1);
          globalThis.drawGravyAvatar?.(ctx,item.where.x,item.where.y,item.radius,basis,snapshot.primary,actorColor,item.radius<16,plainTint);
        }
      }else if(item.where){
        flush();
        ctx.globalAlpha=.72*item.opacity;
        const {x,y}=item.where;
        if(item.image)ctx.drawImage(item.image,x-item.rx,y-item.ry,item.rx*2,item.ry*2);
        else{
          ctx.beginPath();ctx.ellipse(x,y,item.rx,item.ry,0,0,Math.PI*2);
          ctx.fillStyle=ink(item.color);ctx.fill();
        }
      }else{
        // Adjacent same-ink faces share a native path. Equal winding keeps
        // overlapping panels visible and preserves order across different inks.
        if(!samePaint(batch,item)){
          flush();batch=item;clip=cuts?.get(index);
          if(clip){
            ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);
            for(let i=0;i<clip.length;i+=3)ctx.rect(clip[i],clip[i+1],clip[i+2]-clip[i],1);
            ctx.clip('evenodd');
          }
          ctx.beginPath();
        }
        ctx.moveTo(item.points[0].x,item.points[0].y);
        for(let i=1;i<item.points.length;i++)ctx.lineTo(item.points[i].x,item.points[i].y);
        if(!item.line)ctx.closePath();
      }
      if(item.clips)ctx.restore();
    }
    flush();ctx.globalAlpha=1;
    if(record)record.cost=performance.now()-started;
    return {visionOpacity:normal,skippedModels,skippedFaces,drawn:queue.length};
  }
  function hide(canvas,discardSelection=false){
    if(!canvas)return;
    if(discardSelection || previousFrames.get(canvas)?.cinematic)previousFrames.delete(canvas);
    if(discardSelection)copiedFrames.delete(canvas);
    canvas.hidden=true;
  }
  function paintFeed(canvas,source,width,height){
    if(!source?.width || !source.height || !width || !height)return;
    previousFrames.delete(canvas);copiedFrames.delete(canvas);
    const ratio=Math.min(1,384/Math.max(width,height));
    const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    const ctx=canvas.getContext('2d'),scale=Math.min(w/source.width,h/source.height);
    const dw=source.width*scale,dh=source.height*scale;
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(source,(w-dw)/2,(h-dh)/2,dw,dh);
    canvas.hidden=false;
  }
  function copyFrame(canvas,source){
    const frame=previousFrames.get(source);
    if(!frame || frame===copiedFrames.get(canvas))return;
    if(canvas.width!==source.width)canvas.width=source.width;
    if(canvas.height!==source.height)canvas.height=source.height;
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(source,0,0);
    previousFrames.delete(canvas);copiedFrames.set(canvas,frame);
  }
  function allocations(panes,visit,canvas){
    if(backdrops.has(canvas))allocations([backdrops.get(canvas)],visit);
    for(const pane of panes){
      visit.image('minimap',pane);
      const frame=previousFrames.get(pane)??copiedFrames.get(pane);
      if(frame?.terrain)visit.survey(terrainSurveys.get(frame.terrain));
      if(frame?.grid)for(const data of Object.values(frame.grid))visit.buffer('minimap',data);
    }
  }
  return Object.freeze({layerLimit,blindSpots,clearBackdrop,drawBackdrop,draw,hide,paintFeed,copyFrame,allocations,cameraFor,makeLens,meshLimit,modes,layers,select,moved,maxPanes,addPane,removePane,
    get panes(){return paneSizes.map(()=>1);},get paneSizes(){return paneSizes.slice();},
    sizes,setSize,setPaneSize,get size(){return size;},
    cycle(){select(modes[(modes.indexOf(mode)+1)%modes.length]);},
    setVisibility(value){if(Number.isInteger(value) && layers[value])visibility=value;},
    cycleVisibility(){visibility=(visibility+1)%layers.length;},
    reset(){mode='second';automatic=true;},
    get mode(){return mode;},get automatic(){return automatic;},get visibility(){return visibility;},get layer(){return layers[visibility];}});
})();
