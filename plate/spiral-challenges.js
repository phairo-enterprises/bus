import {DEV_SPIRAL_LEVELS} from './dev-spiral-path.js';
import {boardAt,levelPoint,routeFromCode,PORTALS_PER_PLATE} from './spiral-portals.js';
import {createSpiralChallenges} from './spiral-challenge-store.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});
const encode=point=>[point.level,point.x,point.z].join(',');
const reversed=code=>code.split('>').reverse().join('>');

export function openSpiralChallenges(ctx,{portals,storage,actor,levelNumber,startRun,claim,hasPlate,
  available,formatTime,browser=window}){
  const catalog=createSpiralChallenges(storage,()=>ctx.game.getState().map);
  const level=Number.isInteger(levelNumber)&&DEV_SPIRAL_LEVELS[levelNumber-1]?levelNumber:boardAt(actor)?.level??1;
  let from=levelPoint(level,'start'),to=levelPoint(level,'finish'),saved=null,picker=0;
  ctx.releaseInputs?.();
  function show(page){
    let active;
    ctx.show({...page,items:page.items.map(item=>({...item,run:()=>active?.() && item.run()}))});
    active=ctx.currentVisit();
  }
  function edit(label,initial,submit){
    let active;
    ctx.edit(label,initial,text=>{if(active?.())submit(text);},()=>home());
    active=ctx.currentVisit();
  }
  function check(){
    if(!available())throw Error('Return to the local courtyard.');
  }
  const code=()=>encode(from)+'>'+encode(to);
  function load(value,record=null,note=''){
    const route=catalog.route(value,record?.code===value.trim()?record:null);
    from=route.from;to=route.to;saved=record;
    home(note);
  }
  function choose(field){
    const initial=field==='from'?from:to;
    edit('Level · 1–'+DEV_SPIRAL_LEVELS.length,String(initial.level),value=>{
      const n=Number(value);
      if(!Number.isInteger(n)||!DEV_SPIRAL_LEVELS[n-1])throw Error('Enter a valid Dev Spiral level.');
      const select=p=>{if(field==='from')from=p;else to=p;home();};
      const extra=portals.extra(n);
      show({id:'spiral-endpoint',title:'Level '+n,back:()=>home(),items:[
        key('start','Start',()=>select(levelPoint(n,'start'))),
        key('finish','Finish',()=>select(levelPoint(n,'finish'))),
        ...(extra?[key('extra','Placed point',()=>select(extra))]:[])
      ]});
    });
  }
  function chooseRows(definitions,offset=0){
    const rows=definitions?catalog.list():portals.codes();
    const items=rows.slice(offset,offset+8).map((row,i)=>definitions?
      key('saved-'+row.id,row.name+' · r'+row.revision,()=>{
        const entry=catalog.open(row.id);load(entry.code,entry);
      }):key('link-'+i,row.code+' · '+best(row.code),()=>load(row.code)));
    if(offset)items.push(key('previous','Previous',()=>chooseRows(definitions,offset-8)));
    if(offset+8<rows.length)items.push(key('more','More',()=>chooseRows(definitions,offset+8)));
    show({id:'spiral-list',title:definitions?'Saved challenges':'Completed links',back:()=>home(),
      description:rows.length?'':'No entries on device.',items:[...items,key('back','Back',()=>home())]});
  }
  function best(value){
    const ticks=portals.best(value);
    return ticks?formatTime(ticks)+(portals.bestRetained(value)?' · device best':' · session only'):'No finish';
  }
  function save(){
    const route=catalog.route(code(),saved?.code===code()?saved:null);
    edit('Challenge name',saved?.name??'',name=>{
      const entry=catalog.save({id:saved?.id,revision:saved?.revision,name,code:route.code},saved);
      load(entry.code,entry);
    });
  }
  function run(reverse){
    check();
    const route=catalog.route(code(),saved?.code===code()?saved:null);
    startRun(reverse?catalog.route(reversed(route.code)):route);
  }
  function download(){
    const row=catalog.exportDefinition(saved.id,saved);
    const link=browser.document.createElement('a');
    const url=browser.URL.createObjectURL(new Blob([JSON.stringify(row)],{type:'application/json'}));
    try{link.href=url;link.download='dev-spiral-'+row.id+'.json';link.click();}
    finally{browser.setTimeout(()=>browser.URL.revokeObjectURL(url),1000);}
  }
  function pick(){
    const id=++picker,visit=ctx.currentVisit(),active=()=>id===picker&&visit();
    const input=browser.document.createElement('input');
    input.type='file';input.accept='.json,application/json';
    input.onchange=async()=>{
      try{
        const file=input.files?.[0];
        if(!active()||!file)return;
        if(file.size>65536)throw Error('Challenge file exceeds 64 KB.');
        const text=await file.text();
        if(!active())return;
        check();
        const row=catalog.importDefinition(JSON.parse(text.replace(/^\uFEFF/,'')));
        load(row.code,row,'Imported definition · no run started.');
      }catch(error){if(active())ctx.toast(error.message);}
    };
    input.click();
  }
  function progress(){
    const current=boardAt(ctx.game.getState().actor),earned=portals.earnedCount(),items=[];
    if(current && portals.earned(current.level) && !portals.extra(current.level))
      items.push(key('place','Place earned point here',()=>{
        check();portals.place(ctx.game.getState().actor);progress();
      }));
    for(let n=1;n<=Math.floor(earned/PORTALS_PER_PLATE);n++)if(!hasPlate(n)){
      items.push(key('claim','Claim earned plate '+n,()=>{check();return claim(n,ctx.currentVisit());}));break;
    }
    items.push(key('links','Completed links',()=>chooseRows(false)),key('back','Back',()=>home()));
    show({id:'spiral-progress',title:'Dev Spiral progress',back:()=>home(),items,
      description:[current && 'Standing on level '+current.level,portals.visitedCount+' points visited',
        earned+' extra portals earned · '+PORTALS_PER_PLATE+' per workshop plate',
        portals.sessionOnly?'Unsaved portal progress · session only':''].filter(Boolean).join('\n')});
  }
  function home(note=''){
    const value=code(),route=routeFromCode(value),retained=saved?.code===value && catalog.retained(saved);
    show({id:'spiral-boards',title:'Dev Spiral boards',back:ctx.back,
      description:[note,saved && saved.name+' · r'+saved.revision,
        retained?'Saved on device':'Draft · session only',value,
        route?'Forward · '+best(value)+'\nReverse · '+best(reversed(value)):'Choose two distinct points.',
        portals.sessionOnly?'Unsaved portal progress · session only':''].filter(Boolean).join('\n'),
      items:[
        key('from','Start · level '+from.level,()=>choose('from')),
        key('to','Destination · level '+to.level,()=>choose('to')),
        key('code','Enter route code',()=>edit('Dev Spiral route code',value,text=>load(text,saved))),
        key('save','Save challenge',save,!route),
        key('open','Open saved challenge',()=>chooseRows(true)),
        key('forward','Run from start',()=>run(false),!route),
        key('reverse','Run in reverse',()=>run(true),!route),
        key('export','Export saved definition',download,!retained),
        key('import','Import challenge',pick),
        key('copy','Copy route code',async()=>{
          const active=ctx.currentVisit();
          try{await browser.navigator.clipboard.writeText(value);if(active())ctx.toast('Route code copied.');}
          catch{if(active())ctx.toast('Copy the displayed route code.');}
        },!route),
        key('progress','Completed links and rewards',progress),
        ...(saved?[key('new','New challenge',()=>load(value),!route)]:[]),
        ...(portals.active?[key('end','End current run',()=>{portals.cancel();home('Run ended.');})]:[])
      ]});
  }
  home();
}
