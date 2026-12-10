// Content belongs to the plate. Commands and editable fields belong to the mounted keyboard.
export function createFeatureKeyboard(root, keyboard, report) {
  const doc=root.ownerDocument;
  let active=null;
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
  function show(page) {
    const deck=keyboard();
    const content=doc.createElement('section');
    content.className='plate-feature-content';
    content.setAttribute('aria-label',page.title);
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
    replacing=true;
    try{deck.openPage({...page,items,back:page.back??back,onClose(){
      content.remove();
      if(active===page)active=null;
      if(!replacing)generation++;
      page.onClose?.();
    }});}finally{replacing=false;}
    if(deck.pageId!==page.id){page.onClose?.();return;}
    active=page;
    if(content.childElementCount)root.append(content);
  }
  function back(){keyboard().openApps();}
  function edit(label,initialValue,submit,cancel=back){
    const field=doc.createElement('input');
    field.type='text';
    field.className='cb-search';
    field.inputMode='none';
    field.autocomplete='off';
    field.value=initialValue??'';
    field.placeholder=label;
    field.setAttribute('aria-label',label);
    const accept=guarded(()=>submit(field.value));
    field.addEventListener('keydown',event=>{
      if(event.key==='Enter' && !event.isComposing){
        event.preventDefault();
        if(!event.repeat)accept();
      }
    });
    show({id:'feature-text-entry',title:label,description:label,field,items:[],back:cancel});
    keyboard().openField(field,cancel,accept);
    field.select();
  }
  function begin(title){
    const owner=++generation;
    function present(page){
      if(owner===generation)show(page);
      else page.onClose?.();
    }
    present({id:'feature-opening',title,items:[],description:'Opening '+title+'…'});
    return {show:present,back,edit(...args){if(owner===generation)edit(...args);},
      isPage:id=>owner===generation && keyboard().pageId===id};
  }
  return {begin,get active(){return Boolean(active);}};
}
