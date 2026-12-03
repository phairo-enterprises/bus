export function localPlayPanel({courseName,bestTime,runCourse,campaign,proof,housing,population,tutorial,snapshot,stages,lessons}){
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
  action(choices,'Subgame Zero','Story files · '+stages+' mapped stages',campaign);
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
  function refresh(){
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
  section.append(choices,element('h3','Single-player world'),stats,links);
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
