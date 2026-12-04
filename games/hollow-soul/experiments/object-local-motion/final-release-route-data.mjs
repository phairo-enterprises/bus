import {decodeLocalBody} from './fp32-wire.mjs';
/** Provisional physical Old Service Road to Threeway Cairn and the Archive
 * reading landing. Independent own-local planes, no authoritative height. */
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const rect=([a,b,c,d])=>[{u:a,v:b},{u:c,v:b},{u:c,v:d},{u:a,v:d}];
export const FINAL_RELEASE_ROUTE_CAPABILITY='RETURN_SERVICE_ROAD_RELEASED';
const exterior={foot:true,bike:true,combat:false},foot={foot:true,bike:false,combat:false};
const specs=[
 ['old-service:V0','Old Service Road outer viaduct',[-32,-3,0,3],exterior,[-192,-132],[-92,-52]],
 ['old-service:L0','Service curve turning landing',[-8,-8,8,8],exterior,[-160,-132],[-60,-52]],
 ['old-service:N0','Service curve north road',[-3,0,3,48],exterior,[-160,-132],[-60,-52]],
 ['old-service:J0','Threeway Cairn road marker and shelter',[-10,-10,10,10],exterior,[-160,-180],[-60,-100]],
 ['old-service:F0','Flood Archive foot threshold',[-32,-3,0,3],foot,[-160,-180],null],
 ['old-service:A0','Flood Archive reading landing',[-10,-8,10,8],foot,[-128,-180],null]
];
export const FINAL_RELEASE_ROUTE_OBJECTS=freeze(specs.map(([id,role,bounds,access])=>({id,role,localPlane:{polygon:rect(bounds),gridBinding:null},access,status:'UNSELECTED original connected candidate',automaticCredit:false})));
export const FINAL_RELEASE_ROUTE_OBJECT_IDS=freeze(specs.map(s=>s[0]));
export const FINAL_RELEASE_ROUTE_BIKE_OBJECT_IDS=freeze(specs.filter(s=>s[3].bike).map(s=>s[0]));
export const FINAL_RELEASE_ROUTE_AVATAR_OFFSETS=freeze({'node:J1':[-200,-126],...Object.fromEntries(specs.map(s=>[s[0],s[4]]))});
export const FINAL_RELEASE_ROUTE_BIKE_OFFSETS=freeze({'node:J1':[-100,-46],...Object.fromEntries(specs.filter(s=>s[5]).map(s=>[s[0],s[5]]))});
const contact=(id,a,b,ra,rb,endpoint='from')=>({id:'old-service:'+id,objects:[a,b],regions:[rect(ra),rect(rb)],requires:id==='entry'?['E1']:['E1',FINAL_RELEASE_ROUTE_CAPABILITY],bidirectional:true,endpoint,role:'final-release-route-candidate',coordinateConversion:'explicit own-local translation fixture',activation:'explicit full-footprint contact; no displacement or automatic credit'});
export const FINAL_RELEASE_ROUTE_CONTACTS=freeze([
 contact('entry','node:J1','old-service:V0',[-12,3,-8,9],[-4,-3,0,3]),
 contact('landing','old-service:V0','old-service:L0',[-32,-3,-24,3],[0,-3,8,3],'to'),
 contact('north','old-service:L0','old-service:N0',[-3,0,3,8],[-3,0,3,8]),
 contact('cairn','old-service:N0','old-service:J0',[-3,38,3,48],[-3,-10,3,0],'to'),
 contact('flood-from','old-service:J0','old-service:F0',[-10,-3,0,3],[-10,-3,0,3]),
 contact('flood-to','old-service:F0','old-service:A0',[-32,-3,-22,3],[0,-3,10,3],'to')
]);
export const FINAL_RELEASE_ROUTE_CONTACT_IDS=freeze(FINAL_RELEASE_ROUTE_CONTACTS.map(c=>c.id));
export const FINAL_RELEASE_ROUTE_ROOM_CONTRACTS=freeze(Object.fromEntries(specs.map(([objectId,,b,access,avatarOffset,bikeOffset])=>[objectId,{objectId,access,bounds:{minU:b[0],minV:b[1],maxU:b[2],maxV:b[3]},avatarOffset,bikeOffset,requires:objectId==='old-service:V0'?['E1']:['E1',FINAL_RELEASE_ROUTE_CAPABILITY]}])));
export const ROOM_CONTRACTS=FINAL_RELEASE_ROUTE_ROOM_CONTRACTS;
export const FINAL_RELEASE_ROUTE_GATE=freeze({id:'old-service:release-gate',objectId:'old-service:V0',a:{u:-8,v:-3},b:{u:-8,v:3},minimumClosedCenterU:-7.5,source:'authored local solid beyond complete entry overlap'});
export const FINAL_RELEASE_ARCHIVE_ANCHOR=freeze({objectId:'old-service:A0',avatar:{u:128,v:180}});
export const FINAL_RELEASE_ROUTE_ANCHORS=freeze({entry:{objectId:'old-service:V0',avatar:{u:190,v:132},bike:{u:90,v:52}},landing:{objectId:'old-service:L0',avatar:{u:160,v:132},bike:{u:60,v:52}},cairn:{objectId:'old-service:J0',avatar:{u:160,v:180},bike:{u:60,v:100}},archive:FINAL_RELEASE_ARCHIVE_ANCHOR});

const need=(v,c)=>{if(!v)throw Error(c);};
const released=r=>r.finalRelease?.record!==null&&r.finalRelease?.record?.type==='RELEASE_SERVICE_ROAD'&&r.finalRelease?.worldEvidence?.length===1&&r.finalRelease.worldEvidence[0]===FINAL_RELEASE_ROUTE_CAPABILITY;
export function assertFinalReleaseRouteContact(r,role,contactId,targetObjectId){
 const from=r.travel[role].objectId;if(!FINAL_RELEASE_ROUTE_OBJECT_IDS.includes(from)&&!FINAL_RELEASE_ROUTE_OBJECT_IDS.includes(targetObjectId))return true;
 need(r.storyRelease.phase==='released'&&r.storyEvidence.length===1&&r.storyEvidence[0]==='E1','FINAL_RELEASE_ROUTE_E1_REQUIRED');
 for(const id of [from,targetObjectId]){const c=FINAL_RELEASE_ROUTE_ROOM_CONTRACTS[id];if(!c)continue;need(role==='avatar'||c.access.bike,'FINAL_RELEASE_ROUTE_BIKE_FLOOR');if(!c.access.bike)need(r.mode==='on-foot','FINAL_RELEASE_ROUTE_ON_FOOT');if(id!=='old-service:V0')need(released(r),'FINAL_RELEASE_ROUTE_NOT_RELEASED');}
 if(contactId){const c=FINAL_RELEASE_ROUTE_CONTACTS.find(c=>c.id===contactId);need(c&&c.objects.includes(from)&&c.objects.includes(targetObjectId)&&from!==targetObjectId,'FINAL_RELEASE_ROUTE_CONTACT');if(contactId!=='old-service:entry')need(released(r),'FINAL_RELEASE_ROUTE_NOT_RELEASED');}
 return true;
}
export function assertFinalReleaseRoutePlacements(r){
 for(const role of ['avatar','bike']){const id=r.travel[role].objectId,c=FINAL_RELEASE_ROUTE_ROOM_CONTRACTS[id];if(!c)continue;assertFinalReleaseRouteContact(r,role,null,id);const b=decodeLocalBody(r.bodies[role]),f=b.footprint,o=role==='avatar'?c.avatarOffset:c.bikeOffset,p={u:b.position.u+o[0],v:b.position.v+o[1]};need(p.u+f.minU>=c.bounds.minU&&p.v+f.minV>=c.bounds.minV&&p.u+f.maxU<=c.bounds.maxU&&p.v+f.maxV<=c.bounds.maxV,'FINAL_RELEASE_ROUTE_ROOM_PLACEMENT');if(id==='old-service:V0'&&!released(r))need(p.u+f.minU>=FINAL_RELEASE_ROUTE_GATE.a.u,'FINAL_RELEASE_ROUTE_CLOSED_PLACEMENT');}return r;
}
