const point=p=>'('+Math.round(p.x)+', '+Math.round(p.z)+')';
function routeLine(route){
  if(!route)return 'No route';
  const points=route.points.slice(0,2).map(point);
  if(route.points.length>2)points.push('…',point(route.target));
  return 'Route · '+points.join(' → ')+' · '+route.name;
}

// Reuse Race tickets and its nested keyboard. Opening or indexing a
// page is read-only. Revalidate the ticket and destination on selection.
export function junglePilotMenu(driver,ticket,notes,choices,ui){
  const status=driver?.status(ticket);
  if(!status)return;
  const {button,tex,list,openDialog,closeDialog,back,makeSelect}=ui;
  const {id,task,manual,next,route,commitment}=status;
  function key(code,label,run){
    const control=button(label,run);
    control.dataset.ticketKey=code;
    if(!task)control.dataset.bindingLabel='Watch · Level One';
    choices.push(control);
  }
  function done(ok){
    if(ok)closeDialog();
    else back();
  }
  if(!task){
    key('KeyJ','Watch · Block '+ticket.number,()=>done(driver.watch(id)));
    return;
  }
  const current=(manual?'Pilot':'Watching')+' · '+task;
  const line=routeLine(route);
  notes.push(ticket.owner+' · Block '+ticket.number+' · '+current+(next.length?' → '+next.join(' → '):''),line);
  key('KeyJ',manual?'Hand back to bot':'Pilot',()=>done(driver.pilot(id,!manual)));
  if(status.tag)key('KeyK','Tag',()=>{
    const markers=driver.targets(id);
    if(!markers.length)return back();
    const [label,select]=makeSelect('Destination',markers.map((m,i)=>[String(i),m.name]),'0');
    const priority=tex('input',''),dial=tex('label','Priority','field-label');
    priority.type='number';priority.min='1';priority.max='100';priority.step='1';priority.required=true;
    priority.value=String(commitment+1);priority.setAttribute('aria-label','Priority');
    dial.append(priority);
    function send(order){
      done(driver.tag(id,markers[select.selectedIndex],order));
    }
    const action=button('',()=>{if(priority.reportValidity())send(priority.valueAsNumber);});
    function describe(){
      const now=priority.valueAsNumber>commitment;
      action.textContent=now?'Divert now':'Finish first';
      select.setAttribute('aria-label','Destination · '+markers[select.selectedIndex].name);
    }
    describe();
    priority.addEventListener('input',describe);
    select.addEventListener('change',describe);
    openDialog('jungle-tag','Tag',tex('p',task+' · '+routeLine(route)),label,dial,list(action,
      button('Command · Task 2',()=>send('command')),button('Race tickets',back)));
  });
  // The nested keyboard paints the page title in its existing path.
  // Paragraphs alone supply its accessibility description.
  return current+(next.length?' → '+next[0]:'')+' · '+line;
}
