

import {colorParts} from './plate-workshop.js';
import {withWorkshopLock} from './workshop-revisions.js';
import {createVertexPanel} from './editor-vertex-panel.js';
import {COMMUNITY_HANDLE_FEE} from './community-plate-names.js';
import {phoneAtlasLimit} from './phone-atlas-import.js';

export function createWorkshopPanel(workshop,{actor,changed,network,refresh}){
  const panel=document.createElement('section');panel.className='plate-workshop';
  const status=document.createElement('p');status.role='status';
  function el(tag,text=''){const n=document.createElement(tag);n.textContent=text;return n;}
  function section(title){const s=el('fieldset');s.append(el('legend',title));panel.append(s);return s;}
  function field(s,title,n){const label=el('label',title);n.setAttribute('aria-label',title);label.append(n);s.append(label);return n;}
  function input(type,value=''){const n=el('input');n.type=type;n.value=value;return n;}
  function options(select,rows,preserve=select.value){
    select.replaceChildren(...rows.map(([id,label])=>new Option(label,id)));
    if(rows.some(r=>r[0]===preserve))select.value=preserve;
  }
  function action(s,title,run){const b=el('button',title);b.type='button';b.className='panel-option';s.append(b);
    b.onclick=async()=>{b.disabled=true;try{const msg=await run();if(msg)status.textContent=msg;}
      catch(e){status.textContent=e.message||String(e);}finally{b.disabled=false;}};return b;}
  function button(s,title,run,targets){
    return action(s,title,()=>{
      const plateId=workshop.document.id;
      const snapshot=()=>targets().map(id=>[id,workshop.document.placements.find(p=>p.id===id)?.item]);
      const requested=targets && JSON.stringify(snapshot());
      return withWorkshopLock(()=>{
        if(workshop.document.id!==plateId)throw Error('Plate selection changed. Repeat the edit on the intended plate.');
        if(targets && JSON.stringify(snapshot())!==requested)
          throw Error('Placement changed. Review the selection and repeat the edit.');
        const result=run();
        if(workshop.alternatives.length)return 'Both versions saved locally. Review the plate revisions.';
        return result;
      });
    });
  }
  function belt(s){const row=el('div');row.className='workshop-actions';s.append(row);return row;}
  const plate=section('Tectonic plate'),plates=field(plate,'Local plate',el('select')),name=field(plate,'Draft name',input('text'));
  name.maxLength=64;
  const pa=belt(plate);
  const allowance=field(plate,'Base vertex target',input('number'));
  allowance.min=3;allowance.max=65536;
  const polygonAllowance=field(plate,'Base polygon target',input('number'));polygonAllowance.min=1;polygonAllowance.max=65536;
  const ledger=el('p');plate.append(ledger);
  button(pa,'Set plate targets',()=>{workshop.setBudget(allowance.valueAsNumber,polygonAllowance.valueAsNumber);repaint();return 'Plate targets saved.';});
  button(pa,'Create plate',()=>{workshop.newPlate(name.value.trim());repaint();return 'Plate created.';});
  button(pa,'Rename draft',()=>{workshop.rename(name.value.trim());repaint();return 'Draft renamed.';});
  plates.onchange=async()=>{
    const id=plates.value;
    try{await withWorkshopLock(()=>workshop.select(id));changed();repaint();}
    catch(e){plates.value=workshop.document.id;status.textContent=e.message;}
  };
  const review=section('Local plate revisions');
  function drawRevisions(){
    const pending=workshop.alternatives,history=workshop.resolutions;
    review.hidden=!pending.length&&!history.length;
    review.replaceChildren(el('legend','Local plate revisions'));
    function detail(container,label,value){
      const d=el('details'),data=el('pre',value===undefined?'Removed':JSON.stringify(value,null,2));
      data.style.cssText='max-height:14em;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere';
      d.append(el('summary',label),data);container.append(d);
    }
    for(const {id,alternative} of pending){
      const saved=workshop.document,choices={};
      const block=el('div');
      block.append(el('p','Saved draft · '+saved.name+' / Alternative · '+alternative.name));
      review.append(block);
      const {changes}=workshop.compare(id);
      for(const change of changes){
        const line=el('details');
        line.append(el('summary',change.label+(change.conflict?' · choose a version':' · '+change.side)));
        detail(line,'Saved',change.saved);detail(line,'Alternative',change.alternative);
        block.append(line);
        if(change.conflict){
          const side=field(block,change.label,el('select'));
          options(side,[['','Choose a version'],['saved','Saved'],['alternative','Alternative']],'');
          side.onchange=()=>{choices[change.key]=side.value;};
        }
      }
      const choose=use=>()=>{
        if(saved!==workshop.document)throw Error('Plate changed. Review the latest comparison.');
        workshop.resolve(id,use,choices);changed();repaint();
        return 'Local plate revision saved. Shared publication unchanged.';
      };
      const row=belt(block);
      button(row,'Keep saved draft',choose('saved'));
      button(row,'Use alternative',choose('alternative'));
      button(row,'Combine changes',choose('combine'));
    }
    if(history.length){
      const h=el('details');h.append(el('summary','Local revision history · '+history.length));review.append(h);
      for(const r of history.toReversed())detail(h,r.accepted.name+' · '+r.use,r);
    }
  }
  const atlas=section('Android Atlas'),atlasFile=field(atlas,'Local mesh JSON',input('file'));
  atlasFile.accept='.json,application/json';
  action(belt(atlas),'Import local Atlas mesh',async()=>{
    const file=atlasFile.files?.[0];
    if(!file||file.size>phoneAtlasLimit)throw Error('Choose an Android Atlas mesh up to 256 KiB.');
    const text=await file.text(),doc=await withWorkshopLock(()=>workshop.importPhoneAtlas(text));
    changed();repaint();atlasFile.value='';
    if(workshop.alternatives.length)return 'Both versions saved locally. Review the plate revisions.';
    return doc.name+' is saved in the local workshop.';
  });
  const support=section('Whole-plate subscription');
  const destination=field(support,'Support destination',el('select'));
  const target=field(support,'Resource or cause',input('text'));target.maxLength=80;
  const backers=el('p');support.append(backers);
  destination.onchange=()=>{target.parentElement.hidden=destination.value!=='';};
  button(belt(support),'Set whole-plate subscription',()=>{
    workshop.subscribePlate(destination.value||target.value);repaint();return 'Whole-plate subscription saved.';
  });
  const catalog=section('Piece library'),search=field(catalog,'Find pieces',input('search')),assets=field(catalog,'Library piece',el('select'));
  assets.size=5;
  const details=el('details');details.append(el('summary','Shape dimensions and color'));catalog.append(details);
  const dimensionFields=['Width','Height','Depth','Rise along X','Rise along Z'].map(k=>field(details,k,input('number')));
  const tint=field(details,'Base color',input('color'));
  const appearance=el('div');catalog.append(appearance);
  const useTint=field(appearance,'Tint new placements',input('checkbox'));
  const palette=field(appearance,'Tint color',input('color','#6fe2cb'));
  const position=section('Placement'),axes=['X','Height','Z'].map(t=>field(position,t,input('number','0'))),
    turn=field(position,'Rotation',el('select'));
  options(turn,[['0','0°'],['1','90°'],['2','180°'],['3','270°']]);
  const pActions=belt(position);
  function useActor(){const a=actor();[a.x,430-a.y,a.z].forEach((v,i)=>{axes[i].value=Math.round(v);});}
  useActor();
  button(pActions,'Use avatar position',()=>{useActor();return 'Position copied.';});
  function pose(){const [x,y,z]=axes.map(n=>n.valueAsNumber);return {x,y,z,turn:Number(turn.value)};}
  function entry(){return available.find(i=>i.id===assets.value);}
  function shapeForm(){
    const e=entry(),s=e?.id.startsWith('shape/')?e.parts[0]:null;
    details.hidden=!s;if(!s)return;
    const shape=s.asset.slice(6),values=[...s.size,...(s.rise??[0,0])];
    dimensionFields.forEach((n,i)=>{n.value=values[i];n.parentElement.hidden=i>2&&shape!=='ramp';});
    tint.value='#'+s.color.toString(16).padStart(6,'0');
  }
  button(pActions,'Place piece',()=>{
    let e=entry();if(!e)throw Error('Select a library piece.');
    if(e.id.startsWith('shape/')){
      const [w,h,d,rx,rz]=dimensionFields.map(n=>n.valueAsNumber),shape=e.id.slice(6);
      e={...e,parts:[{...e.parts[0],size:[w,h,d],color:parseInt(tint.value.slice(1),16),...(shape==='ramp'?{rise:[rx,rz]}:{})}]};
    }
    if(useTint.checked)e={...e,parts:colorParts(e.parts,parseInt(palette.value.slice(1),16))};
    const id=workshop.place(e,pose());changed();repaint([id]);return e.name+' placed.';
  });
  button(pActions,'Place delivery exercise',()=>{
    const {dropId,dropPose:p}=workshop.placeDeliveryExercise(pose());
    changed();repaint([dropId]);showPlaced();
    return 'Practice house placed. The exact drop point beside the porch bench is selected at X '+p.x+', height '+p.y+', Z '+p.z+'.';
  });
  const objects=section('Placed pieces'),placed=field(objects,'Select one or more placements',el('select'));
  placed.multiple=true;placed.size=5;
  const groupName=field(objects,'Library item name',input('text'));groupName.maxLength=64;
  const edit=belt(objects),selected=()=>Array.from(placed.selectedOptions,o=>o.value);
  function apply(fn,message){const selection=fn();changed();repaint(Array.isArray(selection)?selection:selection?[selection]:[]);return message;}
  const refreshVertices=createVertexPanel(workshop,{section,el,field,input,options,button,belt,pose,selected,apply,
    color:()=>parseInt(palette.value.slice(1),16)});
  button(edit,'Move / rotate',()=>apply(()=>{const ids=selected();workshop.move(ids,pose());return ids;},'Placement updated.'));
  button(edit,'Compile selection',()=>apply(()=>workshop.compile(selected(),groupName.value.trim()),'Reusable item compiled.'));
  button(edit,'Compile entire plate',()=>apply(()=>workshop.compile(workshop.document.placements.map(p=>p.id),groupName.value.trim()),'Whole plate compiled into a reusable item.'));
  button(edit,'Optimize selected geometry',()=>{
    const before=workshop.budget().vertices;
    apply(()=>workshop.optimize(selected(),groupName.value.trim()||'Optimized geometry'));
    return (before-workshop.budget().vertices)+' base vertices recovered.';
  });
  button(edit,'Decompile',()=>apply(()=>workshop.decompile(selected()),'Constituent pieces restored.'));
  button(edit,'Tint selection',()=>apply(()=>workshop.recolor(selected(),parseInt(palette.value.slice(1),16)),'Selection tinted.'));
  button(edit,'Restore original colors',()=>apply(()=>workshop.recolor(selected(),null),'Original colors restored.'));
  button(edit,'Remove selection',()=>apply(()=>workshop.remove(selected()),'Selected placements removed.'));
  button(edit,'Undo last edit',()=>{if(!workshop.canUndo)throw Error('No edit available to undo.');return apply(()=>workshop.undo(),'Last edit undone.');});
  function showPlaced(){
    const p=workshop.document.placements.find(x=>x.id===placed.value);
    if(p){[p.x,p.y,p.z].forEach((v,i)=>axes[i].value=v);turn.value=String(p.turn);}
  }
  placed.onchange=showPlaced;
  const shared=section('Shared World library'),hostStatus=el('p');shared.append(hostStatus);
  const packages=field(shared,'Published plate',el('select')),items=field(shared,'Published item',el('select'));
  const netActions=belt(shared);
  let displayedRevision=0;
  const publishButton=action(netActions,'Publish current plate',async()=>{
    const result=await workshop.publish(network,displayedRevision);
    await refresh();
    return result.name+' published.'+(result.hasLaterEdits?' Later edits are saved on this device.':'');
  });
  action(netActions,'Refresh library',async()=>{await refresh();return 'Shared library refreshed.';});
  const subs=[];
  const community=section('Community map'),title=field(community,'Game title',input('text')),
    handle=field(community,'Plate handle',input('text'));
  title.maxLength=handle.maxLength=64;
  const feeText=COMMUNITY_HANDLE_FEE+' Gravy Glob'+(COMMUNITY_HANDLE_FEE===1?'':'s');
  const register=action(belt(community),'Buy handle · '+feeText,async()=>{
    const row=workshop.published.find(p=>p.id===workshop.document.id);
    if(!row?.owned)throw Error('Publish the current plate first.');
    await network.nameCommunity(row.id,handle.value,title.value,row.community?.revision??0);
    await refresh();return 'Community plate saved.';
  });
  const excerptStatus=el('p');community.append(excerptStatus);
  const endorse=action(belt(community),'Include selected excerpt',async()=>{
    const row=workshop.published.find(p=>p.id===packages.value),itemId=items.value;
    if(!row?.community||!itemId)throw Error('Select a registered plate and a published item.');
    const enabled=!row.community.choices.includes(itemId);
    await network.chooseExcerpt(row.id,itemId,enabled);await refresh();
    return enabled?'Support recorded. This excerpt is in the shared map.':'Support withdrawn.';
  });
  let editingPlate=null;
  function drawCommunity(ownerRow,current){
    const meta=ownerRow?.community,editKey=workshop.document.id+'/'+(meta?.revision??0);
    if(editingPlate!==editKey){handle.value=meta?.handle??'';title.value=meta?.title??'';editingPlate=editKey;}
    register.textContent=!meta?'Buy handle · '+feeText:handle.value.trim()===meta.handle?'Save game title':'Rename handle · '+feeText;
    register.disabled=!network.connected||!ownerRow?.owned;
    const selection=current?.community,item=items.value;
    endorse.disabled=!network.connected||!selection||!item;
    endorse.textContent=selection?.choices.includes(item)?'Withdraw excerpt support':'Include selected excerpt';
    excerptStatus.textContent=selection?selection.title+' · @'+selection.handle+' · '+(new Map(selection.counts).get(item)??0)+' supporting this excerpt.':
      'Choose a registered plate and a published item above to include that excerpt in the shared world.';
  }
  handle.oninput=()=>drawCommunity(workshop.published.find(p=>p.id===workshop.document.id),workshop.published.find(p=>p.id===packages.value));
  function subscription(whole){
    return async()=>{const plateId=packages.value,itemId=whole?'':items.value;if(!plateId||(!whole&&!itemId))throw Error('Select a published item.');
      const enabled=!subscribed(plateId,itemId);await network.subscribe(plateId,itemId,enabled);await refresh();
      return enabled?'Subscription active.':'Subscription removed.';};
  }
  subs.push(action(netActions,'Subscribe to plate',subscription(true)),action(netActions,'Subscribe to item',subscription(false)));
  function subscribed(p,i){return workshop.subscriptions.some(row=>row.plateId===p&&row.itemId===i);}
  function drawShares(){
    const published=workshop.published.find(p=>p.id===workshop.document.id);
    displayedRevision=published?.revision??0;
    publishButton.textContent=published?.owned && displayedRevision!==workshop.revision
      ? 'Publish local draft over shared revision '+displayedRevision : 'Publish current plate';
    options(packages,workshop.published.map(p=>[p.id,p.community?p.community.title+' / @'+p.community.handle:p.name+' · r'+p.revision]));
    const current=workshop.published.find(p=>p.id===packages.value);
    options(items,(current?.items??[]).map(i=>[i.id,i.name]));
    subs[0].textContent=(subscribed(packages.value,'')?'Unsubscribe from':'Subscribe to')+' plate';
    subs[1].textContent=(subscribed(packages.value,items.value)?'Unsubscribe from':'Subscribe to')+' item';
    hostStatus.textContent=network.connected?'Connected to shared World.':'Local editing is active. Join a shared World to publish or subscribe.';
    for(const item of netActions.children)item.disabled=!network.connected;
    drawCommunity(published,current);
  }
  packages.onchange=drawShares;items.onchange=drawShares;
  let available=[];
  function filter(){const q=search.value.toLowerCase().trim(),rows=available.filter(e=>(e.name+' '+e.group+' '+e.id).toLowerCase().includes(q));
    options(assets,rows.map(e=>[e.id,e.group+' / '+e.name]));shapeForm();}
  function repaint(selection=selected()){
    available=workshop.entries();filter();
    options(plates,workshop.documents.map(d=>[d.id,d.name]),workshop.document.id);
    name.value=workshop.document.name;
    const budget=workshop.budget();allowance.value=budget.limit;polygonAllowance.value=budget.polygonLimit;
    ledger.textContent=budget.vertices+' / '+budget.limit+' base vertices · '+budget.polygons+' / '+budget.polygonLimit+' base polygons · '+budget.detailVertices+' ReShade vertices';
    if(budget.vertices>budget.limit || budget.polygons>budget.polygonLimit)
      ledger.textContent+=' · Above target. You can continue editing and publishing.';
    const doc=workshop.document,rows=workshop.commitments(),sub=doc.subscriptionId??doc.id;
    const known=rows.some(r=>r.id===sub);
    options(destination,[[doc.id,'This plate'],...rows.filter(r=>r.id!==doc.id).map(r=>[r.id,r.name]),['','Named resource or cause']],known?sub:'');
    target.value=known?'':sub;destination.onchange();
    const supporters=rows.filter(r=>r.subscriptionId===doc.id);
    backers.textContent=supporters.length?doc.name+' receives support from '+supporters.map(r=>r.name).join(', ')+'.':'No plates currently support '+doc.name+'.';
    options(placed,workshop.document.placements.map((p,i)=>[p.id,(i+1)+'. '+workshop.document.items.find(it=>it.id===p.item).name+' ('+[p.x,p.y,p.z].join(', ')+')']));
    for(const opt of placed.options)opt.selected=selection.includes(opt.value);
    refreshVertices();drawShares();drawRevisions();
  }
  search.oninput=filter;assets.onchange=shapeForm;
  panel.append(status);panel.refresh=repaint;repaint();return panel;
}
