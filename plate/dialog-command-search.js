// Keep the shared keyboard in the native dialog's top layer while searching.
// Form controls retain their DOM nodes, values and normal input handling.
export function createDialogCommandSearch(panel,body,deck,entries,labelOf){
  const doc=panel.ownerDocument;
  const host=doc.createElement('div');
  host.className='dialog-command-surface';
  const bumper=doc.querySelector('.cave-bumper'),home=bumper?.parentElement;
  let active=false,returnFocus=null,lastField=null;
  body.addEventListener('focusin',event=>{lastField=event.target.matches?.('input,textarea')?event.target:null;});
  const updates=new MutationObserver(()=>{if(active)deck.refresh(true);});
  function dismiss(target=returnFocus){
    if(!active)return;
    active=false;returnFocus=null;updates.disconnect();
    deck.suspend();
    deck.setMount(null);
    if(panel.open && target?.isConnected)target.focus();
  }
  function sync(){
    if(panel.open){
      if(!host.isConnected)panel.append(host);
      if(bumper && bumper.parentElement!==host)host.append(bumper);
    }else{
      dismiss();lastField=null;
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
  function toggle(){
    if(!panel.open)return;
    if(active){dismiss();return;}
    sync();
    returnFocus=doc.activeElement;
    active=true;
    updates.observe(body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled','hidden','aria-label']});
    deck.setMount(host);
    deck.openSearch({title:doc.getElementById('panel-title').textContent,items:commands,back:dismiss});
  }
  function toggleKeys(){
    if(!panel.open)return;
    if(active){dismiss();return;}
    const target=doc.activeElement?.matches?.('input,textarea')?doc.activeElement:lastField;
    if(!target?.isConnected){toggle();return;}
    sync();active=true;returnFocus=target;deck.setMount(host);
    if(!deck.openText(target,dismiss)){dismiss();toggle();}
  }
  panel.setAttribute('aria-keyshortcuts','F4');
  panel.addEventListener('keydown',event=>{
    if(event.code!=='F4' || event.repeat || event.altKey || event.ctrlKey || event.metaKey)return;
    event.preventDefault();event.stopPropagation();toggle();
  });
  new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['open']});
  return {get active(){return active;},dismiss,toggle,toggleKeys};
}
