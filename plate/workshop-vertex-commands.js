import {drawVertexGrid} from './editor-vertex-panel.js';

const planes=[['0,2','X / Z · plan'],['0,1','X / height · front'],['2,1','Z / height · side']];
const axes=['x','y','z'],labels=['Local X','Local height','Local Z'];
const faceLabel=(d,n)=>'Face '+(n+1)+' · '+d.faces[n].map(i=>i+1).join(' → ');

export function vertexDraftLabel(workshop){
  const {draft,status,mismatch,undoDepth,redoDepth}=workshop.vertexDraft.read();
  if(mismatch)return 'Review mesh draft';
  if(status==='memory')return 'Mesh draft · memory only';
  if(status==='empty'&&(undoDepth||redoDepth))return 'Vertex construction · history';
  return status==='empty'?'Vertex construction':'Resume mesh · '+draft.vertices.length+' vertices';
}

export function openVertexCommands(ctx,{workshop,changed,pose,back,done,ids=[],browser=window}){
  const doc=workshop.document,store=workshop.vertexDraft;
  const current=()=>doc===workshop.document;
  const key=(id,label,run,disabled=false)=>({id,label,disabled,run:()=>{
    if(!current())return back();
    run();
  }});
  function refresh(run,after=show){
    return ()=>{run();after();};
  }
  function confirm(title,action,run,after=show){
    ctx.show({id:'workshop-draft-confirm',title,back:after,description:store.read().message,
      items:[key('cancel','Keep draft',after),key('confirm',action,refresh(run,after))]});
  }
  function edit(label,initial,patch,validate,after=show){
    let value=initial,visit;
    function write(text){
      if(!current()||!visit()||value===text)return;
      const state=store.set(patch(text));
      value=text;
      if(state.status==='memory')ctx.toast(state.message);
    }
    ctx.edit(label,initial,text=>{
      if(!visit())return;
      if(!current())return back();
      write(text);
      validate?.(text);
      after();
    },after,undefined,write);
    visit=ctx.currentVisit();
  }
  function vertices(offset=0,after=show){
    const d=store.read().draft;
    const items=d.vertices.slice(offset,offset+10).map((v,i)=>{
      const n=offset+i;
      return {...key('vertex-'+n,(n+1)+' · '+v.join(', '),refresh(()=>store.select(n),after)),pressed:n===d.selected};
    });
    if(offset)items.push(key('previous','Previous',()=>vertices(offset-10,after)));
    if(offset+10<d.vertices.length)items.push(key('next','Next',()=>vertices(offset+10,after)));
    ctx.show({id:'workshop-draft-vertices',title:'Draft vertices · X height Z',items,back:after});
  }
  function faces(offset){
    const d=store.read().draft;
    const items=d.faces.slice(offset,offset+10).map((f,i)=>{
      const n=offset+i;
      return {...key('face-'+n,faceLabel(d,n),refresh(()=>store.selectFace(n),topology)),pressed:n===d.selectedFace};
    });
    if(offset)items.push(key('previous','Previous',()=>faces(offset-10)));
    if(offset+10<d.faces.length)items.push(key('next','Next',()=>faces(offset+10)));
    ctx.show({id:'workshop-draft-faces',title:'Draft faces · vertex order',items,back:topology});
  }
  function topology(){
    if(!current())return back();
    const {draft:d,message}=store.read(),n=d.selectedFace,v=d.selected;
    const count=d.faces.filter(f=>f.includes(v)).length;
    const lines=[message,d.vertices.length+' vertices · '+d.faces.length+' faces',
      v===null?'No vertex selected':'Vertex '+(v+1)+' · '+d.vertices[v].join(' ')+' · '+count+' incident faces',
      'New loose point · '+d.coordinates.join(' '),
      'Face order sets winding. Creating a face ends the active strip.'];
    if(n!==null){
      lines.push(faceLabel(d,n),...d.faces[n].map(i=>(i+1)+' · '+d.vertices[i].join(' ')));
    }
    ctx.show({id:'workshop-draft-topology',title:'Faces and vertices',description:lines.join('\n'),back:show,items:[
      key('select-face','Select face',()=>faces(10*Math.floor((n??0)/10)),!d.faces.length),
      key('remove-face','Delete selected face',()=>confirm('Delete '+faceLabel(d,n)+' and keep vertices?',
        'Delete face',()=>store.removeFace(),topology),n===null),
      key('add-loose','Add loose vertex',refresh(()=>store.addLoose(),topology)),
      key('select-vertex','Select vertex',()=>vertices(10*Math.floor((v??0)/10),topology),!d.vertices.length),
      key('remove-vertex','Remove selected vertex',()=>confirm('Remove vertex '+(v+1)+' and '+count+' incident faces? Renumber remaining vertices.',
        'Remove vertex',()=>store.removeVertex(),topology),v===null),
      key('create-face','Create face · '+(d.faceInput||'vertex numbers'),()=>edit('Vertex numbers in winding order · e.g. 1 2 3',
        d.faceInput,faceInput=>({faceInput}),()=>store.addFace(),topology),d.vertices.length<3),
      key('clear-face-input','Clear pending face numbers',refresh(()=>store.set({faceInput:''}),topology),!d.faceInput),
      key('done','Done',show)
    ]});
  }
  function drawingPlane(){
    const {plane}=store.read().draft;
    ctx.show({id:'workshop-draft-plane',title:'Drawing plane',back:show,
      items:planes.map(([value,label],i)=>({...key('plane-'+i,label,refresh(()=>store.set({plane:value}))),pressed:plane===value}))});
  }
  function load(kind){
    const action=()=>store.load(ids,kind);
    if(store.read().status==='empty')return refresh(action)();
    confirm('Replace unfinished work with selected '+(kind==='mesh'?'base':'detail')+'?','Replace draft',action);
  }
  function commit(){
    const {draft:d,message}=store.read(),at=pose();
    const target=d.target?.placement??ids[0];
    const different=ids.length>0&&ids[0]!==target;
    const apply=kind=>()=>{
      const id=store.commit(kind,{pose:at,color:0x6fe2cb,ids});
      changed();
      done(id);
    };
    ctx.show({id:'workshop-draft-commit',title:'Commit mesh · '+d.name,back:show,
      description:[message,'New placement · X height Z · '+[at.x,at.y,at.z].join(' '),
        different?'Selection differs from the saved target. Set the target explicitly before updating.':
        target?'Target · '+target:'Select a placed mesh to update a base or attach detail.'].join('\n'),
      items:[key('place','Place physical mesh',apply('place')),
        key('base','Update target base',apply('mesh'),!target||different),
        key('detail','Attach ReShade detail',apply('detail'),!target||different),
        key('cancel','Keep editing',show)]});
  }
  function show(){
    if(!current())return back();
    const {draft:d,message,status,mismatch,hasSaved,competing,undoDepth,redoDepth}=store.read();
    const canvas=browser.document?.createElement('canvas');
    if(canvas?.getContext){
      canvas.setAttribute('aria-label','Draft mesh · highlighted vertex, selected face and active strip edge');
      if(canvas.style)canvas.style.cssText='max-width:100%;height:auto;display:block';
      drawVertexGrid(canvas,d);
    }
    const lines=[message,doc.name+' · '+(d.name||'Unnamed mesh'),
      d.vertices.length+' vertices · '+d.faces.length+' triangles · '+d.strip.length+' in strip',
      'X height Z · '+d.coordinates.map(v=>v||'…').join(' ')+' · Selected '+(d.selected===null?'—':d.selected+1),
      planes.find(([value])=>value===d.plane)[1]+' · Grid '+(d.grid||'…')];
    if(d.source)lines.push('Source '+(d.source.kind==='mesh'?'base':'detail')+' · '+d.source.placement);
    if(d.target)lines.push('Target · '+d.target.placement);
    if(d.selectedFace!==null)lines.push(faceLabel(d,d.selectedFace));
    if(d.faceInput)lines.push('Pending face · '+d.faceInput);
    if(undoDepth||redoDepth)lines.push('Draft history · '+undoDepth+' undo · '+redoDepth+' redo · '+store.historyLimit+' steps maximum');
    const items=[];
    if(status==='memory'){
      if(!mismatch)items.push(key('retry','Retry draft save',refresh(()=>store.retry())));
      if(hasSaved)items.push(key('restore','Restore saved draft',()=>confirm('Discard memory-only edits?','Restore saved',()=>store.restore())));
    }
    if(mismatch){
      if(status!=='invalid'&&!competing)items.push(key('recover','Recover as new mesh',()=>
        confirm('Keep construction and detach old placement links?','Recover draft',()=>store.recover())));
    }else{
      items.push(...axes.map((axis,i)=>key('coord-'+axis,labels[i]+' · '+(d.coordinates[i]||'…'),()=>
        edit(labels[i],d.coordinates[i],text=>({coordinates:d.coordinates.map((v,j)=>j===i?text:v)})))),
        key('add','Add vertex',refresh(()=>store.add())),
        key('select-vertex','Select vertex',()=>vertices(10*Math.floor((d.selected??0)/10)),!d.vertices.length),
        key('move-vertex','Move draft vertex',refresh(()=>store.move()),d.selected===null),
        key('topology','Faces and vertices',topology),
        key('draft-undo','Undo construction',refresh(()=>store.undo()),!undoDepth),
        key('draft-redo','Redo construction',refresh(()=>store.redo()),!redoDepth),
        key('strip','Start another strip',refresh(()=>store.startStrip()),!d.strip.length),
        key('name','Mesh name',()=>edit('Mesh name',d.name,name=>({name}))),
        key('plane','Drawing plane',drawingPlane),
        key('grid','Grid spacing',()=>edit('Grid spacing · 1–4096',d.grid,grid=>({grid}),text=>{
          if(!/^\d+$/.test(text)||Number(text)<1||Number(text)>4096)throw Error('Enter grid spacing from 1 to 4096.');
        })),
        key('commit','Commit mesh',commit,!d.vertices.length));
      if(ids.length===1){
        const p=doc.placements.find(p=>p.id===ids[0]),parts=doc.items.find(i=>i.id===p?.item)?.parts;
        if(parts?.length===1&&parts[0].mesh){
          lines.push('Selected placement · '+p.id);
          items.push(key('load-base','Load selected base',()=>load('mesh')),
            key('load-detail','Load selected detail',()=>load('detail'),!parts[0].detail),
            key('target','Set selected target',refresh(()=>store.target(ids))));
        }
      }else lines.push('Load a base or detail from Edit placements → Vertex construction.');
    }
    if(status!=='empty'&&!mismatch)items.push(key('clear','Clear draft',()=>confirm('Clear unfinished mesh and retain construction history?','Clear draft',()=>store.clear())));
    if(!(competing&&hasSaved)&&(mismatch||undoDepth||redoDepth))items.push(key('discard','Discard draft and history',()=>
      confirm('Permanently delete the mesh draft and construction history?','Delete permanently',()=>store.discard())));
    items.push(key('done','Done',back));
    ctx.show({id:'workshop-vertices',title:'Vertex construction',description:lines.join('\n'),
      content:canvas?.getContext?canvas:undefined,back,items});
  }
  show();
}
