import {atlasCommands} from './rat-course/atlas/workshop.js';
import {readWorkshopPackage,workshopFileLimit} from './workshop-package.js';
import {expandWorkshopParts} from './workshop-parts.js';
import {court} from './arcade-court.js';
import {colorParts,primitiveDimensions} from './plate-workshop.js';
import {phoneAtlasLimit} from './phone-atlas-import.js';
import {diagnosePlate,meshError,repairPlate} from './workshop-diagnostics.js';
import {assemblyPivot} from './workshop-assembly.js';
import {selectionBounds,regionSelection,selectionCost,displayCost} from './workshop-selection.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});
const pageSize=10;
const poseText=p=>[p.x,p.y,p.z,p.turn].join(' ');
const hex=n=>n.toString(16).padStart(6,'0');

function color(text){
  if(!/^#?[0-9a-f]{6}$/i.test(text.trim()))throw Error('Enter six hex digits.');
  return Number.parseInt(text.trim().replace(/^#/,''),16);
}

function coordinates(text,count){
  const fields=text.trim().split(/[ ,]+/);
  if(fields.length!==count||!fields.every(value=>/^-?\d+$/.test(value)))
    throw Error('Enter '+count+' integers separated by spaces.');
  return fields.map(Number);
}

function readPose(text){
  const [x,y,z,turn]=coordinates(text,4);
  if([x,y,z].some(n=>Math.abs(n)>2**25))throw Error('Coordinates must stay within ±33554432.');
  if(turn<0||turn>3)throw Error('Enter zero to three quarter-turns.');
  return {x,y,z,turn};
}

export function openWorkshopCommands(feature,{workshop,changed,actor,advanced,lock=run=>run(),frameSelection,restoreSelectionView,openVertexCommands,vertexDraftLabel,meshPreview,browser=globalThis}){
  if(feature.atlas)return atlasCommands(feature,{workshop,changed,lock,frameSelection});
  // Check the same keyboard visit again after waiting for a writer. Pickers,
  // exports, the revision panel and the camera own their own transitions.
  const separate=new Set(['import','atlas','export','original','save-copy','tools','revisions','view','frame','restore-view']);
  function commit(current,run){
    const doc=workshop.document;
    return lock(()=>{
      if(!current() || !checkDocument(doc))return;
      const before=workshop.alternatives.length;
      try{
        const result=run();
        if(workshop.alternatives.length<=before)return result;
      }catch(error){if(workshop.alternatives.length<=before)throw error;}
      home('Both versions saved locally. Review the plate revisions.');
    });
  }
  const ctx={...feature,
    show(page){
      let current;
      const items=page.items.map(item=>!item.run?item:{...item,run:()=>{
        if(!current?.())return;
        return separate.has(item.id)?item.run():commit(current,item.run);
      }});
      feature.show({...page,items});current=feature.currentVisit();
    },
    edit(label,initial,submit,back,close,onInput){
      let current;
      const guard=run=>value=>current?.()&&commit(current,()=>run(value));
      feature.edit(label,initial,guard(submit),back,close,onInput&&guard(onInput));
      current=feature.currentVisit();
    }
  };
  ctx.releaseInputs?.();
  const pivots=new Map();
  let request=0;
  // A background library read can replace a previously clean local document.
  // Never apply a selection or confirmation to a newer document.
  function checkDocument(doc){
    if(doc===workshop.document)return true;
    home('Plate changed. Review the current draft before editing.');
    return false;
  }
  function download(text,suffix=''){
    const link=browser.document.createElement('a');
    const url=browser.URL.createObjectURL(new Blob([text],{type:'application/json'}));
    try{
      link.href=url;
      link.download=workshop.document.id+suffix+'.plate.json';
      link.click();
    }finally{browser.setTimeout(()=>browser.URL.revokeObjectURL(url),10000);}
  }
  function historyKeys(ids){
    const doc=workshop.document;
    return ['undo','redo'].map(action=>{
      const depth=action==='undo'?workshop.undoDepth:workshop.redoDepth;
      const label=action==='undo'?'Undo':'Redo';
      return key(action,label+' · '+depth,()=>{
        if(!checkDocument(doc))return;
        workshop[action]();
        changed();
        const remaining=ids?.filter(id=>workshop.document.placements.some(row=>row.id===id));
        if(remaining?.length)editSelection(remaining);
        else home(label+' complete');
      },!depth);
    });
  }
  function finish(note){
    changed();
    home(note);
  }
  function importFile(atlas=false){
    const visit=ctx.currentVisit(),serial=++request;
    const current=()=>serial===request&&visit();
    const picker=browser.document.createElement('input');
    picker.type='file';
    picker.accept='.json,application/json';
    picker.onchange=async()=>{
      try{
        const file=picker.files?.[0];
        if(!file||!current())return;
        if(atlas&&file.size>phoneAtlasLimit)throw Error('Choose an Android Atlas mesh up to 256 KiB.');
        if(file.size>workshopFileLimit)throw Error('Choose a workshop plate file up to 8 MiB.');
        const text=await file.text();
        if(!current())return;
        if(atlas){
          return await commit(current,()=>{
            const doc=workshop.importPhoneAtlas(text);
            finish('Atlas mesh saved · '+doc.name);
          });
        }
        await importText(text,text,current);
      }catch(error){if(current())ctx.toast(error.message);}
    };
    picker.click();
    async function importText(text,original,current=ctx.currentVisit()){
      try{
        // A preflight must keep all currently projected templates available.
        const {document}=readWorkshopPackage(text);
        const terrain=parts=>parts.filter(p=>p.asset.startsWith('terrain/')).map(p=>p.asset.slice(8));
        const incoming=terrain(expandWorkshopParts(document));
        if(incoming.length){
          const {prepareSavedTerrain}=await import('./courtyard-stream.js');
          await prepareSavedTerrain(incoming);
          if(!current())return;
        }
        await commit(current,()=>{
          const result=workshop.importPlate(text);
          if(result.status==='conflict')return resolveConflict(result,text);
          finish(result.status==='unchanged'?'Already saved locally':text===original?'Plate imported':'Corrected copy imported');
        });
      }catch(error){
        if(!current())return;
        let packet;
        try{packet=JSON.parse(text);}catch{throw error;}
        if(packet?.format!=='max-workshop-plate'||packet.version!==1||!packet.document||typeof packet.document!=='object')throw error;
        let issue=diagnosePlate(packet.document);
        if(!issue&&error.message.startsWith('Missing workshop asset ')){
          for(const [i,item] of packet.document.items.entries()){
            const j=item.parts.findIndex(p=>'Missing workshop asset '+p.asset+'.'===error.message);
            if(j<0)continue;
            const path=['items',i,'parts',j,'asset'];
            issue={path,message:path.join('.')+' · '+error.message};break;
          }
        }
        if(!issue)throw error;
        // Validation edits the private copy. Only the final import enters the
        // writer lock, after preflight and a second visit check.
        const repair={...ctx,edit(label,value,submit,back){
          let visit;
          feature.edit(label,value,input=>visit?.()&&submit(input),back);
          visit=feature.currentVisit();
        }};
        repairPlate(repair,{text:original,packet,issue,download,retry:importText,back:home,key});
      }
    }
  }
  function resolveConflict({document,local,shared},text){
    const keep=()=>home('Existing work kept');
    ctx.show({id:'workshop-conflict',title:'Plate ID already in use',back:keep,
      description:document.id+' · Incoming “'+document.name+'” · Existing “'+(local?.name??shared)+'”. Replacement clears the local edit history.',
      items:[
        key('keep','Keep existing',keep),
        key('fork','Fork with new plate ID',()=>{workshop.importPlate(text,'fork');finish('Local fork created');}),
        key('replace','Replace local draft',()=>{
          if(!workshop.documents.includes(local))return home('Draft changed. Select the file again.');
          workshop.importPlate(text,'replace');finish('Local draft replaced');
        },!local)
      ]});
  }

  function choices(id,title,rows,build,offset,back,extra=[],description=''){
    offset=Math.min(offset,Math.max(0,Math.floor((rows.length-1)/pageSize)*pageSize));
    const open=next=>choices(id,title,rows,build,next,back,extra,description);
    const actions=typeof extra==='function'?extra(offset):extra;
    const items=[...actions,...rows.slice(offset,offset+pageSize).map((row,i)=>build(row,offset+i,offset))];
    if(offset)items.push(key('previous','Previous',()=>open(offset-pageSize)));
    if(offset+pageSize<rows.length)items.push(key('next','Next',()=>open(offset+pageSize)));
    const range=rows.length>pageSize?(offset+1)+'–'+Math.min(offset+pageSize,rows.length)+' of '+rows.length:'';
    ctx.show({id,title,back,description:[description,range].filter(Boolean).join(' · '),items});
  }
  function choose(){
    choices('workshop-plates','Local plates',workshop.documents,doc=>
      key('plate-'+doc.id,doc.name+' · '+doc.id,()=>{workshop.select(doc.id);home();}),0,home);
  }
  function localItems(offset=0){
    const doc=workshop.document;
    choices('workshop-library','Local item definitions',doc.items,(item,i,start)=>
      key('local-'+item.id,item.name+' · '+item.id,()=>{if(checkDocument(doc))inspectItem(item.id,start);}),
    offset,home,[],doc.items.length+'/256 stored definitions · Unplaced items remain available until explicit removal.');
  }
  function inspectItem(id,start=0){
    const doc=workshop.document;
    const {item,count,undo,redo,draft,source}=workshop.inspectItem(id);
    const back=()=>localItems(start),again=()=>inspectItem(id,start);
    const summary=[item.id+' · '+item.parts.length+' parts · '+count+' placements',
      'References · '+undo+' Undo states · '+redo+' Redo states'+(draft?' · mesh draft':''),
      source&&'Source · '+source.plate+' · revision '+source.revision+' · '+source.signature,
      source?.anchor&&'Anchor X H Z · '+source.anchor.join(' '),
      source?.offset&&'Offset X H Z · '+source.offset.join(' ')].filter(Boolean).join('\n');
    ctx.show({id:'workshop-definition',title:item.name,back,description:summary,items:[
      key('place','Place item',()=>{if(checkDocument(doc))configure({...item,id:doc.id+'/'+id},again);}),
      key('rename','Rename item',()=>ctx.edit('Local item name',item.name,name=>{
        if(!checkDocument(doc))return;
        workshop.renameItem(id,name);changed();again();
      },again)),
      key('source','Source references',()=>choices('workshop-sources','Source placements',source.refs,
        ref=>key('source-'+ref.placement,ref.placement+' · '+ref.item,again),0,again,[],summary),!source),
      key('remove','Remove definition',()=>ctx.show({id:'workshop-remove-item',title:'Remove '+item.name+'?',description:summary,
        back:again,items:[key('keep','Keep item',again),key('confirm','Remove item',()=>{
          if(!checkDocument(doc))return;
          workshop.removeItem(id);changed();back();
        })]}),Boolean(count||undo||redo||draft))
    ]});
  }
  function construction(ids=[],back=home){
    const doc=workshop.document;
    return key('vertex-draft',ids.length?'Vertex construction':vertexDraftLabel(workshop),()=>{
      if(doc!==workshop.document)return home('Plate changed. Reopen vertex construction.');
      openVertexCommands(ctx,{workshop,browser,changed,ids,pose,back,done:id=>editSelection([id])});
    });
  }
  function pose(){
    const player=actor();
    return {x:Math.round(player.x),y:Math.round(court.floor-player.y),z:Math.round(player.z),turn:0};
  }
  function place(filter='',offset=0){
    const rows=workshop.entries().filter(row=>[row.group,row.name,row.id].join(' ').toLowerCase().includes(filter));
    choices('workshop-place','Piece library',rows,(row,i,start)=>
      key('piece-'+i,row.name+' · '+row.group,()=>configure(row,()=>place(filter,start))),offset,home,start=>[
        key('find','Find a piece',()=>ctx.edit('Piece name or group',filter,text=>place(text.trim().toLowerCase()),()=>place(filter,start))),
        key('reset','Clear search',()=>place(),!filter),
        key('mesh','New triangle mesh',()=>{
          const id=workshop.placeMesh('Triangle',{vertices:[[0,0,0],[80,0,0],[0,0,80]],faces:[[0,1,2]]},pose(),0x637b8a);
          changed();editSelection([id]);
        }),
        key('delivery','Delivery exercise',()=>configure(null,()=>place(filter,start)))
      ],rows.length+' library entries · '+(filter||'All groups'));
  }
  function configure(entry,back){
    const doc=workshop.document;
    // Only library primitives offer size and base color before placement.
    // Keep authored items, grouped parts and the shared catalog immutable.
    const primitive=entry?.id.startsWith('shape/')?{...entry.parts[0]}:null;
    let at=pose(),tint=0x6fe2cb,tinted=false;
    const field=(id,label,title,value,set)=>key(id,label,()=>ctx.edit(title,value,text=>{set(text);show();},show));
    function commit(){
      if(!checkDocument(doc))return;
      let id;
      if(entry){
        const parts=primitive?[primitive]:entry.parts;
        id=workshop.place({...entry,parts:tinted?colorParts(parts,tint):parts},at);
      }else id=workshop.placeDeliveryExercise(at).dropId;
      changed();editSelection([id]);
    }
    function show(){
      const items=[
        field('pose','Coordinates and turn','X height Z quarter-turns (0–3)',poseText(at),text=>{at=readPose(text);}),
        key('avatar','Use avatar position',()=>{at={...pose(),turn:at.turn};show();}),
        key('turn','Rotate 90°',()=>{at.turn=(at.turn+1)%4;show();})
      ];
      const lines=[doc.name+' · X height Z · '+[at.x,at.y,at.z].join(' ')+' · '+at.turn*90+'°'];
      if(primitive){
        lines.push('Width × height × depth · '+primitive.size.join(' × ')+' · Base #'+hex(primitive.color));
        items.push(field('size','Dimensions','Width height depth (1–65536)',primitive.size.join(' '),text=>{
          const size=coordinates(text,3);
          if(size.some(n=>n<1||n>65536))throw Error('Dimensions must be between 1 and 65536.');
          primitive.size=size;
        }));
        if(primitive.rise){
          lines.push('Rise along X and Z · '+primitive.rise.join(' '));
          items.push(field('rise','Ramp rise','Rise along X and Z (±65536)',primitive.rise.join(' '),text=>{
            const rise=coordinates(text,2);
            if(rise.some(n=>Math.abs(n)>65536))throw Error('Ramp rise must stay within ±65536.');
            primitive.rise=rise;
          }));
        }
        items.push(field('base','Base color','Base color · six hex digits',hex(primitive.color),text=>{primitive.color=color(text);}));
      }
      if(entry){
        lines.push((entry.parts.length===1?'1 part':entry.parts.length+' parts')+' · '+(tinted?'Tint #'+hex(tint):'Original colors'));
        items.push(field('tint','Set tint','Tint · six hex digits',hex(tint),text=>{tint=color(text);tinted=true;}),
          {...key('use-tint',tinted?'Disable tint':'Enable tint',()=>{tinted=!tinted;show();}),pressed:tinted});
      }else lines.push('Place a practice house and select the porch drop point.');
      items.push(key('place',entry?'Place piece':'Place exercise',commit),key('cancel','Cancel',back));
      ctx.show({id:'workshop-placement',title:entry?.name??'Delivery exercise',back,description:lines.join('\n'),items});
    }
    show();
  }
  function select(ids=[],offset=0){
    const doc=workshop.document;
    const selected=new Set(ids);
    const sources=new Set(doc.placements.filter(p=>selected.has(p.id)).map(p=>p.item));
    function add(matches){
      if(checkDocument(doc))select([...new Set([...ids,...matches])],offset);
    }
    function region(contained){
      ctx.edit((contained?'Contained':'Intersecting')+' bounds · min X H Z · max X H Z','0 0 0 100 100 100',text=>{
        const values=coordinates(text,6);
        add(regionSelection(doc,values.slice(0,3),values.slice(3),contained));
      },()=>select(ids,offset));
    }
    const toggle=(id,start)=>{
      if(!checkDocument(doc))return;
      if(selected.has(id))selected.delete(id);else selected.add(id);
      select([...selected],start);
    };
    choices('workshop-select','Select placements',doc.placements,(p,i,start)=>{
      const name=doc.items.find(item=>item.id===p.item).name;
      const pressed=selected.has(p.id);
      return {...key('instance-'+p.id,(pressed?'✓ ':'')+(i+1)+'. '+name+' · '+poseText(p),
        ()=>toggle(p.id,start)),pressed};
    },offset,home,start=>[
      // Disabled commands lose their slot. Keep Edit in place while toggling.
      key('edit','Edit selection',()=>{
        if(!ids.length)throw Error('Select at least one placement.');
        if(checkDocument(doc))editSelection(ids,start);
      }),
      key('all','Select entire plate',()=>{if(checkDocument(doc))select(doc.placements.map(p=>p.id),start);}),
      key('clear','Clear selection',()=>select([],start)),
      key('shared','Add matching items',()=>{
        if(!sources.size)throw Error('Select a source placement first.');
        add(doc.placements.filter(p=>sources.has(p.item)).map(p=>p.id));
      }),
      key('intersect','Add intersecting',()=>region(false)),
      key('contain','Add contained',()=>region(true))
    ],ids.length+' selected · X height Z quarter-turns');
  }
  function meshEditor(id,part,detail=false,plane=0,doc=workshop.document){
    const source=detail?(part.detail??part.mesh):part.mesh;
    const reopen=()=>meshEditor(id,part,detail,plane,doc);
    const back=()=>detail?meshEditor(id,part,false,plane,doc):editSelection([id]);
    const item=doc.placements.find(p=>p.id===id)?.item;
    const path=['items',doc.items.findIndex(i=>i.id===item),'parts',0,detail?'detail':'mesh'];
    function triples(text,field){
      return text.split('/').map((row,i)=>{
        try{return coordinates(row,3);}
        catch(error){throw Error([...path,field,i].join('.')+' · '+error.message);}
      });
    }
    function saveMesh(mesh){
      if(!checkDocument(doc))return;
      try{
        if(detail)workshop.attachDetail([id],mesh);
        else workshop.replaceMesh([id],mesh);
      }catch(error){
        const issue=meshError(mesh,path);
        if(issue)throw Error(issue.message);
        throw error;
      }
      changed();editSelection([id]);
    }
    function editMesh(field,values){
      ctx.edit(field==='vertices'?'Vertices · X height Z, separated by /':'Faces · three zero-based indices, separated by /',
        values.map(row=>row.join(' ')).join(' / '),text=>{
          const mesh={...source,[field]:triples(text,field)};
          saveMesh(mesh);
        },reopen);
    }
    const {content,caption}=meshPreview(browser.document,source,plane);
    ctx.show({id:'workshop-mesh',title:detail?'Detail mesh':'Physical mesh',back,
      content,description:caption+' · '+source.vertices.length+' vertices · '+source.faces.length+
        ' faces · '+(detail&&!part.detail?'Starting from the base. ':'')+'Match physical and detail bounds.'+
        (part.size?'\nStored dimensions · '+part.size.join(' × ')+(part.rise?' · Rise X Z '+part.rise.join(' '):''):''),
      items:[
        key('plane','Change drawing plane',()=>meshEditor(id,part,detail,(plane+1)%3,doc)),
        key('transform-pair','Transform base and detail',()=>{
          ctx.edit('Signed scale X H Z · divisor · turn 0–3 · offset X H Z','1 1 1 1 0 0 0 0',text=>{
            if(!checkDocument(doc))return;
            const [x,y,z,divisor,turn,...offset]=coordinates(text,8);
            workshop.transformMesh([id],{scale:[x,y,z],divisor,turn,offset});
            changed();editSelection([id]);
          },reopen);
        },detail),
        key('vertices','Edit vertices',()=>editMesh('vertices',source.vertices)),
        key('faces','Edit triangles',()=>editMesh('faces',source.faces)),
        key('topology','Edit vertices and faces',()=>{
          const list=rows=>rows.map(row=>row.join(' ')).join(' / ');
          ctx.edit('Vertices / … then | then triangles / …',list(source.vertices)+' | '+list(source.faces),text=>{
            const fields=text.split('|');
            if(fields.length!==2)throw Error('Separate vertices and triangles with a vertical bar.');
            saveMesh({vertices:triples(fields[0],'vertices'),faces:triples(fields[1],'faces')});
          },reopen);
        }),
        key('detail','Edit detail mesh',()=>meshEditor(id,part,true,plane,doc),detail)
      ]});
  }
  function editSelection(ids,offset=0,note=''){
    const doc=workshop.document,selected=new Set(ids);
    const placements=doc.placements.filter(row=>selected.has(row.id)),base=placements[0];
    if(!base||placements.length!==ids.length)return home('Selection changed');
    const {name,parts}=doc.items.find(item=>item.id===base.item);
    const back=()=>select(ids,offset),refresh=()=>editSelection(ids,offset);
    function update(edit,summary){
      if(!checkDocument(doc))return;
      const result=edit();
      changed();
      editSelection(typeof result==='string'?[result]:Array.isArray(result)?result:ids,offset,summary?.());
    }
    const dimensions=ids.length===1?primitiveDimensions(parts):null;
    function resize(){
      const {size,rise}=dimensions,values=[...size,...(rise??[])];
      const label='Width height depth (1–65536)'+(rise?' · Rise X Z (±65536)':'');
      ctx.edit(label,values.join(' '),text=>{
        const next=coordinates(text,values.length);
        if(next.every((n,i)=>n===values[i]))return refresh();
        update(()=>workshop.resize(ids,next.slice(0,3),rise?next.slice(3):undefined));
      },refresh);
    }
    const saved=pivots.get(doc.id),choice=typeof saved==='string'&&!selected.has(saved)?undefined:saved;
    const anchor=assemblyPivot(doc,ids,choice);
    function align(axis='x'){
      const apply=mode=>{
        let snapped;
        update(()=>{snapped=workshop.arrange(ids,axis,mode);},()=>snapped+' offsets rounded to the nearest grid point');
      };
      ctx.show({id:'workshop-align',title:'Align and distribute',back:assembly,
        description:'Align to the selected physical envelope. Distribution keeps the two outer centers fixed. Half steps round toward positive coordinates.',
        items:[
          ...['x','y','z'].map((a,i)=>({...key('axis-'+a,['X','Height','Z'][i],()=>align(a)),pressed:a===axis})),
          key('min','Align minimum',()=>apply('min')),key('center','Align center',()=>apply('center')),
          key('max','Align maximum',()=>apply('max')),key('distribute','Distribute centers',()=>apply('distribute'),ids.length<3)
        ]});
    }
    const pivot='Pivot · '+(anchor.id?(doc.placements.indexOf(anchor)+1)+'. '+doc.items.find(i=>i.id===anchor.item).name:'Fixed')+
      ' · X height Z quarter-turns · '+poseText(anchor);
    function assembly(){
      const choosePivot=value=>{
        if(!checkDocument(doc))return;
        assemblyPivot(doc,ids,value);
        pivots.set(doc.id,value);refresh();
      };
      ctx.show({id:'workshop-assembly',title:'Assembly',description:ids.length+' selected · '+pivot+
        '\nArray counts include the original. Use a height step for stairs. Duplicate rotates around the pivot before translation.',
        back:refresh,items:[
          key('duplicate','Duplicate with offset',()=>ctx.edit('Offset X height Z · quarter-turns (0–3)','120 0 0 0',text=>{
            const {x,y,z,turn}=readPose(text);
            update(()=>workshop.duplicate(ids,[x,y,z],turn,choice));
          },assembly)),
          key('array','Row, stairs or grid',()=>ctx.edit('Columns rows · column step X H Z · row step X H Z','3 1 120 0 0 0 0 120',text=>{
            const [width,height,...steps]=coordinates(text,8);
            update(()=>workshop.array(ids,width,height,steps.slice(0,3),steps.slice(3)));
          },assembly)),
          key('pivot-placement','Pivot at placement',()=>choices('workshop-pivot','Select pivot',placements,(p,i)=>
            key('pivot-'+p.id,(doc.placements.indexOf(p)+1)+'. '+doc.items.find(it=>it.id===p.item).name+' · '+poseText(p),
              ()=>choosePivot(p.id)),0,assembly)),
          key('pivot-point','Fixed pivot',()=>ctx.edit('Pivot X height Z',[anchor.x,anchor.y,anchor.z].join(' '),
            text=>choosePivot(coordinates(text,3)),assembly)),
          key('pivot-default','Reset pivot',()=>choosePivot(undefined)),
          key('rotate','Rotate 90°',()=>update(()=>workshop.move(ids,{...anchor,turn:(anchor.turn+1)%4},choice))),
          key('align','Align and distribute',()=>align(),ids.length<2),
          key('extract','Save reusable item',()=>ctx.edit('Library item name','Assembly',name=>
            ctx.edit('Anchor X height Z',[anchor.x,anchor.y,anchor.z].join(' '),text=>{
              if(!checkDocument(doc))return;
              const id=workshop.extract(ids,name,coordinates(text,3));
              changed();inspectItem(id);
            },assembly),assembly)),
          key('copy-to','Copy to plate',()=>{
            const targets=workshop.documents.filter(d=>d.id!==doc.id);
            if(!targets.length)throw Error('Create a second local plate first.');
            choices('workshop-destination','Select destination',targets,d=>key('to-'+d.id,d.name+' · '+d.id,()=>
              ctx.edit('Copy offset X height Z','0 0 0',text=>{
                if(!checkDocument(doc))return;
                if(!workshop.documents.includes(d))return home('Destination changed. Review the destination first.');
                const copies=workshop.copyTo(ids,d.id,coordinates(text,3));
                changed();editSelection(copies,0,'Copied from '+doc.name);
              },assembly)),0,assembly);
          }),
          key('replace','Replace selection',()=>choices('workshop-replace','Replace with local item',doc.items,item=>
            key('replace-'+item.id,item.name+' · '+item.id,()=>update(()=>workshop.replaceInstances(ids,item.id))),
            0,assembly,[],'Preserve all placement IDs, positions and turns.')),
          key('cost','Geometry cost',()=>ctx.show({id:'workshop-cost',title:'Selected geometry',back:assembly,
            description:displayCost(selectionCost(doc,ids)),items:[key('done','Done',assembly)]})),
          key('frame','Frame selection',()=>{
            if(!checkDocument(doc))return;
            if(!frameSelection)throw Error('Authoring camera unavailable.');
            frameSelection(selectionBounds(doc,ids));ctx.returnTo3D();
          },!frameSelection)
        ]});
    }
    const part=parts.length===1?parts[0]:null;
    const geometry=ids.length===1?[dimensions?.size.join(' × '),dimensions?.rise&&'Rise X Z '+dimensions.rise.join(' '),
      part?.color!=null&&'#'+hex(part.color),part?.mesh&&part.mesh.faces.length+' triangles',
      parts.length>1&&parts.length+' parts · Decompile before resizing.'].filter(Boolean).join(' · '):'';
    ctx.show({id:'workshop-adjust',title:'Edit placements',back,
      description:[note,ids.length+' selected · '+pivot,geometry].filter(Boolean).join('\n'),
      items:[
        key('move','Move or rotate',()=>ctx.edit('Pivot · X height Z quarter-turns (0–3)',poseText(anchor),
          text=>update(()=>workshop.move(ids,readPose(text),choice)),refresh)),
        key('assembly','Assembly tools',assembly),
        ...(dimensions?[key('resize',dimensions.rise?'Resize ramp':'Resize piece',resize)]:[]),
        key('tint','Tint selection',()=>ctx.edit('Tint · six hex digits',hex(part?.color??0x6fe2cb),
          text=>update(()=>workshop.recolor(ids,color(text))),refresh)),
        key('reset-tint','Restore original colors',()=>update(()=>workshop.recolor(ids,null))),
        key('selection','Change selection',back),
        key('compile','Compile selection',()=>ctx.edit('Library item name','Group',name=>update(()=>workshop.compile(ids,name)),refresh)),
        key('decompile','Decompile',()=>update(()=>workshop.decompile(ids))),
        key('optimize','Optimize geometry',()=>ctx.edit('Optimized item name','Optimized geometry',name=>{
          const before=selectionCost(doc,ids);
          let optimized;
          update(()=>optimized=workshop.optimize(ids,name.trim()||'Optimized geometry'),()=>{
            const after=selectionCost(workshop.document,[optimized]);
            return (before.instances.vertices-after.instances.vertices)+' base vertices recovered · physical geometry changed\n'+displayCost(after);
          });
        },refresh)),
        key('mesh','Edit mesh',()=>meshEditor(base.id,part,false,0,doc),ids.length!==1||!part?.mesh),
        key('convert-mesh','Convert to mesh',()=>{
          if(!checkDocument(doc))return;
          workshop.convertPrimitive(ids);changed();
          const next=workshop.document,placed=next.placements.find(p=>p.id===base.id);
          meshEditor(base.id,next.items.find(i=>i.id===placed.item).parts[0],false,0,next);
        },ids.length!==1||!['shape/box','shape/ramp'].includes(part?.asset)),
        key('delete','Remove selection',()=>ctx.show({id:'workshop-remove',title:'Remove selection?',back:refresh,
          description:doc.name+' · '+ids.length+' selected · '+pivot,
          items:[key('cancel','Keep selection',refresh),key('remove','Remove',()=>{
            if(checkDocument(doc)){workshop.remove(ids);finish('Placements removed');}
          })]})),
        ...historyKeys(ids),
        ...(ids.length===1&&parts.length===1&&parts[0].mesh?[construction(ids,refresh)]:[]),
        key('done','Done',()=>home())
      ]});
  }
  function home(note=''){
    const doc=workshop.document,cost=workshop.budget();
    ctx.show({id:'workshop',title:'Tectonic plate editor',back:ctx.back,
      description:[note,doc.name,doc.placements.length+' placements',cost.vertices+'/'+cost.limit+' physical vertices',
        cost.polygons+'/'+cost.polygonLimit+' base polygons',cost.detailVertices+' detail vertices',
        (cost.vertices>cost.limit||cost.polygons>cost.polygonLimit)&&'Above target · editing remains available',
        'Undo '+workshop.undoDepth+' · Redo '+workshop.redoDepth+
        ' · Last '+workshop.historyLimit+' edits per plate'].filter(Boolean).join(' · '),
      items:[
        key('choose','Choose local plate',choose),
        key('new','New plate',()=>ctx.edit('Plate name','',name=>{workshop.newPlate(name);home();},home)),
        key('rename','Rename plate',()=>ctx.edit('Plate name',doc.name,name=>{
          if(checkDocument(doc)){workshop.rename(name);finish('Renamed');}
        },home)),
        key('place','Place a piece',()=>place()),
        key('library','Manage local items',()=>localItems(),!doc.items.length),
        construction(),
        key('select','Edit placements',()=>select(),!doc.placements.length),
        ...historyKeys(),
        key('export','Export plate',()=>download(JSON.stringify(workshop.exportPlate()))),
        key('import','Import plate',()=>importFile()),
        key('atlas','Import Atlas mesh',()=>importFile(true)),
        ...(workshop.originalPlate?[key('original','Export imported original',()=>download(workshop.originalPlate,'-original'))]:[]),
        ...(advanced&&workshop.alternatives.length?[key('revisions','Local plate revisions · '+workshop.alternatives.length,advanced)]:[]),
        ...(advanced?[key('tools','Plate tools and sharing',advanced)]:[]),
        key('restore-view','Restore previous view',()=>{
          if(!restoreSelectionView)throw Error('Authoring camera unavailable.');
          restoreSelectionView();ctx.returnTo3D();
        },!restoreSelectionView),
        key('view','Return to 3D',ctx.returnTo3D)
      ]});
  }
  home();
}
