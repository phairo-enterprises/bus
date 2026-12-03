import {createChatView} from './world-chat-panel.js';
import {createWaitRoomPanel} from './wait-room-panel.js';
import {textMePanel} from './textme-panel.js';

const refreshMs=1000, pageSize=12;

function element(tag,text,className){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(className)node.className=className;
  return node;
}
function action(label,handler){
  const button=element('button',label);
  button.type='button';
  button.addEventListener('click',handler);
  return button;
}
function labelled(label,control){
  const wrapper=element('label',label);
  wrapper.append(control);
  return wrapper;
}

export function createTextWorldView({world,navigation,onReturn,openWallet,openConnection}){
  const root=element('section',undefined,'text-world-view');
  const location=element('h3'),avatar=element('p'),position=element('p'),session=element('p'),controls=element('div',undefined,'text-world-controls');
  controls.setAttribute('role','group');
  controls.setAttribute('aria-label','Avatar controls');
  const place=element('section',undefined,'text-world-position'),coordinates=element('div');
  coordinates.append(avatar,position);
  const back=action('Return to 3D',onReturn);back.className='text-world-return';
  const connection=action('Connect to shared World',openConnection);
  coordinates.append(session);
  place.append(location,back,coordinates,connection,controls);
  const notice=element('p'),feedback=element('p');
  feedback.setAttribute('role','status');
  const navigationBar=element('nav',undefined,'text-world-sections');
  navigationBar.setAttribute('aria-label','Text world sections');
  const content=element('section');
  root.append(place,feedback,navigationBar,content);

  const destinations=element('section'),filter=element('input'),group=element('select'),fields=element('div',undefined,'text-world-filters');
  filter.type='search';
  fields.append(labelled('Find a place',filter),labelled('Group',group));
  const directory=element('table'),heading=directory.createTHead().insertRow(),rows=directory.createTBody();
  for(const label of ['Destination','Group']){const th=element('th',label);th.scope='col';heading.append(th);}
  directory.setAttribute('aria-label','Travel destinations');
  const range=element('span'),pages=element('div',undefined,'text-world-pages');
  const previous=action('Previous',()=>changePage(-1)),next=action('Next',()=>changePage(1));
  pages.append(previous,range,next);
  destinations.append(fields,directory,pages,notice);

  let snapshot,active='',rooms=null,chat=null,documents=null,page=0;
  let destinationsKey,groupsKey,controlsKey,pending=false,timer=null;
  function showFeedback(message){
    feedback.textContent=message;
    feedback.hidden=!message;
  }
  const tabs=new Map();
  for(const [id,label] of [['places','Places'],['rooms','Chat tables'],['chat','Nearby chat'],['textme','TextMe']]){
    const button=action(label,()=>showSection(id));
    tabs.set(id,button);navigationBar.append(button);
  }
  function showSection(id){
    if(active===id)return;
    active=id;
    for(const [key,button] of tabs){
      if(key===id)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    }
    content.setAttribute('aria-label',tabs.get(id).textContent);
    if(id==='places')content.replaceChildren(destinations);
    if(id==='rooms'){
      rooms??=createWaitRoomPanel(world,null,{tableView:true});
      rooms.refresh();
      const unavailable=element('p','Chat tables are unavailable at this location.');
      unavailable.hidden=!rooms.node.hidden;
      content.replaceChildren(rooms.node,unavailable);
    }
    if(id==='chat'){
      // The standard nearby panel owns hearing, audio, scripts, whispers and permission checks.
      chat??=createChatView(world,null,{includeRooms:false});
      chat.refresh();
      content.replaceChildren(chat.node);
    }
    if(id==='textme'){
      documents??=textMePanel();
      content.replaceChildren(action('Open Gravy Glob wallet',openWallet),documents);
    }
  }
  function changePage(delta){page+=delta;destinationsKey=null;renderPlaces();}
  function renderPlaces(){
    const list=snapshot.destinations;
    const categories=[...new Set(list.map(item=>item.group))];
    const key=JSON.stringify(categories);
    if(groupsKey!==key){
      groupsKey=key;const last=group.value;
      group.replaceChildren(new Option('All groups',''),...categories.map(label=>new Option(label,label)));
      if(categories.includes(last))group.value=last;
    }
    const search=filter.value.trim().toLocaleLowerCase();
    const matches=list.filter(item=>(!group.value||group.value===item.group) &&
      (!search || (item.label+' '+item.group).toLocaleLowerCase().includes(search)));
    const count=matches.length;
    page=Math.max(0,Math.min(page,Math.ceil(count/pageSize)-1));
    const start=page*pageSize,visible=matches.slice(start,start+pageSize);
    const fingerprint=JSON.stringify([page,count,visible]);
    if(fingerprint===destinationsKey)return;
    destinationsKey=fingerprint;
    rows.replaceChildren(...visible.map(item=>{
      const row=element('tr'),cell=element('td');
      const visit=action(item.label,()=>run(()=>navigation.travel(item.id)));
      visit.disabled=item.available===false;
      if(item.reason)visit.title=item.reason;
      cell.append(visit);row.append(cell,element('td',item.group));return row;
    }));
    range.textContent=count?(start+1)+'–'+(start+visible.length)+' of '+count:'No matching destinations';
    previous.disabled=page===0;next.disabled=start+pageSize>=count;
  }
  filter.addEventListener('input',()=>{page=0;renderPlaces();});
  group.addEventListener('change',()=>{page=0;renderPlaces();});
  async function run(command){
    if(pending)return;
    pending=true;root.setAttribute('aria-busy','true');showFeedback('');
    try{
      const ok=await command();
      if(ok===false)showFeedback('Action unavailable at this location.');
    }catch(error){showFeedback(error.message || 'World action unavailable.');}
    finally{pending=false;root.removeAttribute('aria-busy');if(root.isConnected)refresh();}
  }
  function refresh(){
    snapshot=navigation.read();
    location.textContent=snapshot.location;
    avatar.textContent=snapshot.actorName || world.status?.().name || 'Local player';
    const status=world.status?.();
    connection.hidden=Boolean(snapshot.guest);
    connection.textContent=world.live()?'Shared World session':status?.mode==='joining'?'Connection details':'Connect to shared World';
    session.textContent=snapshot.guest?'':status?.message || (world.live()?'Shared World':'On this device');
    const p=snapshot.position;
    position.textContent=p?'X '+Math.round(p.x)+' · Y '+Math.round(p.y)+' · Z '+Math.round(p.z??0):'';
    notice.textContent=snapshot.notice??'';notice.hidden=!notice.textContent;
    const key=JSON.stringify(snapshot.controls);
    if(controlsKey!==key){
      controlsKey=key;
      controls.replaceChildren(...snapshot.controls.map(item=>{
        const b=action(item.label,()=>run(()=>navigation.act(item.id)));
        b.disabled=item.available===false;
        if(item.reason)b.title=item.reason;
        return b;
      }));
    }
    for(const [id,b] of tabs)b.hidden=Boolean(snapshot.guest && id!=='places');
    if(!active || snapshot.guest && active!=='places')showSection('places');
    if(active==='places')renderPlaces();
    if(active==='chat')chat.refresh();
    if(active==='rooms'){
      rooms.refresh();
      content.lastElementChild.hidden=!rooms.node.hidden;
    }
  }
  showFeedback('');refresh();
  function tick(){
    if(!root.isConnected||!root.closest('dialog[open]'))return;
    refresh();timer=setTimeout(tick,refreshMs);
  }
  timer=setTimeout(tick,refreshMs);
  return {node:root,close(){clearTimeout(timer);navigation.release();}};
}
