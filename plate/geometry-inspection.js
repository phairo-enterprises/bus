// Read on keyboard request only. Keep placement identity outside serialized scenes,
// including indexed parts with no alternate paint and instances sharing geometry.
const workshopSources=new WeakMap();
export function rememberWorkshopMesh(object,{placement,serial}){
  workshopSources.set(object,{placement,serial,base:object.geometry});
}

function measure(object,geometry,face,rendered){
  const positions=geometry?.attributes?.position,index=geometry?.index;
  const start=geometry?.drawRange?.start??0;
  const count=Math.min(geometry?.drawRange?.count??Infinity,(index?.count??positions?.count)-start);
  if(!Number.isInteger(start) || start<0 || !Number.isInteger(count) || count<=0 || count%3 ||
    !positions || positions.itemSize!==3 || positions.normalized || object.isInstancedMesh ||
    object.isSkinnedMesh || object.morphTargetInfluences?.length)return null;
  // Read the indexed vertices under the full parent transform. A transformed
  // local bounding box overestimates sloping faces after rotation.
  const point=object.position.clone(),min=point.clone().setScalar(Infinity),max=point.clone().setScalar(-Infinity);
  const triangles=count/3,selected=face%triangles,points=[];
  for(let i=0;i<count;i++){
    const j=index?index.getX(start+i):start+i;
    if(!Number.isInteger(j) || j<0 || j>=positions.count)return null;
    if(rendered){
      if(!rendered[j])return null;
      point.copy(rendered[j]);
    }else point.fromBufferAttribute(positions,j).applyMatrix4(object.matrixWorld);
    min.min(point);max.max(point);
    if(Math.floor(i/3)===selected)points.push(point.toArray());
  }
  const lower=min.toArray(),upper=max.toArray();
  if(!lower.every(Number.isFinite) || !upper.every(Number.isFinite))return null;
  return {id:geometry.id,vertices:positions.count,triangles,lower,upper,face:selected,points};
}

function sourceOf(entry){
  const root=entry.object;
  const object=root?.cabinetLod?root.children.find(child=>child.visible && child.userData.renderLodVariant):root;
  if(!object?.isMesh)return null;
  let cabinet,plate,landmark,visible=object.material?.visible!==false;
  for(let p=object;p;p=p.parent){
    if(p.userData.plateOccupant)return null;
    if(p.userData.cabinetId)cabinet=p;
    plate??=p.userData.plateId;
    landmark??=p.userData.landmarkId;
    visible &&=p.visible;
  }
  // Canvas indexes individual cabinet children. Follow the selected enclosure
  // across a detail switch by its owning cabinet, never a hidden sibling.
  if(cabinet?.cabinetLod && (!object.visible || !object.userData.renderLodVariant))return null;
  const part=workshopSources.get(object),physical=part?.base??object.workshopLod?.base;
  const device=cabinet?.userData.cabinetId;
  const id=cabinet?.cabinetLod?cabinet.id:object.id;
  const identity=[plate && 'Plate '+plate,landmark && 'Landmark '+landmark,device && 'Cabinet '+device,
    physical && 'Workshop',part?.placement && 'Placement '+part.placement,part?.serial!=null && 'Part '+part.serial,
    object.environmentLod?.key??(!part && object.workshopLod?.key),'Object #'+id].filter(Boolean).join(' · ');
  return {entry,object,id,identity,device,physical,visible};
}

export function inspectGeometry(entries,{id,step=0,query='',device,face=0}={},snapshots,admits){
  const filter=query.trim().toLowerCase(),rows=[];
  for(const entry of entries){
    const row=sourceOf(entry);
    if(row && (!filter || row.identity.toLowerCase().includes(filter)))rows.push(row);
  }
  if(!rows.length)return null;
  let at=id==null?rows.findIndex(row=>device && row.device===device):rows.findIndex(row=>row.id===id);
  if(at<0 && id!=null)return null;
  if(at<0)at=Math.max(0,rows.findIndex(row=>row.physical));
  at=(at+step+rows.length)%rows.length;
  const {entry,object,identity,physical,visible}=rows[at];
  // Hidden Canvas items skip classification. Do not reuse their previous band.
  const field=!visible && entry.points?undefined:entry.band;
  const env=object.environmentLod,workshop=object.workshopLod;
  const geometry=entry.useWorkshopDetail?workshop?.detail:object.geometry;
  const source=physical??env?.geometry??geometry;
  const tile=entry.snapshotGroup && snapshots?.get(entry.snapshotGroup.id);
  const snapshot=tile?.group.sources?.some(member=>member.entry===entry);
  let variant;
  if(!visible || field==='hidden')variant='hidden';
  else if(!field)variant='unavailable';
  else if(snapshot)variant='plate snapshot';
  else if(field==='far' && entry.layer && entry.capturedPosition)variant='far panorama';
  else if(env?.active)variant='environment proxy';
  else if(object.userData.cityParcel || object.userData.cityDisplayParcel)variant='district model';
  else if(workshop && geometry===workshop.detail)variant='painted detail';
  else if(physical && geometry===physical)variant='physical mesh';
  else if(object.parent?.cabinetLod)variant=object.userData.renderLodVariant+' enclosure';
  else variant='source mesh';
  const original=measure(object,source,face);
  // The software pass can retain stepped display positions after the world
  // matrices have returned to their exact simulation transforms.
  const rendered=entry.useWorkshopDetail?entry.renderDetail?.points:entry.points;
  const live=!['hidden','unavailable','plate snapshot','far panorama'].includes(variant);
  return {id:rows[at].id,identity,number:at+1,count:rows.length,field,variant,
    outside:visible && admits?.(object)===false,source:original,physical:physical?original:null,
    display:live?(geometry===source && !rendered?original:measure(object,geometry,0,rendered)):null};
}

const xyz=point=>'('+point.map(n=>Number(n.toFixed(3))).join(', ')+')';
function meshLabel(mesh){
  if(!mesh)return 'unavailable';
  return '#'+mesh.id+' · '+mesh.vertices+' vertices · '+mesh.triangles+(mesh.triangles===1?' triangle':' triangles');
}
const bounds=mesh=>mesh?xyz(mesh.lower)+' to '+xyz(mesh.upper):'unavailable';

function describe(row){
  const {number,count,identity,field,variant,source,physical,display,outside}=row;
  const lines=[number+' of '+count+' · '+identity,
    'Field · '+(field??'unavailable')+(outside?' · outside view':''),
    'Physical mesh · '+meshLabel(physical)];
  if(!physical)lines.push('Source mesh · '+meshLabel(source));
  lines.push('World bounds (X, Y up, Z in plate units) · '+bounds(source));
  const mesh=['hidden','unavailable'].includes(variant)?'':' · Mesh '+meshLabel(display);
  lines.push('Display · '+variant+mesh);
  if(display && display!==source)lines.push('Display bounds · '+bounds(display));
  if(physical)lines.push('Physical face '+(physical.face+1)+' · '+physical.points.map(xyz).join(' '));
  return lines.join('\n');
}

export function openGeometryInspection(ctx,getFields){
  const title='Inspect geometry';
  function show(query='',id,step=0,face=0){
    const row=getFields()?.inspectGeometry?.({id,step,query,face,device:ctx.game.getState().selectedDeviceId});
    let current;
    const items=[];
    function command(id,label,run){
      items.push({id,label,run:()=>{if(current())run();}});
    }
    if(row?.count>1){
      command('previous','Previous source',()=>show(query,row.id,-1));
      command('next','Next source',()=>show(query,row.id,1));
    }
    if(row?.physical?.triangles>1)command('face','Next physical face',()=>show(query,row.id,0,row.physical.face+1));
    command('find','Find source',()=>{
      let editing;
      ctx.edit('Source ID or workshop',query,value=>{if(editing())show(value.trim());},
        ()=>{if(editing())show(query,row?.id??id,0,face);});
      editing=ctx.currentVisit();
    });
    if(query || !row)command('all','All sources',()=>show());
    command('refresh','Refresh',()=>show(query,row?.id??id,0,face));
    const missing=id!=null?'Selected source is no longer available.':query?'No matching source.':'Geometry unavailable for this view.';
    ctx.show({id:'inspect-geometry',title,description:row?describe(row):missing,items,back:ctx.back});
    current=ctx.currentVisit();
  }
  show();
}
