/** NEW PROVISIONAL NUMERICAL LAYOUT (2026-11-12), not recovered lost bytes.
 * Macro route from Draft8 AF01–12. Dimensions chosen for half-unit source walking
 * and full-footprint overlap. No asset, cost, ending formula or soul claim. */
import {FINAL_RELEASE_ROUTE_CAPABILITY} from '../../../experiments/object-local-motion/final-release-route-data.mjs';
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const rect=([a,b,c,d])=>[{u:a,v:b},{u:c,v:b},{u:c,v:d},{u:a,v:d}];
const specs=[
 ['records','Drowned record room',[128,200],[-10,-16,10,8],false],
 ['valve','Valve choir',[108,200],[-12,-8,12,8],false],
 ['witness','Witness platform',[88,200],[-12,-8,12,8],false],
 ['towpath','Upper Towpath',[160,220],[-3,-40,3,4],true],
 ['highfold','Highfold salvage terrace',[160,240],[-12,-20,12,12],true],
 ['overweir','Overweir approach',[190,240],[-30,-3,4,3],true],
 ['crane','Crane Shelf bike staging',[220,240],[-30,-10,10,10],true],
 ['gauge-stair','Reservoir gauge stair',[220,260],[-3,-20,3,4],false],
 ['reservoir','Old Reservoir control house',[220,280],[-12,-20,12,12],false],
 ['station-approach','Quiet Station approach',[250,240],[-30,-3,4,3],false],
 ['station','Quiet Station hall',[270,240],[-20,-10,12,10],false],
 ['public-gallery','Public-feed gallery',[270,260],[-10,-14,10,10],false],
 ['test-gallery','Test-floor gallery',[290,240],[-12,-10,12,10],false],
 ['shelter-gallery','Shelter-return gallery',[270,220],[-10,-10,10,14],false],
 ['intake','Last Spill intake bridge',[310,240],[-12,-8,12,8],false],
 ['regulator','Last Spill regulator floor',[330,240],[-12,-10,12,10],false],
 ['dry-exit','Last Spill dry exit',[330,220],[-3,-20,3,24],false],
 ['return-walk','Crane Shelf dry return',[275,200],[-55,-3,58,3],false],
 ['crane-return','Crane Shelf return stair',[220,220],[-3,-20,3,20],false]
];
export const CAMPAIGN_GEOMETRY_OBJECTS=freeze(specs.map(([id,role,center,bounds,bike])=>({id:'campaign:'+id,role,localPlane:{polygon:rect(bounds),gridBinding:null},access:{foot:true,bike,combat:false},status:'provisional reconstructed layout',automaticCredit:false})));
export const CAMPAIGN_GEOMETRY_OFFSETS=freeze({'old-service:A0':[-128,-180],'old-service:J0':[-160,-180],...Object.fromEntries(specs.map(([id,,c])=>['campaign:'+id,c.map(x=>-x)]))});
// Bike coordinates remain in their own original plane, displaced by (+100,+80)
// when projected to the same room. No switching/body relocation is involved.
export const CAMPAIGN_BIKE_OFFSETS=freeze(Object.fromEntries(Object.entries(CAMPAIGN_GEOMETRY_OFFSETS).filter(([id])=>id==='old-service:J0'||specs.some(s=>'campaign:'+s[0]===id&&s[4])).map(([id,o])=>[id,[o[0]+100,o[1]+80]])));
const feed=['PUBLIC_FEED_ISOLATED','TEST_FLOOR_ISOLATED','SHELTER_FEED_ISOLATED'];
const edges=[
 ['archive-records','old-service:A0','campaign:records',[120,184,136,188],[]],
 ['records-valve','campaign:records','campaign:valve',[118,194,120,206],[]],
 ['valve-witness','campaign:valve','campaign:witness',[96,194,100,206],[]],
 ['towpath-entry','old-service:J0','campaign:towpath',[157,180,163,190],['RESERVOIR_APPROACH_OPEN']],
 ['towpath-highfold','campaign:towpath','campaign:highfold',[157,220,163,224],['RESERVOIR_APPROACH_OPEN']],
 ['highfold-overweir','campaign:highfold','campaign:overweir',[160,237,172,243],['RESERVOIR_APPROACH_OPEN']],
 ['overweir-crane','campaign:overweir','campaign:crane',[190,237,194,243],['RESERVOIR_APPROACH_OPEN']],
 ['crane-gauge','campaign:crane','campaign:gauge-stair',[217,240,223,250],['RESERVOIR_APPROACH_OPEN']],
 ['gauge-reservoir','campaign:gauge-stair','campaign:reservoir',[217,260,223,264],['RESERVOIR_APPROACH_OPEN']],
 ['crane-station-approach','campaign:crane','campaign:station-approach',[220,237,230,243],['RESERVOIR_READY']],
 ['station-entrance','campaign:station-approach','campaign:station',[250,237,254,243],['RESERVOIR_READY']],
 ['public-gallery','campaign:station','campaign:public-gallery',[264,246,276,250],['RESERVOIR_READY']],
 ['test-gallery','campaign:station','campaign:test-gallery',[278,234,282,246],['RESERVOIR_READY']],
 ['shelter-gallery','campaign:station','campaign:shelter-gallery',[264,230,276,234],['RESERVOIR_READY']],
 ['intake','campaign:test-gallery','campaign:intake',[298,234,302,246],feed],
 ['regulator','campaign:intake','campaign:regulator',[318,234,322,246],feed],
 ['dry-exit','campaign:regulator','campaign:dry-exit',[327,232,333,244],['FINAL_PRESERVE_COMMITTED']],
 ['return-walk','campaign:dry-exit','campaign:return-walk',[327,200,333,203],['FINAL_PRESERVE_COMMITTED']],
 ['crane-return','campaign:return-walk','campaign:crane-return',[220,200,223,203],['FINAL_PRESERVE_COMMITTED']],
 ['crane-arrival','campaign:crane-return','campaign:crane',[217,230,223,240],['FINAL_PRESERVE_COMMITTED']]
];
export const CAMPAIGN_GEOMETRY_CONTACTS=freeze(edges.map(([name,a,b,box,requires])=>({id:'campaign:'+name,objects:[a,b],regions:[a,b].map(id=>rect(box).map(p=>({u:p.u+CAMPAIGN_GEOMETRY_OFFSETS[id][0],v:p.v+CAMPAIGN_GEOMETRY_OFFSETS[id][1]}))),requires:['E1',FINAL_RELEASE_ROUTE_CAPABILITY,...requires],bidirectional:true,endpoint:'from',role:'provisional-campaign-continuation',coordinateConversion:'explicit own-local translation fixture',activation:'explicit full-footprint contact; no displacement or automatic credit'})));
export const CAMPAIGN_PLACEMENTS=freeze({
 READ_ARCHIVE_CANCELLATION:{objectId:'campaign:records',anchor:{u:0,v:0}},SECURE_ARCHIVE_RETURN:{objectId:'campaign:valve',anchor:{u:0,v:0}},RELEASE_ARCHIVE_DISCHARGE:{objectId:'campaign:witness',anchor:{u:0,v:0}},SPEAK_NELL:{objectId:'campaign:highfold',anchor:{u:0,v:0}},INSPECT_PUBLIC_INLET:{objectId:'campaign:reservoir',anchor:{u:-4,v:0}},TEST_SAFE_SAMPLE:{objectId:'campaign:reservoir',anchor:{u:4,v:0}},ISOLATE_PUBLIC_FEED:{objectId:'campaign:public-gallery',anchor:{u:0,v:0}},ISOLATE_TEST_FLOOR:{objectId:'campaign:test-gallery',anchor:{u:0,v:0}},SECURE_SHELTER_RETURN:{objectId:'campaign:shelter-gallery',anchor:{u:0,v:0}},SPEAK_CORVIN:{objectId:'campaign:station',anchor:{u:0,v:0}},VERIFY_PRESERVE_CIRCUIT:{objectId:'campaign:regulator',anchor:{u:-4,v:0}},COMMIT_PRESERVE:{objectId:'campaign:regulator',anchor:{u:4,v:0}},COMPLETE_PROVISIONAL_ROUTE:{objectId:'campaign:highfold',anchor:{u:0,v:0}}
});
