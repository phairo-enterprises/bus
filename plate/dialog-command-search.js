// Escape belongs to fullscreen or the game host. A browser can follow
// keydown with a native dialog cancel. Keep a separate system Back usable.
export function bindDialogBack(panel,close,boardActive){
  let escaping=false;
  const win=panel.ownerDocument.defaultView;
  panel.addEventListener('keydown',event=>{
    if(event.code==='Escape'||event.key==='Escape'){escaping=true;return;}
    if((event.code!=='Backspace'&&event.key!=='Backspace')||boardActive()||
        event.defaultPrevented||event.isComposing||event.metaKey||event.ctrlKey||event.altKey||
        event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    event.preventDefault();event.stopPropagation();
    if(!event.repeat)close();
  },true);
  const clear=()=>{escaping=false;};
  win.addEventListener('keyup',event=>{
    if(event.code==='Escape'||event.key==='Escape')clear();
  },true);
  win.addEventListener('blur',clear);
  panel.addEventListener('close',clear);
  panel.addEventListener('cancel',event=>{
    event.preventDefault();
    if(!escaping)close();
    clear();
  });
}

// Keep the shared keyboard in the native dialog's top layer while searching.
// Form controls retain their DOM nodes, values and normal input handling.
export function createDialogCommandSearch(panel,body,deck,entries,labelOf){
  const doc=panel.ownerDocument;
  const host=doc.createElement('div');
  host.className='dialog-command-surface';
  const bumper=doc.querySelector('.cave-bumper'),home=bumper?.parentElement;
  let active=false,returnFocus=null,resumeField=null;
  const updates=new MutationObserver(()=>{if(active)deck.refresh(true);});
  function dismiss(target=returnFocus){
    if(!active)return;
    active=false;returnFocus=null;resumeField=null;updates.disconnect();
    deck.suspend();
    deck.setMount(null);
    if(panel.open && target?.isConnected)target.focus();
  }
  function sync(){
    if(panel.open){
      if(!host.isConnected)panel.append(host);
      if(bumper && bumper.parentElement!==host)host.append(bumper);
    }else{
      dismiss();
      if(bumper && bumper.parentElement===host)home.append(bumper);
      host.remove();
    }
  }
  function commands(){
    const nodes=entries(body).map(({control,id})=>({control,id,label:labelOf(control)}));
    for(const [i,control] of [...body.querySelectorAll('input:not([type=hidden]),textarea,summary')].entries()){
      const label=control.getAttribute('aria-label') || control.labels?.[0]?.textContent.trim() ||
        control.placeholder || control.name || control.textContent.trim();
      if(label)nodes.push({control,id:'field-'+i,label});
    }
    return nodes.filter(({control})=>!control.closest('[hidden],[inert]')).map(({control,id,label})=>({
      id:'dialog.'+id,label,disabled:control.matches(':disabled'),
      keywords:control.tagName==='SELECT'?[...control.options].map(option=>option.text).join(' '):'',
      run(){
        if(!body.contains(control) || control.matches(':disabled') || control.closest('[hidden],[inert]'))return;
        for(let parent=control.parentElement;parent && parent!==body;parent=parent.parentElement){
          if(parent.tagName==='DETAILS')parent.open=true;
        }
        dismiss(control);
      }
    }));
  }
  function editField(field){
    if(active)dismiss(field);
    sync();
    active=true;returnFocus=field;
    deck.setMount(host);
    deck.openField(field,target=>dismiss(target || deck.editingField || field));
  }
  function backFromSearch(){
    const field=resumeField;
    dismiss();
    if(panel.open && field?.isConnected && !field.disabled && !field.readOnly)editField(field);
  }
  function toggle(){
    if(!panel.open)return;
    if(active && !deck.editingField){backFromSearch();return;}
    resumeField=deck.editingField || null;
    sync();
    returnFocus=resumeField || doc.activeElement;
    active=true;
    updates.observe(body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled','hidden','aria-label']});
    deck.setMount(host);
    deck.openSearch({title:doc.getElementById('panel-title').textContent,items:commands,back:backFromSearch});
  }
  panel.addEventListener('shellfieldkeyboard',event=>{
    if(!panel.open || !body.contains(event.target))return;
    event.preventDefault();editField(event.target);
  });
  panel.setAttribute('aria-keyshortcuts','F4');
  panel.addEventListener('keydown',event=>{
    if(event.code!=='F4' || event.repeat || event.altKey || event.ctrlKey || event.metaKey)return;
    event.preventDefault();event.stopPropagation();toggle();
  });
  new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['open']});
  return {get active(){return active;},dismiss,toggle};
}
