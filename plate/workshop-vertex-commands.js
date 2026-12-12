import {drawVertexGrid} from './editor-vertex-panel.js';

const planes=[['0,2','X / Z · plan'],['0,1','X / height · front'],['2,1','Z / height · side']];
const axes=['x','y','z'],labels=['Local X','Local height','Local Z'];

export function vertexDraftLabel(workshop){
  const {draft,status,mismatch}=workshop.vertexDraft.read();
  if(mismatch)return 'Review mesh draft';
  if(status==='memory')return 'Mesh draft · memory only';
  return status==='empty'?'Vertex construction':'Resume mesh · '+draft.vertices.length+' vertices';
}

export function openVertexCommands(ctx,{workshop,changed,pose,back,done,ids=[],browser=window}){
  const doc=workshop.document,store=workshop.vertexDraft;
  const current=()=>doc===workshop.document;
  const key=(id,label,run,disabled=false)=>({id,label,disabled,run:()=>{
    if(!current())return back();
    run();
  }});
  function refresh(run){
    return ()=>{run();show();};
  }
  function confirm(title,action,run){
    ctx.show({id:'workshop-draft-confirm',title,back:show,description:store.read().message,
      items:[key('cancel','Keep draft',show),key('confirm',action,refresh(run))]});
  }
  function edit(label,initial,patch,validate){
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
      show();
    },show,undefined,write);
    visit=ctx.currentVisit();
  }
  function vertices(offset=0){
    const d=store.read().draft;
    const items=d.vertices.slice(offset,offset+10).map((v,i)=>{
      const n=offset+i;
      return {...key('vertex-'+n,(n+1)+' · '+v.join(', '),refresh(()=>store.select(n))),pressed:n===d.selected};
    });
    if(offset)items.push(key('previous','Previous',()=>vertices(offset-10)));
    if(offset+10<d.vertices.length)items.push(key('next','Next',()=>vertices(offset+10)));
    ctx.show({id:'workshop-draft-vertices',title:'Draft vertices · X height Z',items,back:show});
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
    const {draft:d,message,status,mismatch,hasSaved,competing}=store.read();
    const canvas=browser.document?.createElement('canvas');
    if(canvas?.getContext){
      canvas.setAttribute('aria-label','Draft mesh · highlighted vertex and active strip edge');
      if(canvas.style)canvas.style.cssText='max-width:100%;height:auto;display:block';
      drawVertexGrid(canvas,d);
    }
    const lines=[message,doc.name+' · '+(d.name||'Unnamed mesh'),
      d.vertices.length+' vertices · '+d.faces.length+' triangles · '+d.strip.length+' in strip',
      'X height Z · '+d.coordinates.map(v=>v||'…').join(' ')+' · Selected '+(d.selected===null?'—':d.selected+1),
      planes.find(([value])=>value===d.plane)[1]+' · Grid '+(d.grid||'…')];
    if(d.source)lines.push('Source '+(d.source.kind==='mesh'?'base':'detail')+' · '+d.source.placement);
    if(d.target)lines.push('Target · '+d.target.placement);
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
    if(status!=='empty'&&!(competing&&hasSaved))items.push(key('clear','Clear draft',()=>confirm('Clear unfinished mesh?','Clear draft',()=>store.clear())));
    items.push(key('done','Done',back));
    ctx.show({id:'workshop-vertices',title:'Vertex construction',description:lines.join('\n'),
      content:canvas?.getContext?canvas:undefined,back,items});
  }
  show();
}
