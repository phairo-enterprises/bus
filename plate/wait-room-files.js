const action=(id,label,run,disabled=false)=>({id,label,run,disabled});
export function roomStorageKey(world,kind){
  const place=world.waitRooms.place?.()??null;
  if(world.live()&&!place)throw Error('Shared world identity unavailable.');
  return 'max.wait.'+kind+'.v1/'+JSON.stringify([world.live()?'shared':'device',place,world.status().name||'']);
}
function marks(storage,key){
  const rows=JSON.parse(storage.getItem(key)??'[]');
  if(!Array.isArray(rows)||rows.length>512||rows.some(id=>typeof id!=='string'||!/^cubby-[1-9]\d*$/.test(id)))
    throw Error('Damaged room bookmarks. Saved IDs preserved.');
  return rows;
}
export function roomFileActions(ctx,room,root,inspect,check){
  const {world}=ctx,rooms=world.waitRooms,browser=ctx.browser??globalThis;
  if(!rooms.place)return [];
  const key=roomStorageKey(world,'bookmarks');
  function current(){
    check();
    if(key!==roomStorageKey(world,'bookmarks'))throw Error('World or participant changed. Reopen the directory.');
  }
  function saved(){current();return marks(browser.localStorage,key);}
  function toggle(id){
    const ids=saved(),remove=ids.includes(id);
    if(!remove&&!rooms.state().rooms.some(row=>row.id===id))throw Error('Room unavailable.');
    if(!remove&&ids.length>=512)throw Error('Remove a room bookmark to recover space.');
    const raw=JSON.stringify(remove?ids.filter(k=>k!==id):ids.concat(id));
    browser.localStorage.setItem(key,raw);
    if(browser.localStorage.getItem(key)!==raw)throw Error('Bookmark change could not be verified.');
  }
  function bookmarks(){
    const ids=saved(),view=rooms.state();
    const items=ids.map(id=>{
      const r=view.rooms.find(row=>row.id===id);
      return action('inspect-'+id,(r?.name||'Unavailable')+' · '+id,()=>{
        current();
        if(rooms.state().rooms.some(row=>row.id===id))return inspect(id);
        ctx.show({id:'wait-bookmark-missing',title:id,description:'Room unavailable at the current location.',
          items:[action('forget','Remove bookmark',()=>{toggle(id);bookmarks();})],back:bookmarks});
      });
    });
    ctx.show({id:'wait-bookmarks',title:'Room bookmarks',items,back:root,
      description:items.length?'Inspect a room in the current directory. Entry requires a separate action.':'No bookmarks for the current place.'});
  }
  if(room){
    let marked=false;
    try{marked=saved().includes(room.id);}catch{/* The explicit operation reports storage errors. */}
    return [action('bookmark',marked?'Remove bookmark':'Bookmark room',()=>{toggle(room.id);inspect(room.id);})];
  }
  const items=[action('bookmarks','Room bookmarks',bookmarks)];
  if(world.live()||!rooms.layout)return items;
  items.push(action('export-rooms','Export room layout',()=>{
    current();
    const layout=rooms.layout();
    if(!layout.rooms.length)throw Error('Create a room before exporting.');
    const url=URL.createObjectURL(new Blob([JSON.stringify(layout)],{type:'application/json'}));
    try{
      const a=browser.document.createElement('a');
      a.href=url;a.download='MAX.rooms.json';a.click();
    }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }),action('import-rooms','Import room layout',()=>{
    current();
    const visit=ctx.currentVisit(),input=browser.document.createElement('input');
    input.type='file';input.accept='.json,application/json';
    input.onchange=async()=>{
      try{
        const file=input.files?.[0];
        if(!visit()||!file)return;
        if(file.size>256*1024)throw Error('Room layout exceeds 256 KiB.');
        const raw=await file.text();
        if(!visit())return;
        current();
        const layout=JSON.parse(raw);
        if(!Array.isArray(layout?.rooms))throw Error('Choose a room layout.');
        ctx.show({id:'wait-layout',title:'Import room layout',description:'Append '+layout.rooms.length+' rooms at the original entrances. Existing rooms and occupants stay in place.',
          items:[action('append','Append rooms',async()=>{
            current();
            const active=ctx.currentVisit();
            await rooms.command({op:'importLayout',layout});
            if(active())root();
          })],back:root});
      }catch(error){if(visit())ctx.toast(error.message);}
    };
    input.click();
  }));
  return items;
}
