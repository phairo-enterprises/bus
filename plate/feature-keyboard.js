// Content belongs to the plate. Commands and editable fields belong to the mounted keyboard.
export function createFeatureKeyboard(root, keyboard, report) {
  const doc=root.ownerDocument;
  let activeContent=null;
  let generation=0, replacing=false;
  function guarded(run){
    let pending=false;
    return (...args)=>{
      if(pending)return;
      try{
        const result=run(...args);
        if(result?.then){
          pending=true;
          return Promise.resolve(result).catch(error=>report(error.message)).finally(()=>{pending=false;});
        }
        return result;
      }catch(error){report(error.message);}
    };
  }
  // Short captions are visual only. The same full label stays available
  // for search, press feedback, accessible names and contact validation.
  const commaCaptions=new Map(Object.entries({
    import:'Import',drives:'Drives',source:'Comma',plans:'Plans',archives:'Drives',nearby:'Nearby',
    foot:'On foot',refresh:'Refresh',search:'Search','clear-search':'Clear',rename:'Rename',notes:'Notes',
    'export-observations':'Original',export:'Export fit','fit-storage':'Storage','find-offset':'Offset',
    'previous-range':'Prev 512','next-range':'Next 512','full-segment':'Segment',ranges:'Ranges',play:'▶ / Ⅱ',fit:'Fit',
    'previous-bookmark':'Prev mark','next-bookmark':'Next mark','zoom-in':'+','zoom-out':'−',
    'orbit-left':'Orbit ←','orbit-right':'Orbit →','orbit-up':'Orbit ↑','orbit-down':'Orbit ↓',
    previous:'Prev',next:'Next','previous-boundary':'Prev edge','next-boundary':'Next edge'
  }));
  function caption(item){
    if(item.short)return item;
    const short=item.id==='pair'?(item.label==='Disconnect Comma'?'Disconnect':'Connect'):commaCaptions.get(item.id);
    return short?{...item,short}:item;
  }
  function show(page) {
    const deck=keyboard();
    const content=doc.createElement('section');
    content.className='plate-feature-content';
    content.setAttribute('aria-label',page.title);
    content.setAttribute('data-feature-id',page.id);
    if(page.description || page.content){
      const heading=doc.createElement('h2');
      heading.textContent=page.title;
      content.append(heading);
      if(page.description){
        const description=doc.createElement('p');
        description.textContent=page.description;
        content.append(description);
      }
      if(page.content)content.append(page.content);
    }
    const items=page.items.map(item=>item.run?{...item,run:guarded(item.run)}:item);
    let closed=false;
    function closeContent(invalidate){
      if(closed)return;
      closed=true;
      content.remove();
      if(activeContent===content)activeContent=null;
      if(invalidate)generation++;
      page.onClose?.();
    }
    replacing=true;
    try{deck.openPage({...page,items,back:page.back??back,onClose:()=>closeContent(!replacing)});}
    finally{replacing=false;}
    if(closed || deck.pageId!==page.id){closeContent(false);return false;}
    activeContent=content;
    if(content.childElementCount)root.append(content);
    return true;
  }
  function back(){keyboard().openApps();}
  function edit(label,initialValue,submit,cancel=back,onClose,inputOrLabel=true,{multiline=false}={}){
    // Android draws the label in the world. Browser editors pass a live draft
    // listener in the same position. Preserve both existing call signatures.
    const showLabel=inputOrLabel!==false;
    const onInput=typeof inputOrLabel==='function'?inputOrLabel:null;
    const field=doc.createElement(multiline?'textarea':'input');
    if(multiline){
      field.rows=1;
      field.wrap='off';
      if(field.style)field.style.resize='none';
    }else field.type='text';
    field.className='cb-search';
    field.inputMode='none';
    field.autocomplete='off';
    field.value=initialValue??'';
    // A textarea exposes LF even for imported CRLF. Keep unchanged source intact.
    const initialDisplay=field.value;
    const value=()=>multiline && field.value===initialDisplay ? initialValue??'' : field.value;
    field.placeholder=label;
    field.setAttribute('aria-label',label);
    const accept=guarded(()=>submit(value()));
    field.addEventListener('keydown',event=>{
      if(event.key==='Enter' && !event.isComposing){
        event.preventDefault();
        if(!event.repeat)accept();
      }
    });
    if(!show({id:'feature-text-entry',title:label,description:showLabel?label:'',field,items:[],back:cancel,onClose}))return;
    if(onInput){
      const visit=activeContent;
      field.addEventListener('input',guarded(()=>{
        if(visit===activeContent&&keyboard().editingField===field)onInput(value());
      }));
    }
    keyboard().openField(field,cancel,accept);
    field.select();
  }
  function begin(title,instance,{back:exit=back,launcherId,onResume}={}){
    const owner=++generation;
    function present(page){
      if(owner!==generation){page.onClose?.();return;}
      page={back:exit,launcherId,...page};
      if(!instance)return show(page);
      const items=instance==='comma'?page.items.map(caption):page.items;
      show({...page,items,keyboard:instance+'.'+page.id});
    }
    // A page id can be reopened while an earlier storage read or picker is pending.
    function currentVisit(){
      const visit=activeContent,deck=keyboard();
      const pageId=deck.pageId,field=deck.editingField;
      return ()=>Boolean(visit && activeContent===visit && owner===generation &&
        (pageId ? deck.pageId===pageId : field && deck.editingField===field));
    }
    present({id:'feature-opening',title,items:[],onResume});
    return {show:present,back:exit,currentVisit,edit(...args){if(owner===generation)edit(...args);},
      isPage:id=>owner===generation && keyboard().pageId===id};
  }
  return {begin,get active(){return Boolean(activeContent);}};
}
