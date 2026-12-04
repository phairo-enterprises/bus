import {unitsPerMetre} from './community-geometry.js';

// Split along the broadest horizontal span, independently of title or berth.
// Each branch retains complete authored meshes and their original transforms.
export function cityParcels(T,objects){
  const center=new T.Vector3();
  const rows=objects.map(object=>{
    const g=object.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    const box=g.boundingBox.clone().applyMatrix4(object.matrixWorld);
    return {object,box,center:box.getCenter(new T.Vector3())};
  });
  const parcels=[rows],goal=Math.min(6,Math.max(2,Math.ceil(rows.length/12)));
  while(parcels.length<goal){
    parcels.sort((a,b)=>b.length-a.length);
    const group=parcels.shift();
    if(group.length<4){parcels.push(group);break;}
    const bounds=new T.Box3();
    for(const row of group)bounds.union(row.box);
    bounds.getSize(center);
    const axis=center.x>center.z?'x':'z';
    group.sort((a,b)=>a.center[axis]-b.center[axis]);
    const cut=Math.floor(group.length/2);parcels.push(group.slice(0,cut),group.slice(cut));
  }
  return parcels;
}

function merge(T,rows){
  const bounds=new T.Box3();
  for(const row of rows)bounds.union(row.box);
  const origin=bounds.getCenter(new T.Vector3()),xyz=[],rgb=[],norms=[];
  const vertex=new T.Vector3(),normal=new T.Vector3(),matrix=new T.Matrix3();
  for(const {object} of rows){
    const {geometry,material}=object,attrs=geometry.attributes,index=geometry.index;
    const n=index?.count??attrs.position.count;
    matrix.getNormalMatrix(object.matrixWorld);
    for(let i=0;i<n;i++){
      const id=index?index.getX(i):i;
      vertex.fromBufferAttribute(attrs.position,id).applyMatrix4(object.matrixWorld).sub(origin);
      xyz.push(vertex.x,vertex.y,vertex.z);
      normal.fromBufferAttribute(attrs.normal,id).applyNormalMatrix(matrix);norms.push(normal.x,normal.y,normal.z);
      const c=material.color,v=material.vertexColors&&attrs.color;
      rgb.push(c.r*(v?v.getX(id):1),c.g*(v?v.getY(id):1),c.b*(v?v.getZ(id):1));
    }
  }
  const g=new T.BufferGeometry();
  for(const [key,values] of [['position',xyz],['normal',norms],['color',rgb]])g.setAttribute(key,new T.Float32BufferAttribute(values,3));
  g.computeBoundingBox();g.computeBoundingSphere();
  const m=rows[0].object.material.clone();m.color.setHex(0xffffff);m.vertexColors=true;
  const proxy=new T.Mesh(g,m);
  proxy.position.copy(origin);proxy.visible=false;
  return proxy;
}

// Source meshes remain individually available for interaction and observation
// near a district. Distant parcels submit a single solid mesh for their members.
export function createCityParcels(T,stage,snapshots,mapId){
  const refreshed=new Set(),activeSnapshots=new Set(),uncached=[];
  const groups=new Map(),parcels=[],models=[],standins=[];
  stage.updateWorldMatrix(true,true);
  for(const root of stage.children){
    if(!root.userData.citySource)continue;
    const blocks=[];
    root.traverse(o=>{
      const m=o.material,g=o.geometry;
      if(!o.isMesh||!o.visible||o.children.length||o.workshopLod||!g?.attributes.normal||!(m?.isMeshStandardMaterial||m?.isMeshBasicMaterial)||
        m.map||m.alphaMap||m.wireframe||m.transparent||m.alphaTest||m.emissive?.getHex()||!m.depthWrite||
        o.matrixWorld.determinant()<=0||o.userData.cabinetScreen||o.userData.axiomDisplay)return;
      blocks.push(o);
    });
    for(const o of blocks){
      const m=o.material,id=root.userData.citySource;
      const key=[id,m.type,m.roughness,m.metalness,m.flatShading,m.side,m.depthTest,m.depthWrite].join('/');
      if(!groups.has(key))groups.set(key,{id,objects:[]});
      groups.get(key).objects.push(o);
    }
  }
  // A circulating dock shows a scaled view of its currently mounted destination.
  // The walkable district remains at full scale with the same scenery and paint.
  for(const dock of stage.children){
    const visits=dock.userData.cityVisits;
    if(!visits?.length)continue;
    const displays=[];
    for(const visit of new Set(visits)){
      let id=visit;
      if(id.startsWith('workshop/')){try{id=decodeURIComponent(id.slice(9));}catch{continue;}}
      const objects=[...groups.values()].filter(group=>group.id===id).flatMap(group=>group.objects);
      const key=JSON.stringify([mapId,id]);
      let snapshot=snapshots.get(key);
      if(objects.length&&!refreshed.has(key)){
        const parcels=cityParcels(T,objects),bounds=new T.Box3();
        for(const rows of parcels)for(const row of rows)bounds.union(row.box);
        snapshot?.dispose();
        const parts=parcels.map(rows=>merge(T,rows));
        const bytes=parts.reduce((sum,p)=>sum+Object.values(p.geometry.attributes).reduce((n,a)=>n+a.array.byteLength,0),0);
        snapshot={id,bounds,parts,bytes,dispose(){for(const m of parts){m.geometry.dispose();m.material.dispose();}}};
        refreshed.add(key);
      }
      if(snapshot){
        snapshots.delete(key);snapshots.set(key,snapshot);
        displays.push(snapshot);activeSnapshots.add(snapshot);
      }
    }
    if(!displays.length)continue;
    for(const child of dock.children)if(child.userData.unloadedCityDisplay){child.visible=false;standins.push(child);}
    const width=6.6/displays.length;
    for(const [i,{id,parts,bounds}] of displays.entries()){
      const size=bounds.getSize(new T.Vector3()),middle=bounds.getCenter(new T.Vector3());
      const factor=Math.min(width*.96/Math.max(1,size.x),5.5/Math.max(1,size.z),5/Math.max(1,size.y));
      for(const [part,source] of parts.entries()){
        const mesh=source.clone(false);
        mesh.position.sub(new T.Vector3(middle.x,bounds.min.y,middle.z)).multiplyScalar(factor);
        mesh.position.x+=width*(i+.5-displays.length/2);mesh.position.y+=.10;
        mesh.scale.setScalar(factor);mesh.visible=true;
        mesh.userData.cityDisplayParcel=true;mesh.userData.plateId='display/'+id+'/'+part;mesh.name=id+' district model';
        dock.add(mesh);models.push(mesh);
      }
    }
  }
  let bytes=Array.from(snapshots.values()).reduce((sum,s)=>sum+s.bytes,0);
  for(const [key,older] of snapshots){
    if(snapshots.size<=24&&bytes<=8*1024*1024)break;
    snapshots.delete(key);bytes-=older.bytes;
    if(activeSnapshots.has(older))uncached.push(older);else older.dispose();
  }
  for(const {id,objects} of groups.values()){
    if(objects.length<4)continue;
    for(const [i,rows] of cityParcels(T,objects).entries()){
      const proxy=merge(T,rows),origin=proxy.position.clone(),anchor=rows[0].object;
      const key='city/'+id;
      proxy.userData.cityParcel=key;
      proxy.userData.staticGround=true;
      proxy.userData.driftingCity=true;
      proxy.userData.plateId=id;
      proxy.name=id+' parcel '+(i+1);
      stage.add(proxy);
      const base=new T.Vector3().setFromMatrixPosition(anchor.matrixWorld);
      parcels.push({rows,proxy,origin,anchor,base,key,active:false});
    }
  }
  const anchorPos=new T.Vector3(),box=new T.Box3();
  function prepare(origins,camera,focal,resolve){
    for(const p of parcels){
      p.anchor.updateWorldMatrix(true,false);
      anchorPos.setFromMatrixPosition(p.anchor.matrixWorld).sub(p.base);
      p.proxy.position.copy(p.origin).add(anchorPos);
      p.proxy.updateWorldMatrix(true,false);
      box.copy(p.proxy.geometry.boundingBox).applyMatrix4(p.proxy.matrixWorld);
      const threshold=resolve(p.key,32)*unitsPerMetre;
      const active=origins.length>0 && origins.every(origin=>box.distanceToPoint(origin)>=threshold);
      if(p.active===active)continue;
      p.proxy.visible=active;
      for(const {object} of p.rows)object.visible=!active;
      p.active=active;
    }
  }
  return {prepare,parcels,dispose(){
    for(const child of standins)child.visible=true;
    for(const m of models)m.parent?.remove(m);
    for(const snapshot of uncached)snapshot.dispose();
    for(const p of parcels){
      if(p.active)for(const {object} of p.rows)object.visible=true;
      stage.remove(p.proxy);p.proxy.geometry.dispose();p.proxy.material.dispose();
    }
  }};
}
