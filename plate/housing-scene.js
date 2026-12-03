import {FURNITURE_MOVEMENT_RULES,furnitureRoute} from './furniture-movement.js';

// Shared geometry keeps a housing plate recognizable in both browser renderers.
// Coordinates inside each model are relative to its floor and point upwards.
const timber=0xb07f58, endGrain=0x78563e, linen=0xe4c295, green=0x599385;
const steel=0x415a63, deck=0x83918b, amber=0xe5a75b;
function homeParts(width,depth){
  const x=width/2-2,z=depth/2-2,h=36;
  return [
    [0,.5,0,width,1,depth,deck],
    [-x,h/2,-z,2,h,2,timber],[x,h/2,-z,2,h,2,timber],
    [-x,h/2,z,2,h,2,timber],[x,h/2,z,2,h,2,timber],
    [0,h,-z,width,2,3,timber],[0,h,z,width,2,3,timber],
    [-x,h,0,3,2,depth,timber],[x,h,0,3,2,depth,timber],
    [0,h+2,-depth*.26,width+3,2,depth*.55,green],
    [-width*.28,8,-z,width*.36,14,2,green]
  ];
}
function furnitureParts(kind){
  const span=FURNITURE_MOVEMENT_RULES.contentHalfSize*2;
  const legs=(h)=>[-1,1].flatMap(x=>[-1,1].map(z=>[x*.35,h/2,z*.35,.12,h,.12,endGrain]));
  const shapes={
    chair:[...legs(.48),[0,.49,0,1,.14,.98,linen],[0,.86,-.41,1,.68,.16,green]],
    table:[...legs(.8),[0,.82,0,1,.13,1,timber]],
    bench:[...legs(.52),[0,.52,0,1,.18,.72,linen]],
    bed:[[0,.22,0,.96,.44,1,endGrain],[0,.5,0,.95,.24,1,green],[0,.66,-.32,.7,.14,.27,linen]],
    cabinet:[[0,.52,0,1,1,.66,timber],[0,.52,.34,.05,.8,.04,amber]]
  };
  return (shapes[kind]??shapes.cabinet).map(([x,y,z,w,h,d,color])=>[x*span,y*span,z*span,w*span,h*span,d*span,color]);
}
function geometry(T,box,parts){
  const pos=[],rgb=[],point=new T.Vector3(),paint=new T.Color();
  const source=box.attributes.position,indices=box.index.array;
  for(const [x,y,z,width,height,depth,color] of parts){
    for(let i=0;i<indices.length;i++){
      const idx=indices[i];point.fromBufferAttribute(source,idx);
      pos.push(x+point.x*width,y+point.y*height,z+point.z*depth);
      // Subtle face shading also survives Canvas projection.
      const normals=box.attributes.normal;
      paint.setHex(color).multiplyScalar(.84+.12*normals.getY(idx)+.04*normals.getX(idx));
      rgb.push(paint.r,paint.g,paint.b);
    }
  }
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  result.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  result.computeBoundingSphere();
  return result;
}

export function createHousingScene(T,stage,own,track,untrack){
  const objects=new Map(), geometries=new Map();
  let box,material;
  function draw(key,shape,x,y,z,parts,visible){
    if(![x,y,z].every(Number.isFinite))return;
    let mesh=objects.get(key);
    if(mesh && mesh.userData.shape!==shape){
      untrack(mesh);stage.remove(mesh);objects.delete(key);mesh=null;
    }
    if(!mesh){
      box??=own(new T.BoxGeometry(1,1,1));
      material??=own(new T.MeshBasicMaterial({vertexColors:true}));
      if(!geometries.has(shape))geometries.set(shape,own(geometry(T,box,parts())));
      mesh=new T.Mesh(geometries.get(shape),material);
      mesh.userData.housingKey=key;mesh.userData.shape=shape;mesh.userData.translatedActivity=true;
      mesh.position.set(x,-y,z);stage.add(mesh);mesh.updateWorldMatrix(true,false);
      track(mesh);objects.set(key,mesh);
    }else mesh.position.set(x,-y,z);
    visible.add(key);
  }
  return function update(view){
    if(!view && !objects.size)return;
    const visible=new Set();
    for(const p of view?.fundedPlots??[]){
      draw(p.id,'market/'+p.width+'/'+p.depth,p.x,p.floor,p.z,
        ()=>[[0,-p.thickness/2,0,p.width,p.thickness,p.depth,green]],visible);
    }
    for(const home of view?.homes??[]){
      const {width,depth}=home;
      draw('home/'+home.id,'home/'+width+'/'+depth,home.x,home.y,home.z,()=>homeParts(width,depth),visible);
    }
    for(const item of view?.furniture??[]){
      const type=String(item.kind).toLowerCase();
      const kind=['chair','table','bench','bed','cabinet'].includes(type)?type:'cabinet';
      const size=2*FURNITURE_MOVEMENT_RULES.plateHalfSize;
      draw('skid/'+item.id,'skid',item.plateX,item.plateY??item.y,item.plateZ,()=>[
        [0,1,0,size,1.8,size,steel],[0,2,size*.4,size*.8,.6,1,amber]
      ],visible);
      draw('piece/'+item.id,'piece/'+kind,item.x,item.y-2,item.z,()=>furnitureParts(kind),visible);
      if(item.delivery?.carrierId==='local-player'){
        const route=furnitureRoute(item),home=view.homes.find(h=>h.ownerId===item.delivery.buyerId);
        if(route && home){
          draw('delivery/'+item.id,'delivery',route.target.x,home.y,route.target.z,()=>[
            [-9,2,0,1.5,3,18,amber],[9,2,0,1.5,3,18,amber],
            [0,2,-9,18,3,1.5,amber],[0,2,9,18,3,1.5,amber],[-9,13,-9,1,24,1,amber],
            [-5,23,-9,8,5,1,amber]
          ],visible);
        }
      }
    }
    for(const [key,mesh] of objects){
      if(visible.has(key))continue;
      untrack(mesh);stage.remove(mesh);objects.delete(key);
    }
  };
}
