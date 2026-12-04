import {locusReading} from './locus-canvas.js';
import {NEWSROOM_TABLE as table} from './starting-district.js';
import {cityTowers,unitsPerMetre} from './community-geometry.js';
import {PLATE_HZ} from './plate-movement.js';

const ink={glass:'#102c38',grid:'#315663',low:'#65a6ae',high:'#b1e5d5',
  type:'#f2fff3',label:'#a2c6c9',route:'#ffc969',city:'#60ffe0'};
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
  for(const {x,z} of points){
    minX=Math.min(minX,x);minZ=Math.min(minZ,z);maxX=Math.max(maxX,x);maxZ=Math.max(maxZ,z);
  }
  return points.length?{minX,maxX,minZ,maxZ}:{minX:-1,maxX:1,minZ:-1,maxZ:1};
}

function viewport(rect,bounds){
  const [left,top,width,height]=rect;
  const scale=Math.min(width/Math.max(1,bounds.maxX-bounds.minX),height/Math.max(1,bounds.maxZ-bounds.minZ))*.90;
  const x0=left+width/2-(bounds.minX+bounds.maxX)*scale/2;
  const z0=top+height/2-(bounds.minZ+bounds.maxZ)*scale/2;
  return {left,top,width,height,scale,x:v=>x0+v*scale,z:v=>z0+v*scale};
}

function cityBounds(place){
  // The world overview always keeps its extent. The detail window includes
  // the actual endpoint even when a selected forecast crosses several cities.
  const p=place.projected??place;
  const radius=11*unitsPerMetre;
  return {minX:Math.min(place.x,p.x)-radius,maxX:Math.max(place.x,p.x)+radius,
    minZ:Math.min(place.z,p.z)-radius,maxZ:Math.max(place.z,p.z)+radius};
}

function clip(ctx,view,paint){
  ctx.save();ctx.beginPath();ctx.rect(view.left,view.top,view.width,view.height);ctx.clip();paint();ctx.restore();
}

function backdrop(ctx,v){
  ctx.fillStyle=ink.glass;ctx.fillRect(v.left,v.top,v.width,v.height);
  ctx.fillStyle=ink.grid;
  for(let i=1;i<6;i++)ctx.fillRect(v.left+i*v.width/6,v.top,1,v.height);
  for(let i=1;i<5;i++)ctx.fillRect(v.left,v.top+i*v.height/5,v.width,1);
}

function terrainLayer(ctx,v,terrain,raised){
  clip(ctx,v,()=>{
    for(const p of terrain){
      // An elevated plate is projected on the second physical glass layer.
      if((p.floor<table.y-unitsPerMetre)!==raised)continue;
      const x=v.x(p.minX),z=v.z(p.minZ),right=v.x(p.maxX),bottom=v.z(p.maxZ);
      if(right<v.left||x>v.left+v.width||bottom<v.top||z>v.top+v.height)continue;
      ctx.fillStyle=raised?ink.high:p.floor>table.y+unitsPerMetre?'#305465':ink.low;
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

function markers(ctx,v,places,selectedId){
  clip(ctx,v,()=>{
    function mark(p,selected){
      const x=v.x(p.x),z=v.z(p.z);
      if(p.type!=='city'&&!selected){
        ctx.fillStyle=ink.label;ctx.fillRect(x-1,z-1,2,2);return;
      }
      const at=p.projected??p,tx=v.x(at.x),tz=v.z(at.z);
      if(tx!==x||tz!==z){
        ctx.strokeStyle=ink.route;ctx.lineWidth=selected?2.5:1.5;
        ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(tx,tz);ctx.stroke();
        dot(ctx,tx,tz,selected?5:3,ink.route,true);
      }
      dot(ctx,x,z,selected?4:2.75,ink.city);
      if(selected)dot(ctx,x,z,8,ink.type,true);
    }
    let selected;
    for(const p of places){
      if(p.id===selectedId)selected=p;
      else mark(p,false);
    }
    if(selected)mark(selected,true);
  });
}

function towers(ctx,view,places){
  clip(ctx,view,()=>{
    for(const city of places){
      if(city.type!=='city')continue;
      const anchor=city.projected??city;
      for(const t of cityTowers){
        const r=t.r*unitsPerMetre*view.scale;
        if(r<1)continue;
        const cx=view.x(anchor.x+t.x*unitsPerMetre),cz=view.z(anchor.z+t.z*unitsPerMetre);
        ctx.beginPath();
        for(let i=0;i<t.sides;i++){
          const a=t.rotation+2*Math.PI*i/t.sides;
          const x=cx+r*Math.cos(a),z=cz+r*Math.sin(a);
          if(i===0)ctx.moveTo(x,z);else ctx.lineTo(x,z);
        }
        ctx.closePath();ctx.fillStyle='#183d50';ctx.fill();ctx.strokeStyle=ink.city;ctx.lineWidth=2;ctx.stroke();
      }
    }
  });
}

function paintOverview(ctx,places){
  ctx.fillStyle=ink.glass;ctx.fillRect(0,0,384,192);
  const cities=places.filter(p=>p.type==='city');
  const v=viewport([10,45,364,95],around([...cities,table]));
  backdrop(ctx,v);
  for(const city of cities){
    const x=v.x(city.x),z=v.z(city.z);
    dot(ctx,x,z,10,ink.city);
    if(city.target){
      ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(v.x(city.target.x),v.z(city.target.z));
      ctx.lineWidth=4;ctx.strokeStyle=ink.route;ctx.stroke();
    }
  }
  dot(ctx,v.x(table.x),v.z(table.z),8,ink.route,true);
  ctx.fillStyle=ink.city;ctx.fillRect(0,0,5,192);
  write(ctx,'Plates',14,22,54,ink.type,357);
  write(ctx,'Expand map',14,166,38,ink.city,357);
}

const detailedWidth=768,detailedHeight=384;
function legend(ctx,v){
  const metres=v.width/v.scale/unitsPerMetre;
  const magnitude=10**Math.floor(Math.log10(metres/3));
  const span=[5,2,1].find(n=>n*magnitude<=metres/3)*magnitude;
  const px=span*unitsPerMetre*v.scale;
  const x=v.left+8,y=v.top+v.height-10;
  ctx.fillStyle=ink.type;ctx.fillRect(x,y,px,2);ctx.fillRect(x,y-3,1,5);ctx.fillRect(x+px,y-3,1,5);
  write(ctx,span>=1000?span/1000+' km':span+' m',x,y-12,12,ink.type);
}

// Shared geometry supplies world picking, depth, clipping and fallback hit
// testing. Only the three small chart textures change with a new forecast.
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
  function screen(w,h,y,z,tilt,width,height,overlay=false){
    const canvas=doc.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const mapTexture=own(new T.CanvasTexture(canvas));
    mapTexture.minFilter=T.LinearFilter;mapTexture.magFilter=T.LinearFilter;mapTexture.generateMipmaps=false;
    const material=own(new T.MeshBasicMaterial({map:mapTexture,toneMapped:false,
      transparent:overlay,depthWrite:!overlay,side:T.DoubleSide}));
    const mesh=new T.Mesh(own(new T.PlaneGeometry(w,h,2,2)),material);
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
  const layers=[0,2.2,4.4].map((lift,i)=>{
    const {width,height,tilt}=newsroomProjection;
    const layer=screen(width,height,lift,lift*.7,tilt,1,1,i!==0);
    glass.add(layer.mesh);
    layer.mesh.userData.translatedActivity=true;
    layer.mesh.visible=false;
    return layer;
  });
  const ground=doc.createElement('canvas'),groundCtx=ground.getContext('2d');
  paintOverview(overview.ctx,places);overview.texture.needsUpdate=true;
  let lastForecast=null,lastDetail=false,lastSelected=null,lastTerrain=null,lastMapKey='';
  return function update(options){
    const data=options.newsroom,expanded=Boolean(data&&options.newsroomExpanded);
    const selected=options.newsroomSelected??null;
    if(expanded)glass.scale.setScalar(options.newsroomScale??1);
    if(lastDetail===expanded && lastSelected===selected && lastForecast===data)return;
    lastForecast=data;lastDetail=expanded;lastSelected=selected;
    overview.mesh.visible=!expanded;
    for(const layer of layers)layer.mesh.visible=expanded;
    if(!expanded){
      if(data){paintOverview(overview.ctx,data.places);overview.texture.needsUpdate=true;}
      return;
    }
    for(const {canvas} of layers)if(canvas.width!==detailedWidth){
      canvas.width=detailedWidth;canvas.height=detailedHeight;
    }
    const focus=data.places.find(p=>p.id===selected)??data.places.find(p=>p.type==='city')??data.places[0];
    const globe=viewport([10,42,focus?445:748,313],data.bounds);
    const views=[globe];
    if(focus)views.push(viewport([466,77,292,278],cityBounds(focus)));
    const mapKey=views.map(v=>[v.left,v.width,v.scale,v.x(0),v.z(0)].join(',')).join('/');
    if(lastTerrain!==data.terrain || lastMapKey!==mapKey){
      lastTerrain=data.terrain;lastMapKey=mapKey;
      const high=layers[1];
      ground.width=detailedWidth;ground.height=detailedHeight;
      groundCtx.fillStyle='#071923';groundCtx.fillRect(0,0,detailedWidth,detailedHeight);
      high.ctx.clearRect(0,0,detailedWidth,detailedHeight);
      for(const view of views){
        backdrop(groundCtx,view);terrainLayer(groundCtx,view,data.terrain,false);terrainLayer(high.ctx,view,data.terrain,true);
      }
      groundCtx.drawImage(high.canvas,0,0);
      high.texture.needsUpdate=true;
    }
    const [base,,relief]=layers,ctx=base.ctx;
    ctx.drawImage(ground,0,0);
    relief.ctx.clearRect(0,0,detailedWidth,detailedHeight);
    write(ctx,'World',12,22,46,ink.type,430);
    if(focus)write(ctx,focus.name,466,56,36,ink.city,285);
    for(const view of views){
      markers(ctx,view,data.places,focus?.id);
      towers(relief.ctx,view,data.places);
      markers(relief.ctx,view,data.places,focus?.id);
      legend(ctx,view);
    }
    write(ctx,data.horizonTicks?'+'+forecastDuration(data.horizonTicks):'Now',467,20,36,ink.route,245);
    dot(ctx,18,370,5,ink.city);write(ctx,'City',30,370,27,ink.type);
    dot(ctx,150,370,6,ink.route,true);write(ctx,'Forecast',164,370,27,ink.type);
    write(ctx,'N',detailedWidth-25,20,22,ink.type);
    base.texture.needsUpdate=true;relief.texture.needsUpdate=true;
  };
}
