import {Block,pt,bounds,boxOf} from '../block.js';
import {origins,numberId} from './layout.js';
import {citation} from './references.js';
export {pt};
const snap=Math.round;

class Region extends Block{
 constructor(n,context,{title,material='stone',edge='sun',known,open,format='race',parent=null,source='manuscript',siteMode='candidate'}){
  const record=citation(n);
  if(!record||!known||!open)throw Error('Source and unresolved boundary required for '+n);
  super(n,context,material,edge);
  this.title=record.name;this.design=title;
  this.reference=record;this.origin=context.origins[n];this.format=format;
  this.known=known;this.open=open;this.source=source;this.parent=parent;
  this.links=[];this.options=[];this.volumes=[];
  this.siteMode=siteMode;this.entry=null;this.terminal=null;
 }
 // Semantic claim separate from the physical footprint.
 link(kind,dest,from,to,provenance='authored',note=''){
  this.links.push({kind,course:dest===null?null:numberId(dest),from:from?this.axis(from).id:null,
   to:to&&dest?numberId(dest)+'/'+to:null,provenance,note});
 }
 option(key,possibilities,reason,preview=null){
  this.options.push({id:this.id+'/'+key,possibilities,reason,preview,confirmed:null});
 }
 volume(key,role,x,h,z,rx,ry,rz,axis='x'){
  const v={id:this.id+'/'+key,role,...this.world(x,h,z),rx,ry,rz,axis,trigger:false};
  this.volumes.push(v);return v;
 }
 serialize(){
  const {number,id,title,design,reference,origin,format,known,open,source,parent,plates,roles,sites,routes,entry,terminal,links,options,exclusions}=this;
  const points=Object.values(sites);
  const extent=bounds(plates.map(boxOf).concat(points.map(s=>({minX:s.x,minZ:s.z,maxX:s.x,maxZ:s.z,top:s.y,bottom:s.y}))));
  if(!entry||!terminal)throw Error('Missing primary route '+id);
  const endpoints=this.endpoint??'survey-terminal';
  return {number,id,title,design,reference,origin,format,known,open,source,parent:parent?numberId(parent):null,
   extent,plates,roles,sites,routes,entry,terminal,endpoint:endpoints,links,options,exclusions,volumes:this.volumes};
 }
}
export function start(n,ctx,detail){return new Region(n,ctx,detail)}
export function createContext(overrides={}){
 return {blocks:new Map(),pieces:new Map(),sites:new Map(),origins:{...origins,...overrides}};
}
export const turn=(k,n)=>Math.PI*2*k/n;
export function circle(x,z,r,t){return [snap(x+r*Math.cos(t)),snap(z+r*Math.sin(t))]}
export function ringPt(name,x,z,r,t,h,w=216,d=w,tint){const [a,b]=circle(x,z,r,t);return pt(name,a,h,b,w,d,tint)}
