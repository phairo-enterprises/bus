import {profile,specimens,attribution} from './specimens.js';
import {missionBalls} from './balls.js';
const display=n=>String(n).padStart(2,'0');
const row=v=>[v.id<=100?display(v.id):'Alt',v.name,v.draft?'· Draft':v.id===4?'· Adjacent':''].join(' ').trim();
const details=d=>attribution(d)+'   '+d.hint+'   Practice tuning   Speed '+d.pace+'%   Jump '+d.leap+'%';
export function wardrobe(page,at,session,open){
 const {show,item,r,book,selected,resume,action}=session;
 const scene=r?.phase==='running'&&r.kit?.base.kind==='shame',preview=book.preview;
 const directory=scene?'shift':'wardrobe',prefix=scene?'shift':'sample';
 const account=book.supplies;
 const back=()=>show('control');
 const confirmShift=d=>{if(action('shift-'+d.id))resume();};
 const choose=(d,shape)=>{
  if(book.tryBall(d.id,selected,shape))show('control');
  else show('specimen',d.id);
 };
 if(page==='balls'){
  const options=missionBalls.map((b,i)=>item('ball-'+i,b,()=>{
   if(book.changeBall(b))show('control');else show('balls');
  },{pressed:!preview&&book.ball===b}));
  if(!book.trying)options.push(item('wardrobe','Ball trials   1–100',()=>show('wardrobe')),
   item('variants','Alternate forms',()=>show('samples',100)));
  return open('balls','Practice ball',book.trying?'Mission loadout   '+book.trying.ball:
   'Comparison runs use the original Gravy movement. Choose Ball trials for the movement scripts.',options,back);
 }
 if(page==='powers'&&r?.kit){
  const k=r.kit,p=profile(k.paint.id),options=[];
  const issue=(id,label)=>item(id,label,()=>{if(action(id))resume();});
  if(scene){
   if(k.shape)options.push(issue('cancelShape','Cancel transformation'));
   else options.push(item('shift','Change shape',()=>show('shift')));
  }
  if(k.effect.kind==='jump'&&account.supers)options.push(issue('superJump','Use super jump   '+account.supers));
  if(k.effect.kind!=='storm'&&account.surge)options.push(issue('surge','Use storm surge   '+(account.surge/120).toFixed(1)+'s'));
  if(k.base.kind==='camera')options.push(issue('film','Film contact   '+book.film.count+' left'));
  options.push(item('continue','Resume',resume));
  return open('powers',row(p),[k.ticker||p.hint,'Stored items   '+account.items,
    'Speed   '+k.pace.toFixed(1)+'%','Jump   '+k.leap.toFixed(1)+'%'].join('    '),options,back);
 }
 if(page===directory){
  return open(directory,scene?'Choose a shape':'Practice balls','Original names use the source spelling. Draft entries fill unassigned practice slots.',
   Array.from({length:10},(_,i)=>item(prefix+'-group-'+i,(10*i+1)+'–'+(10*i+10),()=>show('samples',10*i))),
   ()=>show(scene?'powers':'balls'));
 }
 if(page==='samples'){
  const entries=specimens.slice(at,at+10);
  return open(prefix+'s-'+at,at===100?'Alternate forms':'Balls '+(at+1)+'–'+(at+entries.length),
   scene?'Ten seconds to transform. You can cancel.':'Local tuning. Trials leave the public save alone.',
   entries.map(d=>item(prefix+'-'+d.id,row(d),()=>show('specimen',d.id),{pressed:d.id===preview?.id})),
   ()=>show(at===100?'balls':directory));
 }
 if(page==='specimen'){
  const d=profile(at);
  if(!d||!d.id)return false;
  const items=[];
  const locked=scene?['dawn','monkey','nuke'].includes(d.kind):!book.available(d.id,selected);
  const info=locked?(d.id===1?'Visit the monkey, climb the tree and return.':d.id===83?'The server has not confirmed dawn.':
    'This form requires a separate entry.'):details(d);
  if(!locked){
   if(scene)items.push(item('transform','Begin transformation',()=>confirmShift(d)));
   else{
    items.push(item('equip','Use in practice',()=>choose(d)));
    if(book.shapes(d.id).length)items.push(item('forms','Earned forms',()=>show('forms',d.id*1000)));
   }
  }
  const list=()=>show('samples',Math.floor((d.id-1)/10)*10);
  items.push(item('return','Back to balls',list));
  return open('specimen-'+d.id,row(d),info,items,list);
 }
 if(page==='forms'){
  const d=profile(Math.floor(at/1000)),start=at%1000,options=book.shapes(d.id);
  const items=options.slice(start,start+8).map(n=>item('as-'+profile(n).id,n,()=>choose(d,n)));
  if(start)items.push(item('forms-prev','Previous',()=>show('forms',at-8)));
  if(start+8<options.length)items.push(item('forms-next','Next',()=>show('forms',at+8)));
  return open('forms-'+at,d.name,'Collected in this practice session.',items,()=>show('specimen',d.id));
 }
 return false;
}
