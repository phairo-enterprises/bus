import {workshopKey} from './workshop-history.js';

export const vertexHistoryLimit=32;
const arrays=['vertices','faces','strip'];
const identity=d=>workshopKey(JSON.stringify([d.plateId,d.owner,d.vertices,d.faces,d.strip]));
const same=(a,b)=>Array.isArray(a)?Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]):a===b;
const count=n=>Number.isInteger(n)&&n>=0;

// Keep the unchanged prefix and suffix in the adjacent draft. Adjusting a
// single point in a large mesh should only store one old coordinate triple.
function difference(from,to){
  let head=0,tail=0;
  const length=Math.min(from.length,to.length);
  while(head<length&&same(from[head],to[head]))head++;
  while(head+tail<length&&same(from.at(-1-tail),to.at(-1-tail)))tail++;
  return [head,tail,to.slice(head,to.length-tail)];
}
function step(from,to,empty){
  const data={...to};
  for(const key of arrays)data[key]=difference(from[key],to[key]);
  return {data,empty,anchor:identity(to)};
}
function restore(from,delta,validate){
  const draft={...delta?.data};
  if(draft.plateId!==from.plateId||draft.owner!==from.owner||typeof delta.empty!=='boolean')return;
  for(const key of arrays){
    if(!Array.isArray(draft[key]))return;
    const [head,tail,insert]=draft[key],prior=from[key];
    if(!count(head)||!count(tail)||head+tail>prior.length||!Array.isArray(insert)||insert.length>514)return;
    draft[key]=[...prior.slice(0,head),...insert,...prior.slice(prior.length-tail)];
  }
  if(!validate(draft)||identity(draft)!==delta.anchor)return;
  return draft;
}

export function vertexHistory(draft,history){
  if(history?.version===1&&Array.isArray(history.undo)&&Array.isArray(history.redo)&&
    history.undo.length+history.redo.length<=vertexHistoryLimit&&history.anchor===identity(draft))return history;
  return {version:1,anchor:identity(draft),undo:[],redo:[]};
}
export function vertexEdit(history,before,after,empty){
  if(JSON.stringify(before)===JSON.stringify(after))return history;
  const undo=[...history.undo,step(after,before,empty)].slice(-vertexHistoryLimit);
  return {version:1,anchor:identity(after),undo,redo:[]};
}
export function vertexTravel(history,draft,empty,direction,validate){
  const stack=history[direction];
  if(!stack.length)return;
  const delta=stack.at(-1),next=restore(draft,delta,validate);
  if(!next)throw Error('Mesh construction history is unreadable. The current draft is intact.');
  const opposite=direction==='undo'?'redo':'undo';
  return {draft:next,empty:delta.empty,history:{version:1,anchor:delta.anchor,[direction]:stack.slice(0,-1),
    [opposite]:[...history[opposite],step(next,draft,empty)]}};
}
