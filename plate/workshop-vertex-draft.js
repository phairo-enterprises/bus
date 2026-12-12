import {editorId} from './editor-document.js';

const owner=row=>row.vertexOwner??row.document.id;
function fresh(row){
  return {version:1,plateId:row.document.id,plateName:row.document.name,owner:owner(row),
    name:'Vertex strip',vertices:[],faces:[],strip:[],selected:null,plane:'0,2',grid:'16',
    coordinates:['0','0','0'],source:null,target:null};
}
const field=(value,limit=64)=>typeof value==='string'&&value.length<=limit&&!/[\x00-\x1f\x7f]/.test(value);
const triple=(row,valid)=>Array.isArray(row)&&row.length===3&&row.every(valid);
const bounded=n=>Number.isInteger(n)&&Math.abs(n)<=65536;
const ref=value=>editorId(value?.placement)&&editorId(value.item);

// Incomplete strips, temporarily flat triangles and unfinished numeric fields
// are editable. Only the workshop's mesh mutations validate finished geometry.
function validVertexDraft(d){
  if(d?.version!==1||!editorId(d.plateId)||!editorId(d.owner)||!field(d.plateName)||!field(d.name)||
      !['0,2','0,1','2,1'].includes(d.plane)||!field(d.grid,24)||!triple(d.coordinates,v=>field(v,24))||
      !Array.isArray(d.vertices)||d.vertices.length>512||!d.vertices.every(v=>triple(v,bounded)))return false;
  const index=i=>Number.isInteger(i)&&i>=0&&i<d.vertices.length;
  return (d.selected===null||index(d.selected))&&
    Array.isArray(d.faces)&&d.faces.length<=512&&d.faces.every(f=>triple(f,index)&&new Set(f).size===3)&&
    Array.isArray(d.strip)&&d.strip.length<=d.faces.length+2&&d.strip.every((i,n)=>{
      if(!index(i)||i===d.strip[n-1])return false;
      if(n<2)return true;
      const face=d.faces[d.faces.length-d.strip.length+n];
      return face[0]===d.strip[n-(n%2?1:2)]&&face[1]===d.strip[n-(n%2?2:1)]&&face[2]===i;
    })&&
    (d.source===null||ref(d.source)&&['mesh','detail'].includes(d.source.kind))&&
    (d.target===null||ref(d.target));
}
function point(d){
  const values=d.coordinates.map(s=>/^-?\d+$/.test(s.trim())?Number(s):NaN);
  if(!values.every(bounded))throw Error('Enter integer local coordinates from −65536 to 65536.');
  return values;
}
function append(d){
  const p=point(d),old=d.vertices.findIndex(v=>v.every((n,i)=>n===p[i]));
  const index=old<0?d.vertices.length:old;
  if(index>=512)throw Error('Mesh limit reached. Use at most 512 vertices.');
  if(d.strip.at(-1)===index)throw Error('Choose a different point.');
  if(d.strip.length>=2){
    if(d.faces.length>=512)throw Error('Mesh limit reached. Use at most 512 faces.');
    const [i,j]=d.strip.slice(-2),a=d.vertices[i],b=d.vertices[j];
    const u=b.map((n,k)=>n-a[k]),v=p.map((n,k)=>n-a[k]);
    if(u[1]*v[2]===u[2]*v[1]&&u[2]*v[0]===u[0]*v[2]&&u[0]*v[1]===u[1]*v[0])
      throw Error('The next point must form a triangle. Start another strip to cross a gap.');
    d.faces.push(d.strip.length%2?[j,i,index]:[i,j,index]);
  }
  if(old<0)d.vertices.push(p);
  d.strip.push(index);
  d.selected=index;
}
function completeStrip(d){
  if(d.strip.length===1||d.strip.length===2)throw Error('Finish the current triangle first.');
}
function meshAt(doc,id){
  const placement=doc.placements.find(p=>p.id===id),item=doc.items.find(i=>i.id===placement?.item);
  if(item?.parts.length===1&&item.parts[0].mesh)return {placement:id,item:item.id,name:item.name,part:item.parts[0]};
}
function selected(doc,ids){
  const mesh=ids?.length===1&&meshAt(doc,ids[0]);
  if(!mesh)throw Error('Select one physical mesh placement.');
  return mesh;
}
function mismatchReason(row,d){
  if(d.plateId!==row.document.id||d.owner!==owner(row))
    return 'Plate replaced. Draft from “'+d.plateName+'” ('+d.plateId+') is detached from “'+row.document.name+'”.';
  for(const link of [d.source,d.target]){
    if(link&&meshAt(row.document,link.placement)?.item!==link.item)
      return 'Mesh placement '+link.placement+' changed or was removed. Undo the change or recover as a new mesh.';
  }
  return '';
}

export function createVertexDraft(workshop,own,save){
  // Retain failed edits for the lifetime of the workshop, including panel
  // rebuilds. Ordinary plate saves must never flush a failed write by accident.
  const pending=new Map();
  function read(){
    const row=own(),id=row.document.id,local=pending.get(id),data=local?.draft??row.vertexDraft;
    if(data===undefined)return {draft:fresh(row),status:'empty',message:'No saved mesh draft.',mismatch:false};
    if(!validVertexDraft(data))return {draft:fresh(row),status:'invalid',mismatch:true,
      message:'Unreadable mesh draft or unsupported version. Saved data kept until explicit removal.'};
    // A failed write belongs to the draft it started from. A later reload
    // must not turn Retry into permission to overwrite a different draft.
    const competing=Boolean(local&&local.saved!==JSON.stringify(row.vertexDraft));
    const reason=competing?'The saved draft changed in another window. Review the saved version before editing.':mismatchReason(row,data);
    const message=local?'Memory only. '+local.error+(row.vertexDraft?' Last saved draft kept.':''):'Draft saved locally.';
    return {draft:structuredClone(data),status:local?'memory':'saved',message:[reason,message].filter(Boolean).join(' '),
      competing,mismatch:Boolean(reason),hasSaved:row.vertexDraft!==undefined};
  }
  function editable(){
    const state=read();
    if(state.mismatch)throw Error(state.message);
    return state.draft;
  }
  function persist(draft){
    const row=own(),id=row.document.id;
    if(!validVertexDraft(draft))throw Error('Invalid mesh draft. Use up to 64 characters for names and 24 for numbers.');
    try{
      save(row,draft);
      pending.delete(id);
    }catch(error){
      pending.set(id,{draft,saved:JSON.stringify(row.vertexDraft),error:error.message||'Storage unavailable.'});
    }
    return read();
  }
  function change(fn){
    const draft=editable();
    fn(draft);
    return persist(draft);
  }
  return {
    read,
    references(id){
      const row=own();
      return [row.vertexDraft,pending.get(row.document.id)?.draft].some(d=>d?.source?.item===id||d?.target?.item===id);
    },
    set(fields){
      return change(d=>{
        for(const key of ['name','plane','grid','coordinates']){
          if(Object.hasOwn(fields,key))d[key]=structuredClone(fields[key]);
        }
      });
    },
    add:()=>change(append),
    select(index){
      return change(d=>{
        if(!Number.isInteger(index)||!d.vertices[index])throw Error('Select a draft vertex.');
        d.selected=index;
        d.coordinates=d.vertices[index].map(String);
      });
    },
    move(){
      return change(d=>{
        if(d.selected===null)throw Error('Select a draft vertex.');
        d.vertices[d.selected]=point(d);
      });
    },
    startStrip:()=>change(d=>{completeStrip(d);d.strip=[];}),
    load(ids,kind){
      const {placement,item,name,part}=selected(own().document,ids);
      if(!['mesh','detail'].includes(kind)||!part[kind])throw Error('The selected placement lacks the requested mesh.');
      return change(d=>Object.assign(d,structuredClone(part[kind]),{name,strip:[],selected:0,
        coordinates:part[kind].vertices[0].map(String),source:{placement,item,kind},target:{placement,item}}));
    },
    target(ids){
      const {placement,item}=selected(own().document,ids);
      return change(d=>{d.target={placement,item};});
    },
    retry(){
      const state=read();
      return state.competing?state:persist(editable());
    },
    restore(){pending.delete(own().document.id);},
    recover(){
      const {draft,status,competing,message}=read();
      if(competing)throw Error(message);
      if(status==='invalid')throw Error('Cannot recover an unreadable mesh draft.');
      const {plateId,plateName,owner}=fresh(own());
      return persist({...draft,plateId,plateName,owner,source:null,target:null});
    },
    clear(){
      const row=own();
      if(!read().competing)save(row,undefined);
      pending.delete(row.document.id);
    },
    commit(kind,{ids,pose,color}={}){
      const row=own(),draft=editable(),{vertices,faces,target}=draft;
      completeStrip(draft);
      const mesh={vertices,faces};
      let id;
      if(kind==='place')id=workshop.placeMesh(draft.name.trim(),mesh,pose,color,row);
      else{
        if(kind!=='mesh'&&kind!=='detail')throw Error('Choose a mesh operation.');
        const use=ids?.length?ids:target?[target.placement]:[];
        const {placement}=selected(row.document,use);
        if(target&&target.placement!==placement)throw Error('Selection differs from the saved mesh target. Set the target explicitly.');
        id=kind==='mesh'?workshop.replaceMesh(use,mesh,row):workshop.attachDetail(use,mesh,row);
      }
      pending.delete(row.document.id);
      return id;
    }
  };
}
