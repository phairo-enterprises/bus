export function localPlayPanel({courseName,bestTime,runCourse,campaign,bonus,proof,housing,population,tutorial,snapshot,stages,lessons,demoSave,resume}){
  const element=(tag,text='')=>{
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  };
  const section=element('section');
  section.className='local-play-panel';
  const choices=element('div');
  choices.className='menu-list';
  function action(parent,label,description,run){
    const item=element('button');
    item.type='button';
    item.className='panel-option';
    item.append(element('strong',label),' ',element('small',description));
    item.addEventListener('click',run);
    parent.append(item);
    return item;
  }
  const courseDetail=action(choices,courseName,'',runCourse).querySelector('small');
  if(resume)action(choices,'Resume local position','Continue your saved World activity on this device.',resume);
  action(choices,'Subgame Zero','Story files · '+stages+' mapped stages',campaign);
  if(bonus)action(choices,'Subgame Zero Bonus','AiAi · The Finish Line Is Early',bonus);
  action(choices,'Four-Gate Proof Course','Timed run · Race the best local replay',proof);
  const stats=element('dl');
  stats.className='local-play-stats';
  const fields=[
    ['residents','Simulated residents'],['bots','Local bots'],['homes','Homes'],
    ['deliveries','Furniture deliveries'],['rooms','Visible Wait 4 Me rooms'],
    ['credits','Sandbox credits'],['surveys','Paid route surveys']
  ];
  const format=new Intl.NumberFormat();
  const values=fields.map(([,label])=>{
    const cell=element('div'),value=element('dd');
    cell.append(element('dt',label),value);
    stats.append(cell);
    return value;
  });
  const saveStatus=element('p');
  let connectButton,restoreButton;
  function refresh(){
    if(demoSave){
      saveStatus.textContent=demoSave.status;
      connectButton.hidden=!demoSave.canEnable;
      restoreButton.hidden=!demoSave.conflict;
    }
    const best=bestTime();
    const description='Rat Race · Seven precision jumps'+(best?' · Local best '+best:'');
    if(courseDetail.textContent!==description)courseDetail.textContent=description;
    const current=snapshot();
    fields.forEach(([key],i)=>{values[i].textContent=format.format(current[key]);});
  }
  const links=element('div');
  links.className='menu-list';
  action(links,'Residents & activity','Inspect meals, routes and payments',population);
  action(links,'Housing & furniture','Inspect households, furniture and deliveries',housing);
  action(links,'Engine tutorial',lessons+' lesson rooms',tutorial);
  if(demoSave){
    connectButton=action(links,'Use local SpacetimeDB','Start the Windows local launcher, then connect this demo.',demoSave.enable);
    restoreButton=action(links,'Load database save','Download this browser’s copy before loading the database.',demoSave.restoreFromDatabase);
  }
  section.append(choices,element('h3','Single-player world'),stats,links);
  if(demoSave)section.append(saveStatus);
  refresh();
  // Discard the timer on close or when another panel replaces this one.
  const update=()=>{
    if(!section.isConnected || !section.closest('dialog')?.open)return;
    refresh();
    setTimeout(update,1000);
  };
  setTimeout(update,1000);
  return section;
}
