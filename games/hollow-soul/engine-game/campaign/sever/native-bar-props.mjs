/** Render-only original blockout matching the source's planar maintenance spurs.
 * Raised bar height is presentation, not a physical height or clearance claim. */
import {SEVER_LOCAL_SPURS_V2} from './multi-room-data.mjs';
import {CAMPAIGN_GEOMETRY_OFFSETS} from '../data/geometry.mjs';
import {assertNativeBars} from './native-bars.mjs';
export function nativeBarProps(r){
 assertNativeBars(r);const out=[];
 for(const s of SEVER_LOCAL_SPURS_V2){
  const [l,d,h,t]=s.spur,[ou,ov]=CAMPAIGN_GEOMETRY_OFFSETS[s.objectId],closed=r.maintenanceBars.closed[s.objectId];
  const add=(part,u,v,scale,color,state,y,sourceBarrier=null)=>out.push({id:'physical:maintenance:'+s.objectId+':'+part,objectId:s.objectId,anchor:{u:u-ou,v:v-ov},scale,color,state,y,sourceBarrier,presentationOnly:true,collisionShape:false,candidateArt:true,sourceVersion:3});
  add('left',l,(d+t)/2,[.12,1,t-d],0x676d75,'partition',.5,{a:{u:l,v:d},b:{u:l,v:t}});
  add('right',h,(d+t)/2,[.12,1,t-d],0x676d75,'partition',.5,{a:{u:h,v:d},b:{u:h,v:t}});
  add('bar',(l+h)/2,s.barV,[h-l,.2,.12],closed?0xb77c58:0x9aaaaf,closed?'closed':'raised',closed?.6:2.2,closed?{a:{u:l,v:s.barV},b:{u:h,v:s.barV}}:null);
  add('control',s.control.u,s.control.v,[.4,.6,.4],closed?0x77ba87:0xffdf84,closed?'operated':'unoperated',.3);
 }
 return out;
}
