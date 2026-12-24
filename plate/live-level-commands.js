// The same Nested QWERTY visit and room draft as the Workshop controls.
import {sourceLevel,stageId,measuredSupport} from './live-level-stage.js';
const tag=(id,label,short,run)=>({id,label,short,run});
const words=text=>text.trim().split(/[\s,]+/);
const hidden=id=>({id,mode:'removed',support:null,x:null,z:null,yaw:null});
export function openLevelLayout(ctx,{scene,active,back,commit,adjust,actor}){
  const source=sourceLevel(),doc=structuredClone(scene??source);
  const names=['Atlas','Old Hall','Park','Main','Void'];
  function show(title,description,items,exit=home){
    ctx.show({id:'level-one-layout',title,description,
      items:[...items,tag('back','Back','Back',exit)],back:exit});
  }
  function save(){
    if(JSON.stringify(doc)===JSON.stringify(scene??source))return back('No change to preview.');
    commit(doc);
  }
  function home(note=''){
    const current=actor();
    const surface=measuredSupport(active,current);
    const position=current?' · '+(surface??'View')+' X '+Math.round(current.x)+' Z '+Math.round(current.z):'';
    const items=doc.consoles.map((c,i)=>tag('cabinet-'+i,names[i]+' console',names[i],()=>cabinet(i)));
    items.push(tag('clear-bank','Clear upper displays','Clear',()=>{
      doc.consoles=doc.consoles.map(d=>d.mode==='display'?hidden(d.id):d);
      save();
    }),tag('plate','Measured stage plate','Plate',()=>choosePlate()),
    tag('start','Starting mark','Mark',()=>chooseMark()));
    show('Level One · Layout',note||'Preview only · '+doc.consoles.filter(c=>c.mode!=='removed').length+
      ' consoles · '+doc.starts.length+' marks'+position,items,()=>back());
  }
  function cabinet(i){
    const d=doc.consoles[i],live=d.mode!=='removed',value=live?[d.x,d.z,d.yaw,d.support].join(' '):'';
    const items=[tag('position',live?'Move console':'Place console',live?'Move':'Place',()=>{
      ctx.edit('X Z yaw degrees and support ID',value,raw=>{
        const parts=words(raw);
        if(parts.length!==4)return home('Enter X Z yaw and support, e.g. '+stageId+'.');
        const [x,z,yaw,support]=parts;
        adjust(d.id,['x='+x,'z='+z,'yaw='+yaw,'support='+support]);
      },()=>cabinet(i));
    })];
    if(live)items.push(tag('remove','Remove console','Remove',()=>adjust(d.id,['remove'])));
    if(JSON.stringify(d)!==JSON.stringify(source.consoles[i]))
      items.push(tag('reset','Restore source console','Reset',()=>{doc.consoles[i]=source.consoles[i];save();}));
    show(names[i]+' console',live?d.mode+' · '+value:'Unplaced · Use an existing support ID',items);
  }
  function choosePlate(){
    ctx.edit('Measured plate ID',measuredSupport(active,actor())??stageId,raw=>{
      const current=doc.plates.find(p=>p.id===raw.trim());
      if(!current)return home('Choose one of the T, audience, plank or green-start pieces.');
      const {dx,up,dz,first,last}=current;
      ctx.edit('Offset X up Z and first / last end extensions',[dx,up,dz,first,last].join(' '),line=>{
        const v=words(line).map(Number);
        if(v.length!==5)return home('Use five whole numbers.');
        [current.dx,current.up,current.dz,current.first,current.last]=v;
        save();
      },choosePlate);
    },()=>home());
  }
  function chooseMark(){
    ctx.edit('Starting mark number','',raw=>{
      const r=doc.starts.find(m=>m.number===Number(raw));
      if(!r||r.number===1)return home('Choose an existing mark after the Green anchor.');
      ctx.edit('X Z facing X facing Z and support ID',[r.x,r.z,r.fx,r.fz,r.support].join(' '),line=>{
        const v=words(line);
        if(v.length!==5)return home('Enter X Z facing X facing Z and a measured support.');
        [r.x,r.z,r.fx,r.fz]=v.map(Number);r.support=v[4];
        save();
      },chooseMark);
    },()=>home());
  }
  home();
}
