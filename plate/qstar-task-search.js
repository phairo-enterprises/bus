// A view belongs to one live venue session. No filter feeds back into the
// journal, peer election or offer queue.
const views=new WeakMap();
const pageSize=8;
export const queryLimit=120;
export const filters=[
  ['all','All tasks',()=>true],
  ['offers','Live offers',task=>!!task.offer],
  ['incoming','Offers to accept',(task,id)=>task.status==='offered' && task.offer?.to===id],
  ['requested','Requests from current participant',(task,id)=>task.requester===id],
  ['open','Open requests',task=>task.status==='open'],
  ['assigned','Active assignments',task=>task.status==='assigned'||task.status==='progress'],
  ['driving','Assignments for current participant',(task,id)=>task.owner===id && ['assigned','progress'].includes(task.status)],
  ['complete','Completed',task=>task.status==='complete'],
  ['cancelled','Canceled',task=>task.status==='cancelled']
];
export function taskView(group){
  if(!views.has(group))views.set(group,{query:'',filter:'all',anchor:null,selected:null});
  return views.get(group);
}
export function setTaskQuery(view,text){
  const query=text.trim();
  if(query.length>queryLimit)throw Error('Search supports up to '+queryLimit+' characters.');
  view.query=query;
  view.anchor=null;
}
export function taskResults(state,view){
  const [,label,matches]=filters.find(([id])=>id===view.filter);
  const query=view.query.toLowerCase();
  const includes=value=>typeof value==='string' && value.toLowerCase().includes(query);
  const tasks=state.tasks.filter(task=>matches(task,state.selfId) && (!query ||
    [task.title,task.id,task.requesterName,task.ownerName].some(includes) ||
    task.history.some(event=>[event.name,event.op,event.note].some(includes))));
  // Anchor later pages by the first displayed task. Earlier signed events
  // can arrive out of order, changing indexes while a page stays open.
  const start=Math.max(0,tasks.findIndex(task=>task.id===view.anchor));
  const rows=tasks.slice(start,start+pageSize);
  const selected=state.tasks.find(task=>task.id===view.selected);
  const range=rows.length?(start+1)+'–'+(start+rows.length)+' of '+tasks.length:'No matches';
  const summary=[label,view.query && '“'+view.query+'”',range].filter(Boolean).join(' · ');
  return {rows,summary,selected,previous:start?tasks[Math.max(0,start-pageSize)].id:null,
    next:tasks[start+pageSize]?.id??null};
}
