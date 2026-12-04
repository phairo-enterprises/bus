import {locusReading} from './locus-canvas.js';
import {NEWSROOM_TABLE as table} from './starting-district.js';
import {cityTowers,unitsPerMetre} from './community-geometry.js';
import {PLATE_HZ} from './plate-movement.js';

const ink={paper:'#091822',glass:'#10232f',grid:'#263946',low:'#40676e',high:'#73958c',
  type:'#f3f6e8',label:'#b0c3cb',route:'#ffd27c',city:'#79ffca',desk:'#ff9b82',damage:'#ff8a74',reader:'#e6b2ff'};
export const newsroomProjection=Object.freeze({width:220,height:110,centerHeight:77,zOffset:-9,tilt:-.52});

export function forecastDuration(ticks){
  const seconds=ticks/PLATE_HZ;
  for(const [unit,length] of [['day',86400],['hour',3600],['min',60],['s',1]]){
    if(seconds>=length || unit==='s'){
      const value=Number((seconds/length).toFixed(2));
      const plural=value!==1 && (unit==='hour' || unit==='day');
      return value+' '+unit+(plural?'s':'');
    }
  }
}

function write(ctx,message,x,y,size,color,maxWidth){
  ctx.font=size+'px sans-serif';ctx.textBaseline='middle';ctx.fillStyle=color;
  locusReading.fill(ctx,message,x,y,maxWidth);
}

function around(points){
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(const {x,z,bounds,halfWidth=0,halfDepth=0} of points){
    minX=Math.min(minX,x+(bounds?.minX??-halfWidth));minZ=Math.min(minZ,z+(bounds?.minZ??-halfDepth));
    maxX=Math.max(maxX,x+(bounds?.maxX??halfWidth));maxZ=Math.max(maxZ,z+(bounds?.maxZ??halfDepth));
  }
  return points.length?{minX,maxX,minZ,maxZ}:{minX:-1,maxX:1,minZ:-1,maxZ:1};
}

function viewport(rect,bounds){
  const [left,top,width,height]=rect;
  const scale=Math.min(width/Math.max(1,bounds.maxX-bounds.minX),height/Math.max(1,bounds.maxZ-bounds.minZ))*.90;
  const x0=left+width/2-(bounds.minX+bounds.maxX)*scale/2;
  const z0=top+height/2-(bounds.minZ+bounds.maxZ)*scale/2;
  return {left,top,width,height,scale,x:v=>x0+v*scale,z:v=>z0+v*scale,
    worldX:px=>(px-x0)/scale,worldZ:py=>(py-z0)/scale};
}

function cityBounds(place){
  // The world overview always keeps its extent. The detail window includes
  // the actual endpoint even when a selected forecast crosses several cities.
  const p=place.projected??place;
  const measured=extent(place.cityTectonics);
  const frame=around([{...place,...measured},{...p,...measured,...extent(place.projectedTectonics)}]);
  const radius=place.radius??11*unitsPerMetre;
  return {minX:frame.minX-radius,maxX:frame.maxX+radius,minZ:frame.minZ-radius,maxZ:frame.maxZ+radius};
}

function extent(body){
  if(body?.bounds)return {bounds:body.bounds};
  if(body?.footprint && !Array.isArray(body.footprint))return {bounds:body.footprint};
  if(body?.halfWidth>0 && body.halfDepth>0)return {halfWidth:body.halfWidth,halfDepth:body.halfDepth};
  return {};
}

function clip(ctx,view,paint){
  ctx.save();ctx.beginPath();ctx.rect(view.left,view.top,view.width,view.height);ctx.clip();paint();ctx.restore();
}

function backdrop(ctx,v){
  ctx.fillStyle=ink.glass;ctx.fillRect(v.left,v.top,v.width,v.height);
  ctx.fillStyle=ink.grid;
  const step=scaleMetres(v)*unitsPerMetre;
  for(let x=Math.ceil(v.worldX(v.left)/step)*step;v.x(x)<v.left+v.width;x+=step)
    ctx.fillRect(v.x(x),v.top,1,v.height);
  for(let z=Math.ceil(v.worldZ(v.top)/step)*step;v.z(z)<v.top+v.height;z+=step)
    ctx.fillRect(v.left,v.z(z),v.width,1);
}

function terrainLayer(ctx,v,terrain,raised){
  clip(ctx,v,()=>{
    for(const p of terrain){
      // An elevated plate is projected on the second physical glass layer.
      if((p.floor<table.y-unitsPerMetre)!==raised)continue;
      const x=v.x(p.minX),z=v.z(p.minZ),right=v.x(p.maxX),bottom=v.z(p.maxZ);
      if(right<v.left||x>v.left+v.width||bottom<v.top||z>v.top+v.height)continue;
      ctx.fillStyle=raised?ink.high:p.floor>table.y+unitsPerMetre?'#314d60':ink.low;
      if(p.corners?.length){
        ctx.beginPath();ctx.moveTo(v.x(p.corners[0][0]),v.z(p.corners[0][1]));
        for(let i=1;i<p.corners.length;i++)ctx.lineTo(v.x(p.corners[i][0]),v.z(p.corners[i][1]));
        ctx.closePath();ctx.fill();
        // Boardwalks can span kilometres while staying narrower than one
        // overview texel. Stroke their real perimeter at cartographic width.
        ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=1.3;ctx.stroke();
      }else ctx.fillRect(x,z,Math.max(.8,right-x),Math.max(.8,bottom-z));
    }
  });
}

function dot(ctx,x,y,r,color,hollow=false){
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
  if(hollow){ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();}
  else{ctx.fillStyle=color;ctx.fill();}
}

const isPlatePin=p=>p.type==='city' || p.type==='community' || Boolean(p.exampleId);

function routeLine(ctx,x,z,tx,tz,width,color){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(tx,tz);ctx.stroke();
}

function calloutRect(view,at,label,side){
  const x=view.x(at.x),y=view.z(at.z);
  const width=Math.min(150,label.length*12+8);
  const left=Math.max(view.left+3,Math.min(view.left+view.width-width-3,x+(side>0?16:-16-width)));
  const row=Math.max(view.top+11,Math.min(view.top+view.height-11,y-side*15));
  return {left,top:row-9,width,height:18};
}

function callout(ctx,view,at,label,side,color){
  const x=view.x(at.x),y=view.z(at.z);
  const {left,top,width,height}=calloutRect(view,at,label,side),row=top+height/2;
  routeLine(ctx,x,y,side>0?left:left+width,row,1.5,color);
  ctx.fillStyle=ink.paper;ctx.fillRect(left,top,width,height);
  write(ctx,label,left+4,row,18,color,width-8);
}

function spiralAnchor(terrain){
  let outer=null;
  for(const p of terrain)if(p.region==='spiral-boards' && (!outer || p.minX<outer.minX))outer=p;
  return outer?{x:(outer.minX+outer.maxX)/2,z:(outer.minZ+outer.maxZ)/2}:null;
}

function pin(ctx,place,x,y){
  if(place.id===table.id){
    ctx.fillStyle=ink.desk;ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x+5,y+4);
    ctx.lineTo(x-5,y+4);ctx.closePath();ctx.fill();
  }else if(isPlatePin(place)){
    dot(ctx,x,y,4,ink.city);
  }else{
    ctx.fillStyle=ink.type;ctx.fillRect(x-2,y-2,4,4);
  }
}

function plateOutline(ctx,v,at,body,color){
  if(!body)return;
  let rects=body.footprint;
  if(!Array.isArray(rects)){
    const {bounds,halfWidth,halfDepth}=extent(body);
    if(!bounds && !halfWidth)return;
    rects=[bounds??{minX:-halfWidth,maxX:halfWidth,minZ:-halfDepth,maxZ:halfDepth}];
  }
  let visible=false;
  ctx.beginPath();
  for(const rect of rects){
    const width=(rect.maxX-rect.minX)*v.scale,height=(rect.maxZ-rect.minZ)*v.scale;
    if(width<1 && height<1)continue;
    ctx.rect(v.x(at.x+rect.minX),v.z(at.z+rect.minZ),Math.max(1,width),Math.max(1,height));
    visible=true;
  }
  if(!visible)return;
  ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();
}

function damagePin(ctx,x,z){
  ctx.beginPath();ctx.moveTo(x-4,z-4);ctx.lineTo(x+4,z+4);
  ctx.moveTo(x-4,z+4);ctx.lineTo(x+4,z-4);ctx.lineWidth=2;ctx.strokeStyle=ink.damage;ctx.stroke();
}

function readerPin(ctx,x,z){
  ctx.beginPath();ctx.moveTo(x,z-4);ctx.lineTo(x+3.5,z);ctx.lineTo(x,z+4);ctx.lineTo(x-3.5,z);
  ctx.closePath();ctx.fillStyle=ink.reader;ctx.fill();
}

function markers(ctx,v,places,selectedId,readers){
  clip(ctx,v,()=>{
    for(const p of places)plateOutline(ctx,v,p,p.cityTectonics,p.cityTectonics?.damage>0?ink.damage:ink.city);
    for(const p of places){
      const at=p.projected??p;
      if(at.x===p.x && at.z===p.z)continue;
      const x=v.x(at.x),z=v.z(at.z),selected=p.id===selectedId;
      if(selected)plateOutline(ctx,v,at,p.cityTectonics,ink.route);
      routeLine(ctx,v.x(p.x),v.z(p.z),x,z,selected?3:2,ink.route);
      dot(ctx,x,z,selected?6:4,ink.route,true);
    }
    for(const p of places)if(!isPlatePin(p))pin(ctx,p,v.x(p.x),v.z(p.z));
    for(const p of places)if(isPlatePin(p))pin(ctx,p,v.x(p.x),v.z(p.z));
    const selected=places.find(p=>p.id===selectedId);
    if(selected){
      const x=v.x(selected.x),z=v.z(selected.z);
      pin(ctx,selected,x,z);dot(ctx,x,z,8,ink.type,true);
    }
    for(const p of places){
      if(p.cityTectonics?.damage>0)damagePin(ctx,v.x(p.x),v.z(p.z));
      if(p.projectedTectonics?.damage>p.cityTectonics?.damage){
        const at=p.projected??p;damagePin(ctx,v.x(at.x),v.z(at.z));
      }
    }
    for(const reader of readers){
      const pos=reader.position;
      if(Number.isFinite(pos?.x)&&Number.isFinite(pos.z))readerPin(ctx,v.x(pos.x),v.z(pos.z));
    }
  });
}

// The model is built once in city metres. X/Z lie on the sloping map and
// tower height rises vertically in the room. The same seven footprints and
// tapered roofs are used by the full-size city renderer.
function buildCityRelief(T,own){
  const positions=[],colors=[];
  const {tilt}=newsroomProjection;
  function corner(x,z,height){
    return [x,-z+height*Math.cos(tilt),-height*Math.sin(tilt)];
  }
  function face(a,b,c,color){
    positions.push(...a,...b,...c);
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
  }
  const roofInk=new T.Color(0xa5ffdf);
  for(const t of cityTowers){
    const base=[],roof=[];
    for(let i=0;i<t.sides;i++){
      const a=t.rotation+2*Math.PI*i/t.sides;
      base.push(corner(t.x+t.r*Math.cos(a),t.z+t.r*Math.sin(a),0));
      roof.push(corner(t.x+t.taper*t.r*Math.cos(a+.15),t.z+t.taper*t.r*Math.sin(a+.15),t.h));
    }
    for(let i=0;i<t.sides;i++){
      const j=(i+1)%t.sides;
      const shade=.52+.4*Math.cos(t.rotation+2*Math.PI*(i+.5)/t.sides);
      const wall=new T.Color().setRGB(.1+.17*shade,.27+.38*shade,.29+.22*shade);
      face(base[i],roof[i],roof[j],wall);
      face(base[i],roof[j],base[j],wall);
    }
    for(let i=1;i<t.sides-1;i++)face(roof[0],roof[i+1],roof[i],roofInk);
  }
  const geometry=own(new T.BufferGeometry());
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.Mesh(geometry,own(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide})));
  mesh.userData.translatedActivity=true;mesh.userData.newsroomDetail=true;mesh.userData.newsroomRelief=true;
  mesh.visible=false;
  return mesh;
}

function paintOverview(ctx,places,terrain){
  ctx.fillStyle=ink.paper;ctx.fillRect(0,0,384,192);
  const plates=places.filter(isPlatePin);
  const bounds=around([table,...plates.flatMap(p=>[p,p.target??p].map(at=>({...at,...extent(p.cityTectonics)})))]);
  const margin=5*unitsPerMetre;
  const view=viewport([6,41,372,112],{minX:bounds.minX-margin,maxX:bounds.maxX+margin,
    minZ:bounds.minZ-margin,maxZ:bounds.maxZ+margin});
  backdrop(ctx,view);
  terrainLayer(ctx,view,terrain,false);terrainLayer(ctx,view,terrain,true);
  clip(ctx,view,()=>{
    for(const p of plates)if(p.target){
      const tx=view.x(p.target.x),tz=view.z(p.target.z);
      routeLine(ctx,view.x(p.x),view.z(p.z),tx,tz,3,ink.route);
      dot(ctx,tx,tz,4,ink.route,true);
    }
    for(const p of places)if(p.id!==table.id)pin(ctx,p,view.x(p.x),view.z(p.z));
    pin(ctx,table,view.x(table.x),view.z(table.z));
    const lead=plates.find(p=>p.target)??plates[0];
    if(lead)callout(ctx,view,lead,lead.name,-1,ink.city);
    callout(ctx,view,table,'Newsroom',1,ink.desk);
  });
  write(ctx,'Plate map',10,20,38,ink.type,327);
  write(ctx,'N',350,20,26,ink.label);
  write(ctx,'Expand map',10,172,38,ink.city,340);
}

const detailedWidth=768,detailedHeight=384;
function chartLayout(data,selectedId,point){
  const focus=point??data.places.find(p=>p.id===selectedId)??data.places.find(isPlatePin)??data.places[0];
  const world=viewport([10,54,focus?444:748,276],data.bounds);
  return {focus,world,local:focus?viewport([466,54,292,276],cityBounds(focus)):null};
}

function contains(view,x,y){
  return x>=view.left && x<=view.left+view.width && y>=view.top && y<=view.top+view.height;
}

function surfaceAt(data,selectedId,u,v,point){
  if(!data || !Number.isFinite(u) || !Number.isFinite(v))return null;
  const {world,local}=chartLayout(data,selectedId,point);
  const x=u*detailedWidth,y=v*detailedHeight;
  const view=local && contains(local,x,y)?local:world;
  return contains(view,x,y)?{view,x,y,world:view===world}:null;
}

// Both chart panes share their paint and pick transforms.
export function newsroomPlaceAt(data,selectedId,u,v,point=null){
  const surface=surfaceAt(data,selectedId,u,v,point);
  if(!surface)return null;
  const {view,x,y}=surface,hits=[];
  if(surface.world && data.places.some(p=>p.id===table.id) && contains(calloutRect(view,table,'Newsroom',1),x,y))
    return table.id;
  for(const p of data.places){
    let distance=Infinity;
    for(const loc of [p,p.projected??p]){
      const px=view.x(loc.x),py=view.z(loc.z);
      if(contains(view,px,py))distance=Math.min(distance,Math.hypot(px-x,py-y));
    }
    if(distance<=12)hits.push({p,distance});
  }
  if(!hits.length)return null;
  hits.sort((a,b)=>a.distance-b.distance);
  // Cycle marks whose ink overlaps. With no prior selection, overlapping
  // city entrances take priority over smaller landmark pins.
  const cluster=hits.filter(h=>h.distance<=hits[0].distance+4);
  cluster.sort((a,b)=>Number(isPlatePin(b.p))-Number(isPlatePin(a.p)) || a.distance-b.distance);
  const i=cluster.findIndex(h=>h.p.id===selectedId);
  return cluster[(i+1)%cluster.length].p.id;
}

export function newsroomPointAt(data,selectedId,u,v,point=null){
  const surface=surfaceAt(data,selectedId,u,v,point);
  if(!surface)return null;
  const {x,y,view}=surface,b=data.bounds;
  const spiral=surface.world && spiralAnchor(data.terrain);
  const atLabel=spiral && contains(calloutRect(view,spiral,'Spiral boards',-1),x,y);
  const wx=atLabel?spiral.x:view.worldX(x),wz=atLabel?spiral.z:view.worldZ(y);
  if(wx<b.minX || wx>b.maxX || wz<b.minZ || wz>b.maxZ)return null;
  // First resolve the neighbourhood of the world pixel. Picks inside the
  // detail pane step inward until they reach normal city-inspection scale.
  return {x:Math.round(wx),z:Math.round(wz),radius:Math.max(11*unitsPerMetre,12/view.scale)};
}

function scaleMetres(view){
  const max=view.width/view.scale/unitsPerMetre/4;
  const magnitude=10**Math.floor(Math.log10(max));
  return [5,2,1].find(n=>n*magnitude<=max)*magnitude;
}

function legend(ctx,v){
  const span=scaleMetres(v),px=span*unitsPerMetre*v.scale;
  const x=v.left+4,y=v.top+v.height+17;
  ctx.fillStyle=ink.label;ctx.fillRect(x,y,px,2);ctx.fillRect(x,y-4,1,6);ctx.fillRect(x+px,y-4,1,6);
  write(ctx,span>=1000?span/1000+' km':span+' m',x+px+7,y-2,18,ink.label,v.width-px-18);
}

function locateDetail(ctx,world,local,focus){
  const x=world.x(local.worldX(local.left)),z=world.z(local.worldZ(local.top));
  const w=local.width/local.scale*world.scale,h=local.height/local.scale*world.scale;
  const cx=world.x(focus.x),cz=world.z(focus.z);
  clip(ctx,world,()=>{
    ctx.fillStyle=ink.route;
    if(w<8 || h<8){
      for(const side of [-1,1]){
        ctx.fillRect(cx+(side<0?-13:8),cz,5,1.5);
        ctx.fillRect(cx,cz+(side<0?-13:8),1.5,5);
      }
    }else{
      ctx.fillRect(x,z,w,1.5);ctx.fillRect(x,z+h,w,1.5);
      ctx.fillRect(x,z,1.5,h);ctx.fillRect(x+w,z,1.5,h);
    }
  });
}

// Shared geometry supplies world picking, depth, clipping and fallback hit
// testing. The detailed chart and its scale model share the same forecast.
export function buildNewsroomTable(T,stage,own,doc,map){
  const places=map.worldLayout?.places??[];
  const root=new T.Group();
  root.position.set(table.x,-table.y,table.z);root.userData.landmarkId=table.id;
  stage.add(root);
  const box=own(new T.BoxGeometry(1,1,1));
  function casePart(x,y,z,w,h,d,color){
    const mesh=new T.Mesh(box,own(new T.MeshBasicMaterial({color})));
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);root.add(mesh);
  }
  casePart(0,5,0,table.halfWidth*1.4,10,table.halfDepth*1.15,0x1c3342);
  casePart(0,10,0,table.halfWidth*2,4,table.halfDepth*2,0x274956);
  casePart(0,10,table.halfDepth+.2,table.halfWidth*1.8,1.3,.7,0x88dfd1);
  const emitters=[-1,1].map(side=>{
    const x=side*table.halfWidth*.76;
    casePart(x,13,0,13,3,13,0x426479);
    casePart(x,15,0,8,1.5,8,0x9effdf);
    return x;
  });
  function screen(w,h,y,z,tilt,width,height,overlay=false,segments=2){
    const canvas=doc.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const mapTexture=own(new T.CanvasTexture(canvas));
    mapTexture.minFilter=T.LinearFilter;mapTexture.magFilter=T.LinearFilter;mapTexture.generateMipmaps=false;
    const material=own(new T.MeshBasicMaterial({map:mapTexture,toneMapped:false,
      transparent:overlay,depthWrite:!overlay,side:T.DoubleSide}));
    const mesh=new T.Mesh(own(new T.PlaneGeometry(w,h,segments,segments)),material);
    mesh.rotation.x=tilt;mesh.position.set(0,y,z);
    mesh.userData.newsroomChart=true;mesh.userData.landmarkId=table.id;root.add(mesh);
    return {mesh,canvas,ctx:canvas.getContext('2d'),texture:mapTexture};
  }
  const overview=screen(116,58,53,-8,-.52,384,192);
  const glass=new T.Group();
  glass.userData.landmarkId=table.id;
  glass.userData.translatedActivity=true;
  glass.position.set(table.x,newsroomProjection.centerHeight-table.y,table.z+newsroomProjection.zOffset);
  stage.add(glass);
  const layers=[0,2.2].map((lift,i)=>{
    const {width,height,tilt}=newsroomProjection;
    // Canvas projects each triangle affinely. Subdivide the opened map so a
    // fingertip and the perspective-correct ray address the same map pixel.
    const layer=screen(width,height,lift,lift*.7,tilt,1,1,i!==0,8);
    glass.add(layer.mesh);
    layer.mesh.userData.newsroomDetail=true;
    layer.mesh.userData.translatedActivity=true;
    layer.mesh.visible=false;
    return layer;
  });
  layers[0].mesh.userData.newsroomChartBase=true;
  const model=buildCityRelief(T,own);
  const plot=new T.Group();plot.rotation.x=newsroomProjection.tilt;plot.add(model);glass.add(plot);
  const beamShape=own(new T.BufferGeometry());
  beamShape.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,1,1],3));
  const light=own(new T.LineBasicMaterial({color:0x82d8c7,transparent:true,opacity:.5,depthWrite:false}));
  const beams=emitters.map(x=>{
    const beam=new T.LineSegments(beamShape,light);
    beam.position.set(table.x+x,-table.y+16,table.z);
    beam.userData.translatedActivity=true;beam.userData.newsroomRelief=true;beam.visible=false;stage.add(beam);
    return beam;
  });
  const ground=doc.createElement('canvas'),groundCtx=ground.getContext('2d');
  paintOverview(overview.ctx,places,map.space?.plates??[]);overview.texture.needsUpdate=true;
  let lastForecast=null,lastDetail=false,lastSelected=null,lastPoint=null,lastTerrain=null,lastMapKey='';
  return function update(options){
    const data=options.newsroom,expanded=Boolean(data&&options.newsroomExpanded);
    const selected=options.newsroomSelected??null,point=options.newsroomPoint??null;
    if(expanded){
      const scale=options.newsroomScale??1,p=newsroomProjection;
      glass.scale.setScalar(scale);
      beams.forEach((beam,i)=>{
        const edgeY=-p.height*scale/2;
        beam.scale.set((i===0?-.46:.46)*p.width*scale-emitters[i],
          p.centerHeight+edgeY*Math.cos(p.tilt)-16,p.zOffset+edgeY*Math.sin(p.tilt));
      });
    }
    if(lastDetail===expanded && lastSelected===selected && lastPoint===point && lastForecast===data)return;
    lastForecast=data;lastDetail=expanded;lastSelected=selected;lastPoint=point;
    overview.mesh.visible=!expanded;
    for(const layer of layers)layer.mesh.visible=expanded;
    for(const beam of beams)beam.visible=expanded;
    model.visible=false;
    if(!expanded){
      if(data){paintOverview(overview.ctx,data.places,data.terrain);overview.texture.needsUpdate=true;}
      return;
    }
    for(const {canvas} of layers)if(canvas.width!==detailedWidth){
      canvas.width=detailedWidth;canvas.height=detailedHeight;
    }
    const {focus,world,local}=chartLayout(data,selected,point);
    const views=local?[world,local]:[world];
    const mapKey=views.map(v=>[v.left,v.width,v.scale,v.x(0),v.z(0)].join(',')).join('/');
    const [base,high]=layers;
    if(lastTerrain!==data.terrain || lastMapKey!==mapKey){
      lastTerrain=data.terrain;lastMapKey=mapKey;
      ground.width=detailedWidth;ground.height=detailedHeight;
      groundCtx.fillStyle=ink.paper;groundCtx.fillRect(0,0,detailedWidth,detailedHeight);
      high.ctx.clearRect(0,0,detailedWidth,detailedHeight);
      for(const view of views){
        backdrop(groundCtx,view);terrainLayer(groundCtx,view,data.terrain,false);
        terrainLayer(high.ctx,view,data.terrain,true);
      }
      groundCtx.drawImage(high.canvas,0,0);
      // The outer spiral can span kilometres while the starting district
      // fits under a single world pin. Label the geography at both scales.
      const outer=spiralAnchor(data.terrain);
      if(outer)callout(groundCtx,world,outer,'Spiral boards',-1,ink.label);
      if(data.places.some(p=>p.id===table.id))callout(groundCtx,world,table,'Newsroom',1,ink.desk);
      // Keep the opaque cartography and hit markers on one plane. The raised
      // copy gives the ridges relief without concealing pins below its glass.
      high.ctx.save();high.ctx.globalCompositeOperation='destination-in';
      high.ctx.fillStyle='rgba(255,255,255,.32)';high.ctx.fillRect(0,0,detailedWidth,detailedHeight);high.ctx.restore();
      high.texture.needsUpdate=true;
    }
    const ctx=base.ctx;
    ctx.drawImage(ground,0,0);
    write(ctx,'World map',12,24,38,ink.type,234);
    write(ctx,data.horizonTicks?'+'+forecastDuration(data.horizonTicks):'Now',248,24,28,ink.route,143);
    write(ctx,'N',421,24,27,ink.label);
    if(focus)write(ctx,point?'Map detail':focus.name,local.left,24,34,ink.city,local.width);
    for(const view of views){
      markers(ctx,view,data.places,point?null:focus?.id,data.readers??[]);
      legend(ctx,view);
    }
    if(local)locateDetail(ctx,world,local,focus);
    if(local && focus.type==='city'){
      // The city's bounds include its present and forecast positions and an
      // 11 m margin. Its widest tower and 6 m summit fit inside that window.
      const anchor=focus.projected??focus,p=newsroomProjection;
      model.position.set((local.x(anchor.x)/detailedWidth-.5)*p.width,
        (.5-local.z(anchor.z)/detailedHeight)*p.height,.7);
      model.scale.setScalar(local.scale*unitsPerMetre*p.width/detailedWidth);
      model.visible=true;
    }
    if(point)dot(ctx,local.x(point.x),local.z(point.z),8,ink.route,true);
    dot(ctx,16,372,4,ink.city);write(ctx,'Plate',28,371,20,ink.label);
    ctx.fillStyle=ink.type;ctx.fillRect(135,370,4,4);write(ctx,'Landmark',151,371,20,ink.label);
    dot(ctx,327,372,5,ink.route,true);write(ctx,'Forecast',340,371,20,ink.label);
    if(data.readers?.length){
      readerPin(ctx,470,372);write(ctx,'Readers now',479,371,20,ink.label,130);
    }
    if(data.places.some(p=>p.cityTectonics?.damage>0 || p.projectedTectonics?.damage>0)){
      damagePin(ctx,636,372);write(ctx,'Damage',645,371,20,ink.label,108);
    }
    base.texture.needsUpdate=true;
  };
}
