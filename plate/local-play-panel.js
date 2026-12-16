// The same descriptors name the searchable commands and their native controls.
export function localPlayChoices({courseName,stages,lessons,resume,bonus,demoSave}){
  return [
    {id:'runCourse',label:courseName,description:'Rat Race · Seven precision jumps'},
    {id:'resume',label:'Resume local position',description:'Continue your saved activity on this device.',available:Boolean(resume)},
    {id:'campaign',label:'Subgame Zero',description:'Story files · '+stages+' mapped stages'},
    {id:'bonus',label:'Subgame Zero Bonus',description:'AiAi · The Finish Line Is Early',available:Boolean(bonus)},
    {id:'proof',label:'Four-Gate Proof Course',description:'Timed run · Race the best local replay'},
    {id:'population',label:'Residents & activity',description:'Inspect meals, routes and payments',link:true},
    {id:'housing',label:'Housing & furniture',description:'Inspect households, furniture and deliveries',link:true},
    {id:'tutorial',label:'Engine tutorial',description:lessons+' lesson rooms',link:true},
    {id:'enable',label:'Use local SpacetimeDB',description:'Start the Windows local launcher, then connect this World.',link:true,available:Boolean(demoSave?.canEnable)},
    {id:'restoreFromDatabase',label:'Load database save',description:'Download this browser’s copy before loading the database.',link:true,available:Boolean(demoSave?.conflict)}
  ];
}

export function localPlayPanel(options){
  const {bestTime,snapshot,demoSave}=options;
  const element=(tag,text='')=>{
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  };
  const section=element('section');
  section.className='local-play-panel';
  const choices=element('div'),links=element('div');
  choices.className=links.className='menu-list';
  const controls=new Map();
  for(const entry of localPlayChoices(options)){
    const run=options[entry.id]??demoSave?.[entry.id];
    if(typeof run!=='function')continue;
    const item=element('button');
    item.type='button';
    item.className='panel-option';
    item.dataset.localCommand=entry.id;
    item.hidden=entry.available===false;
    item.append(element('strong',entry.label),' ',element('small',entry.description));
    item.addEventListener('click',run);
    (entry.link?links:choices).append(item);
    controls.set(entry.id,item);
  }
  const courseDetail=controls.get('runCourse').querySelector('small');
  const courseDescription=courseDetail.textContent;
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
  function refresh(){
    if(demoSave){
      saveStatus.textContent=demoSave.status;
      controls.get('enable').hidden=!demoSave.canEnable;
      controls.get('restoreFromDatabase').hidden=!demoSave.conflict;
      if(controls.has('resume'))controls.get('resume').hidden=!(demoSave.canResume??demoSave.canCheckpoint);
    }
    const best=bestTime();
    const description=courseDescription+(best?' · Local best '+best:'');
    if(courseDetail.textContent!==description)courseDetail.textContent=description;
    const current=snapshot();
    fields.forEach(([key],i)=>{values[i].textContent=format.format(current[key]);});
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
