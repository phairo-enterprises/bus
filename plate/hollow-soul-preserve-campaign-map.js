import {hollowSoulRooms,hollowSoulContacts} from './hollow-soul-native-geometry.js';

// Quiet Station's own-local rectangles expressed in the registered avatar
// plane. The Old Service Road and G1R share these exact doorway coordinates.
const interiors=[
  ['campaign:regulator','Last Spill regulator floor',318,230,342,250],
  ['campaign:intake','Last Spill intake bridge',298,232,322,248],
  ['campaign:test-gallery','Test-floor gallery',278,230,302,250],
  ['campaign:station','Quiet Station hall',250,230,282,250],
  ['campaign:station-approach','Quiet Station approach',220,237,254,243],
  ['campaign:dry-exit','Last Spill dry exit',327,200,333,244],
  ['campaign:return-walk','Crane Shelf dry return',220,197,333,203],
  ['campaign:crane-return','Crane Shelf return stair',217,200,223,240],
  ['campaign:crane','Crane Shelf bike staging',190,230,230,250],
  ['campaign:overweir','Overweir approach',160,237,194,243],
  ['campaign:highfold','Highfold salvage terrace',148,220,172,252],
  ['campaign:towpath','Upper Towpath',157,180,163,224],
  ['old-service:J0','Threeway Cairn',150,170,170,190],
  ['old-service:N0','Old Service Road',157,132,163,180],
  ['old-service:L0','Service curve turning landing',152,124,168,140],
  ['old-service:V0','Old Service Road outer viaduct',160,129,192,135]
];
const rect=(x,y,right,top)=>[[x,y],[right,y],[right,top],[x,top]];
export const charts=new Map(interiors.map(([id,label,minX,minY,maxX,maxY])=>
  [id,{id,label,bounds:{minX,minY,maxX,maxY},polygon:rect(minX,minY,maxX,maxY)}]));
for(const id of ['node:J0','edge:G1R','node:J1'])charts.set(id,hollowSoulRooms[id]);

// The first six apertures form the authored dry exit in revision 42a366e.
// Both the departure and arrival footprints are checked by createPlateCampaign.
export const dryReturn=['campaign:regulator','campaign:dry-exit','campaign:return-walk','campaign:crane-return',
  'campaign:crane','campaign:overweir','campaign:highfold'];
export const waterlineRoad=['campaign:highfold','campaign:towpath','old-service:J0','old-service:N0',
  'old-service:L0','old-service:V0','node:J1','edge:G1R','node:J0'];
// The earlier private player returned west through the four station rooms.
// A saved avatar already on that road keeps the same room and doorway.
export const stationReturn=['campaign:regulator','campaign:intake','campaign:test-gallery','campaign:station',
  'campaign:station-approach','campaign:crane'];
export const stationDoors=new Set(['campaign:regulator','campaign:intake','campaign:test-gallery',
  'campaign:station-entrance','campaign:crane-station-approach']);
const doors=[
  ['campaign:regulator',...stationReturn.slice(0,2),318,234,322,246],
  ['campaign:intake',...stationReturn.slice(1,3),298,234,302,246],
  ['campaign:test-gallery',...stationReturn.slice(2,4),278,234,282,246],
  ['campaign:station-entrance',...stationReturn.slice(3,5),250,237,254,243],
  ['campaign:crane-station-approach',...stationReturn.slice(4,6),220,237,230,243],
  ['campaign:dry-exit',...dryReturn.slice(0,2),327,232,333,244],
  ['campaign:return-walk',...dryReturn.slice(1,3),327,200,333,203],
  ['campaign:crane-return',...dryReturn.slice(2,4),220,200,223,203],
  ['campaign:crane-arrival',...dryReturn.slice(3,5),217,230,223,240],
  ['campaign:overweir-crane',...dryReturn.slice(4,6),190,237,194,243],
  ['campaign:highfold-overweir',...dryReturn.slice(5,7),160,237,172,243],
  ['campaign:towpath-highfold',...waterlineRoad.slice(0,2),157,220,163,224],
  ['campaign:towpath-entry',...waterlineRoad.slice(1,3),157,180,163,190],
  ['old-service:cairn',...waterlineRoad.slice(2,4),157,170,163,180],
  ['old-service:north',...waterlineRoad.slice(3,5),157,132,163,140],
  ['old-service:landing',...waterlineRoad.slice(4,6),160,129,168,135],
  ['old-service:entry',...waterlineRoad.slice(5,7),188,129,192,135]
];
const exits=new Map([...charts.keys()].map(id=>[id,[]]));
function bind(id,a,b,region,arrival){
  exits.get(a).push({id,to:b,region,arrival});
  exits.get(b).push({id,to:a,region:arrival,arrival:region});
}
for(const [id,a,b,...box] of doors){
  const region=rect(...box);
  bind(id,a,b,region,region);
}
for(const contact of hollowSoulContacts){
  if(contact.id==='G1R:from' || contact.id==='G1R:to')bind(contact.id,...contact.rooms,...contact.regions);
}
export const contacts=id=>exits.get(id);
