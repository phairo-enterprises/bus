import {MUSEUM_PLATES,MUSEUM_TELEPORT_FEE} from './museum-anchors.js';

export function museumRelocationPanel(world){
  const section=document.createElement('fieldset');
  const element=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
  section.append(element('legend','Move a museum plate'));
  function field(name,input){
    const label=element('label',name);label.append(input);section.append(label);return input;
  }
  const selected=field('Exhibit',document.createElement('select'));
  for(const p of MUSEUM_PLATES)selected.add(new Option(p.name,p.id));
  section.append(element('p','At the exhibit entrance, push its tectonic plate one metre. Riders travel with the plate.'));
  const directions=element('div','');directions.className='workshop-actions';section.append(directions);
  const status=element('p','');status.setAttribute('role','status');
  const controls=[];
  async function move(mode,x,z){
    if(controls.some(b=>b.dataset.pending))return;
    for(const b of controls){b.disabled=true;b.dataset.pending='1';}
    try{
      await world.moveMuseumPlate(selected.value,mode,x,z);
      status.textContent=mode==='push'?'Plate moving one metre.':'Plate teleported.';
    }catch(error){status.textContent=error.message.replace('within the World','within the map');}
    finally{for(const b of controls){delete b.dataset.pending;b.disabled=false;}teleport.disabled=!world.live();}
  }
  function button(container,title,run){
    const b=element('button',title);b.type='button';b.className='panel-option';
    b.onclick=run;controls.push(b);container.append(b);return b;
  }
  for(const [direction,x,z] of [['north',0,-1],['east',1,0],['south',0,1],['west',-1,0]]){
    button(directions,'Push '+direction,()=>move('push',x,z));
  }
  const dev=document.createElement('details');
  dev.append(element('summary','Dev mode · Teleport plate'));section.append(dev);
  const axes=['X','Z'].map(axis=>{
    const input=document.createElement('input');
    input.type='number';input.step='1';
    const label=element('label','Destination '+axis+' (world pixels)');label.append(input);dev.append(label);
    return input;
  });
  function readPosition(){
    const place=world.places.find(p=>p.id===selected.value);
    if(place){axes[0].value=place.x;axes[1].value=place.z;}
  }
  selected.onchange=readPosition;readPosition();
  const teleport=button(dev,'Teleport · '+MUSEUM_TELEPORT_FEE+' Gravy Glob',()=>{
    void move('teleport',axes[0].valueAsNumber,axes[1].valueAsNumber);
  });
  teleport.disabled=!world.live();
  if(!world.live())dev.append(element('p','Join a shared session to pay from a mined Gravy Glob balance.'));
  section.append(status);
  return section;
}
