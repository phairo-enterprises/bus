import {encodeQStarArchive,readQStarArchive} from './qstar-archive.js';

const key=(id,label,run)=>({id,label,run});
const when=ms=>ms<=8640000000000000?new Date(ms).toISOString():ms+' ms since Unix epoch';

export function openQStarArchive(ctx,back,group,browser=globalThis){
  const doc=browser.document;
  let request=0;
  function home(note){
    const items=[key('open','Open history file',pick)];
    if(group)items.push(key('export','Export signed history',download));
    ctx.show({id:'qstar-archive',title:'Signed pickup history',items,back,description:[
      note,'Read-only inspection. Opening a file leaves live groups unchanged.',
      group&&'Export from '+group.label+' includes public keys, participant names, pickup requests and notes.',
      group&&'Exports exclude private keys and connection codes.'
    ].filter(Boolean).join('\n')});
  }
  async function run(label,action,done){
    const controller=new AbortController();
    // Keep a completed read or export with its visit while F4 covers it. Leaving cancels it.
    let finish;
    function resume(){
      if(!finish || controller.signal.aborted || !current())return;
      const apply=finish;finish=null;
      try{apply();}catch(error){home(error.message);}
    }
    ctx.show({id:'qstar-archive-pending',title:label,description:'Back returns to signed pickup history.',
      items:[],back:()=>home(),onResume:resume,onClose:()=>controller.abort()});
    const current=ctx.currentVisit();
    try{
      const result=await action(controller.signal);
      finish=()=>done(result);
    }catch(error){finish=()=>home(error.message);}
    resume();
  }
  function download(){
    return run('Signing pickup history…',()=>encodeQStarArchive(group.peer),file=>{
      const link=doc.createElement('a'),url=browser.URL.createObjectURL(file);
      try{
        link.href=url;link.download='MAX-QStar-'+group.id+'.qstar.json';
        link.click();
      }finally{browser.setTimeout(()=>browser.URL.revokeObjectURL(url),10000);}
      home('Download requested · '+file.size+' bytes.');
    });
  }
  function pick(){
    const input=doc.createElement('input'),current=ctx.currentVisit(),id=++request;
    input.type='file';input.accept='.json,application/json';
    input.onchange=()=>{
      const file=input.files?.[0];
      if(file&&id===request&&current())return run('Verifying pickup history…',signal=>readQStarArchive(file,signal),inspect);
    };
    input.click();
  }
  function inspect(archive){
    const {events,tasks,at,by,venueId}=archive;
    const entries=new Map(events.map(e=>[e.body.id,e]));
    function list(kind,title,description,rows,item,exit,offset=0){
      const size=10,show=start=>list(kind,title,description,rows,item,exit,start);
      const items=rows.slice(offset,offset+size).map(row=>item(row,()=>show(offset)));
      if(offset>0)items.push(key('previous','Previous page',()=>show(offset-size)));
      if(offset+size<rows.length)items.push(key('next','Next page',()=>show(offset+size)));
      const lines=rows.length>size?description.concat('Page '+(offset/size+1)+' of '+Math.ceil(rows.length/size)):description;
      ctx.show({id:'qstar-archive-'+kind,title,items,back:exit,description:lines.join('\n')});
    }
    function event(e,exit){
      return key('event-'+e.id,e.n+' · '+e.op+' · '+e.name,()=>{
        const content=doc.createElement('pre');
        content.textContent=JSON.stringify(entries.get(e.id),null,2);
        ctx.show({id:'qstar-archive-event',title:'Signed event · '+e.op,description:[
          when(e.at),e.name,e.title,e.note,'Venue · '+venueId
        ].filter(Boolean).join('\n'),items:[],back:exit,content});
      });
    }
    function task(t,exit){
      return key('task-'+t.id,t.title+' · '+t.status,()=>list('task',t.title,[
        'Recorded status · '+t.status,'Requester · '+t.requesterName,
        'Assigned driver · '+(t.ownerName||(t.status==='committing'?'Awaiting independent replica':'Unassigned')),'Task · '+t.id,
        'Accepted history at '+when(at)
      ],t.history,event,exit));
    }
    const journal=exit=>list('journal','Signed events',[
      'File order · Signed declarations can fall outside accepted task histories.'
    ],events.map(entry=>entry.body),event,exit);
    list('overview','Verified pickup history',[
      'Read only · '+tasks.length+' tasks · '+events.length+' verified events',
      'Venue · '+venueId,'Snapshot signed by '+by,'Snapshot clock · '+when(at),
      'History covers the signed snapshot. Missing and later events remain unknown.'
    ],[null,...tasks],(t,exit)=>t?task(t,exit):key('journal','All signed events',()=>journal(exit)),()=>home());
  }
  home();
}
